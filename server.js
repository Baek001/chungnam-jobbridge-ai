require("dotenv").config();
const express = require("express");
const crypto = require("crypto");
const path = require("path");
const packageJson = require("./package.json");
const { getDb } = require("./db");
const { analyzeMatchWithGemini, hasGeminiKey, GEMINI_MODEL } = require("./lib/gemini");
const {
  loadEmploymentDataSources,
  seedReferenceData,
  getEmploymentDataSummary,
  calculateJobBridge,
  extractSeeker,
  extractCompany,
} = require("./lib/employment-data-service");
const {
  REFERENCE_SEEKERS,
  REFERENCE_COMPANIES,
  normalizeLimit,
  buildRecommendationItem,
  buildRunEvents,
} = require("./lib/recommendation-engine");

// nosemgrep: javascript.express.security.audit.express-check-csurf-middleware-usage.express-check-csurf-middleware-usage -- This MVP API uses JSON requests without cookie-backed browser sessions; production CSRF/cookie policy will be decided before external deployment.
const app = express();
const PORT = process.env.PORT || 8200;
const APP_VERSION = process.env.APP_VERSION || packageJson.version || "0.0.0";
const APP_COMMIT = process.env.APP_COMMIT || process.env.GIT_COMMIT || "local";

app.use(express.json({ limit: "5mb" }));
app.use(express.static(path.join(__dirname, "public")));

function jsonString(value, fallback = {}) {
  try {
    return JSON.stringify(value ?? fallback);
  } catch (_) {
    return JSON.stringify(fallback);
  }
}

function parseJsonValue(value, fallback = null) {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch (_) {
    return fallback;
  }
}

function productId(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

function normalizeArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  if (typeof value === "string" && value.trim()) return value.split(/[,/·\n]/).map((item) => item.trim()).filter(Boolean);
  return [];
}

function parseMinutes(value, fallback = null) {
  if (typeof value === "number") return value;
  const match = String(value || "").match(/\d+/);
  return match ? Number(match[0]) : fallback;
}

function normalizeUsername(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, "_").slice(0, 48);
}

function normalizeAccountType(value) {
  return value === "company" ? "company" : "seeker";
}

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(String(password || ""), salt, 100000, 32, "sha256").toString("hex");
}

function publicAccount(row, sessionId = null, isNew = false) {
  return {
    id: row.id,
    username: row.username,
    accountType: row.account_type,
    displayName: row.display_name,
    linkedProfileId: row.linked_profile_id,
    sessionId,
    isNew,
  };
}

