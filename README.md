# 学級診断ノート

WEBQU（Q-U）の全体表を読み取り、学級の状態の診断・明日から動かせる実行策・AIに渡す匿名の相談文を作る静的Webアプリです。すべての処理はブラウザの中で行い、データはどこにも送りません。

## できること

| 手順 | 主な機能 |
|---|---|
| 01 貼る | Excelからの貼り付け、PDF・CSV・TSVの読み込み（前回・今回の欄ごと）、読み取りの即時プレビューと確認表、出席番号の振り直し、2回分の比較 |
| 02 読む | 「至急」の件数の帯、4象限プロット（承認×被侵害。前回からの矢印）、8領域・項目別の該当人数、所見、前回からの群の移動、個人カルテ（A4の個票を印刷） |
| 03 動く | 安全→承認→自治の順の実行策、SGE・SST・協同課題30件の処方（自己開示の「安全の門」つき）、指導案の印刷、6週間の実施プログラム、学級づくり実践ナビのカードへのリンク、12週間の実行カレンダー（印刷・.ics）と2週間ごとの3問チェック |
| 04 渡す | 目的別の相談文（実行策・指導案・学年会・保護者会・個別・振り返り）、氏名や学校名の混入を見つける匿名化チェック、.txt で保存 |
| 全体 | ダークモード、使い方ガイド・用語集（「?」キー）、同僚への紹介用の1枚 |

## 守ること（変更するときも必ず）

1. **外部に通信しない。** `fetch`・`XMLHttpRequest`・`sendBeacon`・`WebSocket` は起動時に遮断し、ヘッダーの送信計器で数えています。CDN・Webフォント・解析タグも使いません。必要なライブラリは `vendor/` に同梱します。DNSの先読みも止めています。
2. **保存しない。** `localStorage`・`sessionStorage`・IndexedDB・Cookie に何も書きません（画面の色やガイドの開閉も覚えません）。残したいものは、利用者がボタンを押したときのファイル保存だけです。
3. **氏名を外に出さない。** AIに渡す相談文・ダウンロードするファイル・印刷物（既定）には出席番号と得点だけを入れ、氏名・学校名・学級名を入れません。保護者会向けの相談文には出席番号も入れません。
4. **リンクに学級のデータを載せない。** 実践ナビ（manabitane.jp/activity-portal）へのリンクは `?id=カードID` だけにし、新しいタブで開きます。
5. **質問項目の文言を収録しない。** 項目は番号と独自の短い見出し（`js/core.js` の `ITEMS`）だけで表します。Q-U（河村茂雄氏開発・図書文化社発行）やWEBQU（株式会社WEBQU教育サポート）の名前は「帳票に対応」という説明にだけ使います。
6. **実在の児童の帳票をリポジトリに入れない。** テストには `tests/fixtures/` の架空データを使います。

## ファイル構成

| ファイル | 中身 |
|---|---|
| `index.html` | 画面の骨組み。送信計器（通信の遮断）はここにインラインで最初に置く |
| `css/app.css` | 全体のデザイン。色・文字・余白の変数（ライト／ダーク）もここ |
| `js/core.js` | 計算の中核。画面に触れない処理（読み取り・得点化・4群・所見・施策・処方・指導案・相談文・匿名化チェック）。`window.GSCore`／Node では `require` |
| `js/app.js` | 画面の描画・入力・画面遷移と、機能を足すための受け口 `window.GS` |
| `js/data/activity-catalog.js` | 実践ナビのカード一覧の写し（実行時に取りに行かない） |
| `js/features/` | 実践ナビ連携・4象限プロット・個人カルテ・実行カレンダー・使い方ガイド |
| `css/features/` | 機能ごとのスタイル（色は `css/app.css` の変数だけを使う） |
| `tools/build-activity-catalog.mjs` | 実践ナビのカード一覧の写しを作り直す |
| `vendor/` | pdf.js（Apache-2.0） |
| `tests/` | テスト。`tests/fixtures/` は架空データの帳票PDF |

## 機能の足し方

機能ファイルは `window.GS` だけを通して本体とやり取りします。本体の関数を書き換えずに、イベントを購読して自分の差し込み口に描きます。

```js
(function(){
  var GS = window.GS; if(!GS) return;
  GS.on('analyzed', function(a){          // 診断が終わったら
    GS.$('#ft-plot').innerHTML = '…';     // 自分の差し込み口に描く
  });
})();
```

色は `css/app.css` の変数（`--ink` `--surface` `--accent` など）だけで指定してください。ダークモードは変数の読み替えで追従します。クラス名には機能ごとの接頭辞を付けます（`.an-` `.pl-` `.pc-` `.sc-` `.gd-` `.in-` `.pr-` `.ex-`）。

