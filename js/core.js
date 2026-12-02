/* ══════════════════════════════════════════════
   学級診断ノート — 計算の中核（core.js）
   画面（DOM）には触れない純粋な処理だけを置く。
   ブラウザでは window.GSCore、Node では module.exports で使える。
   ══════════════════════════════════════════════ */
(function(root){
'use strict';

/* ── 質問項目（高学年版39項目） ───────────────── */
var ITEMS = [
 'クラスの人が声をかけてくれたり親切にしてくれる',
 'クラスにはいい人だなと思う友達がいる',
 'クラスの人から好かれ、仲間だと思われていると思う',
 '学校で勉強していてできなかったことができると嬉しい',
 '授業中に先生の質問に答えたり、意見を言うのは好きだ',
 'よい成績を取ったり勉強がわかるよう努力している',
 'クラスは明るく楽しい感じがする',
 'クラスはみんなで仲良く協力し合っていると思う',
 'クラスは勉強やさまざまな活動にまとまって取り組んでいる',
 '運動や勉強、係などでクラスの人に認められている',
 '失敗したときにクラスの人が励ましてくれることがある',
 'クラスの中に気持ちをわかってくれる人がいると思う',
 '何かするときクラスの人は協力・応援してくれると思う',
 'クラスにいろいろな活動に取り組もうとする人がたくさんいる',
 '意見を発表したときクラスは冷やかさず聞いてくれる',
 'クラスの人に嫌なことをされて辛い思いをすることがある',
 'クラスの人に暴力を受けて辛い思いをすることがある',
 'クラスの人にばかにされてクラスにいたくないと思う',
 '休み時間などに一人ぼっちでいることがある',
 'クラスでグループをつくるとき最後まで残ってしまう',
 'クラスの人たちから無視されているようなことがある',
 '友達が何回もSNS等で嫌な内容をSNS上に載せる',
 'SNS等のグループから外されたり無視をされる',
 '友達の気持ちを考えながら話している',
 '何か失敗したときに「ごめんなさい」と言っている',
 '友達が話しているときは話を最後まで聞いている',
 'みんなで決めたことには従っている',
 '班活動で友達が一生懸命やり失敗したときは許している',
 '友達が何かをうまくしたとき「上手だね」とほめている',
 '友達との約束は守っている',
 '何か頼むとき相手に迷惑がかからないかを考えている',
 'みんなと同じくらい話をしている',
 'みんなのためになることは自分で見つけて実行している',
 '友達が楽しんでいるときに盛り上げている',
 '嬉しいときは笑顔などの身振りで気持ちを表している',
 'ほかの人に左右されずに自分の考えで行動している',
 '自分から友達を遊びに誘っている',
 '係の仕事のときどうやったらよいか意見を言っている',
 '友達の中心となり何をして遊ぶか意見を出している'
];

/* ── 領域定義（from,to は1始まり／rev=逆転項目） ───────────────── */
var DOMAINS = [
 {key:'friend', name:'友達関係',      from:1,  to:3,  max:12, norm:10.1},
 {key:'learn',  name:'学習意欲',      from:4,  to:6,  max:12, norm:9.6},
 {key:'mood',   name:'学級の雰囲気',  from:7,  to:9,  max:12, norm:10.0},
 {key:'appr',   name:'承認得点',      from:10, to:15, max:24, norm:19.5},
 {key:'harm',   name:'被侵害得点',    from:16, to:21, max:24, norm:11.1, rev:true},
 {key:'net',    name:'ネットいじめ',  from:22, to:23, max:8,  norm:2.1,  rev:true},
 {key:'care',   name:'配慮のスキル',  from:24, to:31, max:32, norm:27.8},
 {key:'rel',    name:'関わりのスキル',from:32, to:39, max:32, norm:24.3}
];
var REV_FROM = 16, REV_TO = 23;               // 逆転項目（高いほど問題）
var SUBTOTAL_IDX = [3,7,11,18,25,28,37,46];   // 47列貼り付け時の「計」列位置

var GROUP_ORDER = ['満足群','非承認群','侵害行為認知群','不満足群'];
var GROUP_CLS   = {'満足群':'g1','非承認群':'g2','侵害行為認知群':'g3','不満足群':'g4'};
var GROUP_RANK  = {'満足群':3,'非承認群':2,'侵害行為認知群':2,'不満足群':1};

/* ── 2回分の突き合わせ ─────────────────
   出席番号で対応づけ、群の移動・領域の変化・項目の変化を出す。
   前回・今回のどちらかにしかいない児童は比較から外して別に示す。 */
function compare(prev, curr){
  var byNo={}; prev.pupils.forEach(function(p){ byNo[p.no]=p; });
  var pairs=[], onlyCurr=[], onlyPrev=[];
  curr.pupils.forEach(function(p){
    if(byNo[p.no]!==undefined){ pairs.push({no:p.no, name:p.name||byNo[p.no].name, a:byNo[p.no], b:p}); delete byNo[p.no]; }
    else onlyCurr.push(p);
  });
  Object.keys(byNo).forEach(function(k){ onlyPrev.push(byNo[k]); });

  var mtx={}; GROUP_ORDER.forEach(function(g){ mtx[g]={}; GROUP_ORDER.forEach(function(h){ mtx[g][h]=0; }); });
  pairs.forEach(function(x){ if(mtx[x.a.group]) mtx[x.a.group][x.b.group]++; });

  var dDom={}; DOMAINS.forEach(function(d){ dDom[d.key]=curr.means[d.key]-prev.means[d.key]; });
  dDom.will = curr.means.will-prev.means.will;

  var dItem=[];
  for(var i=1;i<=39;i++) dItem.push({no:i, text:ITEMS[i-1], prev:prev.fc(i), curr:curr.fc(i), d:curr.fc(i)-prev.fc(i)});

  var up=[], down=[];
  pairs.forEach(function(x){
    var r=[], w=[];
    var gr = GROUP_RANK[x.b.group]-GROUP_RANK[x.a.group];
    var dh = x.b.s.harm-x.a.s.harm, dw = x.b.s.will-x.a.s.will, da = x.b.s.appr-x.a.s.appr;
    if(gr>0) r.push(x.a.group+'→'+x.b.group);
    if(dh<=-3) r.push('被侵害 '+dh);
    if(dw>=4)  r.push('意欲 +'+dw);
    if(da>=3)  r.push('承認 +'+da);
    if(gr<0) w.push(x.a.group+'→'+x.b.group);
    if(dh>=3) w.push('被侵害 +'+dh);
    if(dw<=-4) w.push('意欲 '+dw);
    if(da<=-3) w.push('承認 '+da);
    x.gainText=r.join('／'); x.lossText=w.join('／'); x.gr=gr; x.dh=dh; x.dw=dw; x.da=da;
    if(w.length) down.push(x); else if(r.length) up.push(x);
  });
  down.sort(function(x,y){ return (x.gr-y.gr) || (y.dh-x.dh) || (x.dw-y.dw); });
  up.sort(function(x,y){ return (y.gr-x.gr) || (x.dh-y.dh) || (y.dw-x.dw); });

  var stayUnsat = pairs.filter(function(x){ return x.a.group==='不満足群' && x.b.group==='不満足群'; });

  return {pairs:pairs, onlyCurr:onlyCurr, onlyPrev:onlyPrev, mtx:mtx,
          dDom:dDom, dItem:dItem, up:up, down:down, stayUnsat:stayUnsat,
          prevSat:prev.satRate, currSat:curr.satRate,
          prevUnsat:prev.unsatRate, currUnsat:curr.unsatRate};
}

/* ══ ユーティリティ（計算用） ══ */
function esc(s){ return String(s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
function mean(a){ return a.length ? a.reduce(function(x,y){return x+y;},0)/a.length : 0; }
function sd(a){ if(a.length<2) return 0; var m=mean(a); return Math.sqrt(mean(a.map(function(v){return (v-m)*(v-m);}))); }
function r1(v){ return Math.round(v*10)/10; }
function nos(list){ return list.map(function(p){ return p.no; }).join('・'); }

/* ══ 1. 貼り付けデータの読み取り ══ */
function toHalf(s){
  return s.replace(/[０-９]/g,function(c){ return String.fromCharCode(c.charCodeAt(0)-0xFEE0); })
          .replace(/[　]/g,' ');
}
function stripSubtotals(nums){
  return nums.filter(function(_,i){ return SUBTOTAL_IDX.indexOf(i)<0; });
}
function resolveItems(nums){
  // 39項目ぶんの 1〜4 の並びを、いくつかの解釈から特定する
  var cands = [];
  if(nums.length===39) cands.push({v:nums, no:null});
  if(nums.length===40) cands.push({v:nums.slice(1), no:nums[0]});
  if(nums.length===47) cands.push({v:stripSubtotals(nums), no:null});
  if(nums.length===48) cands.push({v:stripSubtotals(nums.slice(1)), no:nums[0]});
  for(var i=0;i<cands.length;i++){
    var v=cands[i].v;
    if(v.length===39 && v.every(function(x){ return x>=1 && x<=4; })) return cands[i];
  }
  return null;
}
function parse(text){
  var lines = toHalf(text).split(/\r?\n/);
  var pupils=[], skipped=[];
  lines.forEach(function(line,li){
    if(!line.trim()) return;
    var cells = line.split(/\t|,|;|\s{2,}| +/).map(function(c){ return c.trim(); }).filter(function(c){ return c!==''; });
    var nums = cells.filter(function(c){ return /^\d+$/.test(c); }).map(Number);
    var res = resolveItems(nums);
    if(!res){ skipped.push({line:li+1, why:'1〜4の数字が39個そろっていません（'+nums.length+'個の数字を検出）', text:line.slice(0,46)}); return; }
    var glabel = null;
    cells.forEach(function(c){
      if(/不満足/.test(c)) glabel='不満足群';
      else if(/非承認/.test(c)) glabel='非承認群';
      else if(/侵害/.test(c)) glabel='侵害行為認知群';
      else if(/満足/.test(c) && !glabel) glabel='満足群';
    });
    var name = cells.filter(function(c){
      return !/^\d+$/.test(c) && !/満足|非承認|侵害/.test(c);
    }).join(' ').slice(0,24);
    pupils.push({ no: res.no!=null?res.no:(pupils.length+1), name:name, v:res.v, given:glabel });
  });
  return {pupils:pupils, skipped:skipped};
}

/* ══ 2. 得点化と4群判定 ══ */
function scoreOne(p){
  var s={};
  DOMAINS.forEach(function(d){
    var t=0; for(var i=d.from;i<=d.to;i++) t+=p.v[i-1];
    s[d.key]=t;
  });
  s.will = s.friend + s.learn + s.mood;   // 学校生活意欲（36点満点）
  s.skill = s.care + s.rel;               // 対人スキル計（64点満点）
  p.s=s;
  return p;
}
function classify(p,cuts){
  if(p.given) { p.group=p.given; p.est=false; return; }
  var ok = p.s.appr >= cuts.a, safe = p.s.harm <= cuts.h;
  p.group = ok ? (safe?'満足群':'侵害行為認知群') : (safe?'非承認群':'不満足群');
  p.est = true;
}
function isFlag(itemNo, val){
  return (itemNo>=REV_FROM && itemNo<=REV_TO) ? val>=3 : val<=2;
}

/* ══ 3. 学級全体の分析 ══ */
function analyze(pupils, norms, cuts){
  pupils.forEach(scoreOne);
  pupils.forEach(function(p){ classify(p,cuts); });
  var n = pupils.length;

  var groups={}; GROUP_ORDER.forEach(function(g){ groups[g]=[]; });
  pupils.forEach(function(p){ (groups[p.group]||(groups[p.group]=[])).push(p); });

  var means={}, sds={};
  DOMAINS.forEach(function(d){
    var a=pupils.map(function(p){ return p.s[d.key]; });
    means[d.key]=mean(a); sds[d.key]=sd(a);
  });
  means.will = mean(pupils.map(function(p){return p.s.will;}));
  means.skill = mean(pupils.map(function(p){return p.s.skill;}));
  sds.rel = sd(pupils.map(function(p){return p.s.rel;}));
  sds.care = sd(pupils.map(function(p){return p.s.care;}));

  var flags=[];
  for(var i=1;i<=39;i++){
    var hit = pupils.filter(function(p){ return isFlag(i, p.v[i-1]); });
    flags.push({no:i, text:ITEMS[i-1], count:hit.length, pupils:hit,
                domain: DOMAINS.filter(function(d){ return i>=d.from && i<=d.to; })[0]});
  }

  var satRate = groups['満足群'].length/n;
  var unsatRate = groups['不満足群'].length/n;
  var stage, stageWhy;
  if(satRate>=0.7 && unsatRate<=0.08){ stage='全体集団成立期 〜 自治的集団'; stageWhy='満足群が7割を超え、不満足群がごく少数。学級全体で課題解決ができる段階です。'; }
  else if(satRate>=0.55 && unsatRate<=0.22){ stage='中集団形成期（後半）'; stageWhy='中核となる集団は育っていますが、その外側に届いていません。自治的集団まであと2段階です。'; }
  else if(satRate>=0.40){ stage='小集団形成期'; stageWhy='仲のよい少人数のまとまりはできていますが、学級全体としてはまだ動きません。'; }
  else { stage='混沌・緊張期 〜 小集団形成期'; stageWhy='学級全体で共有されたルールと関係が、まだ十分に育っていません。'; }

  var a = { pupils:pupils, n:n, groups:groups, means:means, sds:sds, flags:flags,
            norms:norms, cuts:cuts, satRate:satRate, unsatRate:unsatRate,
            stage:stage, stageWhy:stageWhy,
            anyEstimated: pupils.some(function(p){ return p.est; }) };
  a.flag = function(i){ return a.flags[i-1]; };
  a.fc = function(i){ return a.flags[i-1].count; };
  a.fp = function(i){ return a.flags[i-1].pupils; };
  a.concerns = detectConcerns(a);
  return a;
}

/* ══ 4. 個別の所見 ══ */
function detectConcerns(a){
  var out=[];
  a.pupils.forEach(function(p){
    var f=[], lv=0;
    var fours=0; for(var i=16;i<=21;i++) if(p.v[i-1]===4) fours++;
    if(fours>=2){ f.push({lv:3, t:'被侵害の項目に最高値が'+fours+'つ。いじめの重大事態を疑う水準です。学級経営の工夫ではなく、校内のいじめ対策組織で扱う案件です。'}); }
    if(p.v[21]>=3 || p.v[22]>=3){ f.push({lv:3, t:'ネットいじめの項目が高値。端末・アプリの特定と記録の保全、保護者連絡が要ります。'}); }
    if(p.v[16]>=4){ f.push({lv:3, t:'「暴力を受けて辛い」が最高値。行為の事実確認を最優先で。'}); }
    else if(p.v[16]===3){ f.push({lv:2, t:'「暴力を受けて辛い」に該当。じゃれ合いとの境目を本人がどう感じているか確認を。'}); }
    if(p.s.will<=18){ f.push({lv:3, t:'学校生活意欲が'+p.s.will+'／36点。不登校の一次予防として、出欠・遅刻・保健室利用と学習の到達度を早急に確認してください。'}); }
    else if(p.s.will<=24){ f.push({lv:2, t:'学校生活意欲が'+p.s.will+'／36点と低め。どの領域が下がっているかを見てください。'}); }
    if(p.v[17]>=3){ f.push({lv:2, t:'「ばかにされて教室にいたくない」に該当。教室内の居場所が失われかけています。'}); }
    if(p.v[15]>=3 && p.v[16]<3){ f.push({lv:1, t:'「嫌なことをされて辛い」に該当。何をされたのかを行為ベースで聞き取ってください。'}); }
    if(p.v[18]>=3 || p.v[19]>=3){ f.push({lv:1, t:'休み時間の孤立、またはグループづくりで最後まで残る状態。班・ペアの決め方を変えれば今週から動かせます。'}); }
    if(p.s.appr < a.cuts.a && p.s.skill >= a.means.skill){
      f.push({lv:2, t:'対人スキルは学級平均以上（'+p.s.skill+'／64点）なのに承認得点は'+p.s.appr+'点。貢献しているのに認められていない状態です。'});
    }
    if(p.s.rel<=20){ f.push({lv:1, t:'関わりのスキルが'+p.s.rel+'／32点。自分から誘う・意見を言う場面で支えが要ります。自治的な活動では役割を先に指定してください。'}); }
    if(p.s.mood<=7){ f.push({lv:2, t:'学級の雰囲気の受け止めが'+p.s.mood+'／12点。同じ教室を、他の子とかなり違う場所として体験しています。'}); }
    if(f.length){
      f.forEach(function(x){ lv=Math.max(lv,x.lv); });
      out.push({p:p, lv:lv, findings:f.sort(function(x,y){ return y.lv-x.lv; })});
    }
  });
  out.sort(function(x,y){ return (y.lv-x.lv) || (y.p.s.harm-x.p.s.harm) || (x.p.s.will-y.p.s.will); });
  return out;
}

/* ══ 5. 実行策の組み立て ══ */
var PHASES = [
 {id:0, name:'安全を確保する', when:'今日〜今週'},
 {id:1, name:'土台を直す',     when:'1〜3週目'},
 {id:2, name:'承認を配り直す', when:'4〜10週目'},
 {id:3, name:'主導権を渡す',   when:'11週目以降'}
];

var ACTIONS = [
{ph:0, id:'a01', t:'校内のいじめ対策組織に今日中に上げる',
 when:function(a){ return a.concerns.some(function(c){ return c.lv===3; }); },
 target:function(a){ return a.concerns.filter(function(c){ return c.lv===3; }).map(function(c){ return c.p; }); },
 why:'被侵害・ネットいじめ・意欲の項目に、担任個人の工夫の範囲を超える水準の回答があります。',
 steps:[
  '管理職・生徒指導主任・養護教諭に、氏名ではなく出席番号で状況を共有し、記録を残す。',
  '本人への聞き取りでは「アンケートを見た」と言わない。回答が調査由来だと分かると次回のアンケートが機能しなくなる。「最近、休み時間はどんな感じ？」から入る。',
  '「誰にやられたの」ではなく「どんなことがあったの」と行為から聞く。加害者を先に特定しようとすると口が重くなる。',
  '友達関係の得点が高い児童ほど、友達だと思っている相手からの行為を被害と認めにくい。得点が高いことを「大丈夫」の根拠にしない。',
  'SNSが絡む場合は、その日のうちに端末・アプリの特定、画面の保存、保護者連絡まで進める。'
 ]},

{ph:0, id:'a02', t:'不登校の一次予防として学習と生活を確認する',
 when:function(a){ return a.pupils.some(function(p){ return p.s.will<=18; }); },
 target:function(a){ return a.pupils.filter(function(p){ return p.s.will<=18; }); },
 why:'学校生活意欲が極端に低い児童がいます。意欲ゼロは反抗ではなく消耗のサインです。',
 steps:[
  '出欠・遅刻・早退・保健室利用の履歴を、直近3か月ぶんさかのぼって並べる。',
  '学習意欲の3項目がすべて低い場合は、内容が分からない可能性が高い。前学年の основ範囲の到達度を個別に確認する。',
  '面談は「どうしたの」ではなく「1日のうちで、いちばんましな時間はいつ？」と聞く。残っている足場を探す。',
  '家庭と共有するときは、学級の課題として伝える。本人の性格の問題として伝えない。'
 ]},

{ph:0, id:'a03', t:'「ふざけ」と「暴力」の線引きを子どもと決める',
 when:function(a){ return a.fc(17)>=2; },
 target:function(a){ return a.fp(17); },
 why:'「暴力を受けて辛い」に複数名が該当しています。満足群の児童が含まれる場合、標的型のいじめではなく、じゃれ合いの延長として学級全体で起きている可能性が高い。',
 steps:[
  '学級活動1時間。カードを分類する形で行う。教師は答えを言わない。',
  'カード例：肩をたたく／背中を強く押す／首に腕を回す／「バカ」と言う／あだ名で呼ぶ／持ち物を隠す／ボールを顔に当てる／消しゴムを投げる。',
  '班でセーフ・アウト・微妙の3つに分ける。全体では意見が割れたカードだけを話し合う。',
  '着地点は「やった側がセーフでも、やられた側がアウトと言ったらアウト」。この一文を模造紙に書いて掲示する。',
  '以後の指導は、叱るのではなく掲示を指さすだけにする。基準の共有は、気持ちの想像より先に効く。'
 ]},

{ph:0, id:'a04', t:'不満足群にとどまった児童を、名簿の一番上に置く',
 when:function(a){ return a.cmp && a.cmp.stayUnsat.length>0; },
 target:function(a){ return a.cmp.stayUnsat.map(function(x){ return x.b; }); },
 why:'前回も今回も不満足群だった児童です。学級全体の数字が良くなっていても、この児童にとっては半年間なにも変わらなかったということです。学級経営の一般施策では届いていません。',
 steps:[
  '「学級がよくなれば、この子もよくなる」という前提を一度捨てる。半年それで動かなかったという事実がデータに出ています。',
  '前回と今回の39項目を並べ、点数が下がった項目だけを抜き出す。何が悪化したかではなく、どこが動かなかったかを見る。',
  '本人・保護者・前担任のうち、まだ話を聞いていない相手を1人決めて今週中に聞く。',
  '個別の目標を1つだけ立てる。「学級に馴染む」ではなく「休み時間に行く場所が1つある」のような、来週確認できる粒度にする。',
  '校内の教育相談担当・特別支援コーディネーターと共有し、担任1人で抱える体制から外す。'
 ]},

{ph:0, id:'a05', t:'前回から悪化した児童に、心当たりを突き合わせる',
 when:function(a){ return a.cmp && a.cmp.down.length>0; },
 target:function(a){ return a.cmp.down.map(function(x){ return x.b; }); },
 why:'群が下がった、あるいは被侵害・意欲・承認が大きく動いた児童です。半年のあいだに何かが起きています。データは起きたことを教えてくれますが、いつ起きたかは教えてくれません。',
 steps:[
  'この児童について、前回の調査以降に変わったことを書き出す。席替え、班替え、クラブや委員会、行事の係、家庭の状況。',
  '複数名が同じ時期に悪化していれば、原因は個人ではなく学級の出来事です。行事の後、席替えの後といった区切りを疑う。',
  '被侵害が上がった児童は、上がった項目を特定してから聞き取る。「何かあった？」では出てきません。「休み時間、前より一人でいることが増えた？」のように項目の言葉で聞く。',
  '悪化が1名だけなら個別の事情、3名以上なら学級の構造。分岐点はここです。'
 ]},

{ph:2, id:'a25', t:'効いた手を残し、効かなかった手を止める',
 when:function(a){ return !!a.cmp; },
 why:'2回分のデータがあるので、施策の効果を項目単位で確認できます。続けるものと畳むものを決めないと、来学期の担任の手が足りなくなります。',
 steps:[
  '該当人数が2名以上減った項目を挙げ、その時期に何をしていたかを書き添える。これが来年度に引き継ぐ資産です。',
  '該当人数が変わらなかった項目については、施策が弱かったのか、そもそも打っていなかったのかを分ける。打っていなかったなら、それは失敗ではありません。',
  '増えた項目は、施策の副作用を疑う。たとえば班をくじで固定すると孤立は減りますが、関わりのスキルが高い児童の意欲が下がることがあります。',
  '学年会か研究部会で、項目番号を使って共有する。「雰囲気がよくなった」ではなく「項目16が10名から4名に減った」と言うと、他学級でも再現できます。'
 ]},

{ph:1, id:'a11', t:'班・ペアの決め方を今週から変える',
 when:function(a){ return a.fc(20)>=2 || a.fc(19)>=3; },
 target:function(a){ return a.fp(20).concat(a.fp(19).filter(function(p){ return a.fp(20).indexOf(p)<0; })); },
 why:'「グループづくりで最後まで残る」「休み時間に一人ぼっち」に該当があります。ここは方式を変えるだけで来週から数字が動く場所です。',
 steps:[
  '今学期は「好きな人同士」を0回にする。説明は最初に1回だけ「全員と組めるクラスを目指すから、今年はくじで作る」。毎回言い訳しない。',
  'くじの前に、教師が①同じ班にしない組み合わせ ②必ず入れる支え役、を決めておく。',
  '体育のペアづくりで「余った人が手を挙げる」方式をやめ、事前にペア表を印刷して配る。',
  '該当児童の班には、対人スキルの高い児童を必ず1名配置する（次の項目に候補を出しています）。'
 ]},

{ph:1, id:'a12', t:'支え役を割り当てる',
 when:function(a){ return a.concerns.length>0; },
 target:function(a){
   return a.pupils.filter(function(p){ return p.s.skill>=60 && p.s.harm<=a.cuts.h; })
                  .sort(function(x,y){ return y.s.skill-x.s.skill; }).slice(0,6);
 },
 targetLabel:'支え役の候補',
 why:'配慮のスキルと関わりのスキルがともに高く、被侵害の訴えがない児童です。班編成や活動のペアで意図的に配置します。',
 steps:[
  '要対応の児童と同じ班に、この中から必ず1名を入れる。',
  '「◯◯さんを助けてあげて」とは頼まない。役割で頼む（記録係を一緒に、など）。頼まれた側の負担にしない。',
  '支え役に回した児童こそ、承認が届きにくい。次の「ナイストライ」で名前が挙がっているか記録で確認する。'
 ]},

{ph:1, id:'a13', t:'休み時間の実態を2週間記録する',
 when:function(a){ return a.fc(16)/a.n>=0.18 || a.fc(19)>=3; },
 target:function(a){ return a.fp(19); },
 why:'アンケートは自己報告です。実態と一致するかを、指導のためではなく事実特定のために確かめます。',
 steps:[
  'ノート1ページで足ります。中休みと昼休みに「誰が・どこで・誰と」を名前だけメモする。',
  '重点は「休み時間に一人ぼっち」に該当した児童の動線。教室に残っているのか、外にいるのか、誰といるのか。',
  '2週間分をならべると、アンケートに出なかった組み合わせが見えます。ここで初めて班編成の調整が精度を持ちます。'
 ]},

{ph:2, id:'a21', t:'帰りの会を「ナイストライ」に変える',
 when:function(a){ return a.fc(11)>=2; },
 target:function(a){ return a.fp(11); },
 why:'「失敗したときに励ましてくれる」に該当があります。承認が成功にしか配られていない状態です。',
 steps:[
  '「今日のよかったこと」をやめ、うまくいかなかったけれどやってみたことだけを言う会にする。成功談は禁止。',
  '最初の3日は教師が自分の失敗を1つ言って型を見せる。「先生、今日の準備を間違えた。でも気づいて教えてくれた人がいた」。',
  'ここからが本題。誰が誰の名前を挙げたかを、教師が正の字で数える。',
  '3週間で一度も名前が挙がらない児童を特定する。承認の配分の偏りが、ここで初めて目に見えます。',
  '挙がらなかった児童を、次の活動で意図的に中心に置く。'
 ]},

{ph:2, id:'a22', t:'係を当番から切り離す',
 when:function(a){ return a.fc(10)>=2 || a.fc(38)>=2; },
 target:function(a){ return a.fp(38); },
 why:'「クラスの人に認められている」「係の仕事で意見を言っている」に該当があります。係が当番になっていると、承認も自治も生まれません。',
 steps:[
  '自治的な学級の係は「なくても困らないが、あると学級がよくなる」もの。黒板消し・配り当番になっていないか点検する。',
  '人数ぶんの役をつくる。名前は「◯◯係」でなく「◯◯会社」でもよい。',
  '月1回15分の「係の相談タイム」を時間割に入れる。係ごとに集まって「今月どうする？」を決める。',
  '教師は口を出さず、1分ずつ回って「何決まった？」とだけ聞く。',
  '「係で意見を言っている」が低い児童は、係内の役割を記録係ではなく提案係に固定する。意見を言うことを仕事にしてしまう。'
 ]},

{ph:2, id:'a23', t:'貢献しているのに認められていない児童に手当てする',
 when:function(a){ return a.pupils.some(function(p){ return p.s.appr<a.cuts.a && p.s.skill>=a.means.skill; }); },
 target:function(a){ return a.pupils.filter(function(p){ return p.s.appr<a.cuts.a && p.s.skill>=a.means.skill; }); },
 why:'対人スキルは学級平均以上なのに承認得点が低い児童です。「できるから任される、でもほめられない」型で、いちばん静かに離れていきます。',
 steps:[
  'ペア学習・班活動のあとに「今日、誰に助けてもらった？」を毎回、全体で言わせる。',
  '助けた側からではなく、助けられた側から言わせるのが肝心。助けた側の自己申告にすると、この層は手を挙げません。',
  '授業中の指名を「正解を言う場面」から「考えの途中を言う場面」に変える。「まだ途中でいいから、今どこまで考えた？」',
  '通知表・面談でも、成果ではなく「学級に配っているもの」を具体的な場面で言葉にする。'
 ]},

{ph:2, id:'a24', t:'「わからない」に価値をつける',
 when:function(a){ return a.fc(5)>=2 || a.fc(15)>=2; },
 target:function(a){ return a.fp(5).concat(a.fp(15).filter(function(p){ return a.fp(5).indexOf(p)<0; })); },
 why:'「授業で意見を言うのは好き」「発表したとき冷やかさず聞いてくれる」に該当があります。発言の安全が確保されていないと、自治的な話し合いは中核層だけのものになります。',
 steps:[
  '「わからない」と言った児童に、教師が必ず「今の『わからない』が一番助かった。同じところで止まっている人？」と返して挙手させる。',
  '毎時間1回、意図的にやる。2週間続けると発言者の顔ぶれが変わります。',
  '冷やかしが出た瞬間の対応を先に決めておく。叱らず「今の反応、もう一回見せて」と言う。笑いが止まります。',
  '発言の記録を座席表につける。3日間で一度も発言していない児童を、翌日に指名する。'
 ]},

{ph:3, id:'a31', t:'クラス会議を週1回入れる',
 when:function(a){ return true; },
 why:'自治は、安全が確保されてからしか成立しません。フェーズ0〜2が動き出してから始めてください。先に決定権を渡すと、すでに力を持っている中核層がさらに強くなり、周辺との差が開きます。',
 steps:[
  '型を固定する。①輪になる（机を下げる／2分）②隣の人のよいところを1つ言う（3分）③議題（15分）④決まったことの確認（2分）。',
  '議題箱を置く。投稿は「◯◯が嫌だ」ではなく「◯◯したい／◯◯をよくしたい」の形で書くルールにする。',
  '最初の3回は教師が司会。4回目から子どもに渡す。',
  '司会は関わりのスキルが低い児童から順に回す。ただし副司会に中核層を必ずつける。',
  '教師の発言は「今、何人が話した？」だけにする。話し合いの中身には入らない。'
 ]},

{ph:3, id:'a32', t:'「誘う」「断る」を技術として教える',
 when:function(a){ return a.fc(37)>=2 || a.fc(39)>=2; },
 target:function(a){ return a.fp(37); },
 why:'「自分から友達を遊びに誘っている」に該当があります。誘えない理由の多くは、性格ではなく断られたときの手順を知らないことです。',
 steps:[
  '掲示物にセリフを4つ書いて配る。誘う「いっしょにやろう」／入る「入っていい？」／断られたとき「じゃあ、あとでね」／断る側「今は2人でやりたいから、次ね」。',
  '断り方をセットで教えるのが肝心。断る言葉が共有されると、誘うコストが下がります。',
  '休み時間に使えたら帰りの会で報告する。使った側でなく、言われた側から報告させる。',
  '教師も同じセリフを使う。大人が使わない言葉は定着しません。'
 ]},

{ph:3, id:'a33', t:'役割の順番を、関わりのスキルが低い側から回す',
 when:function(a){ return a.sds.rel>=3.5; },
 target:function(a){ return a.pupils.filter(function(p){ return p.s.rel<=a.means.rel-a.sds.rel; })
                                   .sort(function(x,y){ return x.s.rel-y.s.rel; }); },
 why:'関わりのスキルのばらつきが大きい学級です。挙手や立候補で決めると、同じ児童が繰り返し前に出て、差が固定されます。',
 steps:[
  '司会・記録・発表・代表を、名簿順ではなくこの一覧の順に割り当てる。',
  '初回は必ず補助をつける。台本を渡してよい。自治は「うまくやること」ではなく「順番が回ってくること」から始まります。',
  '一巡したら、次は本人に選ばせる。'
 ]}
];

/* ══ 5b. エクササイズの処方 ─────────────────
   stage … 実施できる最低の発達段階（1:混沌 2:小集団 3:中集団 4:全体集団）
   open  … 自己開示の深さ（0:なし 1:浅い 2:中 3:深い）
   被侵害得点が高い学級で深い自己開示を求めると、傷つき体験がその場で再現されます。
   段階と開示レベルの二重の門で、合わないものは最初から出しません。 ── */
var EXERCISES = [
{id:'x1', type:'協同課題', name:'ペーパータワー', min:20, stage:1, open:0, targets:[8,9,13,14,38,39],
 aim:'言葉ではなく作業で協力を経験する。自己開示がゼロなので、関係が壊れている学級でも安全に入れます。',
 steps:[
  '4人班。新聞紙1日分とセロテープだけを渡す。制限時間8分でできるだけ高い塔を作る。',
  '作戦タイム2分を先に取る。この2分で誰が何を言ったかを、教師が座席表にメモする。',
  '1回目のあと、他の班を1分だけ見学に行かせる。そのうえで2回目を6分。',
  '記録は「高さ」だけを掲示する。勝敗は言わない。'],
 share:['1回目より2回目がうまくいったのは、誰が何を言ったからですか',
        '自分の班で、いちばん助かった一言はどれでしたか'],
 caution:'高さを競わせすぎると、関わりのスキルが高い児童だけが仕切ります。作戦タイムの発言を教師が拾い、シェアリングで名前を出してください。'},

{id:'x2', type:'協同課題', name:'言葉なしバースデーライン', min:10, stage:1, open:0, targets:[19,20,32,35],
 aim:'グループづくりで「余る」構造そのものを消す。班分けの手段としても使えます。',
 steps:[
  '一切しゃべらずに、誕生日順に一列に並ぶ。指と身振りだけ。',
  '並び終わったら端から4人ずつ切って、その日の班にする。',
  '慣れたら「名前の五十音順」「家から学校までの距離」など条件を変える。'],
 share:['言葉が使えないとき、どうやって伝えましたか',
        'いつもと違う人と同じ班になって、気づいたことはありますか'],
 caution:'「グループをつくるとき最後まで残る」に該当がある学級では、自由に班を作らせる方式を今学期はやめてください。この方法なら、余る人が構造上いなくなります。'},

{id:'x3', type:'SGE', name:'アドジャン', min:5, stage:1, open:1, targets:[1,2,3,7,12,32],
 aim:'毎日5分で、話す相手を強制的に入れ替える。関係づくりの土台。',
 steps:[
  '4人組。「アドジャン」の合図で全員が0〜5本の指を出す。',
  '合計の数の話題について、一人ずつ短く話す（例：0＝好きな給食／1＝最近うれしかったこと）。',
  '話題カードは教師が作り、深い内容を入れない。1周したら終わり。',
  '朝の会に組み込んで、班替えのたびにやる。'],
 share:['初めて聞いた話はありましたか（挙手だけでよい）'],
 caution:'話題に「家族」「将来の夢」を入れないでください。家庭状況に事情のある児童が答えられなくなります。'},

{id:'x4', type:'SGE', name:'二者択一', min:10, stage:1, open:1, targets:[5,15,32,36],
 aim:'意見を言う練習を、いちばん低いリスクで行う。授業での発言につながります。',
 steps:[
  '教室の左右に「A」「B」を貼る。「きのこ派か、たけのこ派か」など、正解のない二択を出す。',
  '全員が移動する。人数の少ない側から順に、3人だけ理由を言う。',
  '「どちらでもない」は真ん中に立ってよいと最初に言う。',
  '5問やる。だんだん学級のことに寄せる（例：席替えはくじがよいか、先生が決めるのがよいか）。'],
 share:['自分と違う意見の理由を聞いて、なるほどと思ったものはありましたか'],
 caution:'多数派の側から先に言わせると、少数派が動けなくなります。必ず少ない側から。'},

{id:'x5', type:'SGE', name:'共通点さがし', min:15, stage:2, open:1, targets:[1,2,3,12],
 aim:'「この人はいい人だな」と思える相手を増やす。友達関係の得点に直接効きます。',
 steps:[
  'ペアで3分。二人の共通点をできるだけ多く見つけて紙に書く。見た目のこと以外。',
  '相手を替えて3回。教師が組み合わせを指定する。ふだん話さない相手を必ず入れる。',
  '最後に「今日見つけた共通点でいちばん意外だったもの」を全体で3人だけ発表。'],
 share:['話す前と後で、その人の印象は変わりましたか'],
 caution:'ペアを自由に選ばせないでください。選ばせた瞬間に、いつもの関係がなぞられます。'},

{id:'x6', type:'SGE', name:'いいとこ四面鏡', min:25, stage:3, open:2, targets:[10,11,12,15,29],
 aim:'承認をやりとりする経験そのもの。承認得点が低い児童に、実物として届けます。',
 steps:[
  '4人班。一人ずつ「主役」になり、他の3人が主役のよいところをカードに書く（1分）。',
  '書いたカードを声に出して読んでから、主役に渡す。',
  '主役は「ありがとう」だけ言う。否定してはいけないことを先に約束する。',
  '4周して全員が主役をやる。もらったカードはノートに貼る。'],
 share:['もらったカードで、自分では気づいていなかったものはどれですか',
        '書くとき、いちばん迷ったのはどんなところでしたか'],
 caution:'書く相手を自由に選ばせると、もともと承認が集まっている児童に集中して差が広がります。班の中で全員が全員に書く形にしてください。「よいところが思いつかない」と言う児童が出るので、事前に観点（やさしさ・がんばり・とくい・おもしろさ）を4つ掲示しておきます。'},

{id:'x7', type:'SGE', name:'トラストウォーク', min:20, stage:3, open:2, targets:[11,12,13,24,31],
 aim:'言葉で守られる経験。「協力・応援してくれると思う」の得点に効きます。',
 steps:[
  'ペア。一人が目を閉じ、もう一人が声だけで教室内を案内する（体には触れない）。3分で交代。',
  '教師は障害物を置きすぎない。安全がすべてです。',
  '交代後、「どんな言い方だと安心できたか」をペアで1分話す。'],
 share:['どんな声のかけ方だと安心できましたか。具体的な言葉で言ってください',
        '案内する側になって、難しかったことは何ですか'],
 caution:'被侵害得点が高い児童を、加害の可能性がある児童と組ませないでください。組み合わせは必ず教師が決めます。'},

{id:'x8', type:'協同課題', name:'コンセンサス（無人島の持ち物）', min:30, stage:3, open:1, targets:[9,13,14,38,39,36],
 aim:'多数決ではなく話し合いで結論を出す練習。学級会に移行する直前に置きます。',
 steps:[
  '「無人島に持っていく5つ」を、まず一人で考えて順位をつける（5分）。',
  '班で1つの答えにまとめる。多数決とじゃんけんは禁止と先に言う。',
  '15分で結論。出ない班はそのまま報告してよい。',
  '全体で各班の1位と、その理由だけを発表。'],
 share:['自分の意見が変わった人はいますか。何を聞いて変わりましたか',
        '意見が割れたとき、班はどうやって進めましたか'],
 caution:'「まとまらなかった」ことを失敗として扱わないでください。自治の第一歩は、結論より過程を言葉にできることです。'},

{id:'x9', type:'SGE', name:'別れの花束', min:30, stage:4, open:3, targets:[10,11,12,13],
 aim:'学期末・学年末に、一年分の承認をまとめて渡す。',
 steps:['全員が全員に一言ずつ書く。台紙にまとめて渡す。'],
 share:['一年前の自分に、今日もらった言葉を見せたらどう思うでしょうか'],
 caution:'学級が全体集団として成立していない段階でやると、空欄や形だけの言葉が出て、かえって傷つきます。承認得点が低い児童がいるうちは実施しないでください。'},

{id:'y1', type:'SST', name:'あたたかい言葉かけ（失敗した友達に）', min:15, stage:1, open:0, targets:[11,28,29,24],
 skill:'友達が失敗したときに声をかける',
 aim:'「失敗したときに励ましてくれる」の得点に直接対応します。承認が成功にしか配られていない学級の急所です。',
 steps:[
  '【教示】「失敗したときにかけてもらってうれしかった言葉」を全体で3つ集め、板書する。',
  '【モデル】教師が2回演じる。1回目は無視して通り過ぎる。2回目は「ドンマイ、次いこ」と言う。「どっちのクラスにいたい？」と聞く。',
  '【練習】3人組。失敗役・声かけ役・見る役。給食をこぼした／リレーで転んだ／発表で詰まった、の3場面を交代でやる。',
  '【返し】見る役が「よかった言葉」を1つだけ言う。直すところは言わせない。',
  '【定着】集めた言葉を教室に掲示し、使えた場面を帰りの会で報告する。報告するのは言った側ではなく、言われた側。'],
 caution:'「がんばれ」は失敗直後には効きにくいので、板書のときに「がんばれ以外」で集めてください。'},

{id:'y2', type:'SST', name:'仲間への入り方・誘い方と、断り方', min:15, stage:1, open:0, targets:[19,20,37,39],
 skill:'遊びに誘う・仲間に入る・断る',
 aim:'誘えない理由の多くは性格ではなく、断られたときの手順を知らないことです。断り方をセットで教えると、誘うコストが下がります。',
 steps:[
  '【教示】4つのセリフを配る。誘う「いっしょにやろう」／入る「入っていい？」／断られたとき「じゃあ、あとでね」／断る側「今は2人でやりたいから、次ね」。',
  '【モデル】教師どうし、または教師と代表児童で演じる。断られる場面を必ず入れる。',
  '【練習】3人組。誘う・断る・見る。全員が断る役を経験する。',
  '【返し】「断られたあと、どんな気持ちだった？」を全員に聞く。断ることが悪ではないと確認する。',
  '【定着】4つのセリフを掲示。休み時間に使えたら帰りの会で報告。報告は言われた側から。'],
 caution:'断る役をやらせないと、断られる恐怖が消えません。ここを省略すると効果が出ないので、時間が足りない場合は誘う練習を削って断る練習を残してください。'},

{id:'y3', type:'SST', name:'あたたかい言葉とチクチク言葉', min:15, stage:1, open:0, targets:[15,16,18,21],
 skill:'言葉の線引きを学級で共有する',
 aim:'「嫌なことをされて辛い」「ばかにされて教室にいたくない」に対応します。気持ちの想像より先に、基準の共有が効きます。',
 steps:[
  '【教示】言葉カードを20枚用意する。「ドンマイ」「うざい」「すごいね」「またお前か」「べつに」「ありがとう」など。',
  '【分類】班でセーフ・アウト・微妙の3つに分ける。全体では、意見が割れたカードだけを話し合う。',
  '【基準】着地点は「言った側がセーフでも、言われた側がアウトと言ったらアウト」。この一文を模造紙に書く。',
  '【練習】微妙に分類された言葉を、言い方を変えて言い直す練習をする。',
  '【定着】以後の指導は、叱らずに掲示を指さすだけにする。'],
 caution:'教師が最初に正解を言わないでください。子どもが分類することに意味があります。割れたカードこそが、その学級の実際の争点です。'},

{id:'y4', type:'SST', name:'怒りの温度計', min:20, stage:1, open:1, targets:[16,17,18],
 skill:'手が出る前に止める',
 aim:'「暴力を受けて辛い」に複数名が該当する学級向け。加害側を叱る指導と並行して、全員に手順を渡します。',
 steps:[
  '【教示】怒りを0〜10で表す温度計を配る。「10になると手が出る」ことを確認する。',
  '【自己観察】最近の出来事を1つ書き、そのときの数字を書く。共有はしない。',
  '【方法】5を超えたときにやることを3つ決める（その場を離れる／数を数える／先生のところに行く）。学級で共通のものにする。',
  '【練習】ロールプレイ。「わざとぶつかられた」場面で、離れる練習を実際にやる。',
  '【定着】温度計を机に貼る。教師は「今いくつ？」とだけ聞く。'],
 caution:'書いた内容を発表させないでください。ここは自己開示の場ではありません。集める場合も回収しないほうが安全です。'},

{id:'y5', type:'SST', name:'「わからない」の言い方と受け止め方', min:15, stage:1, open:0, targets:[5,15],
 skill:'授業中に「わからない」と言う／それを受け止める',
 aim:'発言の安全が確保されていないと、学級会も中核層だけのものになります。自治の前提条件です。',
 steps:[
  '【教示】「わからない」には3種類あると教える。①どこがわからないかわからない ②途中まではわかる ③言葉の意味がわからない。',
  '【モデル】教師が「先生も、ここが今わからない」と実際に言う。大人が使わない言葉は定着しません。',
  '【練習】ペアで、算数の問題を1問使って「①〜③のどれか」を言う練習をする。',
  '【受け止め】聞いた側は「そこ、自分もかも」か「どこまでわかった？」のどちらかを返す。この2つだけ。',
  '【定着】以後、授業中に「わからない」が出たら、教師が必ず「今のが一番助かった。同じところで止まってる人？」と返して挙手させる。毎時間1回。'],
 caution:'冷やかしが出た瞬間の対応を先に決めておいてください。叱らずに「今の反応、もう一回見せて」と言うと笑いが止まります。'},

{id:'y6', type:'SST', name:'係活動での意見の言い方・頼み方', min:15, stage:2, open:0, targets:[31,38,39,33],
 skill:'集団の中で提案する・人に頼む',
 aim:'自治的な学級は「言い出せる子」の人数で決まります。係の相談タイムの前に置いてください。',
 steps:[
  '【教示】提案の型を3つ渡す。「〜したらどうかな」「〜で困ってるから、〜してほしい」「〜と〜、どっちがいい？」。',
  '【モデル】うまくいかない例を先に見せる。黙っている／全部自分で決める／「なんでもいい」と言う、の3つ。',
  '【練習】実際の係の課題で試す。架空の場面にしないこと。',
  '【返し】班の中で「いちばん動きやすかった言い方」を1つ選ぶ。',
  '【定着】月1回15分の係の相談タイムを時間割に入れる。教師は1分ずつ回って「何決まった？」とだけ聞く。'],
 caution:'意見を言うのが苦手な児童は、係の中の役割を記録係ではなく提案係に固定してください。意見を言うことを仕事にしてしまうのがいちばん早い。'}
];

function stageLevel(a){
  if(/自治的/.test(a.stage)) return 4;
  if(/中集団/.test(a.stage)) return 3;
  if(/小集団形成期$/.test(a.stage)) return 2;
  return 1;
}
function prescribe(a){
  var lv = stageLevel(a);
  var unsat = (a.groups['不満足群']||[]).length;
  var mixed = unsat + (a.groups['侵害行為認知群']||[]).length;
  var reasons = [];
  if(a.means.harm > a.norms.harm) reasons.push('被侵害得点の学級平均が全国平均を上回っています');
  if(unsat/a.n >= 0.25) reasons.push('不満足群が全体の4分の1を超えています');
  if(lv <= 2) reasons.push('学級集団の段階がまだ小集団形成期以前です');
  var hard = reasons.length>0;
  var soft = !hard && (mixed/a.n >= 0.25);
  if(soft) reasons.push('侵害行為認知群と不満足群の合計が全体の4分の1を超えています');

  var maxOpen = hard ? 1 : (soft ? 2 : (lv>=4 ? 3 : 2));

  var scored = EXERCISES.map(function(x){
    var s=0, hit=[];
    x.targets.forEach(function(i){ if(a.fc(i)>0){ s+=a.fc(i); hit.push(i); } });
    return {x:x, score:s, hit:hit, fit:(x.stage<=lv && x.open<=maxOpen), careful:(soft && x.open>=2)};
  });
  return {
    lv:lv, hard:hard, soft:soft, reasons:reasons, maxOpen:maxOpen,
    fit: scored.filter(function(r){ return r.fit && r.score>0; }).sort(function(p,q){ return q.score-p.score; }),
    held:scored.filter(function(r){ return !r.fit && r.score>0; }).sort(function(p,q){ return q.score-p.score; })
  };
}

function buildPlan(a){
  var out=[];
  PHASES.forEach(function(ph){
    var items = ACTIONS.filter(function(ac){ return ac.ph===ph.id && ac.when(a); }).map(function(ac){
      var tg = ac.target ? ac.target(a) : [];
      return {id:ac.id, t:ac.t, why:ac.why, steps:ac.steps, target:tg, targetLabel:ac.targetLabel||'対象'};
    });
    if(items.length) out.push({phase:ph, items:items});
  });
  return out;
}

/* 相談文の目的（テンプレート）。画面の選択肢と、buildPrompt の第6引数 opt.template に使う。 */
var PROMPT_TEMPLATES = [
 {id:'plan',     mark:'①', name:'学級経営の実行策',        note:'診断をもとに、明日からの実行策とエクササイズを出してもらう。'},
 {id:'exercise', mark:'②', name:'SGE・SSTの指導案',         note:'1時間分の指導案。自己開示の上限と段階の制約を必ず付ける。'},
 {id:'report',   mark:'③', name:'学年会・研究部会での報告', note:'学級全体の数字と変化だけ。個票は付けない。'},
 {id:'parents',  mark:'④', name:'保護者会・学級懇談会',     note:'学級全体の傾向だけ。個票も出席番号も付けない。'},
 {id:'pupil',    mark:'⑤', name:'個別の手立ての検討',       note:'選んだ1人の素点と所見だけを付ける。'},
 {id:'review',   mark:'⑥', name:'前回からの振り返り',       note:'2回分の変化から、続けること・やめることを考える。', needCmp:true}
];

/* buildPrompt(a, scope, withAsk, withItems, extra[, opt])
   第5引数までの呼び方は従来どおり（①学級経営の実行策）。
   opt：{ template:'plan'|'exercise'|'report'|'parents'|'pupil'|'review',
          activities:[{id,title,category}]（①②で参考として添える。GS.activityPicks の結果）,
          exercise:EXERCISES の id（②の題材。'' はおまかせ）, audience:'grade'|'research'（③）,
          roundSmall:true（④ 少人数を「数名」に）, pupil:出席番号（⑤）, withRaw:false（⑥ 素点も添える） }
   氏名は使わない。入るのは出席番号と得点だけ（④は番号も入れない）。 */
function buildPrompt(a, scope, withAsk, withItems, extra, opt){
  opt = opt || {};
  var tpl = PR_BUILD[opt.template] ? opt.template : 'plan';
  if(tpl==='review' && !a.cmp) tpl = 'plan';
  if(tpl!=='plan') return PR_BUILD[tpl](a, withAsk, withItems, extra, opt);

  var L=[], acts=prActs(opt.activities);
  L.push('あなたは学級集団づくりに詳しい教育心理の専門家です。以下は、ある小学校の1学級で実施したQ-U（学級満足度・学校生活意欲）調査の結果です。');
  L.push('個人が特定されないよう、氏名は出席番号に置き換えてあります。学校名・学級名・実施日は含みません。');
  L.push('');
  prClassLines(a, L);
  prFlagLines(a, L, withItems);
  if(a.cmp) prCmpLines(a, L, withItems);
  if(scope!=='summary') prPupilLines(a, L, scope);
  if(withItems) prItemLines(L);
  prExtraLines(L, extra, '■ 学級の事情（担任からの補足）');
  if(acts.length) prActLines(L, acts);
  prRxLines(a, L, prescribe(a));

  if(withAsk){
    L.push('■ お願いしたいこと');
    L.push('この学級を自治的な学級集団に育てるために、以下を出してください。');
    L.push('1. データから読める学級の構造（平均だけでなく、ばらつきと層の分かれ方に注目してください）。');
    L.push('2. 学級経営の工夫では扱えない、校内の組織で対応すべき所見があれば、出席番号を挙げて最初に指摘してください。');
    L.push('3. 明日から実行できる具体策。誰が・いつ・何分で・どんな言葉かけで行うかまで書いてください。抽象的な心構えは不要です。');
    L.push('4. 構成的グループエンカウンター（SGE）とソーシャルスキルトレーニング（SST）の具体的なエクササイズを、該当項目に対応づけて挙げてください。SGEは〈ねらい・手順・シェアリングの問い・注意点〉、SSTは〈教示・モデリング・リハーサル・フィードバック・定着化〉の5段階に分けて、そのまま学級で使える形で書いてください。上に示した自己開示の上限を必ず守り、超えるものは「今は見送る」として理由とともに示してください。');
    L.push('5. 対象となる児童は出席番号で示してください。');
    L.push('6. 効果の測り方。次回調査を待たずに2週間単位で確認できる指標にしてください。');
    if(a.cmp){
      L.push('7. 前回からの変化について、①この半年で効いたと考えられること ②効かなかったこと ③悪化した部分の原因として考えられる学級の出来事、を分けて述べてください。とくに2回続けて不満足群だった児童については、学級全体への施策では届かなかったものとして、個別の手立てを別立てで示してください。');
    }
    if(acts.length) L.push((a.cmp?8:7)+'. 上の「実践ナビにある活動」が使える場面があれば、活動名とカードIDを添えて示してください。自己開示の上限を超えるものは除いてください。');
    L.push('');
    L.push('順序は〈安全の確保 → 承認の配り直し → 主導権を渡す〉としてください。安全が確保されないまま自治的な活動を始めると、すでに力を持つ層がさらに強くなることに留意してください。');
  }
  return L.join('\n');
}

/* ── 相談文の部品（各テンプレートで共用） ── */
function prClassLines(a, L){
  L.push('■ 学級の概要');
  L.push('・人数：'+a.n+'名');
  L.push('・4群の分布：'+GROUP_ORDER.map(function(g){ return g+' '+(a.groups[g]||[]).length+'名'; }).join('／'));
  L.push('');
  L.push('■ 領域別の得点（学級平均／全国平均／満点）');
  DOMAINS.forEach(function(d){
    L.push('・'+d.name+'：'+r1(a.means[d.key])+' ／ '+r1(a.norms[d.key])+' ／ '+d.max+'点満点'
      +(d.rev?'（高いほど問題）':''));
  });
  L.push('・学校生活意欲（友達関係＋学習意欲＋学級の雰囲気）：'+r1(a.means.will)+' ／ 36点満点');
  L.push('・対人スキル（配慮＋関わり）：'+r1(a.means.skill)+' ／ 64点満点');
  L.push('・関わりのスキルのばらつき（標準偏差）：'+r1(a.sds.rel)+'　配慮のスキル：'+r1(a.sds.care));
  L.push('');
}
function prFlagLines(a, L, withItems){
  L.push('■ 項目別の該当人数（全'+a.n+'名中）');
  L.push('※肯定項目は2点以下、被侵害・ネットいじめ（項目16〜23）は3点以上を「該当」としています。');
  a.flags.filter(function(f){ return f.count>0; })
         .sort(function(x,y){ return y.count-x.count || x.no-y.no; })
         .forEach(function(f){
    L.push('・項目'+f.no+(withItems?'「'+f.text+'」':'')+'（'+f.domain.name+'）：'+f.count+'名');
  });
  L.push('');
}
function prMatrixLines(c, L){
  L.push('・群の移動（前回の群 → 今回の群：人数）');
  GROUP_ORDER.forEach(function(g){
    GROUP_ORDER.forEach(function(k){
      if(c.mtx[g][k]) L.push('　　'+g+' → '+k+'：'+c.mtx[g][k]+'名'+(g===k?'（変化なし）':''));
    });
  });
}
function prDomDelta(c){
  return DOMAINS.map(function(d){ var v=c.dDom[d.key]; return d.name+' '+(v>0?'+':'')+r1(v); }).join('／');
}
function prMovedItems(c, L, withItems){
  var mv = c.dItem.filter(function(x){ return Math.abs(x.d)>=2; }).sort(function(x,y){ return Math.abs(y.d)-Math.abs(x.d); });
  if(mv.length){
    L.push('・該当人数が2名以上動いた項目（前回 → 今回）');
    mv.forEach(function(x){ L.push('　　項目'+x.no+(withItems?'「'+x.text+'」':'')+'：'+x.prev+'名 → '+x.curr+'名'); });
  }
}
function prCmpLines(a, L, withItems){            // 出席番号つき（①⑥）
  var c=a.cmp;
  L.push('■ 前回調査との比較（同一学級・出席番号で'+c.pairs.length+'名を対応づけ）');
  L.push('・満足群の割合：'+Math.round(c.prevSat*100)+'% → '+Math.round(c.currSat*100)+'%');
  L.push('・不満足群の割合：'+Math.round(c.prevUnsat*100)+'% → '+Math.round(c.currUnsat*100)+'%');
  prMatrixLines(c, L);
  if(c.stayUnsat.length) L.push('・2回続けて不満足群だった児童：番号'+nos(c.stayUnsat.map(function(x){return x.b;})));
  L.push('・領域平均の変化：'+prDomDelta(c));
  prMovedItems(c, L, withItems);
  if(c.down.length) L.push('・悪い方に動いた児童：'+c.down.map(function(x){ return '番号'+x.no+'（'+x.lossText+'）'; }).join('、'));
  if(c.up.length)   L.push('・良い方に動いた児童：'+c.up.map(function(x){ return '番号'+x.no+'（'+x.gainText+'）'; }).join('、'));
  if(c.onlyCurr.length) L.push('・今回のみ在籍：番号'+nos(c.onlyCurr));
  if(c.onlyPrev.length) L.push('・前回のみ在籍：番号'+nos(c.onlyPrev));
  L.push('');
}
function prCmpClassLines(a, L, withItems){       // 学級全体の数字だけ（②③）
  var c=a.cmp;
  L.push('■ 前回調査との比較（学級全体。'+c.pairs.length+'名を対応づけ）');
  L.push('・満足群の割合：'+Math.round(c.prevSat*100)+'% → '+Math.round(c.currSat*100)+'%');
  L.push('・不満足群の割合：'+Math.round(c.prevUnsat*100)+'% → '+Math.round(c.currUnsat*100)+'%');
  prMatrixLines(c, L);
  L.push('・2回続けて不満足群：'+c.stayUnsat.length+'名／悪い方に動いた児童：'+c.down.length+'名／良い方に動いた児童：'+c.up.length+'名');
  if(c.onlyCurr.length || c.onlyPrev.length) L.push('・今回のみ在籍：'+c.onlyCurr.length+'名／前回のみ在籍：'+c.onlyPrev.length+'名');
  L.push('・領域平均の変化：'+prDomDelta(c));
  prMovedItems(c, L, withItems);
  L.push('');
}
function prRow(p){
  return '番号'+p.no+'｜'+p.group+'｜'+DOMAINS.map(function(d){ return p.s[d.key]; }).join('-')+'｜'+p.v.join(',');
}
function prPupilLines(a, L, scope){
  var list = scope==='all' ? a.pupils : a.concerns.map(function(c){ return c.p; });
  L.push('■ 個票（出席番号／4群／領域合計／39項目の素点）');
  L.push('領域合計の並び：友達関係・学習意欲・学級の雰囲気・承認・被侵害・ネットいじめ・配慮・関わり');
  L.push('素点は項目1から項目39の順です。');
  list.forEach(function(p){ L.push(prRow(p)); });
  L.push('');
  if(scope==='focus') L.push('※上記は、機械的な基準で所見がついた児童のみです。ほかの'+(a.n-list.length)+'名は基準に触れていません。');
  L.push('');
}
function prItemLines(L){
  L.push('■ 質問項目の文言');
  ITEMS.forEach(function(t,i){
    var d = DOMAINS.filter(function(x){ return (i+1)>=x.from && (i+1)<=x.to; })[0];
    L.push((i+1)+'. '+t+'（'+d.name+(d.rev?'・逆転':'')+'）');
  });
  L.push('');
}
function prExtraLines(L, extra, head){
  if(extra){ L.push(head); L.push(extra); L.push(''); }
}
function prRxLines(a, L, rx){
  L.push('■ エクササイズを選ぶうえでの制約');
  L.push('・推定される集団の発達段階：'+a.stage);
  L.push('・自己開示の上限：レベル'+rx.maxOpen+'（0=なし／1=浅い／2=中／3=深い）');
  if(rx.reasons.length) L.push('・判断の根拠：'+rx.reasons.join('。')+'。');
  L.push('・'+(rx.hard
    ? 'この状態で深い自己開示を求めるエクササイズは、傷つき体験を再現する恐れがあります。提案しないでください。'
    : rx.soft
      ? '自己開示をともなうエクササイズも実施できますが、組み合わせは教師が決める前提で提案してください。'
      : '自己開示をともなうエクササイズにも耐えられる状態ですが、発達段階を飛ばさないでください。'));
  L.push('');
}
/* 実践ナビの活動（GS.activityPicks の結果）。名前・カードID・分類だけを、長さと文字を絞って使う */
function prActs(list){
  var out=[];
  if(!list || typeof list.length!=='number') return out;
  for(var i=0;i<list.length && out.length<8;i++){
    var x=list[i]||{};
    var t=String(x.title==null?'':x.title).replace(/[\u0000-\u001F\u007F\s]+/g,' ').trim().slice(0,60);
    var id=String(x.id==null?'':x.id).replace(/[^A-Za-z0-9_\-]/g,'').slice(0,40);
    var cat=String(x.category==null?'':x.category).replace(/[\u0000-\u001F\u007F\s]+/g,' ').trim().slice(0,30);
    if(t) out.push({title:t, id:id, category:cat});
  }
  return out;
}
function prActLines(L, acts){
  L.push('■ 参考：学級づくり実践ナビにある活動');
  acts.forEach(function(x){
    var tag=[x.id?'カードID：'+x.id:'', x.category].filter(Boolean).join('／');
    L.push('・'+x.title+(tag?'（'+tag+'）':''));
  });
  L.push('');
}

/* ② SGE・SSTの指導案：学級全体の集計＋段階と自己開示の上限（必須）＋使える候補と見送るもの */
function prBuildExercise(a, withAsk, withItems, extra, o){
  var L=[], rx=prescribe(a), acts=prActs(o.activities);
  var fit=rx.fit.slice(0,8), pick=null;
  fit.forEach(function(r){ if(r.x.id===o.exercise) pick=r; });
  L.push('あなたは構成的グループエンカウンター（SGE）とソーシャルスキルトレーニング（SST）の実践に詳しい教育心理の専門家です。以下は、ある小学校の1学級で実施したQ-U（学級満足度・学校生活意欲）調査の、学級全体の集計です。');
  L.push('個人ごとの得点・出席番号・氏名・学校名・学級名・実施日は含みません。');
  L.push('');
  prClassLines(a, L);
  prFlagLines(a, L, withItems);
  if(a.cmp) prCmpClassLines(a, L, withItems);
  if(withItems) prItemLines(L);
  prExtraLines(L, extra, '■ 学級の事情（担任からの補足）');
  prRxLines(a, L, rx);
  L.push('■ この学級で使えるエクササイズの候補（段階と自己開示の上限で絞り込み済み）');
  if(fit.length) fit.forEach(function(r){
    L.push('・'+r.x.name+'（'+r.x.type+'／約'+r.x.min+'分／自己開示レベル'+r.x.open+'／対応する項目：'+r.hit.join('・')+'）'
      +(r.careful?'　※組み合わせは教師が決める':''));
  });
  else L.push('・該当項目に対応する候補はありません。');
  L.push('');
  if(rx.held.length){
    L.push('■ 今は見送るもの（項目には該当するが、段階か自己開示の上限に合わない）');
    rx.held.forEach(function(r){ L.push('・'+r.x.name+'（'+r.x.type+'／自己開示レベル'+r.x.open+'）'); });
    L.push('');
  }
  if(pick){
    var x=pick.x;
    L.push('■ 題材（教師が選んだもの）');
    L.push('・'+x.name+'（'+x.type+'／約'+x.min+'分／自己開示レベル'+x.open+'）');
    L.push('・ねらい：'+x.aim);
    L.push('・手順の骨子：'+x.steps.join(' ／ '));
    if(x.share && x.share.length) L.push('・シェアリングの問いの例：'+x.share.join(' ／ '));
    L.push('・注意：'+x.caution);
    L.push('');
  }
  if(acts.length) prActLines(L, acts);
  if(withAsk){
    L.push('■ お願いしたいこと');
    L.push(pick ? '上の題材で、この学級で実施する指導案を1本作ってください。'
                : '上の候補から、該当人数の多い項目に対応するものを1つ選び、この学級で実施する指導案を1本作ってください。選んだ理由を、対応する項目番号とともに最初に書いてください。');
    L.push('1. 学級活動1単位時間（45分）の指導案として、〈ねらい／対応する項目／準備物／展開（導入・インストラクション・エクササイズ・シェアリング・まとめ）と時間配分／教師の言葉かけ（そのまま読める台詞）／評価の観点（何を見取るか）〉の順に書いてください。');
    L.push('2. SGEの場合は、シェアリングの問いを2〜3個、具体的な言葉で示してください。時間が足りないときはエクササイズを短くし、シェアリングを残してください。');
    L.push('3. SSTの場合は、〈教示・モデリング・リハーサル・フィードバック・定着化〉の5段階に分けてください。フィードバックは、よかった点だけを返す形にしてください。');
    L.push('4. 始める前に「パスしてよい」と伝える台詞を入れてください。ペアや班の組み合わせは教師が決める前提で書いてください。');
    L.push('5. 自己開示の上限（レベル'+rx.maxOpen+'）を超える活動や問いは入れないでください。思いついた場合は指導案に入れず、末尾に「今は見送る」として理由とともに示してください。上の「今は見送るもの」も提案しないでください。');
    L.push('6. 同じスキルを場面を変えて3回扱えるよう、2回目・3回目の短い展開案（各10〜15分）を添えてください。');
    L.push('7. 実施後2週間で確かめる指標を、観察で分かる形で3つ挙げてください。');
    if(acts.length) L.push('8. '+(pick?'展開の中で':'題材は')+'上の「実践ナビにある活動」を使ってもかまいません。その場合は活動名とカードIDを示し、自己開示の上限を守ってください。');
  }
  return L.join('\n');
}

/* ③ 学年会・研究部会での報告：学級全体の数字と変化だけ。個票・出席番号は付けない */
function prBuildReport(a, withAsk, withItems, extra, o){
  var L=[], research = o.audience==='research', cnt={3:0,2:0,1:0};
  a.concerns.forEach(function(c){ cnt[c.lv]++; });
  L.push('あなたは学級経営と校内研究に詳しい教育心理の専門家です。以下は、ある小学校の1学級で実施したQ-U（学級満足度・学校生活意欲）調査の、学級全体の集計です。');
  L.push('個人ごとの得点・出席番号・氏名・学校名・学級名・実施日は含みません。');
  L.push('');
  prClassLines(a, L);
  L.push('■ 集団の段階と、個別の所見の人数');
  L.push('・推定される集団の発達段階：'+a.stage+'（'+a.stageWhy+'）');
  L.push('・機械的な基準で所見がついた児童：'+a.concerns.length+'名（至急 '+cnt[3]+'名／要確認 '+cnt[2]+'名／気に留める '+cnt[1]+'名）');
  L.push('');
  prFlagLines(a, L, withItems);
  if(a.cmp) prCmpClassLines(a, L, withItems);
  if(withItems) prItemLines(L);
  prExtraLines(L, extra, research ? '■ 研究の視点と、行った手立て（担任からの補足）' : '■ 学級の事情（担任からの補足）');
  if(withAsk){
    L.push('■ お願いしたいこと');
    if(research){
      L.push('この結果を、校内研究の部会（研究部会・校内研修）で報告するための文章を作ってください。');
      L.push('1. 分量はA4で1枚程度、です・ます調。見出しは〈研究の視点／学級の実態（調査の結果）／行った手立て／結果と考察／今後の課題〉としてください。行った手立ては担任の補足にあるものだけを使い、無ければ見出しだけ残して「（記入）」としてください。');
    } else {
      L.push('この結果を、学年会で報告するための文章を作ってください。');
      L.push('1. 分量はA4で1枚程度、です・ます調。見出しは〈調査の概要／学級の状態／'+(a.cmp?'前回からの変化／':'')+'成果と課題／学年で共有したいこと〉としてください。');
    }
    L.push('2. 数値は上に示したものだけを使い、新しい数値を推測で作らないでください。');
    L.push('3. 項目は'+(withItems?'「項目16（嫌なことをされて辛い）」のように、番号と内容を併記してください':'項目番号で示してください')+'。ほかの学級とも同じ項目で比べられるようにするためです。');
    L.push('4. 個人が特定される書き方はしないでください。個々の児童の様子には触れず、所見のついた児童は人数だけで扱ってください。');
    L.push('5. 「雰囲気がよくなった」のような印象ではなく、どの領域・項目がどれだけ動いたか（または全国平均とどれだけ違うか）で書いてください。');
    L.push('6. 課題には、次の調査までに確かめる指標を添えてください。');
  }
  return L.join('\n');
}

/* ④ 保護者会・学級懇談会：学級全体の傾向だけ。個票も出席番号も付けない。少人数は「数名」に丸められる */
function prBuildParents(a, withAsk, withItems, extra, o){
  var L=[], rd = o.roundSmall!==false, n=a.n;
  function rate(k, total){                       // 項目：割合で示す（人数は丸めるときは出さない）
    if(!k) return 'いない';
    var w=Math.round(k/total*10), s = w>=10 ? 'ほぼ全員' : w<1 ? '1割未満' : '約'+w+'割';
    return rd ? s : s+'（'+k+'名）';
  }
  function share(k, total){ return (rd && k>0 && k<5) ? '数名' : rate(k, total); }   // 群：少人数は「数名」
  L.push('あなたは学級集団づくりに詳しい教育心理の専門家で、保護者への伝え方にも通じています。以下は、ある小学校の1学級で実施したQ-U（学級満足度・学校生活意欲）調査の、学級全体の傾向です。');
  L.push('個人ごとの得点や氏名、学校名・学級名・実施日は含みません。'+(rd?'少人数の群は人数を「数名」とまとめ、':'')+'項目はおよその割合で示してあります。');
  L.push('');
  L.push('■ 学級の概要');
  L.push('・人数：'+n+'名');
  L.push('・学級への満足感による4つの群：'+GROUP_ORDER.map(function(g){ return g+' '+share((a.groups[g]||[]).length, n); }).join('／'));
  L.push('・推定される集団の発達段階：'+a.stage+'（'+a.stageWhy+'）');
  L.push('');
  L.push('■ 領域ごとの傾向（学級平均／全国平均）');
  DOMAINS.forEach(function(d){
    var v=a.means[d.key], m=a.norms[d.key], diff=v-m, near=Math.abs(diff)<d.max*0.03, good = d.rev ? diff<0 : diff>0;
    L.push('・'+d.name+(d.rev?'（低いほど良好）':'')+'：'+r1(v)+' ／ '+r1(m)+'　'
      +(near ? '全国平均とほぼ同じ' : '全国平均より'+(diff>0?'高い':'低い')+(good?'（良好）':'（課題）')));
  });
  L.push('');
  var pos = a.flags.filter(function(f){ return f.no<REV_FROM || f.no>REV_TO; });
  var strong = pos.slice().sort(function(x,y){ return x.count-y.count || x.no-y.no; }).slice(0,3);
  var weak = pos.filter(function(f){ return f.count>=2; }).sort(function(x,y){ return y.count-x.count || x.no-y.no; }).slice(0,3);
  L.push('■ 多くの子が肯定的に答えたこと');
  strong.forEach(function(f){ L.push('・「'+f.text+'」（そう答えなかった子：'+rate(f.count, n)+'）'); });
  L.push('');
  if(weak.length){
    L.push('■ 肯定的に答えなかった子が比較的多いこと');
    weak.forEach(function(f){ L.push('・「'+f.text+'」（そう答えなかった子：'+rate(f.count, n)+'）'); });
    L.push('');
  }
  L.push('※嫌な思いやネット上のトラブルに関する項目は、項目ごとの数値を示していません。');
  L.push('');
  if(a.cmp){
    var c=a.cmp, pn=c.pairs.length+c.onlyPrev.length;
    L.push('■ 前回からの変化（学級全体）');
    L.push('・満足群：'+share(Math.round(c.prevSat*pn), pn)+' → '+share((a.groups['満足群']||[]).length, n));
    L.push('・不満足群：'+share(Math.round(c.prevUnsat*pn), pn)+' → '+share((a.groups['不満足群']||[]).length, n));
    L.push('・領域平均の変化：'+prDomDelta(c));
    L.push('');
  }
  prExtraLines(L, extra, '■ 学級の事情（担任からの補足）');
  if(withAsk){
    L.push('■ お願いしたいこと');
    L.push('この結果をもとに、保護者会（学級懇談会）で担任が話す内容を作ってください。');
    L.push('1. 5分程度で話せる分量の、話し言葉の原稿にしてください。');
    L.push('2. 構成は〈学級のよいところ → 今、学級で取り組んでいること → ご家庭にお願いしたいこと〉の順にしてください。取り組んでいることは担任の補足にあるものを使い、無ければ上の傾向から考えられる取り組みを、断定せずに示してください。');
    L.push('3. 個人が特定される話し方はしないでください。人数は「多くの子」「約◯割」「数名」のように丸め、少人数について具体的な人数を言わないでください。特定の子の様子には触れないでください。');
    L.push('4. 「不満足群」「被侵害得点」などの調査の用語はそのまま使わず、保護者に伝わる言葉に言い換えてください。');
    L.push('5. いじめや嫌な思いに関わる内容は、数値を示さず、気になる様子があれば学校として早めに対応していることと、相談の窓口の案内にとどめてください。');
    L.push('6. 不安をあおる言い方や、子どもどうしを比べる言い方は避けてください。');
    L.push('7. 最後に、保護者から出そうな質問を3つと、その答え方の例を添えてください。');
  }
  return L.join('\n');
}

/* ⑤ 個別の手立て：選んだ1人の素点と所見だけ（比べるための学級平均は付ける） */
function prBuildPupil(a, withAsk, withItems, extra, o){
  var L=[], rx=prescribe(a), p=null, con=null, fl=[], i;
  a.pupils.forEach(function(x){ if(String(x.no)===String(o.pupil)) p=x; });
  if(!p) p = a.concerns.length ? a.concerns[0].p : a.pupils[0];
  a.concerns.forEach(function(c){ if(c.p===p) con=c; });
  for(i=1;i<=39;i++) if(isFlag(i, p.v[i-1])) fl.push(i);
  L.push('あなたは学級集団づくりと教育相談に詳しい教育心理の専門家です。以下は、ある小学校の1学級で実施したQ-U（学級満足度・学校生活意欲）調査のうち、1人の児童の回答と、比べるための学級全体の平均です。');
  L.push('氏名は出席番号に置き換えてあります。ほかの児童の得点・学校名・学級名・実施日は含みません。');
  L.push('');
  L.push('■ 学級の概要（比べるため）');
  L.push('・人数：'+a.n+'名／推定される集団の発達段階：'+a.stage);
  L.push('・この学級の自己開示の上限：レベル'+rx.maxOpen+'（0=なし／1=浅い／2=中／3=深い）');
  L.push('');
  L.push('■ 対象の児童（番号'+p.no+'）');
  L.push('・4群：'+p.group);
  L.push('・領域ごとの合計（本人／学級平均／全国平均／満点）');
  DOMAINS.forEach(function(d){
    L.push('　　'+d.name+'：'+p.s[d.key]+' ／ '+r1(a.means[d.key])+' ／ '+r1(a.norms[d.key])+' ／ '+d.max+(d.rev?'（高いほど問題）':''));
  });
  L.push('・学校生活意欲：'+p.s.will+' ／ 36（学級平均 '+r1(a.means.will)+'）');
  L.push('・対人スキル：'+p.s.skill+' ／ 64（学級平均 '+r1(a.means.skill)+'）');
  L.push('・該当した項目（肯定項目は2点以下、項目16〜23は3点以上）：'
    +(fl.length ? fl.map(function(k){ return '項目'+k+(withItems?'「'+ITEMS[k-1]+'」':'')+'（'+p.v[k-1]+'点）'; }).join('、') : 'なし'));
  L.push('・39項目の素点（項目1から順に）：'+p.v.join(','));
  L.push('');
  L.push('■ 機械的な基準で出た所見');
  if(con) con.findings.forEach(function(f){ L.push('・'+f.t); });
  else L.push('・基準に触れた所見はありません。');
  L.push('');
  if(a.cmp){
    var pair=null;
    a.cmp.pairs.forEach(function(x){ if(String(x.no)===String(p.no)) pair=x; });
    L.push('■ 前回の調査との比べ（この児童のみ）');
    if(pair){
      L.push('・4群：'+pair.a.group+' → '+pair.b.group);
      L.push('・領域ごとの合計の変化：'+DOMAINS.map(function(d){ return d.name+' '+pair.a.s[d.key]+'→'+pair.b.s[d.key]; }).join('／'));
      L.push('・前回の素点：'+pair.a.v.join(','));
    } else L.push('・前回の調査には、この番号の回答がありません。');
    L.push('');
  }
  if(withItems) prItemLines(L);
  prExtraLines(L, extra, '■ この児童について担任が把握していること（補足）');
  if(withAsk){
    L.push('■ お願いしたいこと');
    L.push('この児童（番号'+p.no+'）への個別の手立てを考えたいので、次のことを出してください。');
    L.push('1. 回答から読み取れる状態。高い領域と低い領域、回答どうしの食い違い（例：友達関係は高いのに被侵害も高い）に注目してください。');
    L.push('2. 校内の組織（いじめ対策・教育相談・特別支援）で扱うべき兆候があれば、最初に指摘してください。');
    L.push('3. 本人への聞き取りの進め方。最初の一言、聞く順序、避ける言い方を具体的な言葉で示してください。「アンケートを見た」とは伝えない前提にしてください。');
    L.push('4. 学級の中でできる手立て（座席・班・係・声かけ・授業中の指名）を、明日から2週間の範囲で示してください。');
    L.push('5. 2週間で確かめる指標を、観察で分かる形で3つ挙げてください。');
    L.push('6. 保護者・前担任・校内の関係者と共有するときの伝え方。本人の性格の問題として伝えない形にしてください。');
    L.push('学級全体で行う活動を提案する場合は、自己開示の上限（レベル'+rx.maxOpen+'）を超えないでください。');
  }
  return L.join('\n');
}

/* ⑥ 前回からの振り返り（2回比較のときだけ）：変化の全体＋動いた児童の領域合計 */
function prBuildReview(a, withAsk, withItems, extra, o){
  var L=[], c=a.cmp, rx=prescribe(a);
  var focus = c.stayUnsat.concat(c.down.filter(function(x){ return c.stayUnsat.indexOf(x)<0; }));
  L.push('あなたは学級集団づくりに詳しい教育心理の専門家です。以下は、ある小学校の1学級で、期間をあけて2回実施したQ-U（学級満足度・学校生活意欲）調査の比べです。');
  L.push('個人が特定されないよう、氏名は出席番号に置き換えてあります。学校名・学級名・実施日は含みません。');
  L.push('');
  prClassLines(a, L);
  prCmpLines(a, L, withItems);
  if(focus.length){
    L.push('■ 2回続けて不満足群だった児童・悪い方に動いた児童（前回 → 今回）');
    L.push('領域合計の並び：友達関係・学習意欲・学級の雰囲気・承認・被侵害・ネットいじめ・配慮・関わり');
    focus.forEach(function(x){
      L.push('番号'+x.no+'｜'+x.a.group+' → '+x.b.group+'｜'
        +DOMAINS.map(function(d){ return x.a.s[d.key]; }).join('-')+' → '+DOMAINS.map(function(d){ return x.b.s[d.key]; }).join('-'));
      if(o.withRaw){ L.push('　前回の素点：'+x.a.v.join(',')); L.push('　今回の素点：'+x.b.v.join(',')); }
    });
    L.push('');
  }
  if(withItems) prItemLines(L);
  prExtraLines(L, extra, '■ この期間に行ったこと・学級の事情（担任からの補足）');
  prRxLines(a, L, rx);
  if(withAsk){
    L.push('■ お願いしたいこと');
    L.push('前回から今回までの取り組みを振り返り、次の期間の計画を立てたいので、次のことを出してください。');
    L.push('1. この期間に効いたと考えられること。根拠にした領域・項目の変化を示してください。');
    L.push('2. 効かなかったこと、または副作用が考えられること。');
    L.push('3. 悪化した部分について、原因として考えられる学級の出来事（席替え・班替え・行事など）。複数の児童が同じ時期に悪化していれば、個人ではなく学級の出来事として扱ってください。');
    L.push('4. 2回続けて不満足群だった児童については、学級全体への施策では届かなかったものとして、個別の手立てを別立てで示してください。対象は出席番号で示してください。');
    L.push('5. 次の期間に「続けること」「やめること」「新しく始めること」を、それぞれ3つまでに絞って示してください。');
    L.push('6. 次の調査を待たずに、2週間ごとに確かめる指標。');
    L.push('エクササイズを提案する場合は、上の自己開示の上限を守ってください。');
  }
  return L.join('\n');
}

var PR_BUILD = {exercise:prBuildExercise, report:prBuildReport, parents:prBuildParents, pupil:prBuildPupil, review:prBuildReview};

/* ══ 7b. 匿名化チェック ─────────────────
   補足欄と生成後の本文から、氏名・学校名・学級名・連絡先らしき文字列を探す（画面には触れない）。
   誤検出を減らすための約束：
   ・名簿から作る語は2文字以上だけ。かなだけの語は、前後が語の切れ目（かな以外・助詞・敬称）のときだけ当てる。
   ・「ある小学校」「市内の学校」「小集団」「10-11-12（得点の並び）」のような一般的な書き方には反応しない。
   返す位置は元の文字列での位置。読み替え（全角英数→半角、カタカナ→ひらがな、英大文字→小文字）は
   1文字対1文字なので、位置はずれない。 ── */
var PR_KJ = '\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF\\uD800-\\uDFFF々〆ヶ';   // 漢字（文字クラスの中身）
var reKJ = new RegExp('['+PR_KJ+']');
function prFoldA(s){
  return String(s==null?'':s).replace(/[！-～]/g,function(c){ return String.fromCharCode(c.charCodeAt(0)-0xFEE0); })
                             .replace(/　/g,' ');
}
function prFoldK(s){
  return prFoldA(s).replace(/[ァ-ヶ]/g,function(c){ return String.fromCharCode(c.charCodeAt(0)-0x60); })
                   .replace(/[A-Z]/g,function(c){ return c.toLowerCase(); });
}
function prIsKJ(c){ return !!c && reKJ.test(c); }
function prIsHira(c){ return !!c && /[ぁ-ゖゝゞ]/.test(c); }
function prIsKata(c){ return !!c && /[ァ-ヺー-ヾ]/.test(c); }
function prIsKanaF(c){ return !!c && /[ぁ-ゖゝゞー]/.test(c); }   // 読み替え後のかな
function prIsKKA(c){ return prIsKJ(c) || prIsKata(c) || /[A-Za-z0-9]/.test(c||''); }
function prWords(s){ return s.split(' '); }

/* 名簿の氏名から、照らし合わせる語を作る。
   姓・名に区切りがあればそれぞれ、無ければ文字種の切れ目（漢字→かな）で分け、
   漢字だけで区切りも無いときは、頭と末尾の2〜3文字を姓・名の候補にする。 */
var PR_NAME_STOP = prWords('男子 女子 転入 転出 欠席 未回答 未実施 番号 出席番号 氏名 名前 なし 平均 合計 小計 備考 特支 通級 学級 児童 生徒 見学 ふりがな 性別');
function prScripts(s){
  var out=[], cur='', ck='';
  for(var i=0;i<s.length;i++){
    var c=s[i], k = prIsKJ(c)?'k' : prIsHira(c)?'h' : c==='ー'?'L' : prIsKata(c)?'K' : /[A-Za-z]/.test(c)?'a' : '';
    if(k==='L'){ if(cur) cur+=c; continue; }
    if(!k){ if(cur) out.push(cur); cur=''; ck=''; continue; }
    if(ck && k!==ck){ out.push(cur); cur=''; }
    cur+=c; ck=k;
  }
  if(cur) out.push(cur);
  return out;
}
function nameTokens(pupils, prevPupils){
  var map={}, order=[];
  function add(raw, no, prev){
    var t=prFoldK(raw);
    if(t.length<2 || PR_NAME_STOP.indexOf(raw)>=0 || PR_NAME_STOP.indexOf(t)>=0) return;
    var e=map[t]; if(!e){ e=map[t]={t:t, raw:raw, nos:[], pnos:[]}; order.push(e); }
    var arr = prev ? e.pnos : e.nos;
    if(arr.indexOf(no)<0) arr.push(no);
  }
  function addName(p, prev){
    var s=prFoldA(p && p.name || '').replace(/[0-9]+/g,' ');
    var chunks=s.split(new RegExp('[^A-Za-z\\u3041-\\u3096\\u309D\\u309E\\u30A1-\\u30FA\\u30FC-\\u30FE'+PR_KJ+']+')).filter(Boolean);
    if(!chunks.length) return;
    add(chunks.join(''), p.no, prev);                                     // 氏名の全部
    if(chunks.length>1){ chunks.forEach(function(c){ add(c, p.no, prev); }); return; }   // 姓・名
    var segs=prScripts(chunks[0]);
    if(segs.length>1){
      add(segs[0], p.no, prev); add(segs.slice(1).join(''), p.no, prev);
      segs.forEach(function(g){ add(g, p.no, prev); });
    } else if(prIsKJ(chunks[0].charAt(0)) && chunks[0].length>=3){
      var w=chunks[0], L=w.length;
      for(var k=2;k<=Math.min(3,L-1);k++){ add(w.slice(0,k), p.no, prev); add(w.slice(L-k), p.no, prev); }
    }
  }
  (pupils||[]).forEach(function(p){ addName(p,false); });
  (prevPupils||[]).forEach(function(p){ addName(p,true); });
  return order;
}

var PR_LP = 'はがをにとのもへやで';                         // かなの名前の直前に来てよい助詞
var PR_RP = prWords('さん くん ちゃん さま たち って まで より しか こそ など が は を に と の も へ や で か ね よ だ');
var PR_HON = prWords('さん くん ちゃん さま 様 君 氏 先生');      // 置き換えの範囲に含める敬称
function prNameHits(F, tokens){
  var out=[];
  (tokens||[]).forEach(function(tk){
    var t=tk.t, kana=/^[ぁ-ゖゝゞー]+$/.test(t), alpha=/^[a-z]+$/.test(t);
    for(var i=F.indexOf(t); i>=0; i=F.indexOf(t,i+1)){
      var e=i+t.length, pc=F.charAt(i-1), nc=F.charAt(e);
      if(kana){
        if(prIsKanaF(pc) && PR_LP.indexOf(pc)<0) continue;
        if(prIsKanaF(nc) && !PR_RP.some(function(w){ return F.substr(e,w.length)===w; })) continue;
      } else if(alpha && (/[a-z0-9]/.test(pc) || /[a-z0-9]/.test(nc))) continue;
      for(var k=0;k<PR_HON.length;k++){ if(F.substr(e,PR_HON[k].length)===PR_HON[k]){ e+=PR_HON[k].length; break; } }
      out.push({kind:'name', start:i, end:e, key:t, nos:tk.nos.slice(), pnos:tk.pnos.slice(), pri:5});
    }
  });
  return out;
}

/* 学校名：「◯◯小学校」「◯◯学園」「◯◯小」。一般的な言い方（公立・市内・ある など）は除く。 */
var PR_SCH_STOP = prWords('公立 私立 国立 市立 県立 区立 町立 村立 都立 府立 道立 近隣 近く 地元 地域 全国 全 各 本 当 該当 同 他 別 前 元 旧 新 次 隣 隣接 一般 普通 通常 附属 付属 夜間 進学 進学先 出身 系列 市内 町内 村内 区内 県内 都内 府内 道内 管内 域内 校区内 学区内 小 中 大 高 小中 各地 近所 周辺 地方 都市部 郡部 山間部');
var PR_SCH_HSTOP = prWords('ある この その あの どの おなじ こんな そんな あんな どんな いろんな おおきな ちいさな ほか べつ となり ちかく ふつう いい よい');
var PR_ABBR_STOP = prWords('大小 最小 縮小 極小 弱小 過小 矮小 中小 微小 狭小 短小 軽小 群小 卑小');
function prSchoolHits(A){
  var out=[], re=/特別支援学校|養護学校|小中学校|小学校|中学校|義務教育学校|学園|小学部|中学部/g, m;
  while((m=re.exec(A))){
    var s=m.index, e=s+m[0].length, j=s, c=A.charAt(s-1);
    if(prIsKKA(c)){
      while(j>0 && s-j<12 && prIsKKA(A.charAt(j-1))) j--;
      if(PR_SCH_STOP.indexOf(A.slice(j,s))<0) out.push({kind:'school', start:j, end:e, pri:3});
    } else if(prIsHira(c) && /^(小中学校|小学校|中学校)$/.test(m[0])){
      while(j>0 && s-j<8 && prIsHira(A.charAt(j-1))) j--;
      var run=A.slice(j,s), cut=-1;
      for(var q=0;q<run.length;q++) if('のはがをにでもへや'.indexOf(run.charAt(q))>=0) cut=q;
      var pre=run.slice(cut+1);
      if(pre.length<2 || PR_SCH_HSTOP.indexOf(pre)>=0) continue;
      if(cut<0 && prIsKJ(A.charAt(j-1))) continue;                       // 「楽しい小学校」のような送りがな
      out.push({kind:'school', start:s-pre.length, end:e, pri:3});
    }
  }
  re=/小/g;
  while((m=re.exec(A))){                                                  // 「◯◯小」
    var t=m.index, nc=A.charAt(t+1), k2=t;
    if(nc && (prIsKJ(nc) || prIsKata(nc) || (prIsHira(nc) && 'のでにはがへとやもを'.indexOf(nc)<0))) continue;  // 小学校・小集団・小さい など
    while(k2>0 && t-k2<8 && prIsKJ(A.charAt(k2-1))) k2--;
    var p2=A.slice(k2,t);
    if(!p2 || (p2.length===1 && '東西南北'.indexOf(p2)<0)) continue;
    if(PR_ABBR_STOP.indexOf(A.slice(t-1,t+1))>=0 || PR_SCH_STOP.indexOf(p2)>=0) continue;
    out.push({kind:'school', start:k2, end:t+1, pri:3});
  }
  return out;
}

/* 市区町村名＋学校：「◯◯市立…学校」「◯◯市の小学校」「◯◯町教育委員会」など */
var PR_PLACE_STOP = prWords('地区 学区 校区 市区 都市 町村 市町 同市 本市 当市 各市 他市 区市 全市 全県 本県 当県 同県 各県 他県 都道府県 道府県 府県 市町村 区町村 同町 本町 当町 各町 他町 同村 本村 隣町 隣市 隣県 近隣市 管区 特別区 行政区 下町 城下町 門前町 宿場町 港町 首都 中核市 政令市');
var PR_SCH_ALT = '特別支援学校|小中学校|小学校|中学校|義務教育学校|学校|学園';
var rePlace1 = new RegExp('(['+PR_KJ+']{1,6}[都道府県市区町村])立['+PR_KJ+']{0,8}(?:'+PR_SCH_ALT+')','g');
var rePlace2 = new RegExp('(['+PR_KJ+']{1,6}[市区町村])(?:内の|内|の|にある)?(?:'+PR_SCH_ALT+'|教育委員会|教委)','g');
function prPlaceHits(A){
  var out=[];
  [rePlace1, rePlace2].forEach(function(re){
    var m; re.lastIndex=0;
    while((m=re.exec(A))){ if(PR_PLACE_STOP.indexOf(m[1])<0) out.push({kind:'place', start:m.index, end:m.index+m[0].length, pri:3}); }
  });
  return out;
}

/* 学級名：「5年2組」「五年二組」「5-2」「5の2」。得点の並び（10-11-12）や「2-3人」には反応しない。 */
function prRoomHits(A){
  var out=[], m;
  var re1=/(第[ \t]*)?([0-9]{1,2}|[一二三四五六])[ \t]*学?年[ \t]*([0-9]{1,2}|[一二三四五六七八九十]|[A-Za-z]|[いろはにほへと])[ \t]*組/g;
  while((m=re1.exec(A))) out.push({kind:'room', start:m.index, end:m.index+m[0].length, pri:3});
  var re2=/[1-6][ \t]?[-‐−ー―の][ \t]?[1-9]/g;
  while((m=re2.exec(A))){
    var s=m.index, e=s+m[0].length, pc=A.charAt(s-1), nc=A.charAt(e);
    re2.lastIndex=s+1;
    if(/[0-9.,\/:\-‐−ー―#A-Za-z]/.test(pc) || (pc && '第問項号№'.indexOf(pc)>=0)) continue;
    if(/[0-9.,\/:%\-‐−ー―]/.test(nc) || (nc && '人名分回時日月年点個枚歳才週割倍位問項号台冊本秒'.indexOf(nc)>=0)) continue;
    out.push({kind:'room', start:s, end:e, pri:3});
  }
  return out;
}

/* 電話番号（10〜11桁）とメールアドレス */
function prContactHits(A){
  var out=[], m, re=/0[0-9]{1,4}[-‐−ー―() \t]{0,2}[0-9]{1,4}[-‐−ー―() \t]{0,2}[0-9]{3,4}/g;
  while((m=re.exec(A))){
    var s=m.index, e=s+m[0].length, d=m[0].replace(/[^0-9]/g,'').length;
    if(/[0-9\-‐−]/.test(A.charAt(s-1)) || /[0-9\-‐−]/.test(A.charAt(e)) || d<10 || d>11){ re.lastIndex=s+1; continue; }
    out.push({kind:'phone', start:s, end:e, pri:4});
  }
  re=/[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)+/g;
  while((m=re.exec(A))) out.push({kind:'mail', start:m.index, end:m.index+m[0].length, pri:4});
  return out;
}

/* 名簿に無い人名：「◯◯さん」「◯◯くん」「◯◯先生」。続柄・役職などの一般的な呼び方は除く。 */
var PR_PER_STOP = prWords('皆 母 父 兄 姉 弟 妹 奥 娘 息子 子 孫 嫁 婿 叔父 叔母 伯父 伯母 祖父 祖母 親御 隣 本人 相手 先方 友達 友人 担任 副担任 前担任 元担任 新担任 学年主任 研究主任 教頭 副校長 養護 専科 学年 管理職 主幹 教務 生徒指導 教育相談 特別支援 通級 音楽 図工 体育 理科 算数 国語 社会 英語 外国語 家庭科 書写 生活科 図書 少人数 交換 学級 若手 先輩 後輩 同僚 保健 学童 塾 学校医 用務 給食 事務 栄養 司書 地域 見守り 苦労 馳走 世話 愁傷 諸 殿 各位 実習生 転校生 転入生 上級生 下級生 中学生 高校生 大学生 卒業生 新入生 保育士 栄養士 弁護士 消防士 博士 心理士 臨床心理士 介助 支援 講師 民生委員 '
  +'ママ パパ コーチ ドクター ナース シェフ マスター ゲスト スタッフ メンバー ボランティア サポーター ヘルパー カウンセラー ドライバー クラス チーム '
  +'alt aet jte pta ict sc ssw mr mrs ms dr');
var PR_PER_HSTOP = prWords('みな みんな おかあ おとう おにい おねえ おばあ おじい おば おじ おく おこ あか ねえ にい かあ とう ばあ じい おまわり おいしゃ おとなり おつかれ ごくろう おかげ ごちそう おせわ おだいじ おきゃく おたがい おきのどく ぼく わたし おれ あたし だれ どなた ねこ いぬ たく ぎょう あり いか おう かみ ほとけ ひめ との');   // ひらがなは末尾で照合（「人がたくさん」など）
var PR_PER_SUF = '員師者長任頭事家官医屋店社局署所院園館会係方族';
var PR_HON_NEXT = PR_RP.concat(prWords('ち み じ な'));         // 敬称のあとに続いてよいかな（「さまざま」「たくさんいる」を除くため）
var rePer = new RegExp('(['+PR_KJ+']{1,5}|[\\u30A1-\\u30FA\\u30FC]{2,8}|[\\u3041-\\u3096]{2,5}|[A-Za-z]{2,12})[ \\t]?(さん|くん|ちゃん|君|先生|せんせい|様|さま|氏)','g');
function prPersonHits(A){
  var out=[], m; rePer.lastIndex=0;
  while((m=rePer.exec(A))){
    var s=m.index, run=m[1], hon=m[2], pc=A.charAt(s-1), c0=run.charAt(0);
    rePer.lastIndex=s+1;
    var cls = prIsKJ(c0)?'k' : prIsKata(c0)?'K' : prIsHira(c0)?'h' : 'a';
    if((cls==='k' && prIsKJ(pc)) || (cls==='K' && prIsKata(pc)) || (cls==='a' && /[A-Za-z0-9]/.test(pc))) continue;   // もっと長い語の一部
    if(cls==='h' && prIsHira(pc) && PR_LP.indexOf(pc)<0) continue;
    if(cls==='k' && run.length===1 && !/^(さん|くん|ちゃん|君)$/.test(hon)) continue;     // 「お客様」「お陰様」など
    var e=s+m[0].length;
    if(prIsHira(A.charAt(e)) && !PR_HON_NEXT.some(function(w){ return A.substr(e,w.length)===w; })) continue;
    if(/^(様|君|氏)$/.test(hon) && prIsKJ(A.charAt(e))) continue;                       // 様子・様式・氏名 など
    if(/^(様|さま)$/.test(hon) && cls==='k' && '多同一模異仕有今上神仏王奥皆客子様'.indexOf(run.charAt(run.length-1))>=0) continue;  // 多種多様 など
    if(PR_PER_STOP.indexOf(run.toLowerCase())>=0) continue;
    if(cls==='h' && PR_PER_HSTOP.some(function(w){ return run.slice(-w.length)===w; })) continue;
    if(cls==='k' && PR_PER_SUF.indexOf(run.charAt(run.length-1))>=0) continue;        // 「支援員さん」「校長先生」など
    out.push({kind:'person', start:s, end:s+m[0].length, key:prFoldK(run), hon:hon, pri:2});
  }
  return out;
}

/* 出席番号（保護者向けなど、番号も出さない相談文で使う） */
function prNumberHits(A){
  var out=[], m, re=/(?:出席)?番号[ \t]*[0-9]+|[0-9]+[ \t]*番(?=$|[のさくちはがをにともや、。,. \t\n）)」])/g;
  while((m=re.exec(A))) out.push({kind:'number', start:m.index, end:m.index+m[0].length, pri:1});
  return out;
}

/* 文字列を調べて、当たりを位置の順に返す。
   opt.tokens：nameTokens() の結果／opt.ignore：{key:true}「このまま使う」とした語／opt.noNumbers：出席番号も当てる */
function scanPII(text, opt){
  opt = opt||{};
  var O=String(text==null?'':text), A=prFoldA(O), F=prFoldK(O), ign=opt.ignore||{};
  var main = prNameHits(F, opt.tokens).concat(prSchoolHits(A), prPlaceHits(A), prRoomHits(A), prContactHits(A));
  var weak = prPersonHits(A).concat(opt.noNumbers ? prNumberHits(A) : []);
  function keep(h){ h.text=O.slice(h.start,h.end); if(!h.key) h.key=prFoldK(h.text); return !ign[h.key]; }
  var kept=[];
  function take(list, cmp){
    list.filter(keep).sort(cmp).forEach(function(h){
      if(!kept.some(function(k){ return h.start<k.end && k.start<h.end; })) kept.push(h);
    });
  }
  // 重なったら長いほうを残す（学校名の中の名前の一部などは学校名として扱う）。人名らしき書き方・番号は最後に足す
  take(main, function(x,y){ return ((y.end-y.start)-(x.end-x.start)) || (y.pri-x.pri) || (x.start-y.start); });
  take(weak, function(x,y){ return (y.pri-x.pri) || ((y.end-y.start)-(x.end-x.start)) || (x.start-y.start); });
  return kept.sort(function(x,y){ return x.start-y.start; });
}
/* 同じ語の当たりを1行にまとめる：[{kind, key, text, hit, spans:[{start,end}]}] */
function groupPII(hits){
  var g=[], idx={};
  (hits||[]).forEach(function(h){
    var k=h.kind+'\u0000'+h.key;
    if(idx[k]==null){ idx[k]=g.length; g.push({kind:h.kind, key:h.key, text:h.text, hit:h, spans:[]}); }
    g[idx[k]].spans.push({start:h.start, end:h.end});
  });
  return g;
}
/* 当たりごとの直し方：[{label, value}]（value が '' なら削除）。opt.noNumbers のときは番号に置き換えない */
function piiFixes(h, opt){
  opt = opt||{};
  var f=[], v;
  if(h.kind==='name'){
    var c = opt.noNumbers ? [] : (h.nos||[]).map(function(n){ return '番号'+n; })
      .concat((h.pnos||[]).filter(function(n){ return (h.nos||[]).indexOf(n)<0; }).map(function(n){ return '前回の番号'+n; }));
    if(c.length && c.length<=3) c.forEach(function(x){ f.push({label:x+'に置き換え', value:x}); });
    else { v = opt.noNumbers ? '一部の児童' : 'ある児童'; f.push({label:'「'+v+'」に置き換え', value:v}); }
  } else {
    v = h.kind==='person' ? (/先生|せんせい/.test(h.hon||'') ? 'ある先生' : (opt.noNumbers ? '一部の児童' : 'ある児童'))
      : h.kind==='school' ? '本校'
      : h.kind==='place'  ? (/教育委員会|教委$/.test(h.text||'') ? '教育委員会' : '地域の学校')
      : h.kind==='room'   ? '本学級'
      : h.kind==='number' ? '一部の児童' : '';
    if(v) f.push({label:'「'+v+'」に置き換え', value:v});
  }
  f.push({label:'削除', value:''});
  return f;
}
/* 当たった範囲だけを置き換える（同じ文字列でも、当たっていない所は変えない） */
function fixPII(text, spans, value){
  var s=String(text==null?'':text);
  (spans||[]).slice().sort(function(x,y){ return y.start-x.start; }).forEach(function(h){
    s = s.slice(0,h.start)+value+s.slice(h.end);
  });
  return s;
}

function makeSample(round){
  var seed = round ? 20260731 : 20260615;
  function rnd(){ seed=(seed*1103515245+12345)&0x7fffffff; return seed/0x7fffffff; }
  function pick(lo,hi){ return lo + Math.floor(rnd()*(hi-lo+1)); }
  var kana=['あおい','はると','ゆい','そうた','みお','れん','ひなた','りく','さくら','かえで','いつき','こはる',
            'あさひ','なぎさ','ゆうと','ののか','たいが','すず','けんと','まひろ','りお','あかり','そら','ひまり',
            'ゆづき','かなた','みなと','しおり'];
  // round 0（前回）→ round 1（今回）で、一部の児童の状態を変えて比較の見本にする
  var before = ['good','good','good','good','good','good','good','good','good','good','good','mid','mid','mid',
                'unrec','unrec','harm','harm','harm','harm','unsat','unsat','unsat','unsat','alone','alone','quiet','low'];
  var after  = ['good','good','good','good','good','good','good','good','good','good','good','good','good','mid',
                'good','unrec','good','mid','harm','harm','mid','unsat','unsat','unsat','good','alone','quiet','low'];
  var plan = round ? after : before;
  var rows=[];
  plan.forEach(function(kind,i){
    var v=[];
    for(var q=1;q<=39;q++){
      var rev = q>=16 && q<=23, base;
      if(kind==='good')      base = rev ? 1 : pick(3,4);
      else if(kind==='mid')  base = rev ? pick(1,2) : pick(3,4);
      else if(kind==='unrec')base = rev ? 1 : (q>=10&&q<=15 ? pick(1,3) : pick(3,4));
      else if(kind==='harm') base = rev ? (q<=18?pick(3,4):pick(1,2)) : pick(3,4);
      else if(kind==='unsat')base = rev ? pick(2,4) : (q>=10&&q<=15 ? pick(2,3) : pick(2,4));
      else if(kind==='alone')base = rev ? (q===19||q===20?pick(3,4):1) : pick(3,4);
      else if(kind==='quiet')base = rev ? pick(1,2) : (q>=32 ? pick(1,3) : pick(3,4));
      else                   base = rev ? pick(2,4) : pick(1,2);
      v.push(Math.max(1,Math.min(4,base)));
    }
    rows.push([i+1, '見本'+kana[i]].concat(v).join('\t'));
  });
  return rows.join('\n');
}

/* ══ 12. PDFの全体表を読む ─────────────────
   pdf.js（Apache-2.0）を同一オリジンの vendor/ から読み込みます。
   PDFはブラウザの中だけで解析され、どこにも送られません。
   帳票は座標で組まれているので、読み取り順ではなく y 座標で行を復元します。 ── */
var PDF_TOL = 3;      // 同じ行とみなす y のずれ
var PDF_GAP = 4;      // 隣接文字を連結する x のすきま

function pdfRows(items){
  var rows=[];
  items.filter(function(i){ return i.s!==''; })
       .sort(function(a,b){ return b.y-a.y || a.x-b.x; })
       .forEach(function(it){
    var r=null;
    for(var k=0;k<rows.length;k++){ if(Math.abs(rows[k].y-it.y)<=PDF_TOL){ r=rows[k]; break; } }
    if(!r){ r={y:it.y, items:[]}; rows.push(r); }
    r.items.push(it);
  });
  rows.forEach(function(r){ r.items.sort(function(a,b){ return a.x-b.x; }); });
  return rows;
}
function joinFrags(frags){
  var out=[], cur=null;
  frags.forEach(function(f){
    if(cur && f.x-(cur.x+cur.w) < PDF_GAP){ cur.s+=f.s; cur.w=f.x+f.w-cur.x; }
    else { cur={s:f.s, x:f.x, w:f.w}; out.push(cur); }
  });
  return out.map(function(o){ return o.s; });
}
function pdfToTsv(items){
  var rows = pdfRows(items), out=[], no=0;
  rows.forEach(function(r){
    var nums = r.items.filter(function(i){ return /^\d+$/.test(i.s); }).map(function(i){ return +i.s; });
    if(nums.length<39) return;
    if(nums.filter(function(v){ return v>=1&&v<=4; }).length<39) return;   // 合計行などを除く
    var texts = joinFrags(r.items.filter(function(i){ return !/^\d+$/.test(i.s); }));
    var grp = texts.filter(function(t){ return /満足|非承認|侵害/.test(t); })[0] || '';
    var name = texts.filter(function(t){ return !/満足|非承認|侵害/.test(t); }).join('');
    no++;
    out.push([no, name||('番号'+no), grp].concat(nums).join('\t'));
  });
  return out;
}
/* ══ 公開 ══ */
var GSCore = {
  ITEMS:ITEMS,
  DOMAINS:DOMAINS,
  REV_FROM:REV_FROM,
  REV_TO:REV_TO,
  SUBTOTAL_IDX:SUBTOTAL_IDX,
  GROUP_ORDER:GROUP_ORDER,
  GROUP_CLS:GROUP_CLS,
  GROUP_RANK:GROUP_RANK,
  compare:compare,
  esc:esc,
  mean:mean,
  sd:sd,
  r1:r1,
  nos:nos,
  toHalf:toHalf,
  stripSubtotals:stripSubtotals,
  resolveItems:resolveItems,
  parse:parse,
  scoreOne:scoreOne,
  classify:classify,
  isFlag:isFlag,
  analyze:analyze,
  detectConcerns:detectConcerns,
  PHASES:PHASES,
  ACTIONS:ACTIONS,
  EXERCISES:EXERCISES,
  stageLevel:stageLevel,
  prescribe:prescribe,
  buildPlan:buildPlan,
  buildPrompt:buildPrompt,
  PROMPT_TEMPLATES:PROMPT_TEMPLATES,
  nameTokens:nameTokens,
  scanPII:scanPII,
  groupPII:groupPII,
  piiFixes:piiFixes,
  fixPII:fixPII,
  makeSample:makeSample,
  PDF_TOL:PDF_TOL,
  PDF_GAP:PDF_GAP,
  pdfRows:pdfRows,
  joinFrags:joinFrags,
  pdfToTsv:pdfToTsv
};
root.GSCore = GSCore;
if(typeof module!=='undefined' && module.exports) module.exports = GSCore;

})(typeof window!=='undefined' ? window : globalThis);
