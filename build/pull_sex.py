"""Sex split for slides 1 and 2, on the same Snowflake rows as the country files.

Each series keeps its country column, so the where selector and the sex selector work together:
  first5  every job held in the graduation year or the five after      -> job calendar year, field group, AI flag, predicted sex
  old     every job started since 2015, all graduates since 2005       -> job calendar year, AI flag, predicted sex
  entry   starting job (6 months before to 24 months after graduating) -> graduation cohort, field group, predicted sex
The 31 European countries and the US are kept by name; everything else is "Rest of world", exactly as in
junior_first5_by_country.csv, junior_old_by_country.csv and entry_by_country.csv.

Run from the revelio_ai checkout (session-temporary objects only):
  REVELIO_BASIS=2026 REVELIO_SUFFIX=full2026 REVELIO_ENGINE=snowflake .venv/bin/python <this file> <out_dir>

Sex is predicted per person by Revelio (INDIVIDUAL_USER.SEX_PREDICTED); people without a prediction are kept as
"not predicted" so that summing over sex reproduces the ungrouped series exactly. Each file is written only if
its rows add up, sex by sex, to the country file the slides already use (same n and junior_n, cell by cell).
"""
import os
import sys

import pandas as pd

REPO = os.getcwd()
sys.path.insert(0, REPO)
OUT = sys.argv[1]
import career_config as cfg  # noqa: E402
import analyze_junior_flows as jf  # noqa: E402
import sf_engine as sf  # noqa: E402

assert cfg.BASIS == "2026"
IU = f"{cfg.DB}.{sf.SCHEMA}.INDIVIDUAL_USER"
SEX = f"COALESCE(iu.SEX_PREDICTED, 'not predicted')"
NAMED = [c for c in jf.EUROPE.replace("'", "").split(",") if c] + ["United States"]
IN = ",".join("'" + c + "'" for c in NAMED)
bucket = lambda col: f"CASE WHEN {col} IN ({IN}) THEN {col} ELSE 'Rest of world' END"
lo, hi = jf.YEARS_SINCE_GRAD
low = lambda d: d.rename(columns=str.lower)
KEYS = {"first5": ["cal_year", "country", "fgroup", "grp"], "old": ["cal_year", "country", "grp"], "entry": ["cohort", "country", "fgroup"]}


def check(d, name, ref_file):
    """The sex rows must add up to the country file already on the slides, cell by cell and sex by sex."""
    ref = pd.read_csv(os.path.join(OUT, ref_file))
    keys = KEYS[name]
    a = d.groupby(keys, dropna=False)[["junior_n", "n"]].sum().reset_index()
    b = ref.groupby(keys, dropna=False)[["junior_n", "n"]].sum().reset_index()
    m = a.merge(b, on=keys, how="outer", suffixes=("", "_ref"))
    assert len(m) == len(b), f"{name} by sex has {len(m)} cells against {len(b)} in {ref_file}"
    assert (m.n == m.n_ref).all(), f"{name} by sex does not carry the same person-years as {ref_file}"
    assert (m.junior_n == m.junior_n_ref).all(), f"{name} by sex does not carry the same junior jobs as {ref_file}"
    diff = (100 * m.junior_n / m.n - 100 * m.junior_n_ref / m.n_ref).abs().max()
    assert diff < 1e-9, f"{name} by sex shifts the junior share by {diff:g} points against {ref_file}"
    print(f"{name}: {len(d)} rows, adds up to {ref_file} ({len(b)} cells, worst share difference {diff:g} points)", flush=True)


# ---- first5 and old: the views of analyze_junior_flows
con = cfg.duck_connect()
jf.build_views(con)
con.execute(f"CREATE VIEW ai AS SELECT * FROM read_parquet('{cfg.DATA}/ai_flag_{cfg.SUFFIX}.parquet')")
con.execute(f"CREATE VIEW ueg AS SELECT * FROM read_parquet('{cfg.UEG}')")
con.execute("CREATE TABLE aiu AS SELECT DISTINCT USER_ID FROM ai")
con.execute(f"""CREATE TABLE person AS
    SELECT g.USER_ID, g.grad_date, u.degree_group AS fgroup,
           CASE WHEN a.USER_ID IS NOT NULL THEN 'AI talent' ELSE 'Other graduates' END AS grp,
           {SEX} AS sex
    FROM grad g LEFT JOIN aiu a USING (USER_ID) LEFT JOIN ueg u ON u.USER_ID = g.USER_ID
    LEFT JOIN {IU} iu ON iu.USER_ID = g.USER_ID""")
