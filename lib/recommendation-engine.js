const DEFAULT_LIMIT = 5;

const REFERENCE_SEEKERS = [
  {
    id: 'seeker_seed_chungnam_yujin',
    name: '정유진',
    email: 'yujin.reference@chungnam-jobbridge.demo',
    homeDistrict: '아산시',
    role: 'AI 데이터 분석가',
    yearsExp: '3년차',
    skills: ['Python', 'SQL', '데이터 분석', '공공데이터'],
    skillGaps: ['ML', 'BI'],
    targetDistricts: ['천안시', '아산시', '서산시'],
    commuteLimitMinutes: 45,
    desiredWorkType: '하이브리드',
    salaryExpectation: '4200만원 이상',
    avoidConditions: ['장거리 통근', '교육 없는 즉시 투입'],
  },
  {
    id: 'seeker_seed_chungnam_minseok',
    name: '박민석',
    email: 'minseok.reference@chungnam-jobbridge.demo',
    homeDistrict: '천안시',
    role: '스마트팩토리 데이터 엔지니어',
    yearsExp: '2년차',
    skills: ['Python', 'SQL', 'IoT'],
    skillGaps: ['MES', '품질 데이터'],
    targetDistricts: ['아산시', '천안시'],
    commuteLimitMinutes: 50,
    desiredWorkType: '출근 가능',
    salaryExpectation: '4000만원 이상',
    avoidConditions: ['교육 없는 즉시 투입'],
  },
  {
    id: 'seeker_seed_chungnam_harin',
    name: '김하린',
    email: 'harin.reference@chungnam-jobbridge.demo',
    homeDistrict: '당진시',
    role: '공공서비스 데이터 운영 매니저',
    yearsExp: '4년차',
    skills: ['SQL', '운영', '콘텐츠', '고객응대'],
    skillGaps: ['행정데이터', 'Python'],
    targetDistricts: ['서산시', '당진시', '공주시'],
    commuteLimitMinutes: 40,
    desiredWorkType: '하이브리드',
    salaryExpectation: '3800만원 이상',
    avoidConditions: ['주 5일 장거리 출근'],
  },
];

