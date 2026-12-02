#!/usr/bin/env node
/* E2E テスト（Playwright）：node tests/e2e.cjs   または   npm run e2e
   アプリの約束（外に通信しない・保存しない・氏名は画面の中だけ・外部リンクは実践ナビだけ）を、実際のブラウザで確かめる。
   静的サーバーはこのファイルの中で Node の http で立てる（既定のポートは 8810。使用中なら次の番号）。
   データは架空のものだけ（core.makeSample・tests/fixtures/sample-*.pdf）。
   環境変数：E2E_PORT（ポート）、E2E_HEADED=1（ブラウザを見せる）、E2E_ONLY=3,8（番号で絞る） */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const cp = require('child_process');

/* ── Playwright の場所を解決する（グローバルの node_modules にある環境向け。依存は足さない） ── */
function loadPlaywright() {
  try { return require('playwright'); } catch (e) { /* 次へ */ }
  try {
    const root = cp.execSync('npm root -g', { encoding: 'utf8' }).trim();
    return require(path.join(root, 'playwright'));
  } catch (e) {
    console.error('Playwright が見つかりません。\n  グローバルに入っている環境：NODE_PATH=$(npm root -g) node tests/e2e.cjs\n  入っていない環境：npm i -g playwright（ブラウザは別に用意する）。このリポジトリには依存パッケージを足しません。');
    process.exit(2);
  }
}
const { chromium } = loadPlaywright();
const C = require('../js/core.js');

const ROOT = path.join(__dirname, '..');
const FIX = path.join(__dirname, 'fixtures');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.pdf': 'application/pdf', '.json': 'application/json', '.svg': 'image/svg+xml' };

/* ── 架空の見本 ── */
const SAMPLE = C.parse(C.makeSample(1)).pupils;           // 今回
const SAMPLE0 = C.parse(C.makeSample(0)).pupils;          // 前回
const N = SAMPLE.length;
const NAMES = Array.from(new Set(SAMPLE.concat(SAMPLE0).map(p => p.name)));

/* 氏名（全体と3文字以上の部分）が text に入っていれば、その断片の配列を返す */
function nameLeaks(text, names) {
  const hit = [];
  (names || NAMES).forEach(n => {
    if (text.includes(n)) { hit.push(n); return; }
    for (let len = 3; len <= n.length; len++) for (let s = 0; s + len <= n.length; s++) { const sub = n.slice(s, s + len); if (text.includes(sub)) { hit.push(sub + '（' + n + '）'); return; } }
  });
  return hit;
}

/* ── 静的サーバー ── */
function startServer(port) {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      let u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/') u = '/index.html';
      const f = path.normalize(path.join(ROOT, u));
      if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        res.writeHead(u === '/favicon.ico' ? 204 : 404, { 'content-type': 'text/plain' }); return res.end(u === '/favicon.ico' ? '' : 'not found');
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(f).pipe(res);
    });
    srv.on('error', e => { if (e.code === 'EADDRINUSE') { srv.close(); resolve(startServer(port + 1)); } else reject(e); });
    srv.listen(port, '127.0.0.1', () => resolve({ srv, port }));
  });
}

/* ── 検査の枠組み ── */
const results = [];
const only = process.env.E2E_ONLY ? process.env.E2E_ONLY.split(',').map(Number) : null;
async function check(no, title, fn) {
  if (only && !only.includes(no)) return;
  const t0 = Date.now();
  try { const note = await fn(); results.push({ no, title, ok: true, note }); console.log('  ✓ (' + no + ') ' + title + (note ? '  — ' + note : '') + '  [' + (Date.now() - t0) + 'ms]'); }
  catch (e) { results.push({ no, title, ok: false, err: e }); const at = String(e && e.stack || '').split('\n').filter(l => l.includes('e2e.cjs')).slice(0, 1).map(l => l.trim().replace(/^at /, '').replace(/.*[\\/]tests[\\/]/, 'tests/')).join('');
    console.log('  ✗ (' + no + ') ' + title + '\n      ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n      ') + (at ? '\n      場所 ' + at : '')); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg); }
function eq(a, b, msg) { if (a !== b) throw new Error((msg || '') + '：期待 ' + JSON.stringify(b) + ' ／ 実際 ' + JSON.stringify(a)); }

