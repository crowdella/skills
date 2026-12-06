#!/usr/bin/env node
// Generate THIRD_PARTY_NOTICES.md from registry/registry.json.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadRegistry, today, ok } from './lib.mjs';

const reg = loadRegistry();
const lines = [
  '# Third-party notices: design-engine',
  '',
  `Generated ${today()} from \`registry/registry.json\` by \`npm run notices\`. Do not edit by hand.`,
  '',
  'Every vendored asset is listed in the registry with its source, version, licence and SHA-256. Full licence texts are in `licenses/`; each font folder also carries its own `LICENSE.txt`.',
  '',
  '| Source | Version | Licence | Assets | Copyright | Licence text |',
  '|---|---|---|---|---|---|',
];
for (const s of Object.values(reg.sources).sort((a, b) => a.package.localeCompare(b.package))) {
  const n = reg.assets.filter((a) => a.source === s.package).length;
  lines.push(`| ${s.package} | ${s.version} | ${s.license} | ${n} | ${s.copyright.replace(/\|/g, '/')} | \`${s.licenseFile}\` |`);
}
const credits = reg.assets.filter((a) => a.credit);
if (credits.length) {
  lines.push('', '## Attribution required', '');
  for (const c of [...new Set(credits.map((a) => a.credit))]) lines.push(`- ${c}`);
}
lines.push('', '## Reference-only sources (no code or assets copied)', '',
  '- 21st.dev: layout and behaviour reference only. Components are React/Tailwind and licensed per component; none are copied here.',
  '- Figma Community: design reference. Any reused file must be added to the registry with creator, URL and licence (CC BY 4.0 needs credit).',
  '');
lines.push('## Notes', '',
  '- Lucide icons are ISC, except the Feather-derived icons listed in Lucide\'s licence, which are MIT; the registry records the licence per icon.',
  '- Fonts are self-hosted under the SIL Open Font License 1.1 (or the licence shown). Fonts must not be sold on their own.',
  '');
writeFileSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'), lines.join('\n'));
ok('THIRD_PARTY_NOTICES.md');
