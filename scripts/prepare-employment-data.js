#!/usr/bin/env node
const path = require("path");
const fs = require("fs");
const { getDb } = require("../db");
const { loadEmploymentSeedData, seedReferenceData } = require("../lib/employment-data-service");

const root = path.join(__dirname, "..");
const required = [
  ["data/employment/sources.json", path.join(root, "data", "employment", "sources.json")],
  ["data/employment/seed/occupation-codes.json", path.join(root, "data", "employment", "seed", "occupation-codes.json")],
  ["data/employment/seed/worknet-occupation-classes.json", path.join(root, "data", "employment", "seed", "worknet-occupation-classes.json")],
  ["data/employment/seed/wage-statistics.json", path.join(root, "data", "employment", "seed", "wage-statistics.json")],
  ["data/employment/seed/market-metrics.json", path.join(root, "data", "employment", "seed", "market-metrics.json")],
  ["data/employment/seed/training-programs.json", path.join(root, "data", "employment", "seed", "training-programs.json")],
];

function main() {
  const missing = required.filter(([, file]) => !fs.existsSync(file));
  if (missing.length) {
    console.error(JSON.stringify({ ok: false, missing: missing.map(([label]) => label) }, null, 2));
    process.exit(1);
  }

  const seed = loadEmploymentSeedData();
  const counts = {
    sources: seed.sources.length,
    occupationCodes: seed.occupationCodes.length,
    worknetOccupationClasses: seed.worknetOccupationClasses.length,
    wageStatistics: seed.wageStatistics.length,
    marketMetrics: seed.marketMetrics.length,
    trainingPrograms: seed.trainingPrograms.length,
  };
  const ok = counts.sources >= 3 && counts.occupationCodes >= 5 && counts.worknetOccupationClasses >= 5 && counts.marketMetrics >= 3;
  if (!ok) {
    console.error(JSON.stringify({ ok: false, counts, message: "충남 공공데이터 seed 데이터가 부족합니다." }, null, 2));
    process.exit(1);
  }

  let seeded = null;
  if (!process.argv.includes("--check-only")) {
    seeded = seedReferenceData(getDb(), seed);
  }

  console.log(JSON.stringify({ ok: true, mode: process.argv.includes("--check-only") ? "check-only" : "seeded", counts, seeded }, null, 2));
}

main();
