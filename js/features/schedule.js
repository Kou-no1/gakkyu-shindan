/* 実行カレンダー（schedule）
   差し込み口：#ft-schedule（STEP 03 の最下部）
   本体とのやり取りは window.GS だけを使う（README の「機能の足し方」）。
   ・施策（GS.buildPlan）とエクササイズ（GS.buildProgram）を、週ごとの表に並べる。
   ・2週間ごとの3問チェック（用紙の印刷・人数の入力・折れ線・CSV）。
   ・A4横の印刷、.ics のダウンロード。
   条件と入力値は、このファイル内の変数 sc だけで覚える（保存しない・送信しない）。
   カレンダー・印刷物・.ics・CSV に入れるのは、施策とエクササイズの名前・週・人数の集計だけ。 */
(function(){
'use strict';
var GS = window.GS;
if(!GS) return;

var esc = GS.esc;
var WEEKS = 12;
var DAYS = ['日','月','火','水','木','金','土'];
var QS = ['今週、休み時間に一人だった日はある？', '今週、「やめて」と言えなかったことはある？', '今週、自分から誘った？'];
var QSHORT = ['一人だった日', '「やめて」と言えなかった', '自分から誘った'];
var REVIEW_WEEKS = [4, 8];

/* ── ページ内の状態（保存しない） ── */
var sc = {
  start: '',           // 'YYYY-MM-DD'。空なら既定（次の月曜日）
  day: 4,              // 学級活動の曜日（1=月 … 5=金）
  short: true,         // 朝の会・帰りの会の短い活動を入れるか
  yes: {}              // 回(1〜) → [人数,人数,人数]（空欄は null）
};
var cur = { a:null, model:null };

/* ── 日付 ── */
function mk(y, m, d){ return new Date(y, m, d, 12, 0, 0); }
function addDays(dt, n){ return mk(dt.getFullYear(), dt.getMonth(), dt.getDate()+n); }
function iso(dt){ return dt.getFullYear()+'-'+p2(dt.getMonth()+1)+'-'+p2(dt.getDate()); }
function ymd(dt){ return ''+dt.getFullYear()+p2(dt.getMonth()+1)+p2(dt.getDate()); }
function p2(n){ return (n<10?'0':'')+n; }
function md(dt){ return (dt.getMonth()+1)+'/'+dt.getDate(); }
function mdw(dt){ return md(dt)+'（'+DAYS[dt.getDay()]+'）'; }
function parseISO(s){
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s||'');
  if(!m) return null;
  var dt = mk(+m[1], +m[2]-1, +m[3]);
  return (dt.getMonth()===+m[2]-1) ? dt : null;
}
function defaultStart(){
  var t = new Date(), d = mk(t.getFullYear(), t.getMonth(), t.getDate());
  var add = (8 - d.getDay()) % 7; if(add===0) add = 7;        // 今日より後の、次の月曜日
  return addDays(d, add);
}
function startDate(){ return parseISO(sc.start) || defaultStart(); }
function mondayOf(dt){ var w = dt.getDay(); return addDays(dt, w===0 ? -6 : 1-w); }

/* ── 週ごとの配置（モデル） ──────────────────────
   施策：フェーズの窓（今日〜今週＝1週目／1〜3週目／4〜10週目／11週目以降）に順に散らす。
   エクササイズ：buildProgram の週をそのまま使う。
     短い活動あり：学級活動＝本体、朝・帰りの会＝SST（週ごとに場面を変えて3回）。
     短い活動なし：学級活動1つに絞るため、本体・SSTを順に1週1つ。
   7週目以降：エクササイズは無い。施策の順序に沿って進める。 */
var PH_WIN = [[1,1],[1,3],[4,10],[11,WEEKS]];
function buildModel(a){
  var plan = GS.buildPlan(a) || [], P = GS.buildProgram(a) || {weeks:[]};
  var weeks = [], i;
  for(i=1;i<=WEEKS;i++) weeks.push({no:i, acts:[], cls:null, shortItem:null, check:(i%2===0 ? i/2 : 0), review:false});

  plan.forEach(function(g){
    var win = PH_WIN[g.phase.id] || [1,WEEKS], n = g.items.length, len = win[1]-win[0]+1;
    g.items.forEach(function(it, k){
      var w = win[0] + (g.phase.id===0 ? 0 : Math.min(len-1, Math.floor(k*len/n)));
      weeks[w-1].acts.push({id:it.id, name:it.t, phase:g.phase.id, phaseName:g.phase.name});
    });
  });

  function exItem(x){
    return {id:x.id, name:x.name, type:x.type, min:x.min, kind:x.kind, nth:x.nth||0, scene:x.scene||''};
  }
  if(sc.short){
    P.weeks.slice(0, WEEKS).forEach(function(w){
      w.items.forEach(function(x){
        if(x.kind==='sst') weeks[w.no-1].shortItem = exItem(x);
        else if(!weeks[w.no-1].cls) weeks[w.no-1].cls = exItem(x);
      });
      if(!weeks[w.no-1].cls && weeks[w.no-1].shortItem){      // 本体が無い週は、SSTを学級活動に上げる
        weeks[w.no-1].cls = weeks[w.no-1].shortItem; weeks[w.no-1].shortItem = null;
      }
    });
  }else{
    var seq = [];
    P.weeks.forEach(function(w){ w.items.forEach(function(x){ seq.push(exItem(x)); }); });
    seq.slice(0, WEEKS).forEach(function(x, k){ weeks[k].cls = x; });
  }
  if(a.cmp) REVIEW_WEEKS.forEach(function(n){ weeks[n-1].review = true; });

  var st = startDate(), mon0 = mondayOf(st);
  weeks.forEach(function(w, k){
    w.mon = addDays(mon0, 7*k);
    w.fri = addDays(w.mon, 4);
    var d = addDays(w.mon, sc.day-1);
    if(d < st) d = st;
    w.clsDate = d;
    var sd = addDays(w.mon, (sc.day+1)%5);                   // 学級活動の2日後（週内で折り返す）
    if(sd < st) sd = st;
    w.shortDate = sd;
    w.chkDate = w.fri < st ? st : w.fri;
  });
  return {weeks:weeks, safetyFirst:!!P.safetyFirst, hasProgram:P.weeks.length>0};
}

function reviewText(a){
  var c = a.cmp; if(!c) return '';
  return '前回から、上向き'+c.up.length+'名・下向き'+c.down.length+'名、不満足群のまま'+c.stayUnsat.length+'名。2週間チェックの人数と合わせ、続けることとやめることを決める。';
}
function exLabel(x){
  if(!x) return '';
  return x.name + (x.nth ? '（第'+x.nth+'回）' : (x.kind==='repeat' ? '（くり返し）' : ''));
}

/* ── 画面の表 ── */
function actLinkHTML(it){
  return '<button type="button" class="sc-link" data-sc-act="'+esc(it.id)+'" title="STEP 03 の施策へ移る">'+esc(it.name)+'</button>';
}
function exLinkHTML(x){
  return '<button type="button" class="sc-link" data-sc-ex="'+esc(x.id)+'" title="STEP 03 のエクササイズへ移る">'+esc(x.name)+'</button>'
    +(x.nth ? '<span class="sc-sub">第'+x.nth+'回'+(x.scene?'・場面：'+esc(x.scene):'')+'</span>' : (x.kind==='repeat' ? '<span class="sc-sub">くり返し（班を替える）</span>' : ''));
}
function tableHTML(m, a){
  var h = [];
  if(m.safetyFirst) h.push('<p class="sc-warn">この学級には、担任一人の工夫の範囲を超える水準の回答がある。エクササイズは、PHASE 0 の対応が動き出してから始める（1週目の学級活動は、その確認に充ててよい）。</p>');
  if(!m.hasProgram) h.push('<p class="hint">この学級の状態では、実施できるエクササイズが無い。施策だけを並べている。</p>');
  h.push('<div class="sc-scroll" tabindex="0" role="region" aria-label="週ごとの実行カレンダー"><table class="sc-table"><thead><tr>'
    +'<th scope="col">週</th><th scope="col">施策</th><th scope="col">学級活動</th><th scope="col">朝の会・帰りの会</th><th scope="col">チェック・見直し</th></tr></thead><tbody>');
  m.weeks.forEach(function(w){
    var rv = w.review ? '<span class="sc-tag sc-tag-rv">見直しの週</span> '+esc(reviewText(a)) : '';
    var ck = w.check ? '<span class="sc-tag">3問チェック 第'+w.check+'回</span>（'+md(w.chkDate)+'）' : '';
    var clsCell;
    if(w.cls) clsCell = '<span class="sc-d">'+md(w.clsDate)+'（'+DAYS[w.clsDate.getDay()]+'）</span> '+exLinkHTML(w.cls);
    else clsCell = '<span class="sc-d">'+md(w.clsDate)+'（'+DAYS[w.clsDate.getDay()]+'）</span> <span class="sc-mute">'+(w.acts.length ? '施策に取り組む時間に充てる' : '予備（行事・ずらし）')+'</span>';
    h.push('<tr'+(w.review?' class="sc-rv"':'')+'>'
      +'<th scope="row" data-l="週"><span class="sc-wn">第'+w.no+'週</span><span class="sc-wd">'+md(w.mon)+'〜'+md(w.fri)+'</span></th>'
      +'<td data-l="施策">'+(w.acts.length ? w.acts.map(function(it){ return '<span class="sc-act"><span class="sc-ph">P'+it.phase+'</span>'+actLinkHTML(it)+'</span>'; }).join('') : '<span class="sc-mute">—</span>')+'</td>'
      +'<td data-l="学級活動">'+clsCell+'</td>'
      +'<td data-l="朝の会・帰りの会">'+(!sc.short ? '<span class="sc-mute">入れない</span>' : (w.shortItem ? '<span class="sc-d">'+md(w.shortDate)+'（'+DAYS[w.shortDate.getDay()]+'）</span> '+exLinkHTML(w.shortItem) : '<span class="sc-mute">—</span>'))+'</td>'
      +'<td data-l="チェック・見直し">'+(ck||rv ? ck+(ck&&rv?'<br>':'')+rv : '<span class="sc-mute">—</span>')+'</td></tr>');
  });
  h.push('</tbody></table></div>');
  return h.join('');
}

/* ── 3問チェック：入力・折れ線 ── */
function rounds(){ var r=[], i; for(i=1;i<=WEEKS/2;i++) r.push(i); return r; }
function getYes(r, q){ var v = sc.yes[r]; return v && v[q]!=null ? v[q] : null; }
function chkDate(r){ return cur.model ? cur.model.weeks[2*r-1].chkDate : null; }

function inputsHTML(){
  var h = ['<div class="sc-scroll" tabindex="0" role="region" aria-label="3問チェックの人数の入力"><table class="sc-table sc-in"><thead><tr><th scope="col">回</th>'];
  QSHORT.forEach(function(q, i){ h.push('<th scope="col">問'+(i+1)+'<span class="sc-sub">'+esc(q)+'</span></th>'); });
  h.push('</tr></thead><tbody>');
  rounds().forEach(function(r){
    h.push('<tr><th scope="row" data-l="回"><span class="sc-wn">第'+r+'回</span><span class="sc-wd">'+(chkDate(r)?md(chkDate(r)):'')+'</span></th>');
    for(var q=0;q<3;q++){
      var v = getYes(r, q);
      h.push('<td data-l="問'+(q+1)+'「はい」の人数"><input type="number" inputmode="numeric" min="0" step="1" class="sc-num" data-sc-r="'+r+'" data-sc-q="'+q+'" value="'+(v==null?'':v)+'" aria-label="第'+r+'回 問'+(q+1)+'「はい」の人数"></td>');
    }
    h.push('</tr>');
  });
  h.push('</tbody></table></div>');
  return h.join('');
}

function chartHTML(a){
  var W=640, H=260, L=44, R=16, T=18, B=40, rs = rounds();
  var mx = Math.max(a && a.n ? a.n : 0, 5), q, r;
  rs.forEach(function(r){ for(var q=0;q<3;q++){ var v=getYes(r,q); if(v!=null && v>mx) mx=v; } });
  var step = mx<=10 ? 2 : (mx<=20 ? 5 : (mx<=40 ? 10 : 20)); mx = Math.ceil(mx/step)*step;
  function X(i){ return L + (W-L-R) * (rs.length===1 ? .5 : i/(rs.length-1)); }
  function Y(v){ return T + (H-T-B) * (1 - v/mx); }
  var s = ['<svg class="sc-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="3問チェックの「はい」の人数の推移（折れ線）" focusable="false">'];
  for(var g=0; g<=mx; g+=step) s.push('<line class="sc-grid" x1="'+L+'" x2="'+(W-R)+'" y1="'+Y(g)+'" y2="'+Y(g)+'"/><text class="sc-axis" x="'+(L-8)+'" y="'+(Y(g)+4)+'" text-anchor="end">'+g+'</text>');
  rs.forEach(function(r, i){ s.push('<text class="sc-axis" x="'+X(i)+'" y="'+(H-B+18)+'" text-anchor="middle">第'+r+'回</text>'); });
  s.push('<text class="sc-axis" x="'+L+'" y="'+(T-6)+'">人</text>');
  var any = false;
  for(q=0;q<3;q++){
    var pts = [], seg = [];
    rs.forEach(function(r, i){
      var v = getYes(r, q);
      if(v==null){ if(seg.length){ pts.push(seg); seg=[]; } return; }
      seg.push([X(i), Y(v), v, r]); any = true;
    });
    if(seg.length) pts.push(seg);
    pts.forEach(function(sg){
      if(sg.length>1) s.push('<polyline class="sc-ln sc-ln'+q+'" points="'+sg.map(function(p){ return p[0]+','+p[1]; }).join(' ')+'"/>');
      sg.forEach(function(p){ s.push(markHTML(q, p[0], p[1], '問'+(q+1)+' 第'+p[3]+'回 '+p[2]+'人')); });
    });
  }
  if(!any) s.push('<text class="sc-axis" x="'+(W/2)+'" y="'+(H/2-6)+'" text-anchor="middle">人数を入れると、ここに推移が出る</text>');
  s.push('</svg>');
  var lg = '<ul class="sc-legend">';
  for(q=0;q<3;q++) lg += '<li><svg width="26" height="12" aria-hidden="true"><line class="sc-ln sc-ln'+q+'" x1="1" x2="25" y1="6" y2="6"/>'+markHTML(q,13,6,'')+'</svg>問'+(q+1)+' '+esc(QSHORT[q])+'</li>';
  lg += '</ul>';
  return s.join('')+lg;
}
function markHTML(q, x, y, tip){
  var t = tip ? '<title>'+esc(tip)+'</title>' : '';
  if(q===0) return '<circle class="sc-mk sc-mk'+q+'" cx="'+x+'" cy="'+y+'" r="4">'+t+'</circle>';
  if(q===1) return '<rect class="sc-mk sc-mk'+q+'" x="'+(x-4)+'" y="'+(y-4)+'" width="8" height="8">'+t+'</rect>';
  return '<polygon class="sc-mk sc-mk'+q+'" points="'+x+','+(y-5)+' '+(x+5)+','+(y+4)+' '+(x-5)+','+(y+4)+'">'+t+'</polygon>';
}

/* ── 全体の描画 ── */
var dayOpts = [1,2,3,4,5].map(function(d){ return d; });
function shell(){
  var st = startDate();
  return '<div class="card sc-root">'
  +'<h2><span class="k">STEP 03</span>実行カレンダー</h2>'
  +'<p class="hint">実行策とエクササイズを、'+WEEKS+'週間の表に並べる。順序は〈安全 → 承認 → 自治〉。週1回の学級活動に1つ。SSTは同じものを、場面を変えて3回。行事で詰まる週は、順番を入れ替えずに後ろへずらす。条件や人数は、このページを閉じると消える。</p>'
  +'<div class="sc-ctl">'
    +'<label class="sc-f"><span>開始日</span><input type="date" id="sc-start" value="'+iso(st)+'"></label>'
    +'<label class="sc-f"><span>学級活動の曜日</span><select id="sc-day">'
      +dayOpts.map(function(d){ return '<option value="'+d+'"'+(d===sc.day?' selected':'')+'>'+DAYS[d]+'曜日</option>'; }).join('')+'</select></label>'
    +'<label class="sc-f sc-ck"><input type="checkbox" id="sc-short"'+(sc.short?' checked':'')+'><span>朝の会・帰りの会で短い活動（SST）を入れる</span></label>'
  +'</div>'
  +'<div id="sc-table"></div>'
  +'<div class="row noprint sc-btns">'
    +'<button type="button" class="btn ghost sm" id="sc-print">カレンダーを印刷する（A4横）</button>'
    +'<button type="button" class="btn ghost sm" id="sc-ics">カレンダーに取り込む（.ics）</button></div>'
  +'<p class="hint">.ics には、施策とエクササイズの名前、週だけを入れる。児童の情報は入らない。</p>'
  +'<h3 class="sc-h3">2週間ごとの3問チェック</h3>'
  +'<p class="hint">2週間ごとに、記名で3問だけ聞く。用紙を印刷し、集めたら「はい」の人数だけを入れる。氏名・得点はここに入れない。</p>'
  +'<ol class="sc-qs">'+QS.map(function(q){ return '<li>'+esc(q)+'</li>'; }).join('')+'</ol>'
  +'<div class="row noprint sc-btns"><button type="button" class="btn ghost sm" id="sc-sheet">アンケート用紙を印刷する（A4）</button></div>'
  +'<div id="sc-inputs"></div>'
  +'<div id="sc-chart" class="sc-chart"></div>'
  +'<div class="row noprint sc-btns"><button type="button" class="btn ghost sm" id="sc-csv">人数をCSVで保存する</button></div>'
  +'</div>';
}

function renderTable(){
  var a = cur.a; if(!a) return;
  cur.model = buildModel(a);
  var t = GS.$('#sc-table'); if(t) t.innerHTML = tableHTML(cur.model, a);
}
function renderChart(){
  var c = GS.$('#sc-chart'); if(c) c.innerHTML = chartHTML(cur.a);
}
function draw(a){
  var slot = GS.$('#ft-schedule'); if(!slot) return;
  cur.a = a;
  slot.innerHTML = shell();
  renderTable();
  GS.$('#sc-inputs').innerHTML = inputsHTML();
  renderChart();
}

/* ── 移動（施策・エクササイズへ） ── */
function smooth(el){
  var red = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({block:'center', behavior: red ? 'auto' : 'smooth'});
}
function goAct(id){
  var el = GS.$('#planOut [data-act="'+id+'"]'); if(!el) return;
  smooth(el);
  var cb = el.querySelector('input[type=checkbox]'); if(cb) cb.focus({preventScroll:true});
}
function goEx(id){
  if(!/^[xy]\d+$/.test(id||'')) return;
  var box = GS.$('#planOut .ex-rx');
  if(box){                                   // 本体の絞り込みを解いて移る（本体の仕組みを借りる）
    var b = document.createElement('button');
    b.type = 'button'; b.setAttribute('data-ex-jump', id); b.hidden = true; b.className = 'noprint';
    box.appendChild(b); b.click(); box.removeChild(b);
    return;
  }
  var el = document.getElementById('ex-'+id);
  if(el){ el.hidden = false; smooth(el); }
}

/* ── 印刷：カレンダー（A4横） ── */
function printCalendar(){
  var m = cur.model; if(!m) return;
  var rows = m.weeks.map(function(w){
    return '<tr><th>第'+w.no+'週<br><span>'+md(w.mon)+'〜'+md(w.fri)+'</span></th>'
      +'<td>'+(w.acts.map(function(it){ return '<div>・'+esc(it.name)+'</div>'; }).join('')||'—')+'</td>'
      +'<td>'+(w.cls ? md(w.clsDate)+' '+esc(exLabel(w.cls)) : md(w.clsDate)+' '+(w.acts.length?'施策の時間':'予備'))+'</td>'
      +'<td>'+(sc.short ? (w.shortItem ? md(w.shortDate)+' '+esc(exLabel(w.shortItem)) : '—') : '入れない')+'</td>'
      +'<td>'+(w.check?'3問チェック 第'+w.check+'回':'')+(w.check&&w.review?'<br>':'')+(w.review?'見直しの週':'')+(!w.check&&!w.review?'—':'')+'</td>'
      +'<td class="sc-memo"></td></tr>';
  }).join('');
  var html = '<style>@page{size:A4 landscape;margin:8mm}</style><div class="sc-pr sc-pr-cal">'
    +'<h1>実行カレンダー（'+WEEKS+'週間）<span>'+md(m.weeks[0].mon)+' 始まり　順序：安全 → 承認 → 自治</span></h1>'
    +'<table><thead><tr><th>週</th><th>施策</th><th>学級活動</th><th>朝・帰りの会</th><th>チェック</th><th>メモ</th></tr></thead><tbody>'+rows+'</tbody></table>'
    +'<p class="sc-pr-n">3問チェック：'+QS.map(function(q,i){ return (i+1)+'. '+esc(q); }).join('　')+'</p></div>';
  GS.printHTML(html, '実行カレンダー');
}

/* ── 印刷：児童用アンケート用紙（A4） ── */
function printSheet(){
  var html = '<style>@page{size:A4 portrait;margin:14mm}</style><div class="sc-pr sc-pr-sheet">'
    +'<h1>2週間ごとのアンケート</h1>'
    +'<p class="sc-pr-who">学級（　　　　　　　　　　）　　名前（　　　　　　　　　　　　　　　　）　　月　　日</p>'
    +'<p class="sc-pr-lead">この1週間をふりかえって、あてはまるほうに○をつけてください。</p>'
    +'<ol>'+QS.map(function(q){ return '<li><span class="sc-pr-q">'+esc(q)+'</span><span class="sc-pr-a">はい　　・　　いいえ</span></li>'; }).join('')+'</ol>'
    +'<p class="sc-pr-lead">書きたいことがあれば、ここに書いてください。</p><div class="sc-pr-box"></div></div>';
  GS.printHTML(html, 'アンケート用紙');
}

/* ── ダウンロード（Blob） ── */
function saveBlob(text, type, name){
  var blob = new Blob([text], {type:type});
  var url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.hidden = true;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function(){ URL.revokeObjectURL(url); }, 1500);
}
function csvCell(v){ v = String(v); return /[",\r\n]/.test(v) ? '"'+v.replace(/"/g,'""')+'"' : v; }
function downloadCSV(){
  var rows = [['回','実施の目安日','問1 一人だった日（はい）','問2 やめてと言えなかった（はい）','問3 自分から誘った（はい）']];
  rounds().forEach(function(r){
    var d = chkDate(r);
    rows.push([r, d?iso(d):'', getYes(r,0)==null?'':getYes(r,0), getYes(r,1)==null?'':getYes(r,1), getYes(r,2)==null?'':getYes(r,2)]);
  });
  saveBlob('\ufeff'+rows.map(function(r){ return r.map(csvCell).join(','); }).join('\r\n')+'\r\n', 'text/csv;charset=utf-8', '3問チェック_人数.csv');
}

/* ── .ics（RFC 5545） ── */
function icsText(s){ return String(s==null?'':s).replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,').replace(/\r\n|\r|\n/g,'\\n'); }
function utf8len(ch){ var c = ch.codePointAt(0); return c<0x80?1:(c<0x800?2:(c<0x10000?3:4)); }
function fold(line){                           // 75オクテットで折る（文字の途中では切らない）。続きの行は半角空白で始める
  var out = [], cur = '', n = 0, lim = 75;
  Array.from(line).forEach(function(ch){
    var l = utf8len(ch);
    if(n + l > lim){ out.push(cur); cur = ' '; n = 1; lim = 75; }
    cur += ch; n += l;
  });
  out.push(cur);
  return out.join('\r\n');
}
function utcStamp(){ var d = new Date(); return d.getUTCFullYear()+p2(d.getUTCMonth()+1)+p2(d.getUTCDate())+'T'+p2(d.getUTCHours())+p2(d.getUTCMinutes())+p2(d.getUTCSeconds())+'Z'; }
function buildICS(m){
  var L = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//gakkyu-shindan//schedule//JA','CALSCALE:GREGORIAN','METHOD:PUBLISH',
           'X-WR-CALNAME:'+icsText('実行カレンダー')];
  var stamp = utcStamp(), seed = Math.random().toString(36).slice(2,10), n = 0;
  function ev(date, summary, desc){
    n++;
    L.push('BEGIN:VEVENT',
      'UID:sc-'+seed+'-'+n+'@gakkyu-shindan.invalid',
      'DTSTAMP:'+stamp,
      'DTSTART;VALUE=DATE:'+ymd(date),
      'DTEND;VALUE=DATE:'+ymd(addDays(date,1)),
      'SUMMARY:'+icsText(summary),
      'DESCRIPTION:'+icsText(desc),
      'TRANSP:TRANSPARENT',
      'END:VEVENT');
  }
  m.weeks.forEach(function(w){
    w.acts.forEach(function(it){
      ev(w.mon<startDate() ? startDate() : w.mon, it.name, '実行カレンダー 第'+w.no+'週（'+it.phaseName+'）');
    });
    if(w.cls) ev(w.clsDate, w.cls.name, '実行カレンダー 第'+w.no+'週 学級活動'+(w.cls.nth?'（第'+w.cls.nth+'回）':'')+(w.cls.scene?' 場面：'+w.cls.scene:''));
    if(sc.short && w.shortItem) ev(w.shortDate, w.shortItem.name, '実行カレンダー 第'+w.no+'週 朝の会・帰りの会'+(w.shortItem.nth?'（第'+w.shortItem.nth+'回）':'')+(w.shortItem.scene?' 場面：'+w.shortItem.scene:''));
  });
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n')+'\r\n';
}
function downloadICS(){ if(cur.model) saveBlob(buildICS(cur.model), 'text/calendar;charset=utf-8', '実行カレンダー.ics'); }

/* ── 操作（#ft-schedule に1回だけ付ける） ── */
(function bind(){
  var slot = GS.$('#ft-schedule'); if(!slot) return;
  slot.addEventListener('click', function(e){
    var t = e.target && e.target.closest ? e.target.closest('button') : null;
    if(!t || !slot.contains(t)) return;
    if(t.hasAttribute('data-sc-act')) goAct(t.getAttribute('data-sc-act'));
    else if(t.hasAttribute('data-sc-ex')) goEx(t.getAttribute('data-sc-ex'));
    else if(t.id==='sc-print') printCalendar();
    else if(t.id==='sc-sheet') printSheet();
    else if(t.id==='sc-ics') downloadICS();
    else if(t.id==='sc-csv') downloadCSV();
  });
  slot.addEventListener('change', function(e){
    var t = e.target;
    if(t.id==='sc-start'){ sc.start = parseISO(t.value) ? t.value : ''; renderTable(); GS.$('#sc-inputs').innerHTML = inputsHTML(); }
    else if(t.id==='sc-day'){ sc.day = +t.value || 4; renderTable(); GS.$('#sc-inputs').innerHTML = inputsHTML(); }
    else if(t.id==='sc-short'){ sc.short = !!t.checked; renderTable(); }
  });
  slot.addEventListener('input', function(e){
    var t = e.target;
    if(!t.hasAttribute || !t.hasAttribute('data-sc-r')) return;
    var r = +t.getAttribute('data-sc-r'), q = +t.getAttribute('data-sc-q');
    var v = t.value===''  ? null : Math.max(0, Math.floor(+t.value));
    if(v!=null && !isFinite(v)) v = null;
    if(!sc.yes[r]) sc.yes[r] = [null,null,null];
    sc.yes[r][q] = v;
    renderChart();
  });
})();

GS.on('analyzed', draw);
GS.on('render:plan', draw);

})();
