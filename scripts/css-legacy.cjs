'use strict';
// Older phone web engines (Android System WebView before Chrome 111, e.g. phones whose system no longer updates it)
// silently drop styles they do not understand, so colours, see-through panels and spacing came out different from
// phone to phone. This step, run by build-web.cjs, keeps every stylesheet readable for them without changing what a
// current engine shows:
//
//  1. color-mix(...)  → a plain colour written just before the same property (marked /*fb*/). Current engines use
//                       the later color-mix value; old ones drop it and keep the plain one.
//  2. 100svh          → the same declaration in vh first (svh is Chrome 108+).
//  3. X:has(Y)        → a copy of the rule right after it with X.has-N instead, inside @supports not selector(:has(a))
//                       (marked /*fb-has*/…/*fb-end*/);
//                       app/has-lite.js adds .has-N where Y matches — only on engines without :has (Chrome 105+).
//
// Idempotent: earlier fallbacks are removed first, so running it again gives the same file.

const COLOR_PROPS = /^(color|-webkit-text-fill-color|fill|stroke|caret-color|text-decoration-color|accent-color)$/;

function stripFallbacks(css) {
  return css
    .replace(/\/\*fb-has\*\/[\s\S]*?\/\*fb-end\*\//g, '')
    .replace(/[\w-]+:[^;{}]*\/\*fb\*\/;/g, '');
}

// split at top-level commas
function splitArgs(s) {
  const out = []; let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(') depth++; else if (ch === ')') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function hexToRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3 || h.length === 4) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const NAMED = { white: [255, 255, 255], black: [0, 0, 0] };
function literalRgb(c) {
  c = c.trim();
  if (/^#[0-9a-f]{3,8}$/i.test(c)) return hexToRgb(c);
  if (NAMED[c.toLowerCase()]) return NAMED[c.toLowerCase()];
  const m = /^rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(c);
  return m ? [+m[1], +m[2], +m[3]] : null;
}

// "A 30%" → { c: 'A', p: 30 | null }
function colorStop(s) {
  const m = /^(.*?)(?:\s+([\d.]+)%)?$/.exec(s.trim());
  return { c: m[1].trim(), p: m[2] != null ? parseFloat(m[2]) : null };
}

function mixFallback(args, colorProp) {
  const [, a0, b0] = splitArgs(args);
  if (b0 === undefined) return null;
  const a = colorStop(resolveMixes(a0, colorProp)), b = colorStop(resolveMixes(b0, colorProp));
  let pa = a.p, pb = b.p;
  if (pa == null && pb == null) { pa = 50; pb = 50; } else if (pa == null) pa = 100 - pb; else if (pb == null) pb = 100 - pa;
  const transparentB = /^transparent$/i.test(b.c), transparentA = /^transparent$/i.test(a.c);
  if (transparentA && transparentB) return 'transparent';
  if (transparentB || transparentA) {
    const col = transparentB ? a.c : b.c, p = transparentB ? pa : pb;
    if (colorProp) return col;                       // text: the colour itself reads better than a guess
    const rgb = literalRgb(col);
    const alpha = Math.round(p) / 100;
    if (rgb) return `rgba(${rgb.join(',')},${alpha})`;
    // a theme colour (var / currentColor): mostly that colour → the colour itself keeps light themes light and night dark;
    // a faint tint → a neutral grey tint
    return p >= 50 ? col : `rgba(128,128,128,${alpha})`;
  }
  return pa >= pb ? a.c : b.c;                       // two colours: the larger share
}

// replace every color-mix(...) in a value (innermost first)
function resolveMixes(value, colorProp) {
  let guard = 0;
  while (/color-mix\(/i.test(value) && guard++ < 20) {
    const i = value.search(/color-mix\(/i);
    let depth = 0, j = i + 'color-mix('.length - 1;
    for (; j < value.length; j++) { if (value[j] === '(') depth++; else if (value[j] === ')') { depth--; if (depth === 0) break; } }
    const inner = value.slice(i + 'color-mix('.length, j);
    const fb = mixFallback(inner, colorProp);
    if (fb == null) return null;
    value = value.slice(0, i) + fb + value.slice(j + 1);
  }
  return value;
}

function declarationFallbacks(css) {
  return css.replace(/([{;]\s*)([\w-]+)(\s*:\s*)([^;{}]+?)(\s*)(?=[;}])/g, (all, lead, prop, colon, value, trail) => {
    if (prop.startsWith('--') || /url\(/i.test(value)) return all;
    const hasMix = /color-mix\(/i.test(value), hasSvh = /\d(?:svh|dvh|lvh)\b/.test(value);
    if (!hasMix && !hasSvh) return all;
    let fb = value;
    if (hasMix) fb = resolveMixes(fb, COLOR_PROPS.test(prop));
    if (fb == null) return all;
    fb = fb.replace(/(\d)(?:svh|dvh|lvh)\b/g, '$1vh');
    if (fb === value) return all;
    return `${lead}${prop}:${fb}/*fb*/;${prop}${colon}${value}${trail}`;
  });
}

// ---- :has() ----
// subject compound right before position i in a selector (stops at a combinator, ',' or an opening paren)
function subjectBefore(sel, i) {
  let depth = 0, k = i - 1;
  for (; k >= 0; k--) {
    const ch = sel[k];
    if (ch === ')' || ch === ']') depth++;
    else if (ch === '(' || ch === '[') { if (depth === 0) break; depth--; }
    else if (depth === 0 && /[\s>+~,]/.test(ch)) break;
  }
  return sel.slice(k + 1, i);
}

function hasFallbacks(css, registry) {
  // rules: selector { body } with no nested braces in body
  return css.replace(/(^|[}{;]|\*\/)(\s*)([^{}@;]+?)\{([^{}]*)\}/g, (all, lead, ws, sel, body) => {
    if (!sel.includes(':has(')) return all;
    let out = sel, ok = true, guard = 0;
    while (out.includes(':has(') && guard++ < 10) {
      const i = out.indexOf(':has(');
      let depth = 0, j = i + 4;
      for (; j < out.length; j++) { if (out[j] === '(') depth++; else if (out[j] === ')') { depth--; if (depth === 0) break; } }
      const inner = out.slice(i + 5, j);
      if (/:focus|:hover|:active/.test(inner)) { ok = false; break; }
      // ":not(:has(X))" → subject is before ":not("
      const notWrap = out.slice(Math.max(0, i - 5), i) === ':not(';
      const subject = subjectBefore(out, notWrap ? i - 5 : i).replace(/:not\($/, '');
      const subj = subject.replace(/::?[\w-]+(\([^)]*\))?$/g, '') || '*';
      const key = subj + '|' + inner;
      if (!registry.has(key)) registry.set(key, { subject: subj, inner, cls: 'has-' + (registry.size + 1) });
      out = out.slice(0, i) + '.' + registry.get(key).cls + out.slice(j + 1);
    }
    if (!ok) return all;
    // only engines without :has() read the copy — on current ones a missing .has-N would match wrongly (e.g. :not(.has-N))
    return `${all}/*fb-has*/@supports not selector(:has(a)){${out.trim()}{${body}}}/*fb-end*/`;
  });
}

function legacyCss(css, registry) {
  return hasFallbacks(declarationFallbacks(stripFallbacks(css)), registry);
}

module.exports = { legacyCss, stripFallbacks, resolveMixes };
