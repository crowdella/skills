// Shared helpers for the design-engine scripts. No dependencies beyond Node 18+.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const NM = join(ROOT, 'node_modules');
export const REGISTRY = join(ROOT, 'registry', 'registry.json');
export const ALLOWLIST = join(ROOT, 'registry', 'allowlist.json');

export const rel = (p) => relative(ROOT, p).split(sep).join('/');
export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
export const readJSON = (p) => JSON.parse(readFileSync(p, 'utf8'));
export const writeJSON = (p, data) => { ensureDir(dirname(p)); writeFileSync(p, JSON.stringify(data, null, 2) + '\n'); };
export const ensureDir = (d) => { if (!existsSync(d)) mkdirSync(d, { recursive: true }); };
export const today = () => new Date().toISOString().slice(0, 10);

export function loadRegistry() {
  return existsSync(REGISTRY) ? readJSON(REGISTRY) : { schema: 1, sources: {}, assets: [] };
}
export function saveRegistry(reg) {
  reg.assets.sort((a, b) => a.path.localeCompare(b.path));
  writeJSON(REGISTRY, reg);
}
export const loadAllowlist = () => readJSON(ALLOWLIST);

/** Read name, version and licence of an installed package. Fails if not installed. */
export function pkgInfo(name) {
  const p = join(NM, name, 'package.json');
  if (!existsSync(p)) fail(`Package ${name} is not installed. Add it with: npm i -D -E ${name}  (read its files and licence first)`);
  const j = readJSON(p);
  const lic = typeof j.license === 'string' ? j.license : j.license?.type;
  return { name, version: j.version, license: lic || 'UNKNOWN', dir: join(NM, name), homepage: j.homepage || j.repository?.url || '' };
}

/** Copy a package's licence text into licenses/ and register the source. Returns the licence file path. */
export function registerSource(reg, info, { licenseText, licenseName, note } = {}) {
  const text = licenseText ?? findLicenseText(info.dir);
  if (!text) fail(`No licence file found in ${info.name}; it cannot be used.`);
  const file = `licenses/${info.name.replace(/[@/]/g, (c) => (c === '@' ? '' : '__'))}.LICENSE.txt`;
  ensureDir(join(ROOT, 'licenses'));
  writeFileSync(join(ROOT, file), text);
  const copyright = (text.match(/^.*copyright.*$/im) || [''])[0].trim();
  reg.sources[info.name] = {
    package: info.name, version: info.version, license: licenseName || info.license,
    licenseFile: file, copyright, homepage: info.homepage, ...(note ? { note } : {}), checked: today(),
  };
  return file;
}

export function findLicenseText(dir) {
  for (const f of ['LICENSE', 'LICENSE.txt', 'LICENSE.md', 'license', 'OFL.txt', 'LICENCE']) {
    const p = join(dir, f);
    if (existsSync(p)) return readFileSync(p, 'utf8');
  }
  return null;
}

export function assertAllowed(license, allow, what) {
  const entry = allow.licenses[license];
  if (!entry) fail(`${what}: licence "${license}" is not on the allow-list (registry/allowlist.json). Not added.`);
  return entry;
}

export function upsertAsset(reg, asset) {
  const i = reg.assets.findIndex((a) => a.path === asset.path);
  if (i >= 0) reg.assets[i] = asset; else reg.assets.push(asset);
}

export function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

export function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      args[k] = v ?? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true);
    } else args._.push(a);
  }
  return args;
}

export function fail(msg) { console.error(`✗ ${msg}`); process.exit(1); }
export const ok = (msg) => console.log(`✓ ${msg}`);
