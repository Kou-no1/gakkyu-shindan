/* ══════════════════════════════════════════════
   実践ナビのカード一覧の写しを作る（build-activity-catalog.mjs）

   学級づくり実践ナビ（https://manabitane.jp/activity-portal/）の catalog.js から、
   診断ノートが使う項目だけを抜き出して js/data/activity-catalog.js を作る。
   アプリは実行時に実践ナビへ取りに行かず、この写しだけを使う（送信計器の約束）。

   ── 再生成の手順 ──────────────────────────
   1. 実践ナビのリポジトリ（activity-portal）を最新にする。
      原稿（legacy-*.json・support-content.json）を直したときは、先にそちらで
        node build-catalog.mjs
      を実行して、実践ナビ側の catalog.js を作り直しておく。
   2. このリポジトリの直下で、実践ナビのディレクトリ（または catalog.js）を指定して実行する。
        node tools/build-activity-catalog.mjs ../activity-portal
      指定しないときは 環境変数 ACTIVITY_PORTAL → ../activity-portal の順に探す。
   3. js/data/activity-catalog.js が書き換わる。差分を確かめ、一緒にコミットする。
   4. 続けて js/features/activity-link.js の対応表（項目→カード・エクササイズ→カード）を
      写しと照合する。写しに無い id が対応表にあると、ここで止まる（終了コード1）。
      実践ナビ側で id が変わった・消えたときは、対応表を直してからもう一度実行する。
   照合だけをしたいとき： node tools/build-activity-catalog.mjs --check

   ── 約束 ──────────────────────────────────
   ・ファイルを読むだけで、通信しない。
   ・写すのは id, category, title, catchphrase, duration, grades, groupSize, aims,
     issues, stage, noviceReady, difficulty だけ。手順・声かけ・動画の本文は写さない
     （本文は実践ナビで読む。二重に持つと食い違うため）。
   ・出力は入力が同じなら同じになる（日時を埋め込まない）。
   ══════════════════════════════════════════════ */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT  = path.join(ROOT, 'js', 'data', 'activity-catalog.js');
const LINK = path.join(ROOT, 'js', 'features', 'activity-link.js');
const CORE = path.join(ROOT, 'js', 'core.js');

const SITE = 'https://manabitane.jp/activity-portal/';
const FIELDS = ['id','category','title','catchphrase','duration','grades','groupSize','aims','issues','stage','noviceReady','difficulty'];
// 表示名は実践ナビ app.js の categories に合わせる。新しい種類が増えたらここに足す。
const CATEGORIES = [
  {id:'PA',   label:'PA'},
  {id:'SGE',  label:'SGE'},
  {id:'SST',  label:'SST'},
  {id:'CALM', label:'短い切り替え活動'},
  {id:'TIP',  label:'指導のコツ'}
];
const GRADES = ['低学年','中学年','高学年'];

function fail(msg){ console.error('止めました：' + msg); process.exit(1); }

