# 学級診断ノート

WEBQU（Q-U）の全体表を読み取り、学級の状態の診断・明日から動かせる実行策・AIに渡す匿名の相談文を作る静的Webアプリです。すべての処理はブラウザの中で行い、データはどこにも送りません。

## 守ること（変更するときも必ず）

1. **外部に通信しない。** `fetch`・`XMLHttpRequest`・`sendBeacon`・`WebSocket` は起動時に遮断し、ヘッダーの送信計器で数えています。CDN・Webフォント・解析タグも使いません。必要なライブラリは `vendor/` に同梱します。
2. **保存しない。** `localStorage`・`sessionStorage`・IndexedDB・Cookie に、児童の情報を書きません。書き出しは利用者がボタンを押したときのファイル保存だけです。
3. **氏名を相談文に入れない。** AIに渡す文には出席番号と素点だけを入れます。
4. **リンクに学級のデータを載せない。** 実践ナビ（manabitane.jp/activity-portal）へのリンクは `?id=カードID` だけにします。
5. **実在の児童の帳票をリポジトリに入れない。** テストには `tests/fixtures/` の架空データを使います。

## ファイル構成

| ファイル | 中身 |
|---|---|
| `index.html` | 画面の骨組み。送信計器（通信の遮断）はここにインラインで最初に置く |
| `css/app.css` | 全体のデザイン（色・文字・余白の変数もここ） |
| `js/core.js` | 計算の中核。画面に触れない処理（読み取り・得点化・4群・所見・施策・処方・相談文）。`window.GSCore`／Node では `require` |
| `js/app.js` | 画面の描画・入力・画面遷移と、機能を足すための受け口 `window.GS` |
| `js/data/activity-catalog.js` | 実践ナビのカード一覧の写し（実行時に取りに行かない） |
| `js/features/*.js`・`css/features/*.css` | 機能ごとのファイル |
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

### イベント

| 名前 | いつ | 値 |
|---|---|---|
| `analyzed` | 診断の描画がすべて終わった | 分析結果 `a` |
| `render:diag` / `render:plan` / `render:prompt` | STEP 02・03・04 を描き直した | `a` |
| `step` | 画面を切り替えた | 0〜3 |
| `pupil:open` | 児童の詳細を開いてほしい | 出席番号 |

### 差し込み口

| id | 場所 |
|---|---|
| `#ft-guide` | 見出しの下 |
| `#ft-plot` | STEP 02 の先頭 |
| `#ft-activity` | STEP 03 の施策の下 |
| `#ft-schedule` | STEP 03 の最下部 |
| `#ft-pupil` / `#ft-glossary` | ページ末尾（重ねて表示するもの） |

### 描画済みの要素につけてある目印

| 属性 | 付いている要素 |
|---|---|
| `data-no` | 児童のカード・全員の得点表の行・前回比較の児童 |
| `data-item` | 該当者が多い項目の行 |
| `data-ex` | STEP 03 のエクササイズ（`EXERCISES` の id） |
| `data-act` | STEP 03 の施策（`ACTIONS` の id） |

### 分析結果 `a` の主な中身

`a.pupils`（各児童 `{no, name, v:[39項目], s:{friend, learn, mood, appr, harm, net, care, rel, will, skill}, group}`）、`a.n`、`a.groups`、`a.means`、`a.sds`、`a.flags`、`a.fc(項目番号)`（該当人数）、`a.fp(項目番号)`（該当児童）、`a.concerns`、`a.stage`、`a.cuts`、`a.norms`、2回比較のときは `a.cmp`。

### 使える道具

`GS.esc`（HTMLエスケープ。氏名など利用者由来の文字は必ず通す）、`GS.$`・`GS.$$`、`GS.go(n)`、`GS.download(ファイル名, 文字列)`、`GS.printHTML(html, 題名)`（渡したHTMLだけを印刷）、`GS.ITEMS`・`GS.DOMAINS`・`GS.EXERCISES`・`GS.ACTIONS`・`GS.prescribe(a)`・`GS.buildPlan(a)` ほか `core.js` の公開関数すべて。

## テスト

```sh
# 架空データの帳票PDFを作り直す
NODE_PATH=$(npm root -g) node tests/fixtures/make-fixtures.cjs
```
