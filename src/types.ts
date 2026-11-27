export type ListingStatus = "active" | "unverified" | "closed";
export type Arrangement = "remote" | "hybrid" | "onsite";
export type Employment = "full_time" | "part_time" | "contract" | "internship" | "temporary";
export type Level = "entry" | "mid" | "senior";

export interface ScorePart {
  factor: "title" | "entry_level" | "skills" | "recency" | "direct_application";
  points: number;
  max: number;
  reason: string;
}

export interface Job {
  id: string;
  source_id: string;
  title: string;
  company: string;
  location: string | null;
  location_tags: string[];
  country: string | null;
  work_arrangement: Arrangement | null;
  employment_type: Employment | null;
  experience_level: Level | null;
  minimum_experience_years: number | null;
  description: string | null;
  skills: string[];
  posted_at: string | null;
  posted_at_precision: "datetime" | "day" | null;
  updated_at: string | null;
  discovered_at: string;
  last_verified_at: string | null;
  source: string;
  source_label: string;
  source_board: string | null;
  source_url: string;
  apply_url: string;
  direct_application: boolean;
  relevance_score: number;
  relevance_breakdown: ScorePart[];
  title_tier: number;
  listing_status: ListingStatus;
  closed_at: string | null;
  also_listed_on: { source: string; url: string }[];
}

export interface JobsDoc {
  schema_version: number;
  generated_at: string;
  jobs: Job[];
}

export interface SourceResult {
  label: string;
  enabled: boolean;
  status: "ok" | "partial" | "error" | "skipped" | "disabled";
  retrieved: number;
  kept: number;
  duration_ms: number;
  message: string | null;
  warnings: string[];
  last_success: string | null;
}

export interface Metadata {
  schema_version: number;
  timezone: string;
  schedule_utc_cron: string[];
  last_attempted_sync: string;
  last_successful_sync: string | null;
  sync_status: "success" | "partial" | "failed";
  enabled_sources: string[];
  sources: Record<string, SourceResult>;
  source_errors: { source: string; message: string }[];
  total_retrieved: number;
  total_filtered: number | null;
  duplicate_count: number | null;
  total_published: number | null;
  filter_rejections: Record<string, number>;
  dataset_freshness: {
    newest_posted_at: string | null;
    active: number;
    unverified: number;
    closed: number;
    unknown_posting_date: number;
  } | null;
}

export type AppStatus =
  | "not_applied"
  | "interested"
  | "applied"
  | "interview"
  | "assessment"
  | "offer"
  | "rejected"
  | "withdrawn";

export interface TrackerEntry {
  status: AppStatus;
  notes: string;
  appliedOn: string | null; // YYYY-MM-DD
  updatedAt: string;
}

/** The fields kept in localStorage so saved and tracked jobs survive leaving the dataset. */
export type JobSnapshot = Pick<
  Job,
  "id" | "title" | "company" | "location" | "work_arrangement" | "employment_type" | "experience_level" |
  "posted_at" | "posted_at_precision" | "apply_url" | "source_label" | "source_url" | "direct_application" |
  "relevance_score" | "skills"
>;
