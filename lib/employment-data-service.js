const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "data", "employment");
const SEED_DIR = path.join(DATA_DIR, "seed");

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (_) {
    return fallback;
  }
}

function loadEmploymentDataSources() {
  return readJson(path.join(DATA_DIR, "sources.json"), []);
}

function loadEmploymentSeedData() {
  return {
    sources: loadEmploymentDataSources(),
    occupationCodes: readJson(path.join(SEED_DIR, "occupation-codes.json"), []),
    worknetOccupationClasses: readJson(path.join(SEED_DIR, "worknet-occupation-classes.json"), []),
    wageStatistics: readJson(path.join(SEED_DIR, "wage-statistics.json"), []),
    marketMetrics: readJson(path.join(SEED_DIR, "market-metrics.json"), []),
    trainingPrograms: readJson(path.join(SEED_DIR, "training-programs.json"), []),
  };
}

function clamp(value, min = 0, max = 100) {
  const n = Number.isFinite(Number(value)) ? Number(value) : 0;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function safeParseJson(value, fallback = {}) {
  if (!value) return fallback;
  if (typeof value === "object") return value;
  try { return JSON.parse(value); } catch (_) { return fallback; }
}

function asArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  if (typeof value === "string" && value.trim()) return value.split(/[,/·\n]/).map((item) => item.trim()).filter(Boolean);
  return [];
}

