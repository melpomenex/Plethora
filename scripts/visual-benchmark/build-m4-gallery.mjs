import fs from 'node:fs';
import path from 'node:path';
const reportPath = process.argv[2];
const output = path.resolve(process.argv[3] ?? '.playwright/m4-gallery');
fs.mkdirSync(output, { recursive: true });
const escape = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const names = new Map([['pulley','Pulley'],['circuits','Series vs. parallel'],['refraction','Refraction']]);
const report = reportPath && fs.existsSync(reportPath) ? JSON.parse(fs.readFileSync(reportPath, 'utf8')) : null;
const found = new Map();
function visit(suite) {
  for (const spec of suite.specs ?? []) {
    if (names.has(spec.title)) found.set(spec.title, spec.tests[0]?.results?.at(-1));
  }
  for (const sub of suite.suites ?? []) visit(sub);
}
for (const s of report?.suites ?? []) visit(s);
function attachment(a) {
  if (!a) return undefined;
  if (a.body) return Buffer.from(a.body, 'base64');
  if (!a.path) return undefined;
  // Only read Playwright-owned artifacts within this run’s output directory.
  const base = path.resolve('.playwright/m4-results');
  const file = path.resolve(a.path);
  if (!file.startsWith(base + path.sep) || !fs.existsSync(file)) return undefined;
  const real = fs.realpathSync(file);
  if (!real.startsWith(fs.realpathSync(base) + path.sep)) return undefined;
  return fs.readFileSync(real);
}
let knownCost = 0;
let metered = 0;
const cards = [...names].map(([id,title]) => {
  const result = found.get(id);
  const at = result?.attachments ?? [];
  const meta = JSON.parse(attachment(at.find(a => a.name === 'learner-review'))?.toString() || '{}');
  if (typeof meta.usage?.cost === 'number') { knownCost += meta.usage.cost; metered++; }
  const status = result?.status ?? (report ? 'not run' : 'waiting');
  const previews = at.filter(a => /^rendered-svg-\d+$/.test(a.name) && a.contentType === 'image/svg+xml').flatMap(a => {
    const svg = attachment(a);
    // SVG image mode (not inline DOM, iframe or object) disables active SVG
    // behavior. Only the app-rendered SVG is previewed, never a raw reply.
    return svg && svg.length < 900000 ? ['<figure><img alt="' + escape(title) + ' SVG" src="data:image/svg+xml;base64,' + svg.toString('base64') + '"><figcaption>SVG rendered by Plethora</figcaption></figure>'] : [];
  });
  const screen = attachment(at.find(a => a.name === 'inline-390' && a.contentType === 'image/png'));
  const why = result?.errors?.[0]?.message?.replace(/\x1b\[[0-9;]*m/g,'').split('Call log:')[0].trim();
  return '<article><header><h2>'+escape(title)+'</h2><span class="'+escape(status)+'">'+escape(status)+'</span></header>'
    + (meta.question ? '<p>' + escape(meta.question) + '</p>' : '')
    + (previews.join('') || '<p class="empty">' + (report ? 'No SVG was rendered by Plethora.' : 'Waiting for the benchmark to finish.') + '</p>')
    + (why ? '<details open><summary>Why this failed</summary><pre>'+escape(why.slice(0,1400))+'</pre></details>' : '')
    + (screen ? '<details><summary>See the phone-width screenshot</summary><img alt="' + escape(title) + ' in Plethora at phone width" src="data:image/png;base64,' + screen.toString('base64') + '"></details>' : '')
    + (meta.rubric ? '<details><summary>Correctness checklist and model reply</summary><p>'+escape(meta.rubric)+'</p><pre>'+escape(meta.answer || '(No visible answer)')+'</pre></details>' : '')
    + '</article>';
}).join('');
const status = report ? '<p>Pass/fail measures rendering, not scientific accuracy. Reported cost for '+metered+' completed requests: $'+knownCost.toFixed(4)+'.</p>' : '<p>Local preview. This page refreshes while waiting for the three paid test results.</p>';
const html = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'+(!report ? '<meta http-equiv="refresh" content="5">' : '')+'<title>MiniMax M4 • Diagram gallery</title><style>*{box-sizing:border-box}body{background:#101114;color:#eaebef;font:16px/1.55 system-ui;margin:0}main{margin:auto;padding:clamp(16px,4vw,40px);max-width:1500px}h1{font-size:clamp(26px,4vw,46px);margin:.2em 0}h2{margin:0;font-size:1.2rem}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:16px;margin-top:24px}article{min-width:0;border:1px solid #393b45;background:#191b21;border-radius:14px;padding:16px}header{display:flex;gap:8px;justify-content:space-between;align-items:center}span{font-size:.8em;color:#c9bdff}.passed{color:#8de7ab}.failed,.timedOut{color:#ffacac}figure{margin:12px 0;overflow:hidden}img{display:block;width:100%;height:auto;max-height:575px;object-fit:contain;border-radius:8px;background:#fff}figcaption{font-size:.8em;margin-top:4px;color:#bcc0cd}summary{cursor:pointer;color:#e5ca9c}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.82rem}.empty{padding:24px 12px;border:1px dashed #676777;border-radius:9px}p{color:#c7c9d3}details{margin:14px 0}</style><main><h1>MiniMax M4 diagram gallery</h1>'+status+'<div class="grid">'+cards+'</div></main></html>';
const target = path.join(output, 'index.html');
fs.writeFileSync(target + '.tmp', html);
fs.renameSync(target + '.tmp', target);
