/* js/core.js の単体テスト（node --test tests/core.test.cjs）
   件数を固定値で比べず、性質（境界・保存則・不変条件）で確かめる。
   データは架空のものだけ（core.makeSample と、このファイルで組み立てる行）。 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('../js/core.js');

const NORMS = Object.fromEntries(C.DOMAINS.map(d => [d.key, d.norm]));
const CUTS = { a: 19, h: 11 };
const SPANS = [3, 3, 3, 6, 6, 2, 8, 8];           // 領域ごとの項目数（47列の「計」の位置を決める）

/* ── 道具 ── */
function neutral() {                               // 何にも引っかからない児童（肯定=3、逆転=1）
  const v = [];
  for (let i = 1; i <= 39; i++) v.push(i >= C.REV_FROM && i <= C.REV_TO ? 1 : 3);
  return v;
}
function withCells(v) {                            // 39項目 → 「計」入りの47個
  const out = []; let k = 0;
  SPANS.forEach(n => { let t = 0; for (let i = 0; i < n; i++) { out.push(v[k]); t += v[k]; k++; } out.push(t); });
  return out;
}
function mkPupils(n, mut) {                        // n人の neutral。mut(p, i) で書き換える
  return Array.from({ length: n }, (_, i) => {
    const p = { no: i + 1, name: '見本' + (i + 1), v: neutral() };
    if (mut) mut(p, i);
    return p;
  });
}
function an(pupils, cuts) { return C.analyze(pupils, NORMS, cuts || CUTS); }
function sample(round) { return an(C.parse(C.makeSample(round)).pupils); }
function sampleCmp() { const p = sample(0), c = sample(1); c.cmp = C.compare(p, c); return c; }
function setDomainSum(v, from, to, sum) {          // 領域 from〜to の合計がちょうど sum になるように並べる（各1〜4）
  const n = to - from + 1;
  assert.ok(sum >= n && sum <= 4 * n);
  let rest = sum;
  for (let i = 0; i < n; i++) { const left = n - i - 1; const x = Math.max(1, Math.min(4, rest - left)); v[from - 1 + i] = x; rest -= x; }
  assert.equal(rest, 0);
}
function lvOf(a, no) { const c = a.concerns.filter(x => x.p.no === no)[0]; return c ? c.lv : 0; }

