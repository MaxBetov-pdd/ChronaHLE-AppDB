export type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
  SITE_URL: string;
  ADMIN_GITHUB_ID: string;
  ADMIN_GITHUB_LOGIN: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
};

export type AuthUser = {
  id: string;
  githubId: string;
  login: string;
  avatarUrl: string;
  profileUrl: string;
  isAdmin: boolean;
};

export type Variables = {
  user: AuthUser | null;
};
