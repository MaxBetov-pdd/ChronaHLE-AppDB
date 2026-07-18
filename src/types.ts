export type User = {
  id: string;
  githubId: string;
  login: string;
  avatarUrl: string;
  profileUrl: string;
  isAdmin: boolean;
};

export type AppSummary = {
  id: string;
  slug: string;
  name: string;
  developer: string;
  release_year: number | null;
  iconUrl: string | null;
  updated_at: string;
  version_count: number;
  report_count: number;
  best_rating: number | null;
  iosVersions: string[];
  architectures: string[];
};

export type Version = {
  id: string;
  app_id: string;
  version_number: string;
  display_name: string;
  bundle_identifier: string;
  minimum_ios: string;
  architecture: string;
  best_rating: number | null;
  report_count: number;
  created_at: string;
};

export type Report = {
  id: string;
  version_id: string;
  version_number: string;
  display_name: string;
  chronahle_version: string;
  operating_system: string;
  device: string;
  cpu: string;
  gpu: string;
  scale_hack: "yes" | "no" | "not_tested";
  rating: number;
  remarks: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  author_login: string;
  author_avatar_url: string;
  author_profile_url: string;
  screenshotUrl: string | null;
};

export type AppDetail = {
  id: string;
  slug: string;
  name: string;
  developer: string;
  release_year: number | null;
  iconUrl: string | null;
  created_at: string;
  updated_at: string;
  created_by_login: string;
};
