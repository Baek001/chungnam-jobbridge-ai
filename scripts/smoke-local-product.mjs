import { spawn } from 'node:child_process';
import { assertRecommendationResponse } from './recommendation-smoke-assertions.mjs';

const port = process.env.SMOKE_PORT || '8321';
const base = `http://127.0.0.1:${port}`;
const requireLiveGemini = process.argv.includes('--require-live-gemini');

function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

async function waitForServer() {
  for (let i = 0; i < 100; i += 1) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return await res.json();
    } catch (_) {}
    await wait(300);
  }
  throw new Error('server did not become ready');
}

async function post(path, body) {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok || data.ok === false) throw new Error(`${path} failed: ${JSON.stringify(data)}`);
  return data;
}

async function postExpectError(path, body) {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (res.ok || data.ok !== false) throw new Error(`${path} was expected to fail but succeeded`);
  return { status: res.status, data };
}

async function get(path) {
  const res = await fetch(`${base}${path}`);
  const data = await res.json();
  if (!res.ok || data.ok === false) throw new Error(`${path} failed: ${JSON.stringify(data)}`);
  return data;
}

async function getText(path) {
  const res = await fetch(`${base}${path}`);
  const text = await res.text();
  if (!res.ok || !(text.includes('충남잡브릿지 AI') || text.includes('Chungnam JobBridge AI'))) throw new Error(`${path} page smoke failed`);
  return text;
}