/* ── ページの用意：全件の記録と計器 ── */
let BASE = '';
const LOCAL = new Set(['127.0.0.1', 'localhost', '[::1]']);
async function newPage(browser, opt) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, locale: 'ja-JP', serviceWorkers: 'block' }, opt || {}));
  const page = await ctx.newPage();
  page.requests = []; page.errors = []; page.downloads = [];
  ctx.on('request', r => page.requests.push({ url: r.url(), type: r.resourceType() }));    // ワーカー・iframe を含め、コンテキスト全体の通信を記録する
  page.on('pageerror', e => page.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') page.errors.push('console.error: ' + m.text()); });
  // 保存の「書き込み」を数える（書いてから消されても気づけるように）
  await page.addInitScript(() => {
    const spy = window.__spy = { local: 0, session: 0, idb: 0, cookie: 0, beacon: 0 };
    try { const sp = Storage.prototype.setItem; Storage.prototype.setItem = function () { if (this === window.localStorage) spy.local++; else spy.session++; return sp.apply(this, arguments); }; } catch (e) {}
    // ダウンロード名（Playwright の suggestedFilename は日本語名を "download" に直してしまうので、a.download を直接記録する）
    try { window.__dlNames = []; const ac = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) window.__dlNames.push(this.getAttribute('download')); return ac.apply(this, arguments); }; } catch (e) {}
    try { const io = IDBFactory.prototype.open; IDBFactory.prototype.open = function () { spy.idb++; return io.apply(this, arguments); }; } catch (e) {}
    try {
      const d = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
      if (d && d.set) Object.defineProperty(Document.prototype, 'cookie', { configurable: true, get: d.get, set(v) { spy.cookie++; return d.set.call(this, v); } });
    } catch (e) {}
  });
  return page;
}
async function open(page) { await page.goto(BASE + '/'); await page.waitForSelector('#btnSample'); }
async function settle(page) {                                // スクロールのアニメーションが止まるまで待つ
  let last = -1, same = 0;
  for (let i = 0; i < 40 && same < 3; i++) { const y = await page.evaluate(() => Math.round(window.scrollY)); same = (y === last) ? same + 1 : 0; last = y; await page.waitForTimeout(60); }
}
async function loadSampleAndRead(page) {
  await page.click('#btnSample');
  await page.click('#btnRead');
  await page.waitForSelector('#diagOut table');
  await settle(page);
}
async function goStep(page, i) {
  await page.click('nav.rail button[data-go="' + i + '"]');
  await page.waitForSelector('#s' + i + '.on');
  await settle(page);
}
async function counts(page) { return page.evaluate(() => ({ sent: +document.getElementById('mSent').textContent, blocked: +document.getElementById('mBlocked').textContent })); }
async function storageState(page) {
  return page.evaluate(async () => ({
    local: localStorage.length, session: sessionStorage.length, cookie: document.cookie,
    idb: indexedDB.databases ? (await indexedDB.databases()).length : 0, spy: window.__spy,
  }));
}
function assertStorageEmpty(st, where) {
  eq(st.local, 0, where + ' localStorage'); eq(st.session, 0, where + ' sessionStorage'); eq(st.cookie, '', where + ' cookie'); eq(st.idb, 0, where + ' indexedDB');
  ['local', 'session', 'idb', 'cookie'].forEach(k => eq(st.spy[k], 0, where + ' 書き込み呼び出し（' + k + '）'));
}
async function readDownload(dl) { const p = await dl.path(); return { name: dl.suggestedFilename(), text: fs.readFileSync(p, 'utf8') }; }
async function clickDownload(page, locator) {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), locator.click()]);
  const r = await readDownload(dl);
  const given = await page.evaluate(() => window.__dlNames[window.__dlNames.length - 1]);
  if (given) r.name = given;
  page.downloads.push(r); return r;
}
async function closeDialog(page) {                       // 印刷の選択を開いているときは、Esc の1回目でそれが閉じ、2回目でカルテが閉じる
  for (let i = 0; i < 3; i++) {
    if (!(await page.evaluate(() => !!document.querySelector('#ft-pupil dialog[open]')))) return;
    await page.keyboard.press('Escape'); await page.waitForTimeout(60);
  }
  await page.waitForFunction(() => !document.querySelector('#ft-pupil dialog[open]'));
}
async function stubPrint(page) {
  await page.evaluate(() => {
    window.__prints = [];
    window.print = function () {
      const root = document.getElementById('gs-print');
      window.__prints.push({ html: root ? root.innerHTML : '', text: root ? root.innerText : '', title: document.title });
      setTimeout(() => window.dispatchEvent(new Event('afterprint')), 0);
    };
  });
}
async function lastPrint(page, before) {
  await page.waitForFunction(n => window.__prints.length > n, before, { timeout: 5000 });
  await page.waitForTimeout(50);
  return page.evaluate(() => window.__prints[window.__prints.length - 1]);
}

