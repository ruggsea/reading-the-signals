"""Two server-side aggregations for the talk, on the same Snowflake engine as the Oct-2026 report.

Run from the revelio_ai checkout:
  REVELIO_BASIS=2026 REVELIO_SUFFIX=full2026 REVELIO_ENGINE=snowflake .venv/bin/python <this file> <out_dir>

Writes:
  internship_flows_country_year.csv  country x internship start year x first outcome x employer x two-year step
  junior_stock_by_field.csv          calendar year x field group x AI-talent flag: junior share of employed graduates
  junior_stock_by_gender.csv         calendar year x predicted sex x AI-talent flag: junior share of employed graduates
  junior_stock_by_degree.csv         calendar year x highest degree x AI-talent flag: junior share of employed graduates
Every file is checked against the files the report was built from, and the gender and degree breakdowns are
checked to add up to the same ungrouped junior stock; any mismatch stops the script.
"""
import os
import sys

import pandas as pd

REPO = os.getcwd()
sys.path.insert(0, REPO)
OUT = sys.argv[1]
import career_config as cfg  # noqa: E402

assert cfg.BASIS == "2026"
FIG = os.path.join(REPO, cfg.FIG)

# ---- 1. internships (skipped when the file is already there)
FLOWS = os.path.join(OUT, "internship_flows_country_year.csv")
if not os.path.exists(FLOWS):
    import analyze_junior_flows as jf  # noqa: E402

    con = cfg.duck_connect()
    jf.build_views(con)
    jf.build_pathway_tables(con)
    flows = con.execute(f"""
        SELECT country, yr AS start_year, stage2, company, stage3, COUNT(*) AS n
        FROM ({jf.PATHWAY_ROWS}) GROUP BY ALL ORDER BY ALL""").df()
    con.close()
    flows.columns = [c.lower() for c in flows.columns]
    ref = pd.read_csv(os.path.join(FIG, "internship_outcomes_by_country_year.csv"))
    key = ["country", "start_year", "stage2", "company"]
    a = flows.groupby(key, dropna=False).n.sum().reset_index()
    m = a.merge(ref, on=key, how="outer", suffixes=("", "_ref"))
    assert len(m) == len(ref) and (m.n == m.n_ref).all(), "internship counts differ from the 9 Nov export"
    flows.to_csv(FLOWS, index=False)
    print("internships:", int(flows.n.sum()), "rows", len(flows), "- matches the 9 Nov export")

# ---- 2. junior share of the employed, by field group
import analyze_longitudinal_careers as lc  # noqa: E402
import sf_engine as sf  # noqa: E402

con = cfg.duck_connect()
lc.build_views(con)
stock = con.execute(f"""
    SELECT year(e.d) AS cal_year, u.degree_group AS fgroup,
      CASE WHEN a.USER_ID IS NOT NULL THEN 'AI talent' ELSE 'Other graduates' END AS grp,
      SUM(CASE WHEN e.SENIORITY IN (1,2) THEN 1 ELSE 0 END) AS junior_n,
      COUNT(*) AS n
    FROM exploded e LEFT JOIN (SELECT DISTINCT USER_ID FROM ai) a USING(USER_ID)
    LEFT JOIN ueg u ON u.USER_ID = e.USER_ID
    WHERE year(e.d) BETWEEN 2015 AND {lc.END_YEAR}
    GROUP BY 1,2,3 ORDER BY 1,2,3""").df()
con.close()
stock.columns = [c.lower() for c in stock.columns]
ref = pd.read_csv(os.path.join(FIG, "junior_stock_ai_vs_not.csv")).set_index(["cal_year", "grp"])
chk = stock.groupby(["cal_year", "grp"])[["junior_n", "n"]].sum()
chk["junior_pct"] = 100 * chk.junior_n / chk.n
j = chk.join(ref, rsuffix="_ref")
assert len(j) == len(ref) and (j.n == j.n_ref).all() and (j.junior_pct - j.junior_pct_ref).abs().max() < 1e-6, \
    "stock by field does not add up to junior_stock_ai_vs_not.csv"