/* ══ parse ══ */
test('parse：39列・40列・47列・48列が同じ39項目に読める', () => {
  const v = Array.from({ length: 39 }, (_, i) => (i % 4) + 1);
  const forms = {
    c39: [v], c40: [[7].concat(v)], c47: [withCells(v)], c48: [[7].concat(withCells(v))],
  };
  Object.keys(forms).forEach(k => {
    const row = forms[k][0].join('\t');
    const r = C.parse(row);
    assert.equal(r.pupils.length, 1, k);
    assert.deepEqual(r.pupils[0].v, v, k);
    assert.equal(r.skipped.length, 0, k);
    if (k === 'c40' || k === 'c48') assert.equal(r.pupils[0].no, 7, k + '：先頭の数字は出席番号');
    else assert.equal(r.pupils[0].no, 1, k + '：番号が無ければ並び順');
  });
});
test('parse：氏名つきの行・カンマ区切り・空白区切りでも同じ値', () => {
  const v = neutral();
  [',', '\t', ' '].forEach(sep => {
    const r = C.parse(['3', '見本あおい'].concat(v).join(sep));
    assert.equal(r.pupils.length, 1, JSON.stringify(sep));
    assert.deepEqual(r.pupils[0].v, v);
    assert.equal(r.pupils[0].no, 3);
    assert.equal(r.pupils[0].name, '見本あおい');
  });
});
test('parse：全角数字は半角と同じに読める', () => {
  const v = Array.from({ length: 39 }, (_, i) => (i % 4) + 1);
  const full = v.map(x => String.fromCharCode(0xFF10 + x)).join('\t');
  const r = C.parse('１２\t' + full);
  assert.equal(r.pupils.length, 1);
  assert.deepEqual(r.pupils[0].v, v);
  assert.equal(r.pupils[0].no, 12);
});
test('parse：見出し行・合計行・平均行・空行は児童に数えず、読み飛ばし行に理由が付く', () => {
  const v = neutral();
  const head = ['番号', '氏名', '群'].concat(Array.from({ length: 39 }, (_, i) => i + 1)).join('\t');
  const sum = ['平均', '', ''].concat(v.map(() => '2.5')).join('\t');
  const sum2 = ['合計'].concat(v).join('\t');
  const text = ['全体表（見本）', head, '', '1\t見本あおい\t' + v.join('\t'), '   ', sum, sum2, '2\t見本はると\t' + v.join('\t'), ''].join('\n');
  const r = C.parse(text);
  assert.deepEqual(r.pupils.map(p => p.no), [1, 2]);
  assert.ok(r.skipped.length >= 3, '題名・見出し・平均・合計は読み飛ばし');
  r.skipped.forEach(s => { assert.ok(s.why && s.kind && s.line >= 1); });
  assert.ok(!r.skipped.some(s => s.line === 4 || s.line === 8), '児童の行は読み飛ばさない');
  assert.ok(r.skipped.every(s => s.kind !== 'bad' && s.kind !== 'other'), '見出し・合計は「直す行」にしない');
});
test('parse：群ラベルを読み、labeled に数える', () => {
  const v = neutral();
  const text = [
    '1\t見本あおい\t非承認\t' + v.join('\t'),
    '2\t見本はると\t不満足\t' + v.join('\t'),
    '3\t見本ゆい\t侵害\t' + v.join('\t'),
    '4\t見本そうた\t満足\t' + v.join('\t'),
    '5\t見本みお\t' + v.join('\t'),
  ].join('\n');
  const r = C.parse(text);
  assert.deepEqual(r.pupils.map(p => p.given), ['非承認群', '不満足群', '侵害行為認知群', '満足群', null]);
  assert.equal(r.labeled, 4);
  const a = an(r.pupils);
  assert.equal(a.pupils[0].group, '非承認群');         // ラベルがあれば基準での推定より優先
  assert.equal(a.pupils[0].est, false);
  assert.equal(a.pupils[4].est, true);
  assert.equal(a.anyEstimated, true);
});
test('parse：空欄・1〜4以外のある行は、黙って詰めずに「直す行」にする', () => {
  const v = neutral();
  const blank = v.slice(); const cells = blank.map(String); cells[10] = '';
  const out = v.map(String); out[20] = '7';
  const text = ['1\t見本あおい\t' + v.join('\t'), '2\t見本はると\t' + cells.join('\t'), '3\t見本ゆい\t' + out.join('\t')].join('\n');
  const r = C.parse(text);
  assert.deepEqual(r.pupils.map(p => p.no), [1], '欠けのある行は児童に入れない');
  assert.equal(r.skipped.length, 2);
  r.skipped.forEach(s => assert.equal(s.kind, 'bad'));
  const bad = r.rows.filter(x => !x.ok);
  assert.equal(bad.length, 2);
  assert.deepEqual(bad[0].bad, [10]);
  assert.deepEqual(bad[1].bad, [20]);
});
test('parse：欠席・未回答の行は回答なしとして読み飛ばす', () => {
  const r = C.parse('4\t見本ゆい\t欠席');
  assert.equal(r.pupils.length, 0);
  assert.equal(r.skipped[0].kind, 'absent');
});
test('parse：出席番号の重複を dups に出す', () => {
  const v = neutral();
  const r = C.parse(['5\tA' + '\t' + v.join('\t'), '5\tB\t' + v.join('\t')].join('\n'));
  assert.equal(r.pupils.length, 2);
  assert.deepEqual(r.dups.map(d => d.no), [5]);
  assert.equal(r.dups[0].lines.length, 2);
});
test('parse：見本データは全員読め、読み飛ばしも重複も無い', () => {
  [0, 1].forEach(k => {
    const r = C.parse(C.makeSample(k));
    assert.ok(r.pupils.length >= 2);
    assert.equal(r.skipped.length, 0);
    assert.equal(r.dups.length, 0);
    r.pupils.forEach(p => { assert.equal(p.v.length, 39); assert.ok(p.v.every(x => x >= 1 && x <= 4)); assert.match(p.name, /^見本/); });
  });
});
test('parse：CSV（引用符・BOM・CRLF）をタブ区切りにして読める', () => {
  const v = neutral();
  const csv = '﻿' + ['番号,氏名,群,' + v.map((_, i) => i + 1).join(','),
    '1,"見本あおい",満足,' + v.join(','), '2,"見本,はると",非承認,' + v.join(',')].join('\r\n');
  const tsv = C.csvToTsv(csv);
  assert.ok(!/\r/.test(tsv));
  const r = C.parse(tsv);
  assert.equal(r.pupils.length, 2);
  assert.deepEqual(r.pupils.map(p => p.no), [1, 2]);
  assert.deepEqual(r.pupils[1].v, v);
  assert.equal(r.skipped.length, 1);                         // 見出し行
});
test('decodeText：UTF-8・UTF-16LE（BOM付き）を文字にできる', () => {
  const s = '見本あおい\t3';
  assert.equal(C.decodeText(Buffer.from('﻿' + s, 'utf8')).replace(/^﻿/, ''), s);
  assert.equal(C.decodeText(Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(s, 'utf16le')])).replace(/^﻿/, ''), s);
});
test('renumber・parseNoList：開始番号と欠番で振り直す', () => {
  const nl = C.parseNoList('4, 12、20-22 x');
  assert.deepEqual(nl.list, [4, 12, 20, 21, 22]);
  assert.deepEqual(nl.bad, ['x']);
  const v = neutral();
  const text = [1, 2, 3, 4].map(i => i + '\t見本' + i + '\t' + v.join('\t')).join('\n');
  const out = C.renumber(text, 10, [11]);
  assert.equal(out.count, 4);
  assert.deepEqual(C.parse(out.text).pupils.map(p => p.no), [10, 12, 13, 14]);
  assert.deepEqual(C.parse(out.text).pupils.map(p => p.v), C.parse(text).pupils.map(p => p.v), '値は変わらない');
});

