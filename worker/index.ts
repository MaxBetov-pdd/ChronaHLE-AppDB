import { getCookie } from "hono/cookie";
import { Hono } from "hono";
import api from "./api";
import auth, { getSessionUser } from "./auth";
import type { Bindings, Variables } from "./types";
import { SESSION_COOKIE } from "./utils";

const app = new Hono<{ Bindings: Bindings; Variables: Variables }>();

app.use("/api/*", async (c, next) => {
  c.set(
    "user",
    await getSessionUser(c.env.DB, getCookie(c, SESSION_COOKIE), c.env.ADMIN_GITHUB_ID),
  );
  const method = c.req.method.toUpperCase();
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    const origin = c.req.header("Origin");
    const requestOrigin = new URL(c.req.url).origin;
    if (origin && origin !== requestOrigin) return c.json({ error: "Cross-origin request blocked." }, 403);
  }
  await next();
});

app.route("/api/auth", auth);
app.route("/api", api);

app.get("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
