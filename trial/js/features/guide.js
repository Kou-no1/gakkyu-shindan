/* 使い方ガイド・用語集（guide）
   差し込み口：#ft-guide（見出しの下）と #ft-glossary（ページ末尾）
   本体とのやり取りは window.GS だけを使う（README の「機能の足し方」）。
   ・はじめての方へ（折りたたみ。開閉は保存しない）
   ・用語集（<dialog>。検索・Esc・フォーカス戻し）
   ・画面の用語の横に「?」を足す（要素を足すだけ。描き直しのたびに差し直す）
   ・「?」キーで用語集／同僚への紹介用の1枚（GS.printHTML）
   保存はしない・通信はしない。 */
(function(){
'use strict';
var GS = window.GS;
if(!GS) return;
var esc = GS.esc;

/* ══ 用語集の本文 ══
   id／term（見出し）／kw（検索用の別名）／p（段落。各2〜4文）／list（箇条書き）／tool（「このツールでは」の段落）
   数値はコードの実際の値に合わせてある（core.js の DOMAINS・analyze・prescribe・detectConcerns）。 */
var TERMS = [
 {id:'sat', term:'学級生活満足群', kw:'満足群 4群 承認 被侵害 右上',
  p:['承認得点が高く、被侵害得点が低い児童の群です。学級の中に居場所があり、意欲的に過ごせている状態とされます。'],
  tool:'このツールでは、承認得点が基準値以上で、かつ被侵害得点が基準値以下の児童を満足群と数えます（既定は承認19点以上・被侵害11点以下）。帳票に4群の記載があれば、それをそのまま使います。'},
 {id:'unappr', term:'非承認群', kw:'4群 承認 左下',
  p:['被侵害得点は低いものの、承認得点も低い児童の群です。いやな思いをする不安は少ない一方で、学級の中で認められている実感が乏しい状態とされます。','目立たないぶん見落としやすいので、日常の観察とあわせて声をかけるきっかけを探します。'],
  tool:'このツールでは、承認得点が基準値未満で、被侵害得点が基準値以下の児童です。'},
 {id:'harmg', term:'侵害行為認知群', kw:'侵害群 4群 被侵害 右下',
  p:['承認得点は高いものの、被侵害得点も高い児童の群です。意欲が高く自己主張もある児童が、友達との摩擦の中でいやな思いをしている場合と、実際に嫌がらせを受けている場合の両方があり得ます。','どちらなのかは、得点だけでは決められません。本人からの聞き取りで確かめます。'],
  tool:'このツールでは、承認得点が基準値以上で、被侵害得点が基準値を超える児童です。画面では「侵害群」と略すことがあります。'},
 {id:'unsat', term:'学級生活不満足群', kw:'不満足群 4群 承認 被侵害 左上',
  p:['承認得点が低く、被侵害得点が高い児童の群です。学級の中で認められている実感が乏しく、いやな思いもしている状態とされ、学級への適応に困難を抱えていることが多い群です。','個別の確認と支援を優先します。'],
  tool:'このツールでは、承認得点が基準値未満で、被侵害得点が基準値を超える児童です。この群の割合は、学級の段階の推定と、自己開示の上限の判断にも使います。'},
 {id:'appr', term:'承認得点', kw:'承認 項目10 項目15 認められ',
  p:['友達や先生から認められている、役に立っているという感覚を表す得点です。高いほどよい状態です。'],
  tool:'このツールでは、項目10〜15の6項目（24点満点）の合計です。承認得点が基準値未満で、対人スキルが学級平均以上の児童には、「貢献しているのに認められていない」という所見を付けます。'},
 {id:'harm', term:'被侵害得点', kw:'被侵害 いじめ 項目16 項目21 逆転',
  p:['いやなことをされたり言われたりしている感覚を表す得点です。承認得点とは逆に、高いほど問題がある状態です。','得点が高いことは、いじめがあるとは限りませんが、あるかもしれないというサインとして扱います。'],
  tool:'このツールでは、項目16〜21の6項目（24点満点）の合計です。項目の中で最高値（4点）が2つ以上ある児童は、所見を「至急」にします。'},
 {id:'will', term:'学校生活意欲（友達関係・学習意欲・学級の雰囲気）', kw:'意欲 友達関係 学習意欲 学級の雰囲気 項目1 36点',
  p:['学校生活への意欲を、友達関係・学習意欲・学級の雰囲気の3つの領域から見る尺度です。高いほど意欲的に過ごせていることを示します。','友達関係は友達との関わり、学習意欲は学習への前向きさ、学級の雰囲気は学級の居心地の受け止めを表します。'],
  tool:'このツールでは、項目1〜3が友達関係、4〜6が学習意欲、7〜9が学級の雰囲気で、各12点、合計36点です。個人の合計が24点以下で「要確認」、18点以下で「至急」の所見を付けます。'},
 {id:'skill', term:'配慮のスキル・関わりのスキル', kw:'対人スキル 配慮 関わり ソーシャルスキル 項目24 項目32',
  p:['学級での人との関わり方を、2つの面から見る尺度です。配慮のスキルは、相手の気持ちや立場を考えて、気持ちよく過ごせるようにする行動を指します。','関わりのスキルは、自分から人に声をかける、意見を言う、誘うなど、人と関係をつくる行動を指します。'],
  tool:'このツールでは、項目24〜31が配慮、32〜39が関わりで、各32点です。2つの合計を「対人スキル計」（64点満点）として扱います。関わりのスキルが20点以下の児童には、役割を先に決めるなどの支えを勧めます。'},
 {id:'net', term:'ネットいじめ', kw:'SNS ネット 項目22 項目23 逆転',
  p:['SNSなどのネット上で、いやな内容を書かれたり、グループから外されたりすることを問う項目です。被侵害の項目と同じく、高いほど問題がある向きです。','端末やアプリの中の出来事は見えにくいので、回答があれば記録の保全が先になります。'],
  tool:'このツールでは、項目22・23の2項目（8点満点）です。どちらかが3点以上の児童は、所見を「至急」にします。'},
 {id:'norm', term:'全国平均', kw:'平均 基準 比較 norm 帳票',
  p:['学級の平均を、全国の平均と比べて見るための基準です。学年や帳票の版によって値が違うことがあります。'],
  tool:'このツールには領域ごとの既定値が入っています（友達関係10.1・学習意欲9.6・学級の雰囲気10.0・承認19.5・被侵害11.1・ネットいじめ2.1・配慮27.8・関わり24.3）。高学年版の一例なので、お手元の帳票に印字された「全」の値を、STEP 01 の欄で入れ直してください。'},
 {id:'cut', term:'4群の判定基準', kw:'基準値 承認19 被侵害11 閾値 しきい値 変え方 推定',
  p:['4群は、承認得点と被侵害得点を、それぞれ基準値で分けて決めます。基準値は帳票の版で変わることがあります。'],
  tool:'このツールの既定は、承認得点が19点以上なら承認あり、被侵害得点が11点以下なら侵害なしです。STEP 01 の「判定の基準」の2つの欄（6〜24点）で変えられます。帳票に4群の列があるときは、基準値を使わずその列を優先します。'},
 {id:'rev', term:'逆転項目', kw:'逆転 項目16 項目23 高いほど問題 向き',
  p:['点数が高いほど問題がある向きの項目です。多くの項目は高いほどよい状態ですが、いやな経験を問う項目は向きが逆になります。','平均を見比べるとき、向きをそろえずに読むと、よい変化と悪い変化を取り違えます。'],
  tool:'このツールでは、項目16〜23（被侵害・ネットいじめ）が逆転項目です。全国平均と比べるときも、これらは低いほうがよい向きで読みます。'},
 {id:'flag', term:'「該当」の数え方', kw:'該当 該当者 該当人数 2点以下 3点以上',
  p:['項目ごとに、困りごとのサインが出ている児童を数えた人数です。得点の高低ではなく、項目ごとに「該当するかどうか」を見ます。'],
  tool:'このツールでは、肯定的な項目（1〜15、24〜39）は2点以下、逆転項目（16〜23）は3点以上を該当として数えます。「該当者が多い項目」は、この人数が多い順です。'},
 {id:'stage', term:'学級集団の発達段階', kw:'発達段階 混沌 緊張期 小集団 中集団 全体集団 自治的集団 段階 推定',
  p:['学級集団が、混沌・緊張期、小集団形成期、中集団形成期、全体集団成立期、自治的集団成立期の順に育っていくという考え方です。段階によって、有効な働きかけが変わります。','段階は、満足群と不満足群の割合から見当をつけるもので、実際の学級の様子とあわせて判断します。'],
  tool:'このツールでは、満足群と不満足群の割合から、次のように推定します。自治的集団成立期は、全体集団成立期とまとめて扱います。',
  list:['満足群が70%以上で、不満足群が8%以下：全体集団成立期〜自治的集団','満足群が55%以上で、不満足群が22%以下：中集団形成期（後半）','満足群が40%以上：小集団形成期','それ以外：混沌・緊張期〜小集団形成期']},
 {id:'open', term:'自己開示のレベルと安全の門', kw:'自己開示 レベル 上限 安全 門 見送る 見送り',
  p:['自己開示は、自分の気持ちや経験を人に話すことです。関係が育っていない学級で深い自己開示を求めると、かえって傷つく児童が出ます。','そこで、エクササイズごとに自己開示の度合いを決め、学級の状態に合うものだけを出します。'],
  tool:'このツールでは、自己開示をレベル0（なし）〜3（深い）で表します。学級ごとの上限は、被侵害の学級平均が全国平均を上回る、不満足群が4分の1以上、段階が小集団形成期以前、のいずれかで1にします。侵害行為認知群と不満足群の合計が4分の1以上なら2、それ以外は2で、自治的集団の段階のときだけ3です。エクササイズの最低段階か自己開示のレベルが学級を超えるものは「今は見送るもの」に回します。この二重の確認を安全の門と呼んでいます。'},
 {id:'sge', term:'構成的グループエンカウンター（SGE）とシェアリング', kw:'SGE エンカウンター シェアリング ふれあい 本音',
  p:['構成的グループエンカウンター（SGE）は、課題（エクササイズ）を通して、ふれあいや本音の交流を体験し、自己理解と他者理解を深める集団体験です。','シェアリングは、エクササイズのあとに、感じたことや気づいたことを語り合い、分かち合う時間です。ここで体験が意味づけられます。'],
  tool:'このツールでは、種類が「SGE」のエクササイズに、シェアリングの問いを付けています。自己開示のレベルは、エクササイズごとに0〜3で示しています。'},
 {id:'sst', term:'ソーシャルスキルトレーニング（SST）の5段階', kw:'SST スキル 教示 モデリング リハーサル フィードバック 定着化',
  p:['ソーシャルスキルトレーニング（SST）は、人との関わりに必要な行動を、練習して身につけるものです。次の5段階で進めます。'],
  list:['教示：そのスキルが何で、なぜ必要かを言葉で伝える','モデリング：よい例（と、よくない例）を見せる','リハーサル：実際にやってみる','フィードバック：よかった点を伝え、直す点を示す','定着化：日常の場面で使う機会をつくり、繰り返す'],
  tool:'このツールの種類「SST」のエクササイズも、この流れ（教示・モデル・練習・返し・定着）で手順を書いています。'},
 {id:'pa', term:'プロジェクトアドベンチャー（PA）、協同課題', kw:'PA 協同課題 ペーパータワー 協力 課題解決 アドベンチャー',
  p:['プロジェクトアドベンチャー（PA）は、班で協力して課題を解決する体験を通して、関係づくりを進める活動です。','協同課題は、そうした「みんなで協力して取り組む課題」のことです。話すことより動くことが中心なので、自己開示の負担が小さくなります。'],
  tool:'このツールでは、自己開示が「なし」または「浅い」の活動を中心に「協同課題」の種類にまとめ、関係が浅い学級の最初の足場として出します。PAに由来するものを含みます。'},
 {id:'concern', term:'所見の「至急・要確認・気に留める」', kw:'所見 至急 要確認 気に留める 目を配りたい児童 重い順 判断',
  p:['児童ごとの回答のパターンから、機械的に付けた確認の優先度です。診断ではなく、教員が見るべき順を示すための目安です。'],
  tool:'このツールでは、次のように付けます。ひとりに複数の所見があるときは、いちばん重いものをその児童の所見にします。判断は教員が行ってください。いじめや不登校の疑いは、担任ひとりで抱えず、校内の組織で扱います。',
  list:['至急：被侵害の最高値が2項目以上／ネットいじめが3点以上／「暴力の経験」が最高値／学校生活意欲が18点以下','要確認：学校生活意欲が24点以下／「暴力の経験」が3点／「からかいによる居づらさ」が3点以上／貢献しているのに認められていない／学級の雰囲気が7点以下','気に留める：「嫌がらせの経験」が3点以上／孤立やグループの残りが3点以上／関わりのスキルが20点以下']},
 {id:'navi', term:'学級づくり実践ナビ', kw:'実践ナビ 活動カード manabitane 近い活動 リンク',
  p:['同じ作者の別サイトです。学級づくりの活動をカードにまとめています。'],
  tool:'このツールでは、実行策に近い活動のカードを「近い活動」として案内します。リンクに載せるのはカードのIDだけで、氏名・得点・学級の情報は含みません。リンクを開くまで、外部には何も送りません。'}
];
var BYID = {}; TERMS.forEach(function(t){ BYID[t.id] = t; });

/* ══ 小さな道具 ══ */
function h(tag, cls, html){ var e = document.createElement(tag); if(cls) e.className = cls; if(html!=null) e.innerHTML = html; return e; }
function isTyping(el){
  if(!el) return false;
  var t = (el.tagName||'').toLowerCase();
  return t==='input' || t==='textarea' || t==='select' || el.isContentEditable === true;
}

/* ══ はじめての方へ ══ */
var guideBuilt = false;
function buildGuide(){
  var slot = GS.$('#ft-guide');
  if(!slot || guideBuilt) return;
  guideBuilt = true;
  slot.innerHTML =
   '<div class="gd-bar">'+
    '<details class="gd-panel" id="gd-panel">'+
     '<summary class="gd-sum"><span class="gd-sum-t">はじめての方へ</span><span class="gd-sum-s">使い方は4ステップ。通しで10分ほど</span></summary>'+
     '<div class="gd-body">'+
      '<ol class="gd-steps">'+
       '<li><span class="gd-sn">01 貼る</span><span class="gd-st">約1分</span><span class="gd-sd">WEBQUの全体表を、Excelからコピーして貼り付ける。</span></li>'+
       '<li><span class="gd-sn">02 読む</span><span class="gd-st">約3分</span><span class="gd-sd">学級の状態と、目を配りたい児童を見る。</span></li>'+
       '<li><span class="gd-sn">03 動く</span><span class="gd-st">約5分</span><span class="gd-sd">学級に合うエクササイズと6週間の案を選ぶ。</span></li>'+
       '<li><span class="gd-sn">04 渡す</span><span class="gd-st">約2分</span><span class="gd-sd">氏名も学校名も入らない相談文を、AIに渡す。</span></li>'+
      '</ol>'+
      '<p class="gd-note">時間は慣れた人の目安です。</p>'+
      '<h3 class="gd-h">保存も送信もしません</h3>'+
      '<p class="gd-p">処理はすべてこのブラウザの中で行い、外部には何も送りません。入力も結果も保存しないので、タブを閉じるとすべて消えます。残したいときは、書き出しや印刷をしてください。相談文には氏名も学校名も入らず、児童は出席番号だけで示します。</p>'+
      '<h3 class="gd-h">全体表の入れ方</h3>'+
      '<ul class="gd-ul">'+
       '<li><b>Excelから貼り付ける。</b>児童の行だけを選んでコピーし、STEP 01 の枠に貼る。1行に1人。氏名の列は入っていてもよい。</li>'+
       '<li><b>PDF・CSV・TSVを読み込む。</b>「ファイルを読み込む」を押すか、ファイルを枠にドロップする。</li>'+
       '<li><b>2回分を比べる。</b>「読み取り方」で「2回分を比べる」を選び、前回と今回を入れる。出席番号で突き合わせて、変化を見る。</li>'+
      '</ul>'+
      '<div class="gd-try">'+
       '<button type="button" class="btn sm" id="gd-sample">見本データで試す</button>'+
       '<button type="button" class="btn ghost sm" id="gd-open">用語集を開く</button>'+
       '<span class="gd-try-s" id="gd-try-s" role="status"></span>'+
      '</div>'+
      '<p class="gd-note">見本は架空のデータです。「?」キーでも用語集が開きます。</p>'+
     '</div>'+
    '</details>'+
    '<div class="gd-tools"><button type="button" class="btn ghost sm" id="gd-gl-btn" aria-haspopup="dialog">用語集</button>'+
     '<button type="button" class="btn ghost sm" id="gd-print">同僚への紹介用に印刷</button></div>'+
   '</div>';
  GS.$('#gd-sample').addEventListener('click', trySample);
  GS.$('#gd-open').addEventListener('click', function(e){ openGlossary(null, e.currentTarget); });
  GS.$('#gd-gl-btn').addEventListener('click', function(e){ openGlossary(null, e.currentTarget); });
  GS.$('#gd-print').addEventListener('click', printIntro);
}

function trySample(){
  var s = GS.$('#gd-try-s');
  var b = GS.$('#btnSample'), r = GS.$('#btnRead');
  if(!b || !r){ if(s) s.textContent = '見本ボタンが見つかりません。'; return; }
  if(GS.go) GS.go(0);
  b.click();
  if(s) s.textContent = '見本を入れました。次に「読み取って診断する」を押してください。';
  try{ r.scrollIntoView({block:'center'}); }catch(e){}
  try{ r.focus({preventScroll:true}); }catch(e){ r.focus(); }
}

/* ══ 用語集 ══ */
var dlg = null, ui = {}, lastOpener = null, lastKey = null;

function termHTML(t){
  var s = '<section class="gd-term" id="gd-t-'+esc(t.id)+'" data-id="'+esc(t.id)+'">'+
    '<h3 class="gd-th" tabindex="-1">'+esc(t.term)+'</h3>';
  (t.p||[]).forEach(function(x){ s += '<p>'+esc(x)+'</p>'; });
  if(t.tool) s += '<p class="gd-tool"><span class="gd-tk">このツールでは</span>'+esc(t.tool.replace(/^このツールでは、?/, ''))+'</p>';
  if(t.list){ s += '<ul class="gd-tl">'; t.list.forEach(function(x){ s += '<li>'+esc(x)+'</li>'; }); s += '</ul>'; }
  return s + '</section>';
}
function buildGlossary(){
  if(dlg) return dlg;
  var slot = GS.$('#ft-glossary');
  if(!slot) return null;
  slot.innerHTML =
   '<dialog class="gd-dlg" id="gd-dlg" aria-labelledby="gd-dlg-t">'+
    '<div class="gd-dh">'+
     '<h2 id="gd-dlg-t">用語集</h2>'+
     '<button type="button" class="btn ghost sm" id="gd-close">閉じる（Esc）</button>'+
    '</div>'+
    '<div class="gd-sr">'+
     '<label for="gd-q" class="gd-sl">用語をさがす</label>'+
     '<input type="search" id="gd-q" class="gd-qi" autocomplete="off" spellcheck="false" placeholder="例：満足群、該当、自己開示">'+
     '<span class="gd-cnt" id="gd-cnt" role="status" aria-live="polite"></span>'+
    '</div>'+
    '<div class="gd-list" id="gd-list">'+TERMS.map(termHTML).join('')+'</div>'+
    '<p class="gd-none" id="gd-none" hidden>当てはまる用語がありません。ことばを短くしてみてください。</p>'+
    '<p class="gd-foot">Q-Uは河村茂雄氏が開発し図書文化社が発行する検査、WEBQUは株式会社WEBQU教育サポートのサービスです。本ツールはこれらとは別の非公式の道具で、質問項目の文言は収録していません。ここでの説明は一般的な理解にもとづく簡単なものです。くわしくは公式の資料をご覧ください。</p>'+
   '</dialog>';
  dlg = GS.$('#gd-dlg');
  ui.q = GS.$('#gd-q'); ui.cnt = GS.$('#gd-cnt'); ui.none = GS.$('#gd-none'); ui.list = GS.$('#gd-list');
  ui.secs = Array.prototype.slice.call(dlg.querySelectorAll('.gd-term'));
  ui.hay = ui.secs.map(function(sec){ var t = BYID[sec.getAttribute('data-id')]; return norm([t.term, t.kw||'', (t.p||[]).join(''), t.tool||'', (t.list||[]).join('')].join(' ')); });
  GS.$('#gd-close').addEventListener('click', function(){ dlg.close(); });
  ui.q.addEventListener('input', function(){ filter(ui.q.value); });
  ui.q.addEventListener('keydown', function(e){ if(e.key==='Escape'){ e.preventDefault(); dlg.close(); } });   // 検索欄の Esc は入力消去より閉じるを優先
  dlg.addEventListener('click', function(e){ if(e.target === dlg) dlg.close(); });   // 外側（背景）を押したとき
  dlg.addEventListener('close', onClose);
  filter('');
  return dlg;
}
function norm(s){
  return String(s).toLowerCase().replace(/[ァ-ヶ]/g, function(c){ return String.fromCharCode(c.charCodeAt(0)-0x60); })
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, function(c){ return String.fromCharCode(c.charCodeAt(0)-0xFEE0); }).replace(/\s+/g,'');
}
function filter(q){
  var words = String(q||'').split(/[\s　]+/).map(norm).filter(Boolean), n = 0;
  ui.secs.forEach(function(sec, i){
    var ok = words.every(function(w){ return ui.hay[i].indexOf(w) >= 0; });
    sec.hidden = !ok; if(ok) n++;
  });
  ui.none.hidden = n > 0;
  ui.cnt.textContent = words.length ? (n+'件') : ('全'+n+'件');
}
function openGlossary(id, opener){
  if(!buildGlossary()) return;
  if(dlg.open){ if(id) showTerm(id); return; }
  lastOpener = opener || document.activeElement;
  lastKey = (lastOpener && lastOpener.getAttribute && lastOpener.getAttribute('data-gd-open')) || null;
  ui.q.value = ''; filter('');
  dlg.showModal();
  if(id){ showTerm(id); } else { ui.q.focus(); }
}
function showTerm(id){
  var sec = dlg.querySelector('#gd-t-'+id);
  if(!sec) return;
  ui.q.value = ''; filter('');
  ui.secs.forEach(function(s){ s.classList.remove('gd-hit'); });
  sec.classList.add('gd-hit');
  var hd = sec.querySelector('.gd-th');
  try{ hd.focus({preventScroll:true}); }catch(e){ hd.focus(); }
  try{ sec.scrollIntoView({block:'start'}); }catch(e){}
}
function onClose(){
  var back = lastOpener;
  if(!back || !document.contains(back)){                     // 描き直しで消えていたら、同じ用語の「?」を探す
    back = (lastKey && document.querySelector('[data-gd-open="'+lastKey+'"]')) || GS.$('#gd-gl-btn');
  }
  if(back && back.focus){ try{ back.focus(); }catch(e){} }
  lastOpener = null; lastKey = null;
}

/* ══ 画面の中の「?」 ══ */
function qbtn(key){
  var t = BYID[key];
  var b = h('button', 'gd-q');
  b.type = 'button';
  b.textContent = '?';
  b.setAttribute('data-gd-open', key);
  b.setAttribute('aria-haspopup', 'dialog');
  b.setAttribute('aria-label', '用語集：'+(t ? t.term : key));
  b.title = '用語集を開く';
  return b;
}
function hasQ(el, key){
  var n = el.nextElementSibling;
  return !!(n && n.classList.contains('gd-q') && n.getAttribute('data-gd-open') === key);
}
function after(el, key){          // el の直後に足す（既にあれば足さない）
  if(!el || hasQ(el, key)) return;
  el.insertAdjacentElement('afterend', qbtn(key));
}
function inside(el, key){         // el の末尾に足す（グリッドの列を増やしたくない所）
  if(!el) return;
  var last = el.lastElementChild;
  if(last && last.classList.contains('gd-q') && last.getAttribute('data-gd-open') === key) return;
  el.appendChild(qbtn(key));
}
var GROUP_KEY = {'満足群':'sat','非承認群':'unappr','侵害行為認知群':'harmg','不満足群':'unsat'};
var DOM_KEY = {'友達関係':'will','承認得点':'appr','被侵害得点':'harm','ネットいじめ':'net','配慮のスキル':'skill','関わりのスキル':'skill'};

function injectDiag(){
  var root = GS.$('#diagOut'); if(!root) return;
  Array.prototype.forEach.call(root.querySelectorAll('.stack ~ .row .chip'), function(c){
    var k = GROUP_KEY[c.textContent.trim()]; if(k) after(c, k);
  });
  Array.prototype.forEach.call(root.querySelectorAll('.note b'), function(b){
    if(/集団/.test(b.parentNode.textContent) && /段階/.test(b.textContent)) after(b, 'stage');
  });
  Array.prototype.forEach.call(root.querySelectorAll('.dom > span:first-child'), function(s){
    var k = DOM_KEY[s.textContent.replace(/\s*\?$/, '').trim()]; if(k) inside(s, k);
  });
  Array.prototype.forEach.call(root.querySelectorAll('h3'), function(hd){
    var t = hd.firstChild ? hd.firstChild.textContent.trim() : '';
    if(t === '4群の分布') inside(hd, 'cut');
    else if(/^8領域の学級平均/.test(t)) inside(hd, 'norm');
    else if(t === '該当者が多い項目') inside(hd, 'flag');
    else if(t === '目を配りたい児童') inside(hd, 'concern');
  });
}
function injectPlan(){
  var root = GS.$('#planOut'); if(!root) return;
  Array.prototype.forEach.call(root.querySelectorAll('.note b'), function(b){
    var t = b.textContent.trim();
    if(/集団形成期|集団成立期/.test(t)) after(b, 'stage');
    else if(/^レベル[0-3]/.test(t)) after(b, 'open');
  });
  var seen = {};
  Array.prototype.forEach.call(root.querySelectorAll('.chip'), function(c){
    var t = c.textContent.trim(), k = t==='SGE' ? 'sge' : t==='SST' ? 'sst' : t==='協同課題' ? 'pa' : null;
    if(!k || seen[k]) return;
    seen[k] = true;
    var anchor = c.closest('label') || c;       // ラベルの中ではなく、その後ろに足す
    after(anchor, k);
  });
  var meta = Array.prototype.filter.call(root.querySelectorAll('.ex-meta'), function(m){ return /自己開示/.test(m.textContent); })[0];
  if(meta) after(meta, 'open');
  var tag = root.querySelector('.an-tag');
  if(tag) after(tag, 'navi');
}
function injectAll(){
  try{ injectDiag(); injectPlan(); }catch(e){ if(window.console) console.error('[guide]', e); }
}

/* ══ 同僚への紹介用の1枚 ══ */
function printIntro(){
  var html =
   '<div class="gd-sheet">'+
    '<h1>学級診断ノート</h1>'+
    '<p class="gd-sl1">WEBQU（Q-U）の全体表から、学級の診断・実行策・AIに渡す匿名の相談文を作る道具です。</p>'+
    '<h2>何ができるか</h2>'+
    '<ul>'+
     '<li>4群の分布と、学級集団の発達段階の見当を示す。</li>'+
     '<li>目を配りたい児童を、確認の優先度順に並べる。個人カルテも見られる。</li>'+
     '<li>学級に合うエクササイズ（SGE・SST・協同課題）と、6週間の案を組み立てる。</li>'+
     '<li>氏名も学校名も入らない相談文を作り、AIに渡せる。2回分の比較もできる。</li>'+
    '</ul>'+
    '<h2>データは外に出ません</h2>'+
    '<p>処理はすべて、使っている端末のブラウザの中で行います。外部への送信も、保存もしません。タブを閉じると、入力も結果もすべて消えます。</p>'+
    '<h2>使い方</h2>'+
    '<ol>'+
     '<li>WEBQUの全体表をExcelで開き、児童の行をコピーして、STEP 01 に貼り付ける（PDF・CSVの読み込みもできる）。</li>'+
     '<li>「読み取って診断する」を押し、学級の状態と、目を配りたい児童を見る。</li>'+
     '<li>STEP 03 で実行策を選び、必要なら STEP 04 の相談文をAIに渡す。</li>'+
    '</ol>'+
    '<h2>お使いになる前に</h2>'+
    '<ul>'+
     '<li>診断は、教員の判断を置き換えるものではありません。日常の観察とあわせて読んでください。</li>'+
     '<li>いじめや不登校の疑いがあるときは、担任ひとりで抱えず、校内の組織で対応してください。</li>'+
     '<li>Q-Uは河村茂雄氏が開発し図書文化社が発行する検査、WEBQUは株式会社WEBQU教育サポートのサービスです。本ツールはこれらとは別の非公式の道具で、質問項目の文言は収録していません。</li>'+
    '</ul>'+
   '</div>';
  GS.printHTML(html, '学級診断ノート 紹介');
}

/* ══ つなぐ ══ */
buildGuide();
buildGlossary();
injectAll();
['analyzed','render:diag','render:plan','render:prompt'].forEach(function(n){ GS.on(n, injectAll); });

document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('.gd-q');
  if(!b) return;
  e.preventDefault(); e.stopPropagation();
  openGlossary(b.getAttribute('data-gd-open'), b);
});
document.addEventListener('keydown', function(e){
  if(e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if(isTyping(e.target) || isTyping(document.activeElement)) return;
  if(document.querySelector('dialog[open]')) return;
  e.preventDefault();
  openGlossary(null, document.activeElement);
});

GS.glossary = { open:function(id){ openGlossary(id || null, document.activeElement); }, terms:TERMS };
})();
