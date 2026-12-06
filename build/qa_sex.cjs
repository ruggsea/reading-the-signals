/* Renders the sex selector on slides 1 and 2 (All / Female / Male) across the views, measures and a couple of
   countries, and prints the end-of-line labels the chart draws plus the tail of the how-to-read line.
   Run: python3 -m http.server 8766 &   then   node build/qa_sex.cjs <path to playwright module> */
const { chromium } = require(process.argv[2] || 'playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  const U = 'http://127.0.0.1:' + (process.env.PORT || 8766) + '/index.html', log = [];
  const shot = async n => { await p.waitForTimeout(1600); await p.screenshot({ path: `qa/${n}.png` }); };
  const labels = async (n, tag) => log.push(tag + ': ' + await p.evaluate(n => [...document.querySelectorAll('#s' + n + '-plot .annotation-text')].map(e => e.textContent).join(' | ') + ' || ' + document.getElementById('s' + n + '-how').textContent.slice(-160), n));
  const sex = async (n, v) => { await p.click('#s' + n + '-sex [data-v=' + v + ']'); await p.waitForTimeout(400); };
  await p.goto(U + '#/1'); await p.waitForTimeout(1800); await labels(1, 's1 all');
  for (const v of ['Female', 'Male', 'all']) { await sex(1, v); await shot('x1-' + v); await labels(1, 's1 ' + v); }
  await sex(1, 'Female'); await p.click('#s1-chips [data-v=gap]'); await shot('x1-Female-gap'); await labels(1, 's1 gap Female');
  await p.click('#s1-chips [data-v=old]'); await shot('x1-Female-old'); await labels(1, 's1 old Female');
  await sex(1, 'all'); await p.click('#s1-chips [data-v=share]'); await p.selectOption('#s1-where', 'c:Germany');
  await sex(1, 'Male'); await shot('x1-Male-Germany'); await labels(1, 's1 Male Germany');
  await p.selectOption('#s1-where', 'c:Malta'); await shot('x1-Male-Malta'); await labels(1, 's1 Male Malta');
  await p.goto(U + '#/2'); await p.reload(); await p.waitForTimeout(1800); await labels(2, 's2 all');
  for (const v of ['Female', 'Male', 'all']) { await sex(2, v); await shot('x2-' + v); await labels(2, 's2 ' + v); }
  await sex(2, 'Female'); await p.click('#s2-view [data-v=all]'); await shot('x2-Female-all'); await labels(2, 's2 Female every group');
  await p.selectOption('#s2-where', 'c:Germany'); await shot('x2-Female-all-Germany'); await labels(2, 's2 Female every group Germany');
  await sex(2, 'Male'); await p.click('#s2-measure [data-v=entry]'); await p.selectOption('#s2-where', 'r:EU27');
  await shot('x2-entry-Male-EU27'); await labels(2, 's2 entry Male EU27');
  await p.click('#s2-view [data-v=cs]'); await sex(2, 'all'); await shot('x2-entry-all-EU27'); await labels(2, 's2 entry all EU27');
  await sex(2, 'Female'); await shot('x2-entry-Female-cs'); await labels(2, 's2 entry Female cs');
  await p.setViewportSize({ width: 1280, height: 720 }); await p.goto(U + '#/1'); await p.reload();
  await sex(1, 'Female'); await shot('x1-small-Female');
  /* with All chosen the vertical axes are the ones of the deck as presented (commit 564221c): values and ranges both count */
  await p.setViewportSize({ width: 1600, height: 900 });
  const range = async n => p.evaluate(n => document.getElementById('s' + n + '-plot').layout.yaxis.range.join('-'), n);
  const axes = [];
  const expect = async (n, want, tag) => { await p.waitForTimeout(1600); const got = await range(n); axes.push(tag + ' ' + got + (got === want ? '' : ' EXPECTED ' + want)); };
  await p.goto(U + '#/1'); await p.reload(); await expect(1, '50-75', 's1 first five years');
  await p.goto(U + '#/2'); await p.reload(); await expect(2, '55-80', 's2 computer science and the rest');
  await p.click('#s2-view [data-v=all]'); await expect(2, '55-80', 's2 every degree group');
  console.log('axes:', axes.join(' | '));
  if (axes.some(a => a.includes('EXPECTED'))) process.exitCode = 1;
  console.log('errors:', JSON.stringify(errs)); console.log(log.join('\n'));
  await b.close();
})();
