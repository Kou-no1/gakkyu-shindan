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

/* ══ 1. 貼り付けデータの読み取り ─────────────────
   Excel・CSV・PDF から来た行を、児童ごとの39項目（1〜4）に直す。
   ・1行に1人。区切りはタブ・カンマ・セミコロン・空白。"…" で囲んだセルは中で区切らない。
   ・数字が39個／40個（先頭が出席番号）／47個（「計」8列入り）／48個 の行は、従来どおりの位置で読む。
   ・それ以外の個数は、直前の項目の合計と一致する数字だけを「計」とみなして読み飛ばす。
   ・見出し行・合計行・平均行・空行は読み飛ばし、行ごとに理由（kind・why）を返す。
   ────────────────────────────────────────────────── */
var MISSING_RE = /^(?:-+|ー|―|‐|−|\*|×|未|無|なし|欠|欠席|未回答|無回答|未実施|n\/?a)$/i;   // 空欄の印
var SUMROW_RE  = /^(?:計|合計|総計|小計|平均|平均値|中央値|最頻値|標準偏差|sd|人数|度数|最大|最小|最大値|最小値|割合|比率)$|^(?:平均|合計|総計|全国|学級平均|標準偏差)/i;
var HEAD_RE    = /番号|氏名|名前|なまえ|項目|群|領域|友達|学習|雰囲気|承認|侵害|ネット|配慮|関わり|スキル|性別|^no\.?$/i;
var SUM_BLOCKS = DOMAINS.map(function(d){ return [d.from, d.to]; }).concat([[1,9],[24,39]]);   // 「計」になりうる区分（領域・学校生活意欲・対人スキル）

