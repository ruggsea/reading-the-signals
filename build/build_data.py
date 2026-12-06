"""Build data/deck_data.js for the slides from the Oct-2026 report files and the two Snowflake aggregations.

Run: ~/Projects/revelio_ai/.venv/bin/python build/build_data.py [path to revelio_ai]
Every number on the slides comes from here; nothing is typed by hand. Idempotent.
"""
import json
import os
import sys

import pandas as pd

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/Projects/revelio_ai")
FIG = os.path.join(REPO, "figures/longitudinal_careers_2026")
DATA = os.path.join(HERE, "data")
# the files split by sex and highest degree (pull_sex.py) are not kept in this repository: they live beside the report
INPUTS = os.environ.get("DECK_INPUTS", os.path.join(REPO, "deck_inputs"))
CS = "CS / IT"
EU31 = ["Germany", "France", "Italy", "Spain", "Netherlands", "Poland", "Sweden", "Belgium", "Austria", "Ireland", "Denmark",
        "Finland", "Portugal", "Greece", "Czech Republic", "Romania", "Hungary", "Bulgaria", "Croatia", "Slovakia", "Slovenia",
        "Lithuania", "Latvia", "Estonia", "Luxembourg", "Cyprus", "Malta", "United Kingdom", "Switzerland", "Norway", "Iceland"]
NON_EU27 = {"United Kingdom", "Switzerland", "Norway", "Iceland"}
S2 = ["junior job (level 1-2)", "associate or above (level 3+)", "another internship", "back to study", "no position observed"]
CO = ["same company", "different company", "company unknown"]
S3 = ["reached associate (3+) within 2 years", "still junior after 2 years"]

rep = json.load(open(os.path.join(FIG, "report_data_2026.json"), encoding="utf-8"))
rec = lambda df: json.loads(df.to_json(orient="records"))

# the country list must be the one the report uses
sys.path.insert(0, REPO)
os.environ.setdefault("REVELIO_BASIS", "2026")
import analyze_junior_flows as jf  # noqa: E402
assert sorted(EU31) == sorted(c for c in jf.EUROPE.replace("'", "").split(",") if c), "EU31 list differs from the report"

# ---- slide 1: junior share of the employed, AI talent vs other graduates (report file, unchanged)
junior_ai = pd.read_csv(os.path.join(FIG, "junior_stock_ai_vs_not.csv"))

# ---- slides 1 and 2: the report's like-for-like measure (jobs held 0-5 years after graduation), split by AI talent and field
stock = pd.read_csv(os.path.join(DATA, "junior_first5_by_field_ai.csv"))
ref = pd.read_csv(os.path.join(FIG, "junior_stock_measures.csv"))
ref = ref[ref.measure.str.startswith("age-adjusted")].set_index("cal_year")
chk = stock.groupby("cal_year")[["junior_n", "n"]].sum()
assert (chk.n == ref.n).all() and (100 * chk.junior_n / chk.n - ref.junior_pct).abs().max() < 1e-6, "like-for-like totals differ from the report"


def share(df, keys):
    g = df.groupby(keys)[["junior_n", "n"]].sum().reset_index()
    g["junior_pct"] = 100 * g.junior_n / g.n
    return g[keys + ["junior_pct", "n"]]


def cs_split(df, keys):          # CS against the pooled other 14 fields, from the same rows as the by-field view
    return share(df.assign(grp=df.fgroup.eq(CS).map({True: "CS", False: "non-CS"})), keys + ["grp"])


first5_ai = share(stock, ["cal_year", "grp"])

