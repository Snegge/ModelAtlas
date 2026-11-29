import { afterEach, expect, test, vi } from "vitest";
import { CommunityApi } from "../src/app/community/community-api";

afterEach(() => vi.unstubAllGlobals());

function session(id: string | null, csrfToken: string) {
  return Response.json({ user: id ? { id, username: id } : null, csrfToken });
}

test("a rejected CSRF token can be renewed for the same author", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(session("author", "first"))
    .mockResolvedValueOnce(
      Response.json({ code: "invalid_csrf" }, { status: 400 }),
    )
    .mockResolvedValueOnce(session("author", "second"))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);
  const api = new CommunityApi();
  await api.write("PUT", "/api/community/posts/example/like");
  expect(fetch.mock.calls[3][1].headers["X-CSRF-TOKEN"]).toBe("second");
});

test.each([null, "other"])(
  "a changed session (%s) never republishes an author’s draft",
  async (next) => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(session("author", "first"))
      .mockResolvedValueOnce(
        Response.json({ code: "invalid_csrf" }, { status: 400 }),
      )
      .mockResolvedValueOnce(session(next, "second"));
    vi.stubGlobal("fetch", fetch);
    const api = new CommunityApi();
    await expect(
      api.write("POST", "/api/community/posts", { title: "Draft" }),
    ).rejects.toMatchObject({ status: 401 });
    expect(fetch).toHaveBeenCalledTimes(3);
  },
);
