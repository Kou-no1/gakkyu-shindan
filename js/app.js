/* ══════════════════════════════════════════════
   学級診断ノート — 画面と操作（app.js）
   計算は core.js（window.GSCore）。ここは描画・入力・画面遷移。
   機能を足すときは window.GS の受け口（末尾 13.）を使う。
   ══════════════════════════════════════════════ */
(function(){
'use strict';

var C = window.GSCore;
var ITEMS=C.ITEMS, DOMAINS=C.DOMAINS, REV_FROM=C.REV_FROM, REV_TO=C.REV_TO, SUBTOTAL_IDX=C.SUBTOTAL_IDX, GROUP_ORDER=C.GROUP_ORDER, GROUP_CLS=C.GROUP_CLS, GROUP_RANK=C.GROUP_RANK, compare=C.compare, esc=C.esc, mean=C.mean, sd=C.sd, r1=C.r1, nos=C.nos, toHalf=C.toHalf, stripSubtotals=C.stripSubtotals, resolveItems=C.resolveItems, parse=C.parse, scoreOne=C.scoreOne, classify=C.classify, isFlag=C.isFlag, analyze=C.analyze, detectConcerns=C.detectConcerns, PHASES=C.PHASES, ACTIONS=C.ACTIONS, EXERCISES=C.EXERCISES, stageLevel=C.stageLevel, prescribe=C.prescribe, buildPlan=C.buildPlan, buildPrompt=C.buildPrompt, makeSample=C.makeSample, PDF_TOL=C.PDF_TOL, PDF_GAP=C.PDF_GAP, pdfRows=C.pdfRows, joinFrags=C.joinFrags, pdfToTsv=C.pdfToTsv;
var bus = {};   // 受け口のイベント（13. を参照）

var state = { pupils:[], analysis:null, norms:{}, cuts:{a:19,h:11}, skipped:[] };

/* ══ ユーティリティ（画面用） ══ */
function $(s,r){ return (r||document).querySelector(s); }
function $$(s,r){ return Array.prototype.slice.call((r||document).querySelectorAll(s)); }

/* ══ 6. 画面の描画 ══ */
function dlt(v, revGood, unit){
  var s = (v>0?'+':'')+r1(v)+(unit||'');
  var cls = Math.abs(v)<0.05 ? 'flat' : ((revGood? v<0 : v>0) ? 'up' : 'down');
  return '<span class="delta '+cls+'">'+s+'</span>';
}
function renderCompare(a){
  var c=a.cmp, h=[];
  h.push('<div class="card"><h2><span class="k">前回との比較</span>効いたか、効かなかったか</h2>');
  h.push('<p class="hint">出席番号で'+c.pairs.length+'名を突き合わせました。'
    +(c.onlyCurr.length?'今回のみ在籍 '+c.onlyCurr.length+'名（番号'+nos(c.onlyCurr)+'）。':'')
    +(c.onlyPrev.length?'前回のみ在籍 '+c.onlyPrev.length+'名（番号'+nos(c.onlyPrev)+'）。':'')
    +'</p>');

  h.push('<div class="note">満足群 '+Math.round(c.prevSat*100)+'% → '+Math.round(c.currSat*100)+'%（'
    +dlt((c.currSat-c.prevSat)*100,false,'pt')+'）　／　不満足群 '+Math.round(c.prevUnsat*100)+'% → '
    +Math.round(c.currUnsat*100)+'%（'+dlt((c.currUnsat-c.prevUnsat)*100,true,'pt')+'）<br>'
    +(c.currUnsat<c.prevUnsat
      ? '不満足群が減りました。ただし満足群の割合は中核層の天井で頭打ちになるので、判断材料は下の移動表と、不満足群にとどまった児童の人数です。'
      : c.currUnsat>c.prevUnsat
        ? '不満足群が増えています。どの群からどこへ動いたかを下の表で確かめてください。'
        : '不満足群の割合は横ばいです。中身の入れ替わりがないかを下の表で確かめてください。')+'</div>');

  // 移動マトリクス
  h.push('<div class="divider"></div><h3>群の移動</h3><div class="scroll"><table class="mtx">'
    +'<caption>行＝前回の群、列＝今回の群。対角線は変わらなかった人数です。</caption><thead><tr><th>前回＼今回</th>'
    + GROUP_ORDER.map(function(g){ return '<th>'+g.replace('行為認知','')+'</th>'; }).join('')+'<th>計</th></tr></thead><tbody>');
  GROUP_ORDER.forEach(function(g){
    var row=0; GROUP_ORDER.forEach(function(k){ row+=c.mtx[g][k]; });
    h.push('<tr><th>'+g.replace('行為認知','')+'</th>');
    GROUP_ORDER.forEach(function(k){
      var v=c.mtx[g][k], cls = g===k?'diag':(GROUP_RANK[k]>GROUP_RANK[g]?'up':(GROUP_RANK[k]<GROUP_RANK[g]?'down':'diag'));
      h.push('<td class="'+(v?cls:'zero')+'">'+(v||'·')+'</td>');
    });
    h.push('<td class="diag">'+row+'</td></tr>');
  });
  h.push('</tbody></table></div>');
  h.push('<p class="hint" style="margin-top:8px">緑は良い方向、赤は悪い方向への移動です。'
    +(c.stayUnsat.length ? '不満足群にとどまったのは'+c.stayUnsat.length+'名（番号'+nos(c.stayUnsat.map(function(x){return x.b;}))+'）。ここが一番重い所見です。'
                         : '不満足群にとどまった児童はいません。')+'</p>');

  // 領域の変化
  h.push('<div class="divider"></div><h3>領域の変化</h3>');
  DOMAINS.forEach(function(d){
    h.push('<div class="dom"><span>'+d.name+'</span>'
      +'<span class="hint" style="font-size:12.5px">'+r1(a.means[d.key]-c.dDom[d.key])+' → '+r1(a.means[d.key])+'</span>'
      +'<span class="val">'+dlt(c.dDom[d.key], !!d.rev)+'</span></div>');
  });

  // 項目の変化
  var moved = c.dItem.filter(function(x){ return Math.abs(x.d)>=2; })
                     .sort(function(x,y){ return Math.abs(y.d)-Math.abs(x.d); });
  if(moved.length){
    h.push('<div class="divider"></div><h3>該当人数が2名以上動いた項目</h3><div class="scroll"><table><thead><tr>'
      +'<th class="n">項目</th><th>内容</th><th class="n">前回</th><th class="n">今回</th><th class="n">増減</th></tr></thead><tbody>');
    moved.forEach(function(x){
      h.push('<tr><td class="n">'+x.no+'</td><td>'+esc(x.text)+'</td><td class="n">'+x.prev+'</td><td class="n">'+x.curr+'</td>'
        +'<td class="n">'+dlt(x.d,true)+'</td></tr>');
    });
    h.push('</tbody></table></div><p class="hint" style="margin-top:8px">該当人数が減った項目は緑です。打った施策と対応しているかを確かめてください。</p>');
  }

  // 個人の動き
  h.push('<div class="movers">');
  h.push('<div><h4>良い方に動いた児童（'+c.up.length+'名）</h4>');
  if(!c.up.length) h.push('<p class="hint">該当なし。</p>');
  else { h.push('<ul>'); c.up.slice(0,12).forEach(function(x){
    h.push('<li data-no="'+esc(x.no)+'"><span class="chip">'+x.no+'</span>'+esc(x.name||'')+' — '+esc(x.gainText)+'</li>'); }); h.push('</ul>'); }
  h.push('</div>');
  h.push('<div><h4>悪い方に動いた児童（'+c.down.length+'名）</h4>');
  if(!c.down.length) h.push('<p class="hint">該当なし。</p>');
  else { h.push('<ul>'); c.down.slice(0,12).forEach(function(x){
    h.push('<li data-no="'+esc(x.no)+'"><span class="chip g4">'+x.no+'</span>'+esc(x.name||'')+' — '+esc(x.lossText)+'</li>'); }); h.push('</ul>'); }
  h.push('</div></div>');

  h.push('<p class="hint" style="margin-top:12px">見るべき順序は、①不満足群にとどまった児童 ②悪い方に動いた児童 ③該当人数が増えた項目、です。'
    +'良くなった数字は報告用には要りますが、次に打つ手はこの3つからしか出てきません。</p>');
  h.push('</div>');
  return h.join('');
}

/* 手順ナビの下に出す「至急」の件数。STEP 02 を開いたとき、最初に目に入る。所見の欄（#concerns）へ移れる */
function renderDiagAlert(a){
  var box=$('#diagAlert'); if(!box) return;
  var by={3:[],2:[],1:[]};
  (a.concerns||[]).forEach(function(c){ if(by[c.lv]) by[c.lv].push(c.p); });
  var n3=by[3].length, h=[];
  h.push('<span class="al-n'+(n3?' hot':'')+'"><span class="al-l">至急</span> <b class="num">'+n3+'</b><span class="al-u">名</span></span>');
  h.push('<span class="al-t">'+(n3
    ? '番号 '+esc(nos(by[3]))+'。まずここから確かめてください。'
    : '至急の所見はありません。')+'</span>');
  h.push('<span class="al-sub">要確認 <b class="num">'+by[2].length+'</b>名／気に留める <b class="num">'+by[1].length+'</b>名</span>');
  h.push('<button type="button" class="btn sm" data-jump="concerns">所見の欄へ</button>');
  box.innerHTML = h.join('');
  box.setAttribute('role','group'); box.setAttribute('aria-label','所見の件数');
}
function jumpConcerns(){
  var card=$('#concerns'), hd=$('#concernsH'); if(!card) return;
  card.scrollIntoView({behavior:reducedMotion()?'auto':'smooth', block:'start'});
  if(hd) hd.focus({preventScroll:true});
}
function reducedMotion(){ return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
function renderDiag(a){ renderDiagBody(a); emit('render:diag', a); }
function renderDiagBody(a){
  var h=[];
  if(a.cmp) h.push(renderCompare(a));
  h.push('<div class="card"><h2><span class="k">STEP 02</span>学級の状態</h2>');
  h.push('<p class="hint">対象 '+a.n+'名。'+(a.anyEstimated?'4群は入力された基準（承認≧'+a.cuts.a+'／被侵害≦'+a.cuts.h+'）で推定しています。':'4群は帳票の判定をそのまま使っています。')+'</p>');

  // 発達段階
  h.push('<div class="note"><b style="font-weight:400">推定される集団の段階 — '+esc(a.stage)+'</b><br>'+esc(a.stageWhy)+'</div>');

  // 4群
  h.push('<div class="divider"></div><h3>4群の分布</h3><div class="stack">');
  GROUP_ORDER.forEach(function(g,i){
    var c=(a.groups[g]||[]).length; if(!c) return;
    h.push('<span class="s'+(i+1)+'" style="width:'+(c/a.n*100)+'%" title="'+g+' '+c+'名">'+(c/a.n>=0.09?c:'')+'</span>');
  });
  h.push('</div><div class="row" style="margin-top:9px;font-size:12.5px">');
  GROUP_ORDER.forEach(function(g){
    var l=a.groups[g]||[];
    h.push('<span><span class="chip '+GROUP_CLS[g]+'">'+g+'</span><span class="num">'+l.length+'名 ('+Math.round(l.length/a.n*100)+'%)</span></span>');
  });
  h.push('</div>');
  h.push('<p class="hint" style="margin-top:10px">満足群'+Math.round(a.satRate*100)+'%、不満足群'+Math.round(a.unsatRate*100)+'%。'
    +(a.unsatRate>=0.15?'不満足群が15%を超えています。学級平均が良好でも、この層には届いていません。':'不満足群は抑えられています。')+'</p>');

  // 領域
  h.push('<div class="divider"></div><h3>8領域の学級平均（縦線は全国平均）</h3>');
  DOMAINS.forEach(function(d){
    var v=a.means[d.key], nrm=a.norms[d.key], pct=v/d.max*100, npct=nrm/d.max*100;
    var good = d.rev ? v<=nrm : v>=nrm;
    h.push('<div class="dom"><span>'+d.name+'</span>'
      +'<span class="track"><i class="fill'+(d.rev?' rev':'')+'" style="width:'+Math.min(100,pct)+'%;display:block"></i>'
      +'<i class="norm" style="left:'+Math.min(100,npct)+'%;display:block"></i></span>'
      +'<span class="val">'+r1(v)+' <i>／'+r1(nrm)+'</i></span></div>');
  });
  h.push('<p class="hint" style="margin-top:8px">被侵害得点とネットいじめは、低いほうが良好です。'
    +'配慮のスキル '+r1(a.means.care)+'点（ばらつき±'+r1(a.sds.care)+'）に対し、関わりのスキルは '+r1(a.means.rel)+'点（ばらつき±'+r1(a.sds.rel)+'）。'
    +(a.sds.rel>a.sds.care+1.2
      ? '関わりのばらつきが大きく、規範は共有できているのに「言い出せる子」が限られています。自治のボトルネックはここです。'
      : 'ばらつきは同程度です。')+'</p>');
  h.push('</div>');

  // 項目別
  var sorted = a.flags.slice().filter(function(f){ return f.count>0; }).sort(function(x,y){ return y.count-x.count || x.no-y.no; });
  h.push('<div class="card"><h3>該当者が多い項目</h3><p class="hint">肯定項目は2点以下、被侵害・ネットいじめの項目は3点以上を「該当」として数えています。</p><div style="margin-top:12px">');
  if(!sorted.length) h.push('<p class="hint">該当する項目はありません。</p>');
  sorted.slice(0,18).forEach(function(f){
    var rate=f.count/a.n, cls = rate>=0.25?'hi':(rate>=0.12?'mid':'');
    h.push('<div class="flagrow" data-item="'+f.no+'"><span class="fn">'+f.no+'</span><span>'+esc(f.text)+'</span>'
      +'<span class="fb"><i class="'+cls+'" style="width:'+Math.min(100,rate*100/0.4*1)+'%"></i></span>'
      +'<span class="fc">'+f.count+'</span></div>');
  });
  h.push('</div><p class="hint" style="margin-top:10px">数字は該当した人数（全'+a.n+'名中）。'
    +(sorted[0] ? '最も多いのは項目'+sorted[0].no+'「'+esc(sorted[0].text)+'」で'+sorted[0].count+'名です。' : '')+'</p></div>');

  // 個別
  h.push('<div class="card" id="concerns"><h3 id="concernsH" tabindex="-1">目を配りたい児童</h3>');
  if(!a.concerns.length){ h.push('<p class="hint">機械的な基準では、特に所見のつく児童はいませんでした。</p>'); }
  else {
    var lvName={3:'至急',2:'要確認',1:'気に留める'}, lvCls={3:'g4',2:'g2',1:'g1'};
    var cnt={3:0,2:0,1:0}; a.concerns.forEach(function(c){ cnt[c.lv]++; });
    h.push('<p class="hint">重い順に並べています。至急 '+cnt[3]+'名／要確認 '+cnt[2]+'名／気に留める '+cnt[1]+'名。'
      +'氏名はこの画面にだけ表示され、STEP 04 の相談文には出席番号しか入りません。</p><div style="margin-top:12px">');
    a.concerns.forEach(function(c){
      h.push('<div class="pupil lv'+c.lv+'" data-no="'+esc(c.p.no)+'"><div class="pupil-h">'
        +'<span class="no">'+c.p.no+'</span>'
        +(c.p.name?'<span class="nm">'+esc(c.p.name)+'</span>':'')
        +'<span class="chip '+lvCls[c.lv]+'">'+lvName[c.lv]+'</span>'
        +'<span class="chip '+(GROUP_CLS[c.p.group]||'')+'">'+c.p.group+'</span>'
        +'<span class="chip">承認 '+c.p.s.appr+'</span><span class="chip">被侵害 '+c.p.s.harm+'</span>'
        +'<span class="chip">意欲 '+c.p.s.will+'/36</span><span class="chip">配慮 '+c.p.s.care+'</span><span class="chip">関わり '+c.p.s.rel+'</span>'
        +'</div><ul>');
      c.findings.forEach(function(f){ h.push('<li>'+esc(f.t)+'</li>'); });
      h.push('</ul></div>');
    });
    h.push('</div>');
  }
  h.push('</div>');

  // 一覧
  h.push('<div class="card"><h3>全員の得点</h3>'
    +'<div class="row noprint" style="margin-bottom:12px">'
    +'<button type="button" class="btn ghost sm" id="expNo">番号だけで書き出す（共有用）</button>'
    +'<button type="button" class="btn ghost sm" id="expName">氏名つきで書き出す（校内用）</button>'
    +'<span class="hint">TSV形式。この端末に保存するだけで、送信は行いません。</span></div>'
    +'<div class="scroll"><table><thead><tr>'
    +'<th class="n">番号</th><th>氏名</th><th>4群</th>'
    + DOMAINS.map(function(d){ return '<th class="n">'+d.name.replace('のスキル','').replace('得点','')+'</th>'; }).join('')
    +'<th class="n">意欲計</th></tr></thead><tbody>');
  a.pupils.forEach(function(p){
    h.push('<tr data-no="'+esc(p.no)+'"><td class="n">'+p.no+'</td><td>'+esc(p.name||'—')+'</td>'
      +'<td><span class="chip '+(GROUP_CLS[p.group]||'')+'">'+p.group.replace('行為認知','')+'</span></td>'
      + DOMAINS.map(function(d){ return '<td class="n">'+p.s[d.key]+'</td>'; }).join('')
      +'<td class="n">'+p.s.will+'</td></tr>');
  });
  h.push('</tbody></table></div></div>');

  $('#diagOut').innerHTML = h.join('');
  renderDiagAlert(a);
  var e1=$('#expNo'), e2=$('#expName');
  if(e1) e1.addEventListener('click', function(){ exportTsv(false); });
  if(e2) e2.addEventListener('click', function(){ exportTsv(true); });
}

function renderRx(a){
  var rx = prescribe(a), h=[];
  h.push('<div class="card ex-rx"><h2><span class="k">処方</span>この学級で使えるエクササイズ</h2>');
  h.push('<p class="hint">構成的グループエンカウンター（SGE）・ソーシャルスキルトレーニング（SST）・協同課題から、'
    +'該当のあった項目に対応するものを選んでいます。並び順は該当人数の多さです。</p>');

  h.push('<div class="note'+(rx.hard?' alert':'')+'">'
    +'この学級の段階は<b style="font-weight:400">'+esc(a.stage)+'</b>、自己開示の上限は<b style="font-weight:400">レベル'+rx.maxOpen+'</b>としました。<br>'
    +(rx.reasons.length ? '判断の根拠：'+esc(rx.reasons.join('。'))+'。<br>' : '')
    +(rx.hard
      ? 'この状態で深い自己開示を求めると、傷つき体験がその場で再現されます。自己開示のない協同課題と、行動の型を教えるSSTから始めてください。'
      : rx.soft
        ? '自己開示をともなうエクササイズも実施できますが、組み合わせは必ず教師が決めてください。下で「慎重に」と付いたものは、被害を訴えている児童と加害の可能性がある児童を同じ組にしないことが前提です。'
        : '自己開示をともなうエクササイズにも耐えられる状態です。ただし段階を飛ばさず、協同課題からリレーション形成へ順に進めてください。')
    +'</div>');

  if(rx.held.length){
    h.push('<div class="ex-held"><p class="hint"><b class="ex-held-k">今は見送るもの</b>　項目としては該当しますが、この学級の今の状態には合いません。'
      +'段階が上がり、被侵害得点と不満足群が下がってから検討してください。</p><ul class="ex-held-l">');
    rx.held.forEach(function(r){
      var why=[];
      if(r.block && r.block.stage) why.push(C.STAGE_LABEL[r.x.stage]+'から（この学級は'+C.STAGE_LABEL[rx.lv]+'）');
      if(r.block && r.block.open) why.push('自己開示がレベル'+r.x.open+'（上限はレベル'+rx.maxOpen+'）');
      h.push('<li>'+esc(r.x.name)+'<span class="ex-why">　'+esc(why.join('、'))+'</span></li>');
    });
    h.push('</ul></div>');
  }

  if(!rx.fit.length){
    h.push('<p class="hint">該当項目に対応するエクササイズはありませんでした。</p></div>');
    return h.join('');
  }

  h.push('<div class="divider"></div>');
  h.push(exProgramHTML(a, rx));
  h.push('<div class="divider"></div>');
  h.push(exFilterHTML(rx));
  // 処方されたものを全部描き、絞り込みは hidden の切り替えだけで行う（exApply）
  var vis = exVisibility(rx.fit.map(function(r){ return r.x; }));
  h.push('<div class="ex-list">');
  rx.fit.forEach(function(r){ h.push(exCardHTML(a, r, !!vis.show[r.x.id])); });
  h.push('</div>');
  h.push('<p class="hint ex-none"'+(vis.match?' hidden':'')+'>この条件に合うエクササイズはありません。条件をゆるめてください。</p>');
  h.push('<button type="button" class="btn ghost sm ex-more noprint" data-ex-more aria-expanded="'+exView.more+'"'
    +(vis.rest?'':' hidden')+'>'+exMoreLabel(vis)+'</button>');

  h.push('<div class="divider"></div><h3>実施するときの約束</h3>'
    +'<ol style="font-size:13.5px;color:var(--ink-2)">'
    +'<li>SGEはエクササイズ本体ではなく、そのあとのシェアリングが目的です。時間が足りないときは、エクササイズを短くしてシェアリングを残してください。順序を逆にすると「楽しかった」で終わり、行動は変わりません。</li>'
    +'<li>「パスしてよい」を毎回、始める前に言葉にしてください。一度でも強制すると、次から本音が出なくなります。</li>'
    +'<li>ペアや班の組み合わせは教師が決めてください。自由に選ばせた瞬間、いつもの関係がそのままなぞられ、エクササイズの意味が消えます。</li>'
    +'<li>SSTは〈教示 → モデル → 練習 → 返し → 定着〉の5つで1セットです。練習だけをやっても定着しません。とくに最後の「定着」——掲示して、使えた場面を報告させるところまでを1回とみなしてください。</li>'
    +'<li>SSTのフィードバックでは、直すところを言わせないでください。よかった点だけを具体的に言わせます。修正は教師が個別に行います。</li>'
    +'<li>1回で変わることを期待しないでください。同じスキルを、場面を変えて3回はやります。1回で終わったものは、やらなかったのとほぼ同じです。</li>'
    +'</ol></div>');
  return h.join('');
}

/* ── エクササイズ（renderRx の補助）─────────────────
   カード・指導案の印刷。学級の情報は人数だけを使い、氏名・出席番号は印刷しない。
   ボタンは #planOut に1つだけ付けた受け口（exBind）で受ける。描き直しても付け直さなくてよい。 ── */
var EX_TYPE_CLS  = {'SGE':'g3','SST':'g1','協同課題':'g2'};
var EX_TYPE_FULL = {'SGE':'構成的グループエンカウンター（SGE）','SST':'ソーシャルスキルトレーニング（SST）','協同課題':'協同課題'};

function exNetHit(a, x){
  return (x.targets.indexOf(22)>=0 || x.targets.indexOf(23)>=0) && (a.fc(22)+a.fc(23))>0;
}
/* 絞り込みの状態。このページの変数だけに持ち、保存しない */
var EX_FIRST = 8;
var EX_FILTER_TYPES = [['','すべて'],['SGE','SGE'],['SST','SST'],['協同課題','協同課題']];
var EX_FILTER_TIMES = [[0,'指定なし'],[10,'10分以内'],[15,'15分以内'],[20,'20分以内'],[30,'30分以内']];
var exView = {type:'', max:0, more:false};

function exMatch(x){ return (!exView.type || x.type===exView.type) && (!exView.max || x.min<=exView.max); }
function exVisibility(list){
  var show={}, match=0;
  list.forEach(function(x){ if(!exMatch(x)) return; match++; if(exView.more || match<=EX_FIRST) show[x.id]=true; });
  return {show:show, match:match, total:list.length, rest:Math.max(0, match-EX_FIRST)};
}
function exStatus(v){
  return '処方 '+v.total+'件のうち、条件に合うもの '+v.match+'件'+(v.rest && !exView.more ? '（上位'+EX_FIRST+'件を表示）' : '');
}
function exMoreLabel(v){ return exView.more ? '上位'+EX_FIRST+'件だけにする' : '残り'+v.rest+'件も表示する'; }

function exFilterHTML(rx){
  var cnt={}, v=exVisibility(rx.fit.map(function(r){ return r.x; })), h=['<div class="ex-filter noprint">'];
  rx.fit.forEach(function(r){ cnt[r.x.type]=(cnt[r.x.type]||0)+1; });
  h.push('<div class="ex-fgroup" role="group" aria-label="種類で絞り込む"><span class="ex-flabel" aria-hidden="true">種類</span>');
  EX_FILTER_TYPES.forEach(function(t){
    h.push('<button type="button" class="ex-fbtn" data-ex-type="'+t[0]+'" aria-pressed="'+(exView.type===t[0])+'">'
      +t[1]+'<span class="ex-fn">'+(t[0] ? (cnt[t[0]]||0) : rx.fit.length)+'</span></button>');
  });
  h.push('</div><div class="ex-fgroup" role="group" aria-label="時間で絞り込む"><span class="ex-flabel" aria-hidden="true">時間</span>');
  EX_FILTER_TIMES.forEach(function(t){
    h.push('<button type="button" class="ex-fbtn" data-ex-max="'+t[0]+'" aria-pressed="'+(exView.max===t[0])+'">'+t[1]+'</button>');
  });
  h.push('</div><p class="ex-fcount hint" role="status" aria-live="polite">'+exStatus(v)+'</p></div>');
  return h.join('');
}
/* 絞り込みを画面に当てる（カードは描き直さない。差し込まれたリンクやチェックを残すため） */
function exApply(box){
  var cards = $$('.ex-list > .act[data-ex]', box);
  var v = exVisibility(cards.map(function(el){ return C.exById(el.getAttribute('data-ex')); }).filter(Boolean));
  cards.forEach(function(el){ el.hidden = !v.show[el.getAttribute('data-ex')]; });
  $$('[data-ex-type]', box).forEach(function(b){ b.setAttribute('aria-pressed', String(b.getAttribute('data-ex-type')===exView.type)); });
  $$('[data-ex-max]', box).forEach(function(b){ b.setAttribute('aria-pressed', String(+b.getAttribute('data-ex-max')===exView.max)); });
  var st=$('.ex-fcount', box), none=$('.ex-none', box), more=$('.ex-more', box);
  if(st) st.textContent = exStatus(v);
  if(none) none.hidden = v.match>0;
  if(more){ more.hidden = !v.rest; more.textContent = exMoreLabel(v); more.setAttribute('aria-expanded', String(exView.more)); }
}
/* 実施プログラムの名前から、そのカードへ移る（絞り込みで隠れていたら解く） */
function exJump(box, id){
  if(!/^[xy]\d+$/.test(id||'')) return;
  var el = $('.ex-list > .act[data-ex="'+id+'"]', box);
  if(!el) return;
  if(el.hidden){ exView.type=''; exView.max=0; exView.more=true; exApply(box); }
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.classList.remove('ex-flash'); void el.offsetWidth; el.classList.add('ex-flash');
  el.scrollIntoView({block:'center', behavior: reduce ? 'auto' : 'smooth'});
  var cb = el.querySelector('input[type=checkbox]');
  if(cb) cb.focus({preventScroll:true});
}

/* 6週間の実施プログラム（core の buildProgram の結果を並べる） */
function exProgramHTML(a, rx){
  var P = C.buildProgram(a, rx), h=[];
  if(!P.weeks.length) return '';
  h.push('<div class="ex-prog"><h3>6週間の実施プログラム（案）</h3>');
  h.push('<p class="hint">処方されたものだけで組んでいます。順番は〈協同課題・SST → 浅いSGE → 中程度のSGE〉。'
    +'SSTは同じものを、場面を変えて3回行います。週2回（学級活動1回と、朝の会などの短い時間1回）が目安です。'
    +'行事で詰まる週は、順番を入れ替えずに後ろへずらしてください。名前を押すと、下の説明に移ります。</p>');
  if(P.safetyFirst) h.push('<p class="ex-pre">この学級には、担任一人の工夫の範囲を超える水準の回答があります。このプログラムは、実行策の PHASE 0「安全を確保する」が動き出してから始めてください。</p>');
  h.push('<ol class="ex-weeks">');
  P.weeks.forEach(function(w){
    h.push('<li class="ex-week ex-t'+w.tier+'"><div class="ex-wh"><span class="ex-wn">'+w.no+'週目</span>'
      +'<span class="ex-wt">'+esc(w.theme)+'</span></div><ul class="ex-wi">');
    w.items.forEach(function(it){
      var note = it.kind==='sst' ? it.nth+'回目：'+it.scene
               : it.kind==='repeat' ? '班の組み合わせを替えて、もう一度（約'+it.min+'分）'
               : '約'+it.min+'分';
      h.push('<li><span class="chip '+(EX_TYPE_CLS[it.type]||'')+'">'+esc(it.type)+'</span>'
        +'<button type="button" class="ex-jump" data-ex-jump="'+esc(it.id)+'">'+esc(it.name)+'</button>'
        +(it.careful?'<span class="chip g4">慎重に</span>':'')
        +'<span class="ex-wm">'+esc(note)+'</span></li>');
    });
    h.push('</ul></li>');
  });
  h.push('</ol>');
  if(P.deepHeld) h.push('<p class="hint ex-prog-note">中程度の自己開示をともなうSGEは入れていません（この学級の自己開示の上限はレベル'+rx.maxOpen+'）。'
    +'次回の調査で被侵害得点と不満足群が下がってから検討してください。</p>');
  h.push('</div>');
  return h.join('');
}

function exCardHTML(a, r, show){
  var x=r.x, h=[];
  h.push('<div class="act" data-ex="'+x.id+'" id="ex-'+x.id+'"'+(show===false?' hidden':'')+'><div class="act-h"><input type="checkbox" id="rx_'+x.id+'">'
    +'<label class="at" for="rx_'+x.id+'"><span class="chip '+(EX_TYPE_CLS[x.type]||'')+'">'+x.type+'</span>'
    +esc(x.name)+'<span class="chip">約'+x.min+'分</span>'
    +(r.careful?'<span class="chip g4">慎重に</span>':'')+'</label></div>');
  h.push('<p class="why">'+esc(x.aim)+'</p>');
  if(x.skill) h.push('<p class="tg"><b>身につけるスキル</b>'+esc(x.skill)+'</p>');
  h.push('<p class="tg" style="margin-bottom:8px"><b>対応する項目</b>'
    + r.hit.map(function(i){ return '<span class="chip">'+i+'（'+a.fc(i)+'名）</span>'; }).join('')
    + '<span class="ex-meta">'+esc(x.form||'')+'／自己開示 '+esc(C.OPEN_LABEL[x.open]||'')+'</span></p>');
  h.push('<ol>');
  x.steps.forEach(function(s){ h.push('<li>'+esc(s)+'</li>'); });
  h.push('</ol>');
  if(x.share && x.share.length){
    h.push('<p class="tg"><b>'+(x.type==='SST'?'ふりかえりの問い':'シェアリングの問い')+'</b></p><ol style="margin-top:2px">');
    x.share.forEach(function(s){ h.push('<li>'+esc(s)+'</li>'); });
    h.push('</ol>');
  }
  h.push('<p class="tg" style="color:var(--alert)"><b style="color:var(--ink-3)">注意</b>'+esc(x.caution)+'</p>');
  if(exNetHit(a, x)) h.push('<p class="ex-pre">この学級では項目22・23（ネットいじめ）に該当があります。先に実行策の「校内のいじめ対策組織に今日中に上げる」を進め、事実の確認と対応が済んでから、架空の場面で行ってください。</p>');
  h.push('<div class="ex-tools noprint"><button type="button" class="btn ghost sm" data-ex-print="'+x.id+'">指導案を印刷</button>'
    +'<span class="hint">A4で1〜2枚。氏名・出席番号は入りません。</span></div>');
  h.push('</div>');
  return h.join('');
}

/* 指導案の印刷用HTML（core の lessonPlan の中身を表にする） */
function exPlanHTML(p){
  var E=esc, h=[], OL=C.OPEN_LABEL;
  h.push('<article class="ex-lp" lang="ja">');
  h.push('<header class="ex-lp-h"><p class="ex-lp-k">学級活動　指導案　／　'+E(EX_TYPE_FULL[p.type]||p.type)+'</p>'
    +'<h1>題材名　'+E(p.name)+'</h1>'
    +'<table class="ex-lp-fill"><tr><th>日時</th><td>　　月　　日（　）　第　　校時</td>'
    +'<th>学級</th><td>第　　学年　　組</td><th>指導者</th><td></td></tr></table></header>');

  h.push('<section><h2>1　本時のねらい</h2>');
  if(p.skill) h.push('<p class="ex-lp-goal">'+E(p.skill)+'ことができるようにする。</p>');
  h.push('<p>'+E(p.aim)+'</p>');
  h.push('<p class="ex-lp-meta">時間　約'+p.total+'分　／　形態　'+E(p.form||'—')+'　／　自己開示　レベル'+p.open+'（'+E(OL[p.open])+'）</p></section>');

  h.push('<section><h2>2　この学級での根拠（Q-U）</h2>');
  h.push('<p>回答'+p.n+'名。推定される集団の段階は「'+E(p.stage)+'」、自己開示の上限はレベル'+p.maxOpen+'（'+E(OL[p.maxOpen])+'）です。</p>');
  if(p.evidence.length){
    h.push('<table class="ex-lp-ev"><thead><tr><th class="n">項目</th><th>質問の内容</th><th>領域</th><th class="n">該当</th></tr></thead><tbody>');
    p.evidence.forEach(function(e){
      h.push('<tr><td class="n">'+e.no+'</td><td>'+E(e.text)+'</td><td>'+E(e.domain)+'</td><td class="n">'+e.count+'名</td></tr>');
    });
    h.push('</tbody></table>');
  } else {
    h.push('<p>この学級では、対応する項目に該当はありません（予防として行います）。</p>');
  }
  h.push('<p class="ex-lp-note">関係する領域の学級平均（全国平均）：'
    + p.domains.map(function(d){ return E(d.name)+' '+d.mean+'点（'+d.norm+'）'+(d.rev?'※低いほど良好':''); }).join('、')
    + '。該当は、肯定の項目では2点以下、被侵害・ネットいじめの項目では3点以上と答えた人数です。氏名・出席番号は載せていません。</p></section>');

  h.push('<section><h2>3　準備物</h2><p>'+p.prep.map(function(s){ return E(s); }).join('　／　')+'</p></section>');

  h.push('<section><h2>4　展開（約'+p.total+'分）</h2><table class="ex-lp-flow">'
    +'<colgroup><col class="c-ph"><col class="c-t"><col class="c-act"><col class="c-tch"><col class="c-re"></colgroup>'
    +'<thead><tr><th>段階</th><th>時間</th><th>主な学習活動</th><th>教師の働きかけと留意点</th><th>予想される児童の反応</th></tr></thead><tbody>');
  var groups=[], no=0;
  p.rows.forEach(function(r){
    var g=groups[groups.length-1];
    if(!g || g.phase!==r.phase){ g={phase:r.phase, rows:[]}; groups.push(g); }
    g.rows.push(r);
  });
  groups.forEach(function(g){
    var gmin = g.rows.reduce(function(s,r){ return s+r.min; }, 0);
    var inLesson = g.phase!=='事前' && g.phase!=='事後';
    g.rows.forEach(function(r,i){
      h.push('<tr>');
      if(i===0) h.push('<th scope="rowgroup" rowspan="'+g.rows.length+'" class="ex-lp-ph">'+E(g.phase)+(gmin?'<span>'+gmin+'分</span>':'')+'</th>');
      h.push('<td class="ex-lp-t">'+(r.min?r.min+'分':'')+'</td><td>'
        +(r.label?'<span class="ex-lp-tag">'+E(r.label)+'</span>':'')
        +(inLesson && r.act?'<span class="ex-lp-no">'+(++no)+'</span>':'')+E(r.act)+'</td>'
        +'<td>'+E(r.tch)+'</td><td>'+E(r.re)+'</td></tr>');
    });
  });
  h.push('</tbody></table></section>');

  h.push('<section><h2>5　'+E(p.shareLabel==='ふりかえりの問い'?'シェアリングの問い（ふりかえり）':'シェアリングの問い')+'</h2><ol>'
    + p.share.map(function(s){ return '<li>'+E(s)+'</li>'; }).join('')+'</ol></section>');
  h.push('<section><h2>6　評価の観点</h2><ul>'+p.evals.map(function(s){ return '<li>'+E(s)+'</li>'; }).join('')+'</ul></section>');
  h.push('<section><h2>7　自己開示の上限と注意</h2><ul>'+p.safety.map(function(s){ return '<li>'+E(s)+'</li>'; }).join('')+'</ul></section>');
  if(p.portal.length) h.push('<p class="ex-lp-ref">参考：学級づくり実践ナビ（manabitane.jp/activity-portal）のカード '+p.portal.map(function(s){ return E(s); }).join('・')+'</p>');
  // footer 要素は app.css の印刷用ルールで隠れるので p にする
  h.push('<p class="ex-lp-f">学級診断ノートで作成。Q-Uの集計（項目ごとの該当人数と領域の平均）から組み立てたもので、氏名・出席番号は含みません。Q-Uは河村茂雄氏が開発し図書文化社が発行する検査、WEBQUは株式会社WEBQU教育サポートのサービスです。本ツールはこれらとは別の非公式の道具で、質問項目の文言は収録していません。</p>');
  h.push('</article>');
  return h.join('');
}
function exPrint(id){
  var a = state.analysis, p = a ? C.lessonPlan(a, id) : null;
  if(!p) return;
  var print = (window.GS && window.GS.printHTML) || printHTML;
  print(exPlanHTML(p), '学級活動指導案_'+p.name);
}

/* #planOut に受け口を1つだけ付ける（中身を描き直しても付け直さない） */
(function exBind(){
  var root = $('#planOut');
  if(!root) return;
  root.addEventListener('click', function(e){
    var t = e.target && e.target.closest
      ? e.target.closest('[data-ex-print],[data-ex-type],[data-ex-max],[data-ex-more],[data-ex-jump]') : null;
    if(!t || !root.contains(t)) return;
    var box = t.closest('.ex-rx') || root;
    if(t.hasAttribute('data-ex-print')) exPrint(t.getAttribute('data-ex-print'));
    else if(t.hasAttribute('data-ex-type')){ exView.type=t.getAttribute('data-ex-type'); exView.more=false; exApply(box); }
    else if(t.hasAttribute('data-ex-max')){ exView.max=+t.getAttribute('data-ex-max')||0; exView.more=false; exApply(box); }
    else if(t.hasAttribute('data-ex-more')) { exView.more=!exView.more; exApply(box); }
    else if(t.hasAttribute('data-ex-jump')) exJump(box, t.getAttribute('data-ex-jump'));
  });
})();

function renderPlan(a){ renderPlanBody(a); emit('render:plan', a); }
function renderPlanBody(a){
  var plan = buildPlan(a), h=[];
  h.push('<div class="card"><h2><span class="k">STEP 03</span>実行策</h2>'
    +'<p class="hint">診断結果から自動で組み立てた案です。順序は〈安全 → 承認 → 自治〉。この順を飛ばして自治を先に始めると、決定権を持つ中核層が強くなり、周辺との差が開きます。チェックは印刷用で、保存はされません。</p>'
    +'<div class="row noprint" style="margin-top:14px"><button type="button" class="btn ghost sm" onclick="window.print()">印刷する</button></div></div>');

  plan.forEach(function(g){
    h.push('<div class="card phase"><div class="phase-h"><span class="pn">PHASE '+g.phase.id+'</span>'
      +'<h3 class="pt">'+g.phase.name+'</h3><span class="pw">'+g.phase.when+'</span></div>');
    g.items.forEach(function(it){
      h.push('<div class="act" data-act="'+it.id+'"><div class="act-h"><input type="checkbox" id="'+it.id+'"><label class="at" for="'+it.id+'">'+esc(it.t)+'</label></div>');
      h.push('<p class="why">'+esc(it.why)+'</p><ol>');
      it.steps.forEach(function(s){ h.push('<li>'+esc(s)+'</li>'); });
      h.push('</ol>');
      if(it.target && it.target.length){
        h.push('<p class="tg"><b>'+it.targetLabel+'</b>'
          + it.target.map(function(p){ return '<span class="chip">'+p.no+(p.name?' '+esc(p.name):'')+'</span>'; }).join('')+'</p>');
      }
      h.push('</div>');
    });
    h.push('</div>');
  });

  h.push(renderRx(a));

  h.push('<div class="card"><h3>効果の測り方</h3>'    +'<p class="hint">次のアンケートまで待たないでください。2週間ごとに、記名で3問だけ聞きます。</p>'
    +'<ol style="font-size:14px;color:var(--ink-2)"><li>今週、休み時間に一人だった日はある？</li>'
    +'<li>今週、「やめて」と言えなかったことはある？</li><li>今週、自分から誘った？</li></ol>'
    +'<p class="hint" style="margin-top:10px">次回の目標は、不満足群 '+(a.groups['不満足群']||[]).length+'名 → '+Math.max(0,Math.floor((a.groups['不満足群']||[]).length/2))+'名以下、'
    +'該当者が最多の項目 '+(a.flags.slice().sort(function(x,y){return y.count-x.count;})[0]||{count:0}).count+'名 → 半減、'
    +'関わりのスキルの最低値 '+Math.min.apply(null,a.pupils.map(function(p){return p.s.rel;}))+'点 → +6点。</p>'
    +'<p class="hint">満足群の割合は追わないでください。中核層はすでに天井近くにいるので、そこを見ても数字は動きません。周辺の層の指標だけを見る——それがこの学級の指標です。</p></div>');

  $('#planOut').innerHTML = h.join('');
}

/* ══ 7. 匿名の相談文 ══
   選択・補足・本文は、このページの変数 pr だけで覚える（保存しない）。描き直し（render:prompt）でも引き継ぐ。
   補足欄は作る前に、本文はコピー・保存の前に、匿名化チェック（core.js の scanPII）にかける。
   利用者由来の文字（補足・本文・氏名）は innerHTML に入れるとき必ず esc() を通す。 */
var PR_KIND = {name:'名簿の氏名', person:'人名らしき書き方', school:'学校名らしき文字列', place:'自治体名と学校',
               room:'学級名らしき文字列', phone:'電話番号らしき文字列', mail:'メールアドレスらしき文字列', number:'出席番号'};
var pr = { a:null, tokens:null, tpl:'plan', scope:'focus', withAsk:true, withItems:true, useActs:true,
           exercise:'', audience:'grade', roundSmall:true, pupil:'', withRaw:false,
           extra:'', body:'', made:'', madeKey:'', copied:false, ignore:{}, okKeys:{}, extraHits:[], bodyHits:[], timer:{} };
var PR_LONG = 8000, PR_VLONG = 12000;     // 本文の文字数の目安（これを超えると減らし方を示す）

function prTokens(a){
  if(!pr.tokens || pr.tokens.a!==a){
    var cur = (state.analysis===a && state.pupils.length) ? state.pupils : a.pupils;
    pr.tokens = {a:a, list:C.nameTokens(cur, state.prev ? state.prev.pupils : [])};
  }
  return pr.tokens.list;
}
function prTpl(a){                    // 2回比較でないとき⑥は使えない
  var ok = C.PROMPT_TEMPLATES.some(function(t){ return t.id===pr.tpl && (!t.needCmp || (a && a.cmp)); });
  return ok ? pr.tpl : 'plan';
}
function prOpt(){ return { noNumbers: prTpl(pr.a)==='parents' }; }      // ④は出席番号も当てる
function prScan(a, text){ return C.groupPII(C.scanPII(text, {tokens:prTokens(a), ignore:pr.ignore, noNumbers:!!prOpt().noNumbers})); }
function prFixes(g){ return C.piiFixes(g.hit, prOpt()); }
function prKey(g){ return g.kind+'\u0000'+g.key; }
function prLater(k, fn){ clearTimeout(pr.timer[k]); pr.timer[k]=setTimeout(fn, 180); }

function prHitsHTML(groups, where){
  var h=['<p class="pr-scan-h"><b>'+(where==='extra'?'補足':'本文')+'に、氏名・学校名などらしき文字列が'+groups.length+'件ある。</b>'
    +(where==='extra' ? '置き換えるか削除してから相談文を作る。氏名などでなければ「このまま使う」。'
                      : '直すか、下で確かめるまで、コピーも保存もできない。')+'</p><ul class="pr-hits">'];
  groups.forEach(function(g,i){
    var t='「'+g.text+'」';
    h.push('<li class="pr-hit"><span class="pr-kind">'+PR_KIND[g.kind]+'</span><mark class="pr-mark">'+esc(g.text)+'</mark>'
      +(g.spans.length>1?'<span class="pr-n">'+g.spans.length+'か所</span>':'')+'<span class="pr-acts">'
      + prFixes(g).map(function(f,k){
          return '<button type="button" class="btn ghost sm" data-fix="'+i+'-'+k+'" aria-label="'+esc(t+'を'+f.label)+'">'+esc(f.label)+'</button>';
        }).join('')
      + (where==='extra'
          ? '<button type="button" class="btn ghost sm" data-keep="'+i+'" aria-label="'+esc(t+'をこのまま使う')+'">このまま使う</button>'
          : '<button type="button" class="btn ghost sm" data-loc="'+i+'" aria-label="'+esc(t+'の場所を本文で選ぶ')+'">場所を選ぶ</button>')
      +'</span></li>');
  });
  h.push('</ul>');
  return h.join('');
}
function prCheckExtra(a){
  var g = prScan(a, pr.extra), box=$('#prExtraScan');
  pr.extraHits = g;
  if(box) box.innerHTML = g.length ? prHitsHTML(g,'extra') : '';
  var m=$('#prGenMsg'); if(m && !g.length) m.textContent='';
  return g;
}
function prBodyOk(){ return pr.bodyHits.every(function(g){ return pr.okKeys[prKey(g)]; }); }
function prGate(){
  var ok = !!pr.body && prBodyOk();
  $$('#btnCopy,#btnSave').forEach(function(b){ b.disabled = !ok; });
  return ok;
}
function prCheckBody(a){
  var g = pr.body ? prScan(a, pr.body) : [], box=$('#prBodyScan');
  pr.bodyHits = g;
  if(box){
    box.className = 'pr-scan'+(pr.body && !g.length ? ' ok' : '');
    box.innerHTML = !pr.body ? ''
      : !g.length ? '<p class="pr-scan-h">名簿の氏名・学校名・学級名・連絡先らしき文字列は見つからなかった。</p>'
      : prHitsHTML(g,'body')
        +'<label class="pr-confirm"><input type="checkbox" id="prOk"'+(prBodyOk()?' checked':'')+'>'
        +'上の文字列は、氏名・学校名などではないと確かめた（このままコピー・保存する）</label>';
  }
  prGate();
  return g;
}
function prFocusBox(where){
  var box=$(where==='extra'?'#prExtraScan':'#prBodyScan'), b=box && box.querySelector('button');
  if(b) b.focus(); else { var f=$(where==='extra'?'#extra':'#promptOut'); if(f) f.focus(); }
}
function prSelect(sp){
  var ta=$('#promptOut'); if(!ta) return;
  ta.blur(); ta.setSelectionRange(sp.start, sp.end); ta.focus();
}
function prOnHit(e, where, a){
  var b = e.target.closest ? e.target.closest('button') : null; if(!b) return;
  var list = where==='extra' ? pr.extraHits : pr.bodyHits, g, d=b.dataset;
  if(d.fix){
    var p=d.fix.split('-'); g=list[+p[0]];
    var f = g && prFixes(g)[+p[1]]; if(!f) return;
    if(where==='extra'){ pr.extra=C.fixPII(pr.extra, g.spans, f.value); $('#extra').value=pr.extra; prCheckExtra(a); }
    else { pr.body=C.fixPII(pr.body, g.spans, f.value); $('#promptOut').value=pr.body; prCheckBody(a); }
    prFocusBox(where);
  } else if(d.keep){
    g=list[+d.keep]; if(!g) return;
    pr.ignore[g.key]=true;
    prCheckExtra(a); if(pr.body) prCheckBody(a);
    prFocusBox(where);
  } else if(d.loc){
    g=list[+d.loc]; if(g) prSelect(g.spans[0]);
  }
}

function renderPrompt(a){ renderPromptBody(a); emit('render:prompt', a); }
/* 選択を相談文の組み立てに渡す形にする（over で一部だけ差し替えられる＝減らし方の見積もりに使う） */
function prSettings(a, over){
  var o={tpl:prTpl(a), scope:pr.scope, withAsk:pr.withAsk, withItems:pr.withItems, extra:pr.extra.trim(), useActs:pr.useActs,
         exercise:pr.exercise, audience:pr.audience, roundSmall:pr.roundSmall, pupil:pr.pupil, withRaw:pr.withRaw};
  if(over) Object.keys(over).forEach(function(k){ o[k]=over[k]; });
  return o;
}
function prActs(){                  // 実践ナビ（別機能）があるときだけ。無ければ空
  try{
    if(typeof GS==='undefined' || typeof GS.activityPicks!=='function') return [];
    return (GS.activityPicks(pr.a)||[]).slice(0,5).map(function(x){ return {id:x.id, title:x.title, category:x.category}; });
  }catch(e){ return []; }
}
function prMake(a, over){
  var o=prSettings(a, over), opt={template:o.tpl, exercise:o.exercise, audience:o.audience, roundSmall:o.roundSmall,
                                  pupil:o.pupil, withRaw:o.withRaw};
  if((o.tpl==='plan' || o.tpl==='exercise') && o.useActs) opt.activities=prActs();
  return C.buildPrompt(a, o.scope, o.withAsk, o.withItems, o.extra, opt);
}
function prSig(a){ return JSON.stringify(prSettings(a)); }

/* 分量の表示と、長いときの減らし方。本文を編集したら数え直す */
function prSizeHTML(a){
  var n = pr.body.length;
  if(!n) return '';
  var h=['<p class="pr-size-h"><b>約'+n.toLocaleString()+'文字</b>（A4で約'+(n/1500).toFixed(1)+'枚分）。'
    +(n>PR_VLONG ? '長すぎる。AIによっては入りきらず、後半が薄くなる。' : n>PR_LONG ? 'やや長い。貼り付けられるが、減らせるなら減らす。' : '分量は標準的。')+'</p>'];
  if(n>PR_LONG){
    var base=prMake(a).length, tips=[], o=prSettings(a);
    function alt(over){ return Math.max(0, base-prMake(a, over).length); }
    if(o.withItems){ var d=alt({withItems:false}); if(d>0) tips.push('「項目の見出しを添える」を外す（約'+d.toLocaleString()+'文字減る）'); }
    if(o.tpl==='plan' && o.scope==='all'){ tips.push('範囲を「集計＋要対応の児童」にする（約'+alt({scope:'focus'}).toLocaleString()+'文字減る）'); }
    else if(o.tpl==='plan' && o.scope==='focus'){ var d2=alt({scope:'summary'}); if(d2>0) tips.push('範囲を「集計だけ」にする（約'+d2.toLocaleString()+'文字減る）'); }
    if(o.tpl==='review' && o.withRaw) tips.push('動いた児童の素点を外す（約'+alt({withRaw:false}).toLocaleString()+'文字減る）');
    if((o.tpl==='plan'||o.tpl==='exercise') && o.useActs && prActs().length){ var d3=alt({useActs:false}); if(d3>0) tips.push('実践ナビの活動を外す（約'+d3.toLocaleString()+'文字減る）'); }
    if(o.extra.length>200) tips.push('補足を短くする');
    tips.push('本文を直接削る。「お願いしたいこと」の番号の項目を、いま要らないものから消せる');
    h.push('<ul class="pr-tips">'+tips.map(function(t){ return '<li>'+esc(t)+'</li>'; }).join('')+'</ul>');
  }
  return h.join('');
}
function prInfo(a){
  var sz=$('#prSize'), st=$('#prStale');
  if(sz) sz.innerHTML = prSizeHTML(a);
  if(st) st.textContent = (pr.made && pr.madeKey!==prSig(a)) ? '選択が変わった。いまの本文は前の設定のまま。「相談文をつくる」でつくり直す。' : '';
}

var PR_AUDIT = {
  plan:    {in:['出席番号', '39項目の素点（範囲の選択による）', '領域ごとの合計と学級平均', '4群の分布', '入力した全国平均'], pupil:true},
  exercise:{in:['領域ごとの合計と学級平均', '4群の分布', '集団の段階と自己開示の上限', '候補のエクササイズ'], pupil:false},
  report:  {in:['領域ごとの合計と学級平均', '4群の分布', '所見のついた児童の人数だけ', '2回比較なら学級全体の変化'], pupil:false},
  parents: {in:['学級全体の傾向（割合でまるめる）', '4群の分布（少人数は「数名」も選べる）'], pupil:false, noNo:true},
  pupil:   {in:['選んだ1人の出席番号・素点・所見', '学級平均と全国平均'], pupil:true},
  review:  {in:['2回の変化（学級全体）', '動いた児童の出席番号と領域合計', '素点は選んだときだけ'], pupil:true}
};
function prAuditHTML(t){
  var d=PR_AUDIT[t];
  var no=['氏名・ふりがな','学校名・学級名・自治体名','実施日・年度','性別・国籍・在籍状況','この画面に貼り付けた原文'];
  if(!d.pupil) no.unshift(d.noNo ? '個票・出席番号' : '個票（児童ごとの行）');
  if(t==='pupil') no.unshift('ほかの児童の得点');
  return '<div class="audit"><div><h4>相談文に入るもの</h4><ul>'+d.in.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul></div>'
    +'<div><h4>相談文に入らないもの</h4><ul>'+no.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul></div></div>';
}

function prOptsHTML(a, t){
  if(t==='plan') return '<div class="scope">'
    +'<label><input type="radio" name="scope" value="summary"> 集計だけ渡す<span>学級全体の数字と項目別の該当人数のみ。個人の行は入りません。</span></label>'
    +'<label><input type="radio" name="scope" value="focus"> 集計＋要対応の児童<span>所見のついた児童だけ、出席番号と39項目の素点を添えます。</span></label>'
    +'<label><input type="radio" name="scope" value="all"> 集計＋全員<span>全員ぶんの素点を添えます。人数が多いと本文が長くなります。</span></label></div>';
  if(t==='exercise'){
    var fit=C.prescribe(a).fit.slice(0,8);
    return '<div class="pr-opt"><label for="prEx" class="pr-lbl">題材（任意）</label><select id="prEx"><option value="">おまかせ（候補から選んでもらう）</option>'
      +fit.map(function(r){ return '<option value="'+esc(r.x.id)+'">'+esc(r.x.name+'（'+r.x.type+'）')+'</option>'; }).join('')+'</select>'
      +'<p class="hint">学級全体の数字だけを渡す。個票は付かない。自己開示の上限と段階の制約は必ず入る。</p></div>';
  }
  if(t==='report') return '<fieldset class="pr-opt pr-fs"><legend>報告の場</legend>'
    +'<label><input type="radio" name="prAud" value="grade"> 学年会</label>'
    +'<label><input type="radio" name="prAud" value="research"> 研究部会・校内研修</label>'
    +'<p class="hint">学級全体の数字と変化だけを渡す。個票は付かない。</p></fieldset>';
  if(t==='parents') return '<div class="pr-opt"><label><input type="checkbox" id="prRound"> 少人数の群の人数を「数名」とまるめる</label>'
    +'<p class="hint">学級全体の傾向だけを渡す。個票も出席番号も付かない。本文に番号が混じると警告する。</p></div>';
  if(t==='pupil'){
    var cn={}; a.concerns.forEach(function(c){ cn[c.p.no]=true; });
    return '<div class="pr-opt"><label for="prPupil" class="pr-lbl">対象の出席番号</label><select id="prPupil">'
      +a.pupils.map(function(p){ return '<option value="'+esc(p.no)+'">'+esc('番号'+p.no+(cn[p.no]?'（所見あり）':''))+'</option>'; }).join('')+'</select>'
      +'<p class="hint">その子の素点と所見、比べるための学級平均だけを渡す。ほかの児童の得点は付かない。</p></div>';
  }
  return '<div class="pr-opt"><label><input type="checkbox" id="prRaw"> 動いた児童の39項目の素点も添える</label>'
    +'<p class="hint">2回分の変化から、続けること・やめることを考える。素点を添えないと短くなる。</p></div>';
}

function prSaveTxt(text){           // 学校名・氏名・番号は入れず、日付だけのファイル名にする
  var d=new Date(), z=function(n){ return (n<10?'0':'')+n; };
  var name='soudan-'+d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())+'.txt';
  var blob=new Blob([text], {type:'text/plain;charset=utf-8'}), url=URL.createObjectURL(blob);
  var el=document.createElement('a'); el.href=url; el.download=name; document.body.appendChild(el); el.click();
  document.body.removeChild(el); setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
  return name;
}

function renderPrompt(a){ renderPromptBody(a); emit('render:prompt', a); }
function renderPromptBody(a){
  if(pr.a!==a){                       // 新しいデータ：本文と確認は作り直し。選択と補足は引き継ぐ
    pr.a=a; pr.body=''; pr.made=''; pr.madeKey=''; pr.copied=false; pr.ignore={}; pr.okKeys={};
    var has=false; a.pupils.forEach(function(p){ if(String(p.no)===String(pr.pupil)) has=true; });
    if(!has) pr.pupil = String(a.concerns.length ? a.concerns[0].p.no : a.pupils[0].no);
    pr.exercise='';
  }
  var t=prTpl(a), h=[];
  h.push('<div class="card pr"><h2><span class="k">STEP 04</span>AIに渡す相談文をつくる</h2>'
    +'<p class="hint">氏名・学校名・学級名は入れない。目的を選ぶと、依頼文と添えるデータの範囲が変わる。補足は作る前に、本文はコピーの前に、氏名・学校名などが紛れていないかを確かめる。できた本文は編集できる。</p>');

  h.push('<fieldset class="pr-fs pr-tpls"><legend>目的</legend><div class="scope pr-tplgrid">'
    + C.PROMPT_TEMPLATES.filter(function(x){ return !x.needCmp || a.cmp; }).map(function(x){
        return '<label><input type="radio" name="prTpl" value="'+esc(x.id)+'"> '+esc(x.mark+' '+x.name)+'<span>'+esc(x.note)+'</span></label>';
      }).join('')
    +'</div></fieldset>');

  h.push(prOptsHTML(a, t));

  h.push('<div class="row" style="margin-bottom:10px">'
    +'<label><input type="checkbox" id="optAsk"> AIへの依頼文をつける</label>'
    +'<label style="margin-left:14px"><input type="checkbox" id="optItems"> 項目の見出しを添える（AIの解釈精度が上がります）</label>'
    +((t==='plan'||t==='exercise') && prActs().length ? '<label style="margin-left:14px"><input type="checkbox" id="optActs"> 学級づくり実践ナビの活動を参考として添える</label>' : '')
    +'</div>');

  h.push('<label for="extra" class="pr-lbl">補足したい事情（任意）</label>'
    +'<textarea id="extra" class="pr-extra" rows="2" spellcheck="false" aria-describedby="prExtraScan" placeholder="例：2学期から学級編成をやり直した／特別支援の在籍が数名いる　※氏名や学校名は書かない"></textarea>'
    +'<div id="prExtraScan" class="pr-scan" tabindex="-1" aria-live="polite"></div>');

  h.push(prAuditHTML(t));

  h.push('<div class="row pr-gen"><button type="button" class="btn" id="btnGen">相談文をつくる</button>'
    +'<span class="hint" id="prGenMsg" aria-live="polite"></span><span class="hint pr-stale" id="prStale" aria-live="polite"></span></div>');
  h.push('<label class="sr" for="promptOut">相談文</label><textarea id="promptOut" rows="16" spellcheck="false" placeholder="「相談文をつくる」を押すと、ここに本文が出ます。"></textarea>');
  h.push('<div id="prSize" class="pr-size" aria-live="polite"></div>');
  h.push('<div id="prBodyScan" class="pr-scan" tabindex="-1" aria-live="polite"></div>');
  h.push('<div class="row pr-actions"><button type="button" class="btn" id="btnCopy" disabled>コピーする</button>'
    +'<button type="button" class="btn ghost" id="btnSave" disabled>.txt で保存</button>'
    +'<span class="hint" id="copyMsg" aria-live="polite"></span></div>');
  h.push('<div id="prAfter" class="pr-after" tabindex="-1"></div>');
  h.push('</div>');

  $('#promptWrap').innerHTML = h.join('');

  // 覚えている選択・補足・本文を戻す（値は DOM のプロパティで入れるので、エスケープの心配がない）
  function bind(sel, get, set){ var el=$(sel); if(!el) return; if(el.type==='checkbox') el.checked=!!get(); else el.value=get();
    el.addEventListener('change', function(){ set(el.type==='checkbox' ? el.checked : el.value); prInfo(a); }); }
  $$('input[name=prTpl]').forEach(function(r){
    r.checked = r.value===t;
    r.addEventListener('change', function(){
      if(!r.checked) return; pr.tpl=r.value; renderPrompt(a);
      var f=$('input[name=prTpl]:checked'); if(f) f.focus();
    });
  });
  $$('input[name=scope]').forEach(function(r){
    r.checked = r.value===pr.scope;
    r.addEventListener('change', function(){ if(r.checked){ pr.scope=r.value; prInfo(a); } });
  });
  $$('input[name=prAud]').forEach(function(r){
    r.checked = r.value===pr.audience;
    r.addEventListener('change', function(){ if(r.checked){ pr.audience=r.value; prInfo(a); } });
  });
  bind('#optAsk',   function(){ return pr.withAsk; },   function(v){ pr.withAsk=v; });
  bind('#optItems', function(){ return pr.withItems; }, function(v){ pr.withItems=v; });
  bind('#optActs',  function(){ return pr.useActs; },   function(v){ pr.useActs=v; });
  bind('#prEx',     function(){ return pr.exercise; },  function(v){ pr.exercise=v; });
  bind('#prRound',  function(){ return pr.roundSmall; },function(v){ pr.roundSmall=v; });
  bind('#prPupil',  function(){ return pr.pupil; },     function(v){ pr.pupil=v; });
  bind('#prRaw',    function(){ return pr.withRaw; },   function(v){ pr.withRaw=v; });
  var ex=$('#extra'), ta=$('#promptOut');
  ex.value = pr.extra; ta.value = pr.body;
  if(pr.extra) prCheckExtra(a);
  prCheckBody(a);
  prInfo(a);
  if(pr.copied) prShowAfter();

  ex.addEventListener('input', function(){ pr.extra=ex.value; prInfo(a); prLater('extra', function(){ prCheckExtra(a); }); });
  ta.addEventListener('input', function(){ pr.body=ta.value; prInfo(a); prLater('body', function(){ prCheckBody(a); }); });
  $('#prExtraScan').addEventListener('click', function(e){ prOnHit(e,'extra',a); });
  $('#prBodyScan').addEventListener('click', function(e){ prOnHit(e,'body',a); });
  $('#prBodyScan').addEventListener('change', function(e){
    if(!e.target || e.target.id!=='prOk') return;
    pr.bodyHits.forEach(function(g){ if(e.target.checked) pr.okKeys[prKey(g)]=true; else delete pr.okKeys[prKey(g)]; });
    prGate();
  });

  $('#btnGen').addEventListener('click', function(){
    pr.extra = ex.value;
    var g = prCheckExtra(a);
    if(g.length){
      $('#prGenMsg').textContent = '補足の'+g.length+'件を片付けるまで、相談文は作らない。';
      prFocusBox('extra'); return;
    }
    $('#prGenMsg').textContent = '';
    var txt = prMake(a);
    pr.body = pr.made = txt; pr.madeKey = prSig(a); pr.copied=false; ta.value = txt;
    var af=$('#prAfter'); if(af) af.innerHTML='';
    prCheckBody(a); prInfo(a);
    $('#copyMsg').textContent = '';
  });
  $('#btnCopy').addEventListener('click', function(){
    pr.body = ta.value; prCheckBody(a);
    if(!prGate()){ $('#copyMsg').textContent='本文の当たりを直すか、確かめてからコピーする。'; prFocusBox('body'); return; }
    ta.focus(); ta.select(); ta.setSelectionRange(0, ta.value.length);
    function done(ok){
      $('#copyMsg').textContent = ok ? 'コピーした。' : '本文を選択した。Ctrl+C（Macは⌘+C）でコピーする。';
      pr.copied=true; prShowAfter();
    }
    if(navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(ta.value).then(function(){ done(true); }, function(){ done(false); });
    } else {
      var ok=false; try{ ok=document.execCommand('copy'); }catch(e){}
      done(ok);
    }
  });
  $('#btnSave').addEventListener('click', function(){
    pr.body = ta.value; prCheckBody(a);
    if(!prGate()){ $('#copyMsg').textContent='本文の当たりを直すか、確かめてから保存する。'; prFocusBox('body'); return; }
    $('#copyMsg').textContent = prSaveTxt(ta.value)+' として保存した。';
  });
}
function prShowAfter(){
  var af=$('#prAfter'); if(!af) return;
  af.innerHTML='<h4>貼り付けたあとに</h4><ul>'
    +'<li>お使いのAIの入力欄に貼り付ける。この画面からAIへは何も送られない。</li>'
    +'<li>返ってきた提案を出席番号と氏名で結び付けるのは、この画面の中だけで行う。AIには氏名を渡さない。</li>'
    +'<li>SGEの自己開示の上限を超えた提案は、採用しない。</li></ul>';
}

/* ══ 8. 画面遷移 ══ */
var LEADS=[
  '帳票の貼り方と、4群の判定基準・全国平均の入れ方が分かります。貼り終えたら「読み取って診断する」へ。',
  '学級の4群の分布と8領域の傾向、至急の所見がある児童、全員の得点が分かります。',
  '診断から組み立てた実行策の順序と、エクササイズ・6週間の進め方が分かります。',
  'AIに渡す匿名の相談文と、氏名が混ざっていないかの確かめ方が分かります。'
];
var STATE_TXT={current:'（今ここ）', done:'（済み）', ready:'', locked:'（診断のあとで使えます）'};
var visited={0:true}, curStep=0;
function railRefresh(){
  var lead=$('#stepLead'), txt=$('#stepLeadTxt');
  $$('nav.rail button').forEach(function(b,k){
    var st = k===curStep ? 'current' : b.disabled ? 'locked'
      : (k===0 ? (state.analysis?'done':'ready') : (visited[k]?'done':'ready'));
    b.dataset.state = st;
    b.setAttribute('aria-current', k===curStep?'step':'false');
    var sr=$('.rst', b);
    if(!sr){ sr=document.createElement('span'); sr.className='sr rst'; b.appendChild(sr); }
    sr.textContent = STATE_TXT[st];
  });
  if(lead) lead.dataset.step = curStep;
  if(txt) txt.innerHTML = '<b class="sl-k">この画面で分かること</b>'+LEADS[curStep];
}
function go(i){
  curStep = i; visited[i] = true;
  $$('section.step').forEach(function(s,k){ s.classList.toggle('on', k===i); });
  railRefresh();
  var lead=$('#stepLead');
  if(lead) lead.scrollIntoView({behavior:reducedMotion()?'auto':'smooth', block:'start'});
  emit('step', i);
}
$$('nav.rail button').forEach(function(b){
  b.addEventListener('click', function(){ if(!b.disabled) go(+b.dataset.go); });
});
/* キーボード：矢印キーで手順の間を移る（Tab でも順に届く）。Home・End で先頭・末尾 */
(function(){
  var rail=$('nav.rail'); if(!rail) return;
  rail.addEventListener('keydown', function(e){
    var keys={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1,Home:'h',End:'e'};
    if(!(e.key in keys)) return;
    var bs=$$('button:not([disabled])', rail), k=bs.indexOf(document.activeElement); if(k<0) return;
    var d=keys[e.key], n = d==='h'?0 : d==='e'?bs.length-1 : (k+d+bs.length)%bs.length;
    e.preventDefault(); bs[n].focus();
  });
})();
(function(){
  var al=$('#diagAlert');
  if(al) al.addEventListener('click', function(e){ if(e.target.closest && e.target.closest('[data-jump="concerns"]')) jumpConcerns(); });
})();
railRefresh();

/* ══ 9. 全国平均の入力欄 ══ */
(function(){
  var box=$('#normBox');
  box.innerHTML = DOMAINS.map(function(d){
    return '<label style="margin-right:6px">'+d.name+' <input type="number" step="0.1" data-norm="'+d.key+'" value="'+d.norm+'"></label>';
  }).join('');
})();
function readNorms(){
  var n={}; DOMAINS.forEach(function(d){
    var el=$('input[data-norm='+d.key+']');
    var v=parseFloat(el && el.value);
    n[d.key] = isNaN(v)?d.norm:v;
  });
  n.will = n.friend+n.learn+n.mood;
  n.skill = n.care+n.rel;
  return n;
}

/* ══ 10. 実行 ══ */
function currentMode(){
  var r = $$('input[name=mode]').filter(function(x){ return x.checked; })[0];
  return r ? r.value : 'one';
}
$$('input[name=mode]').forEach(function(r){
  r.addEventListener('change', function(){
    var two = currentMode()==='two';
    $('#prevBox').style.display = two ? 'block' : 'none';
    $('#feedPrev').style.display = two ? 'block' : 'none';
    $('#noRaw').style.display = two ? 'inline-block' : 'none';
    $('#lblRaw').textContent = two ? '今回の帳票' : '帳票データ';
    $('#btnPdfRaw').textContent = two ? '今回のファイルを読み込む' : 'ファイルを読み込む';
    refreshAll();
  });
});

/* ── 入力の即時確認 ─────────────────
   貼り付け・読み込み・編集のたびに、各欄の下へ「読み取れた人数／読み飛ばした行／番号の重複／4群ラベル」を出す。
   入力のたびに全文を読み直すと重いので、手入力は少し待ってから（SETTLE ms）。読み込み・見本・振り直しは待たずに更新する。 */
var SETTLE = 250;
var FEED_IDS = ['rawPrev','raw'];
var parsed = {};           // 欄の id → parse の結果（空の欄は null）
var timers = {};
var undo = {};             // 欄の id → 振り直し前の文字列の履歴（この画面の中だけ。保存はしない）

function feedLabel(id){
  if(currentMode()!=='two') return '帳票';
  return id==='rawPrev' ? '前回' : '今回';
}
function active(id){ return id==='raw' || currentMode()==='two'; }
function clip(s, n){ s = String(s||''); return s.length>n ? s.slice(0,n)+'…' : s; }
function readOne(id){
  var t = $('#'+id).value;
  parsed[id] = t.trim() ? parse(t) : null;
  return parsed[id];
}
function stat(cls, label, val){ return '<li class="'+cls+'">'+esc(label)+' <b>'+esc(val)+'</b></li>'; }
var FIXABLE = { bad:1, other:1 };   // 見出し・合計行などは読み飛ばしてよい。それ以外は直す行
function renderLive(id){
  var box = $('#live-'+id), res = parsed[id];
  if(!res){ box.innerHTML = ''; return; }
  var n = res.pupils.length, fix = res.skipped.filter(function(s){ return FIXABLE[s.kind]; });
  var h = '<ul class="in-stats">';
  h += stat(n>=2 ? 'in-ok' : 'in-bad', '読み取れた人数', n+'人');
  h += stat(fix.length ? 'in-bad' : (res.skipped.length ? 'in-warn' : 'in-ok'), '読み飛ばした行', res.skipped.length+'行'+(fix.length ? '（直す行 '+fix.length+'）' : ''));
  h += stat(res.dups.length ? 'in-bad' : 'in-ok', '出席番号の重複', res.dups.length ? res.dups.length+'件' : 'なし');
  var lab = n ? (res.labeled===0 ? '無し' : (res.labeled===n ? '全員にあり' : res.labeled+'人にだけあり')) : '－';
  h += stat(res.labeled===n && n ? 'in-ok' : (res.labeled ? 'in-warn' : ''), '4群ラベル', lab);
  h += '</ul>';
  if(n && res.labeled===0) h += '<p class="hint in-sub">帳票に「満足・非承認・侵害・不満足」の列が無いため、下の「判定の基準」で4群を推定します。</p>';
  else if(n && res.labeled<n) h += '<div class="in-note">4群ラベルが無い児童が'+(n-res.labeled)+'人います。その児童だけ、下の「判定の基準」で推定します。</div>';
  if(res.dups.length){
    h += '<div class="in-note bad">出席番号が重複しています：'
      + res.dups.slice(0,6).map(function(d){ return esc(d.no+'番（'+d.lines.join('・')+'行目）'); }).join('、')
      + (res.dups.length>6 ? ' ほか'+(res.dups.length-6)+'件' : '')
      + '。同じ番号が2人いると、2回分の比較や個人の表示で取り違えます。行を直すか、下の「出席番号を振り直す」を使います。</div>';
  }
  if(res.skipped.length){
    var li = res.skipped.map(function(s){
      return '<li class="'+(FIXABLE[s.kind]?'fix':'')+'"><span class="ln">'+s.line+'行目</span><span class="tx">'+esc(clip(s.text,16))+'</span><span class="wy">'+esc(s.why)+'</span></li>';
    });
    var lead = fix.length ? '読み飛ばした行のうち、赤字の'+fix.length+'行は児童の行かもしれません。直すと診断に入ります。' : '読み飛ばした行は、見出し・合計・平均などです。このままで構いません。';
    h += '<details class="in-sub"'+(fix.length?' open':'')+'><summary>読み飛ばした行を見る（'+res.skipped.length+'行）</summary><p class="hint" style="margin:4px 0">'+esc(lead)+'</p><ul class="in-skips">'+li.slice(0,30).join('')
      + (li.length>30 ? '</ul><p class="hint">ほか'+(li.length-30)+'行</p>' : '</ul>')+'</details>';
  }
  box.innerHTML = h;
}

/* 診断前の確認表：番号・氏名・群・39項目。1〜4以外や欠けた値は強調する */
function renderCheck(id){
  var det = $('#chk-'+id), res = parsed[id];
  if(!res || !res.rows.length){ det.hidden = true; $('#chkBody-'+id).innerHTML=''; return; }
  det.hidden = false;
  var dupNo = {}; res.dups.forEach(function(d){ dupNo[d.no]=1; });
  var issues = 0;
  var head = '<tr><th class="l">行</th><th>番号</th><th class="l">氏名</th><th class="l">群</th>';
  for(var k=1;k<=39;k++) head += '<th>'+k+'</th>';
  head += '</tr>';
  var body = res.rows.map(function(r){
    var bad = {}; (r.bad||[]).forEach(function(k){ bad[k]=1; });
    var cells = '';
    for(var k=0;k<39;k++){
      var v = r.v ? r.v[k] : null, raw = r.raw ? r.raw[k] : null;
      if(bad[k]){
        issues++;
        cells += (v==null) ? '<td class="in-miss" title="欠けている">－</td>' : '<td class="in-out" title="1〜4ではない">'+esc(raw!=null && raw!=='' ? raw : v)+'</td>';
      } else cells += '<td>'+esc(v==null?'':v)+'</td>';
    }
    var d = r.ok && dupNo[r.no];
    if(d) issues++;
    return '<tr class="'+(r.ok?'':'ng')+'"><td class="l no">'+r.line+'</td><td class="no'+(d?' in-dup':'')+'">'+esc(r.no==null?'':r.no)+'</td><td class="l">'+esc(r.name||'')+'</td>'
      + '<td class="l in-lbl'+(r.given?'':' none')+'">'+esc(r.given||'（推定）')+'</td>'+cells+'</tr>';
  }).join('');
  $('#chkSum-'+id).innerHTML = '診断前の確認表（'+res.rows.length+'行）'+(issues ? ' <b style="color:var(--alert);font-weight:400">要確認 '+issues+'か所</b>' : '');
  $('#chkBody-'+id).innerHTML = '<p class="hint in-tbl-cap">赤は、1〜4ではない値・欠けた値（その行は診断に入りません）。黄は出席番号の重複。「群」は帳票のラベルで、無いものは推定になります。</p>'
    + '<div class="in-scroll" tabindex="0" role="region" aria-label="'+esc(feedLabel(id))+'の確認表"><table class="in-tbl"><thead>'+head+'</thead><tbody>'+body+'</tbody></table></div>';
}

/* 2回モードの事前警告 */
function renderPair(){
  var box = $('#in-pair'), a = parsed.rawPrev, b = parsed.raw;
  if(currentMode()!=='two' || !a || !b || !a.pupils.length || !b.pupils.length){ box.hidden = true; box.innerHTML=''; return; }
  var c = C.checkPair(a, b), diff = c.currN - c.prevN, warn = diff!==0 || c.onlyPrev.length || c.onlyCurr.length || c.renamed.length;
  function list(a){ return a.slice(0,12).join('・') + (a.length>12 ? ' ほか'+(a.length-12)+'人' : ''); }
  var h = '<p><b>前回 '+c.prevN+'人／今回 '+c.currN+'人</b>'+(diff ? '（差 '+(diff>0?'+':'')+diff+'人）' : '（同じ人数）')+'。比べられるのは '+c.common+'人です。</p>';
  if(c.onlyPrev.length) h += '<p>前回にだけある番号：'+esc(list(c.onlyPrev))+'（転出・欠席、または番号のずれ）。比較から外れます。</p>';
  if(c.onlyCurr.length) h += '<p>今回にだけある番号：'+esc(list(c.onlyCurr))+'（転入、または番号のずれ）。比較から外れます。</p>';
  if(c.renamed.length) h += '<p>同じ番号で氏名が違う児童が'+c.renamed.length+'人います（'+esc(c.renamed.slice(0,4).map(function(r){ return r.no+'番 '+r.prev+'→'+r.curr; }).join('、'))+(c.renamed.length>4?' ほか':'')+'）。並び順で振った番号がずれていないか、確かめてください。</p>';
  if(!warn) h += '<p>出席番号は前回と今回で全員そろっています。</p>';
  else if(c.onlyPrev.length+c.onlyCurr.length>=3 || c.renamed.length>=3) h += '<p>差が大きいときは、どちらかの番号が名簿とずれている可能性があります。「出席番号を振り直す」で合わせてから診断してください。</p>';
  box.className = 'in-pair '+(warn?'warn':'ok'); box.innerHTML = h; box.hidden = false;
}

/* 診断ボタン：読み取れる人数が2人未満なら押せない。理由を横に出す */
function whyNot(id){
  var res = parsed[id], lab = feedLabel(id)+'の欄';
  if(!$('#'+id).value.trim()) return lab+'が空。帳票の児童の行を貼り付けるか、ファイルを読み込んでください。';
  if(res && res.pupils.length>=2) return '';
  var n = res ? res.pupils.length : 0, fix = res ? res.skipped.filter(function(s){ return FIXABLE[s.kind]; })[0] : null;
  return lab+'で読み取れた児童が'+n+'人。診断には2人以上が要る。'
    + (fix ? fix.line+'行目「'+clip(fix.text,10)+'」：'+fix.why+'。' : '1行に1人、1〜4の数字が39個（「計」列を含むなら47個）並んでいるか確かめる。');
}
function updateBtn(){
  var why = whyNot('raw') || (currentMode()==='two' ? whyNot('rawPrev') : '');
  $('#btnRead').disabled = !!why;
  $('#in-why').textContent = why;
}
function refresh(id){
  clearTimeout(timers[id]);
  readOne(id); renderLive(id); renderCheck(id); renderRen(id); renderPair(); updateBtn();
}
function refreshAll(){ FEED_IDS.forEach(function(id){ refresh(id); }); }
function later(id){ clearTimeout(timers[id]); timers[id] = setTimeout(function(){ refresh(id); }, SETTLE); }
FEED_IDS.forEach(function(id){
  var ta = $('#'+id);
  ta.addEventListener('input', function(){ later(id); });
  ta.addEventListener('change', function(){ refresh(id); });
  ta.addEventListener('paste', function(){ later(id); });
});

/* 出席番号の振り直し（開始番号・欠番） */
function renOpts(id){
  var st = parseInt(toHalfStr($('#renStart-'+id).value), 10), sk = C.parseNoList($('#renSkip-'+id).value);
  return { start: st, skip: sk.list, bad: sk.bad, ok: st>=1 && st<=999 };
}
function toHalfStr(s){ return String(s||'').replace(/[０-９]/g,function(c){ return String.fromCharCode(c.charCodeAt(0)-0xFEE0); }); }
function renderRen(id){
  var pre = $('#renPre-'+id), o = renOpts(id), res = parsed[id];
  $('#renUndo-'+id).disabled = !(undo[id] && undo[id].length);
  if(!res || !res.pupils.length){ pre.textContent = '読み取れた児童がいないため、振り直せません。'; $('#renGo-'+id).disabled = true; return; }
  if(!o.ok){ pre.textContent = '開始番号は1〜999の数字で入れてください。'; $('#renGo-'+id).disabled = true; return; }
  if(o.bad.length){ pre.textContent = '欠番の「'+o.bad.join('」「')+'」が読めません。「4, 12」や「20-22」の形で入れてください。'; $('#renGo-'+id).disabled = true; return; }
  var r = C.renumber($('#'+id).value, o.start, o.skip);
  pre.textContent = r.count+'人に '+r.first+'〜'+r.last+'番を振ります'+(o.skip.length ? '（'+o.skip.join('・')+'番は飛ばす）' : '')+'。今の番号は上書きされます。';
  $('#renGo-'+id).disabled = false;
}
FEED_IDS.forEach(function(id){
  ['renStart-','renSkip-'].forEach(function(p){ $('#'+p+id).addEventListener('input', function(){ renderRen(id); }); });
  $('#renGo-'+id).addEventListener('click', function(){
    var o = renOpts(id); if(!o.ok || o.bad.length) return;
    var ta = $('#'+id), r = C.renumber(ta.value, o.start, o.skip);
    (undo[id] = undo[id] || []).push(ta.value);
    if(undo[id].length>10) undo[id].shift();
    ta.value = r.text; refresh(id);
    flashIn(id, r.count+'人に '+r.first+'〜'+r.last+'番を振り直しました。確認表で番号を確かめてください。', true);
  });
  $('#renUndo-'+id).addEventListener('click', function(){
    var st = undo[id]; if(!st || !st.length) return;
    $('#'+id).value = st.pop(); refresh(id);
    flashIn(id, '振り直す前の番号に戻しました。', true);
  });
});

$('#btnRead').addEventListener('click', function(){
  FEED_IDS.forEach(function(id){ clearTimeout(timers[id]); readOne(id); });   // 待っていた入力があっても、押した時点の中身で読む
  var res = parsed.raw;
  var why = whyNot('raw');
  if(why){ updateBtn(); msg(why, false); return; }
  var cuts = { a: +$('#cutA').value || 19, h: +$('#cutH').value || 11 };
  var norms = readNorms();
  var a = analyze(res.pupils, norms, cuts);
  var extra = '';

  if(currentMode()==='two'){
    var pres = parsed.rawPrev;
    var why2 = whyNot('rawPrev');
    if(why2){ updateBtn(); msg(why2, false); return; }
    var pa = analyze(pres.pupils, norms, cuts);
    a.cmp = compare(pa, a);
    state.prev = pa;
    extra = ' 前回分'+pres.pupils.length+'名と突き合わせ、'+a.cmp.pairs.length+'名を比較しました。';
    if(!a.cmp.pairs.length) extra += ' 出席番号が1人も一致していません。前回と今回で番号の振り方が違わないか確かめてください。';
  } else { state.prev = null; }

  state.pupils = res.pupils; state.skipped = res.skipped;
  state.norms = norms; state.cuts = cuts; state.analysis = a;

  renderDiag(a); renderPlan(a); renderPrompt(a);
  $$('nav.rail button').forEach(function(b){ b.disabled=false; });
  emit('analyzed', a);

  var fix = res.skipped.filter(function(s){ return FIXABLE[s.kind]; });
  msg(res.pupils.length+'名を読み取りました。'+extra
    + (fix.length ? ' '+fix.length+'行は児童の行らしいのに読めず、診断に入っていません（'+fix.slice(0,5).map(function(s){return s.line+'行目';}).join('、')+(fix.length>5?' ほか':'')+'）。STEP 01 の確認表で直せます。'
       : (res.skipped.length ? ' 見出し行・合計行など'+res.skipped.length+'行は読み飛ばしました。' : ''))
    + (res.dups.length ? ' 出席番号の重複が'+res.dups.length+'件あります。' : ''), !fix.length && !res.dups.length);
  go(1);
});

/* 端末内へのファイル書き出し（通信は発生しません） */
function download(name, text){
  var blob = new Blob(['\ufeff'+text], {type:'text/tab-separated-values;charset=utf-8'});
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  document.body.removeChild(a); setTimeout(function(){ URL.revokeObjectURL(url); }, 1000);
}
function exportTsv(withName){
  var a = state.analysis; if(!a) return;
  var head = ['出席番号'].concat(withName?['氏名']:[]).concat(['4群'])
    .concat(DOMAINS.map(function(d){ return d.name; }))
    .concat(['学校生活意欲計','対人スキル計'])
    .concat(ITEMS.map(function(_,i){ return '項目'+(i+1); }));
  var rows = [head.join('\t')];
  a.pupils.forEach(function(p){
    rows.push([p.no].concat(withName?[p.name||'']:[]).concat([p.group])
      .concat(DOMAINS.map(function(d){ return p.s[d.key]; }))
      .concat([p.s.will, p.s.skill]).concat(p.v).join('\t'));
  });
  download('qu-shukei'+(withName?'-meibo':'-bangou')+'.tsv', rows.join('\r\n'));
}
function msg(t, ok){
  $('#parseMsg').innerHTML = '<div class="flash '+(ok?'ok':'bad')+'">'+esc(t)+'</div>';
}
function flashIn(id, t, ok){   // 各欄の下の通知（読み込み先の欄だけに出す）
  $('#msg-'+id).innerHTML = '<div class="flash '+(ok?'ok':'bad')+'">'+t+'</div>';
}
$('#btnClear').addEventListener('click', function(){
  $('#raw').value=''; $('#rawPrev').value='';
  undo = {};
  $('#parseMsg').innerHTML=''; $('#msg-raw').innerHTML=''; $('#msg-rawPrev').innerHTML='';
  refreshAll();
});

/* ══ 11. 見本データ（架空・自動生成） ══ */
$('#btnSample').addEventListener('click', function(){
  var two = currentMode()==='two';
  $('#raw').value = makeSample(1);
  if(two) $('#rawPrev').value = makeSample(0);
  $('#msg-raw').innerHTML=''; $('#msg-rawPrev').innerHTML='';
  refreshAll();
  $('#parseMsg').innerHTML = '<div class="flash ok">架空の見本データ28名'
    + (two ? '（前回・今回の2回分）' : '')
    + 'を入れました。実在の学級のものではありません。「読み取って診断する」を押してください。</div>';
});

/* ══ 12. ファイル（PDF・CSV・TSV・テキスト）の読み込み ═════════════════
   読み込み先は、押したボタン・ドロップした欄で決める（欄の id を引数で受け取る）。
   フォーカス位置で推測すると、ボタンを押した時点でフォーカスがボタンに移るため
   常に今回の欄に入ってしまう（以前の不具合）。 */
var MAX_TEXT = 5*1024*1024, MAX_PDF = 30*1024*1024, MAX_PAGES = 60;
function where(id){ return id==='rawPrev' ? '前回（1回目）の欄' : (currentMode()==='two' ? '今回（2回目）の欄' : 'この欄'); }
function setFeed(target, text){ target.value = text; refresh(target.id); }

function readFile(file, target){
  var name = file.name || '', type = file.type || '';
  if(/\.pdf$/i.test(name) || type==='application/pdf') return readPdf(file, target);
  if(/\.(xlsx|xlsm|xls|ods|numbers)$/i.test(name))
    return flashIn(target.id, 'Excelのファイル（'+esc(name)+'）は直接読めません。Excelで開いて児童の行をコピーして貼り付けるか、「CSV（コンマ区切り）」で保存し直してから読み込んでください。', false);
  if(/\.(docx?|pptx?|jpe?g|png|gif|zip|heic)$/i.test(name) || /^(image|video|audio)\//.test(type))
    return flashIn(target.id, '「'+esc(name)+'」は読めない形式です。全体表のPDF、またはCSV・TSV・テキストのファイルを選んでください。', false);
  return readTextFile(file, target);
}
function readTextFile(file, target){
  var name = file.name || 'ファイル';
  if(file.size > MAX_TEXT) return flashIn(target.id, '「'+esc(name)+'」は大きすぎます（'+Math.round(file.size/1024/1024)+'MB）。児童の行だけを書き出したCSVを選んでください。', false);
  if(!file.size) return flashIn(target.id, '「'+esc(name)+'」は空のファイルです。中身のあるファイルを選んでください。', false);
  flashIn(target.id, '読み取っています…', true);
  var fr = new FileReader();
  fr.onerror = function(){ flashIn(target.id, '「'+esc(name)+'」を開けませんでした。ほかのアプリで開いたままでないか確かめて、もう一度選んでください。', false); };
  fr.onload = function(){
    var bytes = new Uint8Array(fr.result);
    if(bytes.subarray(0,4096).indexOf(0)>=0 && !(bytes[0]===0xFF && bytes[1]===0xFE) && !(bytes[0]===0xFE && bytes[1]===0xFF)){
      return flashIn(target.id, '「'+esc(name)+'」は文字のファイルではありません。CSV・TSV・テキストのファイルか、PDFを選んでください。', false);
    }
    var text = C.csvToTsv(C.decodeText(bytes));
    setFeed(target, text);
    var res = parsed[target.id], n = res ? res.pupils.length : 0;
    if(n){
      flashIn(target.id, '「'+esc(name)+'」から'+n+'人分を読み取り、'+esc(where(target.id))+'に入れました。下の読み取り結果と確認表を見て、番号と値を確かめてください。', true);
    } else {
      flashIn(target.id, '「'+esc(name)+'」を欄に入れましたが、児童の行を読み取れませんでした。1行に1人、1〜4の数字が39個（「計」列を含むなら47個）並んでいるか確かめてください。見出しだけ・合計だけのファイルでないかも見てください。', false);
    }
  };
  fr.readAsArrayBuffer(file);
}
function readPdf(file, target){
  var name = file.name || 'PDF';
  if(file.size > MAX_PDF) return flashIn(target.id, '「'+esc(name)+'」は大きすぎます（'+Math.round(file.size/1024/1024)+'MB）。全体表のページだけのPDFにしてください。', false);
  flashIn(target.id, '読み取っています…', true);
  var fr = new FileReader();
  fr.onerror = function(){ flashIn(target.id, '「'+esc(name)+'」を開けませんでした。もう一度選んでください。', false); };
  fr.onload = function(){
    var buf = new Uint8Array(fr.result), npages = 0;
    import(new URL('vendor/pdf.min.mjs', document.baseURI).href).then(function(pdfjs){
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', document.baseURI).href;
      return pdfjs.getDocument({data:buf}).promise;
    }).then(function(doc){
      npages = doc.numPages;
      if(npages > MAX_PAGES) throw {code:'pages'};
      var pages=[]; for(var p=1;p<=doc.numPages;p++) pages.push(p);
      return Promise.all(pages.map(function(p){
        return doc.getPage(p).then(function(pg){ return pg.getTextContent(); });
      }));
    }).then(function(contents){
      var all=[];
      contents.forEach(function(tc, pi){
        tc.items.forEach(function(i){
          var s=(i.str||'').trim();
          if(s) all.push({s:s, x:i.transform[4], y:i.transform[5], w:i.width||0, p:pi});   // p：ページ。ページをまたぐ帳票の順番を保つ
        });
      });
      var lines = pdfToTsv(all);
      if(!lines.length){
        flashIn(target.id, all.length
          ? '児童の行が見つかりませんでした。文字は読めましたが、1〜4の数字が39個並ぶ行がありません。全体表のページか確かめてください。表が複数のPDFに分かれているときは、1つずつ読み込みます。'
          : '文字が見つかりませんでした。スキャンした画像のPDFは読めません。Excelからの貼り付け、またはCSVの読み込みをお使いください。', false);
        return;
      }
      setFeed(target, lines.join('\n'));
      var res = parsed[target.id], n = res ? res.pupils.length : 0;
      flashIn(target.id, '「'+esc(name)+'」'+(npages>1 ? '（'+npages+'ページ'+(lines.pages>1 ? '・児童の行は'+lines.pages+'ページ' : '')+'）' : '')
        +'から'+lines.length+'行を読み取り、'+esc(where(target.id))+'に入れました。'
        +(lines.byOrder ? '出席番号は帳票に文字として入っていないため、ページの順・上からの順に1から振っています。名簿の番号と違うときは「出席番号を振り直す」で直せます。' : '')
        +(n!==lines.length ? ' 欄で読めたのは'+n+'人です。読み取り結果を見てください。' : ''), n===lines.length);
    }).catch(function(e){
      var m = String((e && e.message) || e);
      flashIn(target.id, e && e.code==='pages'
        ? '「'+esc(name)+'」は'+npages+'ページあります（上限'+MAX_PAGES+'）。全体表のページだけのPDFにしてください。'
        : (/Failed to fetch|import|Cannot find|dynamically imported|Unexpected token|Loading/i.test(m) && !/Invalid PDF|PasswordException|format/i.test(m)
           ? 'PDFを読む部品を読み込めませんでした。このページと同じ場所に vendor/pdf.min.mjs と vendor/pdf.worker.min.mjs を置いてください。置かなくても、Excelからの貼り付け・CSVの読み込みはそのまま使えます。'
           : (/Password/i.test(m) ? '「'+esc(name)+'」はパスワードで守られています。パスワードを外した版を使うか、Excelからの貼り付けをお使いください。'
              : '「'+esc(name)+'」をPDFとして読めませんでした（'+esc(m)+'）。壊れているか、PDFではないファイルです。別のファイルを選ぶか、Excelからの貼り付けをお使いください。')), false);
    });
  };
  fr.readAsArrayBuffer(file);
}
(function(){
  var inp = $('#pdfFile'), pending = null;

  $$('[data-pdf]').forEach(function(btn){
    btn.addEventListener('click', function(){
      pending = btn.getAttribute('data-pdf');
      inp.click();
    });
  });
  inp.addEventListener('change', function(){
    var f = inp.files[0], id = pending;
    inp.value = ''; pending = null;
    if(f && id) readFile(f, $('#'+id));
  });

  function hasFiles(e){
    var t = e.dataTransfer && e.dataTransfer.types;
    return !!t && Array.prototype.indexOf.call(t, 'Files')>=0;
  }
  $$('.feed').forEach(function(zone){
    var depth = 0;
    zone.addEventListener('dragenter', function(e){ if(!hasFiles(e)) return; e.preventDefault(); depth++; zone.classList.add('over'); });
    zone.addEventListener('dragover',  function(e){ if(hasFiles(e)) e.preventDefault(); });
    zone.addEventListener('dragleave', function(e){ if(!hasFiles(e)) return; if(--depth<=0){ depth=0; zone.classList.remove('over'); } });
    zone.addEventListener('drop', function(e){
      if(!hasFiles(e)) return;                       // 文字のドラッグは、欄の普通の動作に任せる
      e.preventDefault(); depth=0; zone.classList.remove('over');
      var fs = e.dataTransfer.files, id = zone.getAttribute('data-target');
      if(fs && fs[0]){
        readFile(fs[0], $('#'+id));
        if(fs.length>1) setTimeout(function(){ $('#msg-'+id).insertAdjacentHTML('beforeend', '<div class="flash bad">'+fs.length+'個のファイルが落とされました。読み込んだのは最初の1個だけです。</div>'); }, 0);
      }
    });
  });

  /* 欄の外に落としたファイルを、ブラウザが開いてしまわないようにする */
  window.addEventListener('dragover', function(e){
    if(hasFiles(e) && !(e.target.closest && e.target.closest('.feed'))) e.preventDefault();
  });
  window.addEventListener('drop', function(e){
    if(!hasFiles(e) || (e.target.closest && e.target.closest('.feed'))) return;
    e.preventDefault();
    msg('ファイルを欄の外に落としたため、読み込んでいません。読み込む欄（'+(currentMode()==='two' ? '前回・今回' : '帳票データ')+'）の上に落とすか、欄の「ファイルを読み込む」ボタンを使ってください。', false);
  });
})();

refreshAll();

/* ══ 13. 機能を足すための受け口（window.GS） ─────────────────
   機能ファイル（js/features/*.js）はここだけを通して本体とやり取りする。
   ・GS.on(名前, fn) で購読、GS.emit(名前, 値) で通知。
   ・購読側の例外は握りつぶしてコンソールに出す（1つの機能の不具合で本体を止めない）。
   イベント一覧
     analyzed      診断がすべて描画し終わった（値：分析結果 a）
     render:diag   STEP 02 を描き直した（値：a）
     render:plan   STEP 03 を描き直した（値：a）
     render:prompt STEP 04 を描き直した（値：a）
     step          画面を切り替えた（値：0〜3）
     pupil:open    児童の詳細を開いてほしい（値：出席番号）── 個人カルテが受ける
   印刷は GS.printHTML(html, title) を使う（自前で window.print() を呼ばない）。
   ────────────────────────────────────────────────── */
function on(name, fn){ (bus[name]=bus[name]||[]).push(fn); return function(){ off(name, fn); }; }
function off(name, fn){ bus[name]=(bus[name]||[]).filter(function(f){ return f!==fn; }); }
function emit(name, detail){
  (bus[name]||[]).slice().forEach(function(fn){
    try{ fn(detail); }catch(e){ if(window.console) console.error('[GS:'+name+']', e); }
  });
}

/* 印刷：渡した HTML だけを印刷する（指導案・カレンダー・個票などで共用）。
   画面の他の部分は印刷中だけ隠し、終わったら片付ける。 */
function printHTML(html, title){
  var root = document.getElementById('gs-print');
  if(!root){ root = document.createElement('div'); root.id = 'gs-print'; document.body.appendChild(root); }
  root.innerHTML = html;
  var prevTitle = document.title;
  if(title) document.title = title;
  document.body.classList.add('gs-printing');
  function done(){
    document.body.classList.remove('gs-printing');
    root.innerHTML = ''; document.title = prevTitle;
    window.removeEventListener('afterprint', done);
  }
  window.addEventListener('afterprint', done);
  window.print();
}

var GS = {};
Object.keys(C).forEach(function(k){ GS[k]=C[k]; });
GS.core = C;
GS.state = state;
Object.defineProperty(GS, 'analysis', { get:function(){ return state.analysis; } });
GS.$ = $; GS.$$ = $$;
GS.go = go;
GS.on = on; GS.off = off; GS.emit = emit;
GS.currentMode = currentMode;
GS.readNorms = readNorms;
GS.download = download;
GS.printHTML = printHTML;
window.GS = GS;

})();