# check behind the footnote: the same shares with the mix of years since graduation (0-5) held at its 2015-19 average
PIVOT, LAST_FULL = 2021, int(rep["meta"]["data_end"][:4]) - 1          # the data end mid-year, so the last calendar year is partial
g = stock.groupby(["cal_year", "stage", "grp"])[["junior_n", "n"]].sum().reset_index()
w = stock[stock.cal_year.between(2015, 2019)].groupby("stage").n.sum()
g["part"] = g.junior_n / g.n * g.stage.map(w / w.sum())
fixed = 100 * g.groupby(["cal_year", "grp"]).part.sum().unstack()
fixed_mix = {k: round(float(fixed.loc[LAST_FULL, k] - fixed.loc[PIVOT, k]), 1) for k in fixed.columns}
print("change", PIVOT, "to", LAST_FULL, "with the stage mix held fixed:", fixed_mix)
cl = stock.dropna(subset=["fgroup"])                       # graduates with a classified field
by_field, cs = share(cl, ["cal_year", "fgroup"]), cs_split(cl, ["cal_year"])
unclassified_pct = 100 * stock[stock.fgroup.isna()].n.sum() / stock.n.sum()

# first job after graduation: one file for both views, so the CS line is the same line in each
entry_field = pd.read_csv(os.path.join(FIG, "entry_by_fieldgroup_cohort.csv")).dropna(subset=["fgroup"])
entry_field["junior_n"] = entry_field.junior_pct * entry_field.n / 100
entry_cs = cs_split(entry_field, ["cohort"])

# ---- slides 2 and 3 by country of the job (pull_country.py): compact rows, summed in the browser for the chosen region.
# Each file must add up over countries to the series above, so "All countries" shows exactly the numbers shown before.
c5 = pd.read_csv(os.path.join(DATA, "junior_first5_by_country.csv"))
cold = pd.read_csv(os.path.join(DATA, "junior_old_by_country.csv"))
cent = pd.read_csv(os.path.join(DATA, "entry_by_country.csv"))
t = c5.groupby(["cal_year", "grp"])[["junior_n", "n"]].sum()
assert (100 * t.junior_n / t.n - first5_ai.set_index(["cal_year", "grp"]).junior_pct).abs().max() < 1e-9
t = c5.dropna(subset=["fgroup"]).groupby(["cal_year", "fgroup"])[["junior_n", "n"]].sum()
assert (100 * t.junior_n / t.n - by_field.set_index(["cal_year", "fgroup"]).junior_pct).abs().max() < 1e-9
t = cold.groupby(["cal_year", "grp"])[["junior_n", "n"]].sum()
assert (100 * t.junior_n / t.n - junior_ai.set_index(["cal_year", "grp"]).junior_pct).abs().max() < 1e-6
t = cent.dropna(subset=["fgroup"]).groupby(["cohort", "fgroup"])[["junior_n", "n"]].sum()
assert (100 * t.junior_n / t.n - entry_field.set_index(["cohort", "fgroup"]).junior_pct).abs().max() < 1e-6
cy_countries = EU31 + ["United States", "Rest of world"]
cy_groups = sorted(by_field.fgroup.unique())
ci_, gi_ = {c: i for i, c in enumerate(cy_countries)}, {g: i for i, g in enumerate(cy_groups)}
assert set(c5.country) <= set(cy_countries) and set(cent.country) <= set(cy_countries)
gidx = lambda s: s.map(gi_).fillna(-1).astype(int)          # -1: no usable degree name

# ---- slides 1 and 2 by predicted sex (pull_sex.py): the same rows as the three files above, split by sex.
# Each split must add up, sex by sex, to the country file the slides already use: same person-years, same junior jobs.
sex5 = pd.read_csv(os.path.join(INPUTS, "junior_first5_by_sex.csv"))
sexold = pd.read_csv(os.path.join(INPUTS, "junior_old_by_sex.csv"))
sexent = pd.read_csv(os.path.join(INPUTS, "entry_by_sex.csv"))
for d in (sex5, sexold, sexent):
    d["sex"] = d.sex.replace({"not predicted": "empty"})   # the same name slide 5's file uses for people with no prediction
