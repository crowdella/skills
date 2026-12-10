#!/usr/bin/env node
// Crowdella free event kit: get a built site online, in the organiser's own accounts.
// Usage: node scripts/publish.mjs <site-folder> --to <netlify|surge|zip> [--name <subdomain>]
//   netlify  zip the site and give the Netlify Drop steps (drag in, then sign up free to keep it)
//   surge    print the one command to publish with Surge from their own Terminal (free, custom domain)
//   zip      zip the site for them to upload to their own host
// Crowdella never hosts free-kit sites and never sees the organiser's hosting accounts.
// Licence: PolyForm Shield 1.0.0 (https://polyformproject.org/licenses/shield/1.0.0). Required Notice: Copyright 2026 Manomay Informatics LLC (https://www.crowdella.com)
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve, relative, basename, dirname, sep } from 'node:path';
import { deflateRawSync } from 'node:zlib';

const die = (m) => { console.error(`✗ ${m}`); process.exit(1); };
const argv = process.argv.slice(2);
const opt = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : undefined);
const dir = argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
const to = opt('--to');
if (!dir || !['netlify', 'surge', 'zip'].includes(to)) die('Usage: publish.mjs <site-folder> --to <netlify|surge|zip> [--name <subdomain>]');

const SITE = resolve(dir);
const MARKER = '.crowdella-event.json';
if (!existsSync(join(SITE, 'index.html')) || !existsSync(join(SITE, MARKER))) die(`${SITE} is not a site built by the kit (no index.html or ${MARKER}); build it first`);
const marker = JSON.parse(readFileSync(join(SITE, MARKER), 'utf8'));
if (marker.status !== 'publish') die('this is a PREVIEW build. Fix what the build listed, run it again without --preview until it says "Ready to publish", then publish');

// Every file except hidden ones (the kit's marker, .DS_Store and the like).
const files = [];
(function walk(d) {
  for (const n of readdirSync(d).sort()) {
    if (n.startsWith('.')) continue;
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p); else files.push(p);
  }
})(SITE);

// Minimal ZIP writer (deflate), no dependencies.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(list, root) {
  const parts = [], central = [];
  let offset = 0;
  const now = new Date(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of list) {
    const name = Buffer.from(relative(root, f).split(sep).join('/'), 'utf8');
    const data = readFileSync(f), comp = deflateRawSync(data, { level: 9 }), crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12); local.writeUInt32LE(crc, 14); local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    parts.push(local, name, comp);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8); cen.writeUInt16LE(8, 10);
    cen.writeUInt16LE(time, 12); cen.writeUInt16LE(date, 14); cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(data.length, 24);
    cen.writeUInt16LE(name.length, 28); cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += 30 + name.length + comp.length;
  }
  const cenBuf = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10);
  end.writeUInt32LE(cenBuf.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cenBuf, end]);
}

const slug = (opt('--name') || marker.id || basename(SITE)).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const sizeMb = (files.reduce((s, f) => s + statSync(f).size, 0) / 1048576).toFixed(1);
const after = '  After it is live: tell your assistant the address, so it can set it as the site\'s web address (share links and calendar files) and rebuild.\n  Coming soon: host on your own domain with a free Crowdella account (crowdella.com).';

if (to === 'surge') {
  console.log(`✓ Ready for Surge (free, your own account, custom domain free). ${files.length} files, ${sizeMb} MB.
  In your own Terminal (not inside the assistant: Surge asks for your email and a password the first time), run:

    npx surge "${SITE}" ${slug}.surge.sh

  First time: it creates your free Surge account. If that name is taken, pick another, e.g. ${slug}-${new Date().getFullYear()}.surge.sh.
  Your own domain later: point it at Surge (surge.sh/help) and run the same command with your domain.
${after}`);
} else {
  const out = join(dirname(SITE), `${slug}.zip`);
  writeFileSync(out, zip(files, SITE));
  console.log(`✓ Zipped ${files.length} files (${sizeMb} MB): ${out}`);
  if (to === 'netlify') console.log(`  Publish with Netlify Drop (free, your own account):
    1. Open https://app.netlify.com/drop
    2. Drag ${basename(out)} onto the page. You get a live address in seconds.
    3. Sign up free and claim the site within the hour, or Netlify deletes it.
  Updates later: drag a new zip onto the site's Deploys page in Netlify.
${after}`);
  else console.log(`  Upload it to your own host: unzip, then put the files where your web host serves them (for example a folder like yoursite.com/events/${slug}/).
  index.html is the home page; keep the folders as they are.
${after}`);
}
