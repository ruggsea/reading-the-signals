/* Charts for the roundtable deck. All numbers come from data/deck_data.js (build/build_data.py). */
(function () {
'use strict';
const D = window.D, $ = id => document.getElementById(id);
/* interface palette; greys are tints of the brand black */
const P = {orange:'#FF7F48',blue:'#3C50FF',lav:'#E0E3FF',petrol:'#134550',steel:'#6C9FC6',mocha:'#DEA580',brown:'#713333',ecru:'#F9F4CA',black:'#202020',
  ink60:'rgba(32,32,32,.6)', ink30:'rgba(32,32,32,.3)', ink14:'rgba(32,32,32,.14)'};
const CS = 'CS / IT', FONT = 'Inter, Helvetica, Arial, sans-serif';
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize);
const nf = n => Math.round(n).toLocaleString('en-US');
const p1 = v => v.toFixed(1) + '%';
const pts1 = v => { const t = Math.abs(v).toFixed(1); return (t === '0.0' ? '' : v > 0 ? '+' : '−') + t; };
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const rgba = (h, a) => 'rgba(' + [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16)).join(',') + ',' + a + ')';
const by = k => (a, b) => a[k] - b[k];
const CFG = {displayModeBar: false, responsive: false};   /* every draw sizes itself to its box; a hidden chart is never resized */
/* field names short enough to stand beside fifteen lines on a phone */
const SHORTF = {'Agriculture & Environment': 'Agriculture', 'Architecture & Built Environment': 'Architecture', 'Arts, Media & Design': 'Arts & media', 'Business & Economics': 'Business',
  'CS / IT': 'Computer sci.', 'Computer science': 'Computer sci.', 'Education & Teaching': 'Education', 'Engineering & Technology': 'Engineering', 'Health & Medicine': 'Health',
  'Humanities & Languages': 'Humanities', 'Natural Sciences & Math': 'Nat. sciences', 'Other / Non-degree': 'Other', 'Psychology & Social Work': 'Psychology',
  'Skills & Short Courses': 'Short courses', 'Social Sciences': 'Social sci.'};
/* one line under each chart saying what is counted, for whom and over what window; it follows the selected view */
const HOW = {
  s1: {share: 'For each year: every job held by graduates from that year or the five before. The line is the share that are junior jobs (the lowest two of seven levels).',
       gap: 'Share of junior jobs for AI talent minus the share for other graduates, in percentage points. Below zero means AI talent has the lower share. Same jobs as in the first-five-years view.',
       old: 'For each year: every job started since 2015 and held by anyone who graduated since 2005, whatever their experience. The line is the share that are junior jobs. This group gains a year of experience each year.'},
  s2: {stock: 'For each year: every job held by graduates from that year or the five before, by degree group (highest degree). The line is the share that are junior jobs (the lowest two of seven levels).',
       entry: 'For each graduation year: graduates who started a job from 6 months before to 24 months after graduating, internships included. The line is the share whose lowest-level job in that window was a junior job.'},
  s3: {later: 'Left: first internships. Middle: the next step that began within 12 months of the internship ending. Right: of those in a junior job, whether a job above junior level began within 24 months.',
       employer: 'Left: first internships. Middle: the next step that began within 12 months of the internship ending. Right: of those who got a job, whether it was with the internship employer.'},
  s4: {field: 'Each hexagon groups degree names with similar wording and meaning, in any language. Colour: the degree group with the most graduates.',
       pre: 'Each hexagon groups similar degree names. Colour: of 2015–19 graduates with those names who had a starting job, the share whose starting job was a junior job. Grey: under 30 graduates.',
       post: 'Each hexagon groups similar degree names. Colour: of 2023–24 graduates with those names who had a starting job, the share whose starting job was a junior job. Grey: under 30 graduates.',
       chg: 'Each hexagon groups similar degree names. Colour: the share with a junior starting job among 2023–24 graduates minus the share among 2015–19 graduates, in percentage points.',
       ai: 'Each hexagon groups similar degree names. Colour: the share of graduates with those names who are AI talent. Grey: under 30 graduates.',
       pts: 'Each dot is one degree name as a graduate wrote it. Bigger dots: more graduates wrote it. Dots close together have similar wording and meaning.'},
  s5: {main: 'For each year: every job started since 2015 and held by anyone who graduated since 2005, whatever their experience. The line is the share that are junior jobs. Sex is predicted by Revelio.'}};
/* how-to-read lines of the female minus male view */
const DIFF = {jobs: 'Share of junior jobs for female graduates minus the share for male graduates, in percentage points. Above zero means female graduates have the higher share.',
  entry: 'Share of female graduates whose starting job is a junior job minus the share for male graduates, in percentage points. Above zero means female graduates have the higher share.'};
const how = (slide, key, extra) => { $(slide + '-how').textContent = HOW[slide][key] + (extra || ''); };
/* the sex selector on slides 1 and 2: 'all' keeps the every-graduate series; 'Female' and 'Male' count one predicted sex */
const SEX = ['Female', 'Male'];
const sexNote = sex => sex === 'all' ? '' : ' Sex is predicted by Revelio.';
/* a sex-split array carries one extra column before junior_n and n, in the same place as the array it splits */
const pickSex = (key, sex) => sex === 'all' ? CY[key] : CY[key + '_sex'].filter(r => r[r.length - 3] === SEX.indexOf(sex));
/* one highest degree (slides 1 and 2): rows [country, x, AI flag or degree group, sex, level, junior_n, n], turned into the
   shape of the array they split. 'field' says which of the first-five-years splits is wanted */
function pickRows(key, sex, degree, field) {
  if (degree === 'all') return pickSex(key, sex);
  const src = CY[key === 'entry' ? 'entry_fdeg' : key === 'first5' && field ? 'first5_fdeg' : key + '_deg'];
  const want = CY.levels.indexOf(degree), s = SEX.indexOf(sex);
  return src.filter(r => r[4] === want && (sex === 'all' || r[3] === s)).map(r =>
    key === 'old' || key === 'entry' ? [r[0], r[1], r[2], r[5], r[6]] : field ? [r[0], r[1], r[2], 0, r[5], r[6]] : [r[0], r[1], -1, r[2], r[5], r[6]]);
}
const degreeNote = () => '';
/* the lines of a degree view: a point that can lack more than 1% of its jobs, because small cells were removed from the
   published split, counts as no point, and the line is left out and named */
const MAX_GAP = 0.01;
function pickLines(key, sex, degree, field, where, xk, keyOf, pooled) {
  const out = series(pickRows(key, sex, degree, field), where, xk, keyOf);
  if (degree === 'all') return out;
  const want = CY.levels.indexOf(degree), s = SEX.indexOf(sex);
  const gaps = CY[key === 'entry' ? 'entry_fmiss' : key === 'first5' && field ? 'first5_fmiss' : key + '_miss']
    .filter(r => r[4] === want && (sex === 'all' || r[3] === s))
    .map(r => { const v = pooled ? r[6] : r[5]; return key === 'entry' ? [r[0], r[1], r[2], 0, v] : key === 'old' ? [r[0], r[1], r[2], 0, v] : field ? [r[0], r[1], r[2], 0, 0, v] : [r[0], r[1], -1, r[2], 0, v]; });
  const lost = series(gaps, where, xk, keyOf);
  Object.keys(out).forEach(k => out[k].forEach(p => { const q = (lost[k] || []).find(a => a[xk] === p[xk]); if (q && q.n > MAX_GAP * (q.n + p.n)) p.n = 0; }));
  return out;
}
/* a control that needs a split stays hidden until build_data.py has put that split into the data */
function reveal(slide, kind) { const g = $(slide + '-sex'), box = g && g.closest('.ctrl'); const e = kind === 'sex' ? g.closest('.grp') : box.querySelector('[data-split=degree]'); e.hidden = false; }
function fillDegree(slide, state, redraw) {
  if (!CY.levels) return;
  const sel = $(slide + '-degree');
  [['all', 'All degrees']].concat(CY.levels.map(l => [l, l])).forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); });
  sel.value = state.degree; sel.onchange = () => { state.degree = sel.value; redraw(); };
  reveal(slide, 'degree');
}
/* the series the vertical scale has to hold: Female and Male share one scale (which also holds All), so toggling between
   them moves the lines and not the axis; with All chosen the scale is the one of the deck without the selector */
const scaleSexes = sex => sex === 'all' ? ['all'] : ['all'].concat(SEX);
/* the All range is kept for Female and Male when every value fits in it; otherwise All, Female and Male share one range */
const heldRange = (allVals, sexVals, calc) => { const base = calc(allVals); return !sexVals.length || sexVals.every(v => v >= base[0] && v <= base[1]) ? base : calc(allVals.concat(sexVals)); };
/* female minus male, point by point, for the lines that both sexes can draw */
function diffOf(female, male, xk) {
  const out = {};
  Object.keys(female).forEach(k => { if (male[k]) out[k] = female[k].map((d, i) => ({[xk]: d[xk], junior_pct: d.junior_pct - male[k][i].junior_pct})); });
  return out;
}
/* the female minus male view: the lines, colours and end labels of the share view, on an axis in points around zero */
function drawDiff(el, items, xk, opt) {
  const r = rem(), vals = items.flatMap(s => s.rows.map(d => d.junior_pct)).concat(0);
  const rng = [Math.floor((Math.min(...vals) - 0.5) / 2) * 2, Math.ceil((Math.max(...vals) + 0.5) / 2) * 2];
  const x = items[0].rows[items[0].rows.length - 1][xk];
  const labels = hot => endLabels(items.map((s, i) => ({x, y: s.rows[s.rows.length - 1].junior_pct, text: s.name + ' <b>' + pts1(s.rows[s.rows.length - 1].junior_pct) + '</b>',
    color: i === hot ? P.blue : s.labelColor || s.color, big: s.big || i === hot})), rng, opt.gapFrac).concat(opt.notes);
  Plotly.react(el, items.map(s => line(s.rows, xk, s.name, s.color, Object.assign({hovertemplate: '<b>' + s.name + '</b><br>%{x}: %{y:.1f} points<extra></extra>'}, s.width ? {mode: 'lines', line: {color: s.color, width: s.width}} : {}))),
    lay(Object.assign({span: opt.span, ytitle: opt.ytitle, xaxis: opt.xaxis, yaxis: {range: rng, ticksuffix: '', zeroline: true, zerolinecolor: P.black, zerolinewidth: 1}, shapes: opt.shapes, hovermode: 'closest', annotations: labels()},
      phone() && items.length > 8 ? {margin: {l: r * 5, r: r * 9.5, t: r * 1.2, b: r * 2.4}} : {})), CFG);
  return labels;
}


