import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validatePackage } from '../src/question-bank/validator.js';
import { checkAnswer } from '../src/quiz/scoring.js';
import { loadAuthorCatalog, inspectAuthorBank } from '../src/question-bank/author-catalog.js';

const path = 'author-banks/MoXin_QuickStart_Demo.json';
const bank = JSON.parse(readFileSync(path, 'utf8'));
const catalog = JSON.parse(readFileSync('author-banks.json', 'utf8'));
const sw = readFileSync('service-worker.js', 'utf8');
const id = 'MoXin_QuickStart_Demo';

assert.equal(catalog[0].id, id, 'new visitors should see the demo first');
assert.equal(new Set(catalog.map(entry => entry.id)).size, catalog.length, 'catalog IDs must be unique');
assert.equal(catalog[1].id, 'ERP_Planner_202509_V06');
assert.equal(catalog[0].source.kind, 'v2-json', 'reuse the existing author-bank loader');
assert.equal(catalog[0].source.url, './' + path);
assert.equal(bank.manifest.id, id);
assert.equal(bank.manifest.questionCount, 4);
assert.equal(bank.questions.length, 4);
assert.equal(new Set(bank.questions.map(q => q.type)).size, 4);
assert.deepEqual(bank.questions.map(q => q.type),
  ['single-choice', 'multiple-choice', 'true-false', 'fill-in']);
assert.ok(bank.manifest.description.includes('非證照考題'));
const report = validatePackage({ ...bank, assetPaths: [] });
assert.equal(report.valid, true, JSON.stringify(report.issues));
assert.equal(report.summary.errors, 0);
assert.ok(bank.questions.every(q => q.explanation.trim().length >= 20),
  'every demo question requires an actual explanation');

const [single, multiple, boolean, blank] = bank.questions;
assert.equal(checkAnswer(single, 'B'), true);
assert.equal(checkAnswer(single, 'A'), false);
assert.equal(checkAnswer(multiple, ['C', 'A']), true);
assert.equal(checkAnswer(multiple, ['A']), false);
assert.equal(checkAnswer(boolean, true), true);
assert.equal(checkAnswer(boolean, false), false);
assert.equal(checkAnswer(blank, '12'), true);
assert.equal(checkAnswer(blank, '13'), false);
assert.match(sw, /moxin-quiz-v5-5\.0\.0-prod-16/);
assert.ok(sw.includes("'./" + path + "'"),
  'demo JSON should be small enough to include in offline App Shell');

const fetchImpl = async url => ({
  ok: true,
  json: async () => {
    if (url === './author-banks.json') return catalog;
    if (url === './' + path) return bank;
    throw new Error('unexpected demo fetch: ' + url);
  },
});
const entries = await loadAuthorCatalog({ fetchImpl });
assert.equal(entries[0].id, id);
const inspected = await inspectAuthorBank(entries[0], { fetchImpl });
assert.equal(inspected.report.valid, true);
assert.equal(inspected.manifest.questionCount, 4);
assert.equal(inspected.source.kind, 'author-catalog');
console.log('B06-03 PASS: 4 original demo types, correct scoring, author catalog, offline asset and existing loader.');

// The quality management bank is loaded on demand, not in the offline app shell.
const qualityPath = 'author-banks/CIIE_Quality_Management_Past_Exams.json';
const qualityBank = JSON.parse(readFileSync(qualityPath, 'utf8'));
const qualityEntry = entries.find(entry => entry.id === 'CIIE_Quality_Management_Past_Exams');
assert.ok(qualityEntry, 'quality management bank must be registered');
assert.equal(qualityEntry.source.kind, 'v2-json');
assert.equal(qualityEntry.source.url, './' + qualityPath);
assert.equal(qualityEntry.version, qualityBank.manifest.version);
assert.equal(qualityEntry.questionCount, 537);
assert.equal(qualityBank.manifest.questionCount, 537);
assert.equal(qualityBank.questions.length, 537);
assert.equal(new Set(qualityBank.questions.map(q => q.id)).size, 537);
assert.equal(new Set(qualityBank.questions.map(q => q.chapter)).size, 12);
assert.ok(qualityBank.questions.every(q => q.type === 'single-choice' && q.explanation.trim() && q.options.some(o => o.id === q.answer[0])));
const qualityInspected = await inspectAuthorBank(qualityEntry, { fetchImpl: async url => {
  assert.equal(url, './' + qualityPath);
  return { ok: true, json: async () => qualityBank };
} });
assert.equal(qualityInspected.report.valid, true, JSON.stringify(qualityInspected.report.issues));
assert.equal(qualityInspected.report.summary.warnings, 0);
assert.equal(qualityInspected.manifest.questionCount, 537);
assert.equal(qualityInspected.manifest.metadata.sourceType, 'author');
assert.ok(!sw.includes("'./" + qualityPath + "'"), 'large bank must not be precached in app shell');
console.log('CIIE quality management bank: 537 questions, 12 sessions, author loader PASS (structure only).');