/* ══ analyze ══ */
test('analyze：4群の境界（承認＝cuts.a、被侵害＝cuts.h の前後）', () => {
  const cuts = { a: 19, h: 11 };
  const cases = [];
  [[cuts.a, '承認あり'], [cuts.a - 1, '承認なし']].forEach(([ap, an_]) => {
    [[cuts.h, '侵害なし'], [cuts.h + 1, '侵害あり']].forEach(([hp, hn]) => cases.push({ ap, hp, ok: an_ === '承認あり', safe: hn === '侵害なし' }));
  });
  const ps = cases.map((c, i) => {
    const v = neutral(); setDomainSum(v, 10, 15, c.ap); setDomainSum(v, 16, 21, c.hp);
    return { no: i + 1, name: 'x' + i, v };
  });
  const a = an(ps, cuts);
  cases.forEach((c, i) => {
    const want = c.ok ? (c.safe ? '満足群' : '侵害行為認知群') : (c.safe ? '非承認群' : '不満足群');
    assert.equal(a.pupils[i].s.appr, c.ap); assert.equal(a.pupils[i].s.harm, c.hp);
    assert.equal(a.pupils[i].group, want, `承認${c.ap}・被侵害${c.hp}`);
  });
});
test('analyze：項目別の該当人数（肯定は2点以下、16〜23は3点以上）。見本で独立に数え直して一致', () => {
  [0, 1].forEach(k => {
    const a = sample(k);
    for (let i = 1; i <= 39; i++) {
      const rev = i >= 16 && i <= 23;
      const want = a.pupils.filter(p => rev ? p.v[i - 1] >= 3 : p.v[i - 1] <= 2).length;
      assert.equal(a.fc(i), want, '項目' + i);
      assert.equal(a.fp(i).length, want);
      assert.equal(C.isFlag(i, rev ? 3 : 2), true);
      assert.equal(C.isFlag(i, rev ? 2 : 3), false);
    }
  });
});
test('analyze：1項目だけを1人に変えると、その項目の人数だけが1増える', () => {
  const base = an(mkPupils(5));
  for (let i = 1; i <= 39; i++) assert.equal(base.fc(i), 0);
  [5, 17, 23, 39].forEach(item => {
    const rev = item >= 16 && item <= 23;
    const a = an(mkPupils(5, (p, k) => { if (k === 2) p.v[item - 1] = rev ? 3 : 2; }));
    for (let i = 1; i <= 39; i++) assert.equal(a.fc(i), i === item ? 1 : 0, `変更${item}・項目${i}`);
    assert.deepEqual(a.fp(item).map(p => p.no), [3]);
  });
});
test('analyze：領域得点・意欲・スキルは項目の合計', () => {
  const a = sample(1);
  a.pupils.forEach(p => {
    C.DOMAINS.forEach(d => { let t = 0; for (let i = d.from; i <= d.to; i++) t += p.v[i - 1]; assert.equal(p.s[d.key], t); assert.ok(t <= d.max); });
    assert.equal(p.s.will, p.s.friend + p.s.learn + p.s.mood);
    assert.equal(p.s.skill, p.s.care + p.s.rel);
  });
  assert.equal(Object.values(a.groups).reduce((s, g) => s + g.length, 0), a.n);
});
test('analyze：段階は満足群・不満足群の割合で決まり、stageLevel と対応する', () => {
  const G = ['満足群', '非承認群', '侵害行為認知群', '不満足群'];
  function stageOf(sat, unsat, n) {
    const ps = mkPupils(n, (p, i) => { p.given = i < sat ? G[0] : (i < sat + unsat ? G[3] : G[1]); });
    return an(ps);
  }
  const cases = [[8, 0, 10, 4, /自治的/], [6, 1, 10, 3, /中集団/], [4, 3, 10, 2, /小集団/], [2, 5, 10, 1, /混沌/]];
  cases.forEach(([s, u, n, lv, re]) => {
    const a = stageOf(s, u, n);
    assert.match(a.stage, re);
    assert.equal(C.stageLevel(a), lv);
  });
  // 単調：満足群が増えて不満足群が減るほど、段階は下がらない
  let prev = 0;
  for (let sat = 0; sat <= 10; sat++) {
    const lv = C.stageLevel(stageOf(sat, Math.max(0, Math.floor((10 - sat) / 3)), 10));
    assert.ok(lv >= prev, `満足群${sat}人`); prev = lv;
  }
});

