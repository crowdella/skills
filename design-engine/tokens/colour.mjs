// Crowdella design engine: colour helpers (OKLCH) for the brand check and preset palettes.
// PolyForm Shield 1.0.0. Required Notice: Copyright 2026 Manomay Informatics LLC (https://www.crowdella.com)

const toLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGam = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

export function hexToOklch(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => toLin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}

function oklchToRgb({ l, c, h }) {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_, -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_, -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_];
}

// Nearest displayable colour: lower the chroma until the colour fits in sRGB.
export function oklchToHex({ l, c, h }) {
  let cc = c, rgb = oklchToRgb({ l, c: cc, h });
  while (cc > 0 && rgb.some((v) => v < -0.0005 || v > 1.0005)) { cc -= 0.002; rgb = oklchToRgb({ l, c: cc, h }); }
  return `#${rgb.map((v) => Math.round(Math.min(1, Math.max(0, toGam(Math.min(1, Math.max(0, v))))) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => toLin(parseInt(h.slice(i, i + 2), 16) / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

// A colour reads as dull when it has little colourfulness for its lightness (greys, grey-greens, muddy teals).
export const isDull = (hex, min = 0.1) => { const { l, c } = hexToOklch(hex); return l > 0.2 && l < 0.92 && c < min; };

// The same hue, as colourful as the screen can show it. For a main colour (forWhiteText), only lightness levels where
// white text still reads at 4.5:1 are considered. Returns { hex, gain } (gain = extra colourfulness, OKLCH chroma).
export function vivid(hex, { forWhiteText = false } = {}) {
  const o = hexToOklch(hex);
  let best = { hex, c: o.c };
  for (let l = 0.3; l <= 0.78; l += 0.01) {
    const cand = oklchToHex({ l, c: 0.3, h: o.h });
    if (forWhiteText && contrast(cand, '#FFFFFF') < 4.5) continue;
    const c = hexToOklch(cand).c;
    if (c > best.c + 0.001 && Math.abs(l - o.l) <= 0.18) best = { hex: cand, c };
  }
  return { hex: best.hex, gain: best.c - o.c };
}

// Preset palettes for organisers without a brand. Vivid, contrast-checked (tests/run.mjs).
export const PALETTES = {
  azure: { label: 'Azure and amber', primary: '#1B5BE8', accent: '#F2A91D', ink: '#121A33', surface: '#F7F8FC' },
  ocean: { label: 'Ocean and orange', primary: '#0369A1', accent: '#F97316', ink: '#0F172A', surface: '#F6F9FC' },
  midnight: { label: 'Midnight and coral', primary: '#24308F', accent: '#FF6B4A', ink: '#11142B', surface: '#F8F8FB' },
  magenta: { label: 'Magenta and gold', primary: '#BE185D', accent: '#FFB21F', ink: '#1D1320', surface: '#FFF8FA' },
  ember: { label: 'Ember and sky', primary: '#C2410C', accent: '#38BDF8', ink: '#1C1410', surface: '#FFF9F5' },
  royal: { label: 'Royal blue and lime', primary: '#1D4ED8', accent: '#A3E635', ink: '#0F1A33', surface: '#F7F9FF' },
};
