# Account and community operations

Review aspect ratings accept 1–10 in steps of 0.5. Overall remains a whole number.
The HalfStepReviewAspects migration upgrades the four nullable aspect columns to
REAL while preserving existing whole-number ratings. Back up SQLite before applying
the migration, using the procedure below. Specific modelIds in feed queries take
priority over family selections. Both selections use repeated query parameters.

For a new account in local Development without SMTP, registration now offers
**Verify account**. This one action confirms the email token and creates the
cookie session, returning to the requested page or account page. The
`/api/account/verify-local` endpoint requires a valid token for an unconfirmed,
unbanned account and is unavailable outside local development delivery. Already
confirmed accounts and email-change tokens cannot use this sign-in shortcut.

The catalog remains JSON backed. Account and community tables live together in a
separate SQLite database. API startup applies committed EF migrations; failure to
open the database logs an error and leaves catalog routes available. Account and
community operations return 503 when storage is unavailable. A signed-in catalog
request does not query this database.

## Configuration

Use environment variables or .NET user secrets; never commit SMTP credentials,
database files, key rings or delivered messages. The default database and persisted
Data Protection key ring are under the API's ignored `App_Data/` directory. Protect
that directory using the service account's filesystem permissions. Persist it
across deployments. Key files contain sensitive cryptographic material; encrypt
the host volume and restrict backups to operators. Running instances must share
the same key ring and database; SQLite deployments should use a single API instance.

Production requires HTTPS, a same-origin reverse proxy for `/api`, a persistent
writable data directory, and these settings:

| Environment setting | Example / purpose |
|---|---|
| `ConnectionStrings__Community` | `Data Source=/srv/modelatlas/community.db` (absolute path; parent must exist) |
| `Accounts__PublicOrigin` | `https://atlas.example.com` (trusted frontend origin used for mail links) |
| `AllowedHosts` | Production API hostname(s) presented by the reverse proxy; the repository defaults to loopback hosts |
| `Accounts__Smtp__Host` | SMTP relay hostname |
| `Accounts__Smtp__Port` | `587` (TLS required) |
| `Accounts__Smtp__From` | Sender mailbox |
| `Accounts__Smtp__Username` | Relay credential, if required |
| `Accounts__Smtp__Password` | Relay secret |
| `Accounts__ModeratorEmails__0` | Explicit moderator mailbox; further entries use indexes 1, 2, ... |
| `Accounts__RateLimit` | Account requests per remote IP per minute; default 60 |

Identity sessions use HttpOnly, SameSite=Lax cookies, HTTPS-only outside
Development, and an absolute eight-hour expiry. Every account/community request
with a session validates the user's security stamp, ban and confirmed email.
Password reset, verified email change, account deletion and moderation bans revoke
access. Moderator privileges derive only from confirmed email and the server
allowlist. A user cannot request a role during registration or profile updates.
Do not trust arbitrary forwarded IP headers for the rate limiter. A reverse proxy
must enforce its own per-client limits if it presents a shared remote address.

In Development, absent SMTP configuration writes mail JSON files `{to,subject,body}`
to `App_Data/mail/`; override with `Accounts__MailDirectory`. This path is private,
never served by the API. Open the verification/reset link in `body`. The default
development frontend origin is `http://localhost:4200`. Production never silently
falls back to local delivery. Verification/reset links expire after two hours.
If registration delivery fails after insertion, resend verification once delivery
is fixed; no account needs to be recreated.

## Client contract

First call `GET /api/account/session` with cookies enabled. It returns
`{user,csrfToken}`; `user` is null when anonymous. A private session user includes
`id,username,email,emailConfirmed,avatarUrl,isModerator`; public authors exclude
email fields. Send the token in `X-CSRF-TOKEN` on every account/community write,
including registration, login, logout and password flows. Refresh the session after
login/logout or username updates. An invalid token returns `code: "invalid_csrf"`
with status 400 when signed in or 401 when anonymous; refresh and retry only after
checking that the draft still belongs to the same account.

