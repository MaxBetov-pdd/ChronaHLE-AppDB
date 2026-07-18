import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { Hono, type Context } from "hono";
import type { AuthUser, Bindings, Variables } from "./types";
import {
  jsonError,
  randomToken,
  safeRedirectPath,
  SESSION_COOKIE,
  sha256,
} from "./utils";

type GitHubUser = {
  id: number;
  login: string;
  avatar_url: string;
  html_url: string;
};

const auth = new Hono<{ Bindings: Bindings; Variables: Variables }>();

export async function getSessionUser(
  db: D1Database,
  rawToken: string | undefined,
  adminGitHubId: string,
): Promise<AuthUser | null> {
  if (!rawToken) return null;
  const tokenHash = await sha256(rawToken);
  const row = await db
    .prepare(
      `SELECT users.id, users.github_id, users.login, users.avatar_url, users.profile_url
       FROM sessions
       JOIN users ON users.id = sessions.user_id
       WHERE sessions.token_hash = ? AND sessions.expires_at > CURRENT_TIMESTAMP`,
    )
    .bind(tokenHash)
    .first<{
      id: string;
      github_id: string;
      login: string;
      avatar_url: string;
      profile_url: string;
    }>();
  if (!row) return null;
  return {
    id: row.id,
    githubId: row.github_id,
    login: row.login,
    avatarUrl: row.avatar_url,
    profileUrl: row.profile_url,
    isAdmin: row.github_id === adminGitHubId,
  };
}

async function createSession(
  c: Context<{ Bindings: Bindings; Variables: Variables }>,
  userId: string,
) {
  const rawToken = randomToken();
  const tokenHash = await sha256(rawToken);
  await c.env.DB.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES (?, ?, datetime('now', '+30 days'))`,
  )
    .bind(tokenHash, userId)
    .run();
  setCookie(c, SESSION_COOKIE, rawToken, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

async function upsertGitHubUser(db: D1Database, user: GitHubUser): Promise<string> {
  const githubId = String(user.id);
  const existing = await db
    .prepare("SELECT id FROM users WHERE github_id = ?")
    .bind(githubId)
    .first<{ id: string }>();
  const id = existing?.id ?? crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO users (id, github_id, login, avatar_url, profile_url)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(github_id) DO UPDATE SET
         login = excluded.login,
         avatar_url = excluded.avatar_url,
         profile_url = excluded.profile_url,
         updated_at = CURRENT_TIMESTAMP`,
    )
    .bind(id, githubId, user.login, user.avatar_url, user.html_url)
    .run();
  return id;
}

auth.get("/me", (c) => c.json({ user: c.get("user") }));

auth.get("/github", async (c) => {
  if (!c.env.GITHUB_CLIENT_ID) {
    return jsonError(c, 500, "GitHub OAuth is not configured yet.");
  }
  const state = randomToken();
  const stateHash = await sha256(state);
  const redirectTo = safeRedirectPath(c.req.query("redirect"));
  await c.env.DB.prepare(
    `INSERT INTO oauth_states (state_hash, redirect_to, expires_at)
     VALUES (?, ?, datetime('now', '+10 minutes'))`,
  )
    .bind(stateHash, redirectTo)
    .run();
  const callback = `${c.env.SITE_URL}/api/auth/github/callback`;
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", c.env.GITHUB_CLIENT_ID);
  url.searchParams.set("redirect_uri", callback);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", "read:user");
  return c.redirect(url.toString());
});

auth.get("/github/callback", async (c) => {
  if (!c.env.GITHUB_CLIENT_ID || !c.env.GITHUB_CLIENT_SECRET) {
    return jsonError(c, 500, "GitHub OAuth is not configured yet.");
  }
  const code = c.req.query("code");
  const state = c.req.query("state");
  if (!code || !state) return jsonError(c, 400, "GitHub did not return a valid sign-in response.");
  const stateHash = await sha256(state);
  const savedState = await c.env.DB
    .prepare(
      `DELETE FROM oauth_states
       WHERE state_hash = ? AND expires_at > CURRENT_TIMESTAMP
       RETURNING redirect_to`,
    )
    .bind(stateHash)
    .first<{ redirect_to: string }>();
  if (!savedState) return jsonError(c, 400, "The sign-in request has expired. Please try again.");

  const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: c.env.GITHUB_CLIENT_ID,
      client_secret: c.env.GITHUB_CLIENT_SECRET,
      code,
    }),
  });
  const tokenData = await tokenResponse.json<{ access_token?: string; error_description?: string }>();
  if (!tokenData.access_token) {
    return jsonError(c, 400, tokenData.error_description ?? "GitHub sign-in failed.");
  }
  const userResponse = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${tokenData.access_token}`,
      "User-Agent": "ChronaHLE-AppDB",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!userResponse.ok) return jsonError(c, 400, "Could not read your GitHub profile.");
  const githubUser = await userResponse.json<GitHubUser>();
  const userId = await upsertGitHubUser(c.env.DB, githubUser);
  await createSession(c, userId);
  return c.redirect(`${c.env.SITE_URL}${safeRedirectPath(savedState.redirect_to)}`);
});

auth.post("/logout", async (c) => {
  const rawToken = getCookie(c, SESSION_COOKIE);
  if (rawToken) {
    await c.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(await sha256(rawToken))
      .run();
  }
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return c.json({ ok: true });
});

auth.post("/dev-login", async (c) => {
  const host = new URL(c.req.url).hostname;
  if (host !== "localhost" && host !== "127.0.0.1") {
    return jsonError(c, 404, "Not found.");
  }
  const githubUser: GitHubUser = {
    id: Number(c.env.ADMIN_GITHUB_ID),
    login: c.env.ADMIN_GITHUB_LOGIN,
    avatar_url: `https://avatars.githubusercontent.com/u/${c.env.ADMIN_GITHUB_ID}?v=4`,
    html_url: `https://github.com/${c.env.ADMIN_GITHUB_LOGIN}`,
  };
  const userId = await upsertGitHubUser(c.env.DB, githubUser);
  await createSession(c, userId);
  return c.json({ ok: true });
});

export default auth;
