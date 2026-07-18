import type { Context } from "hono";
import type { AuthUser, Bindings, Variables } from "./types";

const encoder = new TextEncoder();

export const SESSION_COOKIE = "chronahle_appdb_session";

export function randomToken(bytes = 32): string {
  const value = crypto.getRandomValues(new Uint8Array(bytes));
  return base64Url(value);
}

export function base64Url(value: Uint8Array): string {
  let binary = "";
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export async function sha256(value: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return base64Url(new Uint8Array(hash));
}

export function jsonError(
  c: Context<{ Bindings: Bindings; Variables: Variables }>,
  status: 400 | 401 | 403 | 404 | 409 | 413 | 500,
  error: string,
) {
  return c.json({ error }, status);
}

export function requireUser(
  c: Context<{ Bindings: Bindings; Variables: Variables }>,
): AuthUser | Response {
  const user = c.get("user");
  return user ?? jsonError(c, 401, "Sign in with GitHub to continue.");
}

export function requireAdmin(
  c: Context<{ Bindings: Bindings; Variables: Variables }>,
): AuthUser | Response {
  const user = c.get("user");
  if (!user) return jsonError(c, 401, "Sign in with GitHub to continue.");
  if (!user.isAdmin) return jsonError(c, 403, "Administrator access is required.");
  return user;
}

export function slugify(value: string): string {
  const slug = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
  return slug || `app-${crypto.randomUUID().slice(0, 8)}`;
}

export function cleanText(value: unknown, max: number, required = true): string {
  if (typeof value !== "string") {
    if (!required) return "";
    throw new Error("A required text field is missing.");
  }
  const cleaned = value.trim();
  if (required && !cleaned) throw new Error("A required text field is empty.");
  if (cleaned.length > max) throw new Error(`Text exceeds the ${max} character limit.`);
  return cleaned;
}

export function parseOptionalYear(value: unknown): number | null {
  if (value === "" || value === null || value === undefined) return null;
  const year = Number(value);
  if (!Number.isInteger(year) || year < 1970 || year > 2100) {
    throw new Error("Release year is invalid.");
  }
  return year;
}

export function safeRedirectPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

export function isResponse(value: unknown): value is Response {
  return value instanceof Response;
}
