# テスト

依存パッケージは足していません（`package.json` には scripts だけ）。使うのは Node の標準機能と、E2E のための Playwright（グローバルに入っているものを使う）だけです。データは架空のもの（`core.makeSample`、`tests/fixtures/sample-*.pdf`）に限ります。実在の児童の帳票は、テストにもリポジトリにも入れません。

## 実行

| 目的 | コマンド | 中身 |
|---|---|---|
| 単体＋静的監査 | `npm test` | `tests/core.test.cjs`（`node --test`）→ `tests/audit.cjs` |
| 単体だけ | `npm run unit` | |
| 静的監査だけ | `npm run audit` | `AUDIT_ALL=1` で esc の疑いを全件出す |
| E2E | `npm run e2e` | `tests/e2e.cjs`（Playwright。ブラウザを実際に動かす） |
| 見本PDFの作り直し | `npm run fixtures` | `tests/fixtures/make-fixtures.cjs`（Playwright が要る。「平均」の行に乱数を使うので、作り直すとPDFのバイト列は変わる） |

Playwright が `require` できない環境では、`e2e.cjs` が `npm root -g` を引いて探します。それでも無ければ案内を出して終了します（終了コード2）。ブラウザは `chromium.launch()` を引数なしで使うので、あらかじめ用意しておきます（`playwright install` はしません）。

E2E の環境変数：`E2E_PORT`（既定8810。使用中なら次の番号）、`E2E_HEADED=1`（ブラウザを表示）、`E2E_ONLY=3,8`（番号で絞る）。E2E の静的サーバーはテストの中で `http` モジュールで立てます（python は不要）。

終了コードは、成功0・検査に失敗1・実行できなかった2。

## 守らせている約束

1. 外部に通信しない。
2. 保存しない（localStorage・sessionStorage・IndexedDB・Cookie）。
3. 氏名は画面の中だけ。相談文・ダウンロード・印刷物（既定は番号だけ）・URLに入れない。
4. 外部リンクは実践ナビ（`https://manabitane.jp/activity-portal/?id=英数字`）だけ。`target=_blank`・`rel=noopener`。

## 何を確かめているか

### `core.test.cjs`（単体。件数を固定値で比べず、性質で確かめる）
- parse：39／40／47／48列、全角数字、見出し・合計・空行の読み飛ばしと理由、群ラベル、空欄・範囲外の行を直す行にすること、CSV、番号の振り直し。
- analyze：4群の境界（承認＝`cuts.a`、被侵害＝`cuts.h` の前後）、項目別の該当人数（独立に数え直して一致）、段階。
- compare：転入・転出の分離、群の移動行列の合計＝対応づけた人数。
- detectConcerns：至急（lv3）の発火条件。
- prescribe：hard／soft の門と `maxOpen`、上限を超えるものが `fit` に入らないこと。
- EXERCISES：全件の形式と、`portal` の実践ナビのカードIDの実在（`js/data/activity-catalog.js` を `vm` で読む）。
- buildPrompt：従来の5引数 × scope × 1回／2回、全テンプレートで、見本の氏名（全体と3文字以上の部分）が入らないこと。④保護者会に出席番号が入らないこと。
- pdfToTsv：座標つきの合成データで、行の復元・合計行の除外・名前の断片の連結・複数ページの順序。

### `audit.cjs`（静的監査）
- html・js・css・mjs の外部URL。コメント中（説明・出典）は一覧に出すだけ、コードの中は許可リスト（実践ナビ・SVGの名前空間・index.html の遮断テスト用 example.com）以外なら失敗。
- `@import`・`url()`・`src`／`href` の外部資源、CDN・Webフォント・先読みの `<link>`。あれば失敗。
- `localStorage` などの使用箇所の報告。書き込みなら失敗。
- `innerHTML`・`insertAdjacentHTML`・`push('<…')` に esc を通していない変数が入っている疑い（ヒューリスティック。失敗にはしない。氏名・文言らしき名前のものに ★）。
- `vendor/` は対象外（pdf.js の配布物で、ライセンス文などのURLを多数含むため）。実行時の通信は E2E (1) が見張る。`tests/` も対象外。

### `e2e.cjs`（番号は依頼の項目に合わせてある）
(1) 全ページの全リクエストが 127.0.0.1 だけ／(2) 送信計器と遮断（fetch・XHR・WebSocket・sendBeacon）／(3) 1回モードの全操作と、全テンプレートの相談文に氏名なし（氏名入りの補足が関所で止まること）／(4) 2回モードでPDFを欄ごとのボタン・ドロップで読み、もう一方の欄が変わらないこと／(5) 2回比較の表示と⑥／(6) 保存が空（書き込み呼び出しも0回）／(7) JSエラー0件／(8) 幅360pxで横スクロールなし／(9) 外部リンクの形／(10) プロットの点の数と、座標クリックで個人カルテ／(11) 得点表の行で Enter／(12) ダウンロードの中身とファイル名に氏名なし／(13) 印刷（`window.print` をスタブ）のHTMLと題名に氏名なし／(14) 氏名に HTML・属性を壊す文字があっても実行されない。

氏名つきの版（TSV「氏名つき」・カルテの「氏名を入れる」印刷）には、検査器そのものが働いていることを確かめる対照として、氏名が**入る**ことも確かめています。

新しい機能は「あれば検査する」書き方にしてあります（例：プロット図の印刷、アンケート用紙）。機能が増えたら、E2E の (3)(12)(13) に、その機能のボタンを足してください。

## 既知の制約
- Playwright の `download.suggestedFilename()` は、日本語のファイル名を `download` に直してしまいます。そのためファイル名は、ページ側で `a.download` を記録して確かめています。
- 印刷は実際には呼ばず（スタブ）、`#gs-print` に組まれたHTMLを見ます。紙面の見た目（改ページ・A4に収まるか）は確かめていません。
