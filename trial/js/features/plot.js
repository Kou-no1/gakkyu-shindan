/* 4象限プロット（plot）
   差し込み口：#ft-plot（STEP 02 の先頭）
   本体とのやり取りは window.GS だけを使う（README の「機能の足し方」）。

   ・縦軸＝承認得点（上ほど高い）、横軸＝被侵害得点（右ほど低い）。Q-U の帳票と同じ向き。
   ・点の色と形は 4群の判定（帳票の列があればその判定）、位置は得点。
   ・氏名の表示はページ内の変数だけで切り替える。保存も送信もしない。
   ・SVG は絵として role="img" にし、操作は上に重ねた透明なボタン（出席番号順）で受ける。 */
(function(){
'use strict';
var GS = window.GS;
if(!GS) return;

var esc = GS.esc;
var GROUP_ORDER = GS.GROUP_ORDER || ['満足群','非承認群','侵害行為認知群','不満足群'];
var GROUP_RANK  = GS.GROUP_RANK  || {'満足群':3,'非承認群':2,'侵害行為認知群':2,'不満足群':1};

/* ── 群の見え方（色は css/features/plot.css の --pl-g1〜4） ── */
var LOOK = {
  '満足群':        {k:'g1', full:'学級生活満足群',   pos:'右上', shape:'circle'},
  '非承認群':      {k:'g2', full:'非承認群',         pos:'右下', shape:'square'},
  '侵害行為認知群': {k:'g3', full:'侵害行為認知群',   pos:'左上', shape:'diamond'},
  '不満足群':      {k:'g4', full:'学級生活不満足群', pos:'左下', shape:'tri'}
};
function look(g){ return LOOK[g] || {k:'g0', full:String(g||'不明'), pos:'', shape:'circle'}; }
var MOVE = {
  up:   {t:'良い方へ（上・右へ）'},
  down: {t:'悪い方へ（下・左へ）'},
  flat: {t:'どちらとも言えない'}
};

/* ── 表示の状態（ページ内の変数だけ。保存しない） ── */
var view = { names:false, moves:true };
var model = null;     // いま描いている図のもと（点の位置など）
var lastA = null;     // いま描いている分析結果

/* ══ 座標（viewBox の単位） ══ */
var VB = 560, ML = 46, MR = 12, MT = 12, MB = 46;
var PX0 = ML, PX1 = VB-MR, PY0 = MT, PY1 = VB-MB;
var LO = 6, HI = 24, PAD = 0.6;
var U = (PX1-PX0)/(HI-LO+2*PAD);       // 1点あたりの長さ
var R = 7.4;                            // 点の大きさ（円の半径。ほかの形は面積をそろえる）
var S = 17.5;                           // 同じ得点の児童を並べる間隔（点のあいだに少しすき間を残す）
var TICKS = [6,9,12,15,18,21,24];

function X(h){ return PX0+(HI+PAD-h)*U; }   // 被侵害：右ほど低い
function Y(a){ return PY0+(HI+PAD-a)*U; }   // 承認：上ほど高い
function f(v){ return String(Math.round(v*100)/100); }
function clamp(v,lo,hi){ return Math.max(lo, Math.min(hi, v)); }
function pct(v){ return f(v/VB*100); }

/* 基準線（得点は整数なので、境目は半点の位置に引く） */
function cutsOf(a){
  var c = a.cuts || {};
  var aMin = Math.ceil(+c.a), hMax = Math.floor(+c.h);
  if(!isFinite(aMin)) aMin = 19;
  if(!isFinite(hMax)) hMax = 11;
  return { aMin:aMin, hMax:hMax,
           x: clamp(X(hMax+0.5), PX0, PX1),
           y: clamp(Y(aMin-0.5), PY0, PY1) };
}
function quadOf(appr, harm, ct){
  var ok = appr >= ct.aMin, safe = harm <= ct.hMax;
  return ok ? (safe?'満足群':'侵害行為認知群') : (safe?'非承認群':'不満足群');
}

/* ══ 同じ得点の児童の並べ方 ─────────────────
   出席番号順に、決まった形（蜂の巣状）で並べる。
   塊が基準線や枠をまたぐときは、塊ごと内側へ平行移動する（並びは崩さない）。 */
var PATTERN = {1:[1],2:[2],3:[2,1],4:[2,2],5:[3,2],6:[3,3],7:[2,3,2],8:[3,2,3],9:[3,3,3],10:[3,4,3],11:[4,3,4],12:[4,4,4]};
function rowsFor(k){
  if(PATTERN[k]) return PATTERN[k];
  var cols = Math.ceil(Math.sqrt(k)), rows = [], left = k;
  while(left>0){ rows.push(Math.min(cols,left)); left -= cols; }
  return rows;
}
function offsets(k){
  var rows = rowsFor(k), ys = [0], out = [];
  for(var i=1;i<rows.length;i++){
    // 個数の偶奇が違う段は半分ずれるので、詰めて置ける
    ys.push(ys[i-1] + (((rows[i-1]+rows[i])%2) ? S*0.866 : S));
  }
  var mid = ys[ys.length-1]/2;
  rows.forEach(function(n,ri){
    for(var c=0;c<n;c++) out.push({dx:(c-(n-1)/2)*S, dy:ys[ri]-mid});
  });
  return out;
}
/* 点どうしが近づいてよい距離（至急の輪がある点は輪の分だけ広く取る） */
function reach(q){ return q.lv===3 ? SH[look(q.g).shape].ring+1.2 : S/2; }
/* 点の中心が入ってよい範囲（得点で決まる象限の内側。枠と基準線から少し離す） */
function region(q, ct){
  var m = R*0.6, r = [PX0+R+1, PX1-R-1, PY0+R+1, PY1-R-1];
  if(q.a >= ct.aMin) r[3] = Math.min(r[3], ct.y-m); else r[2] = Math.max(r[2], ct.y+m);
  if(q.h <= ct.hMax) r[0] = Math.max(r[0], ct.x+m); else r[1] = Math.min(r[1], ct.x-m);
  return r;
}
function freeAt(q, x, y, lim, placed){
  if(x<lim[0] || x>lim[1] || y<lim[2] || y>lim[3]) return false;
  for(var i=0;i<placed.length;i++){
    var o = placed[i], dx = o.x-x, dy = o.y-y, need = reach(o)+reach(q)-0.5;
    if(dx*dx+dy*dy < need*need) return false;
  }
  return true;
}
/* 塊ごとずらす候補（近い順。同じ距離なら上・右を先に） */
var SHIFTS = (function(){
  var out = [], st = 3, max = Math.round(U*2.6/st);
  for(var i=-max;i<=max;i++) for(var j=-max;j<=max;j++){
    var dx = i*st, dy = j*st, d = Math.sqrt(dx*dx+dy*dy);
    if(d<=max*st) out.push({dx:dx, dy:dy, d:d, t:Math.atan2(dy, -dx)});
  }
  return out.sort(function(p,q){ return (p.d-q.d) || (p.t-q.t); });
})();
/* 1つずつ置くときの候補（蜂の巣状の格子点、近い順） */
var SPIRAL = (function(){
  var out = [], n = 9;
  for(var j=-n;j<=n;j++) for(var i=-n;i<=n;i++){
    var dx = (i+(j%2 ? 0.5 : 0))*S, dy = j*S*0.866;
    out.push({dx:dx, dy:dy, d:Math.sqrt(dx*dx+dy*dy), t:Math.atan2(dy, -dx)});
  }
  return out.sort(function(p,q){ return (p.d-q.d) || (p.t-q.t); });
})();
function place(pts, ct){
  var buckets = {}, keys = [];
  pts.forEach(function(q){
    var k = q.a+'_'+q.h;
    if(!buckets[k]){ buckets[k] = []; keys.push(k); }
    buckets[k].push(q);
  });
  // 人数の少ない塊から置く。ひとりの点はほぼ正しい位置に入り、大きい塊が空いている方へ寄る
  var groups = keys.map(function(k){ return buckets[k].sort(byNo); })
    .sort(function(p,q){ return (p.length-q.length) || (q[0].a-p[0].a) || (p[0].h-q[0].h); });
  var placed = [];
  groups.forEach(function(b){
    var off = offsets(b.length), cx = X(b[0].h), cy = Y(b[0].a), lim = region(b[0], ct);
    var ok = null;
    for(var s=0;s<SHIFTS.length && !ok;s++){
      var sh = SHIFTS[s], good = true;
      for(var j=0;j<b.length && good;j++) good = freeAt(b[j], cx+sh.dx+off[j].dx, cy+sh.dy+off[j].dy, lim, placed);
      if(good) ok = sh;
    }
    if(ok){
      b.forEach(function(q,j){ q.x = cx+ok.dx+off[j].dx; q.y = cy+ok.dy+off[j].dy; placed.push(q); });
      return;
    }
    // 塊のままでは入らないときは、1人ずつ近い空きへ
    b.forEach(function(q){
      var hit = null;
      for(var s=0;s<SPIRAL.length && !hit;s++){
        if(freeAt(q, cx+SPIRAL[s].dx, cy+SPIRAL[s].dy, lim, placed)) hit = SPIRAL[s];
      }
      q.x = clamp(cx+(hit?hit.dx:0), lim[0], lim[1]);
      q.y = clamp(cy+(hit?hit.dy:0), lim[2], lim[3]);
      placed.push(q);
    });
  });
}
function byNo(p,q){ return (numNo(p.no)-numNo(q.no)) || (p.i-q.i); }
function numNo(n){ var v = parseFloat(n); return isFinite(v) ? v : 1e9; }

/* ══ 前回からの動き ─────────────────
   群が上がった／下がったなら、それで決める。群が同じなら、
   上（承認が増える）と右（被侵害が減る）を良い方向として差し引きで決める。 */
function moveKind(x){
  var da = x.b.s.appr-x.a.s.appr, dh = x.b.s.harm-x.a.s.harm;
  if(!da && !dh) return null;
  var gr = (GROUP_RANK[x.b.group]||0)-(GROUP_RANK[x.a.group]||0);
  if(gr>0) return 'up';
  if(gr<0) return 'down';
  var sc = da-dh;
  return sc>0 ? 'up' : (sc<0 ? 'down' : 'flat');
}

/* ══ 図のもとを作る ══ */
function build(a){
  var ct = cutsOf(a), lv = {};
  (a.concerns||[]).forEach(function(c){
    var i = a.pupils.indexOf(c.p);
    if(i>=0) lv[i] = Math.max(lv[i]||0, c.lv);
  });
  var pts = a.pupils.map(function(p,i){
    return { i:i, p:p, no:p.no, a:p.s.appr, h:p.s.harm, g:p.group, lv:lv[i]||0,
             quad:quadOf(p.s.appr, p.s.harm, ct) };
  });
  place(pts, ct);

  var st = GS.state || {}, cmp = (a.cmp && st.prev) ? a.cmp : null, kinds = {up:0, down:0, flat:0, same:0};
  if(cmp){
    cmp.pairs.forEach(function(x){
      var i = a.pupils.indexOf(x.b); if(i<0) return;
      var q = pts[i], k = moveKind(x);
      q.prev = x.a; q.mk = k;
      // 矢印は得点の変化そのもの（向きと長さ）にし、今回の点に届くよう、点と同じだけずらして始める
      if(k){ kinds[k]++; q.px = X(x.a.s.harm)+(q.x-X(q.h)); q.py = Y(x.a.s.appr)+(q.y-Y(q.a)); }
      else kinds.same++;
    });
  }
  var mism = pts.filter(function(q){ return LOOK[q.g] && q.g !== q.quad; });
  return { a:a, ct:ct, pts:pts, cmp:cmp, kinds:kinds, mism:mism };
}

/* ══ 記号（面積をそろえた4つの形） ══ */
var SH = {
  circle:  {ring:R+4.4,  ty:3.2},
  square:  {ring:R*1.25+3.4, ty:3.2},
  diamond: {ring:R*1.25+3.4, ty:3.2},
  tri:     {ring:R*1.75+2.2, ty:2.3}
};
function shape(kind, cx, cy, cls, k){
  var r = R*(k||1), c = ' class="'+cls+'"';
  if(kind==='square'){
    var s = r*0.886;
    return '<rect'+c+' x="'+f(cx-s)+'" y="'+f(cy-s)+'" width="'+f(2*s)+'" height="'+f(2*s)+'" rx="'+f(r*0.12)+'"/>';
  }
  if(kind==='diamond'){
    var d = r*1.2533;
    return '<path'+c+' d="M'+f(cx)+' '+f(cy-d)+'L'+f(cx+d)+' '+f(cy)+'L'+f(cx)+' '+f(cy+d)+'L'+f(cx-d)+' '+f(cy)+'Z"/>';
  }
  if(kind==='tri'){
    // 下向きの三角。数字が入るよう少し大きめにし、重心を点の位置に置く
    var L = r*2.6935*1.12, H = L*0.866;
    return '<path'+c+' d="M'+f(cx-L/2)+' '+f(cy-H/3)+'L'+f(cx+L/2)+' '+f(cy-H/3)+'L'+f(cx)+' '+f(cy+H*2/3)+'Z"/>';
  }
  return '<circle'+c+' cx="'+f(cx)+'" cy="'+f(cy)+'" r="'+f(r)+'"/>';
}
/* 凡例用の小さな記号（HTML の中に置く SVG） */
function keyIcon(g){
  var L = look(g);
  return '<svg class="pl-key" viewBox="-12 -12 24 24" aria-hidden="true" focusable="false"><g class="pl-'+L.k+'">'
    + shape(L.shape, 0, L.shape==='tri'?-1.2:0, 'pl-mk', 1) + '</g></svg>';
}
function arrowIcon(kind){
  return '<svg class="pl-key pl-key-w" viewBox="0 -6 34 12" aria-hidden="true" focusable="false"><g class="pl-mv '+kind+'">'
    + '<path class="pl-ln" d="M2 0H25"/><path class="pl-hd" d="M32 0L24.5 -4.2L24.5 4.2Z"/></g></svg>';
}
function ringIcon(){
  return '<svg class="pl-key" viewBox="-12 -12 24 24" aria-hidden="true" focusable="false">'
    + '<circle class="pl-ring" r="10"/><circle class="pl-kdot" r="4"/></svg>';
}
function prevIcon(){
  return '<svg class="pl-key" viewBox="-12 -12 24 24" aria-hidden="true" focusable="false"><g class="pl-pv pl-g1">'
    + shape('circle', 0, 0, 'pl-mk', 1) + '</g></svg>';
}

/* ══ 文字幅の見積もり（重なりの判定用） ══ */
function textW(s, size){
  var w = 0;
  for(var i=0;i<s.length;i++){
    var c = s.charCodeAt(i);
    w += (c<0x100 || (c>=0xFF61 && c<=0xFF9F)) ? 0.58 : 1;
  }
  return w*size;
}
function overlap(p, q){
  return !(p[2]<=q[0] || q[2]<=p[0] || p[3]<=q[1] || q[3]<=p[1]);
}
function ptBox(q, pad){ var e = R*1.3+(pad||0); return [q.x-e, q.y-e, q.x+e, q.y+e]; }

/* ══ 読み上げ用の要約 ══ */
function summary(m){
  var a = m.a, t = [];
  t.push('4象限のプロット図。縦軸は承認得点で上ほど高く、横軸は被侵害得点で右ほど低い。対象'+a.n+'名。');
  t.push(['満足群','侵害行為認知群','非承認群','不満足群'].map(function(g){
    var L = look(g); return L.pos+'の'+L.full+'が'+(a.groups[g]||[]).length+'名';
  }).join('、')+'。');
  var urgent = m.pts.filter(function(q){ return q.lv===3; }).sort(byNo);
  t.push(urgent.length ? '所見が至急の児童は'+urgent.length+'名（出席番号'+urgent.map(function(q){ return q.no; }).join('・')+'）。'
                       : '所見が至急の児童はいない。');
  if(m.cmp){
    t.push('前回から良い方へ動いた児童'+m.kinds.up+'名、悪い方へ動いた児童'+m.kinds.down+'名、どちらとも言えない動き'+m.kinds.flat+'名、位置が変わらない児童'+m.kinds.same+'名。');
  }
  t.push('基準は承認'+m.ct.aMin+'以上、被侵害'+m.ct.hMax+'以下。');
  return t.join('');
}
function pointLabel(q, names){
  var L = look(q.g), s = '出席番号'+q.no;
  if(names && q.p.name) s += ' '+q.p.name;
  s += '、'+L.full+'、承認'+q.a+'、被侵害'+q.h;
  if(q.lv===3) s += '、所見は至急';
  if(q.prev) s += '、前回は承認'+q.prev.s.appr+'・被侵害'+q.prev.s.harm+'（'+q.prev.group+'）';
  return s;
}

/* ══ SVG を組み立てる ══ */
function svgMarkup(m, opt){
  var h = [], a = m.a, ct = m.ct, pts = m.pts;
  var showMoves = !!(m.cmp && opt.moves);
  h.push('<svg class="pl-svg" viewBox="0 0 '+VB+' '+VB+'" role="img" aria-label="'+esc(summary(m))+'" xmlns="http://www.w3.org/2000/svg">');

  // 象限の地
  var Q = {
    '満足群':        [ct.x, PY0, PX1, ct.y, 'tr'],
    '侵害行為認知群': [PX0, PY0, ct.x, ct.y, 'tl'],
    '非承認群':      [ct.x, ct.y, PX1, PY1, 'br'],
    '不満足群':      [PX0, ct.y, ct.x, PY1, 'bl']
  };
  h.push('<g class="pl-quads">');
  Object.keys(Q).forEach(function(g){
    var r = Q[g];
    if(r[2]-r[0] > 0.5 && r[3]-r[1] > 0.5)
      h.push('<rect class="pl-q pl-'+look(g).k+'" x="'+f(r[0])+'" y="'+f(r[1])+'" width="'+f(r[2]-r[0])+'" height="'+f(r[3]-r[1])+'"/>');
  });
  h.push('</g>');

  // 目盛り
  h.push('<g class="pl-axis">');
  TICKS.forEach(function(v){
    h.push('<line class="pl-grid" x1="'+f(X(v))+'" y1="'+PY0+'" x2="'+f(X(v))+'" y2="'+PY1+'"/>');
    h.push('<line class="pl-grid" x1="'+PX0+'" y1="'+f(Y(v))+'" x2="'+PX1+'" y2="'+f(Y(v))+'"/>');
  });
  h.push('<rect class="pl-frame" x="'+PX0+'" y="'+PY0+'" width="'+(PX1-PX0)+'" height="'+(PY1-PY0)+'"/>');
  TICKS.forEach(function(v){
    h.push('<text class="pl-tk" x="'+f(X(v))+'" y="'+(PY1+15)+'" text-anchor="middle">'+v+'</text>');
    h.push('<text class="pl-tk" x="'+(PX0-7)+'" y="'+f(Y(v)+3.6)+'" text-anchor="end">'+v+'</text>');
  });
  h.push('<text class="pl-ttl" x="'+f((PX0+PX1)/2)+'" y="'+(VB-9)+'" text-anchor="middle">被侵害得点（右ほど低い）</text>');
  h.push('<text class="pl-ttl" transform="translate(13 '+f((PY0+PY1)/2)+') rotate(-90)" text-anchor="middle">承認得点（上ほど高い）</text>');
  h.push('</g>');

  // 基準線
  h.push('<g class="pl-cuts"><line class="pl-cut" x1="'+f(ct.x)+'" y1="'+PY0+'" x2="'+f(ct.x)+'" y2="'+PY1+'"/>'
    + '<line class="pl-cut" x1="'+PX0+'" y1="'+f(ct.y)+'" x2="'+PX1+'" y2="'+f(ct.y)+'"/></g>');

  // 象限の群名と人数（点と重ならない隅を選ぶ）
  var obst = pts.map(function(q){ return ptBox(q, 1); }), qlBoxes = [];
  h.push('<g class="pl-qls">');
  Object.keys(Q).forEach(function(g){
    var r = Q[g], L = look(g), n = (a.groups[g]||[]).length;
    var fs = 11.5, nt = n+'名', w = textW(L.full, fs)+5+textW(nt, fs), ht = 14, pad = 6;
    if(r[2]-r[0] < w+2*pad || r[3]-r[1] < ht+2*pad) return;
    var corner = { tr:['tr','br','tl','bl'], tl:['tl','bl','tr','br'], br:['br','tr','bl','tl'], bl:['bl','tl','br','tr'] }[r[4]];
    var pick = null;
    for(var i=0;i<corner.length && !pick;i++){
      var c = corner[i], right = c.charAt(1)==='r', top = c.charAt(0)==='t';
      var bx0 = right ? r[2]-pad-w : r[0]+pad, by0 = top ? r[1]+pad : r[3]-pad-ht;
      var box = [bx0, by0, bx0+w, by0+ht];
      if(!obst.some(function(o){ return overlap(o, box); })) pick = box;
    }
    if(!pick){
      var c0 = corner[0];
      var x0 = c0.charAt(1)==='r' ? r[2]-pad-w : r[0]+pad, y0 = c0.charAt(0)==='t' ? r[1]+pad : r[3]-pad-ht;
      pick = [x0, y0, x0+w, y0+ht];
    }
    qlBoxes.push(pick);
    h.push('<text class="pl-ql" x="'+f(pick[0])+'" y="'+f(pick[1]+11)+'">'
      + '<tspan class="pl-ql-g">'+esc(L.full)+'</tspan><tspan class="pl-ql-n" dx="5">'+esc(nt)+'</tspan></text>');
  });
  h.push('</g>');
  m.qlBoxes = qlBoxes;

  // 前回の位置と矢印
  if(showMoves){
    var movers = pts.filter(function(q){ return q.mk; });
    h.push('<g class="pl-prevs">');
    movers.forEach(function(q){
      var L = look(q.prev.group);
      h.push('<g class="pl-pv pl-'+L.k+'" data-i="'+q.i+'">'+shape(L.shape, q.px, q.py, 'pl-mk', 0.82)+'</g>');
    });
    h.push('</g><g class="pl-mvs">');
    movers.forEach(function(q){
      var dx = q.x-q.px, dy = q.y-q.py, len = Math.sqrt(dx*dx+dy*dy);
      var s0 = len<40 ? 2 : R*0.9, s1 = R*1.35+2, hl = 6.5, hw = 3.6;
      if(len < s1+hl+1) return;
      var ux = dx/len, uy = dy/len;
      var x0 = q.px+ux*s0, y0 = q.py+uy*s0, x2 = q.x-ux*s1, y2 = q.y-uy*s1;
      var x1 = x2-ux*hl, y1 = y2-uy*hl;
      h.push('<g class="pl-mv '+q.mk+'" data-i="'+q.i+'">'
        + '<path class="pl-ln" d="M'+f(x0)+' '+f(y0)+'L'+f(x1+ux*0.5)+' '+f(y1+uy*0.5)+'"/>'
        + '<path class="pl-hd" d="M'+f(x2)+' '+f(y2)+'L'+f(x1-uy*hw)+' '+f(y1+ux*hw)+'L'+f(x1+uy*hw)+' '+f(y1-ux*hw)+'Z"/></g>');
    });
    h.push('</g>');
  }

  // 至急の輪（点の下に敷く）
  h.push('<g class="pl-rings">');
  pts.forEach(function(q){
    if(q.lv!==3) return;
    var rr = SH[look(q.g).shape].ring;
    h.push('<g class="pl-urg" data-i="'+q.i+'"><circle class="pl-ring-gap" cx="'+f(q.x)+'" cy="'+f(q.y)+'" r="'+f(rr)+'"/>'
      + '<circle class="pl-ring" cx="'+f(q.x)+'" cy="'+f(q.y)+'" r="'+f(rr)+'"/></g>');
  });
  h.push('</g>');

  // 点（重い所見ほど上に重ねる）
  h.push('<g class="pl-pts">');
  pts.slice().sort(function(p,q){ return (weight(p)-weight(q)) || byNo(p,q); }).forEach(function(q){
    var L = look(q.g), no = String(q.no), sm = no.length>=3;
    h.push('<g class="pl-pt pl-'+L.k+(q.lv===3?' is-urg':'')+'" data-i="'+q.i+'">'
      + shape(L.shape, q.x, q.y, 'pl-mk')
      + '<text class="pl-no'+(sm?' sm':'')+'" x="'+f(q.x)+'" y="'+f(q.y+(sm?SH[L.shape].ty-0.8:SH[L.shape].ty))+'" text-anchor="middle">'+esc(no)+'</text></g>');
  });
  h.push('</g>');

  // 氏名（切り替えたときだけ。点や他の氏名と重ならない場所に置く）
  if(opt.names){
    var lab = nameLabels(m);
    h.push('<g class="pl-nms">');
    lab.placed.forEach(function(l){
      h.push('<text class="pl-nm" data-i="'+l.i+'" x="'+f(l.x)+'" y="'+f(l.y)+'" text-anchor="'+l.anchor+'">'+esc(l.t)+'</text>');
    });
    h.push('</g>');
    m.namesSkipped = lab.skipped;
  }
  h.push('</svg>');
  return h.join('');
}
function weight(q){ return (q.lv||0)*10 + (4-(GROUP_RANK[q.g]||0)); }

function shortName(s){
  s = String(s||'').replace(/\s+/g,' ').trim();
  return s.length>7 ? s.slice(0,6)+'…' : s;
}
function nameLabels(m){
  var fs = 9, ht = 11, placed = [], skipped = [], boxes = (m.qlBoxes||[]).slice();
  var badges = m.pts.map(function(q){ return ptBox(q, 0.5); });
  var order = m.pts.slice().sort(function(p,q){ return (weight(q)-weight(p)) || byNo(p,q); });
  order.forEach(function(q){
    var t = shortName(q.p.name); if(!t) return;
    var w = textW(t, fs), e = R*1.3+2;
    var cands = [
      {x:q.x+e,   y:q.y+3.3,      anchor:'start',  b:[q.x+e, q.y-ht/2, q.x+e+w, q.y+ht/2]},
      {x:q.x-e,   y:q.y+3.3,      anchor:'end',    b:[q.x-e-w, q.y-ht/2, q.x-e, q.y+ht/2]},
      {x:q.x,     y:q.y+e+ht-2,   anchor:'middle', b:[q.x-w/2, q.y+e, q.x+w/2, q.y+e+ht]},
      {x:q.x,     y:q.y-e-2,      anchor:'middle', b:[q.x-w/2, q.y-e-ht, q.x+w/2, q.y-e]}
    ];
    var ok = null;
    for(var i=0;i<cands.length && !ok;i++){
      var b = cands[i].b;
      if(b[0]<PX0+1 || b[2]>PX1-1 || b[1]<PY0+1 || b[3]>PY1-1) continue;
      var hit = badges.some(function(o, j){ return j!==q.i && overlap(o, b); }) || boxes.some(function(o){ return overlap(o, b); });
      if(!hit) ok = cands[i];
    }
    if(!ok){ skipped.push(q); return; }
    boxes.push(ok.b);
    placed.push({i:q.i, x:ok.x, y:ok.y, anchor:ok.anchor, t:t});
  });
  return {placed:placed, skipped:skipped};
}

/* ══ 凡例 ══ */
function legendMarkup(m, opt){
  var a = m.a, h = [];
  h.push('<h3 class="pl-h">凡例</h3><ul class="pl-lg">');
  GROUP_ORDER.forEach(function(g){
    var L = look(g), n = (a.groups[g]||[]).length;
    h.push('<li>'+keyIcon(g)+'<span class="pl-lg-t">'+esc(L.full)+'<span class="pl-lg-p">'+L.pos+'</span></span>'
      + '<span class="pl-lg-n">'+n+'名</span></li>');
  });
  var urgent = m.pts.filter(function(q){ return q.lv===3; }).length;
  h.push('<li>'+ringIcon()+'<span class="pl-lg-t">所見が「至急」の児童</span><span class="pl-lg-n">'+urgent+'名</span></li>');
  h.push('</ul>');

  if(m.cmp){
    var k = m.kinds;
    h.push('<h3 class="pl-h">前回からの動き'+(opt.moves?'':'<span class="pl-h-s">（矢印は非表示）</span>')+'</h3><ul class="pl-lg">');
    ['up','down','flat'].forEach(function(t){
      h.push('<li>'+arrowIcon(t)+'<span class="pl-lg-t">'+MOVE[t].t+'</span><span class="pl-lg-n">'+k[t]+'名</span></li>');
    });
    h.push('<li>'+prevIcon()+'<span class="pl-lg-t">前回の位置（薄い記号）</span></li>');
    h.push('<li class="pl-lg-plain"><span class="pl-lg-t">位置が変わらない</span><span class="pl-lg-n">'+k.same+'名</span></li>');
    h.push('</ul>');

    // 群の移動（悪い方向を先に）
    var rows = [];
    GROUP_ORDER.forEach(function(g){
      GROUP_ORDER.forEach(function(t){
        var v = m.cmp.mtx[g] && m.cmp.mtx[g][t];
        if(!v || g===t) return;
        var d = (GROUP_RANK[t]||0)-(GROUP_RANK[g]||0);
        rows.push({g:g, t:t, v:v, d:d});
      });
    });
    rows.sort(function(p,q){ return (p.d-q.d) || (q.v-p.v); });
    var stay = 0; GROUP_ORDER.forEach(function(g){ stay += (m.cmp.mtx[g] && m.cmp.mtx[g][g]) || 0; });
    h.push('<h3 class="pl-h">群の移動<span class="pl-h-s">（前回 → 今回）</span></h3><ul class="pl-mvl">');
    if(!rows.length) h.push('<li class="pl-mvl-none">群が変わった児童はいません。</li>');
    rows.forEach(function(r){
      var cls = r.d>0 ? 'up' : (r.d<0 ? 'down' : 'flat');
      h.push('<li class="'+cls+'">'+arrowIcon(cls)+'<span class="pl-mvl-t">'+esc(r.g)+' → '+esc(r.t)+'</span><b>'+r.v+'名</b></li>');
    });
    h.push('<li class="pl-mvl-same"><span class="pl-mvl-t">同じ群のまま</span><b>'+stay+'名</b></li></ul>');
    var oc = m.cmp.onlyCurr.length, op = m.cmp.onlyPrev.length;
    if(oc || op){
      h.push('<p class="pl-note">'+(oc?'今回のみ在籍の'+oc+'名は矢印なし。':'')+(op?'前回のみ在籍の'+op+'名は描いていません。':'')+'</p>');
    }
  }
  return h.join('');
}

/* ══ 図の下の説明 ══ */
function captionMarkup(m){
  var h = [];
  h.push('<p class="pl-cap">太い線が判定の基準（承認'+m.ct.aMin+'以上が上、被侵害'+m.ct.hMax+'以下が右）。'
    + '同じ得点の児童は、出席番号順に少しずらして並べています。数値の一覧は下の「全員の得点」にあります。</p>');
  if(m.mism.length){
    h.push('<p class="pl-cap pl-cap-w">帳票の判定と、基準線で分けた位置が合わない児童が'+m.mism.length+'名います（出席番号'
      + m.mism.slice().sort(byNo).map(function(q){ return esc(q.no); }).join('・')
      + '）。点の色と形は帳票の判定、位置は得点です。基準を帳票に合わせると一致します。</p>');
  }
  if(view.names && m.namesSkipped.length) h.push(skippedMarkup(m.namesSkipped));
  return h.join('');
}

/* 図に書ききれなかった氏名（氏名を表示しているときだけ） */
function skippedMarkup(list){
  return '<p class="pl-cap">点が込み合って図に書ききれない氏名：'
    + list.slice().sort(byNo).map(function(q){
        return '<span class="pl-skip"><b>'+esc(q.no)+'</b>'+esc(q.p.name)+'</span>';
      }).join('')+'</p>';
}

/* ══ 画面に描く ══ */
function render(a){
  var slot = GS.$('#ft-plot');
  if(!slot || !a || !a.pupils || !a.pupils.length){ return; }
  lastA = a;
  model = build(a);
  var two = !!model.cmp;
  slot.innerHTML = '<div class="card pl" id="pl-card">'
    + '<h2><span class="k">学級満足度尺度</span>4象限のプロット図</h2>'
    + '<p class="hint">縦軸は承認得点（上ほど高い）、横軸は被侵害得点（右ほど低い）。Q-Uの帳票と同じ向きです。点の数字は出席番号。'
    + '点を押すか、Tabで選んでEnterを押すと、その児童の詳細を開きます。</p>'
    + '<div class="row noprint pl-ctrl">'
    +   '<label class="pl-sw"><input type="checkbox" id="pl-names"'+(view.names?' checked':'')+'> 氏名も表示する</label>'
    +   (two ? '<label class="pl-sw"><input type="checkbox" id="pl-moves"'+(view.moves?' checked':'')+'> 前回からの動きを表示する</label>' : '')
    +   '<span class="pl-ctrl-gap"></span>'
    +   '<button type="button" class="btn ghost sm" data-pl-print="0">番号だけで印刷</button>'
    +   '<button type="button" class="btn ghost sm" data-pl-print="1">氏名つきで印刷（校内用）</button>'
    + '</div>'
    + '<p class="hint pl-warn" id="pl-namewarn"'+(view.names?'':' hidden')+'>氏名を表示しています。会議で画面を映すときは外してください。</p>'
    + '<div class="pl-body" id="pl-body"></div>'
    + '</div>';
  renderBody();

  var card = GS.$('#pl-card');
  GS.$('#pl-names', card).addEventListener('change', function(){
    view.names = this.checked;
    GS.$('#pl-namewarn', card).hidden = !view.names;
    renderBody();
  });
  var mv = GS.$('#pl-moves', card);
  if(mv) mv.addEventListener('change', function(){ view.moves = this.checked; renderBody(); });
  GS.$$('[data-pl-print]', card).forEach(function(b){
    b.addEventListener('click', function(){ printPlot(b.getAttribute('data-pl-print')==='1'); });
  });
}

function renderBody(){
  var body = GS.$('#pl-body');
  if(!body || !model) return;
  model.namesSkipped = [];
  var svg = svgMarkup(model, {names:view.names, moves:view.moves});
  var hits = model.pts.slice().sort(byNo).map(function(q){
    return '<button type="button" class="pl-hit" data-i="'+q.i+'" style="left:'+pct(q.x)+'%;top:'+pct(q.y)+'%"'
      + ' aria-label="'+esc(pointLabel(q, view.names))+'"></button>';
  }).join('');
  body.innerHTML = '<figure class="pl-fig">'
    + '<div class="pl-plot">'+svg
    +   '<div class="pl-hits" role="group" aria-label="児童の点（出席番号順）。Enterで詳細を開く">'+hits+'</div>'
    +   '<div class="pl-tip" aria-hidden="true" hidden></div>'
    + '</div>'
    + '<figcaption>'+captionMarkup(model)+'</figcaption>'
    + '</figure>'
    + '<div class="pl-side">'+legendMarkup(model, {moves:view.moves})+'</div>';
  wire(body);
}

/* ══ ホバー・フォーカス・クリック ══ */
var hoverI = null, focusI = null;
function wire(body){
  var plot = GS.$('.pl-plot', body), svg = GS.$('svg', plot), tip = GS.$('.pl-tip', plot);
  hoverI = null; focusI = null;

  function nearest(e){
    var r = svg.getBoundingClientRect();
    if(!r.width) return null;
    var k = VB/r.width, ux = (e.clientX-r.left)*k, uy = (e.clientY-r.top)*k;
    var lim = Math.max(R+3, 16*k), best = null, bd = Infinity;
    model.pts.forEach(function(q){
      var d = Math.sqrt((q.x-ux)*(q.x-ux)+(q.y-uy)*(q.y-uy));
      if(d<bd || (d===bd && best && weight(q)>weight(best))){ bd = d; best = q; }
    });
    return bd<=lim ? best : null;
  }
  function show(i){
    GS.$$('.is-on', svg).forEach(function(el){ el.classList.remove('is-on'); });
    svg.classList.toggle('has-on', i!=null);
    if(i==null){ tip.hidden = true; plot.classList.remove('is-near'); return; }
    GS.$$('[data-i="'+i+'"]', svg).forEach(function(el){ el.classList.add('is-on'); });
    fillTip(tip, model.pts[i]);
    tip.hidden = false;
    var q = model.pts[i], pw = plot.clientWidth, ph = plot.clientHeight;
    var px = q.x/VB*pw, py = q.y/VB*ph, gap = (R*1.5)/VB*pw+8;
    var tw = tip.offsetWidth, th = tip.offsetHeight;
    var left = clamp(px-tw/2, 0, Math.max(0, pw-tw)), top = py-gap-th;
    if(top<0) top = py+gap;
    tip.style.left = f(left)+'px'; tip.style.top = f(top)+'px';
  }
  function refresh(){ show(hoverI!=null ? hoverI : focusI); }

  plot.addEventListener('pointermove', function(e){
    if(e.pointerType==='touch') return;
    var q = nearest(e), i = q ? q.i : null;
    plot.classList.toggle('is-near', i!=null);
    if(i!==hoverI){ hoverI = i; refresh(); }
  });
  plot.addEventListener('pointerleave', function(){ hoverI = null; plot.classList.remove('is-near'); refresh(); });
  plot.addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('.pl-hit') : null;
    var q = b ? model.pts[+b.getAttribute('data-i')] : nearest(e);
    if(q) GS.emit('pupil:open', q.no);
  });
  plot.addEventListener('focusin', function(e){
    var b = e.target.closest ? e.target.closest('.pl-hit') : null;
    if(b){ focusI = +b.getAttribute('data-i'); refresh(); }
  });
  plot.addEventListener('focusout', function(){ focusI = null; refresh(); });
}