SEXI = {"Female": 0, "Male": 1}                  # the two predicted sexes; the residual group stays in the csv, out of the deck
SEX = ["Female", "Male"]                         # the same order in the deck: cy.sex[0] is Female
for name, df, cfile, keys in (("first five years", sex5, c5, ["cal_year", "country", "fgroup", "grp"]),
                              ("all graduates since 2005", sexold, cold, ["cal_year", "country", "grp"]),
                              ("starting job", sexent, cent, ["cohort", "country", "fgroup"])):
    a = df.groupby(keys, dropna=False)[["junior_n", "n"]].sum()
    b = cfile.groupby(keys, dropna=False)[["junior_n", "n"]].sum()
    j = a.join(b, rsuffix="_ref", how="outer")
    assert len(j) == len(b) and (j.n == j.n_ref).all() and (j.junior_n == j.junior_n_ref).all(), \
        f"the sex split of the {name} series does not carry the same rows as the country file"
    d = (100 * j.junior_n / j.n - 100 * j.junior_n_ref / j.n_ref).abs().max()
    assert d < 1e-9, f"the sex split of the {name} series shifts the junior share by {d:g} points"
    assert set(df.sex) <= {"Female", "Male", "empty"}, f"unexpected sex values in the {name} split: {sorted(set(df.sex))}"
s5, so, se = (d[d.sex.isin(SEXI)] for d in (sex5, sexold, sexent))
cy = dict(
    countries=cy_countries, groups=cy_groups,
    first5=[[ci_[r.country], int(r.cal_year), int(r.g), int(r.grp == "AI talent"), int(r.junior_n), int(r.n)] for r in c5.assign(g=gidx(c5.fgroup)).itertuples()],
    old=[[ci_[r.country], int(r.cal_year), int(r.grp == "AI talent"), int(r.junior_n), int(r.n)] for r in cold.itertuples()],
    entry=[[ci_[r.country], int(r.cohort), int(r.g), int(r.junior_n), int(r.n)] for r in cent.assign(g=gidx(cent.fgroup)).itertuples()],
    sex=SEX,   # index of the two predicted sexes, as written into the three arrays below
    first5_sex=[[ci_[r.country], int(r.cal_year), int(r.g), int(r.grp == "AI talent"), SEXI[r.sex], int(r.junior_n), int(r.n)] for r in s5.assign(g=gidx(s5.fgroup)).itertuples()],
    old_sex=[[ci_[r.country], int(r.cal_year), int(r.grp == "AI talent"), SEXI[r.sex], int(r.junior_n), int(r.n)] for r in so.itertuples()],
    entry_sex=[[ci_[r.country], int(r.cohort), int(r.g), SEXI[r.sex], int(r.junior_n), int(r.n)] for r in se.assign(g=gidx(se.fgroup)).itertuples()],
)
windows = pd.read_csv(os.path.join(FIG, "cohort_observation_windows_2026.csv")).set_index("cohort")
# graduation years whose two-year first-job window is not complete at the data end (shaded on the chart)
partial = [int(c) for c in windows.index[(windows.complete_2y_pct < 100) & (windows.index <= entry_field.cohort.max())]]
assert partial and partial == list(range(partial[0], int(entry_field.cohort.max()) + 1)), partial
last_window = [int(windows.loc[partial, "min_months_observed"].min()), int(windows.loc[partial, "max_months_observed"].max())]

# ---- slide 5: the same junior share split by predicted sex and by highest degree on file
# The two files come from the earlier lineage (commit 8b95005) and are a breakdown of the report's junior_ai series.
gender = pd.read_csv(os.path.join(DATA, "junior_stock_by_gender.csv"))
degree = pd.read_csv(os.path.join(DATA, "junior_stock_by_degree.csv"))
ja = junior_ai.assign(junior_n=junior_ai.junior_pct * junior_ai.n / 100).set_index(["cal_year", "grp"])
for name, df in (("gender", gender), ("degree", degree)):
    t = df.groupby(["cal_year", "grp"])[["junior_n", "n"]].sum()
    assert (t.n == ja.n).all(), f"{name} rows do not cover the same person-years as junior_ai"
    assert (100 * t.junior_n / t.n - ja.junior_pct).abs().max() < 1e-9, f"{name} shares do not reconcile to junior_ai"
