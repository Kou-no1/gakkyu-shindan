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
  h.push('<div class="card"><h3>目を配りたい児童</h3>');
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
  var e1=$('#expNo'), e2=$('#expName');
  if(e1) e1.addEventListener('click', function(){ exportTsv(false); });
  if(e2) e2.addEventListener('click', function(){ exportTsv(true); });
}

function renderRx(a){
  var rx = prescribe(a), h=[];
  var typeCls = {'SGE':'g3','SST':'g1','協同課題':'g2'};
  h.push('<div class="card"><h2><span class="k">処方</span>この学級で使えるエクササイズ</h2>');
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
    h.push('<p class="hint" style="margin-top:10px"><b style="font-weight:400;color:var(--alert)">今は見送るもの</b>：'
      + rx.held.map(function(r){ return esc(r.x.name); }).join('、')
      +'。項目としては該当しますが、'
      +(rx.hard?'自己開示の深さがこの学級の状態に合いません。':'発達段階が届いていません。')
      +'次回の調査で不満足群が減り、被侵害得点が下がってから検討してください。</p>');
  }

  if(!rx.fit.length){
    h.push('<p class="hint">該当項目に対応するエクササイズはありませんでした。</p></div>');
    return h.join('');
  }

  h.push('<div class="divider"></div>');
  rx.fit.slice(0,8).forEach(function(r){
    var x=r.x;
    h.push('<div class="act" data-ex="'+x.id+'"><div class="act-h"><input type="checkbox" id="rx_'+x.id+'">'
      +'<label class="at" for="rx_'+x.id+'"><span class="chip '+(typeCls[x.type]||'')+'">'+x.type+'</span>'
      +esc(x.name)+'<span class="chip">約'+x.min+'分</span>'
      +(r.careful?'<span class="chip g4">慎重に</span>':'')+'</label></div>');
    h.push('<p class="why">'+esc(x.aim)+'</p>');
    h.push('<p class="tg" style="margin-bottom:8px"><b>対応する項目</b>'
      + r.hit.map(function(i){ return '<span class="chip">'+i+'（'+a.fc(i)+'名）</span>'; }).join('')+'</p>');
    h.push('<ol>');
    x.steps.forEach(function(s){ h.push('<li>'+esc(s)+'</li>'); });
    h.push('</ol>');
    if(x.share && x.share.length){
      h.push('<p class="tg"><b>シェアリングの問い</b></p><ol style="margin-top:2px">');
      x.share.forEach(function(s){ h.push('<li>'+esc(s)+'</li>'); });
      h.push('</ol>');
    }
    h.push('<p class="tg" style="color:var(--alert)"><b style="color:var(--ink-3)">注意</b>'+esc(x.caution)+'</p>');
    h.push('</div>');
  });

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

function renderPlan(a){ renderPlanBody(a); emit('render:plan', a); }
function renderPlanBody(a){
  var plan = buildPlan(a), h=[];
  h.push('<div class="card"><h2><span class="k">STEP 03</span>実行策</h2>'
    +'<p class="hint">診断結果から自動で組み立てた案です。順序は〈安全 → 承認 → 自治〉。この順を飛ばして自治を先に始めると、決定権を持つ中核層が強くなり、周辺との差が開きます。チェックは印刷用で、保存はされません。</p>'
    +'<div class="row noprint" style="margin-top:14px"><button type="button" class="btn ghost sm" onclick="window.print()">印刷する</button></div></div>');

  plan.forEach(function(g){
    h.push('<div class="card phase"><div class="phase-h"><span class="pn">PHASE '+g.phase.id+'</span>'
      +'<span class="pt">'+g.phase.name+'</span><span class="pw">'+g.phase.when+'</span></div>');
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
    if(o.withItems){ var d=alt({withItems:false}); if(d>0) tips.push('「質問項目の文言を添える」を外す（約'+d.toLocaleString()+'文字減る）'); }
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
    +'<label style="margin-left:14px"><input type="checkbox" id="optItems"> 質問項目の文言を添える（AIの解釈精度が上がります）</label>'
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
function go(i){
  $$('section.step').forEach(function(s,k){ s.classList.toggle('on', k===i); });
  $$('nav.rail button').forEach(function(b,k){ b.setAttribute('aria-current', k===i?'true':'false'); });
  window.scrollTo({top:0, behavior:'smooth'});
  emit('step', i);
}
$$('nav.rail button').forEach(function(b){
  b.addEventListener('click', function(){ if(!b.disabled) go(+b.dataset.go); });
});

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
    $('#btnPdfRaw').textContent = two ? '今回のPDFを読み込む' : 'PDFを読み込む';
  });
});