/* ══ 本体 ══ */
(async () => {
  const { srv, port } = await startServer(+process.env.E2E_PORT || 8810);
  BASE = 'http://127.0.0.1:' + port;
  console.log('E2E：' + BASE + '（見本 ' + N + '人）');
  const browser = await chromium.launch({ headless: !process.env.E2E_HEADED });
  const pages = [];                                   // 全ページ（最後に通信・エラー・保存をまとめて確かめる）
  const track = p => { pages.push(p); return p; };

  /* ── 主ページ：1回モードの全操作 ── */
  const P = track(await newPage(browser));
  await open(P);

  await check(2, '送信計器：「動作を確かめる」で遮断の件数が増え、送信は0のまま', async () => {
    const c0 = await counts(P);
    eq(c0.sent, 0, '開始時の送信'); eq(c0.blocked, 0, '開始時の遮断');
    await P.click('#mTest');
    await P.waitForFunction(b => +document.getElementById('mBlocked').textContent > b, c0.blocked);
    const c1 = await counts(P);
    ok(c1.blocked === c0.blocked + 1, '遮断が1増える：' + c0.blocked + ' → ' + c1.blocked);
    eq(c1.sent, 0, '送信');
    // 起動時に遮断されている API を、ページの中から1つずつ試す
    const r = await P.evaluate(async () => {
      const out = {};
      try { await fetch('https://example.com/a'); out.fetch = 'resolved'; } catch (e) { out.fetch = 'blocked'; }
      try { const x = new XMLHttpRequest(); x.open('GET', 'https://example.com/b'); out.xhr = 'opened'; } catch (e) { out.xhr = 'blocked'; }
      try { new WebSocket('wss://example.com/c'); out.ws = 'opened'; } catch (e) { out.ws = 'blocked'; }
      try { out.beacon = navigator.sendBeacon('https://example.com/d', 'x') ? 'sent' : 'blocked'; } catch (e) { out.beacon = 'blocked'; }
      return out;
    });
    eq(r.fetch, 'blocked', 'fetch'); eq(r.xhr, 'blocked', 'XMLHttpRequest'); eq(r.ws, 'blocked', 'WebSocket'); eq(r.beacon, 'blocked', 'sendBeacon');
    const c2 = await counts(P);
    ok(c2.blocked >= c1.blocked + 4, '4つの試みがすべて数えられた：' + c1.blocked + ' → ' + c2.blocked);
    eq(c2.sent, 0, '送信');
    return '遮断 ' + c2.blocked + ' 件';
  });

  await check(3, '1回モード：見本 → 診断 → 4ステップ表示。相談文は全テンプレートで氏名なし', async () => {
    await P.click('#btnSample');
    await P.waitForFunction(() => /読み取れた人数/.test(document.getElementById('live-raw').textContent));
    ok((await P.textContent('#live-raw')).includes(N + '人'), '読み取れた人数が ' + N + '人');
    await P.click('#btnRead');
    await P.waitForSelector('#diagOut table'); await settle(P);
    // 4ステップ
    const rail = await P.$$eval('nav.rail button', bs => bs.map(b => ({ disabled: b.disabled })));
    eq(rail.length, 4, 'ステップ数'); ok(rail.every(b => !b.disabled), '診断後は4つとも押せる');
    const marks = [['#s0', '#raw'], ['#s1', '#diagOut table'], ['#s2', '#planOut .act'], ['#s3', '#btnGen']];
    for (let i = 0; i < 4; i++) {
      await goStep(P, i);
      eq(await P.evaluate(i => document.querySelectorAll('section.step.on').length + ':' + document.querySelector('section.step.on').id, i), '1:s' + i, 'STEP' + i + ' だけが表示');
      ok(await P.isVisible(marks[i][0] + ' ' + marks[i][1].replace(/^#(\w+) /, '$& ').split(' ').slice(-1)[0]) || await P.isVisible(marks[i][1]), 'STEP' + i + ' の中身が見える：' + marks[i][1]);
    }
    // 相談文：表示されている全テンプレート × （あれば）範囲の選択
    await goStep(P, 3);
    const tpls = await P.$$eval('input[name=prTpl]', rs => rs.map(r => r.value));
    ok(tpls.length >= 5, '1回モードで ' + tpls.length + ' 種のテンプレートが出る');
    ok(!tpls.includes('review'), '1回モードでは⑥（前回からの振り返り）を出さない');
    let made = 0;
    for (const t of tpls) {
      await P.locator('input[name=prTpl][value="' + t + '"]').check();
      await P.waitForSelector('#btnGen');
      const scopes = await P.$$eval('input[name=scope]', rs => rs.map(r => r.value));
      for (const sc of (scopes.length ? scopes : [null])) {
        if (sc) await P.locator('input[name=scope][value="' + sc + '"]').check();
        await P.click('#btnGen');
        const body = await P.inputValue('#promptOut');
        ok(body.length > 200, t + '/' + sc + ' の本文が出ている');
        const leaks = nameLeaks(body);
        ok(!leaks.length, t + '/' + sc + ' に氏名：' + leaks.slice(0, 3).join('、'));
        if (t === 'parents') ok(!/(?:出席)?番号\s*[:：]?\s*\d|\d+\s*番(?!組|目)/.test(body), '④保護者会に出席番号');
        made++;
      }
    }
    // 補足欄に氏名を書くと、作る前に止まる（匿名化の関所）
    await P.locator('input[name=prTpl][value="plan"]').check();
    await P.fill('#extra', SAMPLE[0].name + 'さんが転入してきた');
    await P.click('#btnGen');
    await P.waitForSelector('#prExtraScan .pr-hit');
    const stuck = await P.inputValue('#promptOut');
    ok(!nameLeaks(stuck).length, '氏名入りの補足を通してしまった');
    await P.fill('#extra', '');
    await P.dispatchEvent('#extra', 'input');
    return tpls.length + ' 種 / ' + made + ' 通りを生成';
  });

  await check(10, '4象限プロット：点の数＝児童数。点の中心を座標で押すと個人カルテが開く', async () => {
    await goStep(P, 1);
    eq(await P.locator('#pl-card .pl-pt').count(), N, '点の数');
    eq(await P.locator('#pl-card .pl-hit').count(), N, '点の上のボタンの数');
    const order = [0, 7, N - 1];
    let matched = 0;
    for (const k of order) {
      const pt = P.locator('#pl-card .pl-pt').nth(k);
      await pt.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await P.waitForTimeout(150); await settle(P);
      const box = await pt.boundingBox();
      ok(box && box.width > 0, '点の位置が取れる');
      const top = await P.evaluate(() => { const b = document.querySelector('.meter'); return b ? b.getBoundingClientRect().bottom : 0; });
      ok(box.y > top, '点が上端の固定バーに隠れていない');
      const no = await pt.locator('.pl-no').textContent();
      await P.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await P.waitForSelector('#ft-pupil dialog[open]');
      const who = await P.textContent('#ft-pupil dialog[open] .pc-who');
      if (who.includes(no)) matched++;
      await P.keyboard.press('Escape');
      await P.waitForFunction(() => !document.querySelector('#ft-pupil dialog[open]'));
    }
    ok(matched === order.length, '押した点の番号のカルテが開く（一致 ' + matched + '/' + order.length + '）');
    return N + ' 点';
  });

  await check(11, '得点表の行にフォーカスして Enter で個人カルテが開く', async () => {
    const rows = P.locator('#diagOut tr[data-no]');
    eq(await rows.count(), N, '得点表の行数');
    const row = rows.nth(4);
    await row.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await row.focus();
    const no = await row.getAttribute('data-no');
    await P.keyboard.press('Enter');
    await P.waitForSelector('#ft-pupil dialog[open]');
    ok((await P.textContent('#ft-pupil dialog[open] .pc-who')).includes(no), '行の番号のカルテ');
    await P.keyboard.press('Escape');
    await P.waitForFunction(() => !document.querySelector('#ft-pupil dialog[open]'));
    return '番号 ' + no;
  });

  await check(12, 'ダウンロード（.ics・CSV・相談文.txt・TSV番号だけ）に氏名が無い', async () => {
    const out = [];
    // 得点表：番号だけ版（氏名つき版は「入るはずのもの」として対照に使う）
    await goStep(P, 1);
    const tsv = await clickDownload(P, P.locator('#expNo'));
    ok(tsv.text.split(/\r?\n/).filter(Boolean).length === N + 1, 'TSVの行数＝見出し＋児童数');
    ok(!nameLeaks(tsv.text).length, 'TSV番号だけ版に氏名：' + nameLeaks(tsv.text).join('、')); out.push(tsv.name);
    const tsvN = await clickDownload(P, P.locator('#expName'));
    ok(nameLeaks(tsvN.text).length > 0, '対照：氏名つき版には氏名が入る（検査器の確認）');
    // 実行カレンダー
    await goStep(P, 2);
    const ics = await clickDownload(P, P.locator('#sc-ics'));
    ok(/^BEGIN:VCALENDAR/m.test(ics.text) && /END:VCALENDAR/.test(ics.text), '.ics の形'); ok(!nameLeaks(ics.text).length, '.ics に氏名'); out.push(ics.name);
    ok(!/出席番号|番号\s*\d/.test(ics.text), '.ics に出席番号の記述');
    const csv = await clickDownload(P, P.locator('#sc-csv'));
    ok(csv.text.length > 10 && !nameLeaks(csv.text).length, 'CSV に氏名'); out.push(csv.name);
    // 相談文 .txt
    await goStep(P, 3);
    await P.locator('input[name=prTpl][value="plan"]').check();
    await P.click('#btnGen');
    const txt = await clickDownload(P, P.locator('#btnSave'));
    ok(txt.text.length > 200 && !nameLeaks(txt.text).length, '.txt に氏名'); ok(!nameLeaks(txt.name).length, 'ファイル名に氏名'); out.push(txt.name);
    [ics, csv, txt, tsv].forEach(d => ok(!/(\.\w+)?[぀-ヿ一-鿿]*見本/.test(d.name), 'ファイル名に氏名・見本'));
    return out.join(' / ');
  });

  await check(13, '印刷（window.print をスタブ）：個人カルテ・指導案・カレンダー・プロット・アンケート用紙に氏名が無い', async () => {
    await stubPrint(P);
    const done = [];
    async function printed(label, trigger, expectIn) {
      const n = await P.evaluate(() => window.__prints.length);
      await trigger();
      const pr = await lastPrint(P, n);
      ok(pr.html.length > 300, label + '：印刷用のHTMLが組まれている');
      ok(!nameLeaks(pr.html).length, label + ' に氏名：' + nameLeaks(pr.html).join('、'));
      ok(!nameLeaks(pr.title).length, label + ' の題名に氏名：' + pr.title);
      if (expectIn) ok(expectIn.test(pr.text), label + '：期待する中身（' + expectIn + '）');
      done.push(label); return pr;
    }
    // 個人カルテ（番号だけ）
    await goStep(P, 1);
    const row = P.locator('#diagOut tr[data-no]').nth(2);
    await row.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await row.focus(); await P.keyboard.press('Enter');
    await P.waitForSelector('#ft-pupil dialog[open]');
    await P.click('#ft-pupil dialog[open] [data-pc-print]');
    ok(await P.isChecked('#ft-pupil dialog[open] input[name=pc-pname][value=no]'), '既定は番号だけ');
    await printed('個人カルテ（番号だけ）', () => P.click('#ft-pupil dialog[open] [data-pc-print-go]'), /\d/);
    // 対照：「氏名を入れる」を選ぶと、氏名が入る（検査器の確認）
    await P.click('#ft-pupil dialog[open] [data-pc-print]');
    await P.check('#ft-pupil dialog[open] input[name=pc-pname][value=name]');
    const n0 = await P.evaluate(() => window.__prints.length);
    await P.click('#ft-pupil dialog[open] [data-pc-print-go]');
    const withName = await lastPrint(P, n0);
    ok(nameLeaks(withName.html).length > 0, '対照：氏名を入れる印刷には氏名が入る');
    ok(!nameLeaks(withName.title).length, '題名は氏名つきでも氏名を入れない');
    await closeDialog(P);
    // 個人カルテを開き直すと、また番号だけが既定になる
    await row.focus(); await P.keyboard.press('Enter'); await P.waitForSelector('#ft-pupil dialog[open]');
    await P.click('#ft-pupil dialog[open] [data-pc-print]');
    ok(await P.isChecked('#ft-pupil dialog[open] input[name=pc-pname][value=no]'), '開き直すと番号だけに戻る');
    await closeDialog(P);
    // プロット図（番号だけ）
    if (await P.locator('[data-pl-print="0"]').count()) {
      const b = P.locator('[data-pl-print="0"]'); await b.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await printed('プロット図（番号だけ）', () => b.click());
    }
    // エクササイズの指導案
    await goStep(P, 2);
    const exBtn = P.locator('#planOut [data-ex-print]:visible').first();
    ok(await exBtn.count(), '指導案を印刷するボタンがある');
    await exBtn.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await printed('指導案', () => exBtn.click());
    // 実行カレンダー・アンケート用紙
    await printed('実行カレンダー', async () => { const b = P.locator('#sc-print'); await b.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await b.click(); });
    if (await P.locator('#sc-sheet').count()) await printed('アンケート用紙', () => P.click('#sc-sheet'));
    return done.join(' / ');
  });

  await check(9, '外部の a[href]・src・action は、実践ナビ（?id=英数字）だけで、target=_blank と noopener が付く', async () => {
    await goStep(P, 2);
    const info = await P.evaluate(() => {
      const origin = location.origin, out = { ext: [], other: [] };
      document.querySelectorAll('[href],[src],[action],[data],[poster],[formaction]').forEach(el => {
        ['href', 'src', 'action', 'data', 'poster', 'formaction'].forEach(attr => {
          const v = el.getAttribute(attr); if (v == null) return;
          let u; try { u = new URL(v, location.href); } catch (e) { out.other.push(el.tagName + ' ' + attr + '=' + v); return; }
          if (u.origin === origin || u.protocol === 'blob:' || (u.protocol === 'about:' )) return;
          if (u.protocol === 'javascript:' || u.protocol === 'data:') { out.other.push(el.tagName + ' ' + attr + '=' + v.slice(0, 40)); return; }
          out.ext.push({ tag: el.tagName, attr, href: u.href, raw: v, target: el.getAttribute('target'), rel: el.getAttribute('rel') });
        });
      });
      out.hash = location.hash; out.search = location.search; out.title = document.title;
      return out;
    });
    eq(info.other.length, 0, '想定外の参照：' + info.other.join(', '));
    ok(info.ext.length >= 1, '実践ナビへのリンクがある（0件）');
    info.ext.forEach(l => {
      ok(l.tag === 'A' && l.attr === 'href', '外部を指すのは a[href] だけ：' + l.tag + ' ' + l.attr);
      ok(/^https:\/\/manabitane\.jp\/activity-portal\/\?id=[A-Za-z0-9]+$/.test(l.href), '許可された形ではない：' + l.href);
      eq(l.target, '_blank', 'target ' + l.href); ok(/\bnoopener\b/.test(l.rel || ''), 'rel に noopener ' + l.href);
      ok(!nameLeaks(l.href).length, 'リンクに氏名');
    });
    eq(info.hash + info.search, '', 'URLに hash・query が付かない');
    return info.ext.length + ' 本';
  });

  /* ── 2回モード：PDFの読み込み ── */
  const T = track(await newPage(browser));
  await open(T);
  const pdf1 = path.join(FIX, 'sample-1.pdf'), pdf2 = path.join(FIX, 'sample-2.pdf');
  await check(4, '2回モード：PDFを欄ごとのボタンで読み込む。もう一方の欄は変わらない。ドロップでも同じ', async () => {
    await T.check('input[name=mode][value=two]');
    await T.waitForSelector('#feedPrev', { state: 'visible' });
    async function viaButton(btn, file) {
      const [fc] = await Promise.all([T.waitForEvent('filechooser'), T.click(btn)]);
      await fc.setFiles(file);
    }
    const n0 = C.parse(C.makeSample(0)).pupils.length, n1 = N;
    // 前回欄だけ
    await viaButton('[data-pdf="rawPrev"]', pdf1);
    await T.waitForFunction(() => document.getElementById('rawPrev').value.length > 100, null, { timeout: 20000 });
    eq(await T.inputValue('#raw'), '', '前回を読み込んでも今回欄は空のまま');
    const prevV = await T.inputValue('#rawPrev');
    eq(prevV.split('\n').filter(Boolean).length, n0, '前回欄の行数');
    // 今回欄
    await viaButton('[data-pdf="raw"]', pdf2);
    await T.waitForFunction(() => document.getElementById('raw').value.length > 100, null, { timeout: 20000 });
    eq(await T.inputValue('#rawPrev'), prevV, '今回を読み込んでも前回欄は変わらない');
    const curV = await T.inputValue('#raw');
    ok(curV !== prevV, '前回と今回は別の内容');
    eq(curV.split('\n').filter(Boolean).length, n1, '今回欄の行数');
    ok((await T.textContent('#live-rawPrev')).includes(n0 + '人') && (await T.textContent('#live-raw')).includes(n1 + '人'), '読み取れた人数の表示');
    // 並び順で振った番号は 1.. の連番
    const nos = C.parse(curV).pupils.map(p => p.no); eq(nos.join(','), nos.map((_, i) => i + 1).join(','), '番号は並び順');

    // ドロップ：入れ替えて（前回欄に sample-2、今回欄に sample-1）、落とした欄だけが変わる
    await T.click('#btnClear');
    eq(await T.inputValue('#raw') + await T.inputValue('#rawPrev'), '', '消す');
    async function drop(sel, file) {
      const b64 = fs.readFileSync(file).toString('base64');
      await T.evaluate(([sel, b64, name]) => {
        const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        const dt = new DataTransfer(); dt.items.add(new File([u], name, { type: 'application/pdf' }));
        const el = document.querySelector(sel);
        ['dragenter', 'dragover', 'drop'].forEach(t => el.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true })));
      }, [sel, b64, path.basename(file)]);
    }
    await drop('#feedPrev', pdf2);
    await T.waitForFunction(() => document.getElementById('rawPrev').value.length > 100, null, { timeout: 20000 });
    eq(await T.inputValue('#raw'), '', 'ドロップ：前回欄に落としても今回欄は空');
    const dropPrev = await T.inputValue('#rawPrev');
    await drop('#feedRaw', pdf1);
    await T.waitForFunction(() => document.getElementById('raw').value.length > 100, null, { timeout: 20000 });
    eq(await T.inputValue('#rawPrev'), dropPrev, 'ドロップ：今回欄に落としても前回欄は変わらない');
    ok(await T.inputValue('#raw') !== dropPrev, 'ドロップ：別の内容が入る');
    // 欄の外に落としても、どの欄も変わらず、ブラウザがファイルを開かない
    const before = await T.evaluate(() => location.href);
    await T.evaluate(() => {
      const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array([37, 80, 68, 70])], 'x.pdf', { type: 'application/pdf' }));
      document.querySelector('main h2, header h1').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    });
    eq(await T.evaluate(() => location.href), before, '欄の外へのドロップで遷移しない');
    eq(await T.inputValue('#rawPrev'), dropPrev, '欄の外へのドロップで前回欄が変わらない');
    // 次の検査（2回比較）のため、前回＝sample-1、今回＝sample-2 に戻す
    await T.click('#btnClear');
    await viaButton('[data-pdf="rawPrev"]', pdf1); await T.waitForFunction(() => document.getElementById('rawPrev').value.length > 100, null, { timeout: 20000 });
    await viaButton('[data-pdf="raw"]', pdf2); await T.waitForFunction(() => document.getElementById('raw').value.length > 100, null, { timeout: 20000 });
    return '前回 ' + n0 + '人／今回 ' + n1 + '人';
  });

  await check(5, '2回比較の表示が出る（前回との差・動き・⑥のテンプレート）', async () => {
    await T.click('#btnRead');
    await T.waitForSelector('#diagOut table'); await settle(T);
    const diag = await T.textContent('#diagOut');
    ok(/前回/.test(diag), 'STEP 02 に「前回」の比較');
    ok(/不満足群/.test(diag), '群の移動の表示');
    ok(await T.locator('#diagOut [data-no]').count() >= N, '児童の行');
    eq(await T.locator('#pl-card .pl-pt').count(), N, '2回比較でも点の数＝児童数');
    if (await T.locator('#pl-moves').count()) ok(await T.isChecked('#pl-moves'), '前回からの動きの切り替え');
    await goStep(T, 3);
    const tpls = await T.$$eval('input[name=prTpl]', rs => rs.map(r => r.value));
    ok(tpls.includes('review'), '2回比較では⑥が出る');
    // ⑥を含む全テンプレートの本文に氏名が無い
    for (const t of tpls) {
      await T.locator('input[name=prTpl][value="' + t + '"]').check();
      await T.click('#btnGen');
      const body = await T.inputValue('#promptOut');
      ok(body.length > 200, t + ' の本文'); ok(!nameLeaks(body).length, t + ' に氏名：' + nameLeaks(body).join('、'));
    }
    const plan = await T.textContent('#planOut');
    ok(plan.length > 200, 'STEP 03 の実行策');
    return tpls.length + ' テンプレート';
  });

  /* ── 幅360px ── */
  const M = track(await newPage(browser, { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }));
  await open(M);
  await check(8, '幅360pxで、どの画面でもページ全体に横スクロールが出ない', async () => {
    async function wide(label) {
      const r = await M.evaluate(() => {
        const de = document.documentElement, W = de.clientWidth;
        const over = []; document.querySelectorAll('body *').forEach(e => { const b = e.getBoundingClientRect(); if (b.width && b.right > W + 1 && !e.closest('[hidden],dialog:not([open])')) { let p = e.parentElement, clipped = false; while (p && p !== document.body) { const o = getComputedStyle(p); if (/(auto|scroll|hidden|clip)/.test(o.overflowX) && p.getBoundingClientRect().right <= W + 1) { clipped = true; break; } p = p.parentElement; } if (!clipped && over.length < 4) over.push(e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && e.className.baseVal === undefined ? '.' + String(e.className).split(' ')[0] : '') + ' 右端' + Math.round(b.right)); } });
        return { sw: Math.max(de.scrollWidth, document.body.scrollWidth), cw: W, over };
      });
      ok(r.sw <= r.cw + 1, label + '：横スクロール（scrollWidth ' + r.sw + ' > ' + r.cw + '） ' + r.over.join(' / '));
      eq(r.over.length, 0, label + '：はみ出す要素 ' + r.over.join(' / '));
    }
    await wide('起動直後');
    await M.click('input[name=mode][value=two]'); await wide('2回モードの入力');
    await M.click('#btnSample'); await wide('見本を入れた入力');
    await M.click('#btnRead'); await M.waitForSelector('#diagOut table'); await settle(M);
    for (let i = 0; i < 4; i++) { await goStep(M, i); await wide('STEP ' + (i + 1)); }
    await M.locator('input[name=prTpl][value="plan"]').check(); await M.click('#btnGen'); await wide('相談文を作ったあと');
    await goStep(M, 1);
    const row = M.locator('#diagOut tr[data-no]').first(); await row.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await row.focus(); await M.keyboard.press('Enter'); await M.waitForSelector('#ft-pupil dialog[open]');
    const dlg = await M.evaluate(() => { const d = document.querySelector('#ft-pupil dialog[open]').getBoundingClientRect(); return { l: d.left, r: d.right, w: innerWidth }; });
    ok(dlg.l >= -1 && dlg.r <= dlg.w + 1, '個人カルテのダイアログが画面幅に収まる（' + Math.round(dlg.l) + '〜' + Math.round(dlg.r) + '／' + dlg.w + '）');
    await M.keyboard.press('Escape');
    return '5〜8画面を確認';
  });

  /* ── 氏名欄に HTML・属性を壊す文字が入っていても、実行されず、タグにならない ── */
  const X = track(await newPage(browser));
  await open(X);
  await check(14, '氏名欄に <img onerror>・" を含む文字列があっても、スクリプトは動かず要素も増えない', async () => {
    const evil = ['<img/src/onerror=__x=1>', 'x"><svg/onload=__x=1>', "a'b&amp<b>c", '<script>__x=1<\/script>'];
    const rows = C.makeSample(1).split('\n').map((line, i) => (i < evil.length ? line.replace(/\t見本[^\t]+/, '\t' + evil[i]) : line));
    await X.fill('#raw', rows.join('\n'));
    await X.waitForFunction(() => /読み取れた人数/.test(document.getElementById('live-raw').textContent));
    await X.click('#btnRead'); await X.waitForSelector('#diagOut table'); await settle(X);
    ok((await X.textContent('#diagOut')).includes(evil[0]), '氏名は文字のまま画面に出る');
    await X.locator('#pl-names').evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await X.check('#pl-names');
    await stubPrint(X);
    for (let i = 0; i < evil.length; i++) {
      const row = X.locator('#diagOut tr[data-no="' + (i + 1) + '"]'); await row.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await row.focus(); await X.keyboard.press('Enter');
      await X.waitForSelector('#ft-pupil dialog[open]');
      ok((await X.textContent('#ft-pupil dialog[open] .pc-who')).includes(evil[i]), '個人カルテに氏名が文字として出る：' + evil[i]);
      await X.click('#ft-pupil dialog[open] [data-pc-print]'); await X.check('#ft-pupil dialog[open] input[name=pc-pname][value=name]');
      const n0 = await X.evaluate(() => window.__prints.length);
      await X.click('#ft-pupil dialog[open] [data-pc-print-go]'); await lastPrint(X, n0);
      await closeDialog(X);
    }
    for (let i = 0; i < 4; i++) await goStep(X, i);
    await goStep(X, 3);
    await X.locator('input[name=prTpl][value="plan"]').check(); await X.click('#btnGen');
    const body = await X.inputValue('#promptOut'); ok(!/__x|<img|<svg|onerror/.test(body), '相談文に氏名由来の文字');
    const r = await X.evaluate(() => ({
      x: window.__x, imgs: document.querySelectorAll('img').length, onload: document.querySelectorAll('[onload],[onerror],[onmouseover]').length,
      svgs: document.querySelectorAll('svg[onload]').length, scripts: Array.from(document.scripts).filter(s => /__x/.test(s.textContent)).length,
    }));
    eq(r.x, undefined, '注入したスクリプトが実行された'); eq(r.imgs, 0, '<img> が増えた'); eq(r.onload, 0, 'イベント属性が増えた'); eq(r.scripts, 0, '<script> が増えた');
    return evil.length + ' 通りの氏名';
  });

  /* ── まとめの検査：全ページの通信・エラー・保存 ── */
  await check(1, '読み込みから全操作を通して、localhost 以外へのリクエストが0件', async () => {
    let total = 0; const outside = [], kinds = {};
    pages.forEach(p => p.requests.forEach(r => {
      total++;
      let u; try { u = new URL(r.url); } catch (e) { outside.push(r.url); return; }
      if (u.protocol === 'data:' || u.protocol === 'blob:' || u.protocol === 'about:') return;
      if ((u.protocol === 'http:' || u.protocol === 'https:') && LOCAL.has(u.hostname) && String(u.port) === String(port)) { kinds[r.type] = (kinds[r.type] || 0) + 1; return; }
      outside.push(r.url);
    }));
    ok(total > 5, '記録が取れている（' + total + '件）');
    ok(!outside.length, '外部へのリクエスト：\n        ' + outside.slice(0, 8).join('\n        '));
    ok(!pages.some(p => p.requests.some(r => /fonts\.g|cdn|unpkg|jsdelivr|analytics|gtag/i.test(r.url))), 'CDN・Webフォント・解析');
    return total + ' 件すべて 127.0.0.1:' + port + '（' + Object.keys(kinds).map(k => k + ' ' + kinds[k]).join('、') + '）';
  });
  await check(6, '操作のあと、localStorage・sessionStorage・cookie・indexedDB が空（書き込み呼び出しも0回）', async () => {
    const out = [];
    for (const [i, p] of pages.entries()) { const st = await storageState(p); assertStorageEmpty(st, 'ページ' + (i + 1)); out.push('OK'); }
    // 同じオリジンを新しく開き直しても何も残っていない
    const fresh = await newPage(browser); await open(fresh); assertStorageEmpty(await storageState(fresh), '開き直し');
    const cookies = await fresh.context().cookies(); eq(cookies.length, 0, 'ブラウザの cookie');
    await fresh.context().close();
    return pages.length + ' ページ＋開き直し';
  });
  await check(7, 'JSエラー（pageerror とコンソールのエラー）が0件', async () => {
    const all = []; pages.forEach((p, i) => p.errors.forEach(e => all.push('ページ' + (i + 1) + ' ' + e)));
    ok(!all.length, all.slice(0, 5).join('\n      '));
  });
  // 取得したダウンロードの再点検（全ページ分）
  await check(12.5, '（再点検）ダウンロードした全ファイルに氏名が無い（氏名つき版の対照を除く）', async () => {
    const list = []; pages.forEach(p => p.downloads.forEach(d => list.push(d)));
    const targets = list.filter(d => d.name !== 'qu-shukei-meibo.tsv');
    ok(targets.length >= 4, 'ダウンロードが記録されている：' + targets.length);
    targets.forEach(d => ok(!nameLeaks(d.text).length, d.name + ' に氏名'));
    return targets.length + ' ファイル';
  });

  await browser.close(); srv.close();
  const bad = results.filter(r => !r.ok);
  results.sort((a, b) => a.no - b.no);
  console.log('\nE2E：' + (results.length - bad.length) + ' / ' + results.length + ' 件 成功' + (bad.length ? '、失敗 ' + bad.map(b => '(' + b.no + ')').join('') : ''));
  process.exit(bad.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
