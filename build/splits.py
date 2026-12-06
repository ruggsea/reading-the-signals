"""The sex and highest-degree splits written by pull_sex.py, added to the deck data.

build_data.py calls add() at its end. While the seven files are absent the deck data is unchanged and the controls that
need them stay hidden; with only some of them present the build stops.

pull_sex.py checks each result against the files the slides use before it removes cells under 10. Here the published
files are checked again: no cell may exceed its reference, and what the removal takes away is printed and bounded.

Run alone, `python3 build/splits.py <repo dir> <folder of the split files>` adds the splits to an existing data/deck_data.js.
"""
import json
import os
import sys

import pandas as pd

FILES = ["junior_first5_by_sex_degree.csv", "junior_first5_by_field_sex_degree.csv", "junior_old_by_sex_degree.csv",
         "entry_by_sex_degree.csv", "entry_by_field_sex_degree.csv", "hex_metrics_2026_by_sex.csv"]
INTERNSHIPS = ["internship_sex_next.csv", "internship_sex_later.csv"]    # their own pair: the slide stays unsplit without them
ALL_DEGREES = ["Associate", "Bachelor", "Master", "Doctor", "MBA", "no higher-education degree on file"]
CS = "CS / IT"
MAX_HIDDEN = .02                                           # share of a hexagon's graduates of one sex that may be removed
NO_DEGREE = "no higher-education degree on file"
LEVELS = ["Bachelor", "Master", "Doctor"]                  # the degree levels offered on slides 1 and 2
SEXES = {"Female": 0, "Male": 1, "empty": 2}
MIN_HEX = 30                                               # as for the map without the split


def reconcile(new, ref, keys, value, floor, label):
    """new, summed over what it adds, against ref: never larger in any cell, and at least `floor` of the total kept."""
    a = new.groupby(keys, dropna=False)[value].sum()
    b = ref.groupby(keys, dropna=False)[value].sum()
    assert a.index.isin(b.index).all(), f"{label}: cells that the reference file does not have"
    over = int((a > b.reindex(a.index)).sum())
    assert over == 0, f"{label}: {over} cells larger than in the reference file"
    kept = a.sum() / b.sum()
    print(f"  {label}: {kept:.4%} of {int(b.sum()):,} kept after removing small cells", flush=True)
    assert kept >= floor, f"{label}: only {kept:.2%} kept, under {floor:.0%}"


def missing(d, ref, keys, levels, total=None):
    """What the removal of small cells can have taken from one (keys, sex, level) cell: nothing where the cell is there or
    where the sex file, which has no cells removed, is matched in full; otherwise at most the difference."""
    k = keys + ["sex"]
    have = d.groupby(k + ["degree"]).n.sum()
    short = ref.groupby(k).n.sum()
    short = short - have.groupby(level=k).sum().reindex(short.index).fillna(0)
    assert (short >= 0).all(), "a degree split is larger than its sex file"
    short = short[short > 0].rename("n").reset_index()
    cross = short.merge(pd.DataFrame({"degree": levels}), how="cross")
    cross = cross[~pd.MultiIndex.from_frame(cross[k + ["degree"]]).isin(have.index)]
    if total is None or cross.empty:
        return cross
    # a split by field can also be held against the split without field: where that cell is there, no field can lack more
    # of a level than the fields together lack of it
    j = [c for c in k if c != "fgroup"] + ["degree"]
    left = total - d.groupby(j).n.sum().reindex(total.index).fillna(0)
    assert (left >= 0).all(), "the split by field is larger than the split without it"
    cap = left.reindex(pd.MultiIndex.from_frame(cross[j])).to_numpy()
    cross = cross.assign(n=cross.n.where(pd.isna(cap) | (cross.n <= cap), cap).astype(int), cap=cap, cs=cross.fgroup.eq(CS))
    cross = cross[cross.n > 0]
    # n bounds one field; pooled shares the same limit among the fields of one line (computer science, or all the others)
    line = cross.groupby(j + ["cs"]).n.transform("sum")
    return cross.assign(pooled=cross.n * (cross.cap / line).where(cross.cap < line, 1).fillna(1))