const phone = () => window.innerWidth <= 600;
function lay(extra) {
  extra = extra || {};
  const r = rem(), ax = {gridcolor: P.ink14, zeroline: false, tickfont: {size: r * 0.9, color: P.ink60}, automargin: true};
  const out = Object.assign({font: {family: FONT, size: r * 0.95, color: P.black}, paper_bgcolor: '#fff', plot_bgcolor: '#fff',
    margin: {l: r * 5, r: r * 15, t: r * 1.2, b: r * 2.4}, showlegend: false, hoverlabel: {bgcolor: P.black, bordercolor: P.black, font: {family: FONT, size: r * 0.9, color: '#fff'}}}, extra);
  out.xaxis = Object.assign({}, ax, {showgrid: false, showline: true, linecolor: P.black, ticks: 'outside', ticklen: r * 0.3, tickcolor: P.black, dtick: 1}, extra.xaxis);
  out.yaxis = Object.assign({}, ax, {ticksuffix: '%', showline: false}, extra.yaxis);
  if (extra.ytitle) { out.yaxis.title = {text: extra.ytitle, font: {size: r * 0.9, color: P.black}, standoff: r * 0.8}; delete out.ytitle; }
  if (extra.span) { out.xaxis.range = [extra.span[0] - 0.5, extra.span[1] + 0.5]; delete out.span;
    /* on a phone the years would stand on end, and the note above the plot takes two or three lines */
    if (phone()) { out.xaxis.dtick = extra.span[1] - extra.span[0] > 15 ? 10 : 5; out.xaxis.tickangle = 0; out.margin = Object.assign({}, out.margin, {t: Math.max(out.margin.t, r * 4.4)}); } }
  const below = (out.annotations || []).filter(a => a.name === 'below').length;
  if (below) out.margin = Object.assign({}, out.margin, {r: r * 1.2, b: r * 4.2 + below * r * 1.35});
  return out;
}
function line(rows, xk, name, color, opt, unit) {
  const r = rem();
  return Object.assign({type: 'scatter', mode: 'lines+markers', name, x: rows.map(d => d[xk]), y: rows.map(d => d.junior_pct), customdata: rows.map(d => d.n),
    line: {color, width: r * 0.22}, marker: {color, size: r * 0.5},
    hovertemplate: '<b>' + name + '</b><br>%{x}: %{y:.1f}%' + (rows[0].n == null ? '' : '<br>%{customdata:,.0f} ' + (unit || 'people')) + '<extra></extra>'}, opt || {});
}
/* one-line labels at the right end of each line, pushed apart so they never overlap, joined to their line by a hairline */
function endLabels(items, rng, gapFrac, beside) {
  const r = rem(), gap = (rng[1] - rng[0]) * (gapFrac || 0.06), s = items.slice().sort((a, b) => b.y - a.y);
  /* a phone has no room beside the lines: up to eight names are listed under the chart, from the highest line down */
  if (phone() && !beside && s.length <= 8) return s.map((d, i) => ({name: 'below', xref: 'paper', yref: 'paper', x: 0, y: 0, xanchor: 'left', yanchor: 'top', yshift: -(r * 4 + i * r * 1.35),
    text: d.text, showarrow: false, font: {size: r * 0.9, color: d.color}}));
  s.forEach((d, i) => { d.ly = i && s[i - 1].ly - d.y < gap ? s[i - 1].ly - gap : d.y; });
  const low = rng[0] + gap * 0.4;
  for (let i = s.length - 1; i >= 0; i--) { const floor = i === s.length - 1 ? low : s[i + 1].ly + gap; if (s[i].ly < floor) s[i].ly = floor; }
  return s.map(d => ({x: d.x, y: d.y, xref: 'x', yref: 'y', ax: r * 1.6, axref: 'pixel', ay: d.ly, ayref: 'y', showarrow: true, arrowhead: 0, arrowwidth: 1, arrowcolor: P.ink30,
    text: d.text, xanchor: 'left', font: {size: r * (phone() && !beside ? (d.big ? 0.82 : 0.76) : d.big ? 1 : 0.85), color: d.color}, align: 'left'}));
}
const startLabel = (d, xk, color, other) => ({x: d[xk], y: d.junior_pct, xref: 'x', yref: 'y', text: p1(d.junior_pct), xanchor: phone() ? 'left' : 'auto', showarrow: false, yshift: rem() * (other && other.junior_pct > d.junior_pct ? -1.1 : 1.1), font: {size: rem() * 0.95, color}});
function chips(id, fn) {
  const box = $(id);
  box.querySelectorAll('.chip').forEach(b => b.onclick = () => { box.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset.v); });
}
function fitPlot(el) { requestAnimationFrame(() => { if (!el || !el.data || !el._fullLayout) return;
  if (Math.abs(el._fullLayout.width - el.clientWidth) > 1 || Math.abs(el._fullLayout.height - el.clientHeight) > 1) Plotly.Plots.resize(el); }); }
/* switching between views: a short fade out, redraw, fade in */
function crossfade(el, draw) {
  if (!el.data) { draw(); return; }
  el.classList.remove('drawin', 'fadeothers', 'morph'); el.style.transition = 'opacity .16s ease'; el.style.opacity = 0; clearTimeout(el._cf);
  /* wait for a morph that is still running: when it ends it writes its own axis range over whatever was drawn meanwhile */
  el._cf = setTimeout(() => { draw(); requestAnimationFrame(() => { el.style.transition = 'opacity .34s ease'; el.style.opacity = 1; }); }, Math.max(170, (el._busy || 0) - performance.now()));
}
const MORPH = {duration: 600, easing: 'cubic-in-out'};
/* lines draw in from the left when a chart first appears or changes shape */
function drawIn(el) { el.classList.remove('drawin'); void el.offsetWidth; el.classList.add('drawin'); }
function countTo(el, to, fmt) {
  const from = el._v == null ? to : el._v, t0 = performance.now(); el._v = to; cancelAnimationFrame(el._raf);
  if (from === to) { el.innerHTML = fmt(to); return; }
  (function step(now) { const t = Math.min(1, (now - t0) / 450), e = 1 - Math.pow(1 - t, 3); el.innerHTML = fmt(from + (to - from) * e); if (t < 1) el._raf = requestAnimationFrame(step); })(t0);
}

/* ------------------------------------------------------------ title */
(function () {
  const c0 = [255, 127, 72], c1 = [224, 227, 255], cols = 48, rows = 3;
  let h = '', seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const t = Math.min(1, Math.max(0, c / (cols - 1) + (rnd() - .5) * .35));
    h += '<i style="background:rgb(' + c0.map((v, k) => Math.round(v + (c1[k] - v) * t)).join(',') + ')"></i>';
  }
  document.querySelectorAll('.mosaic').forEach(e => { e.innerHTML = h; });
})();

/* ------------------------------------------------------------ where: the same region and country choice on every chart */
const F = D.flows, CY = D.cy, MIN_N = 500;   /* a line is drawn only if every point rests on at least MIN_N jobs (or graduates) */
/* 'r:ALL' = no location filter: every graduate in the data (universities in the 31 European countries and the US), wherever the job is */
const REG = {'r:ALL': {label: 'All graduates (Europe 31 + US)', set: null}, 'r:EU31': {label: 'Europe (31 countries)', set: new Set(F.eu31)},
  'r:EU27': {label: 'EU-27', set: new Set(F.eu27)}, 'r:US': {label: 'United States', set: new Set(['United States'])}};
const whereLabel = w => w.startsWith('r:') ? REG[w].label : w.slice(2);
const whereSet = w => w.startsWith('r:') ? REG[w].set : new Set([w.slice(2)]);
function fillWhere(id, state, redraw) {
  const sel = $(id), og = (label, items) => { const g = document.createElement('optgroup'); g.label = label;
    items.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; g.appendChild(o); }); sel.appendChild(g); };
  og('Job location', Object.entries(REG).map(([k, v]) => [k, v.label]));
  og('European countries', F.eu31.slice().sort().map(c => ['c:' + c, c]));
  sel.value = state.where; sel.onchange = () => { state.where = sel.value; redraw(); };
}
/* rows are [country, x, ..., junior_n, n]; keyOf(row) names the line a row belongs to (null = leave out). Returns {line: [{x, junior_pct, n}]} */
function series(rows, where, xk, keyOf) {
  const set = whereSet(where), m = new Map();
  for (const r of rows) {
    if (set && !set.has(CY.countries[r[0]])) continue;
    const k = keyOf(r); if (k == null) continue;
    const id = k + '|' + r[1]; let o = m.get(id);
    if (!o) m.set(id, o = {k, x: r[1], j: 0, n: 0});
    o.j += r[r.length - 2]; o.n += r[r.length - 1];
  }
  const out = {};
  for (const o of m.values()) (out[o.k] = out[o.k] || []).push({[xk]: o.x, junior_pct: 100 * o.j / o.n, n: o.n});
  Object.values(out).forEach(a => a.sort(by(xk)));
  return out;
}
/* keep only lines with a point for every x and at least MIN_N behind each; report the rest */
function solid(ser, nx) {
  const kept = {}, dropped = [];
  Object.keys(ser).forEach(k => { if (ser[k].length === nx && ser[k].every(d => d.n >= MIN_N)) kept[k] = ser[k]; else dropped.push(k); });
  return {kept, dropped};
}
const noDegreeView = unit => `Not shown: in some years there are too few ${unit}${phone() ? '<br>' : ' '}with this degree to draw the line`;
function emptyPlot(el, text) {
  el._empty = true;
  if (phone() && !text.includes('<br>')) text = text.replace(/(.{20,34}) /g, '$1<br>');
  Plotly.react(el, [], {paper_bgcolor: '#fff', plot_bgcolor: '#fff', xaxis: {visible: false}, yaxis: {visible: false},
    annotations: [{text, xref: 'paper', yref: 'paper', x: 0.5, y: 0.5, showarrow: false, font: {family: FONT, size: rem() * 1.1, color: P.ink60}}]}, CFG);
}
const placeNote = (where, what) => where === 'r:ALL' ? '' : ` ${what} located in ${whereLabel(where).replace('Europe (31 countries)', 'the 31 European countries').replace('EU-27', 'the EU-27').replace(/^United States$/, 'the United States')}.`;
const tooFew = (names, unit, degree) => names.length ? ` Not shown, under ${MIN_N} ${unit} in some years: ${names.length > 3 ? names.length + ' degree groups' : names.join(', ')}.` : '';