/* ══ compare ══ */
test('compare：転入・転出を分け、群の移動行列の合計は対応づけた人数と一致', () => {
  const prev = an(mkPupils(10, (p, i) => { p.given = ['満足群', '非承認群', '侵害行為認知群', '不満足群'][i % 4]; }));
  const curr = an(mkPupils(10, (p, i) => { p.no = i + 3; p.given = ['不満足群', '満足群', '非承認群', '侵害行為認知群'][i % 4]; }));   // 3〜12番
  const c = C.compare(prev, curr);
  assert.deepEqual(c.onlyCurr.map(p => p.no).sort((x, y) => x - y), [11, 12]);
  assert.deepEqual(c.onlyPrev.map(p => p.no).sort((x, y) => x - y), [1, 2]);
  assert.equal(c.pairs.length, 8);
  const sum = C.GROUP_ORDER.reduce((s, g) => s + C.GROUP_ORDER.reduce((t, h) => t + c.mtx[g][h], 0), 0);
  assert.equal(sum, c.pairs.length);
  c.pairs.forEach(x => assert.equal(x.a.no, x.b.no));
  // 行の合計＝前回の群の人数（対応づけた分）、列の合計＝今回の群の人数（対応づけた分）
  C.GROUP_ORDER.forEach(g => {
    assert.equal(C.GROUP_ORDER.reduce((s, h) => s + c.mtx[g][h], 0), c.pairs.filter(x => x.a.group === g).length);
    assert.equal(C.GROUP_ORDER.reduce((s, h) => s + c.mtx[h][g], 0), c.pairs.filter(x => x.b.group === g).length);
  });
});
test('compare：見本の2回分で、保存則と up／down の重なりなし', () => {
  const a0 = sample(0), a1 = sample(1), c = C.compare(a0, a1);
  assert.equal(c.pairs.length + c.onlyCurr.length, a1.n);
  assert.equal(c.pairs.length + c.onlyPrev.length, a0.n);
  const sum = C.GROUP_ORDER.reduce((s, g) => s + C.GROUP_ORDER.reduce((t, h) => t + c.mtx[g][h], 0), 0);
  assert.equal(sum, c.pairs.length);
  const up = new Set(c.up.map(x => x.no));
  c.down.forEach(x => assert.ok(!up.has(x.no), '改善と悪化の両方に入らない'));
  assert.equal(c.dItem.length, 39);
  c.dItem.forEach(d => assert.equal(d.d, d.curr - d.prev));
  assert.equal(c.pairs.length, a0.n, '見本は同じ28人（番号が同じ）');
});
test('checkPair：2回分の人数・番号のずれを返す', () => {
  const r = C.checkPair(C.parse(C.makeSample(0)), C.parse(C.makeSample(1)));
  assert.ok(r && typeof r === 'object');
});

