const Database = require("better-sqlite3");
const path = require("path");

const DB_PATH = path.join(__dirname, "chungnam-jobbridge.local.db");
let db = null;

function dropFirstVersionTables(database) {
  database.exec(`
    DROP TABLE IF EXISTS matches;
    DROP TABLE IF EXISTS interviews;
    DROP TABLE IF EXISTS seeker_avatars;
    DROP TABLE IF EXISTS company_avatars;
    DROP TABLE IF EXISTS users;
  `);
}

function ensureSchema(database) {
  dropFirstVersionTables(database);

  database.exec(`
    CREATE TABLE IF NOT EXISTS agent_sessions (
      id TEXT PRIMARY KEY,
      mode TEXT DEFAULT 'local_product',
      metadata TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS service_accounts (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      account_type TEXT NOT NULL DEFAULT 'seeker',
      display_name TEXT,
      linked_profile_id TEXT,
      metadata TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_login_at DATETIME
    )
  `);

  database.exec(`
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS agent_events (
      id TEXT PRIMARY KEY,
      session_id TEXT REFERENCES agent_sessions(id),
      match_run_id TEXT REFERENCES match_runs(id),
      recommendation_run_id TEXT REFERENCES recommendation_runs(id),
      agent_role TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const recommendationItemColumns = database.prepare("PRAGMA table_info(recommendation_items)").all().map((column) => column.name);
  if (!recommendationItemColumns.includes("public_data_score")) {
    database.exec("ALTER TABLE recommendation_items ADD COLUMN public_data_score REAL");
  }

  const agentEventColumns = database.prepare("PRAGMA table_info(agent_events)").all().map((column) => column.name);
  if (!agentEventColumns.includes("recommendation_run_id")) {
    database.exec("ALTER TABLE agent_events ADD COLUMN recommendation_run_id TEXT REFERENCES recommendation_runs(id)");
  }

  database.exec(`
    CREATE TABLE IF NOT EXISTS api_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      endpoint TEXT NOT NULL,
      input_tokens INTEGER DEFAULT 0,
      output_tokens INTEGER DEFAULT 0,
      model TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS occupation_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id TEXT UNIQUE NOT NULL,
      major_name TEXT,
      middle_name TEXT,
      minor_name TEXT,
      source_id TEXT,
      raw_json TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
    CREATE TABLE IF NOT EXISTS wage_statistics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      occupation_name TEXT NOT NULL,
      wage_top25 REAL,
      wage_median REAL,
      wage_bottom25 REAL,
      source_id TEXT,
      raw_json TEXT DEFAULT '{}',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec(`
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
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  database.exec("CREATE INDEX IF NOT EXISTS idx_occupation_codes_names ON occupation_codes(major_name, middle_name, minor_name)");
  database.exec("CREATE INDEX IF NOT EXISTS idx_worknet_occupation_name ON worknet_occupation_classes(occupation_name)");
  database.exec("CREATE INDEX IF NOT EXISTS idx_wage_occupation_name ON wage_statistics(occupation_name)");
  database.exec("CREATE INDEX IF NOT EXISTS idx_market_role_category ON employment_market_metrics(role_category)");
  database.exec("CREATE INDEX IF NOT EXISTS idx_product_seekers_session ON seeker_profiles(session_id)");
  database.exec("CREATE INDEX IF NOT EXISTS idx_product_companies_session ON company_profiles(session_id)");
  database.exec("CREATE INDEX IF NOT EXISTS idx_product_matches_session ON match_runs(session_id)");
  database.exec("CREATE INDEX IF NOT EXISTS idx_product_matches_profiles ON match_runs(seeker_profile_id, company_profile_id)");
  database.exec("CREATE INDEX IF NOT EXISTS idx_recommendation_runs_actor ON recommendation_runs(actor_type, actor_profile_id)");
  database.exec("CREATE INDEX IF NOT EXISTS idx_recommendation_items_run ON recommendation_items(recommendation_run_id, rank)");
  database.exec("CREATE INDEX IF NOT EXISTS idx_agent_events_recommendation ON agent_events(recommendation_run_id)");
  database.exec("CREATE INDEX IF NOT EXISTS idx_service_accounts_username ON service_accounts(username)");
}

function getDb() {
  if (db) return db;
  db = new Database(DB_PATH, { verbose: null });
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  ensureSchema(db);
  return db;
}

module.exports = { getDb, DB_PATH, ensureSchema };