stock.to_csv(os.path.join(OUT, "junior_stock_by_field.csv"), index=False)
print("stock person-years:", int(stock.n.sum()), "- adds up to junior_stock_ai_vs_not.csv")

# ---- 3. the same stock split by predicted sex and by highest degree
con = cfg.duck_connect()
lc.build_views(con)
YRS = f"year(e.d) BETWEEN 2015 AND {lc.END_YEAR}"
GRP = "CASE WHEN a.USER_ID IS NOT NULL THEN 'AI talent' ELSE 'Other graduates' END"
AI = "LEFT JOIN (SELECT DISTINCT USER_ID FROM ai) a USING(USER_ID)"
CELLS = "SUM(CASE WHEN e.SENIORITY IN (1,2) THEN 1 ELSE 0 END) AS junior_n, COUNT(*) AS n"
tot = con.execute(f"""
    SELECT year(e.d) AS cal_year, {CELLS}
    FROM exploded e WHERE {YRS} GROUP BY 1 ORDER BY 1""").df()
by_gender = con.execute(f"""
    SELECT year(e.d) AS cal_year, {GRP} AS grp, COALESCE(u.SEX_PREDICTED, 'not predicted') AS gender, {CELLS}
    FROM exploded e {AI}
    LEFT JOIN {cfg.DB}.{sf.SCHEMA}.INDIVIDUAL_USER u ON u.USER_ID = e.USER_ID
    WHERE {YRS} GROUP BY 1,2,3 ORDER BY 1,2,3""").df()
by_degree = con.execute(f"""
    SELECT year(e.d) AS cal_year, {GRP} AS grp,
      COALESCE(g.top_degree, 'no higher-education degree on file') AS degree, {CELLS}
    FROM exploded e {AI}
    LEFT JOIN gradlvl g ON g.USER_ID = e.USER_ID
    WHERE {YRS} GROUP BY 1,2,3 ORDER BY 1,2,3""").df()
con.close()
tot.columns = [c.lower() for c in tot.columns]
new = (("gender", by_gender), ("degree", by_degree))
for name, df in new:
    df.columns = [c.lower() for c in df.columns]
    # same population as the report file, year by year and group by group
    g = df.groupby(["cal_year", "grp"])[["junior_n", "n"]].sum()
    g["junior_pct"] = 100 * g.junior_n / g.n
    j = g.join(ref, rsuffix="_ref")
    assert len(j) == len(ref) and (j.n == j.n_ref).all() and (j.junior_pct - j.junior_pct_ref).abs().max() < 1e-6, \
        f"stock by {name} does not add up to junior_stock_ai_vs_not.csv"
    # and the same total as the ungrouped junior stock, year by year
    s = df.groupby("cal_year")[["junior_n", "n"]].sum().join(tot.set_index("cal_year")[["junior_n", "n"]], rsuffix="_tot")
    assert (s.n == s.n_tot).all(), f"stock by {name} does not sum to the ungrouped junior stock"
    assert (100 * s.junior_n / s.n - 100 * s.junior_n_tot / s.n_tot).abs().max() < 1e-9, \
        f"junior share by {name} differs from the ungrouped junior share"
    df.to_csv(os.path.join(OUT, f"junior_stock_by_{name}.csv"), index=False)
for name, df in new:
    last = df[(df.cal_year == lc.END_YEAR - 1) & (df.grp == "Other graduates")]
    print(f"{name}: {len(df)} rows, {int(df.n.sum()):,} person-years;", "; ".join(
        f"{r.iloc[2]} {100 * r.junior_n / r.n:.3f}% (n={int(r.n):,})" for _, r in last.iterrows()),
        f"- {lc.END_YEAR - 1}, all graduates")
