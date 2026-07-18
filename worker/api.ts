import { Hono } from "hono";
import type { Bindings, Variables } from "./types";
import {
  cleanText,
  isResponse,
  jsonError,
  parseOptionalYear,
  requireAdmin,
  requireUser,
  slugify,
} from "./utils";

const api = new Hono<{ Bindings: Bindings; Variables: Variables }>();

const RATINGS = [
  "Crashes at launch or cannot be used.",
  "Only the intro, loading screen, or part of the main menu works.",
  "Main content runs, but major issues prevent normal use.",
  "Main content is playable or usable with only minor issues.",
  "Fully usable with no known compatibility issues.",
] as const;

function uniqueSlug(name: string): string {
  return `${slugify(name)}-${crypto.randomUUID().slice(0, 6)}`;
}

function nullableString(value: unknown, max: number): string | null {
  const text = cleanText(value, max, false);
  return text || null;
}

async function saveImage(
  db: D1Database,
  file: File | null,
  prefix: string,
  maxBytes: number,
): Promise<string | null> {
  if (!file || file.size === 0) return null;
  const acceptedTypes = new Set(["image/png", "image/jpeg", "image/webp"]);
  if (!acceptedTypes.has(file.type)) throw new Error("Only PNG, JPG, and WebP images are accepted.");
  if (file.size > maxBytes) throw new Error(`Image must be smaller than ${Math.round(maxBytes / 1_000_000)} MB.`);
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const key = `${prefix}/${crypto.randomUUID()}.${extension}`;
  await db.prepare(
    "INSERT INTO media (key, content_type, body) VALUES (?, ?, ?)",
  ).bind(key, file.type, await file.arrayBuffer()).run();
  return key;
}

api.get("/meta", (c) =>
  c.json({
    ratings: RATINGS.map((description, index) => ({ rating: index + 1, description })),
    architectures: ["armv6", "armv7", "arm64", "universal", "unknown"],
    contentLicense: {
      name: "CC BY 4.0 International",
      url: "https://creativecommons.org/licenses/by/4.0/",
    },
  }),
);