const REFERENCE_COMPANIES = [
  {
    id: 'company_seed_asan_mobility_data_lab',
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
    id: 'company_seed_cheonan_ai_service_studio',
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
    id: 'company_seed_seosan_health_public_data',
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

function clamp(value, min = 0, max = 100) {
  const n = Number.isFinite(Number(value)) ? Number(value) : 0;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function toArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean).map(String);
  if (typeof value === 'string' && value.trim()) return value.split(/[,/·\n]/).map((item) => item.trim()).filter(Boolean);
  return [];
}

function normalizeToken(value) {
  return String(value || '').toLowerCase().replace(/\.js/g, '').replace(/[^a-z0-9가-힣+#]/g, '').trim();
}

function normalizedSkillSet(values) {
  return new Set(toArray(values).map(normalizeToken).filter(Boolean));
}

function skillMatches(seeker, company) {
  const seekerSkills = normalizedSkillSet(seeker.skills);
  const required = toArray(company.requiredSkills).map(String).filter(Boolean);
  const nice = toArray(company.niceToHave).map(String).filter(Boolean);
  const matchedRequired = required.filter((skill) => {
    const token = normalizeToken(skill);
    return seekerSkills.has(token) || [...seekerSkills].some((s) => s.includes(token) || token.includes(s));
  });
  const missingRequired = required.filter((skill) => !matchedRequired.includes(skill));
  const matchedNice = nice.filter((skill) => {
    const token = normalizeToken(skill);
    return seekerSkills.has(token) || [...seekerSkills].some((s) => s.includes(token) || token.includes(s));
  });
  return { required, nice, matchedRequired, missingRequired, matchedNice };
}

function containsAny(value, words) {
  const text = String(value || '').toLowerCase();
  return words.filter(Boolean).some((word) => text.includes(String(word).toLowerCase()));
}

function parseSalaryRange(value) {
  const nums = String(value || '').match(/\d{3,5}/g)?.map(Number) || [];
  if (!nums.length) return null;
  if (nums.length === 1) return { min: nums[0], max: nums[0] };
  return { min: Math.min(nums[0], nums[1]), max: Math.max(nums[0], nums[1]) };
}

function detectConflicts(seeker, company, jobbridgeFit) {
  const conflicts = [];
  const match = skillMatches(seeker, company);
  if (match.missingRequired.length) {
    conflicts.push({ type: 'skills', label: '필수 기술 갭', detail: `${match.missingRequired.slice(0, 3).join(', ')} 보완 필요` });
  }
  if (containsAny(seeker.desiredWorkType, ['하이브리드', '원격', 'remote', '재택']) && containsAny(company.workPolicy, ['주 5일', '주5일', '매일', '상주'])) {
    conflicts.push({ type: 'work_policy', label: '근무형태 충돌', detail: '구직자는 유연근무를 선호하지만 회사는 출근 중심입니다.' });
  }
  const seekerSalary = parseSalaryRange(seeker.salaryExpectation);
  const companySalary = parseSalaryRange(company.salaryRange);
  if (seekerSalary && companySalary && seekerSalary.min > companySalary.max) {
    conflicts.push({ type: 'salary', label: '보상 기대 충돌', detail: `희망 ${seekerSalary.min}만원 이상 / 회사 상단 ${companySalary.max}만원` });
  }
  for (const reason of jobbridgeFit.riskReasons || jobbridgeFit.report?.risks || []) {
    if (conflicts.length >= 5) break;
    conflicts.push({ type: 'public_data', label: '공공데이터 리스크', detail: reason });
  }
  return conflicts.slice(0, 5);
}

function perspectiveScores(jobbridgeFit) {
  const total = jobbridgeFit.overallScore ?? jobbridgeFit.totalScore ?? jobbridgeFit.scoreBreakdown?.totalScore ?? 0;
  const base = jobbridgeFit.baseInterviewScore ?? jobbridgeFit.scoreBreakdown?.baseInterviewScore ?? total;
  const occupation = jobbridgeFit.occupationFit ?? jobbridgeFit.scoreBreakdown?.occupationFit ?? total;
  const skill = jobbridgeFit.skillFit ?? jobbridgeFit.scoreBreakdown?.skillFit ?? total;
  const wage = jobbridgeFit.wageFit ?? jobbridgeFit.scoreBreakdown?.wageFit ?? total;
  const market = jobbridgeFit.marketFit ?? jobbridgeFit.scoreBreakdown?.marketFit ?? total;
  const training = jobbridgeFit.trainingOrAdjustmentFit ?? jobbridgeFit.scoreBreakdown?.trainingOrAdjustmentFit ?? total;
  const seekerScore = clamp(occupation * 0.2 + skill * 0.28 + wage * 0.22 + market * 0.15 + training * 0.15);
  const companyScore = clamp(base * 0.2 + skill * 0.35 + market * 0.2 + training * 0.15 + occupation * 0.1);
  const publicDataScore = clamp((occupation + wage + market + training) / 4);
  const finalScore = clamp(seekerScore * 0.34 + companyScore * 0.33 + publicDataScore * 0.33);
  return { seekerScore, companyScore, publicDataScore, finalScore };
}

function negotiationPotential({ finalScore, conflicts, seeker, company }) {
  if (finalScore >= 82 && conflicts.length <= 1) return 'high';
  if (company.trainingSupport && toArray(seeker.skillGaps).length) return 'high';
  if (finalScore >= 68 && conflicts.length <= 3) return 'medium';
  return 'low';
}

function recommendationGrade({ finalScore, conflicts, potential, company, seeker }) {
  if (finalScore >= 82 && potential !== 'low') return '진행 추천';
  if (company.trainingSupport && toArray(seeker.skillGaps).length && finalScore >= 68) return '교육형 온보딩 추천';
  if (finalScore >= 62 || conflicts.length <= 2) return '조건 조율 필요';
  return '보류 추천';
}

function explanationFor({ seeker, company, scores, conflicts, grade }) {
  const match = skillMatches(seeker, company);
  const matched = match.matchedRequired.concat(match.matchedNice).slice(0, 4).join(', ') || '핵심 조건';
  const commute = `${seeker.homeDistrict || seeker.district || '거주지'}→${company.officeDistrict || company.district || '근무지'}`;
  if (grade === '진행 추천') return `${matched} 역량, ${commute} 근무조건, 직종·임금·시장 지표가 함께 맞아 우선 진행을 추천합니다.`;
  if (grade === '교육형 온보딩 추천') return `${matched} 기반은 맞고 일부 역량 갭은 충남 공공데이터 기반 훈련/기업 온보딩으로 보완 가능성이 큽니다.`;
  if (conflicts.length) return `${conflicts[0].label}이 있지만 최종 ${scores.finalScore}점으로 조건 조율 후 검토할 수 있습니다.`;
  return `충남 공공데이터와 입력 조건을 종합한 결과 최종 ${scores.finalScore}점으로 검토 가능한 후보입니다.`;
}

function event(agentRole, eventType, message, payload = {}) {
  return { agentRole, eventType, message, payload, createdAt: new Date().toISOString() };
}

function buildAgentEvents({ actorType, seeker, company, jobbridgeFit, poolCount, rank, conflicts, scores }) {
  const skill = skillMatches(seeker, company);
  const companyName = company.name || company.companyName || '기업';
  const seekerName = seeker.name || '구직자';
  const seekerDistrict = seeker.homeDistrict || seeker.district || '거주지 미입력';
  const companyDistrict = company.officeDistrict || company.district || '근무지 미입력';
  const requiredText = skill.required.slice(0, 3).join('/') || '직무 조건';
  return [
    event('seeker', 'pool_scanned', actorType === 'seeker'
      ? `구직자 에이전트: ${companyDistrict} 포함 기업 ${poolCount}개를 조건순으로 탐색했습니다.`
      : `구직자 에이전트: ${seekerName}의 기술·통근·근무 선호를 회사 조건과 비교했습니다.`, { actorType, rank, poolCount }),
    event('company', 'pool_scanned', actorType === 'company'
      ? `기업 에이전트: ${requiredText} 후보 ${poolCount}명을 점수순으로 탐색했습니다.`
      : `기업 에이전트: ${companyName}의 필수 기술과 온보딩 조건을 후보 조건과 비교했습니다.`, { requiredSkills: skill.required, matchedRequired: skill.matchedRequired }),
    event('public_data', 'evidence_checked', `충남 공공데이터 에이전트: ${seekerDistrict}→${companyDistrict} 직종·임금·시장·훈련 점수 ${scores.publicDataScore}점을 확인했습니다.`, { scoreBreakdown: jobbridgeFit.scoreBreakdown || null, evidence: jobbridgeFit.evidence || jobbridgeFit.report?.evidence || [] }),
    event('condition_adjuster', 'negotiation_checked', conflicts.length
      ? `조건 조율 에이전트: ${conflicts[0].label} 등 ${conflicts.length}개 충돌을 조율 포인트로 표시했습니다.`
      : '조건 조율 에이전트: 큰 조건 충돌 없이 바로 대화 가능한 매칭으로 분류했습니다.', { conflicts }),
  ];
}

function buildRecommendationItem({ actorType, seeker, company, seekerProfileId, companyProfileId, jobbridgeFit, rank = 1, poolCount = 1 }) {
  const scores = perspectiveScores(jobbridgeFit);
  const conflicts = detectConflicts(seeker, company, jobbridgeFit);
  const potential = negotiationPotential({ finalScore: scores.finalScore, conflicts, seeker, company });
  const grade = recommendationGrade({ finalScore: scores.finalScore, conflicts, potential, company, seeker });
  const events = buildAgentEvents({ actorType, seeker, company, jobbridgeFit, poolCount, rank, conflicts, scores });
  return {
    rank,
    seekerProfileId,
    companyProfileId,
    title: `${seeker.name || '구직자'} ↔ ${company.name || company.companyName || '기업'}`,
    targetName: actorType === 'seeker' ? (company.name || company.companyName || '기업') : (seeker.name || '구직자'),
    targetType: actorType === 'seeker' ? 'company' : 'seeker',
    seeker,
    company,
    seekerScore: scores.seekerScore,
    companyScore: scores.companyScore,
    publicDataScore: scores.publicDataScore,
    finalScore: scores.finalScore,
    recommendationGrade: grade,
    negotiationPotential: potential,
    conflicts,
    explanation: explanationFor({ seeker, company, scores, conflicts, grade }),
    scoreBreakdown: jobbridgeFit.scoreBreakdown || {
      baseInterviewScore: jobbridgeFit.baseInterviewScore,
      occupationFit: jobbridgeFit.occupationFit,
      skillFit: jobbridgeFit.skillFit,
      wageFit: jobbridgeFit.wageFit,
      marketFit: jobbridgeFit.marketFit,
      trainingOrAdjustmentFit: jobbridgeFit.trainingOrAdjustmentFit,
      totalScore: jobbridgeFit.overallScore,
    },
    jobbridgeReport: jobbridgeFit.report || null,
    agentEvents: events,
  };
}

function buildRunEvents({ actorType, actorName, totalCandidates, topItem }) {
  const targetLabel = actorType === 'seeker' ? '회사' : '후보';
  return [
    event('system', 'recommendation_started', `${actorName || '에이전트'} 기준으로 ${targetLabel} ${totalCandidates}개를 탐색했습니다.`, { actorType, totalCandidates }),
    event('system', 'recommendation_ranked', topItem ? `최종 1순위는 ${topItem.targetName}이며 ${topItem.finalScore}점/${topItem.recommendationGrade}입니다.` : '추천 가능한 상대를 찾지 못했습니다.', { topScore: topItem?.finalScore || 0 }),
  ];
}

function normalizeLimit(value) {
  const n = Number(value || DEFAULT_LIMIT);
  if (!Number.isFinite(n)) return DEFAULT_LIMIT;
  return Math.max(1, Math.min(20, Math.round(n)));
}

module.exports = {
  DEFAULT_LIMIT,
  REFERENCE_SEEKERS,
  REFERENCE_COMPANIES,
  normalizeLimit,
  buildRecommendationItem,
  buildRunEvents,
  recommendationGrade,
  negotiationPotential,
  detectConflicts,
};