| Method and account path | Body |
|---|---|
| POST `/register` | `{username,email,password,avatarBase64?}` |
| POST `/login` | `{identifier,password}` (username or email) |
| POST `/logout` | `{}` |
| POST `/forgot` | `{email}` |
| POST `/resend-verification` | `{email}` |
| POST `/verify` | `{userId,token}` |
| POST `/reset` | `{userId,token,password}` |
| PUT `/profile` | `{username,email}` |
| POST `/avatar` | multipart form, single file named `file` |
| DELETE group root `/api/account` | `{password,confirmation:"DELETE"}` |

Registration does not sign in; email verification is required before login.
Passwords require at least 12 characters including upper/lower case, digit and
symbol, with maximum 128 characters. Usernames use letters, digits, dash,
underscore and dot, up to 40 characters; `@` is excluded so login identifiers stay
unambiguous. Five failed attempts lock an account for 15 minutes. Forgot/resend
responses do not reveal whether an account exists.

Email updates retain the current address until the new mailbox confirms its
`/verify?userId=...&token=...` link. Confirmation revokes sessions; sign in again.
Reset links use `/reset?userId=...&token=...`. Links are constructed from configured
origin, never the incoming Host header.

Avatar input supports static PNG/JPEG up to 2,000,000 bytes, 4096 pixels per side
and eight megapixels. Registration uses raw base64 (no data URL prefix). Images
are decoded, resized within 256x256, stripped of metadata by PNG reencoding, stored
in SQLite and served with `nosniff`. SVG, unsupported formats, animated images,
malformed data and oversized inputs are rejected. SkiaSharp is MIT licensed;
matching Windows/macOS/Linux native assets are locked in NuGet.

Deletion verifies current password and explicit confirmation. One transaction
removes Identity/profile/avatar data, likes, notifications and submitted reports.
Published posts/comments remain with null authors, preserving conversations and
ratings without account identity. Other users' public text may still mention a
username. Data already captured in operator backups follows backup retention.

## Reproducible schema changes

From repository root (matching .NET 10 SDK required):

```powershell
dotnet restore server/ModelAtlas.Api --locked-mode
dotnet tool install dotnet-ef --tool-path .cache/dotnet-tools --version 10.0.12
.cache/dotnet-tools/dotnet-ef migrations has-pending-model-changes --project server/ModelAtlas.Api --configuration Release
.cache/dotnet-tools/dotnet-ef database update --project server/ModelAtlas.Api --configuration Release
```

Set `ConnectionStrings__Community` to the intended absolute database path before
the update command. Design-time factory reads that variable and never starts the
web host. For new changes use `migrations add NAME --project server/ModelAtlas.Api
--configuration Release --output-dir Accounts/Migrations --namespace ModelAtlas.Api.Migrations`.
Commit the migration, designer and snapshot together. The explicit namespace avoids
conflicting with the `Accounts` endpoint class. Never replace production migration
history with `EnsureCreated` or remove migration files after deployment.

## Backup and restore

Back up the SQLite database with SQLite's online backup API, rather than copying
only the main file while writes are active. Python's standard library is enough:

```python
import sqlite3
with sqlite3.connect('/srv/modelatlas/community.db') as source:
    with sqlite3.connect('/secure-backups/community.db') as target:
        source.backup(target)
with sqlite3.connect('/secure-backups/community.db') as check:
    assert check.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
```

Also back up the persistent `App_Data/keys` directory, encrypted and access
restricted. SMTP secrets belong in the deployment secret store, not the archive.
Set a retention schedule and test restores regularly. Mail files contain bearer
tokens: protect them and remove expired development messages.

To restore: stop the API so no connection remains open; preserve the current
database and key ring as a rollback copy; restore the verified database and its
matching key ring; remove stale `community.db-wal` and `community.db-shm` sidecars
from the stopped destination only; restore permissions; start the API and allow
committed migrations to apply. Verify health/catalog, anonymous session, sign-in,
community feed and moderator access. Restoring an old key ring invalidates cookies
issued with absent keys. Restoring old data may revive previously revoked sessions
and removed accounts: invalidate affected Identity security stamps before exposing
the restored service when the recovery point predates a security action.

Unit verification: `dotnet test server/ModelAtlas.Tests -c Release`. The persistence
test applies actual committed migrations to SQLite, reconnects, checks avatar/user
durability, and verifies transactional deletion/anonymization and private cascades.
Avatar tests validate decode/reencode and malformed/oversized inputs. End-to-end
verification additionally needs real browser cookies, verification mail and CSRF.
