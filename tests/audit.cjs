#!/usr/bin/env node
/* 静的監査：node tests/audit.cjs
   リポジトリ内の html・js・css・mjs を走査して、アプリの約束を静的に確かめる。
     1. 外部URL（http・https）の列挙。許可リスト以外は失敗
     2. @import・url() ・src／href の外部資源。あれば失敗
     3. localStorage・sessionStorage・indexedDB・document.cookie の使用箇所の報告（書き込みは失敗）
     4. innerHTML・insertAdjacentHTML・push('<…') に、esc を通していない変数が入っている疑い（一覧のみ。失敗にはしない）
   vendor/ は対象外：pdf.js（Apache-2.0）の配布物で、ライセンス文・ソース内の説明のURLを多数含む最小化ファイルのため。
   vendor の実行時の通信は、E2E（tests/e2e.cjs）が「localhost 以外へのリクエストが0件」で見張る。
   tests/・node_modules/・.git/ も対象外（テスト自身が URL の例を書くため）。 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SKIP_DIRS = new Set(['.git', 'node_modules', 'vendor', 'tests']);
const EXTS = new Set(['.html', '.js', '.css', '.mjs', '.cjs']);

/* ── 許可リスト ──
   コメント（説明・ライセンスの文中）のURLは、一覧に出すだけで失敗にしない。
   実行されるコードの中のURLは、次のものだけ許す。 */
const CODE_URL_ALLOW = [
  { re: /^https:\/\/manabitane\.jp\/activity-portal\/(?:\?id=[A-Za-z0-9]*)?$/, why: '実践ナビ（外へのリンクはここだけ）' },
  { re: /^http:\/\/www\.w3\.org\/2000\/svg$/, why: 'SVGの名前空間（取りに行かない識別子）', anywhere: true },
  { re: /^https:\/\/example\.com\/test$/, why: '送信計器の遮断テスト（index.html と試作版 trial/index.html のみ。fetch は遮断済みで外に出ない）', files: ['index.html', 'trial/index.html'] },
];

const problems = [];
const info = { urls: [], storage: [], html: [] };
function fail(file, line, msg) { problems.push({ file, line, msg }); }

/* ── 簡易の字句分け：JS のコメントと文字列を見分ける ── */
function lexJS(src) {
  const segs = [];          // {t:'code'|'comment'|'str', s, e}
  let i = 0, n = src.length, start = 0, kind = 'code';
  function push(t, s, e) { if (e > s) segs.push({ t, s, e }); }
  let prevSig = '';          // 直前の意味のある文字（正規表現リテラルの見分け用）
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { push('code', start, i); let e = src.indexOf('\n', i); if (e < 0) e = n; push('comment', i, e); i = start = e; continue; }
    if (c === '/' && d === '*') { push('code', start, i); let e = src.indexOf('*/', i + 2); e = e < 0 ? n : e + 2; push('comment', i, e); i = start = e; continue; }
    if (c === '"' || c === "'") {
      push('code', start, i); let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
      push('str', i, j + 1); i = start = j + 1; prevSig = c; continue;
    }
    if (c === '`') {
      push('code', start, i); let j = i + 1, depth = 0;
      while (j < n) { if (src[j] === '\\') { j += 2; continue; } if (src[j] === '$' && src[j + 1] === '{') { depth++; j += 2; continue; } if (src[j] === '}' && depth) { depth--; j++; continue; } if (src[j] === '`' && !depth) break; j++; }
      push('str', i, j + 1); i = start = j + 1; prevSig = '`'; continue;
    }
    if (c === '/' && /[=(,:;!&|?{}\[]|^$/.test(prevSig)) {            // 正規表現リテラル
      push('code', start, i); let j = i + 1, cls = false;
      while (j < n && src[j] !== '\n') { if (src[j] === '\\') { j += 2; continue; } if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; else if (src[j] === '/' && !cls) break; j++; }
      push('str', i, j + 1); i = start = j + 1; prevSig = '/'; continue;
    }
    if (!/\s/.test(c)) prevSig = c;
    i++;
  }
  push('code', start, n);
  return segs;
}
function lexCSS(src) {
  const segs = []; let i = 0;
  const re = /\/\*[\s\S]*?\*\//g; let m;
  while ((m = re.exec(src))) { if (m.index > i) segs.push({ t: 'code', s: i, e: m.index }); segs.push({ t: 'comment', s: m.index, e: re.lastIndex }); i = re.lastIndex; }
  if (i < src.length) segs.push({ t: 'code', s: i, e: src.length });
  return segs;
}
/* ファイルを「種類つきの区間」に分ける。HTML は <script>・<style>・HTMLコメント・それ以外に分ける */
function segments(file, src) {
  const ext = path.extname(file);
  if (ext === '.css') return lexCSS(src).map(x => Object.assign({ lang: 'css' }, x));
  if (ext !== '.html') return lexJS(src).map(x => Object.assign({ lang: 'js' }, x));
  const out = []; let i = 0;
  const re = /<!--[\s\S]*?-->|<script\b[^>]*>([\s\S]*?)<\/script>|<style\b[^>]*>([\s\S]*?)<\/style>/gi; let m;
  while ((m = re.exec(src))) {
    if (m.index > i) out.push({ t: 'code', lang: 'html', s: i, e: m.index });
    if (m[0].startsWith('<!--')) out.push({ t: 'comment', lang: 'html', s: m.index, e: re.lastIndex });
    else {
      const inner = m[1] !== undefined ? m[1] : m[2], lang = m[1] !== undefined ? 'js' : 'css';
      const off = m.index + m[0].indexOf(inner, m[0].indexOf('>'));
      out.push({ t: 'code', lang: 'html', s: m.index, e: off });
      (lang === 'js' ? lexJS(inner) : lexCSS(inner)).forEach(x => out.push({ t: x.t, lang, s: x.s + off, e: x.e + off }));
      out.push({ t: 'code', lang: 'html', s: off + inner.length, e: re.lastIndex });
    }
    i = re.lastIndex;
  }
  if (i < src.length) out.push({ t: 'code', lang: 'html', s: i, e: src.length });
  return out;
}
function lineOf(src, pos) { let n = 1; for (let i = 0; i < pos; i++) if (src.charCodeAt(i) === 10) n++; return n; }
function kindAt(segs, pos) { for (const s of segs) if (pos >= s.s && pos < s.e) return s; return null; }

function walk(dir, out) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach(e => {
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(path.join(dir, e.name), out); }
    else if (EXTS.has(path.extname(e.name))) out.push(path.join(dir, e.name));
  });
  return out;
}