const child = spawn(process.execPath, ['server.js'], {
  env: { ...process.env, PORT: port },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
child.stdout.on('data', (chunk) => { output += chunk.toString(); });
child.stderr.on('data', (chunk) => { output += chunk.toString(); });

try {
  const health = await waitForServer();
  if (health.runtime !== 'local-express') throw new Error('unexpected health runtime');
  if (!health.version || !health.build?.commit) throw new Error('health build metadata missing');
  if (requireLiveGemini && !health.geminiConfigured) {
    throw new Error('Live Gemini smoke requires GEMINI_API_KEY in local .env/environment. Do not paste keys into source files or chat logs.');
  }

  for (const page of ['/', '/demo.html', '/seeker.html', '/company.html', '/match.html']) {
    await getText(page);
  }

  const summary = await get('/api/employment-data/summary');
  if (!summary.summary?.sources || !summary.summary?.occupationCodes) throw new Error('employment data summary missing counts');

  const authUsername = `smoke_agent_${Date.now()}`;
  const auth = await post('/api/auth/enter', { username: authUsername, password: 'smoke-pass', accountType: 'seeker', displayName: '스모크 구직자' });
  if (!auth.account?.id || !auth.account.isNew) throw new Error('simple account signup did not create account');
  const authAgain = await post('/api/auth/enter', { username: authUsername, password: 'smoke-pass', accountType: 'seeker' });
  if (!authAgain.account?.id || authAgain.account.isNew) throw new Error('simple account re-entry did not reuse account');
  const wrongPassword = await postExpectError('/api/auth/enter', { username: authUsername, password: 'wrong-pass' });
  if (wrongPassword.status !== 401) throw new Error('wrong password should return 401');
  const demo = await post('/api/demo/start', { accountId: auth.account.id, sessionId: auth.account.sessionId, limit: 3 });
  if (!demo.preFinalInterviewPackage?.interviewChecklist?.length || !demo.topMatch?.companyProfileId || !demo.matchRunId) {
    throw new Error('zero-input demo did not return pre-final-interview package with top match');
  }

  const session = await post('/api/sessions', { metadata: { smoke: true } });
  const seeker = await post('/api/seekers', {
    sessionId: session.session.id,
    seeker: {
      name: '스모크 후보',
      email: 'smoke.seeker@chungnam-jobbridge.demo',
      homeDistrict: '아산시',
      role: 'AI 데이터 분석가',
      skills: ['Python', 'SQL', '데이터 분석'],
      skillGaps: ['ML'],
      commuteLimitMinutes: 45,
      desiredWorkType: '하이브리드',
      salaryExpectation: '4200만원 이상',
    },
  });
  const company = await post('/api/companies', {
    sessionId: session.session.id,
    company: {
      name: '천안 AI 서비스 스튜디오',
      contact: '테스트 담당자',
      officeDistrict: '천안시',
      industry: 'AI·데이터 서비스',
      industryCode: 'AIData',
      position: 'AI 데이터 분석가',
      requiredSkills: ['Python', 'SQL', '데이터 분석'],
      niceToHave: ['ML', 'BI', '공공데이터'],
      workPolicy: '주 2일 출근 하이브리드',
      salaryRange: '4000~5600만원',
      trainingSupport: true,
    },
  });
  const match = await post('/api/matches/run', {
    sessionId: session.session.id,
    seekerProfileId: seeker.seekerProfileId,
    companyProfileId: company.companyProfileId,
  });
  const requiredScores = ['occupationFit', 'skillFit', 'wageFit', 'marketFit', 'trainingOrAdjustmentFit'];
  const missingScores = requiredScores.filter((key) => !Number.isFinite(Number(match.scoreBreakdown?.[key])));
  if (!match.matchRunId || missingScores.length || !match.geminiReport?.text) {
    throw new Error(`match payload missing scores (${missingScores.join(', ')}) or Gemini/fallback report`);
  }
  if (!match.preFinalInterviewPackage?.interviewChecklist?.length) {
    throw new Error('match payload missing pre-final-interview package');
  }

  const report = match.jobbridgeReport || {};
  if (!Array.isArray(report.evidence) || report.evidence.length < 3) {
    throw new Error('match payload missing Chungnam public-data evidence');
  }
  if (!Array.isArray(report.candidateActions) || report.candidateActions.length === 0) throw new Error('match payload missing seeker actions');
  if (!Array.isArray(report.companyActions) || report.companyActions.length === 0) throw new Error('match payload missing company actions');
  if (!Array.isArray(report.risks)) throw new Error('match payload missing risk list');
  if (!match.recommendation || !match.riskLevel) throw new Error('match payload missing recommendation or risk level');

  const seekerRecommendations = await post('/api/recommendations/run', {
    sessionId: session.session.id,
    actorType: 'seeker',
    profileId: seeker.seekerProfileId,
    limit: 3,
  });
  const topCompany = assertRecommendationResponse(seekerRecommendations, { expectedActorType: 'seeker' });
  const loadedSeekerRecommendations = await get(`/api/recommendations/${seekerRecommendations.recommendationRunId}`);
  if (!Array.isArray(loadedSeekerRecommendations.recommendations) || loadedSeekerRecommendations.recommendations.length < 1) {
    throw new Error('saved seeker recommendations missing');
  }

  const companyRecommendations = await post('/api/recommendations/run', {
    sessionId: session.session.id,
    actorType: 'company',
    profileId: company.companyProfileId,
    limit: 3,
  });
  const topSeeker = assertRecommendationResponse(companyRecommendations, { expectedActorType: 'company' });

  if ((health.geminiConfigured || requireLiveGemini) && match.geminiReport.status !== 'ok') {
    throw new Error(`Gemini key is configured or required but live Gemini analysis did not succeed: ${match.geminiReport.status}`);
  }
  const loaded = await get(`/api/matches/${match.matchRunId}`);
  if (!loaded.match || loaded.match.totalScore !== match.totalScore) throw new Error('match reload mismatch');
  for (const key of requiredScores) {
    if (Number(loaded.match.scoreBreakdown?.[key]) !== Number(match.scoreBreakdown?.[key])) throw new Error(`persisted score mismatch for ${key}`);
  }
  if (!loaded.match.geminiReport?.text) throw new Error('persisted Gemini/fallback report missing');
  console.log(`ok: local product smoke totalScore=${match.totalScore} matchRunId=${match.matchRunId} seekerTop=${topCompany.targetName} companyTop=${topSeeker.targetName} demoTop=${demo.topMatch.targetName} geminiStatus=${match.geminiReport.status}`);
} finally {
  child.kill('SIGTERM');
  await wait(200);
}

child.on('exit', () => {});