first5 = low(con.execute(f"""
    WITH py AS (
      SELECT s.SENIORITY, {bucket('s.COUNTRY')} AS country, g.fgroup, g.grp, g.sex, g.grad_date,
             unnest(generate_series(year(s.sd), year(s.ed))) AS yr
      FROM spans s JOIN person g USING (USER_ID))
    SELECT yr AS cal_year, country, fgroup, grp, sex,
           SUM(CASE WHEN SENIORITY IN (1,2) THEN 1 ELSE 0 END) AS junior_n, COUNT(*) AS n
    FROM py
    WHERE yr BETWEEN 2015 AND {jf.END_YEAR} AND yr - year(grad_date) BETWEEN {lo} AND {hi}
    GROUP BY ALL ORDER BY ALL""").df())
old = low(con.execute(f"""
    WITH py AS (
      SELECT s.SENIORITY, {bucket('s.COUNTRY')} AS country,
             CASE WHEN a.USER_ID IS NOT NULL THEN 'AI talent' ELSE 'Other graduates' END AS grp,
             {SEX} AS sex,
             unnest(generate_series(year(s.sd), year(s.ed))) AS yr
      FROM spans s LEFT JOIN aiu a USING (USER_ID)
      LEFT JOIN {IU} iu ON iu.USER_ID = s.USER_ID
      WHERE year(s.sd) >= 2015)
    SELECT yr AS cal_year, country, grp, sex,
           SUM(CASE WHEN SENIORITY IN (1,2) THEN 1 ELSE 0 END) AS junior_n, COUNT(*) AS n
    FROM py WHERE yr BETWEEN 2015 AND {jf.END_YEAR}
    GROUP BY ALL ORDER BY ALL""").df())
con.close()
check(first5, "first5", "junior_first5_by_country.csv")
check(old, "old", "junior_old_by_country.csv")
first5.to_csv(os.path.join(OUT, "junior_first5_by_sex.csv"), index=False)
old.to_csv(os.path.join(OUT, "junior_old_by_sex.csv"), index=False)

# ---- entry: the views of analyze_longitudinal_deep
import analyze_longitudinal_deep as ld  # noqa: E402

con = cfg.duck_connect()
ld.build_views(con)
entry = low(con.execute(f"""
    WITH c AS (
      SELECT g.USER_ID, arg_min(p.COUNTRY, (TRY_CAST(p.STARTDATE AS DATE), p.POSITION_ID)) AS country
      FROM fgrp g JOIN pos p ON p.USER_ID = g.USER_ID
      WHERE p.SENIORITY IS NOT NULL
        AND TRY_CAST(p.STARTDATE AS DATE) >= g.grad_date - INTERVAL 6 MONTH
        AND TRY_CAST(p.STARTDATE AS DATE) <= g.grad_date + INTERVAL 24 MONTH
      GROUP BY 1)
    SELECT f.cohort, {bucket('c.country')} AS country, f.fgroup, {SEX} AS sex,
           SUM(CASE WHEN f.entry_sen IN (1,2) THEN 1 ELSE 0 END) AS junior_n, COUNT(*) AS n
    FROM first_job f LEFT JOIN c USING (USER_ID)
    LEFT JOIN {IU} iu ON iu.USER_ID = f.USER_ID
    WHERE f.entry_sen IS NOT NULL AND f.cohort BETWEEN 2005 AND {ld.LAST}
    GROUP BY ALL ORDER BY ALL""").df())
con.close()
check(entry, "entry", "entry_by_country.csv")
entry.to_csv(os.path.join(OUT, "entry_by_sex.csv"), index=False)

# ---- what the slides will show: the last year, all countries, by sex
for name, d, xk, x in (("first5", first5, "cal_year", jf.END_YEAR), ("old", old, "cal_year", jf.END_YEAR),
                       ("entry", entry, "cohort", int(entry.cohort.max()))):
    t = d[d[xk] == x].groupby("sex")[["junior_n", "n"]].sum()
    t["junior_pct"] = 100 * t.junior_n / t.n
    print(f"{name} {x}: " + "; ".join(f"{s} {r.junior_pct:.2f}% (n={int(r.n):,})" for s, r in t.iterrows()), flush=True)
