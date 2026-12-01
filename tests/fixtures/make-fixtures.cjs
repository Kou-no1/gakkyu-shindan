/* テスト用の帳票PDFを、架空データ（core.makeSample）から作る。
   実在の児童の帳票は、リポジトリにもテストにも絶対に入れない。
   使い方：NODE_PATH=$(npm root -g) node tests/fixtures/make-fixtures.cjs
   出力  ：tests/fixtures/sample-1.pdf（1回目＝前回） / sample-2.pdf（2回目＝今回） */
const path = require('path');
const { chromium } = require('playwright');
const C = require('../../js/core.js');

const SPANS = [3,3,3,6,6,2,8,8];   // 領域ごとの項目数（友達・学習・雰囲気・承認・被侵害・ネット・配慮・関わり）
function rowCells(v){              // 39項目 → 「計」を挟んだ47個
  const out=[]; let k=0;
  SPANS.forEach(n=>{ let t=0; for(let i=0;i<n;i++){ out.push(v[k]); t+=v[k]; k++; } out.push(t); });
  return out;
}
function html(round){
  const norms = Object.fromEntries(C.DOMAINS.map(d=>[d.key,d.norm]));
  const a = C.analyze(C.parse(C.makeSample(round)).pupils, norms, {a:19,h:11});
  const head = ['', '', ''].concat(rowCells(Array.from({length:39},(_,i)=>i+1)).map((v,i)=>[3,7,11,18,25,28,37,46].includes(i)?'計':String(v)));
  const td = s => `<td>${s}</td>`;
  const rows = a.pupils.map(p=>{
    const [sei, mei] = p.name.replace('見本','見本 ').split(' ');
    return `<tr><td class="nm">${sei}</td><td class="nm">${mei}</td><td class="g">${p.group.replace('行為認知群','知').replace('群','')}</td>${rowCells(p.v).map(td).join('')}</tr>`;
  }).join('');
  const avg = `<tr><td class="nm">平均</td><td></td><td></td>${rowCells(Array(39).fill(3)).map(()=>td((2+Math.random()*2).toFixed(1))).join('')}</tr>`;
  return `<!doctype html><meta charset="utf-8"><style>
    @page{size:A4 landscape;margin:8mm} body{font:7.5px sans-serif;margin:0}
    h1{font-size:11px;margin:0 0 4px} table{border-collapse:collapse}
    td{border:0.5px solid #999;width:13px;height:13px;text-align:center;padding:0}
    td.nm{width:34px} td.g{width:26px}
  </style><h1>全体表（架空データ・テスト用）${round?'2回目':'1回目'}</h1>
  <table><tr>${head.map(td).join('')}</tr>${rows}${avg}</table>`;
}
(async()=>{
  const b = await chromium.launch(); const p = await b.newPage();
  for(const round of [0,1]){
    await p.setContent(html(round));
    const out = path.join(__dirname, `sample-${round+1}.pdf`);
    await p.pdf({path:out, format:'A4', landscape:true, printBackground:false});
    console.log('作成', path.relative(process.cwd(), out));
  }
  await b.close();
})();