/* ── 1. 実践ナビの catalog.js を探して読む ── */
function findSource(arg){
  const tries = [];
  if(arg) tries.push(path.resolve(process.cwd(), arg));
  if(process.env.ACTIVITY_PORTAL) tries.push(path.resolve(process.cwd(), process.env.ACTIVITY_PORTAL));
  tries.push(path.resolve(ROOT, '..', 'activity-portal'));
  for(const t of tries){
    const file = fs.existsSync(t) && fs.statSync(t).isDirectory() ? path.join(t, 'catalog.js') : t;
    if(fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }
  fail('実践ナビの catalog.js が見つかりません。探した場所：\n  ' + tries.join('\n  ')
     + '\n使い方：node tools/build-activity-catalog.mjs <実践ナビのディレクトリ または catalog.js>');
}

function readCatalog(file){
  const text = fs.readFileSync(file, 'utf8');
  // catalog.js は JSON.stringify の出力なので、まずコードを実行せずに JSON として読む。
  const m = text.match(/MANABITANE_CATALOG\s*=\s*/);
  if(m){
    const body = text.slice(m.index + m[0].length).replace(/;\s*$/, '');
    try { return JSON.parse(body); } catch(e) { /* 書式が変わったときだけ下で評価する */ }
  }
  const box = { window:{} };
  vm.createContext(box);
  vm.runInContext(text, box, { filename:file, timeout:2000 });
  if(!box.window.MANABITANE_CATALOG) fail(file + ' に window.MANABITANE_CATALOG がありません。');
  return JSON.parse(JSON.stringify(box.window.MANABITANE_CATALOG));
}

/* 取得元のコミット（catalog.js を最後に変えたもの）。git が無ければ null。 */
function gitInfo(file){
  try {
    const out = execFileSync('git', ['-C', path.dirname(file), 'log', '-1', '--format=%h%x09%cs', '--', path.basename(file)],
                             { encoding:'utf8', stdio:['ignore','pipe','ignore'] }).trim();
    if(!out) return { commit:null, commitDate:null };
    const [commit, commitDate] = out.split('\t');
    return { commit, commitDate };
  } catch(e) { return { commit:null, commitDate:null }; }
}

/* ── 2. 必要な項目だけを抜き出して検める ── */
function pick(item){
  const o = {};
  for(const k of FIELDS){
    const v = item[k];
    if(k === 'noviceReady') o[k] = (v === true || v === false) ? v : null;   // null＝実践ナビ側で未設定
    else if(Array.isArray(v)) o[k] = v.filter(x => typeof x === 'string');
    else o[k] = (v === undefined ? null : v);
  }
  return o;
}

function validate(list){
  const errs = [];
  const ids = new Set();
  const cats = new Set(CATEGORIES.map(c => c.id));
  for(const a of list){
    const where = a.id || '(id なし)';
    if(typeof a.id !== 'string' || !/^[a-z]+[0-9]+$/.test(a.id)) errs.push(where + '：id の形が想定外（英小文字＋数字）');
    if(ids.has(a.id)) errs.push(where + '：id が重複'); ids.add(a.id);
    if(!cats.has(a.category)) errs.push(where + '：種類 ' + a.category + ' の表示名が CATEGORIES に無い');
    if(typeof a.title !== 'string' || !a.title.trim()) errs.push(where + '：title が空');
    if(!(Number(a.duration) > 0)) errs.push(where + '：duration が正の数でない');
    if(!a.grades.length || a.grades.some(g => !GRADES.includes(g))) errs.push(where + '：grades が低学年・中学年・高学年の範囲外');
    if(!['now','routine','grow'].includes(a.stage)) errs.push(where + '：stage が想定外');
  }
  if(errs.length) fail('写しの検査で問題が見つかりました。\n  ' + errs.join('\n  '));
}

/* ── 3. 書き出す（1カード1行。差分が読みやすいように） ── */
function render(data){
  const head = [
    '/* 実践ナビ（学級づくり実践ナビ）のカード一覧の写し ── 生成物。手で直さない。',
    '   取得元：' + data.source.url + '（実践ナビのリポジトリの catalog.js）',
    '   版　　：catalog version ' + data.source.catalogVersion
      + (data.source.commit ? '／commit ' + data.source.commit + '（' + data.source.commitDate + '）' : ''),
    '   再生成：node tools/build-activity-catalog.mjs <実践ナビのディレクトリ>（手順はスクリプトの先頭）',
    '   実行時に通信して取りに行かない（送信計器の約束を守るため）。',
    '   noviceReady は実践ナビの値。null は未設定（短い切り替え活動・指導のコツ）。 */'
  ].join('\n');
  const meta = Object.assign({}, data);
  delete meta.activities;
  let body = JSON.stringify(meta, null, 2);
  body = body.slice(0, -2) + ',\n  "activities": [\n'
       + data.activities.map(a => '    ' + JSON.stringify(a)).join(',\n')
       + '\n  ]\n}';
  return head + '\nwindow.GS_ACTIVITY_CATALOG = ' + body + ';\n';
}

/* ── 4. 対応表（activity-link.js）を写しと照合する ──
   activity-link.js を、画面の無い箱の中で読み込み、GS.activityLink.check() の結果を見る。 */
function checkLinkTable(data){
  const logs = [];
  const box = { console:{ log(){}, info(){}, warn:(...a)=>logs.push(a.join(' ')), error:(...a)=>logs.push(a.join(' ')) } };
  box.window = box;
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(CORE, 'utf8'), box, { filename:CORE });
  const core = box.GSCore;
  const GS = Object.assign({}, core, { core, on(){ return function(){}; }, off(){}, emit(){} });
  box.GS = GS;
  box.GS_ACTIVITY_CATALOG = JSON.parse(JSON.stringify(data));
  vm.runInContext(fs.readFileSync(LINK, 'utf8'), box, { filename:LINK });
  if(!GS.activityLink || typeof GS.activityLink.check !== 'function') fail('activity-link.js が GS.activityLink.check を公開していません。');
  const r = GS.activityLink.check();
  if(r.unknownExercises.length) console.log('注意：対応表にあるが core.js の EXERCISES に無いエクササイズ：' + r.unknownExercises.join(', '));
  if(r.unlinkedExercises.length) console.log('参考：実践ナビに対応するカードが無いエクササイズ：' + r.unlinkedExercises.join(', '));
  if(r.itemsWithoutCard.length) console.log('参考：実践ナビに対応するカードが無い項目：' + r.itemsWithoutCard.join(', '));
  console.log('対応表：項目 ' + r.itemCount + '件・エクササイズ ' + r.exerciseCount + '件・段階の目安 ' + r.levelCount + '件を照合。');
  if(r.missing.length) fail('対応表にあるが写しに無いカード id：' + r.missing.join(', ') + '\njs/features/activity-link.js の対応表を直してください。');
  if(logs.length) console.log(logs.join('\n'));
}

/* ── 実行 ── */
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
if(checkOnly){
  const box = { window:{} };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(OUT, 'utf8'), box, { filename:OUT });
  if(!box.window.GS_ACTIVITY_CATALOG) fail(path.relative(ROOT, OUT) + ' がまだ作られていません。');
  checkLinkTable(box.window.GS_ACTIVITY_CATALOG);
  console.log('照合を終えました。');
} else {
  const src = findSource(args.find(a => !a.startsWith('--')));
  const cat = readCatalog(src);
  if(!cat || !Array.isArray(cat.activities)) fail(src + ' に activities の配列がありません。');
  const activities = cat.activities.map(pick);
  validate(activities);
  const git = gitInfo(src);
  const data = {
    source: {
      name: '学級づくり実践ナビ',
      url: SITE,
      file: 'activity-portal/catalog.js',
      catalogVersion: cat.version == null ? null : cat.version,
      commit: git.commit,
      commitDate: git.commitDate
    },
    version: String(cat.version == null ? '?' : cat.version) + (git.commit ? '-' + git.commit : ''),
    count: activities.length,
    categories: CATEGORIES,
    issues: (cat.issues || []).map(x => ({ id:x.id, label:x.label })),     // 絵文字は写さない
    stages: (cat.stages || []).map(x => ({ id:x.id, label:x.label })),
    activities
  };
  fs.writeFileSync(OUT, render(data));
  console.log(path.relative(ROOT, OUT) + ' を書き出しました（' + activities.length + '件、版 ' + data.version + '）。取得元：' + src);
  checkLinkTable(data);
}
