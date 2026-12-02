/* 個人カルテ（pupil）
   差し込み口：#ft-pupil（ページ末尾。重ねて表示）
   本体とのやり取りは window.GS だけを使う（README の「機能の足し方」）。

   開き方：GS.emit('pupil:open', 出席番号)
   約束　：通信しない・保存しない。氏名は画面の中だけで使う。
   　　　　利用者由来の文字列は GS.esc() を通してから innerHTML に入れる。 */
(function(){
'use strict';
var GS = window.GS;
if(!GS) return;

var esc = GS.esc, r1 = GS.r1;
var LV_NAME  = {3:'至急', 2:'要確認', 1:'気に留める'};
var LV_CLS   = {3:'g4', 2:'g2', 1:'g1'};
var TYPE_CLS = {'SGE':'g3', 'SST':'g1', '協同課題':'g2'};   // STEP 03 の処方と同じ色分け
var EX_FIRST = 6;      // 関係するエクササイズを最初に見せる件数（残りは「ほかに◯件」に畳む）

var dlg = null, ui = {};
var cur = -1;          // 表示中の児童（a.pupils の添字）
var curNo = null;      // その出席番号（診断し直したときの探し直し用）
var opener = null;     // 開く前にフォーカスがあった要素（閉じたらここへ戻す）
var openerNo = null;   // その要素の data-no（描き直しで要素が入れ替わったときの戻し先）
var jumping = false;   // STEP 03 へ移るときは、開く前の要素へ戻さない
var spaceOn = null;    // Space を押し下げた入口（離したときに開く）

/* ══ 小道具 ══ */
function sameNo(x, y){
  x = String(x == null ? '' : x).trim(); y = String(y == null ? '' : y).trim();
  if(x === '' || y === '') return false;
  return x === y || (/^\d+$/.test(x) && /^\d+$/.test(y) && +x === +y);
}
function samePupil(x, p){ return x === p || (!!x && sameNo(x.no, p.no) && (x.name||'') === (p.name||'')); }
function indexOfNo(a, no){
  for(var i=0; i<a.pupils.length; i++) if(sameNo(a.pupils[i].no, no)) return i;
  return -1;
}
function concernOf(a, p){ return (a.concerns||[]).filter(function(c){ return samePupil(c.p, p); })[0] || null; }
function pairOf(a, p){
  if(!a.cmp || !GS.state || !GS.state.prev) return null;
  return a.cmp.pairs.filter(function(x){ return samePupil(x.b, p); })[0] || null;
}
function isRev(i){ return i >= GS.REV_FROM && i <= GS.REV_TO; }
function gcls(g){ return GS.GROUP_CLS[g] || ''; }
function pct(v, max){ return Math.max(0, Math.min(100, v/max*100)).toFixed(1); }
function num(v){ return typeof v === 'number' && isFinite(v); }
function delta(v, rev){
  var cls = v === 0 ? 'flat' : ((rev ? v < 0 : v > 0) ? 'up' : 'down');
  return '<span class="delta '+cls+'">'+(v > 0 ? '+' : '')+v+'</span>';
}
function moveText(pg, cg){
  if(pg === '不満足群' && cg === '不満足群') return '2回続けて不満足群';
  if(pg === cg) return '変わらず';
  var d = (GS.GROUP_RANK[cg]||0) - (GS.GROUP_RANK[pg]||0);
  return d > 0 ? '良い方へ移動' : (d < 0 ? '悪い方へ移動' : '');
}
function reduceMotion(){ return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
function shown(el){ return !!(el && el.isConnected && el.getClientRects().length); }

/* この児童が対象に入っている実行策（buildPlan の target） */
function plansFor(a, p){
  var out = [];
  GS.buildPlan(a).forEach(function(g){
    g.items.forEach(function(it){
      if((it.target||[]).some(function(t){ return samePupil(t, p); })) out.push({phase:g.phase, it:it});
    });
  });
  return out;
}
/* 処方（prescribe(a).fit）のうち、対応する項目がこの児童の該当項目と重なるもの */
function exercisesFor(a, p){
  return GS.prescribe(a).fit.map(function(r, k){
    return {r:r, k:k, mine:r.hit.filter(function(i){ return GS.isFlag(i, p.v[i-1]); })};
  }).filter(function(e){ return e.mine.length; })
    .sort(function(x, y){ return (y.mine.length - x.mine.length) || (x.k - y.k); });
}
/* STEP 03 の行き先（[data-act] / [data-ex]） */
function target(kind, id){
  var sel = '[data-'+kind+'="'+(window.CSS && CSS.escape ? CSS.escape(String(id)) : String(id))+'"]';
  return document.querySelector('#s2 '+sel) || document.querySelector(sel);
}

/* ══ 中身 ══ */
function summaryHtml(a, p){
  var c = concernOf(a, p), x = pairOf(a, p), h = [], notes = [];
  h.push('<section class="pc-sec" aria-labelledby="pc-h-sum"><div class="pc-tags">'
    + '<span class="chip '+gcls(p.group)+'">'+esc(p.group)+'</span>'
    + (c ? '<span class="chip '+LV_CLS[c.lv]+'">'+LV_NAME[c.lv]+'</span>' : '')
    + '<span class="chip">学校生活意欲 '+esc(p.s.will)+'／36</span>'
    + '<span class="chip">対人スキル '+esc(p.s.skill)+'／64</span></div>');
  if(p.est) notes.push('4群は承認・被侵害の得点から推定。');
  if(x){
    var mv = moveText(x.a.group, p.group);
    notes.push('前回 '+esc(x.a.group)+' → 今回 '+esc(p.group)+(mv ? '（'+mv+'）' : '')+'。');
  }
  if(notes.length) h.push('<p class="hint">'+notes.join('')+'</p>');
  h.push('<h3 id="pc-h-sum">所見</h3>');
  if(!c) h.push('<p class="hint">機械的な基準による所見はない。</p>');
  else {
    h.push('<ul class="pc-find">');
    c.findings.forEach(function(f){
      h.push('<li><span class="chip '+LV_CLS[f.lv]+'">'+LV_NAME[f.lv]+'</span><span>'+esc(f.t)+'</span></li>');
    });
    h.push('</ul>');
  }
  h.push('</section>');
  return h.join('');
}

function domainsHtml(a, p){
  var h = ['<section class="pc-sec" aria-labelledby="pc-h-dom"><h3 id="pc-h-dom">8領域の得点</h3>'];
  h.push('<div class="pc-legend" aria-hidden="true">'
    + '<span><i class="pc-lg-bar"></i><i class="pc-lg-bar rev"></i>本人</span>'
    + '<span><i class="pc-lg-avg"></i>学級平均</span>'
    + '<span><i class="pc-lg-nat"></i>全国平均</span></div><ul class="pc-doms">');
  GS.DOMAINS.forEach(function(d){
    var v = p.s[d.key], m = a.means[d.key], n = a.norms[d.key];
    h.push('<li class="pc-dom'+(d.rev ? ' rev' : '')+'">'
      + '<span class="pc-dom-n">'+esc(d.name)+(d.rev ? '<small>低いほど良い</small>' : '')+'</span>'
      + '<span class="pc-trk" aria-hidden="true"><i class="pc-bar" style="width:'+pct(v, d.max)+'%"></i>'
      + (num(n) ? '<i class="pc-nat" style="left:'+pct(n, d.max)+'%"></i>' : '')
      + '<i class="pc-avg" style="left:'+pct(m, d.max)+'%"></i></span>'
      + '<span class="pc-dom-v"><b>'+esc(v)+'</b>／'+d.max+'</span>'
      + '<span class="pc-dom-s">学級 '+r1(m)+'・全国 '+(num(n) ? r1(n) : '—')+'</span></li>');
  });
  h.push('</ul>');
  function tot(key, name, max){
    var n = a.norms[key];
    return name+' '+esc(p.s[key])+'／'+max+'（学級 '+r1(a.means[key])+(num(n) ? '・全国 '+r1(n) : '')+'）';
  }
  h.push('<p class="hint pc-tot">'+tot('will', '学校生活意欲', 36)+'　'+tot('skill', '対人スキル', 64)+'</p>'
    + '<p class="hint">被侵害得点とネットいじめは、低いほど良い。</p></section>');
  return h.join('');
}

function compareHtml(a, p){
  if(!a.cmp || !GS.state || !GS.state.prev) return '';
  var x = pairOf(a, p), h = ['<section class="pc-sec" aria-labelledby="pc-h-cmp"><h3 id="pc-h-cmp">前回との比較</h3>'];
  if(!x){
    h.push('<p class="hint">前回の帳票に番号'+esc(p.no)+'がないため、比べられない（今回のみ在籍）。</p></section>');
    return h.join('');
  }
  var pp = x.a, mv = moveText(pp.group, p.group);
  h.push('<p class="pc-move"><span class="chip '+gcls(pp.group)+'">前回 '+esc(pp.group)+'</span>→'
    + '<span class="chip '+gcls(p.group)+'">今回 '+esc(p.group)+'</span>'
    + (mv ? '<span class="pc-mv'+(mv === '2回続けて不満足群' ? ' pc-stay' : '')+'">'+mv+'</span>' : '')+'</p>');
  if(x.lossText) h.push('<p class="hint">悪い方に動いた点：'+esc(x.lossText)+'</p>');
  if(x.gainText) h.push('<p class="hint">良い方に動いた点：'+esc(x.gainText)+'</p>');
  h.push('<table class="pc-cmp"><thead><tr><th>領域</th><th class="n">前回</th><th class="n">今回</th><th class="n">差</th></tr></thead><tbody>');
  GS.DOMAINS.concat([{key:'will', name:'学校生活意欲'}, {key:'skill', name:'対人スキル'}]).forEach(function(d){
    h.push('<tr><td>'+esc(d.name)+(d.rev ? ' <small>低いほど良い</small>' : '')+'</td>'
      + '<td class="n">'+esc(pp.s[d.key])+'</td><td class="n">'+esc(p.s[d.key])+'</td>'
      + '<td class="n">'+delta(p.s[d.key] - pp.s[d.key], !!d.rev)+'</td></tr>');
  });
  h.push('</tbody></table><p class="hint">差の緑は良い方向、赤は悪い方向（被侵害・ネットいじめは減ると良い方向）。</p></section>');
  return h.join('');
}

function goBtn(kind, id, name){
  if(!target(kind, id)) return '<span class="hint pc-go-none">STEP 03 の一覧にない</span>';
  return '<button type="button" class="pc-go" data-pc-go="'+kind+'" data-pc-id="'+esc(id)+'"'
    + ' aria-label="「'+esc(name)+'」を STEP 03 で見る">STEP 03 で見る</button>';
}
function actionsHtml(a, p){
  var plans = plansFor(a, p), exs = exercisesFor(a, p), h = [];
  h.push('<section class="pc-sec" aria-labelledby="pc-h-act"><h3 id="pc-h-act">この児童に関係する手立て</h3>');
  h.push('<h4 class="pc-sub">実行策<small>STEP 03 の施策のうち、対象にこの児童が入っているもの</small></h4>');
  if(!plans.length) h.push('<p class="hint">対象に入っている実行策はない。</p>');
  else {
    h.push('<ul class="pc-acts">');
    plans.forEach(function(x){
      h.push('<li><span class="pc-ph">PHASE '+x.phase.id+'・'+esc(x.phase.when)+'</span>'
        + '<span class="pc-at">'+esc(x.it.t)+'</span>'
        + (x.it.targetLabel && x.it.targetLabel !== '対象' ? '<span class="chip">'+esc(x.it.targetLabel)+'</span>' : '')
        + goBtn('act', x.it.id, x.it.t)+'</li>');
    });
    h.push('</ul>');
  }
  h.push('<h4 class="pc-sub">エクササイズ<small>STEP 03 の処方のうち、この児童が該当した項目に対応するもの</small></h4>');
  if(!exs.length) h.push('<p class="hint">該当した項目に対応するエクササイズはない。</p>');
  else {
    // 該当項目が多い児童ではほぼ全件が重なるので、重なりの多い順に先頭だけ見せ、残りは畳む
    var li = function(e){
      var x = e.r.x;
      return '<li><span class="chip '+(TYPE_CLS[x.type]||'')+'">'+esc(x.type)+'</span>'
        + '<span class="pc-at">'+esc(x.name)+'</span>'
        + '<span class="pc-hitno">項目 '+e.mine.join('・')+'</span>'
        + (e.r.careful ? '<span class="chip g4">慎重に</span>' : '')
        + goBtn('ex', x.id, x.name)+'</li>';
    };
    h.push('<ul class="pc-acts">'+exs.slice(0, EX_FIRST).map(li).join('')+'</ul>');
    if(exs.length > EX_FIRST){
      h.push('<details class="pc-more"><summary>ほかに'+(exs.length - EX_FIRST)+'件</summary>'
        + '<ul class="pc-acts">'+exs.slice(EX_FIRST).map(li).join('')+'</ul></details>');
    }
  }
  h.push('</section>');
  return h.join('');
}

function itemsHtml(a, p){
  var x = pairOf(a, p), pv = x ? x.a.v : null, h = [];
  h.push('<section class="pc-sec" aria-labelledby="pc-h-it"><h3 id="pc-h-it">39項目の素点</h3>'
    + '<p class="hint">素点は1〜4。<span class="pc-mk"><span aria-hidden="true">▲</span>該当</span>は、'
    + '肯定項目が2点以下、逆転項目（16〜23）が3点以上（STEP 02 と同じ基準）。'
    + '「学級で該当」は同じ項目に該当した人数'+(pv ? '、「前回」は前回の素点' : '')+'。</p>');
  GS.DOMAINS.forEach(function(d){
    h.push('<div class="pc-grp"><h4>'+esc(d.name)+'<span class="pc-sc">'+esc(p.s[d.key])+'／'+d.max+'</span>'
      + (d.rev ? '<small>逆転項目。低いほど良い</small>' : '')+'</h4><ul class="pc-items">');
    for(var i=d.from; i<=d.to; i++){
      var v = p.v[i-1], hit = GS.isFlag(i, v);
      var was = pv ? pv[i-1] : null, wasHit = pv ? GS.isFlag(i, was) : hit;
      h.push('<li class="pc-it'+(hit ? ' hit' : '')+'">'
        + '<span class="pc-it-no">'+i+'</span>'
        + '<span class="pc-it-tx">'+esc(GS.ITEMS[i-1])+'</span>'
        + '<span class="pc-it-v"><span class="sr">素点</span>'+esc(v)+'</span>'
        + '<span class="pc-it-mt">'
        + (hit ? '<span class="pc-mk"><span aria-hidden="true">▲</span>該当</span>' : '')
        + (isRev(i) ? '<span class="pc-rv">逆転</span>' : '')
        + '<span>学級で該当 '+a.fc(i)+'名</span>'
        + (pv ? '<span>前回 '+esc(was)+(wasHit !== hit ? (hit ? '（今回から該当）' : '（前回は該当）') : '')+'</span>' : '')
        + '</span></li>');
    }
    h.push('</ul></div>');
  });
  h.push('</section>');
  return h.join('');
}

/* ══ ダイアログ ══ */
function ensureDialog(){
  if(dlg) return dlg;
  dlg = document.createElement('dialog');
  dlg.className = 'pc-dlg';
  dlg.setAttribute('aria-labelledby', 'pc-title');
  dlg.innerHTML =
      '<div class="pc-top">'
    +   '<h2 class="pc-title" id="pc-title" tabindex="-1"><span class="k">個人カルテ</span><span class="pc-who"></span></h2>'
    +   '<div class="pc-nav">'
    +     '<button type="button" class="btn ghost sm" data-pc-step="-1">← 前の児童</button>'
    +     '<span class="pc-pos"></span>'
    +     '<button type="button" class="btn ghost sm" data-pc-step="1">次の児童 →</button>'
    +     '<button type="button" class="btn sm" data-pc-close>閉じる</button>'
    +   '</div>'
    + '</div>'
    + '<div class="pc-body"></div>'
    + '<div class="pc-foot">'
    +   '<div class="pc-foot-row">'
    +     '<button type="button" class="btn ghost sm" data-pc-print aria-expanded="false" aria-controls="pc-popt">面談・ケース会議用に印刷</button>'
    +     '<span class="hint pc-keys">← → で前後の児童　Esc で閉じる</span>'
    +   '</div>'
    +   '<div class="pc-popt" id="pc-popt" hidden>'
    +     '<fieldset class="pc-pf"><legend>個票に入れるもの</legend>'
    +       '<label><input type="radio" name="pc-pname" value="no" checked> 番号だけ</label>'
    +       '<label><input type="radio" name="pc-pname" value="name"> 氏名を入れる<span class="pc-pf-note"></span></label>'
    +     '</fieldset>'
    +     '<button type="button" class="btn sm" data-pc-print-go>印刷する</button>'
    +     '<button type="button" class="btn ghost sm" data-pc-print-x>やめる</button>'
    +     '<p class="hint pc-pnote">A4縦1枚。題名（PDFに保存するときのファイル名）には氏名を入れない。</p>'
    +   '</div>'
    + '</div>'
    + '<p class="sr" role="status" aria-live="polite"></p>';
  (document.getElementById('ft-pupil') || document.body).appendChild(dlg);
  ui.title = dlg.querySelector('#pc-title');
  ui.who   = dlg.querySelector('.pc-who');
  ui.body  = dlg.querySelector('.pc-body');
  ui.prev  = dlg.querySelector('[data-pc-step="-1"]');
  ui.next  = dlg.querySelector('[data-pc-step="1"]');
  ui.pos   = dlg.querySelector('.pc-pos');
  ui.live  = dlg.querySelector('[role="status"]');
  ui.printBtn = dlg.querySelector('[data-pc-print]');
  ui.popt     = dlg.querySelector('#pc-popt');
  ui.rNo      = dlg.querySelector('input[name="pc-pname"][value="no"]');
  ui.rName    = dlg.querySelector('input[name="pc-pname"][value="name"]');
  ui.nameNote = dlg.querySelector('.pc-pf-note');
  dlg.addEventListener('click', onDialogClick);
  dlg.addEventListener('keydown', onDialogKey);
  dlg.addEventListener('cancel', function(e){
    // 印刷の選択を開いているときの Esc は、選択だけを閉じる
    if(!ui.popt.hidden){ e.preventDefault(); hidePrint(true); }
  });
  dlg.addEventListener('close', onClose);
  return dlg;
}

function show(i, announce){
  var a = GS.analysis, p = a && a.pupils[i];
  if(!p) return;
  var was = document.activeElement, n = a.pupils.length, pv = a.pupils[i-1], nx = a.pupils[i+1];
  cur = i; curNo = p.no;
  ui.who.innerHTML = '<span class="pc-no">番号 '+esc(p.no)+'</span>'+(p.name ? '<span class="pc-nm">'+esc(p.name)+'</span>' : '');
  ui.body.innerHTML = summaryHtml(a, p) + domainsHtml(a, p) + compareHtml(a, p) + actionsHtml(a, p) + itemsHtml(a, p);
  ui.pos.textContent = (i+1)+'／'+n+'人';
  ui.prev.disabled = !pv; ui.next.disabled = !nx;
  ui.prev.setAttribute('aria-label', pv ? '前の児童（番号'+pv.no+'）' : '前の児童');
  ui.next.setAttribute('aria-label', nx ? '次の児童（番号'+nx.no+'）' : '次の児童');
  hidePrint(false);   // 別の児童を印刷しないように、選択は閉じる
  dlg.scrollTop = 0;
  if(!dlg.open) return;
  // 端に来て押したボタンが使えなくなったら反対側へ、描き直しや選択を閉じて消えた要素にいたら見出しへ
  if((was === ui.next || was === ui.prev) && was.disabled){
    var other = was === ui.next ? ui.prev : ui.next;
    (other.disabled ? ui.title : other).focus();
  } else if(!dlg.contains(document.activeElement) || !shown(document.activeElement)) ui.title.focus();
  if(announce && document.activeElement !== ui.title) ui.live.textContent = '番号'+p.no+'の個人カルテ（'+(i+1)+'人目／'+n+'人）';
}

function step(d){
  var a = GS.analysis, i = cur + d;
  if(!a || !dlg || !dlg.open || i < 0 || i >= a.pupils.length) return;
  show(i, true);
}
/* ← → で前後の児童へ。入力欄（印刷の選択など）の中では矢印キーを横取りしない */
function onDialogKey(e){
  if((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'p' || e.key === 'P')){
    // ブラウザの印刷（Ctrl+P）の代わりに、氏名の有無を選ぶ個票の印刷へ
    e.preventDefault(); showPrint(); return;
  }
  if(e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  if(e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
  if(e.target && e.target.closest && e.target.closest('input,select,textarea,[contenteditable]')) return;
  e.preventDefault();
  step(e.key === 'ArrowLeft' ? -1 : 1);
}

function open(no){
  var a = GS.analysis;
  if(!a || !a.pupils || !a.pupils.length) return false;
  if(no && typeof no === 'object' && 'no' in no) no = no.no;
  var i = indexOfNo(a, no);
  if(i < 0) return false;
  ensureDialog();
  if(dlg.open){ show(i, true); return true; }
  var ae = document.activeElement, host = ae && ae.closest ? ae.closest('[data-no]') : null;
  opener = ae && ae !== document.body ? ae : null;
  openerNo = host ? host.getAttribute('data-no') : null;
  show(i);
  dlg.showModal();
  ui.title.focus();
  return true;
}

function onClose(){
  hidePrint(false);
  if(jumping){ jumping = false; opener = null; return; }
  var el = opener; opener = null;
  if(!shown(el) && openerNo != null){
    // 描き直しで元の要素が消えていたら、同じ番号の同じ種類の要素へ戻す
    var tag = el ? el.tagName : '';
    var list = GS.$$('#diagOut [data-no]').filter(function(x){ return sameNo(x.getAttribute('data-no'), openerNo); });
    el = list.filter(function(x){ return x.tagName === tag; })[0] || list[0] || null;
  }
  if(shown(el) && typeof el.focus === 'function') el.focus();
}

function onDialogClick(e){
  if(e.target === dlg){
    // 外側（::backdrop）を押したら閉じる。ダイアログ内のスクロールバー操作では閉じない
    var r = dlg.getBoundingClientRect();
    if(e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
    return;
  }
  var b = e.target.closest ? e.target.closest('button') : null;
  if(!b || !dlg.contains(b)) return;
  if(b.hasAttribute('data-pc-close')) dlg.close();
  else if(b.hasAttribute('data-pc-step')) step(+b.getAttribute('data-pc-step'));
  else if(b.hasAttribute('data-pc-print')){ if(ui.popt.hidden) showPrint(); else hidePrint(true); }
  else if(b.hasAttribute('data-pc-print-go')) doPrint();
  else if(b.hasAttribute('data-pc-print-x')) hidePrint(true);
  else if(b.hasAttribute('data-pc-go')) jump(b.getAttribute('data-pc-go'), b.getAttribute('data-pc-id'));
}

/* STEP 03 の該当箇所へ：閉じて GS.go(2)、そのあとで要素までスクロールする */
function jump(kind, id){
  if(!dlg || !dlg.open) return;
  jumping = true;
  dlg.close();
  GS.go(2);
  // go() は先頭へなめらかに戻すので、次の描画のときに目的の位置へ上書きする
  requestAnimationFrame(function(){
    var el = target(kind, id);
    if(!el) return;
    if(el.hidden) reveal(el);
    var bar = document.querySelector('.meter');
    var off = (bar ? bar.getBoundingClientRect().height : 0) + 16;
    window.scrollTo({top: Math.max(0, el.getBoundingClientRect().top + window.pageYOffset - off),
                     behavior: reduceMotion() ? 'auto' : 'smooth'});
    el.classList.remove('pc-flash'); void el.offsetWidth; el.classList.add('pc-flash');
    setTimeout(function(){ el.classList.remove('pc-flash'); }, 2400);
    var f = el.querySelector('input,button,a[href],select,textarea');
    if(!f){ if(!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1'); f = el; }
    try { f.focus({preventScroll:true}); } catch(err){ f.focus(); }
  });
}
/* エクササイズが STEP 03 の絞り込みで隠れていたら、絞り込みのボタンを押して見せる
   （直接 hidden を外すと、件数の表示や「残りも表示」と食い違うため） */
function reveal(el){
  var box = el.closest('#planOut') || document;
  [['[data-ex-type=""]', 'aria-pressed'], ['[data-ex-max="0"]', 'aria-pressed'], ['[data-ex-more]', 'aria-expanded']]
    .forEach(function(s){
      var b = box.querySelector(s[0]);
      if(el.hidden && b && b.getAttribute(s[1]) !== 'true') b.click();
    });
  if(el.hidden) el.hidden = false;   // 絞り込みの作りが変わったときの最後の手段
}

/* ══ 印刷：面談・ケース会議用の個票（A4縦1枚） ══
   氏名は「氏名を入れる」を選んだときだけ入れる（既定は番号だけ、開くたびに番号だけへ戻す）。
   題名は PDF に保存するときのファイル名になるので、氏名は入れない。 */
function showPrint(){
  var a = GS.analysis, p = a && a.pupils[cur];
  if(!p || !dlg || !dlg.open) return;
  ui.popt.hidden = false;
  ui.printBtn.setAttribute('aria-expanded', 'true');
  ui.rNo.checked = true;
  ui.rName.disabled = !p.name;
  ui.nameNote.textContent = p.name ? '' : '（氏名が入力されていない）';
  ui.rNo.focus();
}
function hidePrint(focusBack){
  if(!ui.popt || ui.popt.hidden) return;
  ui.popt.hidden = true;
  ui.printBtn.setAttribute('aria-expanded', 'false');
  if(focusBack) ui.printBtn.focus();
}
function doPrint(){
  var a = GS.analysis, p = a && a.pupils[cur];
  if(!p) return;
  var withName = ui.rName.checked && !!p.name;
  var html = fitA4(a, p, withName);
  hidePrint(true);
  GS.printHTML(html, '個人カルテ 番号'+p.no);
}
function today(){ var d = new Date(); return d.getFullYear()+'年'+(d.getMonth()+1)+'月'+d.getDate()+'日'; }

/* 版面（190×275mm）に収まるか、画面の外で一度組んで測る。はみ出すときは zoom で縮め、
   縮めた分だけ幅と高さを広げて組み直す（記録欄が残りの高さを埋める） */
var PAGE_W = 190, PAGE_H = 275;
function fitA4(a, p, withName){
  var probe = document.createElement('div');
  probe.className = 'pc-measure';
  probe.setAttribute('aria-hidden', 'true');
  probe.innerHTML = printDoc(a, p, withName, 1, true);
  (document.getElementById('ft-pupil') || document.body).appendChild(probe);
  var hp = probe.firstElementChild.getBoundingClientRect().height, limit = PAGE_H * 96 / 25.4;
  probe.parentNode.removeChild(probe);
  var z = hp > limit ? Math.max(0.6, Math.floor(limit / hp * 100) / 100) : 1;
  return printDoc(a, p, withName, z, false);
}
function printDoc(a, p, withName, z, natural){
  var c = concernOf(a, p), x = pairOf(a, p), pp = x ? x.a : null;
  var plans = plansFor(a, p), exs = exercisesFor(a, p), h = [];
  var size = z < 1 ? ' style="zoom:'+z+';width:'+(PAGE_W/z).toFixed(2)+'mm;height:'+(PAGE_H/z).toFixed(2)+'mm"' : '';
  h.push('<div class="pc-print'+(natural ? ' pc-natural' : '')+'"'+size+'>');

  h.push('<div class="pc-p-head"><div class="pc-p-ttl">個人カルテ<small>面談・ケース会議用</small></div>'
    + '<div class="pc-p-date">'+today()+' 印刷</div></div>');
  var mv = x ? moveText(pp.group, p.group) : '';
  h.push('<div class="pc-p-id"><span class="pc-p-no">番号 '+esc(p.no)+'</span>'
    + (withName && p.name ? '<span class="pc-p-nm">'+esc(p.name)+'</span>' : '')
    + '<span class="pc-p-tag">'+esc(p.group)+(p.est ? '（推定）' : '')+'</span>'
    + (c ? '<span class="pc-p-tag">所見 '+LV_NAME[c.lv]+'</span>' : '')
    + '<span>学校生活意欲 '+esc(p.s.will)+'／36</span><span>対人スキル '+esc(p.s.skill)+'／64</span>'
    + (x ? '<span>前回 '+esc(pp.group)+' → 今回 '+esc(p.group)+(mv ? '（'+mv+'）' : '')+'</span>' : '')
    + '</div>');

  // 所見 ｜ 8領域
  h.push('<div class="pc-p-cols"><section><h3>所見</h3>');
  if(!c) h.push('<p>機械的な基準による所見はない。</p>');
  else h.push('<ul class="pc-p-find">'+c.findings.map(function(f){
    return '<li><span>'+LV_NAME[f.lv]+'</span><span>'+esc(f.t)+'</span></li>'; }).join('')+'</ul>');
  h.push('</section><section><h3>8領域の得点</h3>'
    + '<p class="pc-p-key"><span><i class="pc-p-lb"></i>本人</span><span><i class="pc-p-la"></i>学級平均</span>'
    + '<span><i class="pc-p-ln"></i>全国平均</span>'+(x ? '<span>右端は前回比</span>' : '')+'</p>');
  GS.DOMAINS.forEach(function(d){
    var v = p.s[d.key], m = a.means[d.key], n = a.norms[d.key];
    h.push('<div class="pc-p-dom'+(d.rev ? ' rev' : '')+(x ? ' cmp' : '')+'">'
      + '<span>'+esc(d.name)+(d.rev ? '<small>低いほど良い</small>' : '')+'</span>'
      + '<span class="pc-p-trk"><i class="pc-p-bar" style="width:'+pct(v, d.max)+'%"></i>'
      + (num(n) ? '<i class="pc-p-nat" style="left:'+pct(n, d.max)+'%"></i>' : '')
      + '<i class="pc-p-avg" style="left:'+pct(m, d.max)+'%"></i></span>'
      + '<span class="pc-p-v">'+esc(v)+'／'+d.max+'</span>'
      + '<span class="pc-p-s">学級 '+r1(m)+'・全国 '+(num(n) ? r1(n) : '—')+'</span>'
      + (x ? '<span class="pc-p-v">'+delta(v - pp.s[d.key], !!d.rev)+'</span>' : '')+'</div>');
  });
  h.push('<p class="pc-p-note">学校生活意欲 '+esc(p.s.will)+'／36（学級 '+r1(a.means.will)+'）　'
    + '対人スキル '+esc(p.s.skill)+'／64（学級 '+r1(a.means.skill)+'）。被侵害とネットいじめは低いほど良い。</p>'
    + '</section></div>');

  // 39項目
  h.push('<section><h3>39項目の素点<small>数字＝素点（1〜4）　▲＝該当（肯定項目は2点以下、逆転項目16〜23は3点以上）'
    + (x ? '　前＝前回の素点' : '')+'　学級＝同じ項目に該当した人数</small></h3>'
    + '<div class="pc-p-items'+(x ? ' cmp' : '')+'">');
  GS.DOMAINS.forEach(function(d){
    h.push('<div class="pc-p-grp"><h4>'+esc(d.name)+' '+esc(p.s[d.key])+'／'+d.max+(d.rev ? '（逆転項目・低いほど良い）' : '')+'</h4>');
    for(var i=d.from; i<=d.to; i++){
      var v = p.v[i-1], hit = GS.isFlag(i, v);
      h.push('<div class="pc-p-it'+(hit ? ' hit' : '')+'"><span class="n">'+i+'</span><span>'+esc(GS.ITEMS[i-1])+'</span>'
        + '<span class="v">'+(hit ? '▲' : '')+esc(v)+'</span>'
        + (x ? '<span class="s">前'+esc(pp.v[i-1])+'</span>' : '')
        + '<span class="s">学級'+a.fc(i)+'</span></div>');
    }
    h.push('</div>');
  });
  h.push('</div></section>');

  // 関係する手立て
  h.push('<div class="pc-p-cols"><section><h3>関係する実行策（STEP 03）</h3>');
  if(!plans.length) h.push('<p>対象に入っている実行策はない。</p>');
  else h.push('<ul class="pc-p-list">'+plans.map(function(y){
    return '<li><span class="pc-p-ph">PHASE '+y.phase.id+'</span>'+esc(y.it.t)
      + (y.it.targetLabel && y.it.targetLabel !== '対象' ? '（'+esc(y.it.targetLabel)+'）' : '')+'</li>'; }).join('')+'</ul>');
  h.push('</section><section><h3>関係するエクササイズ</h3>');
  if(!exs.length) h.push('<p>該当した項目に対応するエクササイズはない。</p>');
  else h.push('<ul class="pc-p-list">'+exs.slice(0, EX_FIRST).map(function(e){
    return '<li><span class="pc-p-ph">'+esc(e.r.x.type)+'</span>'+esc(e.r.x.name)+'（項目'+e.mine.join('・')+'）</li>'; }).join('')
    + (exs.length > EX_FIRST ? '<li>ほかに'+(exs.length - EX_FIRST)+'件（STEP 03 を参照）</li>' : '')+'</ul>');
  h.push('</section></div>');

  h.push('<section class="pc-p-memo"><h3>記録（面談・会議で）</h3><div class="pc-p-lines"></div></section>');
  h.push('<p class="pc-p-foot">校内限り・取扱注意。数値は児童本人の回答（自己報告）、所見は機械的な基準による目安で、判断は校内の組織で行う。不要になったら細断する。</p>');
  h.push('</div>');
  return h.join('');
}

/* ══ 入口：STEP 02 の [data-no]（所見カード・全員の得点表の行・前回比較のリスト） ══ */
function decorate(){
  GS.$$('#diagOut [data-no]').forEach(function(el){
    if(!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'button');
    el.setAttribute('aria-haspopup', 'dialog');
    el.setAttribute('aria-label', '番号'+el.getAttribute('data-no')+'の個人カルテを開く');
    el.classList.add('pc-open');
  });
}
function entryOf(e){
  var t = e.target, el = t && t.closest ? t.closest('#diagOut [data-no]') : null;
  if(!el) return null;
  // 中にボタンやリンクなどがあれば、その操作はそのまま通す
  var c = t.closest('a[href],button,input,select,textarea,label,summary,[contenteditable],[role="button"],[role="link"],[tabindex]');
  return (c && c !== el && el.contains(c)) ? null : el;
}
document.addEventListener('click', function(e){
  if(e.defaultPrevented || e.button !== 0) return;
  var el = entryOf(e);
  if(!el) return;
  var sel = window.getSelection ? window.getSelection() : null;
  if(sel && !sel.isCollapsed && String(sel).trim() && el.contains(sel.anchorNode)) return;   // 文字を選んでいるときは開かない
  open(el.getAttribute('data-no'));
});
/* Enter は押したとき、Space は離したときに開く（ボタンと同じ） */
document.addEventListener('keydown', function(e){
  var el = e.target;
  if(!el || !el.classList || !el.classList.contains('pc-open') || !el.closest('#diagOut')) return;
  if(e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
  if(e.key === 'Enter'){ e.preventDefault(); open(el.getAttribute('data-no')); }
  else if(e.key === ' '){ e.preventDefault(); spaceOn = el; }
});
document.addEventListener('keyup', function(e){
  if(e.key !== ' ') return;
  var el = spaceOn; spaceOn = null;
  if(el && e.target === el) open(el.getAttribute('data-no'));
});
/* ほかの機能が STEP 02 の一部を描き直しても、入口が消えないようにする */
(function(){
  var root = document.getElementById('diagOut');
  if(!root || !window.MutationObserver) return;
  var queued = false;
  new MutationObserver(function(){
    if(queued) return;
    queued = true;
    requestAnimationFrame(function(){ queued = false; decorate(); });
  }).observe(root, {childList:true, subtree:true});
})();

/* ══ 受け口 ══ */
GS.on('render:diag', decorate);
GS.on('pupil:open', function(no){ open(no); });
GS.on('analyzed', function(a){
  // 開いたまま診断し直されたら、同じ番号を描き直す（いなければ閉じる）
  if(!dlg || !dlg.open) return;
  var i = indexOfNo(a, curNo);
  if(i < 0) dlg.close(); else show(i);
});

})();