function fillTip(tip, q){
  var L = look(q.g);
  tip.textContent = '';
  function el(tag, cls, text){ var n = document.createElement(tag); if(cls) n.className = cls; if(text!=null) n.textContent = text; return n; }
  var hd = el('div', 'pl-tip-h');
  hd.appendChild(el('b', 'pl-tip-no', String(q.no)));
  if(view.names && q.p.name) hd.appendChild(el('span', 'pl-tip-nm', q.p.name));
  tip.appendChild(hd);
  var g = el('div', 'pl-tip-g');
  g.innerHTML = keyIcon(q.g);
  g.appendChild(document.createTextNode(L.full));
  tip.appendChild(g);
  var v = el('div', 'pl-tip-v');
  v.appendChild(document.createTextNode('承認 ')); v.appendChild(el('b', null, String(q.a)));
  v.appendChild(document.createTextNode('　被侵害 ')); v.appendChild(el('b', null, String(q.h)));
  tip.appendChild(v);
  if(q.prev){
    tip.appendChild(el('div', 'pl-tip-m', '前回 承認'+q.prev.s.appr+'・被侵害'+q.prev.s.harm+'（'+q.prev.group+'）'
      + (q.mk ? '　'+MOVE[q.mk].t.replace(/（.*）/,'') : '　位置は同じ')));
  }
  if(q.lv===3) tip.appendChild(el('div', 'pl-tip-u', '所見：至急'));
  if(q.g!==q.quad && LOOK[q.g]) tip.appendChild(el('div', 'pl-tip-x', '帳票の判定と位置が合いません'));
}