function normalizeText(value) {
  return String(value || "").toLowerCase().replace(/\.js/g, "").replace(/[^a-z0-9가-힣+#]/g, " ").replace(/\s+/g, " ").trim();
}

function tokenIncludes(haystack, needle) {
  const h = normalizeText(haystack);
  const n = normalizeText(needle);
  return Boolean(h && n && (h.includes(n) || n.includes(h)));
}

function extractSeeker(raw = {}) {
  const preferences = safeParseJson(raw.preferences, {});
  const employmentPreferences = safeParseJson(raw.employment_preferences, raw.employmentPreferences || {});
  return {
    name: raw.name || raw.seekerName || raw.full_name || "",
    email: raw.email || "",
    homeDistrict: raw.homeDistrict || raw.home_district || raw.region || employmentPreferences.homeRegion || preferences.home_region || "",
    targetDistricts: asArray(raw.targetDistricts || raw.target_districts || raw.targetRegions || employmentPreferences.targetRegions),
    commuteLimitMinutes: Number(raw.commuteLimitMinutes || raw.commute_limit_minutes || employmentPreferences.commuteLimitMinutes || preferences.commuteLimitMinutes || 45),
    desiredWorkType: raw.desiredWorkType || raw.desired_work_type || raw.workType || preferences.workType || "",
    role: raw.role || raw.desiredRole || raw.careerGoal || raw.desired_role || preferences.role || "",
    yearsExp: raw.yearsExp || raw.careerYears || raw.career_years || "",
    skills: asArray(raw.skills || raw.skillSet || preferences.skills),
    skillGaps: asArray(raw.skillGaps || raw.skill_gaps || raw.gaps || preferences.skillGaps),
    salaryExpectation: raw.salaryExpectation || raw.salary_expectation || raw.expectedSalary || preferences.salaryExpectation || "",
    avoidConditions: asArray(raw.avoidConditions || raw.avoid_conditions || preferences.avoidConditions),
  };
}

function extractCompany(raw = {}) {
  const info = safeParseJson(raw.info, {});
  const employmentRequirements = safeParseJson(raw.employment_requirements, raw.employmentRequirements || {});
  return {
    name: raw.name || raw.company || raw.companyName || raw.company_name || info.name || "",
    contact: raw.contact || raw.contactName || raw.contact_name || "",
    email: raw.email || "",
    officeDistrict: raw.officeDistrict || raw.office_district || raw.region || employmentRequirements.officeRegion || info.officeRegion || "",
    industryCode: raw.industryCode || raw.industry_code || "",
    industry: raw.industry || raw.industryName || raw.industry_name || info.industry || "",
    position: raw.position || raw.role || raw.jobTitle || raw.job_title || employmentRequirements.position || "",
    requiredSkills: asArray(raw.requiredSkills || raw.required_skills || raw.skills || employmentRequirements.requiredSkills),
    niceToHave: asArray(raw.niceToHave || raw.nice_to_have || employmentRequirements.niceToHave),
    workPolicy: raw.workPolicy || raw.work_policy || employmentRequirements.workPolicy || "",
    salaryRange: raw.salaryRange || raw.salary_range || employmentRequirements.salaryRange || "",
    trainingSupport: Boolean(raw.trainingSupport || raw.training_support || employmentRequirements.trainingSupport),
  };
}

function parseSalaryRange(value) {
  const nums = String(value || "").match(/\d{3,5}/g)?.map(Number) || [];
  if (!nums.length) return null;
  if (nums.length === 1) return { min: nums[0], max: nums[0] };
  return { min: Math.min(nums[0], nums[1]), max: Math.max(nums[0], nums[1]) };
}

function skillsMatch(seekerSkills, requiredSkills, niceToHave = []) {
  const seekerTokens = asArray(seekerSkills).map(normalizeText).filter(Boolean);
  const required = asArray(requiredSkills);
  const nice = asArray(niceToHave);
  const matchedRequired = required.filter((skill) => seekerTokens.some((token) => tokenIncludes(token, skill) || tokenIncludes(skill, token)));
  const missingRequired = required.filter((skill) => !matchedRequired.includes(skill));
  const matchedNice = nice.filter((skill) => seekerTokens.some((token) => tokenIncludes(token, skill) || tokenIncludes(skill, token)));
  const base = required.length ? (matchedRequired.length / required.length) * 76 : 70;
  const bonus = nice.length ? (matchedNice.length / nice.length) * 14 : 8;
  return { matchedRequired, missingRequired, matchedNice, score: clamp(base + bonus) };
}

function chooseMarketMetric(seeker, company, seed) {
  const text = [seeker.role, seeker.skills.join(" "), company.position, company.industry, company.requiredSkills.join(" ")].join(" ");
  const metrics = seed.marketMetrics || [];
  return metrics.find((metric) => asArray(metric.aliases).some((alias) => tokenIncludes(text, alias))) || metrics[0] || null;
}

function chooseOccupationEvidence(seeker, company, seed) {
  const text = [seeker.role, company.position, company.industry, seeker.skills.join(" "), company.requiredSkills.join(" ")].join(" ");
  const code = (seed.occupationCodes || []).find((row) => tokenIncludes(text, row.minor) || tokenIncludes(text, row.middle) || tokenIncludes(text, row.major));
  const worknet = (seed.worknetOccupationClasses || []).find((row) => Object.values(row).some((value) => tokenIncludes(text, value)));
  return { code: code || null, worknet: worknet || null };
}

function chooseWageBenchmark(seeker, company, seed) {
  const text = [seeker.role, company.position].join(" ");
  return (seed.wageStatistics || []).find((row) => tokenIncludes(text, row.occupationName)) || null;
}

function calculateOccupationFit(seeker, company, seed) {
  const roleText = normalizeText(seeker.role);
  const positionText = normalizeText(company.position);
  let score = 64;
  if (roleText && positionText && (roleText.includes(positionText) || positionText.includes(roleText))) score += 18;
  const evidence = chooseOccupationEvidence(seeker, company, seed);
  if (evidence.code || evidence.worknet) score += 12;
  const sharedToken = [...asArray(seeker.skills), ...asArray(company.requiredSkills)].some((skill) => tokenIncludes(company.position, skill) || tokenIncludes(seeker.role, skill));
  if (sharedToken) score += 6;
  return { score: clamp(score), evidence };
}

function calculateWageFit(seeker, company, seed) {
  const seekerSalary = parseSalaryRange(seeker.salaryExpectation);
  const companySalary = parseSalaryRange(company.salaryRange);
  const benchmark = chooseWageBenchmark(seeker, company, seed);
  if (!seekerSalary || !companySalary) {
    return { score: 72, benchmark, explanation: "희망임금 또는 제시임금이 불명확해 중립 점수로 처리했습니다." };
  }
  if (seekerSalary.min <= companySalary.max && seekerSalary.min >= companySalary.min) {
    return { score: 88, benchmark, explanation: "희망임금이 기업 제시 범위 안에 있습니다." };
  }
  if (seekerSalary.min <= companySalary.max + 500) {
    return { score: 74, benchmark, explanation: "희망임금과 기업 제시 범위가 조율 가능한 수준입니다." };
  }
  return { score: 52, benchmark, explanation: "희망임금이 기업 제시 상한보다 높아 보상 조율이 필요합니다." };
}

function calculateTrainingFit(seeker, company, skillResult, seed) {
  if (!skillResult.missingRequired.length) return { score: 86, programs: [], explanation: "필수역량 갭이 작아 별도 훈련 연계 부담이 낮습니다." };
  const programs = (seed.trainingPrograms || []).filter((program) => asArray(program.skills).some((skill) => skillResult.missingRequired.some((missing) => tokenIncludes(skill, missing) || tokenIncludes(missing, skill))));
  const score = company.trainingSupport ? 82 : programs.length ? 70 : 58;
  return {
    score: clamp(score),
    programs: programs.slice(0, 3),
    explanation: company.trainingSupport ? "기업이 교육형 온보딩을 허용해 역량 갭을 보완할 여지가 있습니다." : "역량 갭은 확인되며 훈련/온보딩 조율이 필요합니다.",
  };
}

function recommendationFromScore(score, riskLevel) {
  if (score >= 82 && riskLevel !== "high") return "진행 추천";
  if (score >= 68) return "조건 조율 후 검토";
  return "추가 정보 확인 필요";
}

function calculateJobBridge(input = {}, seedData) {
  const seed = seedData || loadEmploymentSeedData();
  const seeker = extractSeeker(input.seeker || input.candidate || input);
  const company = extractCompany(input.company || input.employer || input);
  const baseInterviewScore = clamp(input.baseInterviewScore || 72);

  const occupation = calculateOccupationFit(seeker, company, seed);
  const skillResult = skillsMatch(seeker.skills, company.requiredSkills, company.niceToHave);
  const wage = calculateWageFit(seeker, company, seed);
  const market = chooseMarketMetric(seeker, company, seed);
  const marketFit = clamp(market?.marketScore || 72);
  const training = calculateTrainingFit(seeker, company, skillResult, seed);

  const total = clamp(
    occupation.score * 0.22 +
    skillResult.score * 0.28 +
    wage.score * 0.18 +
    marketFit * 0.18 +
    training.score * 0.14
  );

  const riskReasons = [];
  if (skillResult.missingRequired.length) riskReasons.push(`필수역량 갭: ${skillResult.missingRequired.slice(0, 3).join(", ")}`);
  if (wage.score < 65) riskReasons.push(wage.explanation);
  if (String(company.workPolicy || "").includes("주 5") && /원격|재택|하이브리드/i.test(seeker.desiredWorkType || "")) riskReasons.push("구직자 선호 근무형태와 기업 출근 정책이 충돌할 수 있습니다.");
  if (!occupation.evidence.code && !occupation.evidence.worknet) riskReasons.push("직종코드/워크넷 직업분류 매핑 근거가 약해 추가 직무 확인이 필요합니다.");

  const riskLevel = riskReasons.length >= 3 || total < 62 ? "high" : riskReasons.length ? "medium" : "low";
  const sourceIds = new Set(["chungnam_alldam_portal", "chungnam_manufacturing_companies", "chungnam_youth_employment", "chungnam_employment_labor_statistics", "chungnam_attracted_companies", "kma_asos_weather_observation", "keis_occupation_codes", "keis_worknet_occupation_classification", market?.sourceId, wage.benchmark?.sourceId].filter(Boolean));
  const dataSources = seed.sources.filter((source) => sourceIds.has(source.sourceId));
  const scoreBreakdown = {
    baseInterviewScore,
    occupationFit: occupation.score,
    skillFit: skillResult.score,
    wageFit: wage.score,
    marketFit,
    trainingOrAdjustmentFit: training.score,
    totalScore: total,
  };

  return {
    overallScore: total,
    recommendation: recommendationFromScore(total, riskLevel),
    riskLevel,
    baseInterviewScore,
    occupationFit: occupation.score,
    skillFit: skillResult.score,
    wageFit: wage.score,
    marketFit,
    trainingOrAdjustmentFit: training.score,
    scoreBreakdown,
    evidence: [
      occupation.evidence.code ? `직종코드 매핑: ${occupation.evidence.code.categoryId} ${occupation.evidence.code.minor || occupation.evidence.code.middle || occupation.evidence.code.major}` : null,
      occupation.evidence.worknet ? `워크넷 직업분류 근거: ${occupation.evidence.worknet.KNOW직업명 || occupation.evidence.worknet.KNOW직업중분류명}` : null,
      market ? `시장성 근거: ${market.roleCategory} / ${market.evidence}` : null,
      wage.benchmark ? `직업별 임금정보: ${wage.benchmark.occupationName} 중위 ${wage.benchmark.wageMedian}만원` : wage.explanation,
      training.explanation,
    ].filter(Boolean),
    dataSources,
    riskReasons,
    candidateActions: [
      skillResult.missingRequired.length ? `${skillResult.missingRequired.slice(0, 2).join(", ")} 역량 보완 가능성을 확인하세요.` : "필수역량 일치도가 높습니다. 실제 업무 범위와 성장 기회를 확인하세요.",
      wage.explanation,
    ],
    companyActions: [
      skillResult.missingRequired.length ? "필수역량과 교육형 온보딩 가능 조건을 분리해 검토하세요." : "면접 전 검증 질문과 합류 가능 일정을 확인하세요.",
      market ? `${market.roleCategory} 직무군의 수급 리스크를 감안해 조건 조율안을 준비하세요.` : "직무명을 더 구체화하면 공공데이터 매핑 품질이 높아집니다.",
    ],
    matchedSkills: skillResult.matchedRequired,
    missingSkills: skillResult.missingRequired,
    trainingPrograms: training.programs,
    disclaimer: "충남잡브릿지 AI는 채용을 자동 결정하지 않으며, 충남 공공데이터와 사용자 입력을 바탕으로 사람이 검토할 근거를 정리합니다.",
    generatedAt: new Date().toISOString(),
  };
}

function jsonString(value, fallback = {}) {
  try { return JSON.stringify(value ?? fallback); } catch (_) { return JSON.stringify(fallback); }
}

function seedReferenceData(db, seed = loadEmploymentSeedData()) {
  const tx = db.transaction(() => {
    db.prepare("DELETE FROM public_data_sources").run();
    db.prepare("DELETE FROM occupation_codes").run();
    db.prepare("DELETE FROM worknet_occupation_classes").run();
    db.prepare("DELETE FROM wage_statistics").run();
    db.prepare("DELETE FROM employment_market_metrics").run();
    db.prepare("DELETE FROM training_programs").run();

    const insertSource = db.prepare(`INSERT INTO public_data_sources (source_id, name, provider, url, format, use_purpose, status, caution, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const source of seed.sources) insertSource.run(source.sourceId, source.name, source.provider, source.url, source.format, source.usePurpose, source.status, source.caution, jsonString(source));

    const insertCode = db.prepare(`INSERT INTO occupation_codes (category_id, major_name, middle_name, minor_name, source_id, raw_json) VALUES (?, ?, ?, ?, ?, ?)`);
    for (const row of seed.occupationCodes) insertCode.run(row.categoryId, row.major, row.middle, row.minor, row.sourceId, jsonString(row));

    const insertWorknet = db.prepare(`INSERT INTO worknet_occupation_classes (know_major, know_middle, know_minor, know_detail, know_subdetail, occupation_name, source_id, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const row of seed.worknetOccupationClasses) insertWorknet.run(row.KNOW직업대분류 || null, row.KNOW직업중분류 || null, row.KNOW직업소분류 || null, row.KNOW직업세분류 || null, row.KNOW직업세세분류 || null, row.KNOW직업명 || row.KNOW직업중분류명 || null, row.sourceId, jsonString(row));

    const insertWage = db.prepare(`INSERT INTO wage_statistics (occupation_name, wage_top25, wage_median, wage_bottom25, source_id, raw_json) VALUES (?, ?, ?, ?, ?, ?)`);
    for (const row of seed.wageStatistics) insertWage.run(row.occupationName, Number(String(row.wageTop25).replace(/[^0-9.]/g, "")) || null, Number(String(row.wageMedian).replace(/[^0-9.]/g, "")) || null, Number(String(row.wageBottom25).replace(/[^0-9.]/g, "")) || null, row.sourceId, jsonString(row));

    const insertMarket = db.prepare(`INSERT INTO employment_market_metrics (metric_id, role_category, aliases, occupation_code_hint, market_score, mismatch_risk, source_id, evidence, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const row of seed.marketMetrics) insertMarket.run(row.metricId, row.roleCategory, jsonString(row.aliases, []), row.occupationCodeHint || null, row.marketScore, row.mismatchRisk, row.sourceId, row.evidence, jsonString(row));

    const insertTraining = db.prepare(`INSERT INTO training_programs (program_id, title, provider, skills, recommendation_score, source_id, evidence, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const row of seed.trainingPrograms) insertTraining.run(row.programId, row.title, row.provider, jsonString(row.skills, []), row.recommendationScore, row.sourceId, row.evidence, jsonString(row));
  });
  tx();
  return {
    sources: seed.sources.length,
    occupationCodes: seed.occupationCodes.length,
    worknetOccupationClasses: seed.worknetOccupationClasses.length,
    wageStatistics: seed.wageStatistics.length,
    marketMetrics: seed.marketMetrics.length,
    trainingPrograms: seed.trainingPrograms.length,
  };
}

function getEmploymentDataSummary(db) {
  const seed = loadEmploymentSeedData();
  const tableCount = (table) => {
    try { return db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count; } catch (_) { return 0; }
  };
  return {
    summary: {
      sources: tableCount("public_data_sources") || seed.sources.length,
      occupationCodes: tableCount("occupation_codes") || seed.occupationCodes.length,
      worknetOccupationClasses: tableCount("worknet_occupation_classes") || seed.worknetOccupationClasses.length,
      wageStatistics: tableCount("wage_statistics") || seed.wageStatistics.length,
      marketMetrics: tableCount("employment_market_metrics") || seed.marketMetrics.length,
      trainingPrograms: tableCount("training_programs") || seed.trainingPrograms.length,
    },
    focusRoles: ["아산시 모빌리티·AI 제조", "천안시 AI·데이터 서비스", "서산시 공공서비스·헬스케어 데이터", "당진시 콘텐츠·교육 운영"],
    lastLoadedAt: new Date().toISOString(),
  };
}

module.exports = {
  loadEmploymentDataSources,
  loadEmploymentSeedData,
  seedReferenceData,
  getEmploymentDataSummary,
  calculateJobBridge,
  extractSeeker,
  extractCompany,
};