by_gender = share(gender[gender.gender.ne("empty")], ["cal_year", "gender"])   # the residual unpredicted-sex rows stay out of the two sex lines
by_degree = share(degree, ["cal_year", "degree"])
# the all-graduates-since-2005 sex split of slides 1 and 2 is the same series as slide 5's: check the two pulls agree
g = sexold.groupby(["cal_year", "grp", "sex"])[["junior_n", "n"]].sum()
h = gender.set_index(["cal_year", "grp", "gender"])[["junior_n", "n"]].reindex(g.index)
assert (g.n == h.n).all() and (100 * g.junior_n / g.n - 100 * h.junior_n / h.n).abs().max() < 1e-9, \
    "the country-level sex split does not reproduce junior_stock_by_gender.csv"

# ---- slide 3: internships
fl = pd.read_csv(os.path.join(DATA, "internship_flows_country_year.csv"))
old = pd.read_csv(os.path.join(FIG, "internship_pathway_flows.csv"))
tot = lambda d, col, val: int(d[d[col] == val].n.sum())
for scope, sub in [("all", fl), ("period:2015-19", fl[fl.start_year <= 2019]), ("period:2020-23", fl[fl.start_year >= 2020]),
                   ("country:Germany", fl[fl.country == "Germany"]), ("country:Italy", fl[fl.country == "Italy"]),
                   ("country:United States", fl[fl.country == "United States"])]:
    o = old[old.scope == scope].set_index("target").n
    for t in S2:
        assert tot(sub, "stage2", t) == o[t], (scope, t)
    for t in S3:
        assert tot(sub, "stage3", t) == o[t], (scope, t)
countries = EU31 + ["United States"]
fl["c"] = fl.country.where(fl.country.isin(countries), "Rest of world")
names = countries + ["Rest of world"]
g = fl.assign(company=fl.company.fillna(""), stage3=fl.stage3.fillna("")) \
      .groupby(["c", "start_year", "stage2", "company", "stage3"]).n.sum().reset_index()
ix = lambda lst: {v: i for i, v in enumerate(lst)}
ci, si, oi, ti = ix(names), ix(S2), ix(CO), ix(S3)
flows = [[ci[r.c], int(r.start_year), si[r.stage2], oi.get(r.company, -1), ti.get(r.stage3, -1), int(r.n)] for r in g.itertuples()]
assert sum(f[5] for f in flows) == int(fl.n.sum())

# ---- slide 4: the report's 60,000-point cloud, moved into the coordinates of the hexagon layout
import re  # noqa: E402
import numpy as np  # noqa: E402
html = open(os.path.join(FIG, "report.html"), encoding="utf-8").read()
circ = np.array(re.findall(r'<circle cx="([\d.]+)" cy="([\d.]+)"', html), dtype=float)
pdata = json.loads(re.search(r"const UMAP_DATA = (\[.*?\]);\n", html, flags=re.S).group(1))
pgroups = json.loads(re.search(r"const UMAP_GROUPS = (\[.*?\]);", html).group(1))
assert len(circ) == len(pdata) == 60000, (len(circ), len(pdata))
known = {r["f"]: (r["x"], r["y"]) for r in rep["field_map"]["search"]}
idx = [i for i, r in enumerate(pdata) if r["f"] in known]
xy = np.array([known[pdata[i]["f"]] for i in idx])
fit = [np.polyfit(circ[idx, k], xy[:, k], 1) for k in (0, 1)]          # svg -> layout is one scale + shift per axis
res = max(np.abs(np.polyval(fit[k], circ[idx, k]) - xy[:, k]).max() for k in (0, 1))
hexsize = rep["field_map"]["hex_size"]
print(f"point cloud: {len(idx)} anchor names, worst misplacement {res:.4f} layout units (one hexagon = {hexsize:.3f})")
assert len(idx) > 1000 and res < hexsize / 2, "point cloud does not line up with the hexagon layout"
px, py = (np.polyval(fit[k], circ[:, k]) for k in (0, 1))
order = sorted(range(len(pdata)), key=lambda i: pdata[i]["n"])            # common names drawn last, on top
points = dict(groups=pgroups, rows=[[round(float(px[i]), 3), round(float(py[i]), 3), pdata[i]["g"], pdata[i]["n"], pdata[i]["f"]] for i in order])