/* ── 1・2．外部URLと外部資源 ── */
function auditUrls(rel, src, segs) {
  const re = /https?:\/\/[^\s"'`)<>\]]+/g; let m;
  while ((m = re.exec(src))) {
    const url = m[0].replace(/[、。）」』,;.]+$/, '');
    const seg = kindAt(segs, m.index), line = lineOf(src, m.index);
    const inComment = seg && seg.t === 'comment';
    info.urls.push({ file: rel, line, url, where: inComment ? 'コメント' : 'コード' });
    if (inComment) continue;
    const ok = CODE_URL_ALLOW.some(a => a.re.test(url) && (!a.files || a.files.includes(rel)));
    if (!ok) fail(rel, line, '許可リストにない外部URL（コード中）：' + url);
  }
  // 画面の中に直に書いた href／src／action（URL の文字列が組み立て式でも拾えるよう、属性の頭だけ見る）
  const attr = /\b(?:src|href|action|poster|data|srcset)\s*=\s*["']\s*(\/\/[^"'\s]+)/gi;
  while ((m = attr.exec(src))) { const seg = kindAt(segs, m.index); if (!(seg && seg.t === 'comment')) fail(rel, lineOf(src, m.index), 'プロトコル相対URL（外部資源の疑い）：' + m[1]); }
  // @import・url()（CSS と style 属性・インライン style）
  segs.forEach(sg => {
    if (sg.t === 'comment') return;
    const text = src.slice(sg.s, sg.e);
    if (sg.lang === 'css' || sg.lang === 'html') {
      const imp = /@import\b[^;]*/gi; let k;
      while ((k = imp.exec(text))) { if (/https?:|\/\//.test(k[0]) || !/^@import\s+(?:url\()?\s*["']?(?:\.{0,2}\/)?[\w.\/-]+/i.test(k[0])) fail(rel, lineOf(src, sg.s + k.index), '@import：' + k[0].trim().slice(0, 80)); else info.html.push({ file: rel, line: lineOf(src, sg.s + k.index), note: '@import（同一オリジン）' + k[0].trim() }); }
      const u = /url\(\s*(["']?)([^)"']*)\1\s*\)/gi;
      while ((k = u.exec(text))) {
        const v = k[2].trim();
        if (/^(?:https?:)?\/\//i.test(v)) fail(rel, lineOf(src, sg.s + k.index), 'url() が外部：' + v.slice(0, 80));
        else if (/^data:/i.test(v) && !/^data:image\/svg\+xml/i.test(v)) fail(rel, lineOf(src, sg.s + k.index), 'url() に data:（svg以外）：' + v.slice(0, 40));
      }
    }
  });
  if (path.extname(rel) === '.html') {
    const tags = /<(link|script|img|iframe|object|embed|source|video|audio)\b[^>]*>/gi; let t;
    while ((t = tags.exec(src))) {
      const seg = kindAt(segs, t.index); if (seg && seg.t === 'comment') continue;
      const a = /\b(?:src|href)\s*=\s*["']([^"']+)["']/i.exec(t[0]);
      if (a && /^(?:https?:)?\/\//i.test(a[1]) ) fail(rel, lineOf(src, t.index), `<${t[1]}> が外部を指す：${a[1]}`);
      if (/rel\s*=\s*["']?(?:preconnect|dns-prefetch|prefetch|preload)/i.test(t[0])) fail(rel, lineOf(src, t.index), '先読みの <link>（外部との接続の疑い）');
    }
    if (!/<meta[^>]+x-dns-prefetch-control[^>]+off/i.test(src) && rel === 'index.html') fail(rel, 1, 'x-dns-prefetch-control=off の meta が無い');
  }
  if (/fonts\.(?:googleapis|gstatic)\.com|cdn\.|unpkg\.com|jsdelivr|cdnjs|googletagmanager|google-analytics/.test(src.replace(/\/\*[\s\S]*?\*\//g, ''))) {
    const mm = /fonts\.(?:googleapis|gstatic)\.com|cdn\.|unpkg\.com|jsdelivr|cdnjs|googletagmanager|google-analytics/.exec(src);
    const seg = kindAt(segs, mm.index);
    if (!(seg && seg.t === 'comment')) fail(rel, lineOf(src, mm.index), 'CDN・Webフォント・解析タグの疑い：' + mm[0]);
  }
}

/* ── 3．保存 API ── */
function auditStorage(rel, src, segs) {
  const re = /\b(localStorage|sessionStorage|indexedDB|document\.cookie|caches\.open|openDatabase|navigator\.storage|cookieStore)\b/g; let m;
  while ((m = re.exec(src))) {
    const seg = kindAt(segs, m.index); if (!seg || seg.t !== 'code' || seg.lang === 'css') continue;   // コメント・文字列の中の言及は数えない
    const line = lineOf(src, m.index), text = src.split('\n')[line - 1].trim().slice(0, 120);
    info.storage.push({ file: rel, line, api: m[1], text });
    const after = src.slice(m.index, m.index + 80);
    // 書き込みは約束2に反する。読み出し・検査（typeof や length）は報告だけ
    if (/^(?:localStorage|sessionStorage)\s*\.\s*(?:setItem|removeItem|clear)|^(?:localStorage|sessionStorage)\s*(?:\[[^\]]*\]|\.\w+)\s*=[^=]|^document\.cookie\s*=[^=]|^indexedDB\s*\.\s*open|^caches\.open|^openDatabase|^cookieStore\s*\.\s*set/.test(after))
      fail(rel, line, '保存（書き込み）の使用：' + text);
  }
}

/* ── 4．HTML 文字列に esc を通していない値が入る疑い（ヒューリスティック。失敗にはしない） ── */
function balanced(src, i, open, close) {            // i は open の位置。対応する close の位置を返す（文字列・コメントを飛ばす）
  let d = 0;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (c === '"' || c === "'") { j++; while (j < src.length && src[j] !== c) { if (src[j] === '\\') j++; j++; } continue; }
    if (c === '`') { j++; let dd = 0; while (j < src.length) { if (src[j] === '\\') { j += 2; continue; } if (src[j] === '$' && src[j + 1] === '{') { dd++; j += 2; continue; } if (src[j] === '}' && dd) { dd--; j++; continue; } if (src[j] === '`' && !dd) break; j++; } continue; }
    if (c === '/' && src[j + 1] === '/') { j = src.indexOf('\n', j); if (j < 0) return -1; continue; }
    if (c === '/' && src[j + 1] === '*') { j = src.indexOf('*/', j) + 1; continue; }
    if (c === open) d++; else if (c === close) { d--; if (!d) return j; }
  }
  return -1;
}
function splitTop(expr, sep) {                         // 括弧・文字列の外にある sep で分ける
  const out = []; let d = 0, cur = '';
  for (let j = 0; j < expr.length; j++) {
    const c = expr[j];
    if (c === '"' || c === "'") { let k = j + 1; while (k < expr.length && expr[k] !== c) { if (expr[k] === '\\') k++; k++; } cur += expr.slice(j, k + 1); j = k; continue; }
    if (c === '`') { let k = j + 1, dd = 0; while (k < expr.length) { if (expr[k] === '\\') { k += 2; continue; } if (expr[k] === '$' && expr[k + 1] === '{') { dd++; k += 2; continue; } if (expr[k] === '}' && dd) { dd--; k++; continue; } if (expr[k] === '`' && !dd) break; k++; } cur += expr.slice(j, k + 1); j = k; continue; }
    if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--;
    if (c === sep && !d) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}
const SAFE_TAIL = /(?:\.(?:length|no|line|count|lv|id|n)|\.toFixed\(\d*\)|\.size)$/;
function isLiteral(s) { return /^(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')$/.test(s); }
function operandSafe(op) {                              // true＝安全とみなす
  let s = op.trim();
  if (!s) return true;
  while (/^\(.*\)$/.test(s) && balanced(s, 0, '(', ')') === s.length - 1) s = s.slice(1, -1).trim();
  if (isLiteral(s)) return true;
  if (/^`/.test(s) && !/\$\{/.test(s)) return true;
  if (/^`/.test(s)) { const parts = s.match(/\$\{([^}]*)\}/g) || []; return parts.every(p => operandSafe(p.slice(2, -1))); }
  if (/^[\d\s.+*\/()%-]+$/.test(s)) return true;
  if (/^(?:[A-Za-z_$][\w$]*\.)*esc\(/.test(s)) return true;                        // esc(…)・GS.esc(…)・C.esc(…)
  if (/^(?:Math\.\w+|Number|parseInt|parseFloat|r1|pct|f|iso|String\(\s*(?:Math|Number))\(/.test(s) && !/[`"']/.test(s.replace(/'[^']*'|"[^"]*"/g, ''))) return true;
  if (SAFE_TAIL.test(s) && /^[\w$.\[\]]+$/.test(s.replace(SAFE_TAIL, ''))) return true;
  // HTML を組み立てる関数の戻り値（○○HTML(…)・○○Html(…)・○○Markup(…)・.join(…)）と、全部大文字の定数・HTMLの断片をためた変数は、組み立て側を別に見るので安全側に倒す
  if (/^(?:[\w$]+\.)*[\w$]*(?:HTML|Html|Markup|Doc)\(/.test(s) || /\.join\([^)]*\)$/.test(s) && /^[\w$.\[\]()]+$/.test(s.replace(/\.join\([^)]*\)$/, '')) || /^[A-Z][A-Z0-9_]*$/.test(s) || /^(?:h|html|svg|hits|head|body|cells|out|t)$/.test(s)) return true;
  const q = splitTop(s, '?');                                                       // 三項：条件は見ず、両方の枝を見る
  if (q.length > 1) { const rest = q.slice(1).join('?'), br = splitTop(rest, ':'); if (br.length >= 2) return operandSafe(br[0]) && operandSafe(br.slice(1).join(':')); }
  const bin = splitTop(s, '+'); if (bin.length > 1) return bin.every(operandSafe);
  const or = splitTop(s, '|'); if (or.length > 2 && or.filter(x => x === '').length) return or.filter(Boolean).every(operandSafe);
  if (/\besc\(/.test(s) && !/[A-Za-z_$][\w$.]*\s*(?:\)|$)/.test('')) return /\.join\(/.test(s) ? true : false;   // 式の途中に esc がある配列の結合は、中身が esc 済みとみなす
  return false;
}
function auditHtmlStrings(rel, src, segs) {
  const hits = []; let m;
  function check(startPos, expr, kindLabel) {
    // 文字列リテラルの中に「<」が無い式（クラス名だけ・文字だけ）は HTML ではないので見ない
    if (!/<[A-Za-z\/]/.test(expr) && kindLabel === 'push') return;
    const ops = splitTop(expr, '+');
    const bad = ops.filter(o => !operandSafe(o)).map(o => o.trim().replace(/\s+/g, ' ').slice(0, 70));
    if (bad.length) hits.push({ file: rel, line: lineOf(src, startPos), kind: kindLabel, ops: bad, name: bad.some(b => /name|氏名|\.text\b|raw|extra|\.body|label|title|\.why/i.test(b)) });
  }
  const re1 = /\.innerHTML\s*(\+?=)(?!=)/g;
  while ((m = re1.exec(src))) {
    const seg = kindAt(segs, m.index); if (!seg || seg.t !== 'code') continue;
    let j = re1.lastIndex, d = 0, end = j;
    for (; end < src.length; end++) { const c = src[end]; if (c === '"' || c === "'") { end++; while (end < src.length && src[end] !== c) { if (src[end] === '\\') end++; end++; } continue; } if (c === '`') { const e2 = balanced('`' + src.slice(end + 1), 0, '\u0000', '\u0000'); end = src.indexOf('`', end + 1); continue; } if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { if (!d) break; d--; } else if ((c === ';' || c === '\n') && !d) { const rest = src.slice(end).match(/^\s*(?:\n\s*)?([+?:])/); if (c === '\n' && rest) continue; break; } }
    const expr = src.slice(j, end).trim();
    check(m.index, expr, 'innerHTML');
  }
  const re2 = /\.insertAdjacentHTML\s*\(/g;
  while ((m = re2.exec(src))) {
    const seg = kindAt(segs, m.index); if (!seg || seg.t !== 'code') continue;
    const o = re2.lastIndex - 1, c = balanced(src, o, '(', ')'); if (c < 0) continue;
    const args = splitTop(src.slice(o + 1, c), ','); check(m.index, args.slice(1).join(','), 'insertAdjacentHTML');
  }
  const re3 = /\b(\w+)\.push\s*\(/g;
  while ((m = re3.exec(src))) {
    const seg = kindAt(segs, m.index); if (!seg || seg.t !== 'code') continue;
    const o = re3.lastIndex - 1, c = balanced(src, o, '(', ')'); if (c < 0) continue;
    const inner = src.slice(o + 1, c);
    if (!/^\s*(?:["'`])\s*</.test(inner) && !/["'`]<[A-Za-z]/.test(inner)) continue;      // HTML の断片を積んでいる push だけ
    splitTop(inner, ',').forEach(arg => check(m.index, arg, 'push'));
  }
  hits.forEach(h => info.html.push(h));
}

/* ── 実行 ── */
function main() {
  const files = walk(ROOT, []).sort();
  files.forEach(f => {
    const rel = path.relative(ROOT, f).split(path.sep).join('/');
    const src = fs.readFileSync(f, 'utf8'), segs = segments(rel, src);
    auditUrls(rel, src, segs);
    auditStorage(rel, src, segs);
    if (path.extname(rel) !== '.css') auditHtmlStrings(rel, src, segs);
  });

  console.log('静的監査：' + files.length + 'ファイル（vendor・tests は対象外）\n');
  console.log('■ 1・2．外部URL');
  const code = info.urls.filter(u => u.where === 'コード'), com = info.urls.filter(u => u.where === 'コメント');
  console.log('  コード中：' + code.length + '件');
  code.forEach(u => console.log('    ' + u.file + ':' + u.line + '  ' + u.url));
  console.log('  コメント中（説明・出典。許可）：' + com.length + '件');
  com.forEach(u => console.log('    ' + u.file + ':' + u.line + '  ' + u.url));

  console.log('\n■ 3．保存API（localStorage・sessionStorage・indexedDB・document.cookie ほか）の使用箇所：' + info.storage.length + '件');
  info.storage.forEach(s => console.log('    ' + s.file + ':' + s.line + '  ' + s.text));

  const hs = info.html.filter(h => h.ops);
  console.log('\n■ 4．esc を通していない疑い（ヒューリスティック。失敗にはしない。目で確かめる一覧）：' + hs.length + '件'
    + '（うち氏名・文言らしき名前の変数 ' + hs.filter(h => h.name).length + '件を ★ で示す）');
  const byFile = {}; hs.sort((x, y) => (y.name - x.name) || (x.line - y.line)).forEach(h => { (byFile[h.file] = byFile[h.file] || []).push(h); });
  Object.keys(byFile).forEach(f => {
    console.log('  ' + f + '（' + byFile[f].length + '件）');
    byFile[f].slice(0, process.env.AUDIT_ALL ? 9999 : 12).forEach(h => console.log('    ' + (h.name ? '★' : ' ') + 'L' + h.line + ' [' + h.kind + '] ' + h.ops.join(' ｜ ')));
    if (!process.env.AUDIT_ALL && byFile[f].length > 12) console.log('    …ほか' + (byFile[f].length - 12) + '件（AUDIT_ALL=1 で全件）');
  });

  console.log('');
  if (problems.length) {
    console.log('✗ 失敗：' + problems.length + '件');
    problems.forEach(p => console.log('    ' + p.file + ':' + p.line + '  ' + p.msg));
    process.exit(1);
  }
  console.log('✓ 外部URL・外部資源・保存の書き込みは見つからなかった');
}
main();
