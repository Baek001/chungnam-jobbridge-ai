import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import Database from 'better-sqlite3';

class FakeD1Statement {
  constructor(db, sql, binds = []) { this.db = db; this.sql = sql; this.binds = binds; }
  bind(...binds) { return new FakeD1Statement(this.db, this.sql, binds); }
  async all() { return { results: this.db.prepare(this.sql).all(...this.binds), success: true }; }
  async first() { return this.db.prepare(this.sql).get(...this.binds) || null; }
  async run() { const meta = this.db.prepare(this.sql).run(...this.binds); return { success: true, meta }; }
}
class FakeD1Database {
  constructor(db) { this.db = db; }
  prepare(sql) { return new FakeD1Statement(this.db, sql); }
}

async function importPagesFunction() {
  const source = await fs.readFile('functions/api/[[path]].js', 'utf8');
  const encoded = Buffer.from(source, 'utf8').toString('base64');
  return import(`data:text/javascript;base64,${encoded}`);
}

async function request(onRequest, env, method, pathName, body) {
  const request = new Request(`https://jobbridge.test${pathName}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const response = await onRequest({ request, env, params: {} });
  const data = await response.json();
  if (!response.ok || data.ok === false) throw new Error(`${method} ${pathName} failed: ${data.error || response.status}`);
  return data;
}

async function requestExpectError(onRequest, env, method, pathName, body) {
  const request = new Request(`https://jobbridge.test${pathName}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const response = await onRequest({ request, env, params: {} });
  const data = await response.json();
  if (response.ok || data.ok !== false) throw new Error(`${method} ${pathName} was expected to fail but succeeded`);
  return { status: response.status, data };
}

const sqlite = new Database(':memory:');
sqlite.exec(await fs.readFile('migrations/0001_schema.sql', 'utf8'));
sqlite.exec(await fs.readFile('migrations/0002_seed_employment_data.sql', 'utf8'));
const { onRequest } = await importPagesFunction();
const env = { DB: new FakeD1Database(sqlite), GEMINI_MODEL: 'gemini-3-flash-preview' };

const health = await request(onRequest, env, 'GET', '/api/health');
const summary = await request(onRequest, env, 'GET', '/api/employment-data/summary');
if (summary.counts.sources < 4 || summary.counts.occupationCodes < 10) throw new Error('seed counts are too low');
const authUsername = `cf_agent_${Date.now()}`;
const auth = await request(onRequest, env, 'POST', '/api/auth/enter', { username: authUsername, password: 'cf-pass', accountType: 'seeker', displayName: 'CF 구직자' });
if (!auth.account?.id || !auth.account.isNew) throw new Error('CF simple account signup failed');
const authAgain = await request(onRequest, env, 'POST', '/api/auth/enter', { username: authUsername, password: 'cf-pass', accountType: 'seeker' });
if (!authAgain.account?.id || authAgain.account.isNew) throw new Error('CF simple account re-entry failed');
const wrongPassword = await requestExpectError(onRequest, env, 'POST', '/api/auth/enter', { username: authUsername, password: 'wrong-pass' });
if (wrongPassword.status !== 401) throw new Error('CF wrong password should return 401');
const demo = await request(onRequest, env, 'POST', '/api/demo/start', { accountId: auth.account.id, sessionId: auth.account.sessionId, limit: 3 });
if (!demo.preFinalInterviewPackage?.interviewChecklist?.length || !demo.topMatch?.companyProfileId || !demo.matchRunId) throw new Error('CF demo flow missing pre-final package or top match');
const session = await request(onRequest, env, 'POST', '/api/sessions', { metadata: { source: 'cloudflare-smoke' } });
const sessionId = session.session.id;
const seeker = await request(onRequest, env, 'POST', '/api/seekers', { sessionId, seeker: { name: 'CF 테스트 구직자', desiredRole: '데이터 분석가', skills: ['Python', 'SQL', '데이터 시각화'], skillGaps: ['클라우드'], desiredWorkType: '하이브리드', salaryExpectation: '3600만원 이상' } });
const company = await request(onRequest, env, 'POST', '/api/companies', { sessionId, company: { name: 'CF 테스트 기업', position: '주니어 데이터 분석가', requiredSkills: ['Python', 'SQL'], niceToHave: ['클라우드'], workPolicy: '하이브리드', salaryRange: '3500~4200만원', trainingSupport: true } });
const match = await request(onRequest, env, 'POST', '/api/matches/run', { sessionId, seekerProfileId: seeker.seekerProfileId, companyProfileId: company.companyProfileId });
if (!match.matchRunId || !match.scoreBreakdown?.totalScore) throw new Error('match response missing score');
if (!match.preFinalInterviewPackage?.interviewChecklist?.length) throw new Error('match response missing pre-final package');
const savedMatch = await request(onRequest, env, 'GET', `/api/matches/${match.matchRunId}`);
if (savedMatch.match.id !== match.matchRunId) throw new Error('saved match reload failed');
const rec = await request(onRequest, env, 'POST', '/api/recommendations/run', { sessionId, actorType: 'seeker', profileId: seeker.seekerProfileId, limit: 3 });
if (!rec.recommendationRunId || !Array.isArray(rec.recommendations)) throw new Error('recommendation response invalid');
console.log(`ok: cloudflare functions smoke runtime=${health.runtime} totalScore=${match.totalScore} recItems=${rec.recommendations.length} demoTop=${demo.topMatch.targetName}`);
