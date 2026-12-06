#!/usr/bin/env node
// Self-test: the good example must pass; each bad fixture must fail for the right reason.
import { spawnSync } from 'node:child_process';
const run = (args) => spawnSync('node', args, { encoding: 'utf8' });
const cases = [
  ['licence registry is clean', ['scripts/check-licences.mjs', '--site', 'examples'], 0, /passed/],
  ['example page passes icon check', ['scripts/check-icons.mjs', 'examples'], 0, /passed/],
  ['mixed icon styles fail', ['scripts/check-icons.mjs', 'tests/fixtures/bad-mixed.html'], 1, /mixes icon styles/],
  ['mixed stroke widths fail', ['scripts/check-icons.mjs', 'tests/fixtures/bad-mixed.html'], 1, /stroke widths/],
  ['emoji fail, symbols like © and arrows pass', ['scripts/check-icons.mjs', 'tests/fixtures/bad-emoji.html'], 1, /emoji "🚀"[\s\S]*emoji "💾"(?![\s\S]*©)/],
  ['CDN font fails', ['scripts/check-licences.mjs', '--site', 'tests/fixtures'], 1, /fonts\.googleapis\.com/],
  ['CSS in tokens is well-formed', ['scripts/check-css.mjs'], 0, /passed/],
  ['comment closed early is caught', ['scripts/check-css.mjs', 'tests/fixtures/bad-comment.css'], 1, /stray/],
  ['all 7 string catalogues match en.json', ['scripts/check-i18n.mjs'], 0, /7 languages/],
  ['Proxima Nova maps to Figtree', ['scripts/match-font.mjs', "'Proxima Nova', Helvetica, sans-serif"], 0, /Figtree\s+\[close\]/],
  ['Arial maps width-compatible to Arimo', ['scripts/match-font.mjs', 'Arial'], 0, /Arimo\s+\[metric\]/],
  ['weight words are stripped (Gotham Bold)', ['scripts/match-font.mjs', 'Gotham Bold'], 0, /Montserrat/],
  ['missing body font is paired', ['scripts/match-font.mjs', '--heading', 'Didot'], 0, /Lora\s+\[paired\]/],
  ['site fonts are all self-hosted', ['scripts/check-fonts.mjs', 'examples', 'tokens'], 0, /passed/],
  ['unhosted brand font in CSS fails', ['scripts/check-fonts.mjs', 'tests/fixtures/bad-font.css'], 1, /Proxima Nova/],
  ['blocked Iconify brand set refused', ['scripts/add-icon.mjs', 'iconify:simple-icons', 'zoom'], 1, /blocked/],
];
let failed = 0;
for (const [name, args, code, re] of cases) {
  const r = run(args);
  const out = r.stdout + r.stderr;
  const pass = r.status === code && re.test(out);
  if (!pass) failed++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${pass ? '' : `\n      exit ${r.status}, output:\n${out}`}`);
}
process.exit(failed ? 1 : 0);