api.get("/apps", async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT
       apps.id,
       apps.slug,
       apps.name,
       apps.developer,
       apps.release_year,
       apps.icon_key,
       apps.updated_at,
       COUNT(DISTINCT versions.id) AS version_count,
       COUNT(DISTINCT CASE WHEN reports.status = 'approved' THEN reports.id END) AS report_count,
       MAX(CASE WHEN reports.status = 'approved' THEN reports.rating END) AS best_rating,
       GROUP_CONCAT(DISTINCT versions.minimum_ios) AS ios_versions,
       GROUP_CONCAT(DISTINCT versions.architecture) AS architectures
     FROM apps
     LEFT JOIN versions ON versions.app_id = apps.id
     LEFT JOIN reports ON reports.version_id = versions.id
     GROUP BY apps.id
     ORDER BY apps.name COLLATE NOCASE`,
  ).all();

  const statsRows = await c.env.DB.prepare(
    `SELECT best_rating AS rating, COUNT(*) AS count
     FROM (
       SELECT apps.id, MAX(reports.rating) AS best_rating
       FROM apps
       JOIN versions ON versions.app_id = apps.id
       JOIN reports ON reports.version_id = versions.id AND reports.status = 'approved'
       GROUP BY apps.id
     )
     GROUP BY best_rating`,
  ).all<{ rating: number; count: number }>();

  return c.json({
    apps: rows.results.map((row) => ({
      ...row,
      iconUrl: row.icon_key ? `/api/media/${row.icon_key}` : null,
      iosVersions: typeof row.ios_versions === "string" && row.ios_versions ? row.ios_versions.split(",") : [],
      architectures: typeof row.architectures === "string" && row.architectures ? row.architectures.split(",") : [],
    })),
    stats: {
      total: rows.results.length,
      rated: statsRows.results.reduce((sum, row) => sum + Number(row.count), 0),
      ratings: Object.fromEntries(statsRows.results.map((row) => [row.rating, row.count])),
    },
  });
});

api.get("/apps/:slug", async (c) => {
  const app = await c.env.DB.prepare(
    `SELECT apps.*, users.login AS created_by_login
     FROM apps JOIN users ON users.id = apps.created_by
     WHERE apps.slug = ?`,
  )
    .bind(c.req.param("slug"))
    .first<Record<string, unknown>>();
  if (!app) return jsonError(c, 404, "App not found.");

  const versions = await c.env.DB.prepare(
    `SELECT
       versions.*,
       users.login AS created_by_login,
       MAX(CASE WHEN reports.status = 'approved' THEN reports.rating END) AS best_rating,
       COUNT(CASE WHEN reports.status = 'approved' THEN 1 END) AS report_count
     FROM versions
     JOIN users ON users.id = versions.created_by
     LEFT JOIN reports ON reports.version_id = versions.id
     WHERE versions.app_id = ?
     GROUP BY versions.id
     ORDER BY versions.created_at DESC`,
  )
    .bind(app.id)
    .all();

  const user = c.get("user");
  const reports = await c.env.DB.prepare(
    `SELECT
       reports.*,
       versions.version_number,
       versions.display_name,
       users.login AS author_login,
       users.avatar_url AS author_avatar_url,
       users.profile_url AS author_profile_url
     FROM reports
     JOIN versions ON versions.id = reports.version_id
     JOIN users ON users.id = reports.created_by
     WHERE versions.app_id = ?
       AND (reports.status = 'approved' OR reports.created_by = ? OR ? = 1)
     ORDER BY reports.created_at DESC`,
  )
    .bind(app.id, user?.id ?? "", user?.isAdmin ? 1 : 0)
    .all();

  return c.json({
    app: { ...app, iconUrl: app.icon_key ? `/api/media/${app.icon_key}` : null },
    versions: versions.results,
    reports: reports.results.map((report) => ({
      ...report,
      screenshotUrl: report.screenshot_key ? `/api/media/${report.screenshot_key}` : null,
    })),
  });
});

api.get("/media/*", async (c) => {
  const key = c.req.path.slice("/api/media/".length);
  if (!key || key.includes("..")) return jsonError(c, 404, "Media not found.");
  const object = await c.env.DB.prepare(
    "SELECT content_type, body FROM media WHERE key = ?",
  ).bind(key).first<{ content_type: string; body: ArrayBuffer }>();
  if (!object) return jsonError(c, 404, "Media not found.");
  return new Response(object.body, {
    headers: {
      "Content-Type": object.content_type,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

api.post("/admin/apps", async (c) => {
  const admin = requireAdmin(c);
  if (isResponse(admin)) return admin;
  try {
    const data = await c.req.formData();
    const name = cleanText(data.get("name"), 120);
    const developer = cleanText(data.get("developer"), 160);
    const releaseYear = parseOptionalYear(data.get("releaseYear"));
    const iconKey = await saveImage(
      c.env.DB,
      data.get("icon") instanceof File ? data.get("icon") as File : null,
      "app-icons",
      1_000_000,
    );
    const id = crypto.randomUUID();
    const slug = uniqueSlug(name);
    await c.env.DB.prepare(
      `INSERT INTO apps (id, slug, name, developer, release_year, icon_key, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(id, slug, name, developer, releaseYear, iconKey, admin.id)
      .run();
    return c.json({ id, slug }, 201);
  } catch (error) {
    return jsonError(c, 400, error instanceof Error ? error.message : "Could not create app.");
  }
});

