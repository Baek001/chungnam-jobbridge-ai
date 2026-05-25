import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { calculateJobBridge, loadEmploymentSeedData } = require('../lib/employment-data-service.js');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const readJson = (relative) => JSON.parse(read(relative));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.codex') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

const pkg = readJson('package.json');
assert(pkg.name === 'chungnam-jobbridge-ai', 'package name must be Chungnam-specific');
assert(!JSON.stringify(pkg).toLowerCase().includes('gwangju'), 'package metadata/scripts must not reference Gwangju');

const wrangler = read('wrangler.toml');
assert(/name\s*=\s*"chungnam-jobbridge-ai"/.test(wrangler), 'Cloudflare Pages project name must be chungnam-jobbridge-ai');
assert(/database_name\s*=\s*"chungnam-jobbridge-db"/.test(wrangler), 'D1 database name must be chungnam-jobbridge-db');
assert(!/gwangju|광주/i.test(wrangler), 'wrangler.toml must not reference Gwangju');

const dbSource = read('db.js');
assert(dbSource.includes('chungnam-jobbridge.local.db'), 'local sqlite DB path must be Chungnam-specific');
assert(!/gwangju|광주/i.test(dbSource), 'db.js must not reference Gwangju');

const checkedRoots = ['server.js', 'db.js', 'lib', 'functions', 'public', 'data', 'migrations', 'README.md', 'docs', 'submission', '.env.example', '.gitignore', 'wrangler.toml'];
const scannedFiles = checkedRoots.flatMap((relative) => {
  const full = path.join(root, relative);
  if (!fs.existsSync(full)) return [];
  return fs.statSync(full).isDirectory() ? walk(full) : [full];
});
const forbiddenHits = [];
for (const full of scannedFiles) {
  const text = fs.readFileSync(full, 'utf8');
  if (/gwangju|광주/i.test(text)) forbiddenHits.push(path.relative(root, full));
}
assert(forbiddenHits.length === 0, `runtime/submission files still reference Gwangju: ${forbiddenHits.join(', ')}`);

const sources = readJson('data/employment/sources.json');
const sourceIds = new Set(sources.map((source) => source.sourceId));
assert(sourceIds.has('chungnam_alldam_portal'), 'Chungnam Alldam source must be registered');
assert(sources.every((source) => !/gwangju|광주/i.test(`${source.sourceId} ${source.name} ${source.url} ${source.usePurpose}`)), 'source registry must not include Gwangju references');
for (const source of sources) assert(/^https?:\/\//.test(source.url), `source ${source.sourceId} must have an http(s) URL`);

const seed = loadEmploymentSeedData();
const referencedSeedIds = new Set([
  ...seed.marketMetrics.map((row) => row.sourceId),
  ...seed.trainingPrograms.map((row) => row.sourceId),
  ...seed.occupationCodes.map((row) => row.sourceId),
  ...seed.worknetOccupationClasses.map((row) => row.sourceId),
  ...seed.wageStatistics.map((row) => row.sourceId),
]);
const missingSeedSources = [...referencedSeedIds].filter((id) => !sourceIds.has(id));
assert(missingSeedSources.length === 0, `seed records reference missing sources: ${missingSeedSources.join(', ')}`);

const migration = read('migrations/0002_seed_employment_data.sql');
const migrationSourceMatches = [...migration.matchAll(/INSERT OR REPLACE INTO public_data_sources .*?VALUES \('([^']+)'/g)];
const migrationSources = migrationSourceMatches.map((match) => match[1]);
assert(migrationSources.length === sources.length, 'D1 seed migration source count must match JSON source registry');
const migrationSourceIds = new Set(migrationSources);
const missingMigrationSources = [...sourceIds].filter((id) => !migrationSourceIds.has(id));
assert(missingMigrationSources.length === 0, `D1 seed migration missing source IDs: ${missingMigrationSources.join(', ')}`);
assert(!/gwangju|광주/i.test(migration), 'D1 seed migration must not include Gwangju references');

const fit = calculateJobBridge({
  seeker: {
    name: '충남 테스트 구직자',
    homeDistrict: '아산시',
    role: 'AI 데이터 분석가',
    skills: ['Python', 'SQL', '데이터 분석'],
    salaryExpectation: '4200만원',
    desiredWorkType: '하이브리드',
  },
  company: {
    name: '천안 AI 서비스 기업',
    officeDistrict: '천안시',
    industry: 'AI·데이터 서비스',
    position: 'AI 데이터 분석가',
    requiredSkills: ['Python', 'SQL', '데이터 분석'],
    salaryRange: '4000~5600만원',
    trainingSupport: true,
  },
});
assert(fit.overallScore >= 60, 'sample Chungnam match should produce a plausible score');
assert(fit.dataSources.some((source) => source.sourceId?.startsWith('chungnam_')), 'match evidence must include Chungnam public-data sources');
assert(fit.dataSources.every((source) => sourceIds.has(source.sourceId)), 'match evidence must use registered source IDs');
assert(fit.dataSources.some((source) => /충남|충청남도/.test(`${source.name} ${source.usePurpose}`)), 'match data sources should preserve Chungnam framing');

console.log(`ok: Chungnam separation checks passed files=${scannedFiles.length} sources=${sources.length} migrationSources=${migrationSources.length} score=${fit.overallScore}`);
