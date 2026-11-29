"""Real HTTP acceptance checks; run after dotnet build server/ModelAtlas.Api.

Starts its own API on a free local port with disposable account/community data.
No running developer database is touched. Uses only the Python standard library.
"""
import concurrent.futures
import http.cookiejar
import json
import os
import re
from pathlib import Path
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request
import urllib.parse

ROOT = Path(__file__).resolve().parents[1]
PASSWORD = "Acceptance-only-Password42!"


class Client:
    def __init__(self, base):
        self.base = base
        self.cookies = http.cookiejar.CookieJar()
        self.csrf = None

    def call(self, method, path, body=None, csrf=True):
        headers = {"Content-Type": "application/json"}
        if csrf and self.csrf:
            headers["X-CSRF-TOKEN"] = self.csrf
        request = urllib.request.Request(self.base + "/api/" + path,
            data=None if body is None else json.dumps(body).encode(), method=method, headers=headers)
        opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cookies))
        try:
            response = opener.open(request, timeout=30)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else None

    def session(self):
        status, result = self.call("GET", "account/session")
        assert status == 200, (status, result)
        self.csrf = result["csrfToken"]
        return result


class CommunityAcceptance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix="atlas-acceptance-")
        cls.log = open(Path(cls.temp.name) / "api.log", "w+", encoding="utf-8")
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            cls.port = sock.getsockname()[1]
        cls.base = f"http://127.0.0.1:{cls.port}"
        cls.start_api()

    @classmethod
    def start_api(cls, overrides=None):
        env = dict(os.environ, ASPNETCORE_ENVIRONMENT="Development",
                   ASPNETCORE_URLS=cls.base,
                   ConnectionStrings__Community=f"Data Source={Path(cls.temp.name) / 'community.db'}",
                   Accounts__MailDirectory=str(Path(cls.temp.name) / "mail"),
                   Accounts__RateLimit="1000", Catalog__Path=str(ROOT / "data/catalog.json"),
                   Logging__EventLog__LogLevel__Default="None",
                   Accounts__ModeratorEmails__0="moderator@example.test")
        env.update(overrides or {})
        dll = Path(os.environ.get("MODELATLAS_API_DLL", ROOT / "server/ModelAtlas.Api/bin/Debug/net10.0/ModelAtlas.Api.dll"))
        cls.process = subprocess.Popen(["dotnet", str(dll)], cwd=cls.temp.name, env=env,
                                       stdout=cls.log, stderr=subprocess.STDOUT)
        for _ in range(150):
            if cls.process.poll() is not None:
                cls.log.seek(0)
                raise RuntimeError(cls.log.read())
            try:
                if Client(cls.base).call("GET", "health")[0] == 200:
                    return
            except OSError:
                pass
            time.sleep(.2)
        cls.stop_api()
        raise RuntimeError("Isolated API did not become ready")

    @classmethod
    def stop_api(cls):
        cls.process.terminate()
        cls.process.wait(timeout=15)

    @classmethod
    def tearDownClass(cls):
        cls.stop_api()
        cls.log.close()
        cls.temp.cleanup()

    def account(self, username, email=None):
        client = Client(self.base)
        client.session()
        email = email or f"{username}@example.test"
        self.ok(client, "POST", "account/register", {"username": username, "email": email, "password": PASSWORD})
        client.session()
        self.ok(client, "POST", "account/verify", self.mail_token(email, "Verify"))
        self.ok(client, "POST", "account/login", {"identifier": username, "password": PASSWORD})
        client.session()
        return client

    def mail_token(self, email, subject):
        mails = [json.loads(path.read_text(encoding="utf-8")) for path in (Path(self.temp.name) / "mail").glob("*.json")]
        mail = next(mail for mail in mails if mail["to"] == email and subject in mail["subject"])
        link = urllib.parse.urlparse(re.search(r"https?://\S+", mail["body"])[0])
        return {key: value[0] for key, value in urllib.parse.parse_qs(link.query).items()}

    def ok(self, client, method, path, body=None):
        status, result = client.call(method, path, body)
        self.assertIn(status, (200, 201, 204), (method, path, status, result))
        return result

    def post(self, client, **fields):
        return self.ok(client, "POST", "community/posts", {
            "type": "discussion", "title": "Acceptance discussion", "body": "A useful test conversation.", **fields})

    def test_01_accounts_private_access_csrf_and_login_identifiers(self):
        anonymous = Client(self.base)
        self.assertIsNone(anonymous.session()["user"])
        for path in ("community/notifications", "community/posts?mine=true", "community/reports"):
            self.assertIn(anonymous.call("GET", path)[0], (401, 403), path)
        owner = self.account("accountowner")
        self.assertEqual(owner.session()["user"]["username"], "accountowner")
        self.assertIn(owner.call("POST", "community/posts", {"type": "discussion", "title": "Missing CSRF", "body": "Body"}, csrf=False)[0], (400, 403))
        for identifier in ("accountowner", "accountowner@example.test"):
            self.ok(owner, "POST", "account/logout", {})
            owner.session()
            self.ok(owner, "POST", "account/login", {"identifier": identifier, "password": PASSWORD})
            self.assertEqual(owner.session()["user"]["username"], "accountowner")
        incorrect = anonymous.call("POST", "account/login", {"identifier": "accountowner", "password": "incorrect"})
        unknown = anonymous.call("POST", "account/login", {"identifier": "unknownaccount", "password": "incorrect"})
        self.assertEqual(incorrect[0], 401)
        self.assertEqual(incorrect, unknown)

    def test_02_ownership_comments_likes_and_notification_uniqueness(self):
        author, reader = self.account("postauthor"), self.account("postreader")
        post = self.post(author, type="question")
        path = f"community/posts/{post['id']}"
        for method, suffix, body in (("PUT", "", {"title": "Changed", "body": "Changed", "type": "question"}),
                                     ("DELETE", "", None), ("PUT", "/solved", {"solved": True})):
            self.assertIn(reader.call(method, path + suffix, body)[0], (403, 404))
        comment = self.ok(reader, "POST", path + "/comments", {"body": "Helpful reply"})
        self.assertIn(author.call("PUT", f"community/comments/{comment['id']}", {"body": "Stolen edit"})[0], (403, 404))
        self.ok(reader, "PUT", f"community/comments/{comment['id']}", {"body": "Edited helpful reply"})
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            results = list(pool.map(lambda _: reader.call("PUT", path + "/like", {}), range(8)))
        self.assertTrue(all(status in (200, 201, 204) for status, _ in results), results)
        self.assertEqual(self.ok(reader, "GET", path)["post"]["likeCount"], 1)
        notifications = self.ok(author, "GET", "community/notifications")["items"]
        self.assertEqual(len({item["id"] for item in notifications}), len(notifications))
        self.assertLessEqual(len(notifications), 2, notifications)
        self.assertGreaterEqual(len(notifications), 1)
        self.assertNotIn("email", self.ok(reader, "GET", path)["post"]["author"])
        self_only = self.post(author, title="Self activity does not trend")
        self_path = f"community/posts/{self_only['id']}"
        self.ok(author, "PUT", self_path + "/like", {})
        for _ in range(3):
            self.ok(author, "POST", self_path + "/comments", {"body": "Self followup"})
        trending = self.ok(author, "GET", "community/posts?sort=trending")["items"]
        ids = [item["id"] for item in trending]
        self.assertLess(ids.index(post["id"]), ids.index(self_only["id"]))
        self.assertEqual(self.ok(reader, "GET", "community/notifications")["items"], [])
        for item in notifications:
            self.assertIn(reader.call("PUT", f"community/notifications/{item['id']}/read", {})[0], (403, 404))
        self.ok(author, "POST", path + "/comments", {"body": "Author followup"})
        self.assertEqual(len(self.ok(author, "GET", "community/notifications")["items"]), len(notifications))
        self.ok(author, "PUT", "community/notifications/read-all", {})
        self.assertEqual(self.ok(author, "GET", "community/notifications")["unreadCount"], 0)
        self.ok(reader, "DELETE", path + "/like")
        self.assertEqual(self.ok(reader, "GET", path)["post"]["likeCount"], 0)
        self.ok(author, "PUT", path + "/solved", {"solved": True})
        self.assertTrue(self.ok(author, "GET", path)["post"]["solved"])
        self.ok(reader, "DELETE", f"community/comments/{comment['id']}")

    def test_04_reset_profile_deletion_and_validation(self):
        client = self.account("resetowner")
        self.assertIn(client.call("POST", "community/posts", {"type": "review", "title": "Invalid", "body": "Invalid", "modelId": "missing", "overall": 11})[0], (400, 404))
        self.ok(client, "PUT", "account/profile", {"username": "renamedowner", "email": "resetowner@example.test"})
        self.assertEqual(client.session()["user"]["username"], "renamedowner")
        self.ok(client, "POST", "account/forgot", {"email": "resetowner@example.test"})
        self.ok(client, "POST", "account/logout", {})
        client.session()
        token = self.mail_token("resetowner@example.test", "Reset")
        self.ok(client, "POST", "account/reset", {**token, "password": PASSWORD + "New"})
        self.ok(client, "POST", "account/login", {"identifier": "renamedowner", "password": PASSWORD + "New"})
        client.session()
        self.assertIn(client.call("DELETE", "account", {"password": "incorrect", "confirmation": "DELETE"})[0], (400, 401))
        self.ok(client, "DELETE", "account", {"password": PASSWORD + "New", "confirmation": "DELETE"})
        self.assertIsNone(client.session()["user"])

    def test_03_unique_reviews_aggregates_edit_delete_and_moderation(self):
        author, other = self.account("reviewauthor"), self.account("reviewother")
        model = self.ok(author, "GET", "catalog")["releases"][0]["id"]
        review = {"type": "review", "title": "Real model review", "body": "Tested on local hardware.",
                  "modelId": model, "overall": 8, "answerQuality": 7, "instructionFollowing": 9,
                  "speed": 6, "resourceEfficiency": 8, "variant": "Q4_K_M", "usage": "Coding",
                  "hardware": "Local GPU", "runtime": "llama.cpp", "accessMode": "local"}
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda _: author.call("POST", "community/posts", review), range(4)))
        self.assertEqual(sum(status in (200, 201) for status, _ in results), 1, results)
        self.assertTrue(all(status in (200, 201, 409) for status, _ in results), results)
        first = next(body for status, body in results if status in (200, 201))
        second = self.post(other, **{**review, "overall": 4, "answerQuality": None})
        ratings_path = f"community/models/{model}/ratings"
        ratings = self.ok(author, "GET", ratings_path)
        self.assertEqual(ratings["overall"], {"average": 6, "count": 2})
        self.assertEqual(ratings["answerQuality"], {"average": 7, "count": 1})
        self.assertEqual(ratings["myReviewId"], first["id"])
        self.assertEqual(sum(ratings["distribution"]), 2)
        self.assertEqual(ratings["distribution"][3], 1)
        self.assertEqual(ratings["distribution"][7], 1)
        self.ok(author, "PUT", f"community/posts/{first['id']}", {**review, "overall": 10})
        self.assertEqual(self.ok(author, "GET", ratings_path)["overall"]["average"], 7)
        moderator = self.account("moderator", "moderator@example.test")
        self.assertTrue(moderator.session()["user"]["isModerator"])
        self.ok(author, "POST", "community/reports", {"postId": second["id"], "reason": "Acceptance moderation check"})
        reports = self.ok(moderator, "GET", "community/reports")
        if isinstance(reports, dict):
            reports = reports["items"]
        report = next(item for item in reports if item["postId"] == second["id"])
        self.ok(moderator, "PUT", f"community/reports/{report['id']}", {"action": "hide"})
        self.assertEqual(self.ok(author, "GET", ratings_path)["overall"], {"average": 10, "count": 1})
        self.ok(author, "DELETE", f"community/posts/{first['id']}")
        self.assertEqual(self.ok(author, "GET", ratings_path)["overall"]["count"], 0)
        ban_post = self.post(other, title="Ban moderation contract")
        former = self.account("formercommenter")
        comment = self.ok(former, "POST", f"community/posts/{ban_post['id']}/comments", {"body": "Reported comment"})
        self.ok(author, "POST", "community/reports", {"postId": ban_post["id"], "commentId": comment["id"], "reason": "Check this comment"})
        self.ok(former, "DELETE", "account", {"password": PASSWORD, "confirmation": "DELETE"})
        items = self.ok(moderator, "GET", "community/reports")["items"]
        target = next(item for item in items if item["commentId"] == comment["id"])
        self.assertEqual(moderator.call("PUT", f"community/reports/{target['id']}", {"action": "ban"})[0], 409)
        self.assertIsNotNone(other.session()["user"])
        self.ok(moderator, "PUT", f"community/reports/{target['id']}", {"action": "dismiss"})
        self.ok(author, "POST", "community/reports", {"postId": ban_post["id"], "reason": "Acceptance ban check"})
        reports = self.ok(moderator, "GET", "community/reports")
        reports = reports["items"] if isinstance(reports, dict) else reports
        ban_report = next(item for item in reports if item["postId"] == ban_post["id"])
        self.ok(moderator, "PUT", f"community/reports/{ban_report['id']}", {"action": "ban"})
        self.assertIsNone(other.session()["user"])
        banned = other.call("POST", "account/login", {"identifier": "reviewother", "password": PASSWORD})
        unknown = other.call("POST", "account/login", {"identifier": "unknownaccount", "password": PASSWORD})
        incorrect = other.call("POST", "account/login", {"identifier": "reviewauthor", "password": "incorrect"})
        self.assertEqual(banned[0], 401)
        self.assertEqual(banned, unknown)
        self.assertEqual(banned, incorrect)

    def test_05_local_verification_and_failed_delivery_allow_registration_retry(self):
        blocked = Path(self.temp.name) / "blocked-mail"
        blocked.write_text("This file deliberately prevents creating a mail directory.")
        self.stop_api()
        self.start_api({"Accounts__MailDirectory": str(blocked)})
        client = Client(self.base)
        client.session()
        registration = {"username": "deliveryretry", "email": "deliveryretry@example.test", "password": PASSWORD}
        try:
            self.assertEqual(client.call("POST", "account/register", registration)[0], 503)
        finally:
            self.stop_api()
            self.start_api()
        client.session()
        result = self.ok(client, "POST", "account/register", registration)
        self.assertEqual(result["delivery"], "local")
        verification = urllib.parse.urlparse(result["verificationUrl"])
        self.assertEqual(verification.path, "/verify")
        for path in ("account/resend-verification", "account/forgot"):
            response = self.ok(client, "POST", path, {"email": registration["email"]})
            self.assertEqual(set(response), {"message"}, response)
        token = {key: value[0] for key, value in urllib.parse.parse_qs(verification.query).items()}
        self.ok(client, "POST", "account/verify", token)
        self.ok(client, "POST", "account/login", {"identifier": registration["username"], "password": PASSWORD})
        self.assertEqual(client.session()["user"]["username"], registration["username"])

    def test_99_restart_preserves_account_session_post_and_likes(self):
        author, reader = self.account("persistauthor"), self.account("persistreader")
        post = self.post(author, title="Survives API restart")
        path = f"community/posts/{post['id']}"
        self.ok(reader, "PUT", path + "/like", {})
        self.stop_api()
        self.start_api()
        self.assertEqual(author.session()["user"]["username"], "persistauthor")
        thread = self.ok(reader, "GET", path)
        self.assertEqual(thread["post"]["title"], "Survives API restart")
        self.assertEqual(thread["post"]["likeCount"], 1)
        self.assertTrue(thread["post"]["liked"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