function enterSimpleAccount(db, input = {}) {
  const username = normalizeUsername(input.username || input.id || input.userId);
  const password = String(input.password || "");
  const accountType = normalizeAccountType(input.accountType || input.type);
  if (!username) {
    const err = new Error("아이디가 필요합니다");
    err.statusCode = 400;
    throw err;
  }
  if (!password || password.length < 4) {
    const err = new Error("비밀번호는 4자 이상이어야 합니다");
    err.statusCode = 400;
    throw err;
  }

  const sessionId = ensureProductSession(db, input.sessionId, { source: "simple-auth", username, accountType });
  const existing = db.prepare("SELECT * FROM service_accounts WHERE username = ?").get(username);
  if (existing) {
    const expected = hashPassword(password, existing.password_salt);
    if (expected !== existing.password_hash) {
      const err = new Error("아이디 또는 비밀번호가 맞지 않습니다");
      err.statusCode = 401;
      throw err;
    }
    db.prepare("UPDATE service_accounts SET last_login_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(existing.id);
    return { ok: true, mode: "local-sqlite", account: publicAccount(existing, sessionId, false) };
  }

  const salt = crypto.randomBytes(16).toString("hex");
  const id = productId("account");
  const displayName = String(input.displayName || (accountType === "company" ? "기업 계정" : "구직자 계정")).slice(0, 80);
  db.prepare(`
    INSERT INTO service_accounts
      (id, username, password_hash, password_salt, account_type, display_name, metadata, last_login_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `).run(id, username, hashPassword(password, salt), salt, accountType, displayName, jsonString(input.metadata || {}));
  const row = db.prepare("SELECT * FROM service_accounts WHERE id = ?").get(id);
  return { ok: true, mode: "local-sqlite", account: publicAccount(row, sessionId, true) };
}

function ensureProductSession(db, sessionId, metadata = {}) {
  const id = sessionId && String(sessionId).startsWith("session_") ? sessionId : productId("session");
  const existing = db.prepare("SELECT id FROM agent_sessions WHERE id = ?").get(id);
  if (!existing) {
    db.prepare("INSERT INTO agent_sessions (id, mode, metadata) VALUES (?, ?, ?)").run(id, "local_product", jsonString(metadata));
  }
  return id;
}

function normalizeProductSeeker(raw = {}) {
  const seeker = extractSeeker({
    ...raw,
    homeDistrict: raw.homeDistrict || raw.home_district || raw.district,
    careerGoal: raw.careerGoal || raw.desiredRole || raw.role,
    skills: raw.skills || raw.skillSet,
    skillGaps: raw.skillGaps || raw.skill_gaps || raw.gaps,
    commuteLimitMinutes: raw.commuteLimitMinutes || raw.commute || raw.commute_limit_minutes,
    desiredWorkType: raw.desiredWorkType || raw.workType || raw.desired_work_type,
  });
  return {
    ...seeker,
    email: raw.email || "",
    yearsExp: raw.yearsExp || raw.careerYears || raw.career_years || "",
    commuteLimitMinutes: parseMinutes(seeker.commuteLimitMinutes, 45),
    skills: normalizeArray(seeker.skills),
    skillGaps: normalizeArray(seeker.skillGaps),
    targetDistricts: normalizeArray(seeker.targetDistricts),
    avoidConditions: normalizeArray(seeker.avoidConditions),
  };
}

function normalizeProductCompany(raw = {}) {
  const company = extractCompany({
    ...raw,
    name: raw.name || raw.company || raw.companyName || raw.company_name,
    officeDistrict: raw.officeDistrict || raw.office_district || raw.district,
    requiredSkills: raw.requiredSkills || raw.required_skills || raw.skills,
    niceToHave: raw.niceToHave || raw.nice_to_have,
    workPolicy: raw.workPolicy || raw.work_policy,
    salaryRange: raw.salaryRange || raw.salary_range,
    trainingSupport: raw.trainingSupport || raw.training_support,
  });
  return {
    ...company,
    contact: raw.contact || raw.contactName || raw.contact_name || "",
    email: raw.email || "",
    requiredSkills: normalizeArray(company.requiredSkills),
    niceToHave: normalizeArray(company.niceToHave),
    trainingSupport: Boolean(company.trainingSupport),
  };
}

function seekerRowToPayload(row) {
  return normalizeProductSeeker({
    name: row.name,
    email: row.email,
    homeDistrict: row.home_district,
    desiredRole: row.desired_role,
    yearsExp: row.career_years,
    skills: parseJsonValue(row.skills, []),
    skillGaps: parseJsonValue(row.skill_gaps, []),
    targetDistricts: parseJsonValue(row.target_districts, []),
    commuteLimitMinutes: row.commute_limit_minutes,
    desiredWorkType: row.desired_work_type,
    salaryExpectation: row.salary_expectation,
    avoidConditions: parseJsonValue(row.avoid_conditions, []),
  });
}

function companyRowToPayload(row) {
  return normalizeProductCompany({
    name: row.company_name,
    contact: row.contact_name,
    email: row.email,
    officeDistrict: row.office_district,
    industryCode: row.industry_code,
    industry: row.industry_name,
    position: row.position,
    requiredSkills: parseJsonValue(row.required_skills, []),
    niceToHave: parseJsonValue(row.nice_to_have, []),
    workPolicy: row.work_policy,
    salaryRange: row.salary_range,
    trainingSupport: Boolean(row.training_support),
  });
}

function scoreBreakdown(jobbridgeFit) {
  return {
    baseInterviewScore: jobbridgeFit.baseInterviewScore,
    occupationFit: jobbridgeFit.occupationFit,
    skillFit: jobbridgeFit.skillFit,
    wageFit: jobbridgeFit.wageFit,
    marketFit: jobbridgeFit.marketFit,
    trainingOrAdjustmentFit: jobbridgeFit.trainingOrAdjustmentFit,
    totalScore: jobbridgeFit.overallScore,
  };
}

function buildProductReport(jobbridgeFit) {
  return {
    scoreBreakdown: scoreBreakdown(jobbridgeFit),
    evidence: jobbridgeFit.evidence,
    dataSources: jobbridgeFit.dataSources,
    risks: jobbridgeFit.riskReasons,
    candidateActions: jobbridgeFit.candidateActions,
    companyActions: jobbridgeFit.companyActions,
    disclaimer: jobbridgeFit.disclaimer,
    generatedAt: jobbridgeFit.generatedAt,
  };
}

function saveProductSeekerProfile(db, sessionId, input = {}) {
  const seeker = normalizeProductSeeker(input);
  if (!seeker.name) {
    const err = new Error("구직자 이름이 필요합니다");
    err.statusCode = 400;
    throw err;
  }
  const id = productId("seeker");
  db.prepare(`
    INSERT INTO seeker_profiles
      (id, session_id, name, email, home_district, desired_role, career_years, skills, skill_gaps, target_districts, commute_limit_minutes, desired_work_type, salary_expectation, avoid_conditions, raw_profile)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    sessionId,
    seeker.name,
    seeker.email || null,
    seeker.homeDistrict || null,
    seeker.role || seeker.careerGoal || null,
    seeker.yearsExp || null,
    jsonString(seeker.skills, []),
    jsonString(seeker.skillGaps, []),
    jsonString(seeker.targetDistricts, []),
    seeker.commuteLimitMinutes || null,
    seeker.desiredWorkType || null,
    seeker.salaryExpectation || null,
    jsonString(seeker.avoidConditions, []),
    jsonString(input)
  );
  return { id, seeker };
}

function saveProductCompanyProfile(db, sessionId, input = {}) {
  const company = normalizeProductCompany(input);
  if (!company.name) {
    const err = new Error("회사명이 필요합니다");
    err.statusCode = 400;
    throw err;
  }
  const id = productId("company");
  db.prepare(`
    INSERT INTO company_profiles
      (id, session_id, company_name, contact_name, email, office_district, industry_code, industry_name, position, required_skills, nice_to_have, work_policy, salary_range, training_support, raw_profile)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    sessionId,
    company.name,
    company.contact || null,
    company.email || null,
    company.officeDistrict || null,
    company.industryCode || null,
    company.industry || null,
    company.position || null,
    jsonString(company.requiredSkills, []),
    jsonString(company.niceToHave, []),
    company.workPolicy || null,
    company.salaryRange || null,
    company.trainingSupport ? 1 : 0,
    jsonString(input)
  );
  return { id, company };
}

async function buildAndSaveProductMatch(db, input = {}) {
  let seeker = input.seeker ? normalizeProductSeeker(input.seeker) : null;
  let company = input.company ? normalizeProductCompany(input.company) : null;
  const sessionId = ensureProductSession(db, input.sessionId, { source: "match" });
  const seekerProfileId = input.seekerProfileId || input.seekerId || null;
  const companyProfileId = input.companyProfileId || input.companyId || null;

  if (!seeker && seekerProfileId) {
    const row = db.prepare("SELECT * FROM seeker_profiles WHERE id = ?").get(seekerProfileId);
    if (row) seeker = seekerRowToPayload(row);
  }
  if (!company && companyProfileId) {
    const row = db.prepare("SELECT * FROM company_profiles WHERE id = ?").get(companyProfileId);
    if (row) company = companyRowToPayload(row);
  }
  if (!seeker || !company) throw new Error("구직자와 기업 정보가 모두 필요합니다");

  const jobbridgeFit = calculateJobBridge({ seeker, company, baseInterviewScore: input.baseInterviewScore });
  const geminiReport = await analyzeMatchWithGemini({ seeker, company, jobbridgeFit });
  const id = productId("match");
  const report = buildProductReport(jobbridgeFit);

  db.prepare(`
    INSERT INTO match_runs
      (id, session_id, seeker_profile_id, company_profile_id, total_score, recommendation, risk_level, score_breakdown, jobbridge_report, gemini_report, raw_input)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    sessionId,
    seekerProfileId,
    companyProfileId,
    jobbridgeFit.overallScore,
    jobbridgeFit.recommendation,
    jobbridgeFit.riskLevel,
    jsonString(scoreBreakdown(jobbridgeFit)),
    jsonString(report),
    jsonString(geminiReport),
    jsonString(input)
  );

  const eventInsert = db.prepare("INSERT INTO agent_events (id, session_id, match_run_id, agent_role, event_type, payload) VALUES (?, ?, ?, ?, ?, ?)");
  eventInsert.run(productId("event"), sessionId, id, "public_data", "score_calculated", jsonString(scoreBreakdown(jobbridgeFit)));
  eventInsert.run(productId("event"), sessionId, id, "gemini", geminiReport.status === "ok" ? "analysis_generated" : "analysis_fallback", jsonString(geminiReport));

  const result = {
    ok: true,
    mode: "local-sqlite",
    matchRunId: id,
    sessionId,
    seekerProfileId,
    companyProfileId,
    seeker,
    company,
    totalScore: jobbridgeFit.overallScore,
    recommendation: jobbridgeFit.recommendation,
    riskLevel: jobbridgeFit.riskLevel,
    scoreBreakdown: scoreBreakdown(jobbridgeFit),
    jobbridgeReport: report,
    geminiReport,
    createdAt: new Date().toISOString(),
  };
  result.preFinalInterviewPackage = buildPreFinalInterviewPackage({ matchResult: result, seeker, company });
  return result;
}

function seedReferenceRecommendationPool(db) {
  const sessionId = ensureProductSession(db, "session_seed_public_pool", { source: "recommendation-reference-pool" });
  const insertSeeker = db.prepare(`
    INSERT OR IGNORE INTO seeker_profiles
      (id, session_id, name, email, home_district, desired_role, career_years, skills, skill_gaps, target_districts, commute_limit_minutes, desired_work_type, salary_expectation, avoid_conditions, raw_profile)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const raw of REFERENCE_SEEKERS) {
    const seeker = normalizeProductSeeker(raw);
    insertSeeker.run(
      raw.id,
      sessionId,
      seeker.name,
      seeker.email || null,
      seeker.homeDistrict || null,
      seeker.role || seeker.careerGoal || null,
      seeker.yearsExp || null,
      jsonString(seeker.skills, []),
      jsonString(seeker.skillGaps, []),
      jsonString(seeker.targetDistricts, []),
      seeker.commuteLimitMinutes || null,
      seeker.desiredWorkType || null,
      seeker.salaryExpectation || null,
      jsonString(seeker.avoidConditions, []),
      jsonString(raw)
    );
  }

  const insertCompany = db.prepare(`
    INSERT OR IGNORE INTO company_profiles
      (id, session_id, company_name, contact_name, email, office_district, industry_code, industry_name, position, required_skills, nice_to_have, work_policy, salary_range, training_support, raw_profile)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const raw of REFERENCE_COMPANIES) {
    const company = normalizeProductCompany(raw);
    insertCompany.run(
      raw.id,
      sessionId,
      company.name,
      company.contact || null,
      company.email || null,
      company.officeDistrict || null,
      company.industryCode || null,
      company.industry || null,
      company.position || null,
      jsonString(company.requiredSkills, []),
      jsonString(company.niceToHave, []),
      company.workPolicy || null,
      company.salaryRange || null,
      company.trainingSupport ? 1 : 0,
      jsonString(raw)
    );
  }
}

function listCompanyRows(db) {
  seedReferenceRecommendationPool(db);
  return db.prepare("SELECT * FROM company_profiles ORDER BY created_at ASC, company_name ASC").all();
}

function listSeekerRows(db) {
  seedReferenceRecommendationPool(db);
  return db.prepare("SELECT * FROM seeker_profiles ORDER BY created_at ASC, name ASC").all();
}

function findSeekerById(db, id) {
  if (!id) return null;
  const row = db.prepare("SELECT * FROM seeker_profiles WHERE id = ?").get(id);
  return row ? { row, profile: seekerRowToPayload(row) } : null;
}

function findCompanyById(db, id) {
  if (!id) return null;
  const row = db.prepare("SELECT * FROM company_profiles WHERE id = ?").get(id);
  return row ? { row, profile: companyRowToPayload(row) } : null;
}

function buildRecommendationSummary(actorType, topItem, totalCandidates) {
  const target = actorType === "seeker" ? "회사" : "후보";
  if (!topItem) return `${target} 추천 후보가 없습니다. 프로필 풀을 먼저 생성하세요.`;
  return `${target} ${totalCandidates}개를 탐색했고 1순위 ${topItem.targetName}을 ${topItem.finalScore}점/${topItem.recommendationGrade}로 제안합니다.`;
}

async function buildAndSaveRecommendations(db, input = {}) {
  const actorType = input.actorType === "company" ? "company" : "seeker";
  const limit = normalizeLimit(input.limit);
  const sessionId = ensureProductSession(db, input.sessionId, { source: "recommendations" });
  const profileId = input.profileId || (actorType === "seeker" ? input.seekerProfileId || input.seekerId : input.companyProfileId || input.companyId);

  let actorProfileId = profileId || null;
  let actor = null;
  let candidates = [];

  if (actorType === "seeker") {
    const found = findSeekerById(db, profileId);
    actor = input.seeker ? normalizeProductSeeker(input.seeker) : found?.profile;
    if (!actor) throw new Error("추천을 실행할 구직자 프로필이 필요합니다");
    actorProfileId = found?.row.id || actorProfileId;
    candidates = listCompanyRows(db).map((row) => ({ row, profile: companyRowToPayload(row) }));
  } else {
    const found = findCompanyById(db, profileId);
    actor = input.company ? normalizeProductCompany(input.company) : found?.profile;
    if (!actor) throw new Error("추천을 실행할 기업 프로필이 필요합니다");
    actorProfileId = found?.row.id || actorProfileId;
    candidates = listSeekerRows(db).map((row) => ({ row, profile: seekerRowToPayload(row) }));
  }

  const totalCandidates = candidates.length;
  const ranked = candidates
    .map((candidate) => {
      const seeker = actorType === "seeker" ? actor : candidate.profile;
      const company = actorType === "seeker" ? candidate.profile : actor;
      const jobbridgeFit = calculateJobBridge({ seeker, company, baseInterviewScore: input.baseInterviewScore });
      return buildRecommendationItem({
        actorType,
        seeker,
        company,
        seekerProfileId: actorType === "seeker" ? actorProfileId : candidate.row.id,
        companyProfileId: actorType === "seeker" ? candidate.row.id : actorProfileId,
        jobbridgeFit,
        poolCount: totalCandidates,
      });
    })
    .sort((a, b) => b.finalScore - a.finalScore)
    .map((item, index) => ({ ...item, rank: index + 1, agentEvents: item.agentEvents.map((event) => ({ ...event, payload: { ...(event.payload || {}), rank: index + 1 } })) }));

  const recommendations = ranked.slice(0, limit);
  const topItem = recommendations[0] || null;
  let geminiReport = null;
  if (topItem) {
    const jobbridgeFitForGemini = calculateJobBridge({ seeker: topItem.seeker, company: topItem.company });
    geminiReport = await analyzeMatchWithGemini({ seeker: topItem.seeker, company: topItem.company, jobbridgeFit: jobbridgeFitForGemini });
    topItem.geminiReport = geminiReport;
  }

  const runEvents = buildRunEvents({ actorType, actorName: actor.name || actor.companyName || actor.company || actor.contact, totalCandidates, topItem });
  const recommendationRunId = productId("rec");
  const summary = buildRecommendationSummary(actorType, topItem, totalCandidates);

  db.prepare(`
    INSERT INTO recommendation_runs
      (id, session_id, actor_type, actor_profile_id, status, total_candidates, top_score, summary, raw_input)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    recommendationRunId,
    sessionId,
    actorType,
    actorProfileId,
    "completed",
    totalCandidates,
    topItem?.finalScore || null,
    summary,
    jsonString(input)
  );

  const itemInsert = db.prepare(`
    INSERT INTO recommendation_items
      (id, recommendation_run_id, rank, seeker_profile_id, company_profile_id, seeker_score, company_score, public_data_score, final_score, recommendation_grade, negotiation_potential, conflicts, explanation, agent_events, raw_item)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of recommendations) {
    itemInsert.run(
      productId("rec_item"),
      recommendationRunId,
      item.rank,
      item.seekerProfileId,
      item.companyProfileId,
      item.seekerScore,
      item.companyScore,
      item.publicDataScore,
      item.finalScore,
      item.recommendationGrade,
      item.negotiationPotential,
      jsonString(item.conflicts, []),
      item.explanation,
      jsonString(item.agentEvents, []),
      jsonString(item)
    );
  }

  const eventInsert = db.prepare("INSERT INTO agent_events (id, session_id, recommendation_run_id, agent_role, event_type, payload) VALUES (?, ?, ?, ?, ?, ?)");
  for (const event of [...runEvents, ...recommendations.flatMap((item) => item.agentEvents)]) {
    eventInsert.run(productId("event"), sessionId, recommendationRunId, event.agentRole, event.eventType, jsonString(event));
  }

  return {
    ok: true,
    mode: "local-sqlite",
    persistenceStatus: "saved",
    recommendationRunId,
    actorType,
    profileId: actorProfileId,
    sessionId,
    totalCandidates,
    summary,
    recommendations,
    bilateralBoard: recommendations,
    agentEvents: runEvents,
    geminiReport,
    createdAt: new Date().toISOString(),
  };
}

function buildPreFinalInterviewPackage({ topItem = null, matchResult = null, seeker = {}, company = {} }) {
  const report = matchResult?.jobbridgeReport || topItem?.jobbridgeReport || {};
  const conflicts = topItem?.conflicts || [];
  const risks = report.risks || conflicts.map((conflict) => conflict.detail).filter(Boolean);
  const negotiationPoints = [
    ...conflicts.map((conflict) => `${conflict.label}: ${conflict.detail}`),
    ...(risks || []).slice(0, 3),
  ].filter(Boolean);
  const score = topItem?.finalScore || matchResult?.totalScore || 0;
  const grade = topItem?.recommendationGrade || matchResult?.recommendation || "검토 가능";
  const seekerName = seeker.name || topItem?.seeker?.name || "구직자";
  const companyName = company.name || topItem?.company?.name || topItem?.company?.companyName || "기업";
  return {
    status: score >= 82 ? "ready_for_pre_final_interview" : "needs_condition_adjustment",
    headline: `${seekerName} ↔ ${companyName}: ${grade} (${score}점)`,
    reportRole: "에이전트가 탐색·점수화·조건 조율을 마친 뒤 제공하는 보조 근거 요약입니다.",
    agentWorkflow: [
      "구직자 에이전트가 희망 직무·역량·근무조건을 구조화했습니다.",
      "기업 에이전트가 채용 직무·필수역량·보상 조건을 구조화했습니다.",
      "충남 공공데이터 에이전트가 지역 산업·직종·임금·훈련 근거를 확인했습니다.",
      "조건 조율 에이전트가 면접 전 확인해야 할 충돌 조건을 분리했습니다.",
      "최종면접 전 패키지로 질문·협상 포인트·다음 행동을 정리했습니다.",
    ],
    negotiationPoints: negotiationPoints.length ? negotiationPoints : ["큰 조건 충돌 없이 바로 대화 가능한 매칭으로 분류했습니다."],
    seekerBrief: report.candidateActions || ["희망조건, 업무범위, 합류 가능 일정을 확인하세요."],
    companyBrief: report.companyActions || ["면접 전 검증 질문과 온보딩 가능 범위를 확인하세요."],
    interviewChecklist: [
      "실제 수행 업무와 첫 90일 목표가 서로 맞는지 확인",
      "필수역량 갭이 있다면 교육형 온보딩 또는 과제 검증 방식 합의",
      "보상 범위, 근무형태, 출퇴근/원격 조건을 면접 전에 재확인",
      "최종면접 전에 구직자 질문 3개와 기업 검증 질문 3개를 확정",
    ],
    disclaimers: [
      "충남잡브릿지 AI는 채용 확정이나 합격을 보장하지 않습니다.",
      "최종 판단과 최종면접 진행 여부는 구직자와 기업이 직접 결정합니다.",
    ],
  };
}

async function buildAndSaveDemoFlow(db, input = {}) {
  let accountRow = null;
  let auth = null;
  if (input.accountId) {
    accountRow = db.prepare("SELECT * FROM service_accounts WHERE id = ?").get(input.accountId);
  }
  if (!accountRow && input.username && input.password) {
    auth = enterSimpleAccount(db, input);
    accountRow = db.prepare("SELECT * FROM service_accounts WHERE id = ?").get(auth.account.id);
  }
  if (!accountRow) {
    auth = enterSimpleAccount(db, {
      username: `demo_${Date.now()}_${crypto.randomBytes(2).toString("hex")}`,
      password: "demo-password",
      accountType: "seeker",
      displayName: "충남 데모 구직자",
      metadata: { source: "zero-input-demo" },
    });
    accountRow = db.prepare("SELECT * FROM service_accounts WHERE id = ?").get(auth.account.id);
  }

  const sessionId = ensureProductSession(db, input.sessionId || auth?.account?.sessionId, { source: "zero-input-agent-demo", accountId: accountRow.id });
  const seekerRaw = {
    name: accountRow.display_name || "데모 구직자",
    email: `${accountRow.username}@chungnam-jobbridge.demo`,
    homeDistrict: "아산시",
    desiredRole: "AI 데이터 분석가",
    yearsExp: "3년차",
    skills: ["Python", "SQL", "데이터 분석", "공공데이터"],
    skillGaps: ["ML", "BI"],
    targetDistricts: ["천안시", "아산시", "서산시"],
    commuteLimitMinutes: 45,
    desiredWorkType: "하이브리드",
    salaryExpectation: "4200만원 이상",
    avoidConditions: ["장거리 통근", "교육 없는 즉시 투입"],
    demoProfile: true,
  };
  const savedSeeker = saveProductSeekerProfile(db, sessionId, seekerRaw);
  db.prepare("UPDATE service_accounts SET linked_profile_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(savedSeeker.id, accountRow.id);

  const seekerRecommendations = await buildAndSaveRecommendations(db, {
    sessionId,
    actorType: "seeker",
    profileId: savedSeeker.id,
    limit: normalizeLimit(input.limit || 3),
    source: "zero-input-demo",
  });
  const topItem = seekerRecommendations.recommendations[0] || null;
  const matchResult = topItem ? await buildAndSaveProductMatch(db, {
    sessionId,
    seekerProfileId: savedSeeker.id,
    companyProfileId: topItem.companyProfileId,
    source: "zero-input-demo",
  }) : null;
  const companyRecommendations = topItem ? await buildAndSaveRecommendations(db, {
    sessionId,
    actorType: "company",
    profileId: topItem.companyProfileId,
    limit: 3,
    source: "zero-input-demo",
  }) : null;
  const packageResult = buildPreFinalInterviewPackage({
    topItem,
    matchResult,
    seeker: savedSeeker.seeker,
    company: topItem?.company || matchResult?.company || {},
  });

  return {
    ok: true,
    mode: "local-sqlite",
    serviceFlow: "zero-input-agent-demo",
    account: publicAccount(db.prepare("SELECT * FROM service_accounts WHERE id = ?").get(accountRow.id), sessionId, Boolean(auth?.account?.isNew)),
    sessionId,
    seekerProfileId: savedSeeker.id,
    companyProfileId: topItem?.companyProfileId || null,
    recommendationRunId: seekerRecommendations.recommendationRunId,
    companyRecommendationRunId: companyRecommendations?.recommendationRunId || null,
    matchRunId: matchResult?.matchRunId || null,
    seeker: savedSeeker.seeker,
    topMatch: topItem,
    seekerRecommendations,
    companyRecommendations,
    match: matchResult,
    preFinalInterviewPackage: packageResult,
    agentEvents: [
      ...(seekerRecommendations.agentEvents || []),
      ...(topItem?.agentEvents || []),
      ...(companyRecommendations?.agentEvents || []),
    ],
    createdAt: new Date().toISOString(),
  };
}

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    service: "Chungnam JobBridge API",
    version: APP_VERSION,
    build: {
      commit: APP_COMMIT,
      source: APP_COMMIT === "local" ? "fallback" : "env",
    },
    runtime: "local-express",
    database: "sqlite",
    aiProvider: hasGeminiKey() ? "google-gemini" : "fallback",
    geminiConfigured: hasGeminiKey(),
    geminiModel: GEMINI_MODEL,
  });
});

app.get("/api/employment-data/sources", (req, res) => {
  res.json({ ok: true, sources: loadEmploymentDataSources() });
});

app.get("/api/employment-data/summary", (req, res) => {
  res.json({ ok: true, ...getEmploymentDataSummary(getDb()) });
});

app.post("/api/jobbridge/score", (req, res) => {
  try {
    const jobbridgeFit = calculateJobBridge(req.body || {});
    res.json({ ok: true, jobbridgeFit, scoreBreakdown: scoreBreakdown(jobbridgeFit), report: buildProductReport(jobbridgeFit) });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || "충남잡브릿지 점수 계산에 실패했습니다" });
  }
});

app.post("/api/auth/enter", (req, res) => {
  try {
    res.json(enterSimpleAccount(getDb(), req.body || {}));
  } catch (err) {
    res.status(err.statusCode || 500).json({ ok: false, error: err.message || "간편 가입에 실패했습니다" });
  }
});

app.post("/api/demo/start", async (req, res) => {
  try {
    res.json(await buildAndSaveDemoFlow(getDb(), req.body || {}));
  } catch (err) {
    res.status(err.statusCode || 500).json({ ok: false, error: err.message || "에이전트 데모 시작에 실패했습니다" });
  }
});

app.post("/api/sessions", (req, res) => {
  const db = getDb();
  const sessionId = ensureProductSession(db, req.body?.sessionId, req.body?.metadata || {});
  res.json({ ok: true, mode: "local-sqlite", session: { id: sessionId } });
});

app.post("/api/seekers", (req, res) => {
  try {
    const db = getDb();
    const input = req.body?.seeker || req.body?.profile || req.body || {};
    const sessionId = ensureProductSession(db, req.body?.sessionId, { source: "seeker.html" });
    const { id, seeker } = saveProductSeekerProfile(db, sessionId, input);
    res.json({ ok: true, mode: "local-sqlite", seekerProfileId: id, sessionId, seeker });
  } catch (err) {
    res.status(err.statusCode || 500).json({ ok: false, error: err.message || "구직자 에이전트 저장에 실패했습니다" });
  }
});

app.post("/api/companies", (req, res) => {
  try {
    const db = getDb();
    const input = req.body?.company || req.body?.profile || req.body || {};
    const sessionId = ensureProductSession(db, req.body?.sessionId, { source: "company.html" });
    const { id, company } = saveProductCompanyProfile(db, sessionId, input);
    res.json({ ok: true, mode: "local-sqlite", companyProfileId: id, sessionId, company });
  } catch (err) {
    res.status(err.statusCode || 500).json({ ok: false, error: err.message || "기업 에이전트 저장에 실패했습니다" });
  }
});

app.post("/api/matches/run", async (req, res) => {
  try {
    const result = await buildAndSaveProductMatch(getDb(), req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || "매칭 생성에 실패했습니다" });
  }
});

app.post("/api/recommendations/run", async (req, res) => {
  try {
    const result = await buildAndSaveRecommendations(getDb(), req.body || {});
    res.json(result);
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message || "추천 실행에 실패했습니다" });
  }
});

app.get("/api/recommendations/:id", (req, res) => {
  const run = getDb().prepare("SELECT * FROM recommendation_runs WHERE id = ?").get(req.params.id);
  if (!run) return res.status(404).json({ ok: false, error: "추천 실행 결과를 찾을 수 없습니다" });
  const rows = getDb().prepare("SELECT * FROM recommendation_items WHERE recommendation_run_id = ? ORDER BY rank ASC").all(req.params.id);
  res.json({
    ok: true,
    recommendationRun: {
      id: run.id,
      sessionId: run.session_id,
      actorType: run.actor_type,
      profileId: run.actor_profile_id,
      totalCandidates: run.total_candidates,
      topScore: run.top_score,
      summary: run.summary,
      createdAt: run.created_at,
    },
    recommendations: rows.map((row) => {
      const rawItem = parseJsonValue(row.raw_item, {});
      return {
        ...rawItem,
        rank: row.rank,
        seekerProfileId: row.seeker_profile_id,
        companyProfileId: row.company_profile_id,
        seekerScore: row.seeker_score,
        companyScore: row.company_score,
        publicDataScore: row.public_data_score,
        finalScore: row.final_score,
        recommendationGrade: row.recommendation_grade,
        negotiationPotential: row.negotiation_potential,
        conflicts: parseJsonValue(row.conflicts, []),
        explanation: row.explanation,
        agentEvents: parseJsonValue(row.agent_events, []),
        rawItem,
      };
    }),
  });
});

app.get("/api/matches/:id", (req, res) => {
  if (req.params.id === "undefined" || req.params.id === "null") {
    return res.status(404).json({ ok: false, error: "매칭 결과를 찾을 수 없습니다" });
  }
  const row = getDb().prepare("SELECT * FROM match_runs WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ ok: false, error: "매칭 결과를 찾을 수 없습니다" });
  res.json({
    ok: true,
    match: {
      id: row.id,
      sessionId: row.session_id,
      seekerProfileId: row.seeker_profile_id,
      companyProfileId: row.company_profile_id,
      totalScore: row.total_score,
      recommendation: row.recommendation,
      riskLevel: row.risk_level,
      scoreBreakdown: parseJsonValue(row.score_breakdown, {}),
      jobbridgeReport: parseJsonValue(row.jobbridge_report, {}),
      geminiReport: parseJsonValue(row.gemini_report, {}),
      createdAt: row.created_at,
    },
  });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ ok: false, error: "서버 오류가 발생했습니다" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Chungnam JobBridge AI server running on http://localhost:${PORT}`);
});