### イベント

| 名前 | いつ | 値 |
|---|---|---|
| `analyzed` | 診断の描画がすべて終わった | 分析結果 `a` |
| `render:diag` / `render:plan` / `render:prompt` | STEP 02・03・04 を描き直した | `a` |
| `step` | 画面を切り替えた | 0〜3 |
| `pupil:open` | 児童の個人カルテを開いてほしい | 出席番号 |

### 差し込み口

| id | 場所 |
|---|---|
| `#ft-guide` | 見出しの下（はじめての方へ） |
| `#ft-plot` | STEP 02 の先頭（4象限プロット） |
| `#ft-activity` | STEP 03 の施策の下（実践ナビ） |
| `#ft-schedule` | STEP 03 の最下部（実行カレンダー） |
| `#ft-pupil` / `#ft-glossary` | ページ末尾（個人カルテ・用語集のダイアログ） |

### 描画済みの要素につけてある目印

| 属性 | 付いている要素 |
|---|---|
| `data-no` | 児童のカード・全員の得点表の行・前回比較の児童（押すと個人カルテが開く） |
| `data-item` | 該当者が多い項目の行 |
| `data-ex` | STEP 03 のエクササイズ（`.ex-list > .act`、要素の id は `ex-x1` など。絞り込み中は `hidden`） |
| `data-act` | STEP 03 の施策（`ACTIONS` の id） |

### 分析結果 `a` の主な中身

`a.pupils`（各児童 `{no, name, v:[39項目], s:{friend, learn, mood, appr, harm, net, care, rel, will, skill}, group}`）、`a.n`、`a.groups`、`a.means`、`a.sds`、`a.flags`、`a.fc(項目番号)`（該当人数）、`a.fp(項目番号)`（該当児童）、`a.concerns`、`a.stage`、`a.cuts`、`a.norms`、2回比較のときは `a.cmp`（前回の分析は `GS.state.prev`）。

### 使える道具

| 分類 | 関数・値 |
|---|---|
| 画面 | `GS.$`・`GS.$$`、`GS.go(n)`、`GS.esc`（利用者由来の文字は必ず通す）、`GS.download(ファイル名, 文字列)`、`GS.printHTML(html, 題名)`（渡したHTMLだけを印刷） |
| 読み取り | `GS.parse`、`GS.pdfToTsv`、`GS.checkPair`（前回・今回の番号の突き合わせ） |
| 分析 | `GS.analyze`、`GS.compare`、`GS.detectConcerns`、`GS.isFlag`、`GS.ITEMS`・`GS.DOMAINS` |
| 施策・処方 | `GS.buildPlan(a)`、`GS.prescribe(a)`（`{hard, soft, maxOpen, fit, held}`）、`GS.EXERCISES`、`GS.exById(id)`、`GS.lessonPlan`（指導案）、`GS.buildProgram(a)`（6週間の実施順）、`GS.OPEN_LABEL`・`GS.STAGE_LABEL` |
| 相談文 | `GS.buildPrompt(a, scope, withAsk, withItems, extra, opt)`（6番目の `opt` で目的別テンプレート `GS.PROMPT_TEMPLATES` を選ぶ）、`GS.scanPII`・`GS.fixPII`（氏名・学校名などの混入の検出と置き換え） |
| 機能が足すもの | `GS.activityPicks(a)`（実践ナビのおすすめ `[{id,title,category,url,reason,careful}]`）、`GS.activityLink`、`GS.glossary`（用語集を開く） |

## 実践ナビのカード一覧を更新する

実践ナビ（`Kou-no1/activity-portal`）のカードを増やしたり直したりしたら、写しを作り直します。対応表に写しに無いIDがあると止まります。

```sh
node tools/build-activity-catalog.mjs ../activity-portal   # 写しを作り直す
node tools/build-activity-catalog.mjs --check              # 対応表との照合だけ
```

## テスト

依存パッケージはありません。E2E は Playwright（Chromium）を使います。詳しくは `tests/README.md`。

```sh
npm test            # 計算の単体テスト（node --test）＋静的監査（外部URL・保存・エスケープ漏れの疑い）
npm run e2e         # ブラウザで通しの確認（通信0件・保存0件・氏名が外に出ないこと・360px など）
npm run fixtures    # 架空データの帳票PDF（tests/fixtures/）を作り直す
```

新しい機能を足したら、E2E の相談文・ダウンロード・印刷の検査にそのボタンを足してください。外部URLを足す場合は、`tests/audit.cjs` の許可リストとこの README を更新します。
