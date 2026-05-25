const GEMINI_DEFAULT_MODEL = 'gemini-3-flash-preview';
const AUTH_ITERATIONS = 100000;
const DEMO_COMPANIES = [
  {
    name: '아산 모빌리티 데이터랩',
    contact: '채용 매니저',
    email: 'hiring.asan@chungnam-jobbridge.demo',
    officeDistrict: '아산시',
    industryCode: 'MobilityAI',
    industry: '모빌리티·AI 제조 데이터',
    position: '스마트팩토리 데이터 엔지니어',
    requiredSkills: ['Python', 'SQL', 'IoT'],
    niceToHave: ['MES', '품질 데이터', 'AI'],
    workPolicy: '아산시 주 3일 출근 하이브리드',
    salaryRange: '4200~5800만원',
    trainingSupport: true,
  },
  {
    name: '천안 AI 서비스 스튜디오',
    contact: 'AI 채용팀',
    email: 'hiring.cheonan@chungnam-jobbridge.demo',
    officeDistrict: '천안시',
    industryCode: 'AIData',
    industry: 'AI·데이터 서비스',
    position: 'AI 데이터 분석가',
    requiredSkills: ['Python', 'SQL', '데이터 분석'],
    niceToHave: ['ML', 'BI', '공공데이터'],
    workPolicy: '천안시 주 2일 출근 하이브리드',
    salaryRange: '4000~5600만원',
    trainingSupport: true,
  },
  {
    name: '서산 바이오·공공데이터랩',
    contact: '서비스 운영 리드',
    email: 'hiring.seosan@chungnam-jobbridge.demo',
    officeDistrict: '서산시',
    industryCode: 'HealthData',
    industry: '헬스케어·공공서비스 데이터',
    position: '공공서비스 데이터 운영 매니저',
    requiredSkills: ['SQL', '운영', '행정데이터'],
    niceToHave: ['Python', '콘텐츠', '고객응대'],
    workPolicy: '서산시 주 4일 출근',
    salaryRange: '3600~5000만원',
    trainingSupport: false,
  },
];

function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function readBody(request) {
  if (request.method === 'GET' || request.method === 'HEAD') return {};
  try { return await request.json(); } catch (_) { return {}; }
}

function id(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

function randomHex(bytes = 16) {
  const values = new Uint8Array(bytes);
  crypto.getRandomValues(values);
  return Array.from(values, (value) => value.toString(16).padStart(2, '0')).join('');
}

function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, '_').slice(0, 48);
}

function normalizeAccountType(value) {
  return value === 'company' ? 'company' : 'seeker';
}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer), (value) => value.toString(16).padStart(2, '0')).join('');
}

async function hashPassword(password, salt) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(String(password || '')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: AUTH_ITERATIONS, hash: 'SHA-256' }, key, 256);
  return toHex(bits);
}

function clamp(value, min = 0, max = 100) {
  const n = Number.isFinite(Number(value)) ? Number(value) : 0;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function parseJson(value, fallback = null) {
  if (value == null || value === '') return fallback;
  if (typeof value === 'object') return value;
  try { return JSON.parse(value); } catch (_) { return fallback; }
}

function jsonString(value, fallback = {}) {
  try { return JSON.stringify(value ?? fallback); } catch (_) { return JSON.stringify(fallback); }
}

function asArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  if (typeof value === 'string' && value.trim()) return value.split(/[,/·\n]/).map((item) => item.trim()).filter(Boolean);
  return [];
}