/* ══ 印刷（A4 1枚。既定は番号だけ） ══ */
function printPlot(withNames){
  if(!model) return;
  var m = model, a = m.a;
  var save = m.namesSkipped;
  var svg = svgMarkup(m, {names:withNames, moves:view.moves});
  var skipped = m.namesSkipped; m.namesSkipped = save;
  var sub = '対象 '+a.n+'名　／　基準 承認'+m.ct.aMin+'以上・被侵害'+m.ct.hMax+'以下'
    + (m.cmp ? '　／　前回と比較（'+m.cmp.pairs.length+'名）' : '')
    + '　／　'+(withNames ? '氏名つき（校内用）' : '番号だけ');
  var html = '<div class="pl pl-print">'
    + '<header class="pl-print-hd"><h1>学級満足度尺度　4象限のプロット図</h1><p>'+esc(sub)+'</p></header>'
    + '<div class="pl-print-fig">'+svg+'</div>'
    + '<div class="pl-print-side">'+legendMarkup(m, {moves:view.moves})+'</div>'
    + '<p class="pl-print-ft">縦軸は承認得点（上ほど高い）、横軸は被侵害得点（右ほど低い）。点の数字は出席番号。'
    + '太い線が判定の基準。'+(withNames
        ? '氏名を含みます。校外に持ち出さないでください。'
        : '氏名は入っていません。')
    + '</p>'+(withNames && skipped.length ? skippedMarkup(skipped) : '')+'</div>';
  GS.printHTML(html, '学級満足度プロット図');
}

/* ══ 受け口 ══ */
function onAnalysis(a){
  if(a && a===lastA && GS.$('#pl-card')) return;   // 同じ結果での二重描画を省く
  render(a);
}
GS.on('analyzed', onAnalysis);
GS.on('render:diag', onAnalysis);
function hideTip(){ var tip = GS.$('#pl-card .pl-tip'); if(tip) tip.hidden = true; }
GS.on('step', hideTip);
// Esc でツールチップを閉じる（ホバー中でも効くよう document で受ける）
document.addEventListener('keydown', function(e){ if(e.key==='Escape') hideTip(); });

})();
