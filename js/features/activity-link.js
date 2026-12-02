/* ══════════════════════════════════════════════
   実践ナビ連携（activity-link.js）
   診断の結果から、同じ作者のサイト「学級づくり実践ナビ」
   （https://manabitane.jp/activity-portal/）の実践カードへつなぐ。

   ・差し込み先：#ft-activity（推薦パネル）と、STEP 03 の各エクササイズ [data-ex] の末尾（リンク）。
   ・本体とは window.GS だけでやり取りする（README「機能の足し方」）。
   ・カードの一覧は js/data/activity-catalog.js の写し（window.GS_ACTIVITY_CATALOG）。通信しない。
   ・外へのリンクは、押したときだけ開く <a target="_blank" rel="noopener noreferrer">。
     URL に載せるのは ?id=カードID だけ。学級のデータ・氏名・出席番号は載せない。
   ・保存しない。学年の絞り込みも、この画面を開いている間だけ覚えている。
   ・公開するもの
       GS.activityPicks(a)  推薦するカードの一覧 [{id,title,category,url,reason}]（相談文などから使う）
       GS.activityLink      対応表・判定・照合（tools/build-activity-catalog.mjs が照合に使う）
   ══════════════════════════════════════════════ */
(function(){
'use strict';
var GS = window.GS;
if(!GS) return;

var BASE  = 'https://manabitane.jp/activity-portal/';
var ARROW = '↗︎';            // ↗（絵文字で出ないよう、文字表示の指定を付ける）
var LIMIT = 3;                         // 種類ごとに前に出す枚数（残りは「ほかの候補」に畳む）

/* ── 項目の短い呼び名（理由の欄で使う。正式な文言は core.js の ITEMS） ── */
var ITEM_SHORT = [null,
  '声をかけてくれる・親切',          // 1
  'いい人だと思う友達がいる',        // 2
  '仲間だと思われている',            // 3
  'できると嬉しい',                  // 4
  '授業で意見を言うのが好き',        // 5
  '勉強がわかるよう努力',            // 6
  '明るく楽しい学級',                // 7
  '仲良く協力し合う',                // 8
  'まとまって取り組む',              // 9
  '係などで認められている',          // 10
  '失敗を励ましてくれる',            // 11
  '気持ちをわかってくれる人がいる',  // 12
  '協力・応援してくれる',            // 13
  '活動に取り組む人が多い',          // 14
  '発表を冷やかさず聞く',            // 15
  '嫌なことをされて辛い',            // 16
  '暴力を受けて辛い',                // 17
  'ばかにされて教室にいたくない',    // 18
  '休み時間に一人ぼっち',            // 19
  'グループづくりで残る',            // 20
  '無視されている',                  // 21
  'SNSで嫌な内容を載せられる',       // 22
  'SNSのグループから外される',       // 23
  '気持ちを考えて話す',              // 24
  '「ごめんなさい」と言う',          // 25
  '話を最後まで聞く',                // 26
  'みんなで決めたことに従う',        // 27
  '友達の失敗を許す',                // 28
  '「上手だね」とほめる',            // 29
  '約束を守る',                      // 30
  '頼むとき相手のことを考える',      // 31
  'みんなと同じくらい話す',          // 32
  'みんなのためになることをする',    // 33
  '楽しんでいる友達を盛り上げる',    // 34
  '嬉しいとき身振りで表す',          // 35
  '自分の考えで行動する',            // 36
  '自分から遊びに誘う',              // 37
  '係で意見を言う',                  // 38
  '遊びの中心になって意見を出す'     // 39
];

/* ══ 1. Q-U の項目 → 実践ナビのカード ══════════════════
   カードの中身（ねらい・手順・配慮・参加の方法）を読んで決めた。各項目の中では左ほど直接効くもの。
   身体接触や深い自己開示を伴うカード（実践ナビで noviceReady:false）は、各項目の末尾に置く。
   合うカードが無い項目は空にして、画面に「実践ナビに対応するカードなし」と正直に出す。 */
var ITEM_CARDS = {
  // ── 友達関係（1〜3）
  1:  ['sst02','sst04'],                          // 親切にされる … 声のかけ方を全員で練習（sst02）。「入れる側」の受け入れ方も同じ重みで練習する（sst04）
  2:  ['sge09','sge02','sge04'],                  // いい人だと思う友達 … 共通点さがし・質問・話題カードで、ふだん話さない相手を知る
  3:  ['sge09','sge05','sge01','sge06'],          // 仲間だと思われている … 「同じだね」でつながる／全員に注目が集まる／よさを受け取る（sge01・sge06 は開示あり）
  // ── 学習意欲（4〜6）… 授業の見通しと、できた行動の返し方（TIP中心）
  4:  ['tip08','tip01'],                          // できると嬉しい … できた行動を具体的に返す／指示を一度に一つにして成功させる
  5:  ['sge03','tip10','sst03'],                  // 意見を言うのが好き … 正解のない二択で発言の敷居を下げる／話す順番を見える形に／聞き手を育てる
  6:  ['tip01','tip09','calm05'],                 // 勉強がわかるよう努力 … 指示を一つに・始まる前の予告・最初の用意を一つに（取りかかりを助ける）
  // ── 学級の雰囲気（7〜9）… 協力のPAと、まとまりを支える手順
  7:  ['pa09','pa01','pa04'],                     // 明るく楽しい … 失敗も笑って終われる短いPA（pa09）、協力の成功体験（pa01）。pa04 は身体接触あり
  8:  ['pa01','pa02','pa08','pa06','pa10'],       // 協力し合う … 全員の力が要る協同課題。pa06・pa10 は身体接触あり
  9:  ['pa03','pa02','tip03','calm04','tip02'],   // まとまって取り組む … 学級の目標を形にする（pa03）、全員でつなぐ（pa02）、切り替えの手順と合図をそろえる
  // ── 承認（10〜15）
  10: ['sge01','tip08','sge06'],                  // 認められている … よさを具体的に書いて渡す（sge01）、教師が行動を具体的に認める（tip08）。sge06 は深い開示
  11: ['sst02','tip08','sge01'],                  // 失敗を励ましてくれる … あたたかい言葉かけ（core の y1 と同じねらい）
  12: ['sst10','sst03','calm09'],                 // 気持ちをわかってくれる … 気持ちを想像して本人に確かめる／聞き方／教師に個別に伝えられる場（calm09）
  13: ['pa02','pa01','sst07','pa05','pa06','pa10'],// 協力・応援してくれる … 協同課題と、助けを頼む練習（sst07）。pa05・pa06・pa10 は初任者だけでは行わない
  14: ['pa08','pa01','pa03'],                     // 活動に取り組む人が多い … まずやってみる協同課題（pa08）、全員でつくる学級の目標（pa03）
  15: ['sst03','sge03','tip10'],                  // 発表を冷やかさず聞く … 聞き方の練習／少数派を大事にする二択／話す順番を見える形に
  // ── 被侵害（16〜21）… 学級全体で行う予防の手立て。個別の訴えへの対応（校内の組織）に代わるものではない
  16: ['sst02','sst09','tip10','calm09'],         // 嫌なことをされて辛い … 言葉の基準をそろえる／わたしメッセージで伝える／話す順番／教師に個別に伝える経路
  17: ['sst06','sst05','sge10'],                  // 暴力を受けて辛い … 手が出る前に距離を取る（core の y4 と同じねらい）／関係の修復の型／気持ちの温度計
  18: ['sst02','sst09','calm09'],                 // ばかにされて教室にいたくない … 言葉の基準をそろえる／わたしメッセージ／個別に伝える経路
  19: ['sst04','sge09','sge02'],                  // 休み時間に一人ぼっち … 仲間への入り方と受け入れ方（sst04）、共通点・質問で話す相手を増やす
  20: ['sst04','sge09','sge02'],                  // グループづくりで残る … 同上。あわせて班の決め方を変える（STEP 03 の施策）
  21: ['sst04','sst02','calm09'],                 // 無視されている … 「入れる側」の練習／あたたかい言葉／個別に伝える経路
  // ── ネットいじめ（22・23）… 実践ナビに対応するカードなし。校内の組織で扱う
  22: [],
  23: [],
  // ── 配慮のスキル（24〜31）
  24: ['sst10','sst02'],                          // 気持ちを考えて話す … 表情や様子から気持ちを想像し、本人に確かめる
  25: ['sst05'],                                  // 「ごめんなさい」と言う … 謝り方の型（何をしたか→謝る→これからどうするか）
  26: ['sst03','tip10'],                          // 話を最後まで聞く … 聞き方の練習／待つ・伝える・聞くの順番
  27: ['sst08','pa03','tip02'],                   // みんなで決めたことに従う … 決め方を学ぶ（sst08）、学級の約束を形にする（pa03）、合図の意味を平時に練習
  28: ['sst02','sst10'],                          // 友達の失敗を許す … 失敗した友達への声かけ（core の y1 と同じねらい）
  29: ['sst02','sge01'],                          // 「上手だね」とほめる … あたたかい言葉／よいところを具体的に書いて伝える
  30: [],                                         // 約束を守る … 直接扱うカードなし
  31: ['sst07'],                                  // 頼むとき相手のことを考える … 相手の様子を見る→理由を言う→お願いする の型
  // ── 関わりのスキル（32〜39）
  32: ['sge04','sge07','tip10'],                  // みんなと同じくらい話す … 一人ずつ順番に話す（時間を区切る）／話す順番を見える形に
  33: [],                                         // みんなのためになることをする … 直接扱うカードなし
  34: ['pa09','sge07'],                           // 楽しんでいる友達を盛り上げる … 失敗も笑って終われる短いPA／気楽に話せるSGE
  35: ['sge10','sst10'],                          // 嬉しいとき身振りで表す … 気持ちを数字や色で表す／表情と気持ちの結びつきを知る
  36: ['sge03','sst01'],                          // 自分の考えで行動する … 少数派でもよい二択（core の x4 と同じ）／断り方
  37: ['sst04','sst01'],                          // 自分から遊びに誘う … 誘い方・入り方と断り方をセットで（core の y2 と同じ）
  38: ['sst08','sst07'],                          // 係で意見を言う … 話し合いのルール／頼み方（core の y6 と同じねらい）
  39: ['sst08','sst04']                           // 遊びの中心になって意見を出す … 全員が話して決める型／誘い方
};

/* ══ 2. カードの段階と自己開示 ═════════════════════════
   core.js の EXERCISES と同じ物差しで、カードの手順を読んで決めた。
     stage … 実施できる最低の段階（1:混沌 2:小集団 3:中集団 4:全体集団）
     open  … 自己開示の深さ（0:なし 1:浅い 2:中 3:深い）。身体接触と信頼が前提のPAも 2 とする。
   同じ活動のエクササイズ（3. の表や x.portal で near でないもの）があるときは、その値より緩くしない。
   ここに無いカードは種類ごとの既定値を使う。 */
var CARD_LEVEL = {
  pa01:{stage:1, open:0},   // ヘリウムリング … 指で棒を支える協同課題
  pa02:{stage:1, open:0},   // パイプライン … 道具で球をつなぐ協同課題
  pa03:{stage:1, open:1},   // ビーイング … 学級として大切にしたい言葉を書く。個人の体験は書かない
  pa04:{stage:3, open:2},   // エブリバディアップ … 手首を握って立つ（実践ナビ：初任者だけでは行わない）
  pa05:{stage:3, open:2},   // ブラインドスクエア … 目隠しと安全管理（同上）
  pa06:{stage:3, open:2},   // 人間知恵の輪 … 手をつなぎ続ける（同上）
  pa07:{stage:4, open:3},   // トラストフォール … どんな場合も推薦しない（BLOCK）
  pa08:{stage:1, open:0},   // マシュマロチャレンジ … 材料で塔を作る（core の x1 に近い）
  pa09:{stage:1, open:0},   // キャッチ … 指先の短いゲーム。接触が不安なら手の開閉に替えられる
  pa10:{stage:3, open:2},   // ジャイアントシート … 密集と身体接触（実践ナビ：初任者だけでは行わない）
  sge01:{stage:3, open:2},  // いいとこ探し … よさを書いて渡す（core の x6 いいとこ四面鏡と同じ）
  sge02:{stage:1, open:1},  // 質問ジャンケン … 軽い質問。パスあり
  sge03:{stage:1, open:1},  // 二者択一（core の x4 と同じ）
  sge04:{stage:1, open:1},  // アドジャン（core の x3 と同じ）
  sge05:{stage:1, open:1},  // 私は誰でしょう … 自分の特徴を書き、全員の前で当てられる
  sge06:{stage:3, open:2},  // ホットシート … 一人が主役になり言葉を受け取る（実践ナビ：初任者だけでは行わない）
  sge07:{stage:1, open:1},  // サイコロトーキング … 軽いテーマで30秒
  sge08:{stage:4, open:3},  // 寄せ書きシート … 全員が全員に書く（core の x9 別れの花束と同じ）
  sge09:{stage:2, open:1},  // X（エックス）を探せ … 共通点さがし（core の x5 と同じ）
  sge10:{stage:1, open:1},  // 気持ちの温度計 … 数字を書く。理由と数字の公開は任意
  sst01:{stage:1, open:0},  // 上手な断り方（core の y2 と同じ型）
  sst02:{stage:1, open:0},  // あたたかい言葉かけ（core の y1 と同じ）
  sst03:{stage:1, open:0},  // 聞き方名人
  sst04:{stage:1, open:0},  // 仲間の入り方（core の y2 と同じ）
  sst05:{stage:1, open:0},  // あやまり方 … 架空の場面で練習する
  sst06:{stage:1, open:1},  // いかりのコントロール（core の y4 と同じ）
  sst07:{stage:1, open:0},  // たのみ方 … 小さな依頼から
  sst08:{stage:2, open:1},  // 話し合いのルール … 班で意見を出して決める
  sst09:{stage:1, open:1},  // 気持ちの伝え方（アイメッセージ）… 自分の気持ちを言葉にする
  sst10:{stage:1, open:0}   // 見えない気持ちを読む … 写真やイラストを使う
};
var LEVEL_DEFAULT = { PA:{stage:2, open:0}, SGE:{stage:2, open:1}, SST:{stage:1, open:0}, CALM:{stage:1, open:0}, TIP:{stage:1, open:0} };
// どんな場合も推薦しない（見送りの一覧にも出さない）
var BLOCK = { pa07:true };

/* ══ 3. エクササイズ（core.js の EXERCISES）→ 実践ナビのカード ══════════
   x.portal（エクササイズ担当が各要素に付ける配列）があればそれを優先し、無ければこの表を使う。
   near:true は「同じ活動ではないが近い」。リンクに「近い活動」と添える。合うものが無ければ空。
   どちらにも無い新しいエクササイズは、名前がカード名と一致したときだけつなぐ（4. の byName）。 */
var EX_CARDS = {
  x1: [{id:'pa08', near:true}],              // ペーパータワー ≒ マシュマロチャレンジ（材料で高さを目指す協同課題）
  x2: [],                                    // 言葉なしバースデーライン … 実践ナビに同じ活動なし
  x3: ['sge04'],                             // アドジャン
  x4: ['sge03'],                             // 二者択一
  x5: ['sge09'],                             // 共通点さがし ＝ X（エックス）を探せ
  x6: ['sge01'],                             // いいとこ四面鏡 ＝ いいとこ探し（班の全員が全員に書く）
  x7: [],                                    // トラストウォーク … 近いのは pa05 だが、目隠しと安全管理が要る別の活動なので付けない
  x8: [{id:'sst08', near:true}],             // コンセンサス ≒ 話し合いのルール（多数決に頼らず決める）
  x9: ['sge08'],                             // 別れの花束 ＝ 寄せ書きシート
  y1: ['sst02'],                             // あたたかい言葉かけ
  y2: ['sst04','sst01'],                     // 仲間への入り方・誘い方 ＝ 仲間の入り方／断り方 ＝ 上手な断り方
  y3: [{id:'sst02', near:true}],             // あたたかい言葉とチクチク言葉 ≒ あたたかい言葉かけ（実践ナビ版は冷たい言葉を言い合わせない）
  y4: ['sst06', {id:'sge10', near:true}],    // 怒りの温度計 ＝ いかりのコントロール／気持ちの温度計（温度計で表す点が同じ）
  y5: [{id:'sst07', near:true}],             // 「わからない」の言い方 ≒ たのみ方（助けを求める言い方）
  y6: [{id:'sst07', near:true}, {id:'sst08', near:true}]  // 係での意見の言い方・頼み方 ≒ たのみ方／話し合いのルール
};

var CAT_ORDER = ['SST','SGE','PA','CALM','TIP'];          // 同点のときの並び
var CAT_HARD  = ['CALM','TIP','SST','PA','SGE'];          // hard のとき：切り替え活動と指導のコツを前に
var CAT_DESC  = { PA:'体を使って協力する課題', SGE:'関係をつくる交流', SST:'行動の型を練習する',
                  CALM:'1分ほどで次の活動へ移る', TIP:'教師の手立て' };
var GRADES = ['低学年','中学年','高学年'];

/* ══ 4. 下ごしらえ ══ */
var esc = GS.esc || function(s){ return String(s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
var _cat = null;
function catalog(){
  var c = window.GS_ACTIVITY_CATALOG;
  if(!c || !c.activities || !c.activities.length) return null;
  if(_cat && _cat.src === c) return _cat;
  var byId = {}, label = {};
  c.activities.forEach(function(x){ if(x && typeof x.id==='string') byId[x.id] = x; });
  (c.categories||[]).forEach(function(k){ label[k.id] = k.label; });
  _cat = { src:c, byId:byId, label:label, list:c.activities };
  return _cat;
}
function catLabel(id){ var c = catalog(); return (c && c.label[id]) || id; }
function cardUrl(id){
  if(!/^[a-z]+[0-9]+$/.test(String(id))) return BASE;      // 写しの id 以外は載せない
  return BASE + '?id=' + encodeURIComponent(id);
}
function exList(){
  var l = GS.EXERCISES || (GS.core && GS.core.EXERCISES) || [];
  return Array.isArray(l) ? l : [];
}
function exById(id){ var l = exList(); for(var i=0;i<l.length;i++) if(l[i] && l[i].id===id) return l[i]; return null; }
function entry(e){ return typeof e==='string' ? {id:e, near:false} : {id:e && e.id, near:!!(e && e.near)}; }
function count(a, no){
  if(typeof a.fc==='function') return a.fc(no) || 0;
  var f = (a.flags||[])[no-1]; return (f && f.count) || 0;
}
function safeRx(a){
  try { return GS.prescribe(a); }
  catch(e){ return { lv:1, hard:true, soft:false, maxOpen:1, reasons:[], fit:[], held:[] }; }   // 判定できないときは慎重な側へ
}
function normName(s){ return String(s||'').normalize('NFKC').replace(/[\s・、。,.「」『』（）()〈〉【】\-ー―]/g,''); }

/* 名前でつなぐ（表にも x.portal にも無い、新しいエクササイズのため） */
function byName(x){
  var c = catalog(); if(!c || !x || !x.name) return [];
  var n = normName(x.name), out = [];
  c.list.forEach(function(card){
    if(BLOCK[card.id]) return;
    var t = normName(card.title);
    if(t.length < 3) return;
    if(n === t) out.push({id:card.id, near:false});
    else if(t.length >= 4 && n.indexOf(t) === 0) out.push({id:card.id, near:true});
  });
  return out.slice(0,2);
}

/* エクササイズ名がカード名と同じ（括弧書きの補足は除く）か */
function sameName(x, card){
  var n = normName(x && x.name), t = normName(card && card.title);
  return t.length >= 3 && (n === t || (t.length >= 4 && n.indexOf(t) === 0));
}

/* エクササイズ → カード [{card, near}]（x.portal 優先 → 表 → 名前）
   x.portal の id は、この表に同じ対応があればその near を使い、無ければ名前が同じときだけ「同じ活動」とする。 */
function exerciseCards(exId){
  var c = catalog(); if(!c) return [];
  var x = exById(exId), own = (EX_CARDS[exId]||[]).map(entry), list;
  if(x && Array.isArray(x.portal)){
    list = x.portal.map(entry).map(function(e){
      var mine = own.filter(function(o){ return o.id===e.id; })[0];
      return { id:e.id, near: e.near || (mine ? mine.near : !sameName(x, c.byId[e.id])) };
    });
  } else if(EX_CARDS.hasOwnProperty(exId)) list = own;
  else list = byName(x);
  var seen = {};
  return list.filter(function(e){
    if(!e.id || seen[e.id] || !c.byId[e.id]) return false;
    seen[e.id] = true; return true;
  }).map(function(e){ return { card:c.byId[e.id], near:e.near }; });
}

/* カードの段階と開示（同じ活動のエクササイズより緩くしない） */
function levelOf(card){
  var base = CARD_LEVEL[card.id] || LEVEL_DEFAULT[card.category] || {stage:2, open:1};
  var lv = { stage:base.stage, open:base.open };
  exList().forEach(function(x){
    if(!x || !x.id) return;
    exerciseCards(x.id).forEach(function(l){
      if(l.card.id!==card.id || l.near) return;
      if(typeof x.stage==='number') lv.stage = Math.max(lv.stage, x.stage);
      if(typeof x.open==='number')  lv.open  = Math.max(lv.open,  x.open);
    });
  });
  return lv;
}

/* ══ 5. 安全の門 ─────────────────────────────
   core の prescribe(a) が返す {lv, hard, soft, maxOpen} をそのまま使う。
   ・pa07 トラストフォールは、どんな場合も推薦しない。
   ・hard のとき、実践ナビで noviceReady:false のカードは見送る。
   ・段階が届かない／自己開示が上限を超えるカードは見送る（STEP 03 と同じ基準）。
   ・soft で開示2以上、または noviceReady:false のカードには「慎重に」を付ける。 */
function judge(card, rx){
  if(!card || BLOCK[card.id]) return { ok:false, block:true, why:[], careful:false };
  var lv = levelOf(card), why = [];
  if(rx.hard && card.noviceReady===false) why.push('身体接触や深い自己開示を伴い、実践ナビでも初任者だけでの実施をすすめていない');
  if(lv.stage > rx.lv) why.push('学級の段階がこの活動の前提に届いていない');
  if(lv.open > rx.maxOpen) why.push('自己開示の深さが、この学級の上限（レベル'+rx.maxOpen+'）を超える');
  return { ok:!why.length, block:false, why:why, lv:lv,
           careful: (rx.soft && lv.open>=2) || (!rx.hard && card.noviceReady===false) };
}

/* ══ 6. 推薦を組み立てる（画面に触れない） ══════════════
   該当者が th 名以上の項目から、該当人数の多い順にカードを集める。
   並びは〈いちばん多い項目の人数 → 項目の中での順位 → 該当の合計〉。 */
function threshold(a){ return a.n >= 10 ? 2 : 1; }
function gradeText(gs){
  gs = (gs||[]).filter(function(g){ return GRADES.indexOf(g)>=0; });
  if(gs.length===3) return '全学年';
  if(gs.length===2) return gs.map(function(g){ return g.charAt(0); }).join('・')+'学年';
  return gs.join('');
}
function durText(v){
  var s = Math.round(Number(v)*60);
  if(!(s>0)) return '';
  return s<60 ? s+'秒' : (s%60 ? Math.floor(s/60)+'分'+(s%60)+'秒' : (s/60)+'分');
}
function reasonText(hits){
  var top = hits.slice(0,3).map(function(h){ return '項目'+h.no+'「'+ITEM_SHORT[h.no]+'」'+h.count+'名'; }).join('、');
  return '該当：'+top+(hits.length>3 ? ' ほか'+(hits.length-3)+'項目' : '');
}
function cmpCard(p, q){
  return (q.best.count-p.best.count) || (p.best.rank-q.best.rank) || (q.sum-p.sum) || (p.best.no-q.best.no)
      || ((p.card.difficulty||1)-(q.card.difficulty||1)) || ((p.card.duration||0)-(q.card.duration||0));
}

function plan(a, grade){
  var c = catalog();
  if(!c || !a || !a.n) return null;
  var rx = safeRx(a), th = threshold(a);

  // STEP 03 で使えるエクササイズと、同じ（近い）カード
  var rel = {};
  (rx.fit||[]).forEach(function(r){
    exerciseCards(r.x.id).forEach(function(l){ (rel[l.card.id] = rel[l.card.id] || []).push({x:r.x, near:l.near}); });
  });

  var cand = {}, none = [];
  for(var no=1; no<=39; no++){
    var cnt = count(a, no);
    var ids = (ITEM_CARDS[no]||[]).filter(function(id){ return c.byId[id]; });
    if(!ids.length){
      if(cnt >= ((no===22||no===23) ? 1 : th)) none.push({no:no, count:cnt});   // ネットいじめは1名でも示す
      continue;
    }
    if(cnt < th) continue;
    ids.forEach(function(id, k){
      var r = cand[id] || (cand[id] = { card:c.byId[id], hits:[], sum:0 });
      r.hits.push({no:no, count:cnt, rank:k}); r.sum += cnt;
    });
  }

  // カードの無い項目は、STEP 03 で使えるエクササイズが対応していればその名前を添える
  none.forEach(function(n){
    n.ex = (rx.fit||[]).filter(function(r){ return (r.x.targets||[]).indexOf(n.no)>=0; })
                       .slice(0,2).map(function(r){ return r.x.name; });
  });

  var fit = [], held = [];
  Object.keys(cand).forEach(function(id){
    var r = cand[id], j = judge(r.card, rx);
    if(j.block) return;
    r.hits.sort(function(p,q){ return (q.count-p.count) || (p.rank-q.rank) || (p.no-q.no); });
    r.best = r.hits[0];
    r.reason = reasonText(r.hits);
    r.why = j.why; r.careful = j.careful;
    r.rel = rel[id] || [];
    r.harm = r.hits.some(function(h){ return h.no>=16 && h.no<=21; });
    (j.ok ? fit : held).push(r);
  });
  fit.sort(cmpCard); held.sort(cmpCard);

  var shown = grade ? fit.filter(function(r){ return (r.card.grades||[]).indexOf(grade)>=0; }) : fit;
  var groups = [];
  CAT_ORDER.concat(Object.keys(c.label).filter(function(k){ return CAT_ORDER.indexOf(k)<0; })).forEach(function(k){
    var cards = shown.filter(function(r){ return r.card.category===k; });
    // 前に出すのは、実践ナビで初任者だけでも行えるカードだけ。身体接触などを伴うものは「ほかの候補」に畳む
    var front = cards.filter(function(r){ return r.card.noviceReady!==false; }).slice(0, LIMIT);
    var rest  = cards.filter(function(r){ return front.indexOf(r)<0; });
    if(cards.length) groups.push({ id:k, label:catLabel(k), desc:CAT_DESC[k]||'', cards:front.concat(rest),
                                   top:front, more:rest });
  });
  if(rx.hard){
    groups.sort(function(p,q){ return CAT_HARD.indexOf(p.id)-CAT_HARD.indexOf(q.id); });
  } else {
    groups.sort(function(p,q){ return cmpCard(p.cards[0], q.cards[0]) || (CAT_ORDER.indexOf(p.id)-CAT_ORDER.indexOf(q.id)); });
  }
  return { rx:rx, th:th, groups:groups, fit:fit, held:held, none:none, grade:grade||'',
           shownCount: groups.reduce(function(s,g){ return s+g.top.length; },0),
           moreCount:  groups.reduce(function(s,g){ return s+g.more.length; },0) };
}

/* ══ 7. 公開：GS.activityPicks(a) ══════════════════════
   推薦するカード（パネルで前に出しているもの）を、表示順に返す。見送り・pa07 は含まない。
   reason には項目番号と人数だけを入れる（氏名・出席番号は入れない）。
   careful:true は「慎重に」（組み合わせを教師が決める／経験のある先生と行う）が付くもの。
   opts.all:true で「ほかの候補」も含めた全件、opts.grade:'高学年' などで学年を絞る。 */
function activityPicks(a, opts){
  opts = opts || {};
  var p; try { p = plan(a || GS.analysis, opts.grade || ''); } catch(e){ return []; }
  if(!p) return [];
  var out = [];
  p.groups.forEach(function(g){
    (opts.all ? g.cards : g.top).forEach(function(r){
      out.push({ id:r.card.id, title:r.card.title, category:r.card.category, url:cardUrl(r.card.id), reason:r.reason,
                 careful:!!r.careful });
    });
  });
  return out;
}

/* ══ 8. 描く：STEP 03 のエクササイズにリンクを差し込む ══ */
function linkHTML(card, text){
  return '<a href="'+esc(cardUrl(card.id))+'" target="_blank" rel="noopener noreferrer">'+text
    +'<span class="an-ext" aria-hidden="true">'+ARROW+'</span><span class="an-sr">（実践ナビ・新しいタブで開く）</span></a>';
}
function exLinkHTML(exId, rx){
  var ok = exerciseCards(exId).filter(function(l){ return judge(l.card, rx).ok; });
  if(!ok.length) return '';
  return '<div class="an-exlink">' + ok.map(function(l){
    var j = judge(l.card, rx);
    return '<p class="an-exrow">'
      + (l.near ? '<span class="an-tag">近い活動</span>' : '')
      + (j.careful ? '<span class="an-tag an-care">慎重に</span>' : '')
      + linkHTML(l.card, '実践ナビ「'+esc(l.card.title)+'」で手順と声かけを見る') + '</p>';
  }).join('') + '</div>';
}
function hasOwnLink(el){
  for(var i=0;i<el.children.length;i++) if(el.children[i].classList.contains('an-exlink')) return true;
  return false;
}
function renderExLinks(a){
  if(typeof document==='undefined' || !a) return;
  var root = document.getElementById('planOut') || document;
  var rx = null;
  Array.prototype.forEach.call(root.querySelectorAll('[data-ex]'), function(el){
    if(hasOwnLink(el)) return;                    // 描き直されていなければ、そのまま
    rx = rx || safeRx(a);
    var html = exLinkHTML(el.getAttribute('data-ex'), rx);
    if(html) el.insertAdjacentHTML('beforeend', html);
  });
}

/* ══ 9. 描く：#ft-activity のパネル ══ */
var gradeSel = '';                                 // 学年の絞り込み（保存しない）

function cardHTML(r){
  var k = r.card, h = [];
  h.push('<li class="an-item">');
  h.push(linkHTML(k, esc(k.title)).replace('<a ', '<a class="an-title" '));
  if(k.catchphrase) h.push('<p class="an-catch">'+esc(k.catchphrase)+'</p>');
  h.push('<p class="an-meta">'
    + '<span class="chip">'+esc(durText(k.duration))+'</span>'
    + '<span class="chip">'+esc(gradeText(k.grades))+'</span>'
    + ((k.groupSize||[]).length ? '<span class="chip">'+esc(k.groupSize.join('・'))+'</span>' : '')
    + (r.careful ? '<span class="an-tag an-care">慎重に</span>' : '')
    + '</p>');
  h.push('<p class="an-why"><b>理由</b>'+esc(r.reason)+'</p>');
  if(r.rel.length){
    var x = r.rel[0];
    h.push('<p class="an-rel">STEP 03 のエクササイズ「'+esc(x.x.name)+'」'+(x.near?'に近い活動':'と同じ活動')+'</p>');
  }
  if(r.careful && k.noviceReady===false){
    h.push('<p class="an-warn">実践ナビの注記：身体接触などを伴うため、初任者だけでは行わない。経験のある先生と条件を確かめてから。</p>');
  } else if(r.careful){
    h.push('<p class="an-warn">組み合わせを教師が決め、被害を訴えている児童と加害の可能性がある児童を同じ組にしない。</p>');
  }
  h.push('</li>');
  return h.join('');
}
function miniHTML(r){
  var k = r.card;
  return '<li>'+linkHTML(k, esc(k.title))
    + '<span class="an-mini-m">'+esc(durText(k.duration))+'／'+esc(gradeText(k.grades))+'／'+esc(r.reason)+'</span>'
    + (r.careful ? '<span class="an-tag an-care">慎重に</span>' : '')
    + '</li>';
}

function panelHTML(a){
  var c = catalog(), h = [];
  h.push('<div class="card an-panel">');
  h.push('<h2><span class="k">外部サイトへのリンク</span>実践ナビから：この学級に合うカード</h2>');
  if(!c){
    h.push('<p class="hint">実践ナビのカード一覧の写し（js/data/activity-catalog.js）が読み込めていないため、カードを選べない。</p></div>');
    return h.join('');
  }
  var p = plan(a, gradeSel);
  if(!p){ h.push('</div>'); return h.join(''); }
  var rx = p.rx;

  h.push('<p class="hint">該当者が'+p.th+'名以上の項目から、同じ作者のサイト「学級づくり実践ナビ」のカードを、該当人数の多い順に選んだ。'
    + 'カード名を押すと実践ナビが新しいタブで開き、手順と声かけを確かめられる。リンクに載るのはカードの番号だけで、学級のデータは送らない。</p>');

  if(rx.hard){
    h.push('<div class="note alert">STEP 03 と同じ判断で、この学級は慎重に進める段階'
      + (rx.reasons.length ? '（'+esc(rx.reasons.join('／'))+'）' : '') + '。'
      + '短い切り替え活動と指導のコツを先に置いた。身体接触や深い自己開示を伴うカードは「今は見送る」に回している。</div>');
  } else if(rx.soft){
    h.push('<div class="note">'+esc(rx.reasons.join('／'))+'。「慎重に」と付いたカードは、組み合わせを教師が決めてから行う。</div>');
  }

  if(p.fit.length){
    h.push('<div class="an-filter" role="group" aria-label="学年で絞り込む"><span class="an-filter-l" aria-hidden="true">学年で絞り込む</span>');
    [''].concat(GRADES).forEach(function(g){
      h.push('<button type="button" data-an-grade="'+esc(g)+'" aria-pressed="'+(g===p.grade?'true':'false')+'">'+(g||'すべて')+'</button>');
    });
    h.push('<span class="an-count" role="status">'+(p.grade ? esc(p.grade)+'向け ' : '')+p.shownCount+'件'
      + (p.moreCount ? '（ほかの候補 '+p.moreCount+'件）' : '')+'</span></div>');

    if(!p.groups.length){
      h.push('<p class="hint an-empty">'+esc(p.grade)+'に合うカードはない。「すべて」を押すと全件に戻る。</p>');
    }
    p.groups.forEach(function(g){
      h.push('<section class="an-cat" aria-label="'+esc(g.label)+'"><div class="an-cat-h"><h3>'+esc(g.label)+'</h3>'
        + '<span class="an-cat-d">'+esc(g.desc)+'</span></div>');
      if(g.top.length){
        h.push('<ul class="an-list">');
        g.top.forEach(function(r){ h.push(cardHTML(r)); });
        h.push('</ul>');
      } else {
        h.push('<p class="hint">すぐに行えるカードはない。下の候補は、経験のある先生と条件を確かめてから行う。</p>');
      }
      if(g.more.length){
        h.push('<details class="an-more"><summary>'+esc(g.label)+'のほかの候補（'+g.more.length+'件）</summary><ul class="an-mini">');
        g.more.forEach(function(r){ h.push(miniHTML(r)); });
        h.push('</ul></details>');
      }
      h.push('</section>');
    });
  } else if(!p.held.length){
    h.push('<p class="hint an-empty">該当者が'+p.th+'名以上の項目がないため、カードは選んでいない。</p>');
  }

  if(p.held.length){
    h.push('<div class="an-held"><h3>今は見送る</h3><ul>');
    p.held.forEach(function(r){
      h.push('<li>'+esc(r.card.title)+'（'+esc(catLabel(r.card.category))+'）— '+esc(r.why.join('。'))+'。'
        + '<span class="an-held-m">'+esc(r.reason)+'</span></li>');
    });
    h.push('</ul><p class="hint">学級の状態が整ってから検討する。次回の調査で不満足群が減り、被侵害得点が下がっていれば、ここから外れる。</p></div>');
  }

  if(p.none.length){
    var net = p.none.some(function(x){ return x.no===22 || x.no===23; });
    h.push('<div class="an-none"><h3>実践ナビに対応するカードなし</h3><p>'
      + p.none.map(function(x){ return '項目'+x.no+'「'+esc(ITEM_SHORT[x.no])+'」'+x.count+'名'
          + (x.ex.length ? '（STEP 03 のエクササイズ「'+x.ex.map(esc).join('」「')+'」が対応）' : ''); }).join('、') + '</p>'
      + (net ? '<p>ネットいじめは、学級の活動ではなく校内の組織で扱う（STEP 03 の「校内のいじめ対策組織に今日中に上げる」）。</p>' : '')
      + '</div>');
  }

  if(p.fit.some(function(r){ return r.harm; })){
    h.push('<p class="hint an-foot">被侵害の項目（16〜21）に対応するカードは、学級全体で行う予防の手立て。個別の訴えへの対応（STEP 03 の PHASE 0）に代わるものではない。</p>');
  }
  h.push('</div>');
  return h.join('');
}

function renderPanel(a){
  if(typeof document==='undefined') return;
  var slot = document.getElementById('ft-activity');
  if(!slot || !a) return;
  slot.innerHTML = panelHTML(a);
}

/* 学年の絞り込み（押したボタンにフォーカスを戻す） */
if(typeof document!=='undefined'){
  var slot0 = document.getElementById('ft-activity');
  if(slot0) slot0.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-an-grade]') : null;
    if(!b || !GS.analysis) return;
    gradeSel = b.getAttribute('data-an-grade') || '';
    renderPanel(GS.analysis);
    var again = slot0.querySelector('[data-an-grade="'+gradeSel+'"]');
    if(again) again.focus();
  });
}

/* ══ 10. 本体のイベントにつなぐ ══ */
function refresh(a){
  if(!a) return;
  renderExLinks(a);
  renderPanel(a);
}
GS.on('render:plan', refresh);
GS.on('analyzed', function(a){
  // render:plan で描き終えているはず。描かれていないときだけ描く（受け口の変更に備える）
  var slot = typeof document!=='undefined' && document.getElementById('ft-activity');
  if(slot && !slot.firstChild) refresh(a); else renderExLinks(a);
});

/* STEP 03 がほかの機能に描き直されても、リンクを付け直す */
(function watch(){
  if(typeof document==='undefined' || typeof MutationObserver==='undefined') return;
  var root = document.getElementById('planOut'); if(!root) return;
  var queued = false;
  new MutationObserver(function(){
    if(queued) return; queued = true;
    Promise.resolve().then(function(){ queued = false; if(GS.analysis) renderExLinks(GS.analysis); });
  }).observe(root, { childList:true, subtree:true });
})();

/* ══ 11. 照合（tools/build-activity-catalog.mjs と、読み込み時のコンソール） ══ */
function check(){
  var c = catalog(), ids = c ? c.byId : {}, missing = [];
  function need(id, where){ if(!ids[id]) missing.push(id+'（'+where+'）'); }
  Object.keys(ITEM_CARDS).forEach(function(no){ ITEM_CARDS[no].forEach(function(id){ need(id, '項目'+no); }); });
  Object.keys(EX_CARDS).forEach(function(x){ EX_CARDS[x].map(entry).forEach(function(e){ need(e.id, x); }); });
  Object.keys(CARD_LEVEL).forEach(function(id){ need(id, '段階の目安'); });
  var known = exList().map(function(x){ return x.id; });
  return {
    missing: missing,
    unknownExercises: Object.keys(EX_CARDS).filter(function(id){ return known.indexOf(id)<0; }),
    unlinkedExercises: exList().filter(function(x){ return !exerciseCards(x.id).length; }).map(function(x){ return x.id+' '+x.name; }),
    itemsWithoutCard: Object.keys(ITEM_CARDS).filter(function(no){ return !ITEM_CARDS[no].length; }).map(function(no){ return '項目'+no; }),
    itemCount: Object.keys(ITEM_CARDS).length, exerciseCount: Object.keys(EX_CARDS).length, levelCount: Object.keys(CARD_LEVEL).length
  };
}

GS.activityPicks = activityPicks;
GS.activityLink = {
  ITEM_CARDS:ITEM_CARDS, EX_CARDS:EX_CARDS, CARD_LEVEL:CARD_LEVEL, ITEM_SHORT:ITEM_SHORT,
  url:cardUrl, plan:plan, judge:judge, exerciseCards:exerciseCards, check:check
};

if(catalog()){
  var chk = check();
  if(chk.missing.length && window.console) console.warn('[実践ナビ連携] 対応表にあるが写しに無いカード：'+chk.missing.join(', '));
}

})();