function normalizeText(value) {
  return String(value || '').toLowerCase().replace(/\.js/g, '').replace(/[^a-z0-9가-힣+#]/g, ' ').replace(/\s+/g, ' ').trim();
}

function tokenIncludes(haystack, needle) {
  const h = normalizeText(haystack);
  const n = normalizeText(needle);
  return Boolean(h && n && (h.includes(n) || n.includes(h)));
}

function parseSalaryRange(value) {
  const nums = String(value || '').match(/\d{3,5}/g)?.map(Number) || [];
  if (!nums.length) return null;
  if (nums.length === 1) return { min: nums[0], max: nums[0] };
  return { min: Math.min(nums[0], nums[1]), max: Math.max(nums[0], nums[1]) };
}

async function all(db, sql, ...binds) {
  const stmt = binds.length ? db.prepare(sql).bind(...binds) : db.prepare(sql);
  const result = await stmt.all();
  return result.results || [];
}

async function first(db, sql, ...binds) {
  const stmt = binds.length ? db.prepare(sql).bind(...binds) : db.prepare(sql);
  return await stmt.first();
}

async function run(db, sql, ...binds) {
  const stmt = binds.length ? db.prepare(sql).bind(...binds) : db.prepare(sql);
  return await stmt.run();
}

function normalizeSeeker(raw = {}) {
  return {
    name: raw.name || raw.seekerName || raw.full_name || '',
    email: raw.email || '',
    homeDistrict: raw.homeDistrict || raw.home_district || raw.region || raw.district || '',
    targetDistricts: asArray(raw.targetDistricts || raw.target_districts || raw.targetRegions),
    commuteLimitMinutes: Number(raw.commuteLimitMinutes || raw.commute_limit_minutes || raw.commute || 45),
    desiredWorkType: raw.desiredWorkType || raw.desired_work_type || raw.workType || '',
    role: raw.role || raw.desiredRole || raw.careerGoal || raw.desired_role || '',
    yearsExp: raw.yearsExp || raw.careerYears || raw.career_years || '',
    skills: asArray(raw.skills || raw.skillSet),
    skillGaps: asArray(raw.skillGaps || raw.skill_gaps || raw.gaps),
    salaryExpectation: raw.salaryExpectation || raw.salary_expectation || raw.expectedSalary || '',
    avoidConditions: asArray(raw.avoidConditions || raw.avoid_conditions),
  };
}

function normalizeCompany(raw = {}) {
  return {
    name: raw.name || raw.company || raw.companyName || raw.company_name || '',
    contact: raw.contact || raw.contactName || raw.contact_name || '',
    email: raw.email || '',
    officeDistrict: raw.officeDistrict || raw.office_district || raw.region || raw.district || '',
    industryCode: raw.industryCode || raw.industry_code || '',
    industry: raw.industry || raw.industryName || raw.industry_name || '',
    position: raw.position || raw.role || raw.jobTitle || raw.job_title || '',
    requiredSkills: asArray(raw.requiredSkills || raw.required_skills || raw.skills),
    niceToHave: asArray(raw.niceToHave || raw.nice_to_have),
    workPolicy: raw.workPolicy || raw.work_policy || '',
    salaryRange: raw.salaryRange || raw.salary_range || '',
    trainingSupport: Boolean(raw.trainingSupport || raw.training_support),
  };
}

function seekerFromRow(row) {
  return normalizeSeeker({
    name: row.name,
    email: row.email,
    homeDistrict: row.home_district,
    desiredRole: row.desired_role,
    yearsExp: row.career_years,
    skills: parseJson(row.skills, []),
    skillGaps: parseJson(row.skill_gaps, []),
    targetDistricts: parseJson(row.target_districts, []),
    commuteLimitMinutes: row.commute_limit_minutes,
    desiredWorkType: row.desired_work_type,
    salaryExpectation: row.salary_expectation,
    avoidConditions: parseJson(row.avoid_conditions, []),
  });
}

function companyFromRow(row) {
  return normalizeCompany({
    name: row.company_name,
    contact: row.contact_name,
    email: row.email,
    officeDistrict: row.office_district,
    industryCode: row.industry_code,
    industry: row.industry_name,
    position: row.position,
    requiredSkills: parseJson(row.required_skills, []),
    niceToHave: parseJson(row.nice_to_have, []),
    workPolicy: row.work_policy,
    salaryRange: row.salary_range,
    trainingSupport: Boolean(row.training_support),
  });
}

function rowSource(row) {
  return {
    sourceId: row.source_id,
    name: row.name,
    provider: row.provider,
    url: row.url,
    format: row.format,
    usePurpose: row.use_purpose,
    status: row.status,
    caution: row.caution,
    ...parseJson(row.raw_json, {}),
  };
}

async function loadSeed(db) {
  const [sources, occupationCodes, worknetOccupationClasses, wageStatistics, marketMetrics, trainingPrograms] = await Promise.all([
    all(db, 'SELECT * FROM public_data_sources ORDER BY id ASC'),
    all(db, 'SELECT * FROM occupation_codes ORDER BY id ASC'),
    all(db, 'SELECT * FROM worknet_occupation_classes ORDER BY id ASC'),
    all(db, 'SELECT * FROM wage_statistics ORDER BY id ASC'),
    all(db, 'SELECT * FROM employment_market_metrics ORDER BY id ASC'),
    all(db, 'SELECT * FROM training_programs ORDER BY id ASC'),
  ]);
  return {
    sources: sources.map(rowSource),
    occupationCodes: occupationCodes.map((row) => ({ categoryId: row.category_id, major: row.major_name, middle: row.middle_name, minor: row.minor_name, sourceId: row.source_id, ...parseJson(row.raw_json, {}) })),
    worknetOccupationClasses: worknetOccupationClasses.map((row) => ({ KNOW직업대분류명: row.know_major, KNOW직업중분류명: row.know_middle, KNOW직업소분류명: row.know_minor, KNOW직업세분류명: row.know_detail, KNOW직업세세분류명: row.know_subdetail, KNOW직업명: row.occupation_name, sourceId: row.source_id, ...parseJson(row.raw_json, {}) })),
    wageStatistics: wageStatistics.map((row) => ({ occupationName: row.occupation_name, wageTop25: row.wage_top25, wageMedian: row.wage_median, wageBottom25: row.wage_bottom25, sourceId: row.source_id, ...parseJson(row.raw_json, {}) })),
    marketMetrics: marketMetrics.map((row) => ({ metricId: row.metric_id, roleCategory: row.role_category, aliases: parseJson(row.aliases, []), occupationCodeHint: row.occupation_code_hint, marketScore: row.market_score, mismatchRisk: row.mismatch_risk, sourceId: row.source_id, evidence: row.evidence, ...parseJson(row.raw_json, {}) })),
    trainingPrograms: trainingPrograms.map((row) => ({ programId: row.program_id, title: row.title, provider: row.provider, skills: parseJson(row.skills, []), recommendationScore: row.recommendation_score, sourceId: row.source_id, evidence: row.evidence, ...parseJson(row.raw_json, {}) })),
  };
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
  const text = [seeker.role, seeker.skills.join(' '), company.position, company.industry, company.requiredSkills.join(' ')].join(' ');
  return (seed.marketMetrics || []).find((metric) => asArray(metric.aliases).some((alias) => tokenIncludes(text, alias))) || seed.marketMetrics?.[0] || null;
}

function chooseOccupationEvidence(seeker, company, seed) {
  const text = [seeker.role, company.position, company.industry, seeker.skills.join(' '), company.requiredSkills.join(' ')].join(' ');
  const code = (seed.occupationCodes || []).find((row) => tokenIncludes(text, row.minor) || tokenIncludes(text, row.middle) || tokenIncludes(text, row.major));
  const worknet = (seed.worknetOccupationClasses || []).find((row) => Object.values(row).some((value) => tokenIncludes(text, value)));
  return { code: code || null, worknet: worknet || null };
}

function chooseWageBenchmark(seeker, company, seed) {
  const text = [seeker.role, company.position].join(' ');
  return (seed.wageStatistics || []).find((row) => tokenIncludes(text, row.occupationName)) || null;
}

function calculateJobBridge({ seeker, company, baseInterviewScore }, seed) {
  const base = clamp(baseInterviewScore || 72);
  const occupationEvidence = chooseOccupationEvidence(seeker, company, seed);
  const roleText = normalizeText(seeker.role);
  const positionText = normalizeText(company.position);
  let occupationScore = 64;
  if (roleText && positionText && (roleText.includes(positionText) || positionText.includes(roleText))) occupationScore += 18;
  if (occupationEvidence.code || occupationEvidence.worknet) occupationScore += 12;
  if ([...asArray(seeker.skills), ...asArray(company.requiredSkills)].some((skill) => tokenIncludes(company.position, skill) || tokenIncludes(seeker.role, skill))) occupationScore += 6;
  occupationScore = clamp(occupationScore);

  const skillResult = skillsMatch(seeker.skills, company.requiredSkills, company.niceToHave);
  const seekerSalary = parseSalaryRange(seeker.salaryExpectation);
  const companySalary = parseSalaryRange(company.salaryRange);
  const wageBenchmark = chooseWageBenchmark(seeker, company, seed);
  let wageScore = 72;
  let wageExplanation = '희망임금 또는 제시임금이 불명확해 중립 점수로 처리했습니다.';
  if (seekerSalary && companySalary && seekerSalary.min <= companySalary.max && seekerSalary.min >= companySalary.min) {
    wageScore = 88; wageExplanation = '희망임금이 기업 제시 범위 안에 있습니다.';
  } else if (seekerSalary && companySalary && seekerSalary.min <= companySalary.max + 500) {
    wageScore = 74; wageExplanation = '희망임금과 기업 제시 범위가 조율 가능한 수준입니다.';
  } else if (seekerSalary && companySalary) {
    wageScore = 52; wageExplanation = '희망임금이 기업 제시 상한보다 높아 보상 조율이 필요합니다.';
  }

  const market = chooseMarketMetric(seeker, company, seed);
  const marketFit = clamp(market?.marketScore || 72);
  const matchedPrograms = (seed.trainingPrograms || []).filter((program) => asArray(program.skills).some((skill) => skillResult.missingRequired.some((missing) => tokenIncludes(skill, missing) || tokenIncludes(missing, skill))));
  const trainingScore = !skillResult.missingRequired.length ? 86 : company.trainingSupport ? 82 : matchedPrograms.length ? 70 : 58;
  const trainingExplanation = !skillResult.missingRequired.length ? '필수역량 갭이 작아 별도 훈련 연계 부담이 낮습니다.' : company.trainingSupport ? '기업이 교육형 온보딩을 허용해 역량 갭을 보완할 여지가 있습니다.' : '역량 갭은 확인되며 훈련/온보딩 조율이 필요합니다.';
  const total = clamp(occupationScore * 0.22 + skillResult.score * 0.28 + wageScore * 0.18 + marketFit * 0.18 + trainingScore * 0.14);
  const riskReasons = [];
  if (skillResult.missingRequired.length) riskReasons.push(`필수역량 갭: ${skillResult.missingRequired.slice(0, 3).join(', ')}`);
  if (wageScore < 65) riskReasons.push(wageExplanation);
  if (String(company.workPolicy || '').includes('주 5') && /원격|재택|하이브리드/i.test(seeker.desiredWorkType || '')) riskReasons.push('구직자 선호 근무형태와 기업 출근 정책이 충돌할 수 있습니다.');
  if (!occupationEvidence.code && !occupationEvidence.worknet) riskReasons.push('직종코드/워크넷 직업분류 매핑 근거가 약해 추가 직무 확인이 필요합니다.');
  const riskLevel = riskReasons.length >= 3 || total < 62 ? 'high' : riskReasons.length ? 'medium' : 'low';
  const sourceIds = new Set(['chungnam_alldam_portal', 'chungnam_manufacturing_companies', 'chungnam_youth_employment', 'chungnam_employment_labor_statistics', 'chungnam_attracted_companies', 'kma_asos_weather_observation', 'keis_occupation_codes', 'keis_worknet_occupation_classification', market?.sourceId, wageBenchmark?.sourceId].filter(Boolean));
  const dataSources = seed.sources.filter((source) => sourceIds.has(source.sourceId));
  const scoreBreakdown = { baseInterviewScore: base, occupationFit: occupationScore, skillFit: skillResult.score, wageFit: wageScore, marketFit, trainingOrAdjustmentFit: clamp(trainingScore), totalScore: total };
  const evidence = [
    occupationEvidence.code ? { label: '직종코드 매핑', detail: `${occupationEvidence.code.categoryId} ${occupationEvidence.code.minor || occupationEvidence.code.middle || occupationEvidence.code.major}` } : null,
    occupationEvidence.worknet ? { label: '워크넷 직업분류', detail: `${occupationEvidence.worknet.KNOW직업명 || occupationEvidence.worknet.KNOW직업중분류명}` } : null,
    market ? { label: '시장성 근거', detail: `${market.roleCategory} / ${market.evidence}` } : null,
    wageBenchmark ? { label: '직업별 임금정보', detail: `${wageBenchmark.occupationName} 중위 ${wageBenchmark.wageMedian}만원` } : { label: '임금 조건', detail: wageExplanation },
    { label: '훈련·조건 조율', detail: trainingExplanation },
  ].filter(Boolean);
  return {
    overallScore: total,
    recommendation: total >= 82 && riskLevel !== 'high' ? '진행 추천' : total >= 68 ? '조건 조율 후 검토' : '추가 정보 확인 필요',
    riskLevel,
    ...scoreBreakdown,
    scoreBreakdown,
    evidence,
    dataSources,
    riskReasons,
    candidateActions: [skillResult.missingRequired.length ? `${skillResult.missingRequired.slice(0, 2).join(', ')} 역량 보완 가능성을 확인하세요.` : '필수역량 일치도가 높습니다. 실제 업무 범위와 성장 기회를 확인하세요.', wageExplanation],
    companyActions: [skillResult.missingRequired.length ? '필수역량과 교육형 온보딩 가능 조건을 분리해 검토하세요.' : '면접 전 검증 질문과 합류 가능 일정을 확인하세요.', market ? `${market.roleCategory} 직무군의 수급 리스크를 감안해 조건 조율안을 준비하세요.` : '직무명을 더 구체화하면 공공데이터 매핑 품질이 높아집니다.'],
    matchedSkills: skillResult.matchedRequired,
    missingSkills: skillResult.missingRequired,
    trainingPrograms: matchedPrograms.slice(0, 3),
    disclaimer: '충남잡브릿지 AI는 채용을 자동 결정하지 않으며, 충남 공공데이터와 사용자 입력을 바탕으로 사람이 검토할 근거를 정리합니다.',
    generatedAt: new Date().toISOString(),
  };
}

async function ensureSession(db, sessionId, metadata = {}) {
  const session = sessionId && String(sessionId).startsWith('session_') ? sessionId : id('session');
  const found = await first(db, 'SELECT id FROM agent_sessions WHERE id = ?', session);
  if (!found) await run(db, 'INSERT INTO agent_sessions (id, mode, metadata) VALUES (?, ?, ?)', session, 'cloudflare_pages', jsonString(metadata));
  return session;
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

async function enterSimpleAccount(db, input = {}) {
  const username = normalizeUsername(input.username || input.id || input.userId);
  const password = String(input.password || '');
  const accountType = normalizeAccountType(input.accountType || input.type);
  if (!username) {
    const err = new Error('아이디가 필요합니다');
    err.statusCode = 400;
    throw err;
  }
  if (!password || password.length < 4) {
    const err = new Error('비밀번호는 4자 이상이어야 합니다');
    err.statusCode = 400;
    throw err;
  }
  const sessionId = await ensureSession(db, input.sessionId, { source: 'simple-auth', username, accountType });
  const existing = await first(db, 'SELECT * FROM service_accounts WHERE username = ?', username);
  if (existing) {
    const expected = await hashPassword(password, existing.password_salt);
    if (expected !== existing.password_hash) {
      const err = new Error('아이디 또는 비밀번호가 맞지 않습니다');
      err.statusCode = 401;
      throw err;
    }
    await run(db, 'UPDATE service_accounts SET last_login_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?', existing.id);
    return { ok: true, mode: 'cloudflare-d1', account: publicAccount(existing, sessionId, false) };
  }
  const accountId = id('account');
  const salt = randomHex(16);
  const displayName = String(input.displayName || (accountType === 'company' ? '기업 계정' : '구직자 계정')).slice(0, 80);
  await run(db, 'INSERT INTO service_accounts (id, username, password_hash, password_salt, account_type, display_name, metadata, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)', accountId, username, await hashPassword(password, salt), salt, accountType, displayName, jsonString(input.metadata || {}));
  const row = await first(db, 'SELECT * FROM service_accounts WHERE id = ?', accountId);
  return { ok: true, mode: 'cloudflare-d1', account: publicAccount(row, sessionId, true) };
}

function buildReport(jobbridgeFit) {
  return {
    scoreBreakdown: jobbridgeFit.scoreBreakdown,
    evidence: jobbridgeFit.evidence,
    dataSources: jobbridgeFit.dataSources,
    risks: jobbridgeFit.riskReasons,
    candidateActions: jobbridgeFit.candidateActions,
    companyActions: jobbridgeFit.companyActions,
    disclaimer: jobbridgeFit.disclaimer,
    generatedAt: jobbridgeFit.generatedAt,
  };
}

async function saveSeekerProfile(db, sessionId, input = {}) {
  const seeker = normalizeSeeker(input);
  if (!seeker.name) {
    const err = new Error('구직자 이름이 필요합니다');
    err.statusCode = 400;
    throw err;
  }
  const seekerProfileId = id('seeker');
  await run(db, 'INSERT INTO seeker_profiles (id, session_id, name, email, home_district, desired_role, career_years, skills, skill_gaps, target_districts, commute_limit_minutes, desired_work_type, salary_expectation, avoid_conditions, raw_profile) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', seekerProfileId, sessionId, seeker.name, seeker.email || null, seeker.homeDistrict || null, seeker.role || null, seeker.yearsExp || null, jsonString(seeker.skills, []), jsonString(seeker.skillGaps, []), jsonString(seeker.targetDistricts, []), seeker.commuteLimitMinutes || null, seeker.desiredWorkType || null, seeker.salaryExpectation || null, jsonString(seeker.avoidConditions, []), jsonString(input));
  return { seekerProfileId, seeker };
}

async function saveCompanyProfile(db, sessionId, input = {}) {
  const company = normalizeCompany(input);
  if (!company.name) {
    const err = new Error('회사명이 필요합니다');
    err.statusCode = 400;
    throw err;
  }
  const companyProfileId = id('company');
  await run(db, 'INSERT INTO company_profiles (id, session_id, company_name, contact_name, email, office_district, industry_code, industry_name, position, required_skills, nice_to_have, work_policy, salary_range, training_support, raw_profile) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', companyProfileId, sessionId, company.name, company.contact || null, company.email || null, company.officeDistrict || null, company.industryCode || null, company.industry || null, company.position || null, jsonString(company.requiredSkills, []), jsonString(company.niceToHave, []), company.workPolicy || null, company.salaryRange || null, company.trainingSupport ? 1 : 0, jsonString(input));
  return { companyProfileId, company };
}

async function analyzeWithGemini(env, seeker, company, jobbridgeFit) {
  const key = env.GEMINI_API_KEY;
  const model = env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL;
  if (!key) return { status: 'fallback', model, summary: `${jobbridgeFit.recommendation}: 총점 ${jobbridgeFit.overallScore}점입니다. ${jobbridgeFit.riskReasons[0] || '큰 위험 신호는 낮습니다.'}` };
  try {
    const prompt = `충남잡브릿지 AI 에이전트 매칭 결과를 한국어로 5문장 이내로 작성하세요. 채용을 확정하거나 보장하지 말고, 공공데이터 근거와 조율 포인트를 분리하세요.\n구직자=${JSON.stringify(seeker)}\n기업=${JSON.stringify(company)}\n점수=${JSON.stringify(jobbridgeFit.scoreBreakdown)}\n리스크=${JSON.stringify(jobbridgeFit.riskReasons)}`;
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }] }),
    });
    if (!response.ok) throw new Error(`Gemini ${response.status}`);
    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text).filter(Boolean).join('\n').trim();
    return { status: text ? 'ok' : 'fallback', model, summary: text || `${jobbridgeFit.recommendation}: 총점 ${jobbridgeFit.overallScore}점입니다.` };
  } catch (err) {
    return { status: 'fallback', model, summary: `${jobbridgeFit.recommendation}: 총점 ${jobbridgeFit.overallScore}점입니다. Gemini 호출 실패 시 로컬 분석으로 대체했습니다.`, error: err.message };
  }
}