/* ------------------------------------------------------------ 1: junior share, AI talent vs other graduates */
/* default: the report's like-for-like measure (jobs held in the first five years after graduating); 'old' = the earlier measure, kept to show why it misleads */
const S1 = {view: 'share', sex: 'all', degree: 'all', where: 'r:ALL'}, PIVOT = D.meta.pivot, FULL = D.meta.last_full_year;
/* band and note over the partial last year of a calendar-year chart */
const provBand = y => ({type: 'rect', xref: 'x', yref: 'paper', x0: y - 0.5, x1: y + 0.5, y0: 0, y1: 1, fillcolor: rgba(P.mocha, .22), line: {width: 0}, layer: 'below'});
const provNote = y => ({x: y + 0.5, xanchor: 'right', y: 1, xref: 'x', yref: 'paper', yanchor: 'bottom', text: y + (phone() ? ': January to<br>September, provisional' : ': January to September, provisional'), align: 'right', yshift: phone() ? rem() * 0.9 : 0, showarrow: false, font: {size: rem() * 0.8, color: P.brown}});
function drawS1(morph) {
  const old = S1.view === 'old', el = $('s1-plot'), r = rem(), AI = 'AI talent', OT = 'Other graduates';
  /* one morph at a time: a draw that arrives while one is running waits for it, then draws the latest selection.
     Otherwise the running morph can leave the axis between two ranges, or write the old one over the new chart */
  clearTimeout(el._q);
  const wait = (el._busy || 0) - performance.now();
  if (wait > 0) { el._q = setTimeout(() => drawS1(morph), wait); return; }
  /* first5 rows: [country, year, degree group, AI flag, junior_n, n]; old rows: [country, year, AI flag, junior_n, n];
     the same rows with a sex column before junior_n and n when a sex is chosen */
  const lines = sex => pickLines(old ? 'old' : 'first5', sex, S1.degree, false, S1.where, 'cal_year', row => row[old ? 2 : 3] ? AI : OT);
  const diff = S1.sex === 'diff'; el._empty = false;
  const sexKept = diff ? SEX.map(sex => solid(lines(sex), new Set(Object.values(lines('all')).flat().map(d => d.cal_year)).size).kept) : null;
  const all = diff ? diffOf(sexKept[0], sexKept[1], 'cal_year') : lines(S1.sex);
  const years = [...new Set(Object.values(all).flat().map(d => d.cal_year))].sort(), y0 = years[0], y1 = years[years.length - 1];
  const {kept, dropped} = diff ? {kept: all, dropped: Object.keys(lines('all')).filter(k => !all[k])} : solid(all, years.length), ai = kept[AI], ot = kept[OT];
  const scale = scaleSexes(S1.sex).map(sex => solid(lines(sex), years.length).kept);
  const gapOf = (a, o) => a.map((d, i) => ({cal_year: d.cal_year, v: d.junior_pct - o[i].junior_pct}));
  const note = placeNote(S1.where, 'Jobs') + degreeNote(S1.degree) + sexNote(S1.sex);
  const ytitle = old ? 'Share of jobs that are junior jobs, all graduates since 2005' : 'Share of jobs that are junior jobs, graduates in their first five years';
  const tail1 = tooFew(dropped, 'jobs', S1.degree);
  if (diff) {
    const items = [[ot, OT, P.steel], [ai, AI, P.orange]].filter(s => s[0]).map(([rows, name, color]) => ({rows, name, color, big: 1}));
    if (!items.length) emptyPlot(el, S1.degree === 'all' ? `Too few jobs in ${whereLabel(S1.where)} to show this view` : noDegreeView('jobs'));
    else drawDiff(el, items, 'cal_year', {span: [y0 || D.meta.last_full_year - 10, y1 || D.meta.last_full_year + 1], ytitle: (old ? 'Junior share, all graduates since 2005' : 'Junior share, first five years') + ': female minus male, percentage points',
      shapes: (old ? [] : [{type: 'line', xref: 'x', yref: 'paper', x0: PIVOT, x1: PIVOT, y0: 0, y1: 1, line: {color: P.ink30, width: 1, dash: 'dot'}}]).concat([provBand(y1)]), notes: [provNote(y1)]});
    $('s1-how').textContent = DIFF.jobs + note + (el._empty ? '' : tail1);
    fitPlot(el); return;
  }
  if (!ot || (S1.view === 'gap' && !ai)) emptyPlot(el, S1.degree === 'all' ? `Too few jobs in ${whereLabel(S1.where)} to show this view` : noDegreeView('jobs'));
  else if (S1.view === 'gap') {
    const gap = gapOf(ai, ot), gv = k => k && k[AI] && k[OT] ? gapOf(k[AI], k[OT]).map(d => d.v) : [];
    const calcGap = vs => [Math.floor(Math.min(0, ...vs) - 2), Math.ceil(Math.max(0, ...vs) + (Math.max(...vs) > 0 ? 2 : 0))];
    const grng = heldRange(gv(scale[0]), scale.slice(1).flatMap(gv), calcGap);
    Plotly.react(el, [{type: 'bar', x: gap.map(d => d.cal_year), y: gap.map(d => d.v), marker: {color: P.orange},
      text: gap.map(d => pts1(d.v)), textposition: 'outside', textfont: {size: r * 0.95, color: P.black}, cliponaxis: false, hovertemplate: '%{x}: %{y:.1f} points<extra></extra>'}],
      lay({span: [y0, y1], ytitle: 'Share of junior jobs: AI talent minus other graduates, percentage points', margin: {l: r * 5, r: r * 2, t: r * 1.2, b: r * 2.4},
        yaxis: {range: grng, ticksuffix: ''}, bargap: .35, shapes: [provBand(y1)], annotations: [provNote(y1)]}), CFG);
  } else {
    const shown = [[ot, 'Other graduates', P.steel]].concat(ai ? [[ai, 'AI talent', P.orange]] : []), vals = k => Object.values(k).flat().map(d => d.junior_pct);
    const rng = heldRange(vals(scale[0]), scale.slice(1).flatMap(vals), vs => [Math.floor(Math.min(...vs) / 5) * 5, Math.ceil(Math.max(...vs) / 5) * 5 + (old ? 0 : 5)]);
    const marks = (old ? [] : [{type: 'line', xref: 'x', yref: 'paper', x0: PIVOT, x1: PIVOT, y0: 0, y1: 1, line: {color: P.ink30, width: 1, dash: 'dot'}}]).concat([provBand(y1)]);
    const ends = shown.map(([rows, name, color]) => ({x: y1, y: rows[rows.length - 1].junior_pct, text: name + ' <b>' + p1(rows[rows.length - 1].junior_pct) + '</b>', color, big: 1}));
    const starts = shown.map(([rows, , color], i) => startLabel(rows[0], 'cal_year', color, shown[1 - i] && shown[1 - i][0][0]));
    Plotly.react(el, shown.map(([rows, name, color]) => line(rows, 'cal_year', name, color, null, 'jobs')),
      lay({span: [y0, y1], ytitle, yaxis: {range: rng}, shapes: marks, transition: morph === true ? MORPH : undefined, annotations: endLabels(ends, rng).concat(starts, [provNote(y1)])}), CFG);
  }
  how('s1', S1.view, note + (el._empty ? '' : tail1));
  if (morph === true) { el._busy = performance.now() + MORPH.duration + 150; el.classList.remove('drawin', 'morph'); void el.offsetWidth; el.classList.add('morph'); }
  fitPlot(el);
}
chips('s1-chips', v => { const prev = S1.view, el = $('s1-plot'); if (v === prev) return; S1.view = v; S1.before = null;
  if (v === 'gap' || prev === 'gap' || S1.sex === 'diff') crossfade(el, () => drawS1()); else { clearTimeout(el._cf); el.style.opacity = 1; drawS1(true); } });
chips('s1-sex', v => { const el = $('s1-plot'), prev = S1.sex; if (v === prev) return; S1.sex = v;
  /* female minus male is itself a difference, so the AI talent minus others view is not offered inside it */
  const gapChip = $('s1-chips').querySelector('[data-v=gap]'); gapChip.disabled = v === 'diff';
  const wasGap = S1.view === 'gap';
  const mark = view => { S1.view = view; $('s1-chips').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x.dataset.v === view)); };
  if (v === 'diff' && wasGap) { mark('share'); S1.before = 'gap'; }
  else if (prev === 'diff' && S1.before) { mark(S1.before); S1.before = null; }
  if (wasGap || S1.view === 'gap' || v === 'diff' || prev === 'diff') crossfade(el, () => drawS1()); else { clearTimeout(el._cf); el.style.opacity = 1; drawS1(true); } });
fillDegree('s1', S1, () => { const el = $('s1-plot'); crossfade(el, () => drawS1()); });
fillWhere('s1-where', S1, () => { const el = $('s1-plot'); if (S1.view === 'gap' || S1.sex === 'diff') crossfade(el, () => drawS1()); else { clearTimeout(el._cf); el.style.opacity = 1; drawS1(true); } });

