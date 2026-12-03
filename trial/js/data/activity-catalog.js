/* 実践ナビ（学級づくり実践ナビ）のカード一覧の写し ── 生成物。手で直さない。
   取得元：https://manabitane.jp/activity-portal/（実践ナビのリポジトリの catalog.js）
   版　　：catalog version 1／commit d188c18（2026-10-28）
   再生成：node tools/build-activity-catalog.mjs <実践ナビのディレクトリ>（手順はスクリプトの先頭）
   実行時に通信して取りに行かない（送信計器の約束を守るため）。
   noviceReady は実践ナビの値。null は未設定（短い切り替え活動・指導のコツ）。 */
window.GS_ACTIVITY_CATALOG = {
  "source": {
    "name": "学級づくり実践ナビ",
    "url": "https://manabitane.jp/activity-portal/",
    "file": "activity-portal/catalog.js",
    "catalogVersion": 1,
    "commit": "d188c18",
    "commitDate": "2026-10-28"
  },
  "version": "1-d188c18",
  "count": 50,
  "categories": [
    {
      "id": "PA",
      "label": "PA"
    },
    {
      "id": "SGE",
      "label": "SGE"
    },
    {
      "id": "SST",
      "label": "SST"
    },
    {
      "id": "CALM",
      "label": "短い切り替え活動"
    },
    {
      "id": "TIP",
      "label": "指導のコツ"
    }
  ],
  "issues": [
    {
      "id": "listen",
      "label": "話を聞けない"
    },
    {
      "id": "switch",
      "label": "切り替えが遅い"
    },
    {
      "id": "routine",
      "label": "朝・給食・帰りの会"
    },
    {
      "id": "conflict",
      "label": "言い争い・悪口"
    },
    {
      "id": "cooperate",
      "label": "協力してほしい"
    }
  ],
  "stages": [
    {
      "id": "now",
      "label": "今、その場で整える"
    },
    {
      "id": "routine",
      "label": "毎日の手順を育てる"
    },
    {
      "id": "grow",
      "label": "力と関係を育てる"
    }
  ],
  "activities": [
    {"id":"pa01","category":"PA","title":"ヘリウムリング","catchphrase":"なぜか棒が上がっていく！協力の本質が見える定番","duration":15,"grades":["中学年","高学年"],"groupSize":["4人班","班複数"],"aims":["関係づくり","合意形成","課題解決"],"issues":["listen","cooperate"],"stage":"grow","noviceReady":true,"difficulty":2},
    {"id":"pa02","category":"PA","title":"パイプライン","catchphrase":"一人では絶対に運べない。全員が主役になる活動","duration":25,"grades":["中学年","高学年"],"groupSize":["班複数","学級全体"],"aims":["関係づくり","合意形成","課題解決"],"issues":["listen","cooperate"],"stage":"grow","noviceReady":true,"difficulty":2},
    {"id":"pa03","category":"PA","title":"ビーイング","catchphrase":"クラスの「なりたい姿」を模造紙に描く。学級目標づくりの決定版","duration":45,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["関係づくり","合意形成","自己理解"],"issues":["routine","conflict","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"pa04","category":"PA","title":"エブリバディアップ","catchphrase":"手を取り合って一緒に立つ。信頼の第一歩","duration":10,"grades":["低学年","中学年","高学年"],"groupSize":["ペア","4人班"],"aims":["アイスブレイク","関係づくり"],"issues":["cooperate"],"stage":"grow","noviceReady":false,"difficulty":1},
    {"id":"pa05","category":"PA","title":"ブラインドスクエア","catchphrase":"目隠しでロープを正方形に。声だけが頼りのコミュニケーション","duration":25,"grades":["高学年"],"groupSize":["班複数"],"aims":["合意形成","課題解決","他者理解"],"issues":["listen","cooperate"],"stage":"grow","noviceReady":false,"difficulty":3},
    {"id":"pa06","category":"PA","title":"人間知恵の輪","catchphrase":"絡まった手をほどく。あきらめない気持ちを育てる","duration":15,"grades":["中学年","高学年"],"groupSize":["4人班","班複数"],"aims":["アイスブレイク","関係づくり","課題解決"],"issues":["cooperate"],"stage":"grow","noviceReady":false,"difficulty":2},
    {"id":"pa07","category":"PA","title":"トラストフォール","catchphrase":"専門的な安全管理の下で扱う、信頼と意思確認の活動","duration":20,"grades":["高学年"],"groupSize":["4人班","班複数"],"aims":["関係づくり","他者理解"],"issues":["cooperate"],"stage":"grow","noviceReady":false,"difficulty":3},
    {"id":"pa08","category":"PA","title":"マシュマロチャレンジ","catchphrase":"パスタでタワーを建てる。試行錯誤の楽しさを知る","duration":30,"grades":["中学年","高学年"],"groupSize":["4人班"],"aims":["課題解決","合意形成","関係づくり"],"issues":["cooperate"],"stage":"grow","noviceReady":true,"difficulty":2},
    {"id":"pa09","category":"PA","title":"キャッチ","catchphrase":"5分でできる。集中と反射のアイスブレイク","duration":5,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体","班複数"],"aims":["アイスブレイク"],"issues":["listen","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"pa10","category":"PA","title":"ジャイアントシート","catchphrase":"全員がシートに乗る。仲間を思う気持ちが試される","duration":20,"grades":["中学年","高学年"],"groupSize":["班複数","学級全体"],"aims":["課題解決","合意形成","関係づくり"],"issues":["cooperate"],"stage":"grow","noviceReady":false,"difficulty":2},
    {"id":"sge01","category":"SGE","title":"いいとこ探し","catchphrase":"友達の良さを書いて渡す。自己肯定感が育つ定番","duration":30,"grades":["低学年","中学年","高学年"],"groupSize":["4人班","学級全体"],"aims":["他者理解","自己理解","関係づくり"],"issues":["conflict","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"sge02","category":"SGE","title":"質問ジャンケン","catchphrase":"勝ったら質問できる。自然に相手を知れる","duration":15,"grades":["低学年","中学年","高学年"],"groupSize":["ペア","班複数"],"aims":["アイスブレイク","他者理解"],"issues":["listen","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"sge03","category":"SGE","title":"二者択一","catchphrase":"どっち派？で動いて話す。違いを楽しむ","duration":20,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["他者理解","自己理解","アイスブレイク"],"issues":["conflict","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"sge04","category":"SGE","title":"アドジャン","catchphrase":"指の数で話題が決まる。話すきっかけづくり","duration":15,"grades":["中学年","高学年"],"groupSize":["4人班"],"aims":["アイスブレイク","他者理解"],"issues":["listen","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"sge05","category":"SGE","title":"私は誰でしょう","catchphrase":"自己紹介カードから当てる。全員に注目が集まる","duration":25,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["他者理解","アイスブレイク"],"issues":["listen","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"sge06","category":"SGE","title":"ホットシート","catchphrase":"一人が主役になる時間。認められる体験を全員に","duration":20,"grades":["中学年","高学年"],"groupSize":["4人班"],"aims":["自己理解","他者理解","関係づくり"],"issues":["conflict","cooperate"],"stage":"grow","noviceReady":false,"difficulty":2},
    {"id":"sge07","category":"SGE","title":"サイコロトーキング","catchphrase":"出た目でテーマが決まる。運まかせで気楽に話せる","duration":15,"grades":["低学年","中学年","高学年"],"groupSize":["4人班"],"aims":["アイスブレイク","他者理解"],"issues":["listen","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"sge08","category":"SGE","title":"寄せ書きシート","catchphrase":"紙を回して全員にメッセージ。一年の締めくくりに","duration":35,"grades":["中学年","高学年"],"groupSize":["学級全体"],"aims":["他者理解","関係づくり","ふりかえり"],"issues":["conflict","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"sge09","category":"SGE","title":"X（エックス）を探せ","catchphrase":"共通点を見つける。「同じだね」でつながる","duration":20,"grades":["低学年","中学年","高学年"],"groupSize":["4人班"],"aims":["アイスブレイク","他者理解","関係づくり"],"issues":["listen","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"sge10","category":"SGE","title":"気持ちの温度計","catchphrase":"今の気持ちを数字で表す。自分を見つめる時間","duration":10,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体","4人班"],"aims":["自己理解","ふりかえり"],"issues":["switch","conflict"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"sst01","category":"SST","title":"上手な断り方","catchphrase":"「イヤ」を角が立たずに伝える練習","duration":25,"grades":["低学年","中学年","高学年"],"groupSize":["ペア","4人班"],"aims":["課題解決","自己理解"],"issues":["conflict"],"stage":"grow","noviceReady":true,"difficulty":2},
    {"id":"sst02","category":"SST","title":"あたたかい言葉かけ","catchphrase":"同じ内容でも言い方で変わる。言葉の力を知る","duration":25,"grades":["低学年","中学年","高学年"],"groupSize":["ペア","4人班"],"aims":["他者理解","関係づくり"],"issues":["conflict","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"sst03","category":"SST","title":"聞き方名人","catchphrase":"うなずく・返す・確かめる。自分に合う聞き方を見つける","duration":20,"grades":["低学年","中学年","高学年"],"groupSize":["ペア"],"aims":["他者理解","関係づくり"],"issues":["listen","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"sst04","category":"SST","title":"仲間の入り方","catchphrase":"「入れて」が言えない子のための具体的な練習","duration":25,"grades":["低学年","中学年","高学年"],"groupSize":["4人班"],"aims":["関係づくり","課題解決"],"issues":["conflict","cooperate"],"stage":"grow","noviceReady":true,"difficulty":2},
    {"id":"sst05","category":"SST","title":"あやまり方","catchphrase":"「ごめん」の先にあるもの。関係を修復する力","duration":25,"grades":["低学年","中学年","高学年"],"groupSize":["ペア","4人班"],"aims":["課題解決","他者理解"],"issues":["conflict"],"stage":"grow","noviceReady":true,"difficulty":2},
    {"id":"sst06","category":"SST","title":"いかりのコントロール","catchphrase":"気持ちが強いとき、安全を守り自分に合う方法を選ぶ","duration":30,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体","4人班"],"aims":["自己理解","課題解決"],"issues":["switch","conflict"],"stage":"grow","noviceReady":true,"difficulty":2},
    {"id":"sst07","category":"SST","title":"たのみ方","catchphrase":"助けてほしいときに言える力を育てる","duration":20,"grades":["低学年","中学年","高学年"],"groupSize":["ペア"],"aims":["課題解決","関係づくり"],"issues":["routine","conflict","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"sst08","category":"SST","title":"話し合いのルール","catchphrase":"意見が対立したときにどうするか。合意形成の基礎","duration":30,"grades":["中学年","高学年"],"groupSize":["4人班"],"aims":["合意形成","課題解決"],"issues":["listen","conflict","cooperate"],"stage":"grow","noviceReady":true,"difficulty":2},
    {"id":"sst09","category":"SST","title":"気持ちの伝え方（アイメッセージ）","catchphrase":"「あなたは」ではなく「わたしは」で伝える","duration":25,"grades":["高学年"],"groupSize":["ペア","4人班"],"aims":["他者理解","課題解決","自己理解"],"issues":["conflict","cooperate"],"stage":"grow","noviceReady":true,"difficulty":2},
    {"id":"sst10","category":"SST","title":"見えない気持ちを読む","catchphrase":"表情や様子から相手の気持ちを想像する","duration":20,"grades":["低学年","中学年","高学年"],"groupSize":["4人班","学級全体"],"aims":["他者理解"],"issues":["listen","conflict","cooperate"],"stage":"grow","noviceReady":true,"difficulty":1},
    {"id":"calm01","category":"CALM","title":"声を使わないまねっこ","catchphrase":"30秒の小さな動きから、次の行動へつなぐ","duration":0.5,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["切り替え","自己調整"],"issues":["listen","switch"],"stage":"now","noviceReady":null,"difficulty":1},
    {"id":"calm02","category":"CALM","title":"聞こえる音を一つ探そう","catchphrase":"目を開けたまま、身の回りの音に気づく30秒","duration":0.5,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["切り替え","自己調整"],"issues":["listen","switch"],"stage":"now","noviceReady":null,"difficulty":1},
    {"id":"calm03","category":"CALM","title":"座ったまま、のびて準備","catchphrase":"身体を少し動かしてから、次に使う物を出す","duration":1,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["切り替え","自己調整"],"issues":["switch","routine"],"stage":"now","noviceReady":null,"difficulty":1},
    {"id":"calm04","category":"CALM","title":"いつもの合図で、手を止める","catchphrase":"練習してある視覚的な合図を短く使う","duration":0.5,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["切り替え","自己調整"],"issues":["listen","switch"],"stage":"now","noviceReady":null,"difficulty":1},
    {"id":"calm05","category":"CALM","title":"次の用意は、一つだけ","catchphrase":"「全部準備して」を、一つの見える行動にする","duration":1,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["切り替え","自己調整"],"issues":["switch","routine","listen"],"stage":"now","noviceReady":null,"difficulty":1},
    {"id":"calm06","category":"CALM","title":"机の上のミニリセット","catchphrase":"使わない物を一つしまい、始める場所を作る","duration":1,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["切り替え","自己調整"],"issues":["switch","routine"],"stage":"now","noviceReady":null,"difficulty":1},
    {"id":"calm07","category":"CALM","title":"手のひら、ひらいておしまい","catchphrase":"小さな手の動きに区切りをつける30秒","duration":0.5,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["切り替え","自己調整"],"issues":["listen","switch"],"stage":"now","noviceReady":null,"difficulty":1},
    {"id":"calm08","category":"CALM","title":"見つけた形から、学習へ","catchphrase":"教室の形を一つ探して、課題に入る","duration":1,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["切り替え","自己調整"],"issues":["switch","listen"],"stage":"now","noviceReady":null,"difficulty":1},
    {"id":"calm09","category":"CALM","title":"今の気持ち、ひとことメモ","catchphrase":"公開せずに、自分の状態を確かめる1分","duration":1,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["自己理解","切り替え"],"issues":["switch","conflict","routine"],"stage":"now","noviceReady":null,"difficulty":1},
    {"id":"calm10","category":"CALM","title":"帰る前の、ひとつ確認","catchphrase":"帰り支度の最後を一つずつ確かめる","duration":1,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["切り替え","自己調整"],"issues":["routine","switch"],"stage":"now","noviceReady":null,"difficulty":1},
    {"id":"tip01","category":"TIP","title":"指示は、一度に一つ","catchphrase":"「早く準備して」を、見て分かる行動に変える","duration":3,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["見通し","指示の具体化"],"issues":["listen","switch","routine"],"stage":"routine","noviceReady":null,"difficulty":1},
    {"id":"tip02","category":"TIP","title":"合図の意味を、平時に練習","catchphrase":"「静かに」の代わりに、合図の後の行動を教える","duration":5,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["ルーティン","見通し"],"issues":["listen","switch","routine"],"stage":"routine","noviceReady":null,"difficulty":1},
    {"id":"tip03","category":"TIP","title":"切り替えの３ステップを見える化","catchphrase":"片付け・準備・最初の課題を、同じ順番で","duration":5,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["ルーティン","見通し"],"issues":["switch","routine"],"stage":"routine","noviceReady":null,"difficulty":1},
    {"id":"tip04","category":"TIP","title":"早く終わった後も、決めておく","catchphrase":"手持ち無沙汰な時間の過ごし方を、事前に選べるように","duration":5,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["待ち時間の工夫","見通し"],"issues":["routine","switch","listen"],"stage":"routine","noviceReady":null,"difficulty":1},
    {"id":"tip05","category":"TIP","title":"給食準備を、役割と場所で整える","catchphrase":"注意を増やす前に、移動と待ち時間を見直す","duration":5,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["協力","環境調整","ルーティン"],"issues":["routine","cooperate","switch"],"stage":"routine","noviceReady":null,"difficulty":2},
    {"id":"tip06","category":"TIP","title":"朝の会は、最初の一手から","catchphrase":"予定を見て、自分で始められる朝を作る","duration":5,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["ルーティン","見通し"],"issues":["routine","switch","listen"],"stage":"routine","noviceReady":null,"difficulty":1},
    {"id":"tip07","category":"TIP","title":"帰りの会は、短く区切る","catchphrase":"支度・連絡・振り返りを混ぜずに進める","duration":5,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["見通し","ふりかえり"],"issues":["routine","listen","switch"],"stage":"routine","noviceReady":null,"difficulty":1},
    {"id":"tip08","category":"TIP","title":"できた行動を、短く伝える","catchphrase":"「えらい」から、何ができたか分かる言葉へ","duration":3,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["具体的な承認","関係づくり"],"issues":["listen","routine","cooperate"],"stage":"routine","noviceReady":null,"difficulty":1},
    {"id":"tip09","category":"TIP","title":"始まる前の、ひとこと予告","catchphrase":"切り替え直前に、次の行動と見通しを伝える","duration":3,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["見通し","切り替え"],"issues":["switch","routine","listen"],"stage":"routine","noviceReady":null,"difficulty":1},
    {"id":"tip10","category":"TIP","title":"話す順番を、見える形で練習","catchphrase":"意見が重なる時の「待つ・伝える・聞く」を教える","duration":5,"grades":["低学年","中学年","高学年"],"groupSize":["学級全体"],"aims":["聞く力","話し合い","関係づくり"],"issues":["listen","conflict","cooperate"],"stage":"routine","noviceReady":null,"difficulty":2}
  ]
};