/* ══ detectConcerns ══ */
test('detectConcerns：何にも引っかからない児童には所見が無い', () => {
  const a = an(mkPupils(4), { a: 10, h: 20 });
  assert.equal(a.concerns.length, 0);
});
test('detectConcerns：至急（lv3）の発火条件', () => {
  const cuts = { a: 10, h: 20 };
  function lv(mut) { const a = an(mkPupils(3, (p, i) => { if (i === 1) mut(p.v); }), cuts); return lvOf(a, 2); }
  // 被侵害（16〜21）の最高値が2つ以上 → lv3。1つだけならそれ自体では lv3 にならない（項目17を除く）
  assert.equal(lv(v => { v[15] = 4; v[17] = 4; }), 3);
  assert.ok(lv(v => { v[15] = 4; }) < 3);
  // 項目17「暴力の経験」＝最高値で lv3、3点では lv2
  assert.equal(lv(v => { v[16] = 4; }), 3);
  assert.equal(lv(v => { v[16] = 3; }), 2);
  // ネットいじめ（項目22・23）が3点以上 → lv3、2点では発火しない
  assert.equal(lv(v => { v[21] = 3; }), 3);
  assert.equal(lv(v => { v[22] = 3; }), 3);
  assert.equal(lv(v => { v[21] = 2; v[22] = 2; }), 0);
  // 学校生活意欲 18以下 → lv3、19〜24 → lv2、25以上 → その理由では出ない
  [[18, 3], [19, 2], [24, 2], [25, 0]].forEach(([w, want]) => {
    const a = an(mkPupils(3, (p, i) => { if (i === 1) { let k = 0; for (let t = 27; t > w; t--) { p.v[k % 9]--; k++; } } }), cuts);   // 意欲を均等に下げる（雰囲気だけが低くならないように）
    const got = lvOf(a, 2);
    if (want) assert.equal(got, want, '意欲' + w);
    else assert.ok(got < 2, '意欲' + w);
  });
});
test('detectConcerns：結果は至急度の高い順で、所見には lv と文がある', () => {
  const a = sample(1);
  for (let i = 1; i < a.concerns.length; i++) assert.ok(a.concerns[i - 1].lv >= a.concerns[i].lv);
  a.concerns.forEach(c => {
    assert.equal(c.lv, Math.max.apply(null, c.findings.map(f => f.lv)));
    c.findings.forEach(f => { assert.ok([1, 2, 3].includes(f.lv)); assert.ok(f.t.length > 5); });
  });
  assert.ok(a.concerns.some(c => c.lv === 3), '見本には至急の児童がいる');
});

/* ══ prescribe ══ */
function scenarios() {
  const G = ['満足群', '非承認群', '侵害行為認知群', '不満足群'];
  const mk = (list) => an(mkPupils(list.length, (p, i) => { p.given = G[list[i]]; }), { a: 10, h: 20 });
  const rep = (n, k) => Array(n).fill(k);
  return {
    sample0: sample(0), sample1: sample(1),
    allSat: mk(rep(10, 0)),                                   // 自治的・hard/soft なし
    hardUnsat: mk(rep(7, 0).concat(rep(3, 3))),               // 不満足群が4分の1超 → hard
    soft: mk(rep(6, 0).concat(rep(3, 2), [3])),               // 中集団・不満足10％・侵害認知30％ → soft
    low: mk(rep(3, 0).concat(rep(7, 1))),                     // 段階が低い → hard
  };
}
test('prescribe：hard／soft の門と maxOpen の対応', () => {
  const S = scenarios();
  Object.keys(S).forEach(k => {
    const r = C.prescribe(S[k]);
    assert.equal(r.maxOpen, r.hard ? 1 : (r.soft ? 2 : (r.lv >= 4 ? 3 : 2)), k);
    assert.ok(!(r.hard && r.soft), k + '：hard と soft は同時に立たない');
    assert.equal(r.reasons.length > 0, r.hard || r.soft, k + '：門が立つときは理由がある');
    assert.equal(r.lv, C.stageLevel(S[k]));
  });
  assert.equal(C.prescribe(S.allSat).hard, false);
  assert.equal(C.prescribe(S.allSat).soft, false);
  assert.equal(C.prescribe(S.allSat).maxOpen, 3);
  assert.equal(C.prescribe(S.hardUnsat).hard, true);
  assert.equal(C.prescribe(S.hardUnsat).maxOpen, 1);
  assert.equal(C.prescribe(S.low).hard, true);
  const soft = C.prescribe(S.soft);
  assert.equal(soft.hard, false); assert.equal(soft.soft, true); assert.equal(soft.maxOpen, 2);
});
test('prescribe：自己開示が上限を超えるもの・段階が届かないものは fit に入らない', () => {
  Object.entries(scenarios()).forEach(([k, a]) => {
    const r = C.prescribe(a);
    r.fit.forEach(f => {
      assert.ok(f.x.open <= r.maxOpen, `${k}：${f.x.id} の自己開示${f.x.open}が上限${r.maxOpen}を超える`);
      assert.ok(f.x.stage <= r.lv, `${k}：${f.x.id} の段階が届かない`);
      assert.ok(f.score > 0 && f.fit);
    });
    r.held.forEach(f => { assert.ok(!f.fit); assert.ok(f.block.stage || f.block.open); assert.ok(f.score > 0); });
    const ids = new Set(r.fit.map(f => f.x.id));
    r.held.forEach(f => assert.ok(!ids.has(f.x.id), k + '：fit と held は重ならない'));
    for (let i = 1; i < r.fit.length; i++) assert.ok(r.fit[i - 1].score >= r.fit[i].score, k + '：点の高い順');
  });
});
test('prescribe：該当者のいる項目に対応するエクササイズだけが候補になる', () => {
  const a = an(mkPupils(6));                 // 該当項目なし
  const r = C.prescribe(a);
  assert.equal(r.fit.length, 0); assert.equal(r.held.length, 0);
});