def add(out, data, inputs=None):
    """data: the repository's data folder. inputs: the folder of the split files, outside the repository."""
    find = lambda f: os.path.join(inputs, f) if inputs and os.path.exists(os.path.join(inputs, f)) else os.path.join(data, f)
    have = [f for f in FILES + INTERNSHIPS if os.path.exists(find(f))]
    if not have:
        print("sex by degree: no split files, deck data unchanged")
        return out
    assert set(FILES) <= set(have), f"missing split files: {sorted(set(FILES) - set(have))}"
    interns = [f for f in INTERNSHIPS if f in have]
    assert len(interns) in (0, 2), f"only one of the internship split files is here: {interns}"
    read = lambda f: pd.read_csv(find(f))
    split = {f: read(f) for f in FILES + interns}
    for f, d in split.items():
        assert set(d.sex) <= set(SEXES), f"{f}: unexpected sex values {sorted(set(d.sex))}"

    jobs = [("junior_first5_by_sex_degree.csv", "junior_first5_by_country.csv", ["cal_year", "country", "grp"], .99),
            ("junior_first5_by_field_sex_degree.csv", "junior_first5_by_country.csv", ["cal_year", "country", "fgroup"], .97),
            ("junior_old_by_sex_degree.csv", "junior_old_by_country.csv", ["cal_year", "country", "grp"], .99),
            ("entry_by_sex_degree.csv", "entry_by_country.csv", ["cohort", "country"], .98),
            ("entry_by_field_sex_degree.csv", "entry_by_country.csv", ["cohort", "country", "fgroup"], .93)]
    for f, ref, keys, floor in jobs:
        for v in ("n", "junior_n"):
            reconcile(split[f], read(ref), keys, v, floor - (0 if v == "n" else .01), f"{f} {v}")
    # female + male + no prediction = the file the slides use, job for job, on the sex files the degree split is checked against
    for f, ref, keys in (("junior_first5_by_sex.csv", "junior_first5_by_country.csv", ["cal_year", "country", "fgroup", "grp"]),
                         ("junior_old_by_sex.csv", "junior_old_by_country.csv", ["cal_year", "country", "grp"]),
                         ("entry_by_sex.csv", "entry_by_country.csv", ["cohort", "country", "fgroup"])):
        a = read(f).groupby(keys, dropna=False)[["junior_n", "n"]].sum()
        c = read(ref).groupby(keys, dropna=False)[["junior_n", "n"]].sum()
        assert a.sort_index().equals(c.sort_index()), f"{f}: female + male + no prediction is not {ref}"
        print(f"  {f}: female + male + no prediction equals {ref} in all {len(c):,} cells", flush=True)
    hexes = split["hex_metrics_2026_by_sex.csv"]
    reconcile(hexes, read("hex_metrics_2026.csv"), ["hex", "in_layout"], "users", .99, "map by sex")

    cy = out["cy"]
    ci = {c: i for i, c in enumerate(cy["countries"])}
    gi = {g: i for i, g in enumerate(cy["groups"])}

    def compact(f, xk, second):
        d = split[f]
        d = d[d.degree.isin(LEVELS)]
        assert set(d.country) <= set(ci), f"{f}: unknown countries"
        two = d.grp.eq("AI talent").astype(int) if second == "ai" else d.fgroup.map(gi).fillna(-1).astype(int)
        return [[ci[c], int(x), int(s), SEXES[sx], LEVELS.index(g), int(j), int(n)]
                for c, x, s, sx, g, j, n in zip(d.country, d[xk], two, d.sex, d.degree, d.junior_n, d.n)]

    cy.update(levels=LEVELS,
              first5_deg=compact("junior_first5_by_sex_degree.csv", "cal_year", "ai"),
              old_deg=compact("junior_old_by_sex_degree.csv", "cal_year", "ai"),
              first5_fdeg=compact("junior_first5_by_field_sex_degree.csv", "cal_year", "field"),
              entry_fdeg=compact("entry_by_field_sex_degree.csv", "cohort", "field"))

    # per cell, what may be missing from it: the page leaves out any line with a point that could lack more than 1%
    unify = lambda x: x.assign(sex=x.sex.replace({"not predicted": "empty"}))

    def gaps(f, ref, xk, second):
        keys = [xk, "country"] + (["grp"] if second == "ai" else ["fgroup"])
        d, r = split[f], unify(read(ref))
        if second != "ai":
            d, r = d[d.fgroup.notna()], r[r.fgroup.notna()]
        total = None
        if second != "ai":
            plain = split[f.replace("_field", "")]
            by = [xk, "country", "sex", "degree"]
            if "grp" in plain:                      # total only where both halves of it are published
                t = plain.groupby(by).n.agg(["sum", "size"])
                total = t["sum"][t["size"] == 2]
            else:
                total = plain.groupby(by).n.sum()
        m = missing(d, r, keys, LEVELS, total)
        two = m.grp.eq("AI talent").astype(int) if second == "ai" else m.fgroup.map(gi)
        more = [[]] * len(m) if second == "ai" else [[round(float(v), 2)] for v in m.get("pooled", m.n)]
        return [[ci[c], int(x), int(s), SEXES[sx], LEVELS.index(g), int(n)] + p
                for c, x, s, sx, g, n, p in zip(m.country, m[xk], two, m.sex, m.degree, m.n, more)]

    cy.update(first5_miss=gaps("junior_first5_by_sex_degree.csv", "junior_first5_by_sex.csv", "cal_year", "ai"),
              old_miss=gaps("junior_old_by_sex_degree.csv", "junior_old_by_sex.csv", "cal_year", "ai"),
              first5_fmiss=gaps("junior_first5_by_field_sex_degree.csv", "junior_first5_by_sex.csv", "cal_year", "field"),
              entry_fmiss=gaps("entry_by_field_sex_degree.csv", "entry_by_sex.csv", "cohort", "field"))

    # degree slide: every highest degree by predicted sex, all graduates since 2005, every location
    d = split["junior_old_by_sex_degree.csv"]
    g = d[d.sex.isin(["Female", "Male"])].groupby(["cal_year", "sex", "degree"], as_index=False)[["junior_n", "n"]].sum()
    m = missing(d, unify(read("junior_old_by_sex.csv")), ["cal_year", "country", "grp"], ALL_DEGREES)
    m = m[m.sex.isin(["Female", "Male"])].groupby(["cal_year", "sex", "degree"]).n.sum()
    got = g.set_index(["cal_year", "sex", "degree"]).n
    worst = (m / (m + got.reindex(m.index))).max() if len(m) else 0
    print(f"  degree slide: at most {worst:.3%} of any point can be missing", flush=True)
    assert worst < .005, "too much of a point of the degree slide may have been removed"
    out["stock_sex_degree"] = [dict(cal_year=int(r.cal_year), sex=r.sex, degree=r.degree, junior_pct=100 * r.junior_n / r.n, n=int(r.n))
                               for r in g.itertuples()]

    # internships: first step and later step by sex, in the coarser columns of the split
    if interns:
        from_ref = read("internship_flows_country_year.csv")
        fl = out["flows"]
        fi = {c: i for i, c in enumerate(fl["countries"])}
        ix = lambda key: {v: i for i, v in enumerate(fl[key])}
        si, ti = ix("s2"), ix("s3")
        from_ref["country"] = from_ref.country.where(from_ref.country.isin(fi), "Rest of world")
        from_ref["period"] = (from_ref.start_year <= 2019).map({True: "2015-19", False: "2020-23"})
        from_ref["company"] = from_ref.company.where(from_ref.company.isna() | (from_ref.company == "same company"), "another or unknown")
        nxt, later = split["internship_sex_next.csv"], split["internship_sex_later.csv"]
        reconcile(nxt, from_ref, ["country", "period", "stage2", "company"], "n", .99, "internships by sex, first step")
        reconcile(later, from_ref[from_ref.stage3.notna()], ["country", "period", "stage3"], "n", .99, "internships by sex, two years on")
        pi = {"2015-19": 0, "2020-23": 1}
        co = {"same company": 0, "another or unknown": 1}      # the page adds "different" and "unknown" together anyway
        fl["sex_next"] = [[fi[r.country], pi[r.period], si[r.stage2], co.get(r.company, -1), SEXES[r.sex], int(r.n)] for r in nxt.itertuples()]
        fl["sex_later"] = [[fi[r.country], pi[r.period], ti[r.stage3], SEXES[r.sex], int(r.n)] for r in later.itertuples()]
    else:
        print("  internships by sex: files absent, that slide stays unsplit", flush=True)

    # map: the counts of every hexagon, by sex
    # a sex of a hexagon is shown only if what can be missing from it is small
    part = ["hex", "in_layout"]
    whole = read("hex_metrics_2026.csv").set_index(part).users
    short = whole - hexes.groupby(part).users.sum().reindex(whole.index).fillna(0)
    hidden = {}
    for s in ("Female", "Male"):
        u = hexes[hexes.sex == s].set_index(part).users.reindex(whole.index)
        lost = short.where(u.isna(), 0).groupby(level="hex").sum()
        hidden[s] = set(lost.index[lost > MAX_HIDDEN * (lost + u.fillna(0).groupby(level="hex").sum())])
        print(f"  map, {s}: {len(hidden[s]):,} of {len(lost):,} hexagons not shown, "
              f"{whole.groupby(level='hex').sum().loc[list(hidden[s])].sum() / whole.sum():.2%} of graduates", flush=True)
    h = hexes[hexes.sex.isin(["Female", "Male"])].groupby(["hex", "sex"])[["users", "n_pre", "j_pre", "n_post", "j_post", "ai"]].sum()
    share = lambda j, n, digits: round(100 * j / n, digits) if n >= MIN_HEX else None
    for i, cell in enumerate(out["field_map"]["hexes"]):
        both = []
        for s in ("Female", "Male"):
            r = h.loc[(i, s)] if (i, s) in h.index and i not in hidden[s] else None
            both.append(dict(n26=None if i in hidden[s] else 0, j_pre=None, j_post=None, ai=None) if r is None else
                        dict(n26=int(r.users), j_pre=share(r.j_pre, r.n_pre, 1), j_post=share(r.j_post, r.n_post, 1), ai=share(r.ai, r.users, 2)))
        cell["sex"] = both
    print(f"sex by degree: added; slide 1 and 2 rows {len(cy['first5_deg']):,} / {len(cy['old_deg']):,} / "
          f"{len(cy['first5_fdeg']):,} / {len(cy['entry_fdeg']):,}")
    return out


def dumps(out):
    return "window.D=" + json.dumps(out, allow_nan=False, separators=(",", ":"), ensure_ascii=False) + ";\n"


if __name__ == "__main__":
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    path = os.path.join(root, "data", "deck_data.js")
    src = open(path, encoding="utf-8").read()
    js = dumps(add(json.loads(src[src.index("=") + 1:].rstrip().rstrip(";")), os.path.join(root, "data"), sys.argv[2]))
    open(path + ".tmp", "w", encoding="utf-8").write(js)
    os.replace(path + ".tmp", path)
    print(f"deck_data.js {len(js) / 1e6:.1f} MB")
