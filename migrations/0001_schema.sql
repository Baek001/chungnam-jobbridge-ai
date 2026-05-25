PRAGMA defer_foreign_keys = true;

CREATE TABLE IF NOT EXISTS agent_sessions (
  id TEXT PRIMARY KEY,
  mode TEXT DEFAULT 'cloudflare_pages',
  metadata TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS service_accounts (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  account_type TEXT NOT NULL DEFAULT 'seeker',
  display_name TEXT,
  linked_profile_id TEXT,
  metadata TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS seeker_profiles (
  id TEXT PRIMARY KEY,
  session_id TEXT REFERENCES agent_sessions(id),
  name TEXT NOT NULL,
  email TEXT,
  home_district TEXT,
  desired_role TEXT,
  career_years TEXT,
  skills TEXT DEFAULT '[]',
  skill_gaps TEXT DEFAULT '[]',
  target_districts TEXT DEFAULT '[]',
  commute_limit_minutes INTEGER,
  desired_work_type TEXT,
  salary_expectation TEXT,
  avoid_conditions TEXT DEFAULT '[]',
  raw_profile TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS company_profiles (
  id TEXT PRIMARY KEY,
  session_id TEXT REFERENCES agent_sessions(id),
  company_name TEXT NOT NULL,
  contact_name TEXT,
  email TEXT,
  office_district TEXT,
  industry_code TEXT,
  industry_name TEXT,
  position TEXT,
  required_skills TEXT DEFAULT '[]',
  nice_to_have TEXT DEFAULT '[]',
  work_policy TEXT,
  salary_range TEXT,
  training_support INTEGER DEFAULT 0,
  raw_profile TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS match_runs (
  id TEXT PRIMARY KEY,
  session_id TEXT REFERENCES agent_sessions(id),
  seeker_profile_id TEXT REFERENCES seeker_profiles(id),
  company_profile_id TEXT REFERENCES company_profiles(id),
  total_score REAL,
  recommendation TEXT,
  risk_level TEXT,
  score_breakdown TEXT DEFAULT '{}',
  jobbridge_report TEXT DEFAULT '{}',
  gemini_report TEXT DEFAULT '{}',
  raw_input TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS recommendation_runs (
  id TEXT PRIMARY KEY,
  session_id TEXT REFERENCES agent_sessions(id),
  actor_type TEXT NOT NULL,
  actor_profile_id TEXT,
  status TEXT DEFAULT 'completed',
  total_candidates INTEGER DEFAULT 0,
  top_score REAL,
  summary TEXT,
  raw_input TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS recommendation_items (
  id TEXT PRIMARY KEY,
  recommendation_run_id TEXT REFERENCES recommendation_runs(id) ON DELETE CASCADE,
  match_run_id TEXT REFERENCES match_runs(id),
  rank INTEGER NOT NULL,
  seeker_profile_id TEXT REFERENCES seeker_profiles(id),
  company_profile_id TEXT REFERENCES company_profiles(id),
  seeker_score REAL,
  company_score REAL,
  public_data_score REAL,
  final_score REAL,
  recommendation_grade TEXT,
  negotiation_potential TEXT,
  conflicts TEXT DEFAULT '[]',
  explanation TEXT,
  agent_events TEXT DEFAULT '[]',
  raw_item TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS agent_events (
  id TEXT PRIMARY KEY,
  session_id TEXT REFERENCES agent_sessions(id),
  match_run_id TEXT REFERENCES match_runs(id),
  recommendation_run_id TEXT REFERENCES recommendation_runs(id),
  agent_role TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public_data_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  provider TEXT,
  url TEXT,
  format TEXT,
  use_purpose TEXT,
  status TEXT,
  caution TEXT,
  raw_json TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS occupation_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id TEXT UNIQUE NOT NULL,
  major_name TEXT,
  middle_name TEXT,
  minor_name TEXT,
  source_id TEXT,
  raw_json TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS worknet_occupation_classes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  know_major TEXT,
  know_middle TEXT,
  know_minor TEXT,
  know_detail TEXT,
  know_subdetail TEXT,
  occupation_name TEXT,
  source_id TEXT,
  raw_json TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS wage_statistics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  occupation_name TEXT NOT NULL,
  wage_top25 REAL,
  wage_median REAL,
  wage_bottom25 REAL,
  source_id TEXT,
  raw_json TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS employment_market_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  metric_id TEXT UNIQUE NOT NULL,
  role_category TEXT NOT NULL,
  aliases TEXT DEFAULT '[]',
  occupation_code_hint TEXT,
  market_score REAL,
  mismatch_risk TEXT,
  source_id TEXT,
  evidence TEXT,
  raw_json TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS training_programs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  program_id TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  provider TEXT,
  skills TEXT DEFAULT '[]',
  recommendation_score REAL,
  source_id TEXT,
  evidence TEXT,
  raw_json TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_occupation_codes_names ON occupation_codes(major_name, middle_name, minor_name);
CREATE INDEX IF NOT EXISTS idx_worknet_occupation_name ON worknet_occupation_classes(occupation_name);
CREATE INDEX IF NOT EXISTS idx_wage_occupation_name ON wage_statistics(occupation_name);
CREATE INDEX IF NOT EXISTS idx_market_role_category ON employment_market_metrics(role_category);
CREATE INDEX IF NOT EXISTS idx_match_session ON match_runs(session_id);
CREATE INDEX IF NOT EXISTS idx_recommendation_session ON recommendation_runs(session_id);
CREATE INDEX IF NOT EXISTS idx_service_accounts_username ON service_accounts(username);