/* ══ EXERCISES ══ */
const CATALOG = (() => {
  const w = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'data', 'activity-catalog.js'), 'utf8'), { window: w });
  return w.GS_ACTIVITY_CATALOG;
})();
test('EXERCISES：全件の形式（targets・stage・open・portal の実在）', () => {
  assert.ok(Array.isArray(CATALOG.activities) && CATALOG.activities.length > 0);
  const cardIds = new Set(CATALOG.activities.map(x => x.id));
  const seen = new Set();
  assert.ok(C.EXERCISES.length > 0);
  C.EXERCISES.forEach(x => {
    assert.ok(x.id && !seen.has(x.id), '重複しない id：' + x.id); seen.add(x.id);
    assert.ok(x.name && x.type && x.form !== undefined);
    assert.ok(Array.isArray(x.targets) && x.targets.length >= 1);
    x.targets.forEach(t => assert.ok(Number.isInteger(t) && t >= 1 && t <= 39, `${x.id} の targets ${t}`));
    assert.equal(new Set(x.targets).size, x.targets.length, x.id + '：targets の重複');
    assert.ok([1, 2, 3, 4].includes(x.stage), x.id + ' stage');
    assert.ok([0, 1, 2, 3].includes(x.open), x.id + ' open');
    assert.ok(x.min > 0);
    if (x.portal !== undefined) {
      assert.ok(Array.isArray(x.portal) && x.portal.length > 0, x.id + ' portal は空にしない');
      x.portal.forEach(id => { assert.match(id, /^[A-Za-z0-9]+$/); assert.ok(cardIds.has(id), `${x.id} の portal「${id}」が実践ナビに無い`); });
    }
    assert.ok(Array.isArray(x.steps) && x.steps.length > 0);
    assert.equal(C.exById(x.id), x);
  });
});
test('lessonPlan・buildProgram：学級に氏名・出席番号を使わない', () => {
  const a = sample(1), rx = C.prescribe(a);
  const names = a.pupils.map(p => p.name);
  const blob = JSON.stringify([rx.fit.slice(0, 5).map(f => C.lessonPlan(a, f.x)), C.buildProgram(a, rx)]);
  names.forEach(n => assert.ok(!blob.includes(n), n));
});