$('#btnRead').addEventListener('click', function(){
  var raw = $('#raw').value;
  if(!raw.trim()){ msg('データが空です。帳票の行を貼り付けてください。', false); return; }
  var res = parse(raw);
  if(res.pupils.length < 2){
    msg('読み取れた児童が'+res.pupils.length+'人です。1行に1人、1〜4の数字が39個（または「計」列を含む47個）並んでいるか確かめてください。', false);
    return;
  }
  var cuts = { a: +$('#cutA').value || 19, h: +$('#cutH').value || 11 };
  var norms = readNorms();
  var a = analyze(res.pupils, norms, cuts);
  var extra = '';

  if(currentMode()==='two'){
    var pRaw = $('#rawPrev').value;
    if(!pRaw.trim()){ msg('「2回分を比べる」が選ばれていますが、前回の帳票が空です。', false); return; }
    var pres = parse(pRaw);
    if(pres.pupils.length < 2){ msg('前回の帳票から読み取れた児童が'+pres.pupils.length+'人です。形式を確かめてください。', false); return; }
    var pa = analyze(pres.pupils, norms, cuts);
    a.cmp = compare(pa, a);
    state.prev = pa;
    extra = ' 前回分'+pres.pupils.length+'名と突き合わせ、'+a.cmp.pairs.length+'名を比較しました。';
  } else { state.prev = null; }

  state.pupils = res.pupils; state.skipped = res.skipped;
  state.norms = norms; state.cuts = cuts; state.analysis = a;

  renderDiag(a); renderPlan(a); renderPrompt(a);
  $$('nav.rail button').forEach(function(b){ b.disabled=false; });
  emit('analyzed', a);

  msg(res.pupils.length+'名を読み取りました。'+extra
    + (res.skipped.length ? ' '+res.skipped.length+'行は数字の並びが合わず読み飛ばしました（'+res.skipped.map(function(s){return s.line+'行目';}).join('、')+'）。見出し行や合計行なら問題ありません。' : ''), true);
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
$('#btnClear').addEventListener('click', function(){
  $('#raw').value=''; $('#rawPrev').value='';
  $('#parseMsg').innerHTML=''; $('#msg-raw').innerHTML=''; $('#msg-rawPrev').innerHTML='';
});

/* ══ 11. 見本データ（架空・自動生成） ══ */
$('#btnSample').addEventListener('click', function(){
  var two = currentMode()==='two';
  $('#raw').value = makeSample(1);
  if(two) $('#rawPrev').value = makeSample(0);
  $('#parseMsg').innerHTML = '<div class="flash ok">架空の見本データ28名'
    + (two ? '（前回・今回の2回分）' : '')
    + 'を入れました。実在の学級のものではありません。「読み取って診断する」を押してください。</div>';
});
function readPdf(file, target){
  var box = $('#msg-'+target.id);
  if(file.type && file.type!=='application/pdf' && !/\.pdf$/i.test(file.name||'')){
    box.innerHTML = '<div class="flash bad">PDFではないファイルです（'+esc(file.name||'')+'）。全体表のPDFを選んでください。</div>';
    return;
  }
  box.innerHTML = '<div class="flash ok">読み取っています…</div>';
  var fr = new FileReader();
  fr.onload = function(){
    var buf = new Uint8Array(fr.result);
    import(new URL('vendor/pdf.min.mjs', document.baseURI).href).then(function(pdfjs){
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', document.baseURI).href;
      return pdfjs.getDocument({data:buf}).promise;
    }).then(function(doc){
      var pages=[]; for(var p=1;p<=doc.numPages;p++) pages.push(p);
      return Promise.all(pages.map(function(p){
        return doc.getPage(p).then(function(pg){ return pg.getTextContent(); });
      }));
    }).then(function(contents){
      var all=[];
      contents.forEach(function(tc){
        tc.items.forEach(function(i){
          var s=(i.str||'').trim();
          if(s) all.push({s:s, x:i.transform[4], y:i.transform[5], w:i.width||0});
        });
      });
      var lines = pdfToTsv(all);
      if(!lines.length){
        box.innerHTML = '<div class="flash bad">児童の行が見つかりませんでした。画像として取り込まれたPDF（スキャンしたもの）は読めません。Excelからの貼り付けをお使いください。</div>';
        return;
      }
      target.value = lines.join('\n');
      var where = target.id==='rawPrev' ? '前回（1回目）' : (currentMode()==='two' ? '今回（2回目）' : 'この');
      box.innerHTML = '<div class="flash ok">「'+esc(file.name||'PDF')+'」から'+lines.length+'行を読み取り、'
        +where+'の欄に入れました。'
        +'出席番号は帳票に文字として入っていないため、表の並び順をそのまま番号としています。'
        +'名簿順でない場合は、番号の列を直してから診断してください。</div>';
    }).catch(function(e){
      box.innerHTML = '<div class="flash bad">PDFを読めませんでした。'
        + (/Failed to fetch|import|Cannot find|dynamically imported/i.test(String(e))
           ? 'このページと同じ場所に vendor/pdf.min.mjs と vendor/pdf.worker.min.mjs を置いてください。置かなくても、Excelからの貼り付けはそのまま使えます。'
           : esc(String((e && e.message) || e)))
        + '</div>';
    });
  };
  fr.readAsArrayBuffer(file);
}
(function(){
  /* 読み込み先は「押したボタン」「ドロップした欄」で決める。
     フォーカス位置で推測すると、ボタンを押した時点でフォーカスがボタンに移るため
     常に今回の欄に入ってしまう（以前の不具合）。 */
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
    if(f && id) readPdf(f, $('#'+id));
  });

  $$('.feed').forEach(function(zone){
    var depth = 0;
    zone.addEventListener('dragenter', function(e){ e.preventDefault(); depth++; zone.classList.add('over'); });
    zone.addEventListener('dragover',  function(e){ e.preventDefault(); });
    zone.addEventListener('dragleave', function(){ if(--depth<=0){ depth=0; zone.classList.remove('over'); } });
    zone.addEventListener('drop', function(e){
      e.preventDefault(); depth=0; zone.classList.remove('over');
      var f = e.dataTransfer && e.dataTransfer.files[0];
      if(f) readPdf(f, $('#'+zone.getAttribute('data-target')));
    });
  });

  /* 欄の外に落としたPDFをブラウザが開いてしまわないようにする */
  ['dragover','drop'].forEach(function(ev){
    window.addEventListener(ev, function(e){
      if(!e.target.closest || !e.target.closest('.feed')) e.preventDefault();
    });
  });
})();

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