/* ------------------------------------------------------------ 2: CS vs other fields */
const S2 = {measure: 'stock', view: 'cs', sex: 'all', degree: 'all', where: 'r:ALL'};
function drawS2(fadeOthers) {
  const stock = S2.measure === 'stock', xk = stock ? 'cal_year' : 'cohort', el = $('s2-plot'), r = rem(), unit = stock ? 'jobs' : 'graduates';
  /* first5 rows: [country, year, degree group, AI flag, junior_n, n]; entry rows: [country, graduation year, degree group, junior_n, n];
     the same rows with a sex column before junior_n and n when a sex is chosen. group -1 = no usable degree name */
  const nice = g => g === CS ? 'Computer science' : g;
  const groupsOf = sex => pickLines(stock ? 'first5' : 'entry', sex, S2.degree, true, S2.where, xk, row => row[2] < 0 ? null : CY.groups[row[2]]);
  const csOf = sex => pickLines(stock ? 'first5' : 'entry', sex, S2.degree, true, S2.where, xk, row => row[2] < 0 ? null : CY.groups[row[2]] === CS ? 'CS' : 'non-CS', true);
  const diff = S2.sex === 'diff'; el._empty = false; let tail2 = '';
  const nYears = new Set(Object.values(csOf('all')).flat().map(d => d[xk])).size;
  const diffs = of => diffOf(solid(of('Female'), nYears).kept, solid(of('Male'), nYears).kept, xk);
  const byGroup = diff ? diffs(groupsOf) : groupsOf(S2.sex), byCs = diff ? diffs(csOf) : csOf(S2.sex);
  const xs = [...new Set(Object.values(byCs).flat().map(d => d[xk]))].sort((a, b) => a - b), first = xs[0], last = xs[xs.length - 1];
  const ytitle = stock ? 'Share of jobs that are junior jobs, graduates in their first five years' : 'Share of graduates whose starting job is a junior job';
  const xt = stock ? {title: {text: 'Year', font: {size: r * 0.9}}} : {dtick: 2, title: {text: 'Year of graduation', font: {size: r * 0.9}}};
  const shapes = stock ? [{type: 'line', xref: 'x', yref: 'paper', x0: PIVOT, x1: PIVOT, y0: 0, y1: 1, line: {color: P.ink30, width: 1, dash: 'dot'}}, provBand(last)]
    : [{type: 'rect', xref: 'x', yref: 'paper', x0: Math.min(...D.meta.partial_cohorts) - 0.5, x1: last + 0.5, y0: 0, y1: 1, fillcolor: rgba(P.mocha, .22), line: {width: 0}, layer: 'below'}];
  const partial = stock ? [provNote(last)] : [{x: last + 0.5, xanchor: 'right', y: 1, xref: 'x', yref: 'paper', yanchor: 'bottom', text: D.meta.partial_cohorts.join(' and ') + (phone() ? ' graduates:<br>under 2 years of<br>history so far' : ' graduates: under 2 years of history so far'), align: 'right', showarrow: false, font: {size: r * 0.8, color: P.brown}}];
  const calc5 = v => [Math.floor(Math.min(...v) / 5) * 5, Math.ceil(Math.max(...v) / 5) * 5];
  const empty = () => emptyPlot(el, S2.degree === 'all' ? `Too few ${unit} in ${whereLabel(S2.where)} to show this view` : noDegreeView(unit));
  if (el.removeAllListeners) { el.removeAllListeners('plotly_hover'); el.removeAllListeners('plotly_unhover'); }
  el.classList.remove('fadeothers');
  let note = placeNote(S2.where, stock ? 'Jobs' : 'Starting jobs') + degreeNote(S2.degree) + sexNote(S2.sex);
  if (diff) {
    const all = S2.view === 'all', src = all ? byGroup : byCs, keys = Object.keys(src).sort((a, b) => (a === CS || a === 'CS') - (b === CS || b === 'CS') || b.localeCompare(a));
    tail2 += tooFew(Object.keys(all ? groupsOf('all') : csOf('all')).filter(k => !src[k]).map(k => all ? nice(k) : k === 'CS' ? 'Computer science' : 'All other degrees'), unit, S2.degree);
    const isCs = k => k === CS || k === 'CS';
    const items = keys.map(k => all ? {rows: src[k], name: esc(phone() ? SHORTF[k] || k : nice(k)), color: isCs(k) ? P.orange : k === 'Law' ? P.petrol : P.ink30, labelColor: isCs(k) ? P.orange : k === 'Law' ? P.petrol : P.ink60,
      width: isCs(k) ? r * 0.3 : k === 'Law' ? r * 0.22 : r * 0.12, big: isCs(k) || k === 'Law'} : {rows: src[k], name: isCs(k) ? 'Computer science' : 'All other degrees', color: isCs(k) ? P.orange : P.steel, big: 1});
    if (!items.length) empty();
    else { const labels = drawDiff(el, items, xk, {span: [first, last], ytitle: (stock ? 'Junior share, first five years' : 'Junior starting job') + ': female minus male, percentage points', xaxis: xt, shapes, notes: partial, gapFrac: all ? 0.058 : 0});
      if (all) { el.on('plotly_hover', ev => { const i = ev.points[0].curveNumber; Plotly.restyle(el, {'line.color': items.map((s, j) => j === i && s.color === P.ink30 ? P.blue : s.color)}); Plotly.relayout(el, {annotations: labels(items[i].big ? undefined : i)}); });
        el.on('plotly_unhover', () => { Plotly.restyle(el, {'line.color': items.map(s => s.color)}); Plotly.relayout(el, {annotations: labels()}); }); } }
    $('s2-how').textContent = (stock ? DIFF.jobs : DIFF.entry) + note + (el._empty ? '' : tail2);
    fitPlot(el); return;
  }
  /* one vertical scale for both views, wide enough for every field: switching views keeps the axis, and the two-line view
     does not stretch the drop */
  const valsOf = sexes => sexes.flatMap(sex => [csOf(sex), groupsOf(sex)].flatMap(s => Object.values(solid(s, xs.length).kept).flat().map(d => d.junior_pct)));
  const axisOf = () => heldRange(valsOf(['all']), S2.sex === 'all' ? [] : valsOf(SEX), calc5);
  if (S2.view === 'cs') {
    const {kept, dropped} = solid(byCs, xs.length), c = kept.CS, n = kept['non-CS'];
    tail2 += tooFew(dropped.map(k => k === 'CS' ? 'Computer science' : 'All other degrees'), unit, S2.degree);
    if (!c || !n) empty();
    else { const rng = axisOf(), c0 = c[0], c1 = c[c.length - 1], n0 = n[0], n1 = n[n.length - 1];
      Plotly.react(el, [line(n, xk, 'All other degrees', P.steel, null, unit), line(c, xk, 'Computer science', P.orange, null, unit)],
        lay({span: [first, last], ytitle, xaxis: xt, yaxis: {range: rng}, shapes, annotations: endLabels([{x: n1[xk], y: n1.junior_pct, text: 'All other degrees <b>' + p1(n1.junior_pct) + '</b>', color: P.steel, big: 1},
          {x: c1[xk], y: c1.junior_pct, text: 'Computer science <b>' + p1(c1.junior_pct) + '</b>', color: P.orange, big: 1}], rng).concat([startLabel(n0, xk, P.steel, c0), startLabel(c0, xk, P.orange, n0)], partial)}), CFG); }
  } else {
    const {kept, dropped} = solid(byGroup, xs.length);
    const groups = Object.keys(kept).sort((a, b) => (a === CS) - (b === CS) || a.localeCompare(b));
    tail2 += tooFew(dropped.map(nice), unit, S2.degree);
    if (!groups.length) empty();
    else { const rng = axisOf(), val = g => kept[g][kept[g].length - 1].junior_pct;
      const col = g => g === CS ? P.orange : g === 'Law' ? P.petrol : P.ink30, wid = g => g === CS ? r * 0.3 : g === 'Law' ? r * 0.22 : r * 0.12;
      const traces = groups.map(g => line(kept[g], xk, nice(g), col(g), {mode: 'lines', line: {color: col(g), width: wid(g)}}, unit));
      const labels = hot => endLabels(groups.map(g => ({x: last, y: val(g), text: g === CS ? '<b>' + (phone() ? SHORTF[g] : 'Computer science') + ' ' + p1(val(g)) + '</b>' : esc(phone() ? SHORTF[g] || g : g) + ' ' + p1(val(g)),
        color: g === CS ? P.orange : g === hot ? P.blue : g === 'Law' ? P.petrol : P.ink60, big: g === CS || g === hot || g === 'Law'})), rng, 0.058).concat(partial);
      Plotly.react(el, traces, lay({span: [first, last], ytitle, xaxis: xt, yaxis: {range: rng}, shapes, hovermode: 'closest', annotations: labels(),
        margin: {l: r * 5, r: r * (phone() ? 9.5 : 15), t: r * 1.2, b: r * 2.4}}), CFG);
      el.on('plotly_hover', ev => { const i = ev.points[0].curveNumber, g = groups[i]; if (g === CS || g === 'Law') return;
        Plotly.restyle(el, {'line.color': groups.map((x, j) => j === i ? P.blue : col(x)), 'line.width': groups.map((x, j) => j === i ? r * 0.26 : wid(x))});
        Plotly.relayout(el, {annotations: labels(g)}); });
      el.on('plotly_unhover', () => { Plotly.restyle(el, {'line.color': groups.map(col), 'line.width': groups.map(wid)}); Plotly.relayout(el, {annotations: labels()}); }); }
  }
  how('s2', S2.measure, note + (el._empty ? '' : tail2));
  /* arriving on the 15-field view from the two-line view of the same measure: computer science stays put, the other 14 fade in */
  if (fadeOthers === true) { el.classList.remove('drawin', 'morph'); void el.offsetWidth; el.classList.add('fadeothers'); }
  fitPlot(el);
}
chips('s2-measure', v => { if (v === S2.measure) return; S2.measure = v; crossfade($('s2-plot'), () => drawS2()); });
chips('s2-sex', v => { if (v === S2.sex) return; S2.sex = v; crossfade($('s2-plot'), () => drawS2()); });
chips('s2-view', v => { if (v === S2.view) return; S2.view = v; const el = $('s2-plot');
  if (v === 'all' && S2.sex !== 'diff') { clearTimeout(el._cf); el.style.opacity = 1; drawS2(true); } else crossfade(el, () => drawS2()); });
fillDegree('s2', S2, () => crossfade($('s2-plot'), () => drawS2()));
fillWhere('s2-where', S2, () => crossfade($('s2-plot'), () => drawS2()));

/* ------------------------------------------------------------ 3: internships */
const S3 = {where: 'r:EU31', period: [2015, 2023], third: 'later', sex: 'all'};
fillWhere('s3-where', S3, () => drawS3());
function tally(where, period, sex) {
  const set = whereSet(where);
  const t = {n: 0, s2: F.s2.map(() => 0), co: F.s2.map(() => F.co.map(() => 0)), s3: F.s3.map(() => 0)};
  if (!sex || sex === 'all') for (const [c, y, s, o, k, n] of F.rows) {
    if (y < period[0] || y > period[1] || (set && !set.has(F.countries[c]))) continue;
    t.n += n; t.s2[s] += n; if (o >= 0) t.co[s][o] += n; if (k >= 0) t.s3[k] += n;
  } else {
    /* one predicted sex: first step and later step come from two files, by the two start periods (0 = 2015-19, 1 = 2020-23) */
    const x = SEX.indexOf(sex), inside = p => p ? period[1] >= 2020 : period[0] <= 2019, here = c => !set || set.has(F.countries[c]);
    for (const [c, p, s, o, g, n] of F.sex_next) if (g === x && inside(p) && here(c)) { t.n += n; t.s2[s] += n; if (o >= 0) t.co[s][o] += n; }
    for (const [c, p, k, g, n] of F.sex_later) if (g === x && inside(p) && here(c)) t.s3[k] += n;
  }
  const jobs = t.s2[0] + t.s2[1];
  t.job = 100 * jobs / t.n; t.same = 100 * (t.co[0][0] + t.co[1][0]) / jobs; t.up = 100 * t.s3[0] / t.s2[0];
  return t;
}
/* the sex split of a selection is shown only if Female and Male together hold at least 97% of it, in both steps */
const MIN_SEXED = 0.97;
function sexed3(where, period) {
  const a = tally(where, period), f = tally(where, period, 'Female'), m = tally(where, period, 'Male'), sum = v => v.reduce((x, y) => x + y, 0);
  return a.n > 0 && (f.n + m.n) / a.n >= MIN_SEXED && (sum(f.s3) + sum(m.s3)) / sum(a.s3) >= MIN_SEXED;
}
/* nodes: 0 internship | 1-5 first outcome within 12 months | 6-7 the later step */
const N2 = [{label: 'Junior job', color: P.petrol}, {label: 'Straight to a job above junior level', color: P.blue}, {label: 'Another internship', color: P.steel},
  {label: 'Back to study', color: P.mocha}, {label: 'Nothing listed next (not necessarily out of work)', color: 'rgba(32,32,32,.28)'}];
const N3 = {later: [{label: 'Moved above junior level', color: rgba(P.blue, .55)}, {label: 'No job above junior level', color: rgba(P.petrol, .5)}],
  employer: [{label: 'Hired by the internship employer', color: P.brown}, {label: 'Hired by another employer', color: rgba(P.brown, .4)}]};
const HEAD3 = {later: 'Two years after the junior job starts', employer: 'Who hired them (junior jobs and above)'};
/* the words beside the figures: as written in the page, or as a difference */
const KPI_IDS = ['k-job', 'k-same', 'k-up'], ALL_KPI = KPI_IDS.map(id => $(id).nextElementSibling.textContent);
const DIFF_KPI = ['female minus male: interns with a job within 12 months of the internship ending',
  'female minus male: of those jobs, the share with the employer where they interned',
  'female minus male: people in a junior job who reach a job above junior level within two years'];