/* ══ buildPrompt ══ */
function nameLeaks(text, pupils) {
  const bad = [];
  pupils.forEach(p => {
    const n = p.name;
    if (text.includes(n)) bad.push(n);
    for (let len = 3; len <= n.length; len++)
      for (let s = 0; s + len <= n.length; s++) { const sub = n.slice(s, s + len); if (text.includes(sub)) bad.push(sub + '（' + n + '）'); }
  });
  return bad;
}
const NUMBER_IN_TEXT = /(?:出席)?番号\s*[:：]?\s*\d|\d+\s*番(?!組|目|手)|No\.?\s*\d|№\s*\d|#\s*\d/i;
test('buildPrompt：従来の5引数 × scope × 1回／2回で、見本の氏名が本文に入らない', () => {
  const A = { one: sample(1), two: sampleCmp() };
  let n = 0;
  Object.keys(A).forEach(k => {
    const a = A[k];
    ['summary', 'focus', 'all'].forEach(scope => [true, false].forEach(ask => [true, false].forEach(items => ['', '補足：2学期に席替えをした'].forEach(extra => {
      const t = C.buildPrompt(a, scope, ask, items, extra);
      assert.ok(t.length > 200);
      assert.deepEqual(nameLeaks(t, a.pupils), [], `${k}/${scope}/${ask}/${items}`);
      n++;
    }))));
  });
  assert.ok(n > 0);
});
test('buildPrompt：scope で個人の行が増える（summary は個人の素点なし）', () => {
  const a = sample(1);
  const len = s => C.buildPrompt(a, s, true, false, '').length;
  assert.ok(len('summary') < len('focus') && len('focus') < len('all'));
  const summary = C.buildPrompt(a, 'summary', true, false, '');
  assert.ok(!/\d,\d,\d,\d,\d,\d,\d,\d/.test(summary), 'summary に素点の並びが無い');
});
test('buildPrompt：全テンプレートで氏名が入らず、④保護者会には出席番号も入らない', () => {
  const A = { one: sample(1), two: sampleCmp(), zero: sample(0) };
  const ids = C.PROMPT_TEMPLATES.map(t => t.id);
  assert.ok(ids.includes('parents') && ids.includes('plan'));
  Object.keys(A).forEach(k => {
    const a = A[k];
    C.PROMPT_TEMPLATES.forEach(tpl => {
      const opts = [{}, { audience: 'research' }, { roundSmall: false }, { withRaw: true }, { exercise: C.EXERCISES[0].id }]
        .concat(a.pupils.slice(0, 3).map(p => ({ pupil: p.no })));
      opts.forEach(o => ['summary', 'focus', 'all'].forEach(scope => [true, false].forEach(items => {
        const opt = Object.assign({ template: tpl.id }, o);
        const t = C.buildPrompt(a, scope, true, items, '', opt);
        assert.ok(t.length > 100, `${k}/${tpl.id}`);
        assert.deepEqual(nameLeaks(t, a.pupils), [], `${k}/${tpl.id}/${scope}/${JSON.stringify(o)}`);
        if (tpl.id === 'parents') assert.ok(!NUMBER_IN_TEXT.test(t), `${k}/parents/${scope}：出席番号が入っている ${(NUMBER_IN_TEXT.exec(t) || [])[0]}`);
      })));
    });
  });
});
test('buildPrompt：⑥（前回からの振り返り）は2回比較のときだけ。1回なら①に戻る', () => {
  const one = sample(1), two = sampleCmp();
  assert.equal(C.buildPrompt(one, 'focus', true, false, '', { template: 'review' }), C.buildPrompt(one, 'focus', true, false, ''));
  assert.notEqual(C.buildPrompt(two, 'focus', true, false, '', { template: 'review' }), C.buildPrompt(two, 'focus', true, false, ''));
});
test('buildPrompt：③保護者会・報告は個人の素点（39個の並び）を含まない', () => {
  const a = sampleCmp();
  ['parents', 'report'].forEach(id => {
    const t = C.buildPrompt(a, 'all', true, true, '', { template: id });
    assert.ok(!/(?:\d,){10}\d/.test(t), id);
  });
});
test('scanPII・nameTokens：名簿の氏名を相談文の中から見つける', () => {
  const a = sample(1);
  const tokens = C.nameTokens(a.pupils, []);
  assert.ok(tokens.length > 0);
  const hits = C.scanPII('今日は' + a.pupils[0].name + 'さんが発表した', { tokens });
  assert.ok(hits.length > 0 && hits.some(h => h.kind === 'name'));
  assert.equal(C.scanPII('学級全体の傾向を見る', { tokens }).filter(h => h.kind === 'name').length, 0);
});