# ---- slide 4: per-hexagon counts with every degree name of the Oct-2026 delivery placed (map_place_cortex.py)
fm = dict(rep["field_map"])
MAP_CSV = os.path.join(DATA, "hex_metrics_2026.csv")
if os.path.exists(MAP_CSV):
    hm = pd.read_csv(MAP_CSV)
    tot = json.load(open(os.path.join(DATA, "hex_metrics_totals.json")))
    hold = json.load(open(os.path.join(DATA, "hex_holdout.json")))
    lay = hm[hm.in_layout].set_index("hex")
    old_n = pd.Series([h["n26"] for h in fm["hexes"]])
    # the names already in the layout must still carry the report's graduates, hexagon by hexagon
    assert (lay.users.reindex(old_n.index).fillna(0).astype(int) == old_n).all(), "layout names no longer reproduce the report's hexagon counts"
    allh = hm.groupby("hex")[["users", "names", "n_pre", "j_pre", "n_post", "j_post", "ai"]].sum() \
             .reindex(range(len(fm["hexes"]))).fillna(0)          # hexagons none of whose names occur in this population
    hexes = []
    for i, h in enumerate(fm["hexes"]):
        r = allh.loc[i]
        hexes.append(dict(h, fields=int(r.names), n26=int(r.users),
                          j_pre=round(100 * r.j_pre / r.n_pre, 1) if r.n_pre >= 30 else None,
                          j_post=round(100 * r.j_post / r.n_post, 1) if r.n_post >= 30 else None,
                          ai=round(100 * r.ai / r.users, 2) if r.users >= 30 else None))
    fm.update(hexes=hexes, n_fields=int(tot["names"]), n_layout=int(rep["field_map"]["n_fields"]), graduates=int(tot["graduates"]),
              graduates_named=int(tot["graduates_with_name"]), graduates_on_map=int(allh.users.sum()), holdout=hold)
    print(f"map: {tot['names']:,} names ({tot['names_in_layout']:,} in the layout), {int(allh.users.sum()):,} of {tot['graduates']:,} graduates; "
          f"hold-out within one hexagon {100*hold['within1']:.1f}%")

out = dict(
    points=points,
    meta=dict(rep["meta"], unclassified_pct=round(unclassified_pct, 1), internships=int(fl.n.sum()), last_cohort_months=last_window, partial_cohorts=partial,
              pivot=PIVOT, last_full_year=LAST_FULL, fixed_mix=fixed_mix),
    cy=cy,
    stock_gender=rec(by_gender[["cal_year", "gender", "junior_pct", "n"]]),
    stock_degree=rec(by_degree[["cal_year", "degree", "junior_pct", "n"]]),
    flows=dict(countries=names, eu31=EU31, eu27=[c for c in EU31 if c not in NON_EU27], s2=S2, co=CO, s3=S3, rows=flows),
    field_map=fm,
)
sys.path.insert(0, os.path.join(HERE, "build"))
import splits  # noqa: E402
gone = [f for f in splits.FILES + splits.INTERNSHIPS if not os.path.exists(os.path.join(INPUTS, f))]
assert not gone, f"missing in {INPUTS}: {gone}"
out = splits.add(out, DATA, INPUTS)  # sex by degree, internships and map by sex
js = splits.dumps(out)
tmp = os.path.join(DATA, "deck_data.js.tmp")
open(tmp, "w", encoding="utf-8").write(js)
os.replace(tmp, os.path.join(DATA, "deck_data.js"))
print(f"deck_data.js {len(js)/1e6:.1f} MB; flows rows {len(flows)}; unclassified person-years {unclassified_pct:.1f}%")
print(cs.pivot(index="cal_year", columns="grp", values="junior_pct").round(1).to_string())
for label, df, key in (("sex", by_gender, "gender"), ("degree", by_degree, "degree")):
    last = df[df.cal_year == df.cal_year.max()].sort_values("junior_pct", ascending=False)
    print(f"{label} {int(df.cal_year.max())}: " + "; ".join(f"{r[key]} {r['junior_pct']:.1f}% (n={int(r['n']):,})" for _, r in last.iterrows()))