const kpiText = words => KPI_IDS.forEach((id, i) => { $(id).nextElementSibling.textContent = words[i]; });
function drawS3() {
  if (S3.sex === 'diff') { drawS3diff(); return; }
  const el = $('s3-plot');
  if (el._diff) { Plotly.purge(el); el._diff = false; document.querySelector('.cols').style.visibility = ''; }
  const t = tally(S3.where, S3.period, S3.sex), base = S3.where === 'r:EU31' ? null : tally('r:EU31', S3.period, S3.sex), r = rem(), later = S3.third === 'later';
  if (!t.n || (S3.sex !== 'all' && !sexed3(S3.where, S3.period))) { noSplit3(el); return; }
  const v2 = t.s2.slice();
  /* third column: either the two-year step of junior hires, or who hired everyone who got a job (employer not identified counts as another employer) */
  const v3 = later ? t.s3.slice() : [t.co[0][0] + t.co[1][0], t.co[0][1] + t.co[1][1] + t.co[0][2] + t.co[1][2]];
  const links = [];
  v2.forEach((v, i) => links.push([0, 1 + i, v, null]));
  if (later) v3.forEach((v, k) => links.push([1, 6 + k, v, [t.s2[0], 'people in a junior job']]));
  else [0, 1].forEach(i => { const of = [t.s2[i], i ? 'people in a job above junior level' : 'people in a junior job']; links.push([1 + i, 6, t.co[i][0], of]); links.push([1 + i, 7, t.co[i][1] + t.co[i][2], of]); });
  /* fixed columns: outcomes that end the story stop in the middle; the later step sits further right because it happens later */
  const H = Math.max(200, el.clientHeight - r * 1.6), padPx = r * 1.3, pad = padPx / H, live2 = v2.filter(v => v > 0).length;
  const s = (1 - live2 * pad) / t.n, y = [0.5], x = [0.001];   /* one spare gap: the later column has one more gap than its parent */
  const tight = el.clientWidth < 500, mid = tight ? 0.3 : 0.5;
  const goesOn = i => i === 0 || (!later && i === 1), order = [0, 1, 2, 3, 4].filter(i => !goesOn(i)).concat([0, 1, 2, 3, 4].filter(goesOn));
  let cur = 0; const y2 = [], top2 = [];
  order.forEach(i => { top2[i] = cur; y2[i] = cur + v2[i] * s / 2; if (v2[i] > 0) cur += v2[i] * s + pad; });
  y2.forEach(v => { y.push(v); x.push(mid); });
  cur = top2[order.find(goesOn)];
  v3.forEach(v => { y.push(cur + v * s / 2); x.push(0.999); cur += v * s + pad; });
  const clampY = v => Math.min(0.999, Math.max(0.001, v));
  const names = ['Internship', ...N2.map(n => n.label), ...N3[S3.third].map(n => n.label)], vals = [t.n, ...v2, ...v3];
  const colors = [P.black, ...N2.map(n => n.color), ...N3[S3.third].map(n => n.color)];
  /* in a narrow chart the outcome names wrap instead of running off the edge */
  const fold = (n, i) => tight ? n.replace(i > 5 ? /(.{7,13}) /g : /(.{9,17}) /g, '$1<br>') : n;
  const lab = names.map((n, i) => i === 0 ? 'Internship' : `${fold(n, i)} <b>${(100 * vals[i] / t.n).toFixed(1)}%</b>`);
  const keep = links.filter(l => l[2] > 0), hl = {bgcolor: P.black, bordercolor: P.black, font: {family: FONT, size: r * 0.9, color: '#fff'}};
  const tint = c => c.startsWith('#') ? rgba(c, .4) : c.replace(/[\d.]+\)$/, m => (parseFloat(m) * .6).toFixed(2) + ')');
  Plotly.react(el, [{type: 'sankey', orientation: 'h', arrangement: 'fixed',
    node: {pad: padPx, thickness: r * 1.1, line: {width: 0}, label: lab, color: colors, x, y: y.map(clampY), hoverlabel: hl,
      customdata: names.map((n, i) => n + '<br>' + (100 * vals[i] / t.n).toFixed(1) + ' of every 100 internships'),
      hovertemplate: '<b>%{customdata}</b><br>%{value:,} people<extra></extra>'},
    link: {source: keep.map(l => l[0]), target: keep.map(l => l[1]), value: keep.map(l => l[2]), hoverlabel: hl, color: keep.map(l => tint(colors[l[1]])),
      customdata: keep.map(l => `<b>${names[l[0]]} → ${names[l[1]]}</b><br>${nf(l[2])} people<br>${(100 * l[2] / t.n).toFixed(1)} of every 100 internships` + (l[3] ? `<br>${(100 * l[2] / l[3][0]).toFixed(1)} of every 100 ${l[3][1]}` : '')),
      hovertemplate: '%{customdata}<extra></extra>'},
    textfont: {family: FONT, size: r * (tight ? 0.84 : 0.95), color: P.black}}],
    {font: {family: FONT, size: r * 0.95, color: P.black}, paper_bgcolor: '#fff', margin: {l: r * 0.3, r: r * 0.3, t: r * 0.8, b: r * 0.8}, hoverlabel: hl}, CFG);
  $('s3-h3').textContent = HEAD3[S3.third];
  const per = S3.period[0] + '–' + String(S3.period[1]).slice(2), cmp = v => base ? `Europe overall: ${v}` : '', small = t.n < 5000 ? ' · small group, read with care' : '';
  countTo($('k-n'), t.n, v => v >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : nf(v)); $('k-n-c').textContent = `${whereLabel(S3.where)}, started ${per}${small}`;
  kpiText(ALL_KPI);
  countTo($('k-job'), t.job, p1); $('k-job-c').textContent = cmp(base && p1(base.job));
  countTo($('k-same'), t.same, p1); $('k-same-c').textContent = cmp(base && p1(base.same));
  countTo($('k-up'), t.up, p1); $('k-up-c').textContent = cmp(base && p1(base.up));
  how('s3', S3.third, sexNote(S3.sex));
  fitPlot(el);
}
function noSplit3(el) {
  Plotly.purge(el); el._diff = true; document.querySelector('.cols').style.visibility = 'hidden';
  emptyPlot(el, `Too few internships in ${whereLabel(S3.where)} to show this view`);
  ['k-n', 'k-job', 'k-same', 'k-up'].forEach(id => { cancelAnimationFrame($(id)._raf); $(id)._v = null; $(id).textContent = '–'; $(id + '-c').textContent = ''; });
  $('s3-how').textContent = '';
}
/* internships, female minus male: one bar per outcome, in points of all internships; the figures beside it follow */
function drawS3diff() {
  const r = rem(), el = $('s3-plot'), later = S3.third === 'later', f = tally(S3.where, S3.period, 'Female'), m = tally(S3.where, S3.period, 'Male');
  if (Math.min(f.n, m.n) < MIN_N || !sexed3(S3.where, S3.period)) { noSplit3(el); return; }
  const third = t => later ? t.s3 : [t.co[0][0] + t.co[1][0], t.co[0][1] + t.co[1][1] + t.co[0][2] + t.co[1][2]];
  const nodes = N2.concat(N3[S3.third]), of = t => t.s2.concat(third(t)).map(v => 100 * v / t.n);
  const a = of(f), b = of(m), v = a.map((x, i) => x - b[i]), top = Math.max(1, ...v.map(Math.abs)) * 1.35;
  const narrow = el.clientWidth < 500;
  /* the later step sits under the outcomes it follows, indented below its heading, as in the diagram */
  const parents = later ? [0] : [0, 1], rest = [0, 1, 2, 3, 4].filter(i => !parents.includes(i));
  const list = parents.map(i => ({i})).concat([{head: HEAD3[S3.third]}], [5, 6].map(i => ({i, child: true})), rest.map(i => ({i})));
  const step = narrow ? '\u2003' : '\u2192 ', label = d => d.head ? step + '<i>' + d.head + '</i>' : (d.child ? step : '') + nodes[d.i].label;
  const cats = list.map((d, j) => String(j)), vals = list.map(d => d.head ? null : v[d.i]);
  Plotly.purge(el); el._diff = true; document.querySelector('.cols').style.visibility = 'hidden';
  /* on a phone each name stands above its bar, so the bars keep the full width */
  const names = narrow ? list.map((d, j) => ({xref: 'paper', x: 0, y: j, yref: 'y', xanchor: 'left', yanchor: 'middle', yshift: d.head ? 0 : r * 1.05, text: label(d), showarrow: false, font: {size: r * (d.head ? 0.8 : 0.86), color: P.ink60}, bgcolor: 'rgba(255,255,255,.85)'})) : [];
  Plotly.react(el, [{type: 'bar', orientation: 'h', x: vals, y: cats, marker: {color: list.map(d => d.head ? '#fff' : nodes[d.i].color)},
    text: vals.map(x => x == null ? '' : pts1(x)), textposition: 'outside', cliponaxis: false, textfont: {size: r * 0.95, color: P.black},
    customdata: list.map(d => d.head ? d.head : nodes[d.i].label + '<br>female ' + p1(a[d.i]) + ' · male ' + p1(b[d.i])), hovertemplate: '<b>%{customdata}</b><extra></extra>'}],
    lay({margin: {l: r * (narrow ? 0.8 : 5), r: r * (narrow ? 0.8 : 3), t: r * (narrow ? 1.8 : 0.8), b: r * (narrow ? 4.4 : 3.2)}, bargap: narrow ? .62 : .35, annotations: names,
      xaxis: {range: [-top, top], ticksuffix: '', dtick: undefined, zeroline: true, zerolinecolor: P.black, zerolinewidth: 1, title: {text: narrow ? 'Female minus male,<br>percentage points of all internships' : 'Female minus male, percentage points of all internships', font: {size: r * 0.9}}},
      yaxis: {type: 'category', autorange: 'reversed', ticksuffix: '', automargin: !narrow, showticklabels: !narrow, tickmode: 'array', tickvals: cats, ticktext: list.map(d => label(d) + ' '), gridcolor: 'rgba(0,0,0,0)'}}), CFG);
  const pair = (a, b, fmt) => `female ${fmt(a)} · male ${fmt(b)}`, per = S3.period[0] + '–' + String(S3.period[1]).slice(2);
  countTo($('k-n'), f.n + m.n, x => x >= 1e6 ? (x / 1e6).toFixed(2) + 'M' : nf(x)); $('k-n-c').textContent = `${pair(f.n, m.n, nf)}, ${whereLabel(S3.where)}, started ${per}`;
  [['k-job', 'job'], ['k-same', 'same'], ['k-up', 'up']].forEach(([id, key]) => { countTo($(id), f[key] - m[key], x => pts1(x) + '<em>points</em>'); $(id + '-c').textContent = pair(f[key], m[key], p1); });
  kpiText(DIFF_KPI);
  $('s3-how').textContent = 'Share of female interns with each outcome minus the share of male interns, in percentage points. Above zero: more common for female interns. Sex is predicted by Revelio.';
  fitPlot(el);
}
if (F.sex_next) { reveal('s3', 'sex'); chips('s3-sex', v => { if (v === S3.sex) return; S3.sex = v; drawS3(); }); }
chips('s3-period', v => { S3.period = v.split('-').map(Number); drawS3(); });
chips('s3-third', v => { S3.third = v; drawS3(); });