function toHalf(s){
  // 全角の数字・英字・記号を半角に。1文字を1文字に置き換えるので、文字の位置は変わらない
  return String(s==null?'':s)
    .replace(/[０-９Ａ-Ｚａ-ｚ．，；＊－＃]/g,function(c){ return String.fromCharCode(c.charCodeAt(0)-0xFEE0); })
    .replace(/[　 ]/g,' ');
}
function stripSubtotals(nums){
  return nums.filter(function(_,i){ return SUBTOTAL_IDX.indexOf(i)<0; });
}
function resolveItems(nums){
  // 39項目ぶんの 1〜4 の並びを、いくつかの解釈から特定する（at＝出席番号が nums の何番目か）
  var cands = [];
  if(nums.length===39) cands.push({v:nums, no:null});
  if(nums.length===40) cands.push({v:nums.slice(1), no:nums[0], at:0});
  if(nums.length===47) cands.push({v:stripSubtotals(nums), no:null});
  if(nums.length===48) cands.push({v:stripSubtotals(nums.slice(1)), no:nums[0], at:0});
  for(var i=0;i<cands.length;i++){
    var v=cands[i].v;
    if(v.length===39 && v.every(function(x){ return x>=1 && x<=4; })) return cands[i];
  }
  return null;
}
function rdFlexible(nums){
  // 上の4通りで読めない行：先頭の番号（学年・組・番号など最大3つ。最後のものを出席番号とする）と
  // 「計」を除いて、ちょうど39項目になる読み方を探す。読み方が2通り以上あるときは決めつけない。
  var n=nums.length;
  if(n<40 || n>39+3+SUM_BLOCKS.length) return null;
  for(var lead=0; lead<=3 && lead<=n-39; lead++){
    var found={}, cnt=0;
    (function walk(i, v){
      if(cnt>1) return;
      if(i===n){ if(v.length===39){ var k=v.join(','); if(!found[k]){ found[k]=v.slice(); cnt++; } } return; }
      var x=nums[i];
      if(v.length<39 && x>=1 && x<=4){ v.push(x); walk(i+1, v); v.pop(); }
      if(v.length>0 && rdBlockSum(v, x)) walk(i+1, v);
    })(lead, []);
    if(cnt===1){ var v1=found[Object.keys(found)[0]]; return lead ? {v:v1, no:nums[lead-1], at:lead-1} : {v:v1, no:null}; }
    if(cnt>1) return null;
  }
  return null;
}
function rdBlockSum(v, x){
  // x が、いま読み終えた区分の合計（「計」）か。39項目を読み終えたあとは、どの区分の合計でもよい（末尾にまとめた得点列）
  var k=v.length;
  for(var j=0;j<SUM_BLOCKS.length;j++){
    var b=SUM_BLOCKS[j];
    if(k<39 ? b[1]!==k : b[1]>k) continue;
    var t=0; for(var q=b[0]-1;q<b[1];q++) t+=v[q];
    if(t===x) return true;
  }
  return false;
}
function rdTokens(line){
  // 区切り（タブ・カンマ・セミコロン・空白）で分ける。"…" の中は区切らない。a・b は行の中の位置
  var out=[], i=0, n=line.length, SEP=/[\t,;\s]/;
  while(i<n){
    if(SEP.test(line[i])){ i++; continue; }
    var a=i, s='';
    if(line[i]==='"'){
      i++;
      while(i<n){
        if(line[i]==='"'){ if(line[i+1]==='"'){ s+='"'; i+=2; continue; } i++; break; }
        s+=line[i++];
      }
    }
    while(i<n && !SEP.test(line[i])) s+=line[i++];
    s=s.trim();
    if(s!=='') out.push({s:s, a:a, b:i});
  }
  return out;
}
function rdCells(line){
  // タブ（無ければカンマ）で区切り、空のセルも位置を保つ（Excel・CSV の空欄を見つけるため）
  var d = line.indexOf('\t')>=0 ? '\t' : (line.indexOf(',')>=0 ? ',' : '');
  if(!d) return null;
  var out=[], cur='', a=0, q=false;
  for(var i=0;i<=line.length;i++){
    var ch=line[i];
    if(i===line.length || (!q && ch===d)){ out.push({s:cur.trim(), a:a, b:i}); cur=''; a=i+1; continue; }
    if(q){ if(ch==='"'){ if(line[i+1]==='"'){ cur+='"'; i++; } else q=false; } else cur+=ch; }
    else if(ch==='"' && !cur.trim()){ q=true; cur=''; }
    else cur+=ch;
  }
  return out;
}
function rdPositional(line){
  // セルの位置で39項目に当てはめる。空欄・1〜4以外の値の位置（0始まり）を bad に入れる
  var cells=rdCells(line); if(!cells) return null;
  function isN(c){ return /^\d+$/.test(c.s); }
  function isGap(c){ return c.s==='' || MISSING_RE.test(c.s) || /^#/.test(c.s); }   // #VALUE! など Excel のエラー表示も空欄扱い
  var end=-1, i;
  for(i=cells.length-1;i>=0;i--){ if(isN(cells[i])){ end=i; break; } }
  if(end<0) return null;
  var start=end;
  while(start>0 && (isN(cells[start-1]) || isGap(cells[start-1]))) start--;
  var lead=null;                                   // 氏名より前にある番号
  for(i=0;i<start;i++){ if(isN(cells[i])) lead=cells[i]; }
  var reg=cells.slice(start, end+1), best=null;
  for(var cut=0; cut<reg.length; cut++){
    if(cut>0 && !isGap(reg[cut-1])) break;        // 先頭の空欄だけを切り落として試す
    var r=reg.slice(cut), L=r.length, c=null;
    if(L===39) c={cells:r, no:lead};
    else if(L===40 && isN(r[0])) c={cells:r.slice(1), no:r[0]};
    else if(L===47) c={cells:stripSubtotals(r), no:lead};
    else if(L===48 && isN(r[0])) c={cells:stripSubtotals(r.slice(1)), no:r[0]};
    if(!c) continue;
    var v=c.cells.map(function(x){ return isN(x) ? +x.s : null; }), bad=[];
    v.forEach(function(x,k){ if(!(x>=1 && x<=4)) bad.push(k); });
    if(!best || bad.length<best.bad.length)
      best={v:v, raw:c.cells.map(function(x){ return x.s; }), no:c.no?+c.no.s:null, tok:c.no, bad:bad};
  }
  return best;
}
function rdGroup(c){
  if(/不満足|要支援/.test(c)) return '不満足群';
  if(/非承認/.test(c)) return '非承認群';
  if(/侵害/.test(c)) return '侵害行為認知群';
  if(/満足/.test(c)) return '満足群';
  return null;
}
function rdFail(r, kind, why){ r.ok=false; r.kind=kind; r.why=why; return r; }
function rdLoose(nums){
  // 区切りの位置が使えない行を、数字の個数だけで39項目に当てはめる（確認表で印を付けるため）
  var L=nums.length, c=null;
  if(L===39) c={v:nums, no:null};
  else if(L===40) c={v:nums.slice(1), no:nums[0]};
  else if(L===47) c={v:stripSubtotals(nums), no:null};
  else if(L===48) c={v:stripSubtotals(nums.slice(1)), no:nums[0]};
  if(c){ c.bad=[]; c.v.forEach(function(x,k){ if(!(x>=1 && x<=4)) c.bad.push(k); }); return c; }
  var v=nums.slice(0,39), bad=[];
  for(var k=v.length;k<39;k++){ v.push(null); bad.push(k); }
  return {v:v, no:null, bad:bad, count:true};
}
function rdDiagnose(r, toks, nums, texts, pos){
  // 読めなかった行の種類と理由。kind：head 見出し／sum 合計・平均／text 数字の無い行／absent 回答なし（以上は読み飛ばしてよい行）
  //                                  bad 児童の行だが値に問題／other 並びが合わない（以上は直す行）
  var inR=nums.filter(function(x){ return x>=1 && x<=4; }).length;
  var dec=toks.some(function(t){ return /^\d+\.\d+$/.test(t.s); });
  var head=texts.some(function(c){ return HEAD_RE.test(c); });
  var seq=nums.length>=5 && nums.every(function(x,i){ return x===i+1; });
  if(inR<20 && texts.some(function(c){ return /^(?:欠席|未回答|無回答|未実施)$/.test(c); }))
    return rdFail(r, 'absent', '回答が無い（欠席など）。診断には入らない');
  if(!nums.length && !dec) return head ? rdFail(r, 'head', '見出し行') : rdFail(r, 'text', '数字の無い行（題名・メモなど）');
  if(seq || (head && inR<20)) return rdFail(r, 'head', '見出し行');
  if(inR>=20 || (pos && pos.v.filter(function(x){ return x!=null; }).length>=20)){
    var c = pos || rdLoose(nums);
    r.v=c.v; r.no=c.no; r.bad=c.bad; r.raw=c.raw||null; r.count=!!c.count;
    if(c.count) return rdFail(r, 'bad', '数字が'+nums.length+'個ある。39個（「計」列を含むなら47個）が要る。帳票と見比べて、足りない数字・余分な数字を直す');
    var outR=c.bad.filter(function(k){ return c.v[k]!=null; }), miss=c.bad.filter(function(k){ return c.v[k]==null; }), w=[];
    if(outR.length) w.push(outR.slice(0,3).map(function(k){ return '項目'+(k+1)+'が「'+(c.raw?c.raw[k]:c.v[k])+'」'; }).join('、')
      +(outR.length>3?' ほか'+(outR.length-3)+'か所':'')+'。1〜4に直す');
    if(miss.length) w.push(miss.slice(0,3).map(function(k){ return '項目'+(k+1); }).join('・')
      +(miss.length>3?' ほか'+(miss.length-3)+'か所':'')+'が空欄。帳票を見て1〜4で埋める');
    return rdFail(r, 'bad', w.join('。') || '数字の並びが合わない。1行に1人分を並べる');
  }
  if(dec || inR<nums.length/2) return rdFail(r, 'sum', '合計・平均などの行');
  return rdFail(r, 'other', '数字の並びが合わない（'+nums.length+'個）。1行に1人分を並べる');
}
function rdLine(line){
  // 1行（toHalf 済み）を読む。読めたら {ok:true, no, name, given, v, tok（番号のセルの位置）}
  var toks=rdTokens(line);
  if(toks.length){                                  // 先頭の「1番」「No.1」は出席番号として読む
    var m=/^(?:no\.?|#|№)(\d{1,3})$|^(\d{1,3})番$/i.exec(toks[0].s);
    if(m) toks[0]={s:m[1]||m[2], a:toks[0].a, b:toks[0].b};
  }
  var numToks=toks.filter(function(t){ return /^\d+$/.test(t.s); });
  var nums=numToks.map(function(t){ return +t.s; });
  var texts=toks.filter(function(t){ return !/^\d+$/.test(t.s); }).map(function(t){ return t.s; });
  var given=null;
  texts.forEach(function(c){ var g=rdGroup(c); if(g && (g!=='満足群' || !given)) given=g; });
  var r={ name: texts.filter(function(c){ return !rdGroup(c) && !MISSING_RE.test(c); }).join(' ').slice(0,24), given:given };
  if(texts.some(function(c){ return SUMROW_RE.test(c); })) return rdFail(r, 'sum', '合計・平均などの行');
  var pos=rdPositional(line);
  // 空欄・「-」のある行は、数字の個数だけで読むと残りがずれて読めてしまうことがある。位置で読んで、欠けた項目を知らせる
  if(pos && pos.v.some(function(x){ return x==null; })) return rdDiagnose(r, toks, nums, texts, pos);
  var res=resolveItems(nums) || rdFlexible(nums);
  if(res){ r.ok=true; r.v=res.v; r.no=res.no; r.tok=res.no!=null ? numToks[res.at] : null; return r; }
  if(pos && !pos.bad.length){ r.ok=true; r.v=pos.v; r.no=pos.no; r.tok=pos.tok; return r; }
  return rdDiagnose(r, toks, nums, texts, pos);
}
function parse(text){
  // 返り値：pupils（読めた児童。line＝何行目か）、skipped（読み飛ばした行 {line, why, text, kind}）、
  //         rows（確認表用：読めた行と直す行）、dups（出席番号の重複 {no, lines}）、labeled（4群ラベルのある人数）
  var lines = toHalf(text).split(/\r\n|\r|\n/);
  var pupils=[], skipped=[], rows=[];
  lines.forEach(function(line,li){
    if(!line.trim()) return;
    var r=rdLine(line);
    if(r.ok){
      var p={ no: r.no!=null?r.no:(pupils.length+1), name:r.name, v:r.v, given:r.given, line:li+1 };
      pupils.push(p);
      rows.push({line:li+1, ok:true, no:p.no, name:p.name, given:p.given, v:p.v, bad:[]});
    } else {
      skipped.push({line:li+1, why:r.why, text:line.trim().slice(0,46), kind:r.kind});
      if(r.kind==='bad') rows.push({line:li+1, ok:false, no:r.no, name:r.name, given:r.given, v:r.v, raw:r.raw, bad:r.bad, count:r.count, why:r.why});
    }
  });
  var seen={}, dups=[];
  pupils.forEach(function(p){ (seen[p.no]=seen[p.no]||[]).push(p.line); });
  Object.keys(seen).forEach(function(k){ if(seen[k].length>1) dups.push({no:+k, lines:seen[k]}); });
  dups.sort(function(a,b){ return a.no-b.no; });
  return {pupils:pupils, skipped:skipped, rows:rows, dups:dups,
          labeled:pupils.filter(function(p){ return p.given; }).length};
}
function checkPair(prev, curr){
  // 2回分の事前確認（診断の前に出す）。prev・curr は parse の結果。出席番号で突き合わせる
  function byNo(res){ var m={}; res.pupils.forEach(function(p){ if(!(p.no in m)) m[p.no]=p; }); return m; }
  function sorted(m){ return Object.keys(m).map(Number).sort(function(a,b){ return a-b; }); }
  function key(s){ s=String(s||'').replace(/\s+/g,''); return /^番号\d+$/.test(s) ? '' : s; }
  var pm=byNo(prev), cm=byNo(curr);
  var common=sorted(cm).filter(function(n){ return n in pm; });
  return { prevN:prev.pupils.length, currN:curr.pupils.length, common:common.length,
    onlyPrev:sorted(pm).filter(function(n){ return !(n in cm); }),
    onlyCurr:sorted(cm).filter(function(n){ return !(n in pm); }),
    renamed:common.filter(function(n){ var a=key(pm[n].name), b=key(cm[n].name); return a && b && a!==b; })
                  .map(function(n){ return {no:n, prev:pm[n].name, curr:cm[n].name}; }) };
}
function renumber(text, start, skip){
  // 読めた行に、上から順に start から番号を振る（skip の番号は飛ばす）。
  // 行の中の番号のセルを書き換え、番号の無い行には先頭に足す。読めない行・空行はそのまま
  var src=String(text==null?'':text), lines=src.split('\n'), half=toHalf(src).split('\n');
  var skipSet={}; (skip||[]).forEach(function(n){ skipSet[n]=1; });
  var no=start, count=0, first=null, last=null;
  var out=lines.map(function(line,i){
    if(!half[i].trim()) return line;
    var r=rdLine(half[i]);
    if(!r.ok) return line;
    while(skipSet[no]) no++;
    var n=no++; count++; if(first===null) first=n; last=n;
    if(r.tok) return line.slice(0,r.tok.a)+n+line.slice(r.tok.b);
    var d=line.indexOf('\t')>=0 ? '\t' : (line.indexOf(',')>=0 ? ',' : ' ');
    var ind=/^\s*/.exec(line)[0];
    return ind+n+d+line.slice(ind.length);
  });
  return {text:out.join('\n'), count:count, first:first, last:last};
}
function parseNoList(s){
  // 「4, 12」「4、12」「4・12」「4-6」「4〜6」を番号の配列にする（欠番の入力用）。読めない部分は bad に
  var list=[], bad=[];
  toHalf(s).split(/[\s,、・;／\/]+/).forEach(function(part){
    if(!part) return;
    var m=/^(\d{1,3})(?:[-~〜～ー―](\d{1,3}))?$/.exec(part);
    if(!m){ bad.push(part); return; }
    var a=+m[1], b=m[2]?+m[2]:a;
    if(b<a){ var t=a; a=b; b=t; }
    if(b-a>200){ bad.push(part); return; }
    for(var k=a;k<=b;k++) if(list.indexOf(k)<0) list.push(k);
  });
  list.sort(function(x,y){ return x-y; });
  return {list:list, bad:bad};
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
   段階と開示レベルの二重の門で、合わないものは最初から出しません。

   各エクササイズの欄
   ・id／type（SGE・SST・協同課題）／name／min（分）／stage／open／targets（Q-Uの項目番号）
   ・aim・steps・share・caution … 画面に出す本文。SSTは skill と【教示】【モデル】【練習】【返し】【定着】の5段階
   ・form   … 活動の形態
   ・portal … 学級づくり実践ナビ（manabitane.jp/activity-portal）の対応カードID。対応しないものには付けない
   ・prep   … 準備物
   ・flow   … 指導案の展開。「教師の働きかけと留意点」の欄には steps の文をそのまま使う。
              SGE・協同課題：[[導入の分], steps と同じ数の [分, 主な学習活動, 予想される児童の反応, 段階], [終末の分]]
                             導入と終末（シェアリング）の文は exFrame が入れる。
              SST：steps と同じ5行の [分, 主な学習活動, 予想される児童の反応]。1行目を導入、5行目を終末として扱う。
              段階は授業の外で行うこと（'事前'／'事後'）を指定するときだけ書く。
   ・evals  … 評価の観点
   ・scenes … SSTだけ。実施プログラムで、場面を変えて3回行うときの場面 ── */
var OPEN_LABEL  = ['なし','浅い','中','深い'];
var STAGE_LABEL = ['','混沌・緊張期','小集団形成期','中集団形成期','全体集団成立期'];

var EXERCISES = [
{id:'x1', type:'協同課題', name:'ペーパータワー', min:25, stage:1, open:0, targets:[8,9,13,14,38,39], form:'4人班', portal:['pa08'],
 aim:'言葉ではなく作業で協力を経験する。自己開示がゼロなので、関係が壊れている学級でも安全に入れます。',
 steps:[
  '4人班。新聞紙1日分とセロテープだけを渡す。制限時間8分でできるだけ高い塔を作る。',
  '作戦タイム2分を先に取る。この2分で誰が何を言ったかを、教師が座席表にメモする。',
  '1回目のあと、他の班を1分だけ見学に行かせる。そのうえで2回目を6分。',
  '記録は「高さ」だけを掲示する。勝敗は言わない。'],
 share:['1回目より2回目がうまくいったのは、誰が何を言ったからですか',
        '自分の班で、いちばん助かった一言はどれでしたか'],
 caution:'高さを競わせすぎると、関わりのスキルが高い児童だけが仕切ります。作戦タイムの発言を教師が拾い、シェアリングで名前を出してください。',
 prep:['新聞紙（班に1日分）','セロテープ（班に1つ）','メジャー','タイマー','座席表（作戦タイムのメモ用）'],
 flow:[[2],
  [1,'4人班で、課題と条件（新聞紙とセロテープだけ・制限時間8分・自分で立つ塔）を聞く。','「はさみは使っていい？」「倒れたらどうなるの？」と条件を確かめる。'],
  [2,'作る前に、班で作戦を話し合う。','「下を太くしよう」「丸めて柱にしよう」と案が出る。黙って新聞紙をさわっている児童もいる。'],
  [15,'1回目の塔づくり（8分）→ ほかの班の塔を見学（1分）→ 2回目（6分）。','1回目は一人が仕切って進む班が多い。見学のあと「三角にすると強い」とまねする声が出る。'],
  [1,'1回目と2回目の高さを測って記録する。','「何位？」と順位を気にする声が出る。'],
  [4]],
 evals:['作戦タイムや塔づくりの中で、自分の考えを1回以上言ったり、友達の案に乗ったりしている。（観察・座席表のメモ）',
        '1回目から2回目への工夫を、誰のどんな一言がきっかけだったかと結びつけて振り返っている。（シェアリングの発言）']},

{id:'x2', type:'協同課題', name:'言葉なしバースデーライン', min:10, stage:1, open:0, targets:[19,20,32,35], form:'学級全体→4人班',
 aim:'グループづくりで「余る」構造そのものを消す。班分けの手段としても使えます。',
 steps:[
  '一切しゃべらずに、誕生日順に一列に並ぶ。指と身振りだけ。',
  '並び終わったら端から4人ずつ切って、その日の班にする。',
  '慣れたら「名前の五十音順」「家から学校までの距離」など条件を変える。'],
 share:['言葉が使えないとき、どうやって伝えましたか',
        'いつもと違う人と同じ班になって、気づいたことはありますか'],
 caution:'「グループをつくるとき最後まで残る」に該当がある学級では、自由に班を作らせる方式を今学期はやめてください。この方法なら、余る人が構造上いなくなります。',
 prep:['机を寄せて一列に並べる広さ（教室の後ろ、または体育館）'],
 flow:[[1],
  [4,'声を出さずに、指と身振りだけで誕生日の順に一列に並ぶ。','指で月の数を示したり、手で「前へ」と合図したりして伝え合う。思わず声が出て笑いが起きる。'],
  [1,'端から順に誕生日を言って確かめ、4人ずつに分かれて班をつくる。','「同じ日だ」と驚く声が出る。いつもと違う相手と組むことに戸惑う児童もいる。'],
  [2,'条件を変えて、もう一度並ぶ。','「五十音なら名札を指させばいい」と工夫が出る。'],
  [2]],
 evals:['言葉を使わずに、身振りや指で自分から伝えようとしている。（観察）',
        'いつもと違う相手と組んで気づいたことを、言葉にしている。（シェアリング）']},

{id:'x3', type:'SGE', name:'アドジャン', min:5, stage:1, open:1, targets:[1,2,3,7,12,32], form:'4人班', portal:['sge04'],
 aim:'毎日5分で、話す相手を強制的に入れ替える。関係づくりの土台。',
 steps:[
  '4人組。「アドジャン」の合図で全員が0〜5本の指を出す。',
  '合計の数の話題について、一人ずつ短く話す（例：0＝好きな給食／1＝最近うれしかったこと）。',
  '話題カードは教師が作り、深い内容を入れない。1周したら終わり。',
  '朝の会に組み込んで、班替えのたびにやる。'],
 share:['初めて聞いた話はありましたか（挙手だけでよい）'],
 caution:'話題に「家族」「将来の夢」を入れないでください。家庭状況に事情のある児童が答えられなくなります。',
 prep:['話題カード（合計の一の位0〜9に対応する10の話題。深い内容は入れない）','タイマー'],
 flow:[[1],
  [1,'4人組で、「アドジャン」の合図に合わせて0〜5本の指を出す。','タイミングがそろわず、やり直して笑いが起きる。'],
  [2,'指の合計の一の位の話題について、一人ずつ短く話す。','「好きな給食」はすぐに話せる。話題によっては「パス」と言う児童もいる。'],
  [0,'1周したら終わる。','「もう1回やりたい」という声が出る。'],
  [0,'朝の会で、班替えのたびに行う。','','事後'],
  [1]],
 evals:['自分の番に、話題について一言でも話したり、パスを自分で選んだりしている。（観察）',
        '友達の話を聞いて、初めて知ったことに気づいている。（シェアリングの挙手）']},

{id:'x4', type:'SGE', name:'二者択一', min:10, stage:1, open:1, targets:[5,15,32,36], form:'学級全体', portal:['sge03'],
 aim:'意見を言う練習を、いちばん低いリスクで行う。授業での発言につながります。',
 steps:[
  '教室の左右に「A」「B」を貼る。「きのこ派か、たけのこ派か」など、正解のない二択を出す。',
  '全員が移動する。人数の少ない側から順に、3人だけ理由を言う。',
  '「どちらでもない」は真ん中に立ってよいと最初に言う。',
  '5問やる。だんだん学級のことに寄せる（例：席替えはくじがよいか、先生が決めるのがよいか）。'],
 share:['自分と違う意見の理由を聞いて、なるほどと思ったものはありましたか'],
 caution:'多数派の側から先に言わせると、少数派が動けなくなります。必ず少ない側から。',
 prep:['「A」「B」と書いた紙（教室の左右に貼る）','お題の一覧（5問。正解のないものから始め、後半は学級のこと）'],
 flow:[[1],
  [1,'お題を聞き、自分はAかBかを決める。','「どっちも好き」「選べない」という声が出る。'],
  [4,'自分の考えの側に移動し、人数の少ない側から順に3人が理由を言う。','友達の動きを見てから移動する児童がいる。少ない側は声が小さくなりがち。'],
  [0,'迷ったときは真ん中に立つ。','真ん中に何人か集まり、笑いが起きる。'],
  [2,'5問くり返す。後半は学級のことについてのお題で考える。','学級のお題になると、移動する前に周りを見回す児童が増える。'],
  [2]],
 evals:['周りに合わせるのではなく、自分の考えで立つ場所を選んでいる。（観察）',
        '自分と違う意見の理由を聞いて、なるほどと思ったことを言葉にしている。（シェアリング）']},

{id:'x5', type:'SGE', name:'共通点さがし', min:15, stage:2, open:1, targets:[1,2,3,12], form:'ペア', portal:['sge09'],
 aim:'「この人はいい人だな」と思える相手を増やす。友達関係の得点に直接効きます。',
 steps:[
  'ペアで3分。二人の共通点をできるだけ多く見つけて紙に書く。見た目のこと以外。',
  '相手を替えて3回。教師が組み合わせを指定する。ふだん話さない相手を必ず入れる。',
  '最後に「今日見つけた共通点でいちばん意外だったもの」を全体で3人だけ発表。'],
 share:['話す前と後で、その人の印象は変わりましたか'],
 caution:'ペアを自由に選ばせないでください。選ばせた瞬間に、いつもの関係がなぞられます。',
 prep:['記録用紙（ペアに1枚）','ペアの組み合わせ表（ふだん話さない相手を入れて教師が作る）','タイマー'],
 flow:[[2],
  [3,'ペアで3分間、見た目以外の共通点をできるだけ多く探して書く。','「好きな給食は？」「犬派？」と質問し合う。はじめは沈黙するペアもある。'],
  [6,'教師が指定した相手に替えて、あと2回行う。','ふだん話さない相手のときは、はじめはぎこちない。共通点が見つかると声が大きくなる。'],
  [1,'いちばん意外だった共通点を、3人が全体に発表する。','「◯◯さんと同じゲームが好きだった」と意外そうに話す。'],
  [3]],
 evals:['ふだん話さない相手とも、質問をしながら共通点を探している。（観察・記録用紙）',
        '話す前と後での相手の印象の変化に気づいている。（シェアリング）']},

{id:'x6', type:'SGE', name:'いいとこ四面鏡', min:25, stage:3, open:2, targets:[10,11,12,15,29], form:'4人班', portal:['sge01'],
 aim:'承認をやりとりする経験そのもの。承認得点が低い児童に、実物として届けます。',
 steps:[
  '4人班。一人ずつ「主役」になり、他の3人が主役のよいところをカードに書く（1分）。',
  '書いたカードを声に出して読んでから、主役に渡す。',
  '主役は「ありがとう」だけ言う。否定してはいけないことを先に約束する。',
  '4周して全員が主役をやる。もらったカードはノートに貼る。'],
 share:['もらったカードで、自分では気づいていなかったものはどれですか',
        '書くとき、いちばん迷ったのはどんなところでしたか'],
 caution:'書く相手を自由に選ばせると、もともと承認が集まっている児童に集中して差が広がります。班の中で全員が全員に書く形にしてください。「よいところが思いつかない」と言う児童が出るので、事前に観点（やさしさ・がんばり・とくい・おもしろさ）を4つ掲示しておきます。',
 prep:['カード（一人3枚）','観点の掲示（やさしさ・がんばり・とくい・おもしろさ）','もらったカードを貼るノート'],
 flow:[[3],
  [3,'最初の主役について、ほかの3人がよいところをカードに書く。','「何を書けばいいかわからない」と手が止まる児童がいる。掲示の観点を見て書き始める。'],
  [2,'書いたカードを声に出して読み、主役に手渡す。','照れて早口になる。主役は笑ってうつむく。'],
  [0,'主役は「ありがとう」と言って受け取る。','「そんなことない」と言いかけて、約束を思い出して言い直す。'],
  [11,'主役を交代して、全員が主役になる。もらったカードをノートに貼る。','カードを何度も読み返す。自分では思っていなかった言葉に驚く。'],
  [6]],
 evals:['班の全員について、観点を手がかりに具体的なよいところを書いている。（カードの記述）',
        '友達からのカードを否定せずに受け取り、自分では気づいていなかった良さに気づいている。（シェアリング）']},

{id:'x7', type:'SGE', name:'トラストウォーク', min:20, stage:3, open:2, targets:[11,12,13,24,31], form:'ペア',
 aim:'言葉で守られる経験。「協力・応援してくれると思う」の得点に効きます。',
 steps:[
  'ペア。一人が目を閉じ、もう一人が声だけで教室内を案内する（体には触れない）。3分で交代。',
  '教師は障害物を置きすぎない。安全がすべてです。',
  '交代後、「どんな言い方だと安心できたか」をペアで1分話す。'],
 share:['どんな声のかけ方だと安心できましたか。具体的な言葉で言ってください',
        '案内する側になって、難しかったことは何ですか'],
 caution:'被侵害得点が高い児童を、加害の可能性がある児童と組ませないでください。組み合わせは必ず教師が決めます。目を閉じるかどうかは本人が決めます。目を開けたまま歩く・案内役だけをする、も選べるようにし、いつでも目を開けてよいと最初に言ってください。机を寄せて通路を広くとり、走らせません。',
 prep:['広い通路（机を寄せて障害物を減らす）','ペアの組み合わせ表（教師が決める）','タイマー'],
 flow:[[2],
  [10,'ペアで、一人が目を閉じ、もう一人が声だけで教室の中を案内する（3分で交代）。','「まっすぐ3歩」「右に机があるよ」と具体的に言うペアと、「そっち」としか言えないペアに分かれる。途中で目を開ける児童もいる。'],
  [0,'',''],
  [3,'どんな言い方だと安心できたかを、ペアで話す。','「ゆっくり言ってくれたから安心した」と具体的な言葉を挙げる。'],
  [5]],
 evals:['相手が安心できるように、方向・歩数・物の位置などの具体的な言葉で案内している。（観察）',
        '安心できた言い方を、具体的な言葉で振り返っている。（シェアリング）']},

{id:'x8', type:'協同課題', name:'コンセンサス（無人島の持ち物）', min:30, stage:3, open:1, targets:[9,13,14,38,39,36], form:'個人→4人班', portal:['sst08'],
 aim:'多数決ではなく話し合いで結論を出す練習。学級会に移行する直前に置きます。',
 steps:[
  '「無人島に持っていく5つ」を、まず一人で考えて順位をつける（5分）。',
  '班で1つの答えにまとめる。多数決とじゃんけんは禁止と先に言う。',
  '15分で結論。出ない班はそのまま報告してよい。',
  '全体で各班の1位と、その理由だけを発表。'],
 share:['自分の意見が変わった人はいますか。何を聞いて変わりましたか',
        '意見が割れたとき、班はどうやって進めましたか'],
 caution:'「まとまらなかった」ことを失敗として扱わないでください。自治の第一歩は、結論より過程を言葉にできることです。',
 prep:['持ち物リストのワークシート（10〜12品目。一人1枚）','班の結論を書く用紙','タイマー'],
 flow:[[2],
  [5,'一人で、無人島に持っていく5つを選んで順位をつける。','「ナイフは絶対」「スマホは電波がないから意味ない」とつぶやきながら選ぶ。'],
  [1,'多数決とじゃんけんを使わずに、班で1つにまとめるというルールを確かめる。','「それじゃ決まらない」と戸惑う声が出る。'],
  [15,'理由を出し合いながら班で話し合い、結論をつくる。','声の大きい児童の案に流れかける。「なんでそれがいいの？」と理由を聞く児童が出ると話し合いが動く。'],
  [3,'各班の1位と、その理由を発表する。','班によって1位がまったく違うことに驚く。'],
  [4]],
 evals:['多数決に頼らず、理由を言ったり友達の理由を聞いたりして話し合いに参加している。（観察）',
        '自分の意見が変わったきっかけや、班の進め方を言葉にしている。（シェアリング）']},

{id:'x9', type:'SGE', name:'別れの花束', min:30, stage:4, open:3, targets:[10,11,12,13], form:'学級全体', portal:['sge08'],
 aim:'学期末・学年末に、一年分の承認をまとめて渡す。',
 steps:[
  '数日に分けて、全員が全員に一言ずつカードを書く。「一年間で見た、その人のよいところや、してもらってうれしかったこと」を具体的な場面で書く。',
  '書いたカードは教師が回収して全部に目を通し、台紙にまとめる。空欄や形だけの言葉がないかを先に確かめる。',
  '当日は台紙を一人ずつ手渡し、まず一人で静かに読む時間をとる。',
  '読み上げや感想の発表は求めない。話したい人だけが、班で「いちばんうれしかった言葉」を紹介する。'],
 share:['一年前の自分に、今日もらった言葉を見せたらどう思うでしょうか'],
 caution:'学級が全体集団として成立していない段階でやると、空欄や形だけの言葉が出て、かえって傷つきます。承認得点が低い児童がいるうちは実施しないでください。',
 prep:['台紙（一人1枚。名前は教師が先に書いておく）','小さなカード（一人あたり学級の人数分）','回収用の封筒（児童ごと）'],
 flow:[[3],
  [0,'数日に分けて、学級の全員に一言ずつカードを書く。','仲のよい相手にはすぐ書けるが、あまり話したことがない相手で手が止まる。','事前'],
  [0,'','','事前'],
  [12,'台紙を受け取り、一人で静かに読む。','何度も読み返す。そっとしまう児童もいる。'],
  [8,'話したい人だけが、班でいちばんうれしかった言葉を紹介する。','「これ、覚えててくれたんだ」と照れながら話す。'],
  [7]],
 evals:['学級の全員に、具体的な場面をあげて言葉を書いている。（カードの記述）',
        '受け取った言葉から、一年間の自分の変化や友達とのつながりを感じ取っている。（ふりかえりカード）']},

{id:'x10', type:'SGE', name:'できるようになったこと（ビフォー・アフター）', min:20, stage:2, open:1, targets:[4,6,10], form:'個人→4人班',
 aim:'「できなかったことが、できるようになった」経験を思い出し、どうやってできるようになったかを言葉にする。比べる相手は友達ではなく、少し前の自分です。',
 steps:[
  'カードの左に「前はできなかったこと」、右に「今はできること」を書く。勉強に限らない（縄跳び・リコーダー・給食の配膳・早起き）。',
  '下の欄に「できるようになるまでに、したこと」を一つ書く。思いつかない児童には、教師が4月からの記録を見ながら一緒に探す。',
  '4人班で一人ずつ紹介する。聞いた3人は「どうやってできるようになったの？」とだけ質問する。',
  'カードは教室に掲示しない。本人のノートに貼り、学期末に「次のアフター」を書き足す。'],
 share:['友達の「できるようになるまでに、したこと」で、まねしてみたいものはありましたか',
        '今「できない」ことで、次のアフターにしたいものは何ですか'],
 caution:'点数や順位は書かせないでください。できるようになったことの大きさを比べ始めると、学習に困難のある児童ほど書けなくなります。「小さいことほどよい」と先に言い、教師自身の小さな例（「先生は、黒板の字をまっすぐ書けるようになった」）を見せてください。',
 prep:['ビフォー・アフターカード（一人1枚。「前は」「今は」「したこと」の欄）','教師の小さな例（板書用）'],
 flow:[[2],
  [4,'カードに「前はできなかったこと」と「今はできること」を書く。','「何も思いつかない」と手が止まる児童がいる。縄跳びや給食など、勉強以外を書く児童が多い。'],
  [3,'できるようになるまでに、したことを一つ書く。','「毎日練習した」「友達に教えてもらった」と書く。'],
  [6,'4人班で一人ずつ紹介し、聞いた人は「どうやってできるようになったの？」と質問する。','質問されて、思っていたより詳しく話す。「それ、自分も苦手」と共感する声が出る。'],
  [0,'カードをノートに貼る。',''],
  [5]],
 evals:['少し前の自分と比べて、できるようになったことと、そのためにしたことを書いている。（カードの記述）',
        '友達の取り組み方から、自分もまねしたいことを見つけている。（シェアリング）']},

{id:'x11', type:'協同課題', name:'拍手リレー（クラス記録に挑戦）', min:10, stage:1, open:0, targets:[7,8,9,28], form:'学級全体',
 aim:'学級全員で一つの記録に挑み、「みんなでやると楽しい」を短い時間で経験する。勝ち負けの相手がいないので、学級全体のまとまりだけが目標になります。',
 steps:[
  '席を立たずにできるように、座席の順に拍手を送るコースを決めて板書する（列をジグザグにつなぐ）。',
  '最初の人が拍手を1回、次の人がそれを受けて1回……と、最後の人まで拍手をつなぐ。教師がストップウォッチで一周のタイムを計る。',
  '1回目のあと、作戦タイムを1分とる。作戦は全体で出し合い、教師が板書する。',
  '3回挑戦して、いちばんよい記録を「クラス記録」として掲示する。週に1回、朝の会で更新に挑む。'],
 share:['記録が縮んだのは、どんな作戦や声かけがあったからですか',
        'うまくつながらなかったとき、どんな言葉があると次もがんばれますか'],
 caution:'遅れた人や間違えた人を責める声が出たら、その場で止めてください。「今のは、つなごうとして急いだから」と教師が言い換え、責める言葉が出た回の記録は数えません。個人のタイムは測りません。',
 prep:['ストップウォッチ','コースを示した座席図（板書）','クラス記録の掲示（書き換えられるもの）'],
 flow:[[1],
  [1,'拍手を送るコースを確かめる。','「次は誰？」と前後を確かめ合う。'],
  [2,'拍手をつないで、一周のタイムを計る。','途中で止まって笑いが起きる。「早く」と急かす声が出ることもある。'],
  [1,'記録を縮める作戦を出し合う。','「前の人の手を見ておく」「名前を呼ばずに目で合図」などが出る。'],
  [3,'あと2回挑戦して、クラス記録を決める。','記録が縮むと、自然に拍手が起きる。'],
  [2]],
 evals:['学級の記録をよくするために、作戦を出したり、前の人の拍手に集中したりしている。（観察）',
        'うまくいかなかったときに、責めずに次につなげる言葉を考えている。（ふりかえり）']},

{id:'x12', type:'協同課題', name:'ヘリウムリング', min:15, stage:2, open:0, targets:[8,9,13,28], form:'6〜8人の班', portal:['pa01'],
 aim:'全員の人差し指に乗せた軽い棒を、指を離さずに床まで下ろす。一人ひとりが支えようとするほど、なぜか棒は上がっていきます。うまくいかない時間に出る言葉が、この活動の教材です。',
 steps:[
  '6〜8人で向かい合って2列に並ぶ。全員が人差し指を胸の高さに出し、その上に軽い棒（細い支柱やフラフープ）を乗せる。指で棒をつかんだり引っかけたりしてはいけない。',
  '「指が棒から離れたらやり直し」のルールで、床まで下ろす。最初はたいてい棒が上がっていく。',
  '2分たったら一度止め、作戦タイムを1分とる。「誰のせい」ではなく「どうすれば」で話すと先に約束する。',
  '作戦を試してもう一度。成功したら、うまくいき始めたきっかけの一言を班で確かめる。'],
 share:['棒が下がり始めたのは、誰のどんな一言や動きがきっかけでしたか',
        'うまくいかないとき、どんな言葉が出ましたか。その言葉で班はどうなりましたか'],
 caution:'「誰かが上げている」と犯人探しが始まりやすい活動です。責める声が出たら一度止めて、「今の言葉で班はどうなった？」と問い返してください。体が触れ合うほど近づかなくてよい間隔にし、指を出す姿勢がつらい児童は合図係や観察係にします。',
 prep:['軽い棒（園芸用の細い支柱など）またはフラフープ（班に1本）','タイマー'],
 flow:[[2],
  [2,'2列に向かい合い、人差し指の上に棒を乗せる。','「つかんじゃだめなの？」と確かめる。'],
  [3,'指を離さずに、棒を床まで下ろしてみる。','棒が上がっていき、「誰か上げてる」と声が出る。'],
  [1,'一度止めて、どうすれば下がるか作戦を立てる。','「せーので少しずつ」「声をかける人を決めよう」と案が出る。'],
  [4,'作戦を試してもう一度挑戦し、うまくいき始めたきっかけを確かめる。','声をそろえて下ろし始め、床に着いた瞬間に歓声が上がる。'],
  [3]],
 evals:['うまくいかないときに、責める言葉ではなく「どうすれば」の言葉で話している。（観察）',
        '班が動き出したきっかけを、具体的な一言や動きと結びつけて振り返っている。（ふりかえり）']},

{id:'x13', type:'協同課題', name:'ビーイング（学級のなりたい姿）', min:45, stage:1, open:1, targets:[7,9,27,8], form:'個人→班→学級全体', portal:['pa03'],
 aim:'「この学級で大切にしたいこと」と「なくしたいこと」を全員で書き出し、一枚の絵にまとめる。みんなで決めた約束の中に、自分の言葉が入っている状態をつくります。',
 steps:[
  '模造紙に、教師があらかじめ大きな人の形（学級の姿）を描いておく。',
  '一人3枚の付箋に、内側には「大切にしたいこと・言われてうれしい言葉」、外側には「なくしたい行動」を書く。人の名前と、実際にあった出来事は書かない。',
  '班ごとに付箋を貼りに行き、似ているものを近くに集める。全員の付箋が必ずどこかに貼られるようにする。',
  '内側から「この学級で特に大切にしたいこと」を3つ、全体の話し合いで選び、人の形の真ん中に大きく書く。',
  '教室に掲示し、トラブルや行事の前後に「ビーイングに戻ろう」と立ち返る。月に1回、付箋を足したり外したりする。'],
 share:['自分の付箋は、人の形のどこに貼られましたか。近くにはどんな言葉がありましたか',
        '今の学級は、内側と外側のどちらに近いと思いますか。一か月後はどうなっていたいですか'],
 caution:'外側には「言葉」ではなく「行動」を書かせてください。具体的な悪口を書き出すと、それを言われてきた児童にとって、掲示物そのものが傷になります。被侵害得点が高い学級では、外側の候補を教師がカードで用意して、選ぶ形にしてください。人の形をなぞるために児童を寝かせることはしません。',
 prep:['模造紙（人の形を先に描いておく）','付箋（一人3枚。内側用と外側用で色を分ける）','マーカー','外側の候補カード（被侵害得点が高い学級のとき）'],
 flow:[[5],
  [0,'人の形が描かれた模造紙を見て、活動の見通しをもつ。','「何を書くの？」と興味をもつ。'],
  [8,'付箋に、内側と外側に書くことを一人で書く。','内側は「やさしい」「楽しい」など短い言葉が多い。外側に何を書くか迷う。'],
  [7,'班ごとに付箋を貼り、似ているものを近くに集める。','「これ同じ意味だよね」と付箋を寄せ合う。'],
  [12,'全体で話し合い、特に大切にしたいことを3つ選ぶ。','似た言葉をまとめる案が出る。少ない意見も残したいという声が出る。'],
  [3,'完成したビーイングの使い方を確かめる。','「どこに貼るの？」「また書き足せるの？」と聞く。'],
  [10]],
 evals:['学級で大切にしたいことや、なくしたい行動を、自分の言葉で書いている。（付箋）',
        '話し合いの中で、友達の考えとつなげながら学級の約束を選んでいる。（観察）']},

{id:'x14', type:'SGE', name:'気持ちジェスチャー', min:15, stage:2, open:0, targets:[35,34,7,24], form:'4人班', portal:['sst10'],
 aim:'カードに書かれた気持ちを、言葉を使わずに表情と身振りだけで表し、班の友達が当てる。うれしい気持ちを体で表すことと、友達の様子から気持ちを読み取ることを、遊びの中で練習します。',
 steps:[
  '気持ちカード（うれしい・わくわく・ほっとした・びっくり・くやしい・はずかしい など）を班に1組配る。最初は教師が1枚やって見せる。',
  '4人班で、一人がカードを1枚引き、言葉を使わずに表情と身振りだけでその気持ちを表す。ほかの3人が当てる。',
  '当たったら、表した人に「どこでわかったか」を一言伝えてから交代する（「眉が上がったから」など）。',
  '慣れたら「うれしい」の表し方を班で3通り考え、全体で見せ合う。'],
 share:['友達の気持ちがわかったのは、顔や体のどこを見たときでしたか',
        'うれしいとき、あなたはふだんどんなふうに表していますか'],
 caution:'気持ちカードに「悲しい」「怖い」などの重い気持ちを最初から入れないでください。人前で演じることが苦手な児童には、当てる役・カードを配る役を選べるようにします。表し方をからかう声が出たら止めて、「表してくれたから当てられた」と教師が価値づけてください。',
 prep:['気持ちカード（班に1組）','タイマー'],
 flow:[[2],
  [1,'教師が表す気持ちを当てる。','教師の大げさな表情に笑いが起きる。'],
  [5,'班で順番にカードを引き、言葉を使わずに気持ちを表す。ほかの人が当てる。','はずかしがって小さな動きになる児童がいる。当たると拍手が起きる。'],
  [0,'当てた人は、どこでわかったかを一言伝えてから交代する。','「口がにっこりしたから」と具体的に言う。'],
  [4,'「うれしい」の表し方を班で3通り考えて見せ合う。','ガッツポーズ、飛びはねる、にっこりうなずくなど、班ごとに違う表し方が出る。'],
  [3]],
 evals:['表情や身振りを工夫して、気持ちを相手に伝えようとしている。（観察）',
        '友達の表情や動きを手がかりに、気持ちを読み取っている。（シェアリング）']},

{id:'x15', type:'SGE', name:'質問ジャンケン', min:15, stage:1, open:1, targets:[1,2,3,32], form:'ペア', portal:['sge02'],
 aim:'ジャンケンに勝った人が質問し、負けた人が答える。話す量が「性格」ではなく「ジャンケンの結果」で決まるので、ふだん話さない児童にも話す番が回ってきます。',
 steps:[
  '質問の例を黒板に10個掲示する（好きな食べ物・休みの日にすること・最近うれしかったこと など）。家族・お金・成績にかかわる質問は入れない。',
  'ペアでジャンケンをし、勝った人が質問を1つする。負けた人は答える。答えたくない質問には「パス」と言ってよい。',
  '3回ジャンケンをしたら、教師の合図で相手を替える。組み合わせは教師が決めておく。',
  '3人と話したら席に戻り、「初めて知ったこと」を1つだけノートに書く。'],
 share:['話した人の中で、意外な答えをしてくれた人はいましたか（挙手だけでよい）',
        '質問されてうれしかった質問はどれでしたか'],
 caution:'「パス」が出たときに、理由を聞いたり冷やかしたりしないことを先に約束してください。聞いた答えを、本人の許可なく全体で紹介しないでください。',
 prep:['質問の例10個の掲示（答えやすいものだけ）','ペアの組み合わせ表（教師が決める）'],
 flow:[[2],
  [1,'掲示された質問の例を読む。','「この質問なら答えられる」とつぶやく。'],
  [3,'ペアでジャンケンをし、勝った人が質問、負けた人が答える（3回）。','続けて勝って笑いが起きる。答えにつまって「パス」と言う児童もいる。'],
  [4,'相手を替えて、同じことをあと2回行う。','2人目、3人目になると質問の仕方がうまくなる。'],
  [2,'席に戻り、初めて知ったことを1つノートに書く。','「料理をするなんて知らなかった」と書く。'],
  [3]],
 evals:['ジャンケンの結果に合わせて、質問したり答えたりしている。（観察）',
        '話した相手について、初めて知ったことに気づいている。（ノートの記述）']},

{id:'x16', type:'SGE', name:'かくれたファインプレー（ひみつの友達）', min:20, stage:2, open:1, targets:[33,10,29,12], form:'個人', portal:['sge01'],
 aim:'一人一人に「ひみつの友達」を割り当て、1週間、その人が学級のためにしたことを見つけてカードに書く。全員が必ず1枚受け取るので、承認が一部の児童に集まりません。',
 steps:[
  '月曜に、教師が一人一人に「ひみつの友達」の名前を書いた紙をこっそり渡す。くじにせず、教師が組み合わせを決める。誰が誰の担当かは最後まで言わない。',
  '1週間、その友達が「みんなのためにしたこと」を見つけてメモする（落ちていたごみを拾った、配り物を手伝った など）。',
  '木曜までにカードに清書して出す。「◯◯してくれて、◯◯が助かった」の形で書く。教師が全員分を読んでから渡す。',
  '金曜の学級活動でカードを渡す。まず一人で読み、そのあと、ひみつの友達が誰だったかを当てる。'],
 share:['自分のしたことに気づいてくれた人がいると知って、どう思いましたか',
        '1週間、友達のよいところを探していて、学級の見え方は変わりましたか'],
 caution:'見つけられない児童が出るので、水曜に一度「メモは何個たまった？」と全体に聞き、0個の児童には教師がこっそりヒントを出してください。カードは必ず教師が読んでから渡します。形だけの言葉や皮肉が入っていたら、書き直しを頼んでください。被害を訴えている児童と加害の可能性がある児童は、どちら向きにも組みません。',
 prep:['ひみつの友達の名前を書いた紙（一人1枚。教師が組み合わせを決める）','メモ用紙','カード（一人1枚）'],
 flow:[[3],
  [0,'（月曜）ひみつの友達の名前を、こっそり受け取る。','「誰だろう」と周りを見回す。紙を見られないように隠す。','事前'],
  [0,'（1週間）その友達がみんなのためにしたことを見つけて、メモする。','「なかなか見つからない」と困る児童がいる。','事前'],
  [0,'（木曜まで）メモをもとに、カードに清書して出す。','「◯◯してくれて助かった」の形に合わせて書く。','事前'],
  [10,'カードを受け取って読み、ひみつの友達が誰だったかを当てる。','カードを読んでにっこりする。「えっ、見てたの？」と驚く声が出る。'],
  [7]],
 evals:['1週間、担当の友達が学級のためにしたことを見つけて、具体的に書いている。（メモ・カード）',
        '自分のしたことが誰かの役に立っていたことに気づいている。（シェアリング）']},

{id:'y1', type:'SST', name:'あたたかい言葉かけ（失敗した友達に）', min:15, stage:1, open:0, targets:[11,28,29,24], form:'3人組', portal:['sst02'],
 skill:'友達が失敗したときに声をかける',
 aim:'「失敗したときに励ましてくれる」の得点に直接対応します。承認が成功にしか配られていない学級の急所です。',
 steps:[
  '【教示】「失敗したときにかけてもらってうれしかった言葉」を全体で3つ集め、板書する。',
  '【モデル】教師が2回演じる。1回目は無視して通り過ぎる。2回目は「ドンマイ、次いこ」と言う。「どっちのクラスにいたい？」と聞く。',
  '【練習】3人組。失敗役・声かけ役・見る役。給食をこぼした／リレーで転んだ／発表で詰まった、の3場面を交代でやる。',
  '【返し】見る役が「よかった言葉」を1つだけ言う。直すところは言わせない。',
  '【定着】集めた言葉を教室に掲示し、使えた場面を帰りの会で報告する。報告するのは言った側ではなく、言われた側。'],
 share:['言われてうれしかった言葉と、その理由は何でしたか',
        '次に友達が失敗したとき、どの言葉を使ってみますか'],
 caution:'「がんばれ」は失敗直後には効きにくいので、板書のときに「がんばれ以外」で集めてください。',
 prep:['場面カード（給食をこぼした／リレーで転んだ／発表で詰まった）','集めた言葉を書く短冊（掲示用）'],
 flow:[
  [3,'失敗したときにかけてもらってうれしかった言葉を出し合う（「がんばれ」以外）。','「ドンマイ」「大丈夫？」「次いこう」などが出る。思いつかずに黙る児童もいる。'],
  [2,'教師の2つの演技を見て、どちらのクラスにいたいかを考える。','1回目の無視の場面で教室が静かになる。2回目で「こっちがいい」と声が出る。'],
  [6,'3人組で、失敗役・声かけ役・見る役を交代しながら3つの場面で練習する。','照れて小声になる。「ドンマイ」だけで終わり、次の一言が出ない児童がいる。'],
  [2,'見る役が、よかった言葉を1つだけ伝える。','「『次いこ』の言い方がやさしかった」と具体的に言う。'],
  [2,'掲示の使い方と、帰りの会で報告する約束を確かめる。','「言われた人が報告するの？」と確かめる声が出る。']],
 evals:['失敗した友達への声かけを、場面に合った言葉で言っている。（練習の観察）',
        '言われる側の気持ちを考えて、使ってみたい言葉を選んでいる。（ふりかえり）'],
 scenes:['給食をこぼした友達に（学級活動で練習）','リレーや球技でミスをした友達に（体育の前の5分で）','発表で言葉に詰まった友達に（授業で発表する前に確認）']},

{id:'y2', type:'SST', name:'仲間への入り方・誘い方と、断り方', min:15, stage:1, open:0, targets:[19,20,37,39], form:'3人組', portal:['sst04','sst01'],
 skill:'遊びに誘う・仲間に入る・断る',
 aim:'誘えない理由の多くは性格ではなく、断られたときの手順を知らないことです。断り方をセットで教えると、誘うコストが下がります。',
 steps:[
  '【教示】4つのセリフを配る。誘う「いっしょにやろう」／入る「入っていい？」／断られたとき「じゃあ、あとでね」／断る側「今は2人でやりたいから、次ね」。',
  '【モデル】教師どうし、または教師と代表児童で演じる。断られる場面を必ず入れる。',
  '【練習】3人組。誘う・断る・見る。全員が断る役を経験する。',
  '【返し】「断られたあと、どんな気持ちだった？」を全員に聞く。断ることが悪ではないと確認する。',
  '【定着】4つのセリフを掲示。休み時間に使えたら帰りの会で報告。報告は言われた側から。'],
 share:['断られたとき、どんな言い方なら嫌な気持ちが小さかったですか',
        '4つのセリフのうち、明日の休み時間に使えそうなのはどれですか'],
 caution:'断る役をやらせないと、断られる恐怖が消えません。ここを省略すると効果が出ないので、時間が足りない場合は誘う練習を削って断る練習を残してください。',
 prep:['4つのセリフの掲示（誘う／入る／断られたとき／断る側）','セリフカード（3人組に1組）'],
 flow:[
  [2,'4つのセリフを読み、それぞれどんな場面で使うかを確かめる。','「『今は2人でやりたい』って言っていいの？」と驚く声が出る。'],
  [3,'教師の演技を見る。断られる場面と、そのあとの言い方に注目する。','断られた場面で「かわいそう」とつぶやく。「じゃあ、あとでね」で空気がゆるむ。'],
  [6,'3人組で、誘う役・断る役・見る役を交代し、全員が断る役をする。','断る役で言葉に詰まる。セリフカードを見ながら言う児童がいる。'],
  [2,'断られたあとの気持ちを、一人ずつ言う。','「思ったより嫌じゃなかった」「理由があると平気」という声が出る。'],
  [2,'休み時間に使えたら、言われた側が帰りの会で報告する約束を確かめる。','「言われた人が言うの？」と確かめる。']],
 evals:['誘う・入る・断る・断られたときのセリフを、場面に合わせて言っている。（練習の観察）',
        '断ることも断られることも悪いことではないと捉えている。（ふりかえり）'],
 scenes:['休み時間の遊びに誘う・入る（学級活動で練習）','班の作業や調べ学習で「いっしょにやろう」と声をかける（授業の前に確認）','行事の準備や係の仕事で、手伝いに入る・今は断る（行事の前の朝の会で）']},

{id:'y3', type:'SST', name:'あたたかい言葉とチクチク言葉', min:15, stage:1, open:0, targets:[15,16,18,21], form:'4人班', portal:['sst02'],
 skill:'言葉の線引きを学級で共有する',
 aim:'「嫌なことをされて辛い」「ばかにされて教室にいたくない」に対応します。気持ちの想像より先に、基準の共有が効きます。',
 steps:[
  '【教示】言葉カードを20枚用意する。「ドンマイ」「うざい」「すごいね」「またお前か」「べつに」「ありがとう」など。',
  '【分類】班でセーフ・アウト・微妙の3つに分ける。全体では、意見が割れたカードだけを話し合う。',
  '【基準】着地点は「言った側がセーフでも、言われた側がアウトと言ったらアウト」。この一文を模造紙に書く。',
  '【練習】微妙に分類された言葉を、言い方を変えて言い直す練習をする。',
  '【定着】以後の指導は、叱らずに掲示を指さすだけにする。'],
 share:['意見が割れた言葉は、どんなときにアウトになると思いますか',
        'この学級で、これから増やしたい言葉はどれですか'],
 caution:'教師が最初に正解を言わないでください。子どもが分類することに意味があります。割れたカードこそが、その学級の実際の争点です。',
 prep:['言葉カード20枚（班に1組）','分類用の台紙（セーフ・アウト・微妙）','模造紙（基準の一文を書いて掲示する）'],
 flow:[
  [2,'言葉カードを受け取り、分類のしかたを聞く。','「うざい、はアウトでしょ」とすぐ声が出る。'],
  [5,'班で、言葉カードをセーフ・アウト・微妙の3つに分ける。','「べつに」「またお前か」で意見が割れ、「言い方による」という声が出る。'],
  [3,'意見が割れたカードを全体で話し合い、学級の基準の一文を確かめる。','「言った人はふざけただけでも……」と、言われた側の立場で考える発言が出る。'],
  [3,'微妙に分けた言葉を、言い方を変えて言い直す。','言い方を変えるだけで印象が変わることに気づき、笑いが起きる。'],
  [2,'基準の一文を掲示し、これからの約束を確かめる。','「先生が指さしたら言い直せばいいんだ」と確かめる。']],
 evals:['言葉を分類するとき、言われた側の受け止め方を理由にして考えている。（班での発言）',
        '微妙な言葉を、相手が受け取りやすい言い方に言い直している。（練習の観察）'],
 scenes:['言葉カードの分類で基準をつくる（学級活動で）','休み時間・給食の場面カードで、言い方を変える練習をする（朝の会の10分で）','行事の練習中にかける言葉を、セーフの言葉から選んで決めておく（行事の前に）']},

{id:'y4', type:'SST', name:'怒りの温度計', min:20, stage:1, open:1, targets:[16,17,18], form:'個人→ペア', portal:['sst06'],
 skill:'手が出る前に止める',
 aim:'「暴力を受けて辛い」に複数名が該当する学級向け。加害側を叱る指導と並行して、全員に手順を渡します。',
 steps:[
  '【教示】怒りを0〜10で表す温度計を配る。「10になると手が出る」ことを確認する。',
  '【自己観察】最近の出来事を1つ書き、そのときの数字を書く。共有はしない。',
  '【方法】5を超えたときにやることを3つ決める（その場を離れる／数を数える／先生のところに行く）。学級で共通のものにする。',
  '【練習】ロールプレイ。「わざとぶつかられた」場面で、離れる練習を実際にやる。',
  '【定着】温度計を机に貼る。教師は「今いくつ？」とだけ聞く。'],
 share:['5を超えそうなとき、あなたが選ぶ方法はどれですか（書くだけでよい）',
        '学級で決めた3つの方法を、どんな場面で使えそうですか'],
 caution:'書いた内容を発表させないでください。ここは自己開示の場ではありません。集める場合も回収しないほうが安全です。',
 prep:['怒りの温度計のワークシート（0〜10の目盛り。一人1枚）','机に貼る小さな温度計カード','ロールプレイの場面カード'],
 flow:[
  [3,'怒りを0〜10の温度計で表すことを知り、10になると手が出やすいことを確かめる。','「すぐ10になる人もいる」と笑いが起きる。'],
  [4,'最近の出来事を1つ思い出し、そのときの温度をワークシートに書く（発表しない）。','書くのをためらう児童がいる。「書かなくてもいい」と聞いて安心する。'],
  [5,'5を超えたときにやることを出し合い、学級共通の3つを決める。','「深呼吸」「その場を離れる」「先生に言う」などが出る。'],
  [5,'「わざとぶつかられた」場面で、その場を離れる練習を実際にする。','演技でもむっとした顔になる。離れたあとに「意外とできる」と言う。'],
  [3,'温度計カードを机に貼り、使い方を確かめる。','「『今いくつ？』と聞かれたら数字だけ言えばいいんだ」と確かめる。']],
 evals:['自分の怒りの強さを数字で捉え、5を超えたときの方法を選んでいる。（ワークシート。回収しない場合は観察）',
        'ロールプレイで、手を出さずにその場を離れる行動をとっている。（練習の観察）'],
 scenes:['「わざとぶつかられた」場面で離れる練習（学級活動で）','ゲームや試合で負けそうな場面で練習（体育の前の5分で）','順番を抜かされた・物を勝手に使われた場面で練習（朝の会の10分で）']},

{id:'y5', type:'SST', name:'「わからない」の言い方と受け止め方', min:15, stage:1, open:0, targets:[5,15], form:'ペア', portal:['sst07'],
 skill:'授業中に「わからない」と言う／それを受け止める',
 aim:'発言の安全が確保されていないと、学級会も中核層だけのものになります。自治の前提条件です。',
 steps:[
  '【教示】「わからない」には3種類あると教える。①どこがわからないかわからない ②途中まではわかる ③言葉の意味がわからない。',
  '【モデル】教師が「先生も、ここが今わからない」と実際に言う。大人が使わない言葉は定着しません。',
  '【練習】ペアで、算数の問題を1問使って「①〜③のどれか」を言う練習をする。',
  '【受け止め】聞いた側は「そこ、自分もかも」か「どこまでわかった？」のどちらかを返す。この2つだけ。',
  '【定着】以後、授業中に「わからない」が出たら、教師が必ず「今のが一番助かった。同じところで止まってる人？」と返して挙手させる。毎時間1回。'],
 share:['3種類の「わからない」のうち、いちばん言いやすそうなのはどれですか',
        '友達の「わからない」に、どちらの言葉で返しますか'],
 caution:'冷やかしが出た瞬間の対応を先に決めておいてください。叱らずに「今の反応、もう一回見せて」と言うと笑いが止まります。',
 prep:['3種類の「わからない」の掲示','練習用の算数の問題（ペアに1問）','受け止めの2つの言葉のカード'],
 flow:[
  [3,'「わからない」には3種類あることを知る。','「①がいちばん多いかも」とつぶやく。'],
  [2,'教師が「先生も、ここが今わからない」と言うのを見る。','「先生でもわからないことがあるんだ」と驚く。'],
  [5,'ペアで算数の問題を使い、①〜③のどれかを言う練習をする。','「②途中まではわかる」と言うと、相手が「どこまで？」と聞き返して話が進む。'],
  [3,'聞いた側は「そこ、自分もかも」か「どこまでわかった？」で返す。','「自分もかも」と返されて、ほっとした表情になる。'],
  [2,'授業中の「わからない」に教師がどう返すかを聞き、約束を確かめる。','「わからないって言うと助かるの？」と確かめる。']],
 evals:['自分のわからなさが3種類のどれにあたるかを、言葉にしている。（練習の観察）',
        '友達の「わからない」を、決めた2つの言葉で受け止めている。（練習の観察）'],
 scenes:['算数の問題で「わからない」を言う（学級活動で練習）','国語や社会の話し合いで、言葉の意味がわからないと言う（授業の最初に確認）','係や行事の準備で、やり方がわからないと言う（係の相談タイムで）']},

{id:'y6', type:'SST', name:'係活動での意見の言い方・頼み方', min:15, stage:2, open:0, targets:[31,38,39,33], form:'係ごと', portal:['sst07','sst08'],
 skill:'集団の中で提案する・人に頼む',
 aim:'自治的な学級は「言い出せる子」の人数で決まります。係の相談タイムの前に置いてください。',
 steps:[
  '【教示】提案の型を3つ渡す。「〜したらどうかな」「〜で困ってるから、〜してほしい」「〜と〜、どっちがいい？」。',
  '【モデル】うまくいかない例を先に見せる。黙っている／全部自分で決める／「なんでもいい」と言う、の3つ。',
  '【練習】実際の係の課題で試す。架空の場面にしないこと。',
  '【返し】班の中で「いちばん動きやすかった言い方」を1つ選ぶ。',
  '【定着】月1回15分の係の相談タイムを時間割に入れる。教師は1分ずつ回って「何決まった？」とだけ聞く。'],
 share:['3つの型のうち、自分の係でいちばん使えそうなのはどれですか',
        '頼まれた側は、どの言い方だと動きやすかったですか'],
 caution:'意見を言うのが苦手な児童は、係の中の役割を記録係ではなく提案係に固定してください。意見を言うことを仕事にしてしまうのがいちばん早い。',
 prep:['提案の型3つの掲示','各係の今の課題（事前に教師が係ごとに聞いておく）'],
 flow:[
  [2,'提案の型を3つ知る。','「『どっちがいい？』なら言えそう」という声が出る。'],
  [3,'うまくいかない例を見て、何が困るかを考える。','「なんでもいい」の場面で笑いが起きる。「それ、よく言う」とつぶやく。'],
  [6,'自分の係の実際の課題について、型を使って提案したり頼んだりする。','型を見ながら言う。言い出せない児童に、型のカードを指さして促す児童がいる。'],
  [2,'班で、いちばん動きやすかった言い方を1つ選ぶ。','「『困ってるから〜してほしい』だとすぐ動けた」と理由を言う。'],
  [2,'月1回の係の相談タイムで型を使うことを確かめる。','「次の相談タイムはいつ？」と聞く。']],
 evals:['係の課題について、型を使って提案したり頼んだりしている。（練習の観察）',
        '相手が動きやすい頼み方の工夫に気づいている。（ふりかえり）'],
 scenes:['自分の係の今の課題を相談する（学級活動で）','班での調べ学習の分担を決めるときに使う（授業の最初の5分で）','行事の準備で、ほかの係に頼みごとをする（行事前の相談タイムで）']},

{id:'y7', type:'SST', name:'教え方・教わり方（答えを言わずにヒントで）', min:20, stage:2, open:0, targets:[4,6,5,13], form:'ペア', portal:['sst07'],
 skill:'答えを言わずにヒントで教える／どこまでわかったかを言って教わる',
 aim:'「教えて」「いいよ」が、答えを写すことになっている学級は少なくありません。教える側は答えを言わずにヒントを1つ、教わる側は「どこまでわかったか」を言う。この型があると、わかった喜びが教わった側に残ります。',
 steps:[
  '【教示】「教える」には2種類あると示す。答えを言う教え方と、ヒントを出す教え方。「自分で解けたときのうれしさが残るのは、どっち？」と聞く。',
  '【モデル】教師と児童役で2回演じる。1回目は答えを全部言ってしまう。2回目は「どこまでわかった？」と聞いてから、ヒントを1つだけ出す。',
  '【練習】ペアで、算数の文章題を1問ずつ使う。教わる側は「ここまではわかった、ここからがわからない」と言い、教える側はヒントを1つだけ出す。役を交代する。',
  '【返し】教わった側が「どのヒントで動けたか」を1つ伝える。教えた側は、答えを言わずにすんだかを自分で振り返る。',
  '【定着】授業の練習問題の時間に「ヒントは1つまで」の合図を決め、教師も同じ型で個別指導をする。'],
 share:['自分で解けたとき、答えを聞いたときと比べてどんな気持ちでしたか',
        '「どこまでわかった？」と聞かれて、言いやすかったですか'],
 caution:'教える側が「こんなのもわからないの」と言ったら、その場で止めてください。教わる側がいつも同じ児童にならないよう、得意な教科がちがう組み合わせを教師が決め、両方の役を必ず経験させます。',
 prep:['練習用の算数の文章題（ペアに2問）','「ヒントは1つまで」の掲示','教わる側の言い方カード（「ここまではわかった、ここからがわからない」）'],
 flow:[
  [3,'2種類の教え方を知り、どちらがうれしさが残るかを考える。','「答えを教えてもらうほうが楽」という本音も出る。'],
  [3,'教師の2つの演技を見て、違いを見つける。','2回目で「自分で解けた顔をしている」と気づく。'],
  [8,'ペアで、教わる側は「ここまではわかった」を言い、教える側はヒントを1つだけ出す。役を交代する。','つい答えを言いそうになって口を押さえる。ヒントが思いつかず考え込む。'],
  [3,'教わった側が、動けたヒントを1つ伝える。','「『図にかいてみたら』のヒントでわかった」と具体的に言う。'],
  [3,'授業での合図と約束を確かめ、ふりかえりの問いに答える。','「答えを言ったらだめなんだ」と確かめる声が出る。']],
 evals:['教えるときに答えを言わず、相手のわかっているところを聞いてからヒントを出している。（練習の観察）',
        '教わるときに、どこまでわかったかを自分の言葉で伝えている。（練習の観察・ふりかえり）'],
 scenes:['算数の文章題で教え合う（学級活動で練習）','漢字や計算の練習問題で、ヒントだけで教え合う（授業の後半10分で）','理科や社会の調べ学習で、まとめ方を教え合う（班の学習の前に確認）']},

{id:'y8', type:'SST', name:'めあての立て方（来週たしかめられる大きさに）', min:20, stage:1, open:1, targets:[6,4], form:'個人→ペア',
 skill:'めあてを「何を・どれだけ・いつ」で立てる',
 aim:'「がんばる」は、めあてではなく気持ちです。何を・どれだけ・いつやるかまで小さくすると、1週間後に「できた」が確かめられ、努力が目に見えるものになります。',
 steps:[
  '【教示】よいめあての3つの条件（何を・どれだけ・いつ）を板書し、「算数をがんばる」を例に、どこが足りないかを考えさせる。',
  '【モデル】教師が自分のめあてを言い換えて見せる。「早く寝る」→「平日は、夜10時までに布団に入る」。',
  '【練習】一人で学習のめあてを1つ書き、ペアで交換する。相手は「どれだけ？」「いつ？」のどちらかを質問し、書いた本人が直す。',
  '【返し】ペアの相手が、直したあとのめあてで「1週間後に確かめられそう」なところを1つ伝える。',
  '【定着】めあてをノートに書いて1週間取り組み、翌週の朝の会でできた日に丸をつける。できなかったら、量を半分にして立て直す。'],
 share:['めあてを小さくしてみて、できそうな気持ちは変わりましたか',
        '1週間後にできていなかったら、どう立て直しますか'],
 caution:'めあての中身を全体で発表させたり、達成した日数を比べたりしないでください。家庭での学習時間や環境は児童によって大きく違います。「量を半分にして立て直すのは、失敗ではなく作戦」と最初に言っておきます。',
 prep:['めあてカード（一人1枚。何を・どれだけ・いつ の欄）','3つの条件の掲示','1週間の記録表（ノートに貼る）'],
 flow:[
  [4,'3つの条件を知り、「算数をがんばる」に足りないものを考える。','「どれだけかが書いてない」とすぐ気づく。'],
  [2,'教師のめあての言い換えを聞く。','「先生も早く寝られないんだ」と笑いが起きる。'],
  [8,'一人でめあてを書き、ペアで「どれだけ？」「いつ？」と質問し合って直す。','「毎日漢字を練習する」を「毎日、夕食の前に漢字を5個」と直す。大きすぎるめあてを書く児童もいる。'],
  [3,'ペアの相手が、確かめられそうなところを伝える。','「5個なら毎日できそう」と言われて、うなずく。'],
  [3,'めあてをノートに書き、1週間後の確かめ方を知る。','「できなかったらどうなるの？」と気にする声が出る。']],
 evals:['めあてを、何を・どれだけ・いつの3つがわかる形で書いている。（めあてカード）',
        'できなかったときに、量や時間を変えて立て直そうとしている。（1週間後のふりかえり）'],
 scenes:['学習のめあてを立てる（学級活動で）','1週間取り組んだめあてを、量を変えて立て直す（翌週の朝の会で）','行事や係の仕事のめあてを、同じ3つの条件で立てる（行事の前に）']},

{id:'y9', type:'SST', name:'送る前に読み返す（文字だけの言葉）', min:20, stage:1, open:0, targets:[22,24], form:'3人組', portal:['sst02'],
 skill:'文字で送る前に、相手がどう受け取るかを読み返す',
 aim:'文字だけのやりとりでは、表情も声の調子も消えます。顔を見て言えば冗談ですむ言葉が、文字になると攻撃として届きます。送る前の読み返しを、学級全員の習慣にします。',
 steps:[
  '【教示】同じ「は？」「別にいいけど」を、教師が3通りの声の調子で言ってみせる。「文字にすると、どれに聞こえる？」と聞き、文字には表情と声が残らないことを確かめる。',
  '【モデル】架空のやりとり（学習用端末のチャットや、家で使うメッセージアプリ）を紙に書いて示す。「明日の持ち物なに？」に「自分で見れば」と返した場面を、受け取った側の気持ちで読む。',
  '【練習】3人組。場面カードの返信を、相手が嫌な気持ちにならない文に書き直す。送る役・受け取る役・読む役を交代し、受け取る役が「どう聞こえたか」を言う。',
  '【返し】読む役が、書き直した文のよかったところを1つ伝える。「顔文字を足す」より「理由を一言足す」ほうが伝わることに気づかせる。',
  '【定着】送る前の3つの確認（顔を見て同じことを言えるか／この画面をほかの人に見られて困らないか／今は送る時間か）を掲示し、学習用端末のチャットでも同じ約束にする。'],
 share:['書き直した文で、いちばん伝わり方が変わったのはどれでしたか',
        '送る前の3つの確認のうち、自分がいちばん忘れそうなのはどれですか'],
 caution:'学級で実際にあったやりとりや画面は、名前を消しても題材にしないでください。読んだ児童には誰のことかがわかります。この学級で項目22・23に該当がある場合は、先に実行策の「校内のいじめ対策組織に今日中に上げる」を進め、事実の確認と対応が済んでから、再発防止として架空の場面で行ってください。',
 prep:['場面カード（架空のやりとり。名前も架空にする）','書き直し用のワークシート','送る前の3つの確認の掲示'],
 flow:[
  [3,'同じ言葉が、声の調子でまったく違って聞こえることを確かめる。','3通りの「は？」に笑いが起きる。「文字だと怒っているように見える」という声が出る。'],
  [3,'架空のやりとりを、受け取った側の気持ちで読む。','「言った人は冗談のつもりかも」「でも受け取った人にはわからない」と意見が分かれる。'],
  [8,'3人組で、場面カードの返信を書き直し、受け取る役がどう聞こえたかを言う。','「ごめん、今わからないから、あとで見て送るね」のように理由を足した文が出る。顔文字だけ足して済ませる児童もいる。'],
  [3,'読む役が、書き直した文のよかったところを伝える。','「理由が一言あるとやさしく見える」と気づく。'],
  [3,'送る前の3つの確認を知り、学習用端末でも同じ約束にすることを確かめる。','「スマホを持っていないから関係ない」という声が出る。']],
 evals:['相手の受け取り方を考えて、文字の言葉を書き直している。（ワークシート）',
        '送る前の3つの確認を、自分の使い方に当てはめて考えている。（ふりかえり）'],
 scenes:['友達への返信を書き直す（学級活動で）','学習用端末のチャットやコメント欄で、送る前に読み返す（端末を使う授業の最初に確認）','行事の相談などグループでの連絡で、急いで送る前の読み返し（長期休みの前に）']},

{id:'y10', type:'SST', name:'グループから外さない・外されたとき', min:20, stage:1, open:0, targets:[23,22,21], form:'3人組',
 skill:'グループでのやりとりで人を外さない／外されたと感じたら大人に相談する',
 aim:'SNSやゲームのチャットでの「外す」は、教室の中より見えにくく、外された側だけが気づいています。外さないための言い方と、外されたと感じたときの相談の手順を、全員に同じように渡します。',
 steps:[
  '【教示】グループでの「外す」には3つの形があると示す。招待しない／勝手に退会させる／入っているのに返事をしない。どれも、された側にはつらいことを確かめる。',
  '【モデル】架空の「なかよし6人グループ」（名前は動物などにする）の画面を紙で示す。一人だけ返事がもらえない場面を読み、その一人と、見ている5人のうちの一人の気持ちを考える。',
  '【練習】3人組で、場面カードの言い方を練習する。「その話は学校でしよう」「その一言はやめよう」と送る、見ているだけになっている友達に個別に声をかける、など。',
  '【返し】見る役が「その一言なら自分にも言えそう」と思ったものを1つ伝える。',
  '【定着】外されたと感じたときの手順（画面を保存する／返信で言い返さない／家の人か先生に見せる）を掲示し、保護者にも学級通信で同じ内容を知らせる。'],
 share:['見ているだけの5人のうちの一人だったら、どの一言なら言えそうですか',
        '外されたと感じたとき、最初に相談するなら誰にしますか（書くだけでよい）'],
 caution:'学級で実際に起きていることを、架空の話として扱わないでください。被害を受けている児童には、自分のことだとすぐにわかります。項目23に該当がある場合は、事実の確認と対応を先に済ませてから実施します。スマートフォンを持っていない児童もいるので、学習用端末やゲームのチャットも同じだと伝えてください。',
 prep:['架空のグループ画面を印刷した紙（名前は動物などにする）','場面カード','相談の手順の掲示','学級通信（保護者向けに同じ内容を知らせる）'],
 flow:[
  [3,'「外す」の3つの形を知る。','「返事をしないのも外すことになるの？」と驚く声が出る。'],
  [4,'架空のグループ画面を読み、外された一人と、見ている一人の気持ちを考える。','「見ているだけの人も、何か言いにくい」と、見ている側の気持ちに気づく。'],
  [7,'3人組で、場面カードの言い方を練習する。','「その一言はやめよう」は言いにくそうにする。「個別に声をかける」なら言えそうという声が出る。'],
  [3,'見る役が、自分にも言えそうな一言を伝える。','「学校で話そう、なら言える」と具体的に挙げる。'],
  [3,'外されたと感じたときの相談の手順を確かめる。','「画面を保存していいの？」と確かめる。']],
 evals:['グループの中で人を外さないための一言を、自分にも言える形で選んでいる。（練習の観察・ふりかえり）',
        '外されたと感じたときの相談の手順を理解している。（ふりかえり）'],
 scenes:['架空のグループ画面で、外さない言い方を練習する（学級活動で）','学習用端末のチャットやコメント機能で、全員に返事をする約束を確かめる（端末を使う授業の前に）','相談の手順を確かめ直す（長期休みの前に。学級通信と合わせて）']},

{id:'y11', type:'SST', name:'聞き方名人（最後まで聞く）', min:15, stage:1, open:0, targets:[26,15,24], form:'ペア', portal:['sst03'],
 skill:'話を最後まで聞き、聞いたことを短く返す',
 aim:'「最後まで聞く」は、黙っていることではなく、話し終わるまで待ってから返すことです。聞き方の型を全員で共有すると、発表したときに冷やかされない学級の土台になります。',
 steps:[
  '【教示】聞き方の3つの道具を示す。うなずく／話し終わりを2秒待つ／「〜ってことだね」と短く返す。目を合わせるのが苦手なら、合わせなくてよいと伝える。',
  '【モデル】教師が協力者（または人形）と演じる。1回目は話の途中で口をはさむ。2回目は最後まで聞いて短く返す。児童を、さえぎられる役にはしない。',
  '【練習】ペアで、話す役が「休みの日にしたこと」を1分話し、聞く役は3つの道具のどれか1つを使う。役を交代し、2回目は別の道具を使う。',
  '【返し】話した側が「聞いてもらえていると分かった瞬間」を1つ伝える。',
  '【定着】授業の話し合いで、教師が「2秒」と言ったら話し終わりを待つ合図にする。3つの道具を教室に掲示する。'],
 share:['聞いてもらえていると分かったのは、相手がどうしたときでしたか',
        '3つの道具のうち、自分に合っているのはどれでしたか'],
 caution:'目を合わせることや姿勢を正すことを、聞いている証拠として求めないでください。目を合わせないほうが話に集中できる児童もいます。聞いているかどうかは、返した言葉で判断します。',
 prep:['3つの道具の掲示（うなずく／2秒待つ／短く返す）','話題カード（休みの日にしたこと・好きな食べ物 など）','タイマー'],
 flow:[
  [2,'聞き方の3つの道具を知る。','「2秒も待つの？」と驚く声が出る。'],
  [3,'教師の2つの演技を見て、話し手の気持ちを考える。','口をはさまれた場面で「最後まで言わせてあげて」とつぶやく。'],
  [6,'ペアで、1分話す役と聞く役を交代し、道具を1つずつ使ってみる。','2秒待てずに話しかけてしまう。「〜ってことだね」と返すと、話し手がうれしそうにうなずく。'],
  [2,'話した側が、聞いてもらえていると分かった瞬間を伝える。','「最後に短くまとめてくれたとき」と具体的に言う。'],
  [2,'授業での「2秒」の合図と、掲示の使い方を確かめる。','「先生が2秒と言ったら待つんだね」と確かめる。']],
 evals:['相手が話し終わるまで待ち、聞いた内容を短く返している。（練習の観察）',
        '自分に合った聞き方の道具を選び、使う場面を考えている。（ふりかえり）'],
 scenes:['休みの日の話を聞く（学級活動で練習）','授業の話し合いで、友達の意見を最後まで聞いてから返す（国語や道徳の話し合いの前に確認）','学級会や係の相談で、司会が「2秒」の合図を使う（学級会の前に）']},

{id:'y12', type:'SST', name:'あやまり方（3つのセット）', min:20, stage:1, open:0, targets:[25,28,24], form:'3人組', portal:['sst05'],
 skill:'何をしたか・ごめんなさい・これからどうするかを言ってあやまる',
 aim:'「ごめん」の一言で終わると、言われた側には何が伝わったのかがわかりません。何をしたか・ごめんなさい・これからどうするか、の3つをそろえると、関係を直すための言葉になります。',
 steps:[
  '【教示】あやまり方の3つのセットを示す。①何をしたかを言う ②「ごめんなさい」と言う ③これからどうするかを言う。',
  '【モデル】教師が2回演じる。1回目は目をそらして「ごめん」とだけ言う。2回目は「消しゴムを借りたまま返さなくて、ごめんなさい。これからは使ったらすぐ返すね」と言う。',
  '【練習】3人組で、架空の場面カード（借りた物を返し忘れた／ぶつかって筆箱を落とした／約束の時間に遅れた）を使い、あやまる役・あやまられる役・見る役を交代する。',
  '【返し】あやまられた役が「どの部分で気持ちが軽くなったか」を1つ伝える。',
  '【定着】3つのセットを掲示する。トラブルのあとは、教師が掲示を指さして3つがそろうのを待つ。あやまられた側に「いいよ」を言わせることはしない。'],
 share:['3つのうち、どの部分で気持ちが軽くなりましたか',
        'あやまられても、すぐに「いいよ」と言えないのはどんなときですか'],
 caution:'起きたばかりの実際のトラブルを、練習の題材にしないでください。あやまられた側に「いいよ」と言わせる指導はしません。「わかった」と受け取るだけでよく、許すかどうか、いつ許すかは、あやまられた側が決めることです。',
 prep:['3つのセットの掲示','場面カード（借りた物を返し忘れた／ぶつかって筆箱を落とした／約束の時間に遅れた）'],
 flow:[
  [3,'あやまり方の3つのセットを知る。','「ごめんだけじゃだめなの？」という声が出る。'],
  [3,'教師の2つのあやまり方を見て、言われた側の気持ちを比べる。','1回目に「心がこもっていない」と声が出る。2回目に「これなら許せる」とうなずく。'],
  [8,'3人組で、場面カードを使い、役を交代しながら練習する。','①の「何をしたか」で照れて早口になる。③の「これから」が思いつかず止まる児童がいる。'],
  [3,'あやまられた役が、気持ちが軽くなった部分を伝える。','「これからどうするかを言ってくれたとき」と言う児童が多い。'],
  [3,'掲示の使い方と、「いいよ」を言わなくてよいことを確かめる。','「いいよって言わなくていいの？」と意外そうにする。']],
 evals:['何をしたか・ごめんなさい・これからどうするかの3つをそろえてあやまっている。（練習の観察）',
        'あやまられた側の気持ちを考え、すぐに許せない気持ちもあることに気づいている。（ふりかえり）'],
 scenes:['借りた物を返し忘れた場面で練習する（学級活動で）','外遊びでぶつかった・ルールを破った場面で練習する（体育や外遊びの前に）','班の作業で約束を守れなかった場面で練習する（班活動の前の5分で）']},

{id:'y13', type:'SST', name:'約束の守り方と、守れないときの伝え方', min:15, stage:1, open:0, targets:[30,27,25], form:'ペア',
 skill:'約束を守れないとわかったときに、先に伝えて代わりの案を出す',
 aim:'約束が破れるのは、多くの場合「守れない」とわかったあとに何も言わないからです。守れないとわかった時点で先に伝え、代わりの案を出す。これができると、約束を大事にしていることが相手に伝わります。',
 steps:[
  '【教示】約束が守れなくなる3つの理由（忘れた／できなくなった／最初から無理だった）を示し、どれでも「先に伝える」ことはできると確かめる。',
  '【モデル】教師が2回演じる。1回目は何も言わずに約束の場所に行かない。2回目は前の日に「ごめん、明日は行けなくなった。土曜はどう？」と伝える。',
  '【練習】ペアで、場面カード（遊ぶ約束・貸す約束・係の仕事の約束）を使い、「守れない」と先に伝えて代わりの案を出す練習をする。役を交代する。',
  '【返し】伝えられた側が「代わりの案があってよかったか」を一言で伝える。',
  '【定着】学級で決めたことを変えたいときも同じで、黙って破るのではなく学級会で「変えたい」と出す、と確かめる。約束を書きとめるメモの使い方も示す。'],
 share:['守れないと先に伝えられたとき、どんな気持ちになりましたか',
        '学級で決めたことを変えたいとき、どうすればよいですか'],
 caution:'約束を守れなかった実際の出来事を発表させないでください。家庭の事情で約束を守りにくい児童もいます。「守れなかったこと」ではなく「先に伝えたこと」を評価する活動にしてください。',
 prep:['場面カード（遊ぶ約束・貸す約束・係の仕事の約束）','約束メモ（ノートに貼れる小さなカード）'],
 flow:[
  [2,'約束が守れなくなる3つの理由を知る。','「忘れた、がいちばん多い」と笑いが起きる。'],
  [3,'教師の2つの演技を見て、約束をした相手の気持ちを比べる。','1回目で「ずっと待っていたらかわいそう」と声が出る。'],
  [5,'ペアで、守れないことを先に伝えて代わりの案を出す練習をする。','代わりの案がすぐに出てこない。「じゃあ、いつならいい？」と聞き返して決める。'],
  [2,'伝えられた側が、代わりの案についての気持ちを伝える。','「代わりの日があると安心する」と言う。'],
  [3,'学級で決めたことを変えたいときの方法と、約束メモの使い方を確かめる。','「学級会で出せばいいんだ」と確かめる。']],
 evals:['約束を守れないとわかったときに、先に伝えて代わりの案を出している。（練習の観察）',
        '学級で決めたことを変えたいときの手順を理解している。（ふりかえり）'],
 scenes:['遊ぶ約束を守れないときの伝え方（学級活動で練習）','係や当番の仕事ができないときに、先に伝えて代わりを頼む（係の相談タイムで）','学級で決めたルールを変えたいときに、学級会の議題として出す（学級会の前に）']},

{id:'y14', type:'SST', name:'さわやかに自分の考えを言う（3つの言い方）', min:20, stage:2, open:0, targets:[36,32,24], form:'3人組', portal:['sst01','sst09'],
 skill:'相手を責めずに、自分の考えを「わたしは」で伝える',
 aim:'周りに合わせて黙るか、強く言い返すか。その間にある「さわやかな言い方」を知ると、ほかの人に左右されずに、自分の考えで動ける場面が増えます。',
 steps:[
  '【教示】言い方には3種類あると示す。おこりんぼ（相手を責める）／だまりんぼ（言わずにがまんする）／さわやか（相手を責めずに「わたしは」で言う）。',
  '【モデル】「みんなで、ある人の悪口を書こうと誘われた」という架空の場面を、教師が3通りに演じる。さわやかな言い方は「わたしは書きたくない。別の話をしよう」。',
  '【練習】3人組で、場面カード（宿題を写させてと言われた／みんなが行くから一緒に来てと言われた／やりたくない遊びに誘われた）を使い、さわやかな言い方を練習する。誘う役・断る役・見る役を交代する。',
  '【返し】見る役が、さわやかに言えていたところを1つ伝える。「わたしは」が入っていたか、責める言葉がなかったかを見る。',
  '【定着】3つの言い方を掲示する。教師も、トラブル対応の場面で「先生は」で話すところを見せ続ける。'],
 share:['3つの言い方のうち、自分がよく使っているのはどれですか（書くだけでよい）',
        'さわやかに言われた側は、どんな気持ちでしたか'],
 caution:'だまりんぼの言い方を「悪い」と教えないでください。強い相手の前で黙るのは、身を守る大事な選択です。さわやかに言うのは「言えるとき」の選択肢を増やすためで、一人で強い相手に言いに行かせることはしません。危ないときは「いや」と言ってその場を離れ、大人に相談してよいと必ず伝えます。',
 prep:['3つの言い方の掲示（おこりんぼ／だまりんぼ／さわやか）','場面カード（宿題を写させて／一緒に来て／やりたくない遊び）'],
 flow:[
  [3,'3つの言い方を知る。','「自分はだまりんぼが多い」とつぶやく児童がいる。'],
  [3,'教師の3通りの演技を見て、言われた側の気持ちを比べる。','おこりんぼの演技で教室が静かになる。さわやかな言い方に「それなら言えそう」と声が出る。'],
  [8,'3人組で、場面カードを使ってさわやかな言い方を練習する。','「わたしは」から始めると言いやすいことに気づく。理由を長く言いすぎて、責める言葉が混ざる児童もいる。'],
  [3,'見る役が、さわやかに言えていたところを伝える。','「『別の話をしよう』と代わりを言えていた」と具体的に言う。'],
  [3,'掲示の使い方を確かめ、ふりかえりの問いに答える。','「先生もさわやかで話すの？」と聞く。']],
 evals:['相手を責める言葉を使わずに、「わたしは」で自分の考えを伝えている。（練習の観察）',
        '3つの言い方の違いを理解し、自分で言える場面と大人に相談する場面を区別している。（ふりかえり）'],
 scenes:['宿題を写させてと言われた場面で練習する（学級活動で）','学級会や班の話し合いで、多くの意見と違う考えを「わたしは」で言う（話し合いの前に確認）','みんなが行くから一緒に来て、と誘われた場面で練習する（長期休みの前に）']}
];

function exById(id){
  for(var i=0;i<EXERCISES.length;i++) if(EXERCISES[i].id===id) return EXERCISES[i];
  return null;
}
function domainOf(i){ return DOMAINS.filter(function(d){ return i>=d.from && i<=d.to; })[0]; }
function exGrouped(x){ return /ペア|組|班/.test(x.form||''); }

function stageLevel(a){
  if(/自治的/.test(a.stage)) return 4;
  if(/中集団/.test(a.stage)) return 3;
  if(/混沌/.test(a.stage)) return 1;          // 「混沌・緊張期 〜 小集団形成期」も末尾が小集団形成期なので先に判定する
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
    var okStage = x.stage<=lv, okOpen = x.open<=maxOpen;
    // block … 見送る理由（stage：段階が届いていない／open：自己開示が上限を超える）
    return {x:x, score:s, hit:hit, fit:(okStage && okOpen), careful:(soft && x.open>=2),
            block:{stage:!okStage, open:!okOpen}};
  });
  return {
    lv:lv, hard:hard, soft:soft, reasons:reasons, maxOpen:maxOpen,
    fit: scored.filter(function(r){ return r.fit && r.score>0; }).sort(function(p,q){ return q.score-p.score; }),
    held:scored.filter(function(r){ return !r.fit && r.score>0; }).sort(function(p,q){ return q.score-p.score; })
  };
}

/* ── 指導案（印刷用）の中身 ─────────────────
   画面には触れず、組み立てた中身だけを返す（HTMLにするのは app.js）。
   学級の情報は「項目ごとの該当人数」と領域の平均だけを使う。氏名・出席番号は入れない。 ── */
function exFrame(x, introMin, endMin){
  var grp = exGrouped(x), sge = x.type==='SGE';
  var intro = {phase:'導入', min:introMin||0, label:'',
    act: sge ? 'ねらいと約束を確かめる。' : '課題とルールを知る。',
    tch: (sge ? 'ねらいを一文で伝え、約束を3つ板書する（パスしてよい／人の話を笑わない／ここで聞いたことを外で話さない）。'
              : '課題・ルール・時間を板書する。できばえよりも、どう話し合い、どう協力したかを見ることを先に伝える。')
         + (grp ? '組み合わせは教師が決めて、始める前に発表する。' : ''),
    re: grp ? '「だれと組むの？」と組み合わせを気にする声が出る。' : '「何をするの？」と見通しを確かめる声が出る。'};
  var end = x.open>=3 ? {phase:'終末', min:endMin||0, label:'',
    act:'問いについて、ふりかえりカードに書く。発表は求めない。',
    tch:'問いを板書し、書く時間をとる。書いたものは集めない（本人が出したいときだけ受け取る）。最後に、教師から学級全体への感謝を短く伝えて終える。',
    re:'書きながら、受け取ったものをもう一度読み返す児童がいる。'}
  : {phase:'終末', min:endMin||0, label:'',
    act:(sge ? 'シェアリング' : 'ふりかえり')+'：問いについて'+(grp ? '班' : '近くの人と')+'で話し、全体で数人が発表する。',
    tch:'問いを板書し、感想ではなく問いに答えさせる。話したくない児童はパスでよい。「楽しかった」で止まったら「どの場面で？」と一度だけ問い返す。最後に、'
        +(sge ? '教師が見取った具体的な場面を1つ返して終える。'
              : '結果のよしあしではなく、誰のどんな一言や動きで'+(grp ? '班' : '学級')+'が動いたかを、教師が見取った場面から1つ返して終える。'),
    re:'「楽しかった」「くやしかった」だけで止まる児童がいる。'};
  return [intro, end];
}

function lessonPlan(a, x){
  if(typeof x==='string') x = exById(x);
  if(!x || !a) return null;
  var rx = prescribe(a);
  var fit = x.stage<=rx.lv && x.open<=rx.maxOpen;
  var careful = rx.soft && x.open>=2;

  var evidence = x.targets.filter(function(i){ return a.fc(i)>0; })
    .sort(function(p,q){ return a.fc(q)-a.fc(p) || p-q; })
    .map(function(i){ var d=domainOf(i); return {no:i, text:ITEMS[i-1], domain:d.name, count:a.fc(i), rev:!!d.rev}; });
  var seen={}, domains=[];
  x.targets.forEach(function(i){
    var d=domainOf(i); if(seen[d.key]) return; seen[d.key]=1;
    domains.push({key:d.key, name:d.name, mean:r1(a.means[d.key]), norm:r1(a.norms[d.key]), max:d.max, rev:!!d.rev});
  });

  var rows=[], fl=x.flow||[];
  if(x.type==='SST'){
    x.steps.forEach(function(s,i){
      var m=/^【(.+?)】\s*/.exec(s), f=fl[i]||[0,'',''], last=x.steps.length-1;
      rows.push({phase:f[3]||(i===0 ? '導入' : (i===last ? '終末' : '展開')), min:f[0]||0,
                 label:m ? m[1] : '', act:f[1]||'', tch:m ? s.slice(m[0].length) : s, re:f[2]||''});
    });
  } else {
    var fr = exFrame(x, (fl[0]||[0])[0], (fl[fl.length-1]||[0])[0]);
    rows.push(fr[0]);
    x.steps.forEach(function(s,i){
      var f=fl[i+1]||[0,'',''];
      rows.push({phase:f[3]||'展開', min:f[0]||0, label:'', act:f[1]||'', tch:s, re:f[2]||''});
    });
    rows.push(fr[1]);
  }
  var ord={'事前':0,'導入':1,'展開':2,'終末':3,'事後':4};
  rows = rows.map(function(r,i){ return {r:r, i:i}; })
             .sort(function(p,q){ return (ord[p.r.phase]-ord[q.r.phase]) || (p.i-q.i); })
             .map(function(o){ return o.r; });
  var total = rows.reduce(function(s,r){ return s+r.min; }, 0);

  var safety=[];
  safety.push('この学級の自己開示の上限はレベル'+rx.maxOpen+'（'+OPEN_LABEL[rx.maxOpen]+'）、本時で求める自己開示はレベル'+x.open+'（'+OPEN_LABEL[x.open]+'）です。');
  if(!fit) safety.push('この学級の今の状態では「今は見送るもの」に入ります。段階が上がり、被侵害得点と不満足群が下がってから実施してください。');
  if(careful) safety.push('侵害行為認知群と不満足群が多い学級です。組み合わせは必ず教師が決め、被害を訴えている児童と加害の可能性がある児童を同じ組にしないでください。');
  var net = (x.targets.indexOf(22)>=0 || x.targets.indexOf(23)>=0) && (a.fc(22)+a.fc(23))>0;
  if(net) safety.push('この学級では項目22・23（ネットいじめ）に該当があります。実施の前に、校内のいじめ対策組織での事実確認と対応を済ませてください。題材が実際の事案と重なると、被害を受けた児童は自分のことだと気づきます。');
  else if(a.concerns && a.concerns.some(function(c){ return c.lv===3; }))
    safety.push('この学級には、担任一人の工夫の範囲を超える水準の回答があります。エクササイズは、校内の組織での対応（実行策の PHASE 0）が動き出してから行ってください。');
  safety.push(x.caution);
  safety.push(x.type==='SST'
    ? '返しでは直すところを言わせず、よかった点だけを具体的に言わせます。直すところは教師が個別に伝えます。'
    : '「パスしてよい」を、始める前に言葉にしてください。一度でも強制すると、次から本音が出なくなります。');

  return {
    id:x.id, name:x.name, type:x.type, min:x.min, total:total, form:x.form||'', skill:x.skill||'', aim:x.aim,
    portal:(x.portal||[]).slice(),
    n:a.n, stage:a.stage, lv:rx.lv, stageName:STAGE_LABEL[rx.lv], maxOpen:rx.maxOpen, open:x.open,
    fit:fit, careful:careful,
    evidence:evidence, domains:domains, prep:(x.prep||[]).slice(), rows:rows,
    share:(x.share||[]).slice(), shareLabel:(x.type==='SST' ? 'ふりかえりの問い' : 'シェアリングの問い'),
    evals:(x.evals||[]).slice(), safety:safety
  };
}

/* ── 実施プログラム（6週間）─────────────────
   処方されたもの（prescribe の fit）だけで組む。合わないものは最初から入らない。
   本体は〈協同課題 → 浅いSGE → 中程度のSGE〉の順に1週1つ。同じ層の中は段階の低いものから。
   SSTは別の列で、上位の2つを場面を変えて3回ずつ（1・3・5週目と2・4・6週目）。 ── */
var EX_TIER_NAME = ['SSTを中心に','土台づくり（協同課題）','関係づくり（浅い自己開示）','承認を配る（中程度の自己開示）'];
function exTier(x){ return x.type==='SST' ? 0 : (x.type==='協同課題' ? 1 : (x.open<=1 ? 2 : 3)); }

function buildProgram(a, rx){
  rx = rx || prescribe(a);
  var main = rx.fit.filter(function(r){ return r.x.type!=='SST'; }).sort(function(p,q){
    return exTier(p.x)-exTier(q.x) || p.x.stage-q.x.stage || p.x.open-q.x.open || q.score-p.score;
  });
  var T = {1:[],2:[],3:[]};
  main.forEach(function(r){ T[exTier(r.x)].push(r); });
  var take = {1:Math.min(2,T[1].length), 2:Math.min(2,T[2].length), 3:Math.min(2,T[3].length)};
  var rest = 6-take[1]-take[2]-take[3];
  [2,1].forEach(function(t){ var add=Math.min(rest, T[t].length-take[t]); if(add>0){ take[t]+=add; rest-=add; } });
  var seq = T[1].slice(0,take[1]).concat(T[2].slice(0,take[2]), T[3].slice(0,take[3]));

  var ssts = rx.fit.filter(function(r){ return r.x.type==='SST'; });
  var A = ssts[0]||null, B = null;
  if(A) B = ssts.slice(1).filter(function(r){ return r.hit.some(function(i){ return A.hit.indexOf(i)<0; }); })[0] || ssts[1] || null;

  function item(kind, r, extra){
    var o = {kind:kind, id:r.x.id, name:r.x.name, type:r.x.type, min:r.x.min, open:r.x.open, careful:!!r.careful};
    if(extra) Object.keys(extra).forEach(function(k){ o[k]=extra[k]; });
    return o;
  }
  var weeks = [];
  if(seq.length || A){
    for(var w=1; w<=6; w++){
      var items=[], m=seq[w-1], tier=0, rep=false;
      if(!m && seq.length){ m = seq[(w-1-seq.length)%seq.length]; rep=true; }
      if(m){ tier=exTier(m.x); items.push(item(rep?'repeat':'main', m)); }
      var S = (w%2===1) ? A : B, nth = Math.ceil(w/2);
      if(S) items.push(item('sst', S, {nth:nth, scene:(S.x.scenes||[])[nth-1]||''}));
      if(items.length) weeks.push({no:w, tier:tier, theme:rep ? 'くり返して定着させる（班を替えて）' : EX_TIER_NAME[tier], items:items});
    }
  }
  return {
    weeks:weeks,
    sst:[A,B].filter(Boolean).map(function(r){ return r.x.id; }),
    deepHeld: !T[3].length && rx.maxOpen<2,
    safetyFirst: !!(a.concerns && a.concerns.some(function(c){ return c.lv===3; }))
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

/* ══ 12. ファイル（PDF・CSV・TSV・テキスト）を読む ─────────────────
   PDF：pdf.js（Apache-2.0）を同一オリジンの vendor/ から読み込む。PDFはブラウザの中だけで解析し、どこにも送らない。
   帳票は座標で組まれているので、読み取り順ではなく「ページ → y 座標 → x 座標」の順で行を復元する。
   y 座標はページごとに振り直されるので、ページ番号 p で分けないと、ページをまたぐ帳票（31人以上など）で
   別のページの同じ高さの行が1行に混ざる。
   CSV・TSV・テキスト：文字コード（UTF-8／Shift_JIS／UTF-16）を見分けて、タブ区切りに直す。 ── */
var PDF_TOL = 3;      // 同じ行とみなす y のずれ
var PDF_GAP = 4;      // 隣接文字を連結する x のすきま

function pdfRows(items){
  // items：{s, x, y, w, p（ページ。0始まり。無ければ0）}
  var rows=[];
  items.filter(function(i){ return i.s!==''; })
       .sort(function(a,b){ return (a.p||0)-(b.p||0) || b.y-a.y || a.x-b.x; })
       .forEach(function(it){
    var p=it.p||0, r=null;
    for(var k=rows.length-1;k>=0 && rows[k].p===p;k--){ if(Math.abs(rows[k].y-it.y)<=PDF_TOL){ r=rows[k]; break; } }
    if(!r){ r={p:p, y:it.y, items:[]}; rows.push(r); }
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
  // 児童の行（1〜4の数字が39個以上ある行）だけを、上から順にタブ区切りの行にする。
  // 出席番号は帳票に文字として入っていないので、並び順で1から振る（番号の列がある帳票＝48個のときはそれを使う）。
  // 返り値は行の配列。out.byOrder＝並び順で番号を振った行数、out.pages＝児童の行があったページ数
  var rows=pdfRows(items), out=[], no=0, byOrder=0, pages={};
  rows.forEach(function(r){
    var nums = r.items.filter(function(i){ return /^\d+$/.test(i.s); }).map(function(i){ return +i.s; });
    if(nums.length<39) return;
    if(nums.filter(function(v){ return v>=1&&v<=4; }).length<39) return;   // 合計行・見出し行などを除く
    // PDFの文字は「⾒」「⾜」のような部首の字（互換文字）で入っていることがあるので、NFKC で普通の字にそろえる
    var texts = joinFrags(r.items.filter(function(i){ return !/^\d+$/.test(i.s); })).map(function(t){ return t.normalize ? t.normalize('NFKC') : t; });
    if(texts.some(function(t){ return SUMROW_RE.test(t); })) return;      // 「平均」などの行（整数で印字されていても除く）
    // 氏名と群の字が隣り合って1つの文字列になることがあるので、群の字だけを抜き出す
    var GRP=/不満足|要支援|非承認|侵害知|侵害|満足/;
    var all = texts.join(''), gm = GRP.exec(all);
    var grp = gm ? gm[0] : '';
    var name = gm ? all.replace(GRP,'') : all;
    var printed = nums.length===48 && resolveItems(nums);
    no++; pages[r.p]=1;
    if(printed) out.push([printed.no, name||('番号'+printed.no), grp].concat(nums.slice(1)).join('\t'));
    else { byOrder++; out.push([no, name||('番号'+no), grp].concat(nums).join('\t')); }
  });
  out.byOrder=byOrder; out.pages=Object.keys(pages).length;
  return out;
}
function decodeText(bytes){
  // ファイルの中身（バイト列）を文字にする。BOM → UTF-8 → Shift_JIS の順に試す（Excel の CSV は Shift_JIS のことが多い）
  var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  function dec(enc, fatal){ return new TextDecoder(enc, fatal ? {fatal:true} : undefined).decode(u8); }
  if(u8[0]===0xFF && u8[1]===0xFE) return dec('utf-16le');
  if(u8[0]===0xFE && u8[1]===0xFF) return dec('utf-16be');
  try{ return dec('utf-8', true); }catch(e){}
  try{ return dec('shift_jis', true); }catch(e){}
  return dec('utf-8');
}
function csvToTsv(text){
  // CSV をタブ区切りに直す（"…" の中のカンマ・改行は保つ）。すでにタブ区切りの文や、区切りの無い文はそのまま
  var t=String(text==null?'':text).replace(/^﻿/,'');
  if(/\t/.test(t)) return t.replace(/\r\n|\r/g,'\n');
  var head=t.split(/\r\n|\r|\n/).filter(function(l){ return l.trim(); }).slice(0,20).join('\n');
  var nc=(head.match(/,/g)||[]).length, ns=(head.match(/;/g)||[]).length;
  if(!nc && !ns) return t.replace(/\r\n|\r/g,'\n');
  var d = nc>=ns ? ',' : ';';
  var out=[], row=[], cur='', q=false;
  for(var i=0;i<t.length;i++){
    var ch=t[i];
    if(q){
      if(ch==='"'){ if(t[i+1]==='"'){ cur+='"'; i++; } else q=false; }
      else cur += (ch==='\r'||ch==='\n') ? ' ' : ch;
    }
    else if(ch==='"' && !cur.trim()){ q=true; cur=''; }
    else if(ch===d){ row.push(cur); cur=''; }
    else if(ch==='\r' || ch==='\n'){ if(ch==='\r' && t[i+1]==='\n') i++; row.push(cur); out.push(row); row=[]; cur=''; }
    else cur+=ch;
  }
  row.push(cur); out.push(row);
  return out.map(function(r){ return r.map(function(c){ return c.replace(/\t/g,' ').trim(); }).join('\t'); }).join('\n');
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
  OPEN_LABEL:OPEN_LABEL,
  STAGE_LABEL:STAGE_LABEL,
  exById:exById,
  stageLevel:stageLevel,
  prescribe:prescribe,
  lessonPlan:lessonPlan,
  buildProgram:buildProgram,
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
  pdfToTsv:pdfToTsv,
  checkPair:checkPair, renumber:renumber, parseNoList:parseNoList, decodeText:decodeText, csvToTsv:csvToTsv
};
root.GSCore = GSCore;
if(typeof module!=='undefined' && module.exports) module.exports = GSCore;

})(typeof window!=='undefined' ? window : globalThis);
