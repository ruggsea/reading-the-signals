"""Bars must equal their labels; axes held; end labels must not overlap.
Run: python3 -m http.server 8872 & then  python3 build/qa_bars.py [port]   (needs playwright)
Exit code 1 if a bar differs from its label by more than 0.05, or two end labels of one chart overlap."""
import re, sys
from playwright.sync_api import sync_playwright
port = sys.argv[1] if len(sys.argv) > 1 else '8872'
U = f'http://127.0.0.1:{port}/index.html'
num = lambda t: float(t.replace('−', '-').replace('+', '').replace('%', ''))
bad = []; ranges = []
BARS = "(id)=>{const e=document.getElementById(id);const t=e.data[0];return [Array.from(t.y||[]),Array.from(t.x||[]),Array.from(t.text||[])]}"
OVER = """(id)=>{const r=[...document.querySelectorAll('#'+id+' .annotation-text')].map(e=>[e.textContent,e.getBoundingClientRect()]).filter(a=>a[1].width>0);
  const o=[];for(let i=0;i<r.length;i++)for(let j=i+1;j<r.length;j++){const a=r[i][1],b=r[j][1];if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)o.push(r[i][0]+' / '+r[j][0])}return o}"""
LABELS = """(id)=>{const e=document.getElementById(id);const ann=[...e.querySelectorAll('.annotation')].filter(a=>a.textContent.trim());
  const txt=ann.map(a=>a.textContent.replace(/[−+%]/g,'').replace(/\\u2212/g,''));const miss=[];
  (e.data||[]).filter(t=>t.type==='scatter'&&t.y&&t.y.length>1).forEach(t=>{const last=Math.abs(+t.y[t.y.length-1]).toFixed(1);if(!txt.some(x=>x.includes(last)))miss.push(t.name+' '+last)});
  const op=Math.min(1,...ann.map(a=>+getComputedStyle(a).opacity));return [miss,op,ann.length]}"""
RANGE = "(id)=>document.getElementById(id)._fullLayout.yaxis.range.map(v=>+v.toFixed(1)).join('..')"
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h in ((1600, 900), (1440, 900), (1280, 720), (1024, 768), (390, 844)):
        pg = b.new_page(viewport={'width': w, 'height': h}); pg.goto(U); pg.wait_for_timeout(1500)
        def go(i): pg.evaluate(f'Reveal.slide({i})'); pg.wait_for_timeout(1300)
        def labels(plot, tag):          # every drawn line has its end label, and it is already visible 0.7 s after the click
            miss, op, n = pg.evaluate(LABELS, plot)
            if miss or op < .9: bad.append(f'{w}x{h} {tag}: lines without a visible label {miss}, lowest label opacity {op:.2f}')
        def sex(sl, v, tag=None):
            pg.click(f'#{sl}-sex [data-v={v}]'); pg.wait_for_timeout(700)
            if tag: labels(f'{sl}-plot', tag)
            pg.wait_for_timeout(800)
        def over(plot, tag):
            o = pg.evaluate(OVER, plot)
            if o: bad.append(f'{w}x{h} {tag}: overlapping labels {o[:3]}')
        go(1)
        for where in (['r:ALL', 'c:Germany'] if w == 1600 else ['r:ALL']):
            pg.select_option('#s1-where', where)
            for view in ('share', 'gap', 'old'):
                sex('s1', 'all'); pg.click(f'#s1-chips [data-v={view}]')
                for s in ('all', 'Female', 'Male', 'diff'):
                    if view == 'gap' and s == 'diff': continue
                    sex('s1', s, f's1 {where} {view} {s}' if view != 'gap' else None)
                    if view == 'gap':
                        y, x, t = pg.evaluate(BARS, 's1-plot')
                        if len(y) != len(t) or any(abs(a - num(c)) > .051 for a, c in zip(y, t)): bad.append(f'{w} s1 gap {where} {s}: bars {y[:3]} labels {t[:3]}')
                    if w == 1600: ranges.append(f's1 {where} {view} {s}: ' + pg.evaluate(RANGE, 's1-plot'))
                    over('s1-plot', f's1 {view} {s}')
            pg.click('#s1-chips [data-v=share]'); sex('s1', 'all')
        go(2)
        for m in ('stock', 'entry'):
            pg.click(f'#s2-measure [data-v={m}]')
            for v in ('cs', 'all'):
                pg.click(f'#s2-view [data-v={v}]')
                for s in ('all', 'Female', 'Male', 'diff'):
                    sex('s2', s, f's2 {m} {v} {s}')
                    if w == 1600: ranges.append(f's2 {m} {v} {s}: ' + pg.evaluate(RANGE, 's2-plot'))
                    over('s2-plot', f's2 {m} {v} {s}')
        go(3)
        for s in ('all', 'Female', 'Male', 'diff'):
            sex('s5', s, f's5 {s}')
            if w == 1600: ranges.append(f's5 {s}: ' + pg.evaluate(RANGE, 's5-plot'))
            over('s5-plot', f's5 {s}')
        go(4)
        pg.select_option('#s3-where', 'r:EU31'); sex('s3', 'diff')
        for third in ('later', 'employer'):
            pg.click(f'#s3-third [data-v={third}]'); pg.wait_for_timeout(1200)
            y, x, t = pg.evaluate(BARS, 's3-plot')
            pairs = [(a, c) for a, c in zip(x, t) if a is not None and c != '']
            if not pairs or any(abs(a - num(c)) > .051 for a, c in pairs): bad.append(f'{w} s3 diff {third}: bars {x} labels {t}')
        pg.close()
    b.close()
print('\n'.join(ranges)); print('PROBLEMS:' if bad else 'bars equal labels, no overlapping end labels', *bad, sep='\n')
sys.exit(1 if bad else 0)