/* ------------------------------------------------------------ 4: map of degree names (hexagons or single names) */
let mapResize = null;
function initMap() {
  const FM = D.field_map, S = FM.hex_size, OX = FM.origin[0], OY = FM.origin[1], H = FM.hexes, SQ = Math.sqrt(3), PT = D.points.rows, PG = D.points.groups;
  H.forEach(h => { h.x = OX + S * SQ * (h.q + h.r / 2); h.y = OY + S * 1.5 * h.r; });
  const index = new Map(); H.forEach((h, i) => index.set(h.q + ',' + h.r, i));
  const groups = [...new Set(H.map(h => h.group))].sort(), nice = g => g === CS ? 'Computer science' : g;
  /* field colours: the report's mapping where it has one, tints of the palette for the rest */
  const GC = {'CS / IT': P.orange, 'Engineering & Technology': P.steel, 'Business & Economics': P.mocha, 'Humanities & Languages': '#8B7355', 'Health & Medicine': P.brown,
    'Education & Teaching': '#B9BEF5', 'Natural Sciences & Math': P.petrol, 'Architecture & Built Environment': '#B08968', 'Law': '#9a7b4f', 'Other / Non-degree': '#b8b4ae',
    'Social Sciences': P.blue, 'Arts, Media & Design': '#F2B79A', 'Agriculture & Environment': '#5E8D97', 'Psychology & Social Work': '#A97C7C', 'Skills & Short Courses': '#D9CF8E'};
  const h2r = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const ramp = stops => { const c = stops.map(h2r); return t => { t = Math.max(0, Math.min(1, t)); const x = t * (c.length - 1), i = Math.min(c.length - 2, Math.floor(x)), f = x - i;
    return 'rgb(' + [0, 1, 2].map(k => Math.round(c[i][k] + (c[i + 1][k] - c[i][k]) * f)).join(',') + ')'; }; };
  const quant = (a, p) => { a = a.filter(v => v != null).sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))]; };
  const both = H.flatMap(h => [h.j_pre, h.j_post]), jd = [quant(both, .02), quant(both, .98)];
  const chg = h => h.j_pre == null || h.j_post == null ? null : h.j_post - h.j_pre, cm = quant(H.map(chg).map(v => v == null ? null : Math.abs(v)), .98);
  const aid = [0, quant(H.map(h => h.ai), .98)];
  const SEQ = ramp([P.ecru, P.orange, P.brown]), DIV = ramp([P.petrol, '#f4f4f4', P.orange]), DIVS = ramp([P.petrol, '#c9c4bc', P.orange]), AI = ramp([P.lav, P.blue, P.petrol]);
  const num = (v, d) => v.toFixed(d), NA = 'rgba(32,32,32,.12)';
  const MODES = {field: {pill: 'Degree group'},
    pre: {pill: 'Junior starting job, 2015–19 graduates', get: h => h.j_pre, col: v => SEQ((v - jd[0]) / (jd[1] - jd[0])), dom: jd, ramp: SEQ, fmt: v => num(v, 0) + '%'},
    post: {pill: 'Junior starting job, 2023–24 graduates', get: h => h.j_post, col: v => SEQ((v - jd[0]) / (jd[1] - jd[0])), dom: jd, ramp: SEQ, fmt: v => num(v, 0) + '%'},
    chg: {pill: 'Change from 2015–19 to 2023–24', get: chg, col: v => DIV((v + cm) / (2 * cm)), dom: [-cm, cm], ramp: DIV, fmt: v => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), 0) + ' percentage points'},
    ai: {pill: 'Share who are AI talent', get: h => h.ai, col: v => AI((v - aid[0]) / (aid[1] - aid[0])), dom: aid, ramp: AI, fmt: v => num(v, 0) + '%'}};
  /* one label per field, at its most populated hexagon */
  const LAB = groups.filter(g => g !== 'Other / Non-degree' && g !== 'Skills & Short Courses').map(g => ({g, h: H.filter(h => h.group === g).reduce((a, b) => b.n26 > a.n26 ? b : a)}));
  /* spatial grid for point hover */
  const CELL = S * 2, pgrid = new Map();
  PT.forEach((p, i) => { const key = Math.floor(p[0] / CELL) + ',' + Math.floor(p[1] / CELL); if (!pgrid.has(key)) pgrid.set(key, []); pgrid.get(key).push(i); });
  const maxN = Math.max(...PT.map(p => p[3]));
  let fromField = false, sex = 'all', mode = 'field', shape = 'hex', cols = [], focus = null, marker = null, touched = false, mix = 0;   /* mix: 0 = hexagons, 1 = points */
  const cv = $('map'), ctx = cv.getContext('2d'), tip = $('tip');
  let W = 0, HT = 0, dpr = 1, k = 1, tx = 0, ty = 0, fitK = 1;
  const minX = Math.min(...H.map(h => h.x)) - S, maxX = Math.max(...H.map(h => h.x)) + S, minY = Math.min(...H.map(h => h.y)) - S, maxY = Math.max(...H.map(h => h.y)) + S;
  const VX = [0, 1, 2, 3, 4, 5].map(i => Math.cos(Math.PI / 180 * (60 * i - 30))), VY = [0, 1, 2, 3, 4, 5].map(i => Math.sin(Math.PI / 180 * (60 * i - 30)));
  const fitScale = () => Math.min(W / (maxX - minX), HT / (maxY - minY)) * .97;
  function fit() { fitK = fitScale(); k = fitK; tx = W / 2 - (minX + maxX) / 2 * k; ty = HT / 2 - (minY + maxY) / 2 * k; }
  function paintHex(alpha) { const R = S * k * 1.03;
    for (let i = 0; i < H.length; i++) { const h = H[i], sx = h.x * k + tx, sy = h.y * k + ty; if (sx < -R || sy < -R || sx > W + R || sy > HT + R) continue;
      ctx.globalAlpha = alpha * (focus && h.group !== focus ? .1 : 1);
      const hole = cols[i] === null, Q = hole ? R * .78 : R;
      ctx.fillStyle = cols[i]; ctx.beginPath(); ctx.moveTo(sx + VX[0] * Q, sy + VY[0] * Q); for (let j = 1; j < 6; j++) ctx.lineTo(sx + VX[j] * Q, sy + VY[j] * Q); ctx.closePath();
      if (hole) { ctx.strokeStyle = 'rgba(32,32,32,.2)'; ctx.lineWidth = .6; ctx.stroke(); } else ctx.fill(); } }
  const prad = n => Math.max(.7, Math.min(10, (0.6 + 13 * Math.sqrt(n / maxN)) * Math.sqrt(k / fitK)));
  function paintPts(alpha) {
    for (let i = 0; i < PT.length; i++) { const p = PT[i], sx = p[0] * k + tx, sy = p[1] * k + ty; if (sx < -10 || sy < -10 || sx > W + 10 || sy > HT + 10) continue;
      const g = PG[p[2]], rr = prad(p[3]); ctx.globalAlpha = alpha * (focus && g !== focus ? .06 : rr > 2 ? .85 : .55); ctx.fillStyle = GC[g] || P.black;
      if (rr < 1.6) ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2); else { ctx.beginPath(); ctx.arc(sx, sy, rr, 0, 6.2832); ctx.fill(); } } }
  function paintLabels() { if (mode !== 'field' || k > fitK * 3) return; const r = rem(); ctx.font = '500 ' + r * .82 + 'px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    const placed = [];
    LAB.forEach(l => { if (focus && l.g !== focus) return; const t = nice(l.g), w = ctx.measureText(t).width, sx = l.h.x * k + tx; let sy = l.h.y * k + ty - r * .9;
      for (let n = 0; n < 6 && placed.some(b => Math.abs(b.x - sx) < (b.w + w) / 2 + 6 && Math.abs(b.y - sy) < r * 1.1); n++) sy -= r * 1.1;
      placed.push({x: sx, y: sy, w}); ctx.globalAlpha = 1; ctx.lineWidth = r * .32; ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.strokeText(t, sx, sy); ctx.fillStyle = P.black; ctx.fillText(t, sx, sy); });
    ctx.textAlign = 'left'; }
  function paint() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, HT);
    if (mix < 1) paintHex(1 - mix); if (mix > 0) paintPts(mix); ctx.globalAlpha = 1; paintLabels();
    if (marker) { const sx = marker.x * k + tx, sy = marker.y * k + ty, r = rem(); ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(sx, sy, r * .8, 0, 7); ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = P.black; ctx.beginPath(); ctx.arc(sx, sy, r * .8, 0, 7); ctx.stroke();
      ctx.font = '500 ' + r * .95 + 'px Inter, sans-serif'; const w = ctx.measureText(marker.label).width, lx = Math.min(Math.max(sx - w / 2, r), W - w - r);
      ctx.fillStyle = P.black; ctx.fillRect(lx - r * .4, sy - r * 2.9, w + r * .8, r * 1.6); ctx.fillStyle = '#fff'; ctx.fillText(marker.label, lx, sy - r * 1.8); } }
  /* the sex split of the hexagons: Female and Male read that sex's counts, female minus male colours the difference */
  const SXH = H[0].sex ? [0, 1].map(s => H.map(h => Object.assign({}, h, h.sex[s]))) : null, sexed = (h, s) => SXH[s][index.get(h.q + ',' + h.r)];
  const valueMemo = {};
  function valueOf(h, key) { const m = MODES[key];
    if (sex === 'all') return m.get(h);
    if (sex !== 'diff') return m.get(sexed(h, SEX.indexOf(sex)));
    const a = m.get(sexed(h, 0)), b = m.get(sexed(h, 1)); return a == null || b == null ? null : a - b; }
  function scaleOf(key) { const m = MODES[key]; if (sex !== 'diff') return m;
    if (valueMemo[key]) return valueMemo[key];
    const top = quant(H.map(h => { const v = valueOf(h, key); return v == null ? null : Math.abs(v); }), .98) || 1;
    return valueMemo[key] = {col: v => DIVS((v + top) / (2 * top)), dom: [-top, top], ramp: DIVS, fmt: v => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), 0) + ' percentage points'}; }
  const mapHow = () => { const key = shape === 'pts' ? 'pts' : mode; how('s4', key, sex === 'diff' ? ' Shown: female minus male, in percentage points. Sex is predicted by Revelio.' : sexNote(sex));
    if (sex === 'diff') $('s4-how').textContent = $('s4-how').textContent.replace(' Grey: under 30 graduates.', '') + (fromField ? ' Degree groups have no female–male difference, so this shows starting jobs.' : ''); };
  function colour() { const m = mode === 'field' ? null : scaleOf(mode); cols = H.map(h => { if (mode === 'field') return GC[h.group]; const v = valueOf(h, mode); return v == null ? (sex === 'diff' ? null : NA) : m.col(v); }); paint(); legend(); mapHow(); }
  function legend() { const el = $('maplegend'); el.innerHTML = '';
    if (mode === 'field') { el.className = 'legend'; groups.forEach(g => { const c = document.createElement('button'); c.type = 'button'; c.className = 'lchip' + (focus && focus !== g ? ' dim' : '');
      c.innerHTML = `<i style="background:${GC[g]}"></i>${esc(nice(g))}`; c.onclick = () => { focus = focus === g ? null : g; legend(); paint(); }; el.appendChild(c); }); return; }
    el.className = 'scale'; const m = scaleOf(mode); let sw = '';
    for (let i = 0; i < 24; i++) sw += `<i style="background:${m.ramp(i / 23)}"></i>`;
    el.innerHTML = `<div class="sw">${sw}</div><div class="ends"><span>${m.fmt(m.dom[0])}</span><span>${m.fmt(m.dom[1])}</span></div>` +
      `<div class="nt">${sex === 'diff' ? 'Dark teal: higher for male graduates. Orange: higher for female graduates. Grey: about the same. ' : mode === 'chg' ? 'Dark teal: a smaller share had a junior starting job than in 2015–19. Orange: a larger share. ' : ''}${sex === 'diff' ? 'Empty outline' : 'Pale grey'}: fewer than 30 graduates${sex === 'diff' ? ' of either sex' : ''}${mode === 'ai' ? '' : ' with a starting job in those years'}${sex === 'all' ? '' : ', or counts too small to publish'}. Values beyond the two ends use the end colours.` +
      (focus ? ` Showing ${esc(nice(focus))} only.` : '') + '</div>'; }
  function resize() { const r = cv.getBoundingClientRect(); if (r.width < 10 || r.height < 10) return; dpr = window.devicePixelRatio || 1; cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); W = r.width; HT = r.height; if (!touched) fit(); else fitK = fitScale(); paint(); }
  function zoomAt(px, py, f) { const nk = Math.max(fitK * .8, Math.min(fitK * 80, k * f)), r = nk / k; tx = px - (px - tx) * r; ty = py - (py - ty) * r; k = nk; touched = true; paint(); }
  let anim = 0;
  function animate(k2, tx2, ty2, ms, done) { const k0 = k, x0 = tx, y0 = ty, t0 = performance.now(), id = ++anim; touched = true;
    (function step(now) { if (id !== anim) return; const t = Math.min(1, (now - t0) / ms), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      k = Math.exp(Math.log(k0) + (Math.log(k2) - Math.log(k0)) * e); tx = x0 + (tx2 - x0) * e; ty = y0 + (ty2 - y0) * e; paint(); if (t < 1) requestAnimationFrame(step); else if (done) done(); })(t0); }
  let mid = 0;
  function morph(to) { const from = mix, t0 = performance.now(), id = ++mid;
    (function step(now) { if (id !== mid) return; const t = Math.min(1, (now - t0) / 450); mix = from + (to - from) * t; paint(); if (t < 1) requestAnimationFrame(step); })(t0); }
  function hitHex(px, py) { const x = ((px - tx) / k - OX) / S, y = ((py - ty) / k - OY) / S, q = SQ / 3 * x - y / 3, r = 2 / 3 * y, cx = q, cz = r, cy = -q - r; let rx = Math.round(cx), ry = Math.round(cy), rz = Math.round(cz);
    const dx = Math.abs(rx - cx), dy = Math.abs(ry - cy), dz = Math.abs(rz - cz); if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
    const i = index.get(rx + ',' + rz); return i == null ? -1 : i; }
  function hitPt(px, py) { const ux = (px - tx) / k, uy = (py - ty) / k, reach = 14 / k, span = Math.max(1, Math.ceil(reach / CELL)), gx = Math.floor(ux / CELL), gy = Math.floor(uy / CELL); let best = -1, bd = reach * reach;
    for (let a = -span; a <= span; a++) for (let b = -span; b <= span; b++) { const c = pgrid.get((gx + a) + ',' + (gy + b)); if (!c) continue;
      for (const i of c) { const p = PT[i]; if (focus && PG[p[2]] !== focus) continue; const d = (p[0] - ux) * (p[0] - ux) + (p[1] - uy) * (p[1] - uy); if (d < bd) { bd = d; best = i; } } }
    return best; }
  function place(px, py) { tip.style.display = 'block'; const w = tip.offsetWidth, hh = tip.offsetHeight; tip.style.left = Math.max(4, Math.min(W - w - 4, px + 14)) + 'px'; tip.style.top = Math.max(4, Math.min(HT - hh - 4, py + 14)) + 'px'; }
  function showTip(px, py) {
    if (shape === 'pts') { const i = hitPt(px, py); if (i < 0) { tip.style.display = 'none'; return; } const p = PT[i];
      tip.innerHTML = `<b>${esc(nice(PG[p[2]]))}</b><div style="margin:.3rem 0">“${esc(p[4])}”</div><div class="tf">written exactly like this by ${nf(p[3])} graduate${p[3] === 1 ? '' : 's'}</div>`; place(px, py); return; }
    const i = hitHex(px, py); if (i < 0) { tip.style.display = 'none'; return; } const h = sex === 'all' || sex === 'diff' ? H[i] : sexed(H[i], SEX.indexOf(sex)), row = (l, v, f) => `<div><span class="tf">${l}</span> ${v == null ? (sex === 'all' ? 'fewer than 30 graduates' : 'too few to show') : f(v)}</div>`;
    if (sex === 'diff') { const d = key => valueOf(H[i], key), pp = v => pts1(v) + ' points';
      tip.innerHTML = `<b>${esc(nice(h.group))}</b><div style="margin:.3rem 0">${h.top.map(s => '“' + esc(s) + '”').join('<br>')}</div><div class="tf">female minus male</div>` +
        row('Junior starting job, 2015–19 graduates:', d('pre'), pp) + row('Junior starting job, 2023–24 graduates:', d('post'), pp) + row('AI talent:', d('ai'), pp);
      place(px, py); return; }
    const c = chg(h); tip.innerHTML = `<b>${esc(nice(h.group))}</b><div style="margin:.3rem 0">${h.top.map(s => '“' + esc(s) + '”').join('<br>')}</div><div class="tf">${nf(h.fields)} degree names${h.n26 == null ? '' : ` · ${nf(h.n26)} graduates`}</div>` +
      row('Junior starting job, 2015–19 graduates:', h.j_pre, v => num(v, 1) + '%') + row('Junior starting job, 2023–24 graduates:', h.j_post, v => num(v, 1) + '%') + row('Change:', c, v => (v > 0 ? '+' : '') + num(v, 1) + ' points') + row('AI talent:', h.ai, v => num(v, 1) + '%');
    place(px, py); }
  let drag = null, moved = 0;
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); drag = pos(e); moved = 0; anim++; cv.classList.add('drag'); });
  cv.addEventListener('pointermove', e => { const p = pos(e); if (!drag) { showTip(p[0], p[1]); return; }
    const dx = p[0] - drag[0], dy = p[1] - drag[1]; drag = p; moved += Math.abs(dx) + Math.abs(dy); if (moved > 5) { tx += dx; ty += dy; touched = true; tip.style.display = 'none'; paint(); } });
  const up = () => { drag = null; cv.classList.remove('drag'); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', () => { if (!drag) tip.style.display = 'none'; });
  cv.addEventListener('wheel', e => { e.preventDefault(); anim++; const p = pos(e); zoomAt(p[0], p[1], Math.exp(-e.deltaY * .0015)); }, {passive: false});
  $('zin').onclick = () => zoomAt(W / 2, HT / 2, 1.6); $('zout').onclick = () => zoomAt(W / 2, HT / 2, 1 / 1.6);
  $('zreset').onclick = () => { marker = null; const kk = fitScale(); animate(kk, W / 2 - (minX + maxX) / 2 * kk, HT / 2 - (minY + maxY) / 2 * kk, 500, () => { touched = false; }); };
  const pills = $('s4-modes');
  Object.entries(MODES).forEach(([key, m], i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip' + (i ? '' : ' on'); b.textContent = m.pill;
    b.onclick = () => { mode = key; fromField = false; [...pills.children].forEach(x => x.classList.toggle('on', x === b)); colour(); }; pills.appendChild(b); });
  chips('s4-shape', v => { shape = v; if (v === 'pts' && mode !== 'field') { mode = 'field'; [...pills.children].forEach((x, i) => x.classList.toggle('on', i === 0)); colour(); }
    [...pills.children].forEach((x, i) => { x.disabled = v === 'pts' && i > 0; }); tip.style.display = 'none';
    /* single names have no sex split */
    if (H[0].sex) { if (v === 'pts' && sex !== 'all') setSex('all'); $('s4-sex').closest('.grp').hidden = v === 'pts'; if (v !== 'pts') [...pills.children].forEach((x, i) => { x.disabled = sex === 'diff' && i === 0; }); }
    mapHow(); morph(v === 'pts' ? 1 : 0); });
  function setSex(v) { sex = v; $('s4-sex').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x.dataset.v === v));
    /* a degree group has no female minus male: that view starts from the latest starting jobs */
    const pick = (key, i) => { mode = key; [...pills.children].forEach((x, j) => x.classList.toggle('on', j === i)); };
    if (v === 'diff' && mode === 'field') { pick('post', 2); focus = null; fromField = true; }
    else if (v !== 'diff' && fromField) { pick('field', 0); fromField = false; }
    if (shape !== 'pts') [...pills.children].forEach((x, i) => { x.disabled = v === 'diff' && i === 0; });
    tip.style.display = 'none'; colour(); }
  if (H[0].sex) { reveal('s4', 'sex'); chips('s4-sex', v => { if (v !== sex) setSex(v); }); }
  const SL = FM.search.map(r => r.f.toLowerCase()), inp = $('q'), sug = $('sug'); let sel = -1, cur = [];
  function suggest() { const v = inp.value.trim().toLowerCase(); sug.innerHTML = ''; sel = -1; cur = []; if (!v) { sug.style.display = 'none'; marker = null; paint(); return; }
    const pre = [], sub = []; for (let i = 0; i < SL.length && pre.length < 8; i++) { const j = SL[i].indexOf(v); if (j === 0) pre.push(i); else if (j > 0 && sub.length < 8) sub.push(i); }
    cur = [...pre, ...sub].slice(0, 8); cur.forEach(i => { const li = document.createElement('li'), r = FM.search[i]; li.innerHTML = esc(r.f) + '<small>' + esc(nice(r.g)) + '</small>'; li.onmousedown = ev => { ev.preventDefault(); choose(i); }; sug.appendChild(li); });
    if (!cur.length) sug.innerHTML = '<li class="none">No match</li>';
    sug.style.display = 'block'; }
  function choose(i) { const r = FM.search[i]; inp.value = r.f; sug.style.display = 'none'; marker = {x: r.x, y: r.y, label: r.f}; const k2 = fitK * 6; animate(k2, W / 2 - r.x * k2, HT / 2 - r.y * k2, 900); }
  inp.addEventListener('input', suggest); inp.addEventListener('blur', () => { sug.style.display = 'none'; });
  inp.addEventListener('keydown', e => { e.stopPropagation(); const li = [...sug.children];
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && li.length) { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + li.length) % li.length; li.forEach((x, i) => x.classList.toggle('hi', i === sel)); }
    else if (e.key === 'Enter' && cur.length) { e.preventDefault(); choose(cur[Math.max(sel, 0)]); } else if (e.key === 'Escape') { sug.style.display = 'none'; inp.blur(); } });
  mapResize = resize; new ResizeObserver(resize).observe(cv); resize(); colour();
}