async function buildMatch(db, env, input = {}) {
  const sessionId = await ensureSession(db, input.sessionId, { source: 'pages-match' });
  let seeker = input.seeker ? normalizeSeeker(input.seeker) : null;
  let company = input.company ? normalizeCompany(input.company) : null;
  if (!seeker && (input.seekerProfileId || input.seekerId)) {
    const row = await first(db, 'SELECT * FROM seeker_profiles WHERE id = ?', input.seekerProfileId || input.seekerId);
    if (row) seeker = seekerFromRow(row);
  }
  if (!company && (input.companyProfileId || input.companyId)) {
    const row = await first(db, 'SELECT * FROM company_profiles WHERE id = ?', input.companyProfileId || input.companyId);
    if (row) company = companyFromRow(row);
  }
  if (!seeker || !company) throw new Error('구직자와 기업 정보가 모두 필요합니다');
  const seed = await loadSeed(db);
  const jobbridgeFit = calculateJobBridge({ seeker, company, baseInterviewScore: input.baseInterviewScore }, seed);
  const geminiReport = await analyzeWithGemini(env, seeker, company, jobbridgeFit);
  const matchRunId = id('match');
  const report = buildReport(jobbridgeFit);
  await run(db, `INSERT INTO match_runs (id, session_id, seeker_profile_id, company_profile_id, total_score, recommendation, risk_level, score_breakdown, jobbridge_report, gemini_report, raw_input) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, matchRunId, sessionId, input.seekerProfileId || input.seekerId || null, input.companyProfileId || input.companyId || null, jobbridgeFit.overallScore, jobbridgeFit.recommendation, jobbridgeFit.riskLevel, jsonString(jobbridgeFit.scoreBreakdown), jsonString(report), jsonString(geminiReport), jsonString(input));
  await run(db, 'INSERT INTO agent_events (id, session_id, match_run_id, agent_role, event_type, payload) VALUES (?, ?, ?, ?, ?, ?)', id('event'), sessionId, matchRunId, 'public_data', 'score_calculated', jsonString(jobbridgeFit.scoreBreakdown));
  await run(db, 'INSERT INTO agent_events (id, session_id, match_run_id, agent_role, event_type, payload) VALUES (?, ?, ?, ?, ?, ?)', id('event'), sessionId, matchRunId, 'gemini', geminiReport.status === 'ok' ? 'analysis_generated' : 'analysis_fallback', jsonString(geminiReport));
  const result = { ok: true, mode: 'cloudflare-d1', matchRunId, sessionId, seekerProfileId: input.seekerProfileId || input.seekerId || null, companyProfileId: input.companyProfileId || input.companyId || null, seeker, company, totalScore: jobbridgeFit.overallScore, recommendation: jobbridgeFit.recommendation, riskLevel: jobbridgeFit.riskLevel, scoreBreakdown: jobbridgeFit.scoreBreakdown, jobbridgeReport: report, geminiReport, createdAt: new Date().toISOString() };
  result.preFinalInterviewPackage = buildPreFinalInterviewPackage({ matchResult: result, seeker, company });
  return result;
}

function recommendationScores(jobbridgeFit) {
  const b = jobbridgeFit.scoreBreakdown || {};
  const seekerScore = clamp((b.occupationFit || 0) * 0.2 + (b.skillFit || 0) * 0.28 + (b.wageFit || 0) * 0.22 + (b.marketFit || 0) * 0.15 + (b.trainingOrAdjustmentFit || 0) * 0.15);
  const companyScore = clamp((b.baseInterviewScore || 0) * 0.2 + (b.skillFit || 0) * 0.35 + (b.marketFit || 0) * 0.2 + (b.trainingOrAdjustmentFit || 0) * 0.15 + (b.occupationFit || 0) * 0.1);
  const publicDataScore = clamp(((b.occupationFit || 0) + (b.wageFit || 0) + (b.marketFit || 0) + (b.trainingOrAdjustmentFit || 0)) / 4);
  const finalScore = clamp(seekerScore * 0.34 + companyScore * 0.33 + publicDataScore * 0.33);
  return { seekerScore, companyScore, publicDataScore, finalScore };
}

function buildRecommendationItem(actorType, seeker, company, seekerProfileId, companyProfileId, jobbridgeFit, rank, poolCount) {
  const scores = recommendationScores(jobbridgeFit);
  const conflicts = (jobbridgeFit.riskReasons || []).slice(0, 4).map((detail) => ({ type: 'public_data', label: '공공데이터 리스크', detail }));
  const grade = scores.finalScore >= 82 ? '진행 추천' : scores.finalScore >= 68 ? '조건 조율 필요' : '보류 추천';
  const events = [
    { agentRole: 'seeker', eventType: 'profile_checked', message: '구직자 에이전트가 희망 직무와 역량을 검토했습니다.' },
    { agentRole: 'company', eventType: 'profile_checked', message: '기업 에이전트가 채용 조건과 필수 역량을 검토했습니다.' },
    { agentRole: 'public_data', eventType: 'evidence_checked', message: `충남 공공데이터 점수 ${scores.publicDataScore}점을 확인했습니다.` },
    { agentRole: 'condition_adjuster', eventType: 'negotiation_checked', message: conflicts.length ? '조건 충돌을 조율 포인트로 표시했습니다.' : '큰 조건 충돌 없이 검토 가능합니다.' },
  ];
  return { rank, seekerProfileId, companyProfileId, title: `${seeker.name || '구직자'} ↔ ${company.name || '기업'}`, targetName: actorType === 'seeker' ? company.name : seeker.name, targetType: actorType === 'seeker' ? 'company' : 'seeker', seeker, company, ...scores, recommendationGrade: grade, negotiationPotential: company.trainingSupport ? 'high' : 'medium', conflicts, explanation: `${jobbridgeFit.recommendation}: 충남 공공데이터와 입력 조건을 종합해 ${scores.finalScore}점으로 산정했습니다.`, scoreBreakdown: jobbridgeFit.scoreBreakdown, jobbridgeReport: buildReport(jobbridgeFit), agentEvents: events };
}

async function buildRecommendations(db, input = {}) {
  const actorType = input.actorType === 'company' ? 'company' : 'seeker';
  const limit = Math.max(1, Math.min(20, Number(input.limit || 5)));
  const sessionId = await ensureSession(db, input.sessionId, { source: 'pages-recommendations' });
  const profileId = input.profileId || (actorType === 'seeker' ? input.seekerProfileId || input.seekerId : input.companyProfileId || input.companyId);
  const seed = await loadSeed(db);
  let actor;
  let candidates = [];
  if (actorType === 'seeker') {
    const actorRow = await first(db, 'SELECT * FROM seeker_profiles WHERE id = ?', profileId);
    actor = input.seeker ? normalizeSeeker(input.seeker) : actorRow ? seekerFromRow(actorRow) : null;
    if (!actor) throw new Error('추천을 실행할 구직자 프로필이 필요합니다');
    candidates = (await all(db, 'SELECT * FROM company_profiles ORDER BY created_at DESC LIMIT 50')).map((row) => ({ row, profile: companyFromRow(row) }));
  } else {
    const actorRow = await first(db, 'SELECT * FROM company_profiles WHERE id = ?', profileId);
    actor = input.company ? normalizeCompany(input.company) : actorRow ? companyFromRow(actorRow) : null;
    if (!actor) throw new Error('추천을 실행할 기업 프로필이 필요합니다');
    candidates = (await all(db, 'SELECT * FROM seeker_profiles ORDER BY created_at DESC LIMIT 50')).map((row) => ({ row, profile: seekerFromRow(row) }));
  }
  const totalCandidates = candidates.length;
  const recommendations = candidates.map((candidate) => {
    const seeker = actorType === 'seeker' ? actor : candidate.profile;
    const company = actorType === 'seeker' ? candidate.profile : actor;
    const jobbridgeFit = calculateJobBridge({ seeker, company, baseInterviewScore: input.baseInterviewScore }, seed);
    return buildRecommendationItem(actorType, seeker, company, actorType === 'seeker' ? profileId : candidate.row.id, actorType === 'seeker' ? candidate.row.id : profileId, jobbridgeFit, 1, totalCandidates);
  }).sort((a, b) => b.finalScore - a.finalScore).map((item, index) => ({ ...item, rank: index + 1 })).slice(0, limit);
  const top = recommendations[0] || null;
  const recommendationRunId = id('rec');
  const summary = top ? `${totalCandidates}개 상대를 탐색했고 1순위 ${top.targetName}을 ${top.finalScore}점/${top.recommendationGrade}로 제안합니다.` : '추천 가능한 상대 프로필이 없습니다.';
  await run(db, 'INSERT INTO recommendation_runs (id, session_id, actor_type, actor_profile_id, status, total_candidates, top_score, summary, raw_input) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', recommendationRunId, sessionId, actorType, profileId || null, 'completed', totalCandidates, top?.finalScore || null, summary, jsonString(input));
  for (const item of recommendations) {
    await run(db, 'INSERT INTO recommendation_items (id, recommendation_run_id, rank, seeker_profile_id, company_profile_id, seeker_score, company_score, public_data_score, final_score, recommendation_grade, negotiation_potential, conflicts, explanation, agent_events, raw_item) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', id('rec_item'), recommendationRunId, item.rank, item.seekerProfileId, item.companyProfileId, item.seekerScore, item.companyScore, item.publicDataScore, item.finalScore, item.recommendationGrade, item.negotiationPotential, jsonString(item.conflicts, []), item.explanation, jsonString(item.agentEvents, []), jsonString(item));
  }
  return { ok: true, mode: 'cloudflare-d1', persistenceStatus: 'saved', recommendationRunId, actorType, profileId, sessionId, totalCandidates, summary, recommendations, bilateralBoard: recommendations, agentEvents: top?.agentEvents || [], createdAt: new Date().toISOString() };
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
  const grade = topItem?.recommendationGrade || matchResult?.recommendation || '검토 가능';
  const seekerName = seeker.name || topItem?.seeker?.name || '구직자';
  const companyName = company.name || topItem?.company?.name || '기업';
  return {
    status: score >= 82 ? 'ready_for_pre_final_interview' : 'needs_condition_adjustment',
    headline: `${seekerName} ↔ ${companyName}: ${grade} (${score}점)`,
    reportRole: '에이전트가 탐색·점수화·조건 조율을 마친 뒤 제공하는 보조 근거 요약입니다.',
    agentWorkflow: [
      '구직자 에이전트가 희망 직무·역량·근무조건을 구조화했습니다.',
      '기업 에이전트가 채용 직무·필수역량·보상 조건을 구조화했습니다.',
      '충남 공공데이터 에이전트가 지역·직종·임금·시장·훈련 근거를 확인했습니다.',
      '조건 조율 에이전트가 면접 전 확인해야 할 충돌 조건을 분리했습니다.',
      '최종면접 전 패키지로 질문·협상 포인트·다음 행동을 정리했습니다.',
    ],
    negotiationPoints: negotiationPoints.length ? negotiationPoints : ['큰 조건 충돌 없이 바로 대화 가능한 매칭으로 분류했습니다.'],
    seekerBrief: report.candidateActions || ['희망조건, 업무범위, 합류 가능 일정을 확인하세요.'],
    companyBrief: report.companyActions || ['면접 전 검증 질문과 온보딩 가능 범위를 확인하세요.'],
    interviewChecklist: [
      '실제 수행 업무와 첫 90일 목표가 서로 맞는지 확인',
      '필수역량 갭이 있다면 교육형 온보딩 또는 과제 검증 방식 합의',
      '보상 범위, 근무형태, 출퇴근/원격 조건을 면접 전에 재확인',
      '최종면접 전에 구직자 질문 3개와 기업 검증 질문 3개를 확정',
    ],
    disclaimers: [
      '충남잡브릿지 AI는 채용 확정이나 합격을 보장하지 않습니다.',
      '최종 판단과 최종면접 진행 여부는 구직자와 기업이 직접 결정합니다.',
    ],
  };
}

async function buildDemoFlow(db, env, input = {}) {
  let accountRow = input.accountId ? await first(db, 'SELECT * FROM service_accounts WHERE id = ?', input.accountId) : null;
  let auth = null;
  if (!accountRow && input.username && input.password) {
    auth = await enterSimpleAccount(db, input);
    accountRow = await first(db, 'SELECT * FROM service_accounts WHERE id = ?', auth.account.id);
  }
  if (!accountRow) {
    auth = await enterSimpleAccount(db, {
      username: `demo_${Date.now()}_${randomHex(2)}`,
      password: 'demo-password',
      accountType: 'seeker',
      displayName: '충남 데모 구직자',
      metadata: { source: 'zero-input-demo' },
    });
    accountRow = await first(db, 'SELECT * FROM service_accounts WHERE id = ?', auth.account.id);
  }
  const sessionId = await ensureSession(db, input.sessionId || auth?.account?.sessionId, { source: 'zero-input-agent-demo', accountId: accountRow.id });
  const savedSeeker = await saveSeekerProfile(db, sessionId, {
    name: accountRow.display_name || '데모 구직자',
    email: `${accountRow.username}@chungnam-jobbridge.demo`,
    homeDistrict: '아산시',
    desiredRole: 'AI 데이터 분석가',
    yearsExp: '3년차',
    skills: ['Python', 'SQL', '데이터 분석', '공공데이터'],
    skillGaps: ['ML', 'BI'],
    targetDistricts: ['천안시', '아산시', '서산시'],
    commuteLimitMinutes: 45,
    desiredWorkType: '하이브리드',
    salaryExpectation: '4200만원 이상',
    avoidConditions: ['장거리 통근', '교육 없는 즉시 투입'],
    demoProfile: true,
  });
  await run(db, 'UPDATE service_accounts SET linked_profile_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', savedSeeker.seekerProfileId, accountRow.id);
  for (const company of DEMO_COMPANIES) {
    await saveCompanyProfile(db, sessionId, { ...company, demoProfile: true });
  }
  const seekerRecommendations = await buildRecommendations(db, {
    sessionId,
    actorType: 'seeker',
    profileId: savedSeeker.seekerProfileId,
    limit: Math.max(1, Math.min(5, Number(input.limit || 3))),
    source: 'zero-input-demo',
  });
  const topItem = seekerRecommendations.recommendations[0] || null;
  const matchResult = topItem ? await buildMatch(db, env, {
    sessionId,
    seekerProfileId: savedSeeker.seekerProfileId,
    companyProfileId: topItem.companyProfileId,
    source: 'zero-input-demo',
  }) : null;
  const companyRecommendations = topItem ? await buildRecommendations(db, {
    sessionId,
    actorType: 'company',
    profileId: topItem.companyProfileId,
    limit: 3,
    source: 'zero-input-demo',
  }) : null;
  const account = await first(db, 'SELECT * FROM service_accounts WHERE id = ?', accountRow.id);
  return {
    ok: true,
    mode: 'cloudflare-d1',
    serviceFlow: 'zero-input-agent-demo',
    account: publicAccount(account, sessionId, Boolean(auth?.account?.isNew)),
    sessionId,
    seekerProfileId: savedSeeker.seekerProfileId,
    companyProfileId: topItem?.companyProfileId || null,
    recommendationRunId: seekerRecommendations.recommendationRunId,
    companyRecommendationRunId: companyRecommendations?.recommendationRunId || null,
    matchRunId: matchResult?.matchRunId || null,
    seeker: savedSeeker.seeker,
    topMatch: topItem,
    seekerRecommendations,
    companyRecommendations,
    match: matchResult,
    preFinalInterviewPackage: buildPreFinalInterviewPackage({ topItem, matchResult, seeker: savedSeeker.seeker, company: topItem?.company || matchResult?.company || {} }),
    agentEvents: [
      ...(seekerRecommendations.agentEvents || []),
      ...(topItem?.agentEvents || []),
      ...(companyRecommendations?.agentEvents || []),
    ],
    createdAt: new Date().toISOString(),
  };
}

async function route(context) {
  const { request, env } = context;
  const db = env.DB;
  if (!db) return json({ ok: false, error: 'D1 binding DB is not configured' }, 500);
  const url = new URL(request.url);
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const body = await readBody(request);

  if (request.method === 'GET' && parts[0] === 'health') {
    return json({ ok: true, service: 'Chungnam JobBridge API', runtime: 'cloudflare-pages-functions', database: 'd1', aiProvider: env.GEMINI_API_KEY ? 'google-gemini' : 'fallback', geminiConfigured: Boolean(env.GEMINI_API_KEY), geminiModel: env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL });
  }
  if (request.method === 'GET' && parts[0] === 'employment-data' && parts[1] === 'sources') {
    const sources = (await all(db, 'SELECT * FROM public_data_sources ORDER BY id ASC')).map(rowSource);
    return json({ ok: true, sources });
  }
  if (request.method === 'GET' && parts[0] === 'employment-data' && parts[1] === 'summary') {
    const [sources, occupationCodes, worknetOccupationClasses, wageStatistics, marketMetrics, trainingPrograms] = await Promise.all([
      first(db, 'SELECT COUNT(*) AS count FROM public_data_sources'), first(db, 'SELECT COUNT(*) AS count FROM occupation_codes'), first(db, 'SELECT COUNT(*) AS count FROM worknet_occupation_classes'), first(db, 'SELECT COUNT(*) AS count FROM wage_statistics'), first(db, 'SELECT COUNT(*) AS count FROM employment_market_metrics'), first(db, 'SELECT COUNT(*) AS count FROM training_programs'),
    ]);
    return json({ ok: true, counts: { sources: sources.count, occupationCodes: occupationCodes.count, worknetOccupationClasses: worknetOccupationClasses.count, wageStatistics: wageStatistics.count, marketMetrics: marketMetrics.count, trainingPrograms: trainingPrograms.count } });
  }
  if (request.method === 'POST' && parts[0] === 'sessions') {
    const sessionId = await ensureSession(db, body.sessionId, body.metadata || {});
    return json({ ok: true, mode: 'cloudflare-d1', session: { id: sessionId } });
  }
  if (request.method === 'POST' && parts[0] === 'auth' && parts[1] === 'enter') {
    return json(await enterSimpleAccount(db, body));
  }
  if (request.method === 'POST' && parts[0] === 'demo' && parts[1] === 'start') {
    return json(await buildDemoFlow(db, env, body));
  }
  if (request.method === 'POST' && parts[0] === 'seekers') {
    const input = body.seeker || body.profile || body || {};
    const sessionId = await ensureSession(db, body.sessionId, { source: 'seeker.html' });
    const { seekerProfileId, seeker } = await saveSeekerProfile(db, sessionId, input);
    return json({ ok: true, mode: 'cloudflare-d1', seekerProfileId, sessionId, seeker });
  }
  if (request.method === 'POST' && parts[0] === 'companies') {
    const input = body.company || body.profile || body || {};
    const sessionId = await ensureSession(db, body.sessionId, { source: 'company.html' });
    const { companyProfileId, company } = await saveCompanyProfile(db, sessionId, input);
    return json({ ok: true, mode: 'cloudflare-d1', companyProfileId, sessionId, company });
  }
  if (request.method === 'POST' && parts[0] === 'jobbridge' && parts[1] === 'score') {
    const seed = await loadSeed(db);
    const seeker = normalizeSeeker(body.seeker || body.candidate || body);
    const company = normalizeCompany(body.company || body.employer || body);
    const jobbridgeFit = calculateJobBridge({ seeker, company, baseInterviewScore: body.baseInterviewScore }, seed);
    return json({ ok: true, jobbridgeFit, scoreBreakdown: jobbridgeFit.scoreBreakdown, report: buildReport(jobbridgeFit) });
  }
  if (request.method === 'POST' && parts[0] === 'matches' && parts[1] === 'run') {
    return json(await buildMatch(db, env, body));
  }
  if (request.method === 'POST' && parts[0] === 'recommendations' && parts[1] === 'run') {
    return json(await buildRecommendations(db, body));
  }
  if (request.method === 'GET' && parts[0] === 'matches' && parts[1]) {
    const row = await first(db, 'SELECT * FROM match_runs WHERE id = ?', parts[1]);
    if (!row) return json({ ok: false, error: '매칭 결과를 찾을 수 없습니다' }, 404);
    return json({ ok: true, match: { id: row.id, sessionId: row.session_id, seekerProfileId: row.seeker_profile_id, companyProfileId: row.company_profile_id, totalScore: row.total_score, recommendation: row.recommendation, riskLevel: row.risk_level, scoreBreakdown: parseJson(row.score_breakdown, {}), jobbridgeReport: parseJson(row.jobbridge_report, {}), geminiReport: parseJson(row.gemini_report, {}), createdAt: row.created_at } });
  }
  if (request.method === 'GET' && parts[0] === 'recommendations' && parts[1]) {
    const runRow = await first(db, 'SELECT * FROM recommendation_runs WHERE id = ?', parts[1]);
    if (!runRow) return json({ ok: false, error: '추천 실행 결과를 찾을 수 없습니다' }, 404);
    const rows = await all(db, 'SELECT * FROM recommendation_items WHERE recommendation_run_id = ? ORDER BY rank ASC', parts[1]);
    return json({ ok: true, recommendationRun: { id: runRow.id, sessionId: runRow.session_id, actorType: runRow.actor_type, profileId: runRow.actor_profile_id, totalCandidates: runRow.total_candidates, topScore: runRow.top_score, summary: runRow.summary, createdAt: runRow.created_at }, recommendations: rows.map((row) => ({ ...parseJson(row.raw_item, {}), rank: row.rank, seekerProfileId: row.seeker_profile_id, companyProfileId: row.company_profile_id, seekerScore: row.seeker_score, companyScore: row.company_score, publicDataScore: row.public_data_score, finalScore: row.final_score, recommendationGrade: row.recommendation_grade, negotiationPotential: row.negotiation_potential, conflicts: parseJson(row.conflicts, []), explanation: row.explanation, agentEvents: parseJson(row.agent_events, []) })) });
  }
  return json({ ok: false, error: 'Not found' }, 404);
}

export async function onRequest(context) {
  try {
    return await route(context);
  } catch (err) {
    return json({ ok: false, error: err.message || '서버 오류가 발생했습니다' }, err.statusCode || 500);
  }
}