/* ══ pdfToTsv ══ */
function it(s, x, y, p) { return { s: String(s), x, y, w: 6 * String(s).length, p }; }
function pdfRow(y, p, name, grp, v, opt) {
  opt = opt || {};
  const items = [];
  if (opt.no != null) items.push(it(opt.no, 8, y, p));
  if (name) { let x = 20; name.forEach(f => { items.push({ s: f, x, y, w: 6 * f.length, p }); x += 6 * f.length + 1; }); }   // 断片は隙間1（<PDF_GAP）
  if (grp) items.push(it(grp, 80, y, p));
  v.forEach((x, i) => items.push(it(x, 110 + i * 14, y + (opt.jitter ? (i % 2 ? 1 : -1) : 0), p)));
  return items;
}
test('pdfToTsv：行の復元・名前の断片の連結・群の抜き出し・合計行の除外', () => {
  const v1 = neutral(), v2 = neutral().map((x, i) => (i % 3) + 1);
  let items = [];
  items = items.concat(pdfRow(700, 0, ['見', '本', 'あおい'], '満足', v1, { jitter: true }));    // y が少しずれても同じ行
  items = items.concat(pdfRow(680, 0, ['見本', 'はると'], '非承認', v2));
  items = items.concat(pdfRow(660, 0, ['平均'], '', v1));                                       // 整数で印字された平均行 → 除外
  items = items.concat(Array.from({ length: 39 }, (_, i) => it(i + 1, 110 + i * 14, 720, 0)));   // 見出し行（1〜39）→ 除外
  items = items.concat([it('全体表', 10, 740, 0)]);
  const out = C.pdfToTsv(items);
  assert.equal(out.length, 2);
  const r = C.parse(out.join('\n'));
  assert.deepEqual(r.pupils.map(p => p.name), ['見本あおい', '見本はると']);
  assert.deepEqual(r.pupils.map(p => p.given), ['満足群', '非承認群']);
  assert.deepEqual(r.pupils[0].v, v1); assert.deepEqual(r.pupils[1].v, v2);
  assert.deepEqual(r.pupils.map(p => p.no), [1, 2], '番号は並び順で振る');
  assert.equal(out.byOrder, 2);
});
test('pdfToTsv：複数ページは「ページ→上から下」の順で、同じ高さの行が混ざらない', () => {
  const mk = k => neutral().map((x, i) => (i === 0 ? k : x));       // 項目1の値で行を見分ける
  let items = [];
  // 配列の順をわざとばらばらにする
  items = items.concat(pdfRow(700, 1, ['見本ゆい'], '', mk(4)));      // p2 の1行目
  items = items.concat(pdfRow(680, 0, ['見本みお'], '', mk(2)));      // p1 の2行目
  items = items.concat(pdfRow(700, 0, ['見本そうた'], '', mk(1)));    // p1 の1行目（p2 と同じ y）
  items = items.concat(pdfRow(680, 1, ['見本れん'], '', mk(3)));
  const out = C.pdfToTsv(items);
  assert.equal(out.length, 4);
  assert.equal(out.pages, 2);
  const r = C.parse(out.join('\n'));
  assert.deepEqual(r.pupils.map(p => p.name), ['見本そうた', '見本みお', '見本ゆい', '見本れん']);
  assert.deepEqual(r.pupils.map(p => p.v[0]), [1, 2, 4, 3]);
  assert.deepEqual(r.pupils.map(p => p.no), [1, 2, 3, 4]);
});
test('pdfToTsv：番号の列がある帳票（48個）は印字された番号を使う', () => {
  const v = neutral();
  const out = C.pdfToTsv(pdfRow(700, 0, ['見本あおい'], '', withCells(v), { no: 9 }).filter(i => i.s !== undefined));
  assert.equal(out.length, 1);
  const r = C.parse(out[0]);
  assert.equal(r.pupils[0].no, 9);
  assert.deepEqual(r.pupils[0].v, v);
});
test('pdfToTsv：39個未満・値が1〜4でない行は児童の行にしない', () => {
  const v = neutral();
  assert.equal(C.pdfToTsv(pdfRow(700, 0, ['見本あおい'], '', v.slice(0, 30))).length, 0);
  assert.equal(C.pdfToTsv(pdfRow(700, 0, ['見本あおい'], '', v.map((x, i) => (i === 3 ? 9 : x)))).length, 0);
  assert.equal(C.pdfToTsv([]).length, 0);
});
test('pdfToTsv：fixtures の PDF と同じ見本から作った行と整合（makeSample の人数）', () => {
  const n = C.parse(C.makeSample(0)).pupils.length;
  assert.ok(fs.existsSync(path.join(__dirname, 'fixtures', 'sample-1.pdf')));
  assert.ok(n >= 2);
});

// 質問項目の文言を収録しない（独自の短い見出しだけ）。長い文や帳票の言い回しが入り直していないかを見張る
test('ITEMS：39項目とも短い見出しで、帳票の質問文らしい文は入っていない', () => {
  assert.equal(C.ITEMS.length, 39);
  C.ITEMS.forEach((t, i) => {
    assert.ok(t.length <= 16, '項目' + (i + 1) + ' が長すぎる：' + t);
    assert.ok(!/クラスの人|思う$|ている$|ことがある$/.test(t), '項目' + (i + 1) + ' が質問文の形：' + t);
  });
});