/* ------------------------------------------------------------ 5: junior share by sex and by highest degree */
const S5 = {sex: 'all', SEX: ['Female', 'Male'], SHORT: {'no higher-education degree on file': 'No degree on file'}};
/* one colour per degree, none of them the orange of Female or the petrol of Male on this slide; six steps checked with the data-viz palette validator (adjacent CVD separation 16.7, normal vision 24.0, contrast 3:1 or more) */
const DEGCOL = {Associate: '#DC747E', 'no higher-education degree on file': '#455DC9', Bachelor: '#B13065', Master: '#4A8AD8', Doctor: '#778B20', MBA: '#9D66B5'};
function drawS5() {
  if (S5.sex === 'diff') { drawS5diff(); return; }
  const r = rem(), el = $('s5-plot'), one = S5.sex === 'Female' || S5.sex === 'Male', SD = D.stock_sex_degree;
  const G = one ? D.stock_gender.filter(d => d.gender === S5.sex) : D.stock_gender, DG = one ? SD.filter(d => d.sex === S5.sex) : D.stock_degree;
  const short = g => S5.SHORT[g] || g, tail = s => s.rows[s.rows.length - 1];
  const pick = (rows, key, order) => order.map(g => ({g, rows: rows.filter(d => d[key] === g).sort(by('cal_year'))})).filter(s => s.rows.length);
  const gColour = {Female: P.orange, Male: P.petrol};
  const gS = pick(G, 'gender', S5.SEX);
  /* the degree lines, ordered by their last value so the lines and their labels stack predictably */
  const dS = pick(DG, 'degree', [...new Set(DG.map(d => d.degree))]
    .map(g => { const s = DG.filter(d => d.degree === g); return {g, v: s[s.length - 1].junior_pct}; })
    .sort((a, b) => b.v - a.v).map(o => o.g));
  const dColour = {}; dS.forEach(s => { dColour[s.g] = DEGCOL[s.g]; });
  const years = [...new Set(G.map(d => d.cal_year))].sort((a, b) => a - b), first = years[0], last = years[years.length - 1], span = [first - 0.5, last + 0.5];
  /* one vertical scale for both panels, so a share in one can be read against a share in the other */
  const rng = heldRange(D.stock_gender.concat(D.stock_degree).map(d => d.junior_pct), S5.sex === 'all' ? [] : SD.concat(D.stock_gender.filter(d => d.gender === 'Female' || d.gender === 'Male')).map(d => d.junior_pct),
    v => [Math.floor(Math.min(...v) / 5) * 5, Math.ceil(Math.max(...v) / 5) * 5]);
  const ax2 = {showgrid: false, showline: true, linecolor: P.black, ticks: 'outside', ticklen: r * 0.3, tickcolor: P.black,
    tickfont: {size: r * 0.9, color: P.ink60}, dtick: 2, range: span, title: {text: 'Year', font: {size: r * 0.9}}};
  /* a phone held upright stacks the two panels; there, and on a very low screen, each end label is one line */
  const stacked = el.clientWidth < 600, oneLine = stacked || el.clientHeight < 320;
  const ends = rows => rows.map(s => ({x: last, y: tail(s).junior_pct, text: '<b>' + s.name + '</b>' + (oneLine ? ' ' : '<br>') + p1(tail(s).junior_pct), color: s.color, big: !oneLine}));
  const dom1 = stacked ? [0.66, 0.95] : [0, 1], dom2 = stacked ? [0.04, 0.55] : [0, 1];
  /* the space between two end labels is the height of one label as a share of the drawn panel */
  const labelPx = (oneLine ? r * 0.85 * 1.45 : r * 3) + 5;
  const gEnds = ends(gS.map(s => ({rows: s.rows, name: s.g, color: gColour[s.g]})));
  const dEnds = ends(dS.map(s => ({rows: s.rows, name: esc(short(s.g)), color: dColour[s.g]})));
  const titles = [{x: 0.5, y: 1, xref: 'x domain', yref: 'y domain', yanchor: 'bottom', text: 'By predicted sex', showarrow: false, font: {size: r * 0.95, color: P.ink60}},
    {x: 0.5, y: 1, xref: 'x2 domain', yref: 'y2 domain', yanchor: 'bottom', text: 'By highest degree on file', showarrow: false, font: {size: r * 0.95, color: P.ink60}}];
  const traces = gS.map(s => line(s.rows, 'cal_year', s.g, gColour[s.g], {mode: 'lines', line: {color: gColour[s.g], width: r * 0.26}}))
    .concat(dS.map(s => line(s.rows, 'cal_year', short(s.g), dColour[s.g], {mode: 'lines', line: {color: dColour[s.g], width: r * 0.2}, xaxis: 'x2', yaxis: 'y2'})));
  const labelled = (px1, px2) => endLabels(gEnds, rng, labelPx / px1, true).concat(endLabels(dEnds, rng, labelPx / px2, true).map(a => Object.assign({}, a, {xref: 'x2', yref: 'y2', ayref: 'y2'})), titles);
  const guess = dom => Math.max(1, (el.clientHeight - r * 5) * (dom[1] - dom[0]));
  const yr = {dtick: 2, range: span, title: {text: stacked ? '' : 'Year', font: {size: r * 0.9}}};
  Plotly.react(el, traces, lay({xaxis: Object.assign({domain: stacked ? [0, 1] : [0, oneLine ? 0.34 : 0.375]}, yr, stacked ? {dtick: 5} : {}),
    xaxis2: Object.assign({}, ax2, {domain: stacked ? [0, 1] : [0.50, oneLine ? 0.82 : 0.845], anchor: 'y2'}, stacked ? {dtick: 5, title: yr.title} : {}), yaxis: {range: rng, domain: dom1},
    yaxis2: Object.assign({domain: dom2, anchor: 'x2', matches: 'y'}, stacked ? {ticksuffix: '%', showgrid: true, gridcolor: P.ink14, zeroline: false, tickfont: {size: r * 0.9, color: P.ink60}, automargin: true}
      : {showticklabels: false, showgrid: false, showline: false, ticks: ''}),
    margin: {l: r * 5, r: r * (stacked ? 13 : oneLine ? 11 : 10), t: r * 2.6, b: r * 2.4}, annotations: labelled(guess(dom1), guess(dom2))}), CFG)
    .then(() => Plotly.relayout(el, {annotations: labelled(el._fullLayout.yaxis._length, el._fullLayout.yaxis2._length)}));
  how('s5', 'main', '');
  fitPlot(el);
}