api.patch("/admin/apps/:id", async (c) => {
  const admin = requireAdmin(c);
  if (isResponse(admin)) return admin;
  try {
    const data = await c.req.formData();
    const existing = await c.env.DB.prepare("SELECT icon_key FROM apps WHERE id = ?")
      .bind(c.req.param("id"))
      .first<{ icon_key: string | null }>();
    if (!existing) return jsonError(c, 404, "App not found.");
    const name = cleanText(data.get("name"), 120);
    const developer = cleanText(data.get("developer"), 160);
    const releaseYear = parseOptionalYear(data.get("releaseYear"));
    const newIcon = await saveImage(
      c.env.DB,
      data.get("icon") instanceof File ? data.get("icon") as File : null,
      "app-icons",
      1_000_000,
    );
    await c.env.DB.prepare(
      `UPDATE apps SET name = ?, developer = ?, release_year = ?, icon_key = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
    )
      .bind(name, developer, releaseYear, newIcon ?? existing.icon_key, c.req.param("id"))
      .run();
    if (newIcon && existing.icon_key) {
      await c.env.DB.prepare("DELETE FROM media WHERE key = ?").bind(existing.icon_key).run();
    }
    return c.json({ ok: true });
  } catch (error) {
    return jsonError(c, 400, error instanceof Error ? error.message : "Could not update app.");
  }
});

api.post("/admin/apps/:appId/versions", async (c) => {
  const admin = requireAdmin(c);
  if (isResponse(admin)) return admin;
  try {
    const body = await c.req.json<Record<string, unknown>>();
    const architecture = cleanText(body.architecture, 20) as "armv6" | "armv7" | "arm64" | "universal" | "unknown";
    if (!["armv6", "armv7", "arm64", "universal", "unknown"].includes(architecture)) {
      throw new Error("Architecture is invalid.");
    }
    const id = crypto.randomUUID();
    await c.env.DB.prepare(
      `INSERT INTO versions
       (id, app_id, version_number, display_name, bundle_identifier, minimum_ios, architecture, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        c.req.param("appId"),
        cleanText(body.versionNumber, 60),
        cleanText(body.displayName, 120),
        cleanText(body.bundleIdentifier, 180),
        cleanText(body.minimumIos, 20),
        architecture,
        admin.id,
      )
      .run();
    return c.json({ id }, 201);
  } catch (error) {
    return jsonError(c, 400, error instanceof Error ? error.message : "Could not create version.");
  }
});

api.post("/reports", async (c) => {
  const user = requireUser(c);
  if (isResponse(user)) return user;
  try {
    const pending = await c.env.DB.prepare(
      "SELECT COUNT(*) AS count FROM reports WHERE created_by = ? AND status = 'pending'",
    )
      .bind(user.id)
      .first<{ count: number }>();
    if (!user.isAdmin && Number(pending?.count ?? 0) >= 3) {
      return jsonError(c, 409, "You already have three reports waiting for moderation.");
    }
    const data = await c.req.formData();
    const rating = Number(data.get("rating"));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error("Rating is invalid.");
    const scaleHack = cleanText(data.get("scaleHack"), 20) as "yes" | "no" | "not_tested";
    if (!["yes", "no", "not_tested"].includes(scaleHack)) throw new Error("Scale hack result is invalid.");
    const remarks = cleanText(data.get("remarks"), 2000, rating <= 2);
    const screenshotKey = await saveImage(
      c.env.DB,
      data.get("screenshot") instanceof File ? data.get("screenshot") as File : null,
      "report-screenshots",
      1_000_000,
    );
    const id = crypto.randomUUID();
    const status = user.isAdmin ? "approved" : "pending";
    await c.env.DB.prepare(
      `INSERT INTO reports
       (id, version_id, chronahle_version, operating_system, device, cpu, gpu, scale_hack,
        rating, remarks, screenshot_key, status, created_by, moderated_by, moderated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        cleanText(data.get("versionId"), 80),
        cleanText(data.get("chronahleVersion"), 80),
        cleanText(data.get("operatingSystem"), 100),
        cleanText(data.get("device"), 160),
        cleanText(data.get("cpu"), 160, false),
        cleanText(data.get("gpu"), 160),
        scaleHack,
        rating,
        remarks,
        screenshotKey,
        status,
        user.id,
        user.isAdmin ? user.id : null,
        user.isAdmin ? new Date().toISOString() : null,
      )
      .run();
    await c.env.DB.prepare(
      `UPDATE apps SET updated_at = CURRENT_TIMESTAMP
       WHERE id = (SELECT app_id FROM versions WHERE id = ?)`,
    )
      .bind(cleanText(data.get("versionId"), 80))
      .run();
    return c.json({ id, status }, 201);
  } catch (error) {
    return jsonError(c, 400, error instanceof Error ? error.message : "Could not submit report.");
  }
});

api.get("/admin/moderation", async (c) => {
  const admin = requireAdmin(c);
  if (isResponse(admin)) return admin;
  const rows = await c.env.DB.prepare(
    `SELECT reports.*, users.login AS author_login, users.avatar_url AS author_avatar_url,
            versions.version_number, versions.display_name, apps.name AS app_name, apps.slug AS app_slug
     FROM reports
     JOIN users ON users.id = reports.created_by
     JOIN versions ON versions.id = reports.version_id
     JOIN apps ON apps.id = versions.app_id
     WHERE reports.status = 'pending'
     ORDER BY reports.created_at ASC`,
  ).all();
  return c.json({ reports: rows.results.map((row) => ({
    ...row,
    screenshotUrl: row.screenshot_key ? `/api/media/${row.screenshot_key}` : null,
  })) });
});

api.post("/admin/reports/:id/:action", async (c) => {
  const admin = requireAdmin(c);
  if (isResponse(admin)) return admin;
  const action = c.req.param("action");
  if (action !== "approve" && action !== "reject") return jsonError(c, 404, "Action not found.");
  const status = action === "approve" ? "approved" : "rejected";
  const report = await c.env.DB.prepare("SELECT id FROM reports WHERE id = ? AND status = 'pending'")
    .bind(c.req.param("id"))
    .first();
  if (!report) return jsonError(c, 404, "Pending report not found.");
  await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE reports SET status = ?, moderated_by = ?, moderated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    ).bind(status, admin.id, c.req.param("id")),
    c.env.DB.prepare(
      `INSERT INTO moderation_log (id, report_id, action, actor_id) VALUES (?, ?, ?, ?)`,
    ).bind(crypto.randomUUID(), c.req.param("id"), status, admin.id),
  ]);
  return c.json({ ok: true });
});

export default api;