/* female minus male for every highest degree, and for all graduates, on one panel */
function drawS5diff() {
  const r = rem(), el = $('s5-plot'), rows = (src, sex, key) => src.filter(d => d[key] === sex).sort(by('cal_year'));
  const minus = (a, b) => a.length === b.length ? a.map((d, i) => ({cal_year: d.cal_year, junior_pct: d.junior_pct - b[i].junior_pct})) : null;
  const degs = [...new Set(D.stock_degree.map(d => d.degree))], pal = DEGCOL;
  const items = degs.map(g => { const s = D.stock_sex_degree.filter(d => d.degree === g); return {rows: minus(rows(s, 'Female', 'sex'), rows(s, 'Male', 'sex')), name: esc(S5.SHORT[g] || g), color: pal[g]}; })
    .concat([{rows: minus(rows(D.stock_gender, 'Female', 'gender'), rows(D.stock_gender, 'Male', 'gender')), name: 'All graduates', color: P.black, big: 1, width: r * 0.3}]).filter(s => s.rows && s.rows.length);
  const years = items[0].rows.map(d => d.cal_year), first = years[0], last = years[years.length - 1];
  Plotly.purge(el);
  drawDiff(el, items, 'cal_year', {span: [first, last], ytitle: 'Junior share, all graduates since 2005: female minus male, percentage points', xaxis: {title: {text: 'Year', font: {size: r * 0.9}}},
    shapes: [provBand(last)], notes: [provNote(last)], gapFrac: r * 1.4 / Math.max(1, el.clientHeight - r * 5)});
  $('s5-how').textContent = DIFF.jobs + ' Sex is predicted by Revelio.';
  fitPlot(el);
}
if (D.stock_sex_degree) { reveal('s5', 'sex'); chips('s5-sex', v => { if (v === S5.sex) return; S5.sex = v; crossfade($('s5-plot'), () => { Plotly.purge($('s5-plot')); drawS5(); }); }); }

/* ------------------------------------------------------------ reveal wiring */
const DRAW = {s1: drawS1, s2: drawS2, s3: drawS3, s5: drawS5, s4: () => { if (mapResize) mapResize(); else initMap(); }};
function show(slide, arrive) { const k = slide && slide.dataset.chart; if (!k) return;
  requestAnimationFrame(() => { DRAW[k](); const el = $(k + '-plot'); if (arrive && el && k !== 's3') drawIn(el); }); }
Reveal.initialize({disableLayout: true, display: 'flex', controls: false, progress: true, hash: true, slideNumber: 'c/t',
  transition: 'fade', transitionSpeed: 'fast', touch: false, overview: false, center: false, help: false, pause: false})
  .then(() => { show(Reveal.getCurrentSlide(), true); Reveal.on('slidechanged', e => show(e.currentSlide, true)); });
/* presenter keys: 1-8 press the buttons of the current slide in order (control row first, then the sex buttons on the title line); select boxes keep their own arrow keys */
[1, 2, 3, 4, 5, 6, 7, 8].forEach(n => Reveal.addKeyBinding({keyCode: 48 + n, key: String(n)}, () => {
  const s = Reveal.getCurrentSlide(), q = sel => [...s.querySelectorAll(sel)];
  const btn = q('.row .ctrl .chip:not(select), .side .chiprow .chip, .modes .chip').concat(q('.htop button.chip').filter(b => !b.closest('[hidden]')))[n - 1]; if (btn && !btn.disabled) btn.click(); }));
document.querySelectorAll('select').forEach(el => el.addEventListener('keydown', e => e.stopPropagation()));
let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => show(Reveal.getCurrentSlide(), false), 150); });
window.__deck = {tally, S1, S2, S3};
})();
