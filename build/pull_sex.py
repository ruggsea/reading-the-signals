"""Sex and highest-degree splits of the slide series, as read-only queries on Snowflake.

Every statement sent to the warehouse is one SELECT with common table expressions. Nothing is created: no view, no
table, temporary or not, and no session setting is changed. `guard()` refuses to send anything else.
The queries are written in DuckDB SQL, as in the revelio_ai scripts they restate, and translated by sf_engine.translate().

Run from the revelio_ai checkout (branch data-refresh-2026, with its .env):
  REVELIO_BASIS=2026 REVELIO_SUFFIX=full2026 .venv/bin/python <this file> deck_inputs
Options:
  --explore          run every query under LIMIT 20, print the rows, write nothing
  --only a,b         run only these queries (first5, old, entry, internships, map)

Writes (aggregates only; sex is Revelio's prediction, degree is the highest higher-education level on file):
  junior_first5_by_sex_degree.csv        cal_year, country, grp, sex, degree          junior_n, n   (slide 1)
  junior_first5_by_field_sex_degree.csv  cal_year, country, fgroup, sex, degree       junior_n, n   (slide 2, all jobs)
  junior_old_by_sex_degree.csv           cal_year, country, grp, sex, degree          junior_n, n   (slide 1 comparison, degree slide)
  entry_by_sex_degree.csv                cohort, country, sex, degree                 junior_n, n   (slide 2, starting job)
  entry_by_field_sex_degree.csv          cohort, country, fgroup, sex, degree         junior_n, n   (slide 2, starting job)
  internship_sex_next.csv                country, period, stage2, company, sex                   n   (internship slide, first step)
  internship_sex_later.csv               country, period, stage3, sex                            n   (internship slide, two years on)
  hex_metrics_2026_by_sex.csv            hex, in_layout, sex     users, n_pre, j_pre, n_post, j_post, ai   (map slide)

Before anything is written, each result summed over the new columns must equal the file the slides already use,
cell by cell. Then cells under MIN_CELL are removed. Where exactly one cell of a total is removed, the next smallest
one goes too, so that it cannot be recovered by subtraction.

The internship split is coarser than the file the slide uses, because the slide never needs the three columns together:
countries as in the deck's list (the rest as "Rest of world"), the two start periods, the employer as the same company or
not, and the first step and the later step in separate files. Only Female and Male are published, and where either is
under MIN_CELL neither is. The number without a predicted sex is then the published total less the two, and may be under
MIN_CELL.
"""
import json
import os
import re
import sys

import pandas as pd

MIN_CELL = 10                       # jobs, graduates or people; smaller cells are not published
NO_DEGREE = "no higher-education degree on file"
FORBIDDEN = re.compile(r"\b(CREATE|INSERT|UPDATE|DELETE|MERGE|DROP|ALTER|TRUNCATE|COPY|PUT|GET\s+@|CALL|GRANT|REVOKE|USE|SET|UNDROP|BEGIN|COMMIT)\b", re.I)

REPO = os.getcwd()
sys.path.insert(0, REPO)
sys.path.insert(0, os.path.join(REPO, "queries"))
import career_config as cfg  # noqa: E402
import analyze_junior_flows as jf  # noqa: E402
import sf_engine as sf  # noqa: E402

assert cfg.BASIS == "2026"
DB = f"{sf.DB}.{sf.SCHEMA}"
EDU = f"read_parquet('{cfg.DATA}/edu_history_{cfg.SUFFIX}.parquet')"
POS = f"read_parquet('{cfg.DATA}/pos_history_{cfg.SUFFIX}.parquet')"
AI = f"read_parquet('{cfg.DATA}/ai_flag_{cfg.SUFFIX}.parquet')"
UEG = f"read_parquet('{cfg.UEG}')"
IU = f"{DB}.INDIVIDUAL_USER"
NAMED = [c for c in jf.EUROPE.replace("'", "").split(",") if c] + ["United States"]
IN = ",".join("'" + c + "'" for c in NAMED)
bucket = lambda col: f"CASE WHEN {col} IN ({IN}) THEN {col} ELSE 'Rest of world' END"
lo, hi = jf.YEARS_SINCE_GRAD
SEX = "COALESCE(iu.SEX_PREDICTED, 'not predicted')"
DEG = f"COALESCE(gl.top_degree, '{NO_DEGREE}')"
JUNIOR = "SUM(CASE WHEN SENIORITY IN (1,2) THEN 1 ELSE 0 END) AS junior_n, COUNT(*) AS n"


def common():
    """The views of analyze_junior_flows and analyze_longitudinal_careers, as common table expressions."""
    return f"""
    edu AS (SELECT * FROM {EDU}),
    pos AS (SELECT * FROM {POS}),
    aiu AS (SELECT DISTINCT USER_ID FROM {AI}),
    grad AS (SELECT USER_ID, max(EDU_END) AS grad_date FROM edu
             WHERE DEGREE IN ('Bachelor','Master','Doctor','MBA','Associate') AND EDU_END >= DATE '2005-01-01' GROUP BY 1),
    gradlvl AS (SELECT USER_ID, arg_max(DEGREE, (CASE DEGREE WHEN 'Doctor' THEN 6 WHEN 'MBA' THEN 5 WHEN 'Master' THEN 5
                  WHEN 'Bachelor' THEN 3 WHEN 'Associate' THEN 2 ELSE 1 END, EDU_END, DEGREE)) AS top_degree
                FROM edu WHERE DEGREE IN ('Bachelor','Master','Doctor','MBA','Associate') GROUP BY 1),
    spans AS (SELECT p.USER_ID, p.POSITION_ID, p.SENIORITY, p.COUNTRY, p.RCID, NULLIF(lower(trim(p.COMPANY_CLEANED)), '') AS company,
                p.{cfg.MAPPED_ROLE} AS role, TRY_CAST(p.STARTDATE AS DATE) AS sd,
                COALESCE(TRY_CAST(p.ENDDATE AS DATE), DATE '{cfg.DATA_END}') AS ed
              FROM pos p WHERE p.SENIORITY IS NOT NULL AND TRY_CAST(p.STARTDATE AS DATE) IS NOT NULL)"""


def q_first5():
    return f"""WITH {common()},
    ueg AS (SELECT * FROM {UEG}),
    person AS (
      SELECT g.USER_ID, g.grad_date, u.degree_group AS fgroup,
             CASE WHEN a.USER_ID IS NOT NULL THEN 'AI talent' ELSE 'Other graduates' END AS grp,
             {SEX} AS sex, {DEG} AS degree
      FROM grad g LEFT JOIN aiu a USING (USER_ID) LEFT JOIN ueg u ON u.USER_ID = g.USER_ID
      LEFT JOIN gradlvl gl ON gl.USER_ID = g.USER_ID
      LEFT JOIN {IU} iu ON iu.USER_ID = g.USER_ID),
    py AS (
      SELECT s.SENIORITY, {bucket('s.COUNTRY')} AS country, g.fgroup, g.grp, g.sex, g.degree, g.grad_date,
             unnest(generate_series(year(s.sd), year(s.ed))) AS yr
      FROM spans s JOIN person g USING (USER_ID))
    SELECT yr AS cal_year, country, fgroup, grp, sex, degree, {JUNIOR}
    FROM py WHERE yr BETWEEN 2015 AND {jf.END_YEAR} AND yr - year(grad_date) BETWEEN {lo} AND {hi}
    GROUP BY 1, 2, 3, 4, 5, 6 ORDER BY 1, 2, 3, 4, 5, 6"""


def q_old():
    return f"""WITH {common()},
    py AS (
      SELECT s.SENIORITY, {bucket('s.COUNTRY')} AS country,
             CASE WHEN a.USER_ID IS NOT NULL THEN 'AI talent' ELSE 'Other graduates' END AS grp,
             {SEX} AS sex, {DEG} AS degree, unnest(generate_series(year(s.sd), year(s.ed))) AS yr
      FROM spans s LEFT JOIN aiu a USING (USER_ID) LEFT JOIN gradlvl gl ON gl.USER_ID = s.USER_ID
      LEFT JOIN {IU} iu ON iu.USER_ID = s.USER_ID
      WHERE year(s.sd) >= 2015)
    SELECT yr AS cal_year, country, grp, sex, degree, {JUNIOR}
    FROM py WHERE yr BETWEEN 2015 AND {jf.END_YEAR}
    GROUP BY 1, 2, 3, 4, 5 ORDER BY 1, 2, 3, 4, 5"""


def q_entry():
    """The starting job, as analyze_longitudinal_deep defines it."""
    last = cfg.LAST_COHORT
    window = "TRY_CAST(p.STARTDATE AS DATE) >= g.grad_date - INTERVAL 6 MONTH AND TRY_CAST(p.STARTDATE AS DATE) <= g.grad_date + INTERVAL 24 MONTH"
    return f"""WITH pos AS (SELECT * FROM {POS}),
    fgrp AS (SELECT USER_ID, grad_date, top_degree, degree_group AS fgroup FROM {UEG} WHERE grad_date >= DATE '2005-01-01'),
    first_job AS (
      SELECT g.USER_ID, year(g.grad_date) AS cohort, g.fgroup, g.top_degree,
             min(p.SENIORITY) FILTER (WHERE {window}) AS entry_sen
      FROM fgrp g LEFT JOIN pos p ON p.USER_ID = g.USER_ID
      WHERE g.grad_date >= DATE '2005-01-01' GROUP BY 1, 2, 3, 4),
    c AS (
      SELECT g.USER_ID, arg_min(p.COUNTRY, (TRY_CAST(p.STARTDATE AS DATE), p.POSITION_ID)) AS country
      FROM fgrp g JOIN pos p ON p.USER_ID = g.USER_ID
      WHERE p.SENIORITY IS NOT NULL AND {window}
      GROUP BY 1)
    SELECT f.cohort, {bucket('c.country')} AS country, f.fgroup, {SEX} AS sex, COALESCE(f.top_degree, '{NO_DEGREE}') AS degree,
           SUM(CASE WHEN f.entry_sen IN (1,2) THEN 1 ELSE 0 END) AS junior_n, COUNT(*) AS n
    FROM first_job f LEFT JOIN c USING (USER_ID) LEFT JOIN {IU} iu ON iu.USER_ID = f.USER_ID
    WHERE f.entry_sen IS NOT NULL AND f.cohort BETWEEN 2005 AND {last}
    GROUP BY 1, 2, 3, 4, 5 ORDER BY 1, 2, 3, 4, 5"""


def q_internships():
    """analyze_junior_flows.build_pathway_tables and PATHWAY_ROWS, as common table expressions, split by sex."""
    roles = pd.read_csv(os.path.join(cfg.FIG, "intern_roles.csv"), usecols=[cfg.MAPPED_ROLE])[cfg.MAPPED_ROLE].dropna().unique()
    values = ", ".join("('" + str(r).replace("'", "''") + "')" for r in sorted(roles))
    follow, promo = jf.FOLLOW_MONTHS, jf.PROMO_MONTHS
    rows = jf.PATHWAY_ROWS
    return f"""WITH {common()},
    is_intern AS (SELECT DISTINCT role FROM (VALUES {values}) AS v(role)),
    intern AS (
      SELECT * FROM (
        SELECT s.USER_ID, s.POSITION_ID, s.COUNTRY, s.RCID, s.company, s.sd,
               LEAST(s.ed, s.sd + INTERVAL 18 MONTH) AS ied, year(s.sd) AS yr,
               ROW_NUMBER() OVER (PARTITION BY s.USER_ID ORDER BY s.sd, s.POSITION_ID) AS k
        FROM spans s JOIN is_intern r USING (role)
        WHERE s.sd >= DATE '2015-01-01') x
      WHERE k = 1 AND ied <= DATE '{cfg.DATA_END}' - INTERVAL {follow + promo} MONTH),
    stage2 AS (
      SELECT i.USER_ID, arg_min(struct_pack(sen := s.SENIORITY, rcid := s.RCID, company := s.company, sd := s.sd), (s.sd, s.POSITION_ID)) AS j
      FROM intern i JOIN spans s ON s.USER_ID = i.USER_ID AND s.POSITION_ID <> i.POSITION_ID
      LEFT JOIN is_intern r ON r.role = s.role
      WHERE r.role IS NULL AND s.sd > i.sd AND s.sd <= i.ied + INTERVAL {follow} MONTH
      GROUP BY 1),
    again AS (SELECT DISTINCT i.USER_ID FROM intern i JOIN spans s ON s.USER_ID = i.USER_ID AND s.POSITION_ID <> i.POSITION_ID
              JOIN is_intern r ON r.role = s.role WHERE s.sd > i.sd AND s.sd <= i.ied + INTERVAL {follow} MONTH),
    study AS (SELECT DISTINCT i.USER_ID FROM intern i JOIN edu e ON e.USER_ID = i.USER_ID
              AND e.EDU_START > i.ied AND e.EDU_START <= i.ied + INTERVAL {follow} MONTH),
    pathway AS ({rows})
    SELECT {bucket('w.country')} AS country, CASE WHEN w.yr <= 2019 THEN '2015-19' ELSE '2020-23' END AS period, w.stage2,
           CASE WHEN w.company IS NULL THEN NULL WHEN w.company = 'same company' THEN 'same company' ELSE 'another or unknown' END AS company,
           w.stage3, {SEX} AS sex, COUNT(*) AS n
    FROM pathway w LEFT JOIN {IU} iu ON iu.USER_ID = w.USER_ID
    GROUP BY 1, 2, 3, 4, 5, 6 ORDER BY 1, 2, 3, 4, 5, 6"""


def q_map():
    """The aggregate step of map_place_cortex.py by sex; it reads the two name tables that script left in the warehouse."""
    rank = "CASE e.DEGREE WHEN 'Doctor' THEN 6 WHEN 'MBA' THEN 5 WHEN 'Master' THEN 5 WHEN 'Bachelor' THEN 4 WHEN 'Professional' THEN 3 ELSE 2 END"
    last_full = cfg.LAST_FULL_COHORT
    window = "TRY_CAST(p.STARTDATE AS DATE) >= t.EDU_END - INTERVAL 6 MONTH AND TRY_CAST(p.STARTDATE AS DATE) <= t.EDU_END + INTERVAL 24 MONTH"
    return f"""WITH map_top AS (
      SELECT USER_ID, norm, EDU_END, year(EDU_END) AS cohort FROM (
        SELECT e.USER_ID, k.field_norm AS norm, e.EDU_END,
               ROW_NUMBER() OVER (PARTITION BY e.USER_ID ORDER BY {rank} DESC, e.EDU_END DESC,
                 CASE WHEN k.field_norm IS NULL THEN 1 ELSE 0 END, e.EDUCATION_NUMBER, k.field_norm) AS rn
        FROM {EDU} e LEFT JOIN {DB}.MAP_KEY_NORM_2026 k ON k.raw = lower(trim(COALESCE(NULLIF(e.FIELD_RAW, ''), e.FIELD)))
        WHERE e.EDU_END BETWEEN DATE '2005-01-01' AND DATE '{cfg.DATA_END}') x
      WHERE rn = 1),
    map_fj AS (
      SELECT t.USER_ID, t.norm, t.cohort, min(CASE WHEN {window} THEN p.SENIORITY END) AS sen
      FROM map_top t LEFT JOIN {POS} p ON p.USER_ID = t.USER_ID GROUP BY 1, 2, 3)
    SELECT h.hex, h.in_layout, {SEX} AS sex, COUNT(*) AS users,
           SUM(CASE WHEN f.cohort BETWEEN 2015 AND 2019 AND f.sen IS NOT NULL THEN 1 ELSE 0 END) AS n_pre,
           SUM(CASE WHEN f.cohort BETWEEN 2015 AND 2019 AND f.sen IN (1,2) THEN 1 ELSE 0 END) AS j_pre,
           SUM(CASE WHEN f.cohort BETWEEN 2023 AND {last_full} AND f.sen IS NOT NULL THEN 1 ELSE 0 END) AS n_post,
           SUM(CASE WHEN f.cohort BETWEEN 2023 AND {last_full} AND f.sen IN (1,2) THEN 1 ELSE 0 END) AS j_post,
           SUM(CASE WHEN a.USER_ID IS NOT NULL THEN 1 ELSE 0 END) AS ai
    FROM map_fj f JOIN {DB}.MAP_FIELD_HEX_2026 h ON h.field_norm = f.norm
    LEFT JOIN (SELECT DISTINCT USER_ID FROM {AI}) a ON a.USER_ID = f.USER_ID
    LEFT JOIN {IU} iu ON iu.USER_ID = f.USER_ID
    GROUP BY 1, 2, 3 ORDER BY 1, 2, 3"""


QUERIES = {"first5": q_first5, "old": q_old, "entry": q_entry, "internships": q_internships, "map": q_map}


def guard(statement):
    """Only a single SELECT (possibly with common table expressions) may leave this script."""
    bare = re.sub(r"'(?:[^']|'')*'", "''", statement)            # string literals can hold any word
    bare = re.sub(r"/\*.*?\*/|--[^\n]*", " ", bare, flags=re.S)
    assert re.match(r"\s*(WITH|SELECT)\b", bare, re.I), "not a SELECT: " + statement[:200]
    assert ";" not in bare.rstrip().rstrip(";"), "more than one statement"
    found = FORBIDDEN.search(bare)
    assert not found, f"refused, the statement contains {found.group(0)!r}"
    return statement


def snowflake_sql(sql):
    out, names = sf.translate(sql, sf.ueg_table(cfg.BASIS, cfg.SUFFIX), cfg.SUFFIX)
    return guard(out), names


# ---------------------------------------------------------------- checks and suppression
def same(new, ref, keys, values, label):
    """new summed over its extra columns must equal ref, cell by cell."""
    a = new.groupby(keys, dropna=False)[values].sum()
    b = ref.groupby(keys, dropna=False)[values].sum()
    j = a.join(b, how="outer", lsuffix="", rsuffix="_ref")
    bad = [v for v in values if not (j[v].fillna(-1) == j[v + "_ref"].fillna(-1)).all()]
    assert len(j) == len(b) and not bad, f"{label}: {len(a)} cells against {len(b)}, columns that differ: {bad}"
    print(f"  check {label}: {len(b):,} cells equal", flush=True)


def suppress(d, keys, split, size, label):
    """Drop cells of `size` under MIN_CELL. keys + split identify a cell; keys alone identify a total that is published
    elsewhere, so a total with exactly one removed cell loses its next smallest cell too."""
    d = d.reset_index(drop=True)
    small = d[size] < MIN_CELL
    one = small.groupby([d[k] for k in keys], dropna=False).transform("sum") == 1
    rest = d[one & ~small]
    extra = rest.sort_values(size, kind="stable").groupby(keys, dropna=False).head(1).index
    drop = small | d.index.isin(extra)
    print(f"  {label}: {int(drop.sum()):,} of {len(d):,} cells removed (under {MIN_CELL}, or paired with one), "
          f"{int(d.loc[drop, size].sum()):,} of {int(d[size].sum()):,} counted", flush=True)
    return d[~drop]


def coarse_flows(ref):
    """The internship file of the slide in the columns of the sex split."""
    c = ref.copy()
    c["country"] = c.country.where(c.country.isin(NAMED), "Rest of world")
    assert c.start_year.between(2015, 2023).all(), "internships started outside the two periods"
    c["period"] = (c.start_year <= 2019).map({True: "2015-19", False: "2020-23"})
    c["company"] = c.company.where(c.company.isna() | (c.company == "same company"), "another or unknown")
    return c


def both_or_none(d, keys, label):
    """Female and Male of one total: published together, or neither where one is under MIN_CELL."""
    t = d[d.sex.isin(["Female", "Male"])].reset_index(drop=True)
    drop = (t.n < MIN_CELL).groupby([t[k] for k in keys], dropna=False).transform("any").astype(bool)
    print(f"  {label}: {int(drop.sum()):,} of {len(t):,} cells removed (Female or Male under {MIN_CELL}), "
          f"{int(t.loc[drop, 'n'].sum()):,} of {int(t.n.sum()):,} counted", flush=True)
    return t[~drop]


def write(d, out, name):
    path = os.path.join(out, name)
    d.to_csv(path + ".tmp", index=False)
    os.replace(path + ".tmp", path)
    print(f"  wrote {name}: {len(d):,} rows", flush=True)


def rollup(d, keys, values):
    return d.groupby(keys, dropna=False, as_index=False)[values].sum()


def finish(name, d, out):
    repo_data = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
    # reference files: the split files are in `out`, the files the slides already used are in the repository
    read = lambda f: pd.read_csv(os.path.join(out if os.path.exists(os.path.join(out, f)) else repo_data, f))
    unify = lambda x: x.assign(sex=x.sex.replace({"not predicted": "empty"}))
    jn = ["junior_n", "n"]

    def emit(keys, split, file):
        t = rollup(d, keys + split, jn)
        write(suppress(t, keys + ["sex"] if "degree" in split else keys, ["degree"], "n", file), out, file)

    if name == "first5":
        d = unify(d)
        same(d, read("junior_first5_by_country.csv"), ["cal_year", "country", "fgroup", "grp"], jn, "first five years, country file")
        same(d, unify(read("junior_first5_by_sex.csv")), ["cal_year", "country", "fgroup", "grp", "sex"], jn, "first five years, sex file")
        emit(["cal_year", "country", "grp"], ["sex", "degree"], "junior_first5_by_sex_degree.csv")
        emit(["cal_year", "country", "fgroup"], ["sex", "degree"], "junior_first5_by_field_sex_degree.csv")
    elif name == "old":
        d = unify(d)
        same(d, read("junior_old_by_country.csv"), ["cal_year", "country", "grp"], jn, "all graduates since 2005, country file")
        same(d, unify(read("junior_old_by_sex.csv")), ["cal_year", "country", "grp", "sex"], jn, "all graduates since 2005, sex file")
        same(d, read("junior_stock_by_degree.csv"), ["cal_year", "grp", "degree"], jn, "all graduates since 2005, degree file")
        emit(["cal_year", "country", "grp"], ["sex", "degree"], "junior_old_by_sex_degree.csv")
    elif name == "entry":
        d = unify(d)
        same(d, read("entry_by_country.csv"), ["cohort", "country", "fgroup"], jn, "starting job, country file")
        same(d, unify(read("entry_by_sex.csv")), ["cohort", "country", "fgroup", "sex"], jn, "starting job, sex file")
        emit(["cohort", "country"], ["sex", "degree"], "entry_by_sex_degree.csv")
        emit(["cohort", "country", "fgroup"], ["sex", "degree"], "entry_by_field_sex_degree.csv")
    elif name == "internships":
        d = unify(d)
        keys = ["country", "period", "stage2", "company", "stage3"]
        same(d, coarse_flows(read("internship_flows_country_year.csv")), keys, ["n"], "internships")
        first, later = ["country", "period", "stage2", "company"], ["country", "period", "stage3"]
        write(both_or_none(rollup(d, first + ["sex"], ["n"]), first, "internships by sex, first step"), out, "internship_sex_next.csv")
        write(both_or_none(rollup(d[d.stage3.notna()], later + ["sex"], ["n"]), later, "internships by sex, two years on"), out, "internship_sex_later.csv")
    else:
        d = unify(d)
        d["in_layout"] = d.in_layout.astype(bool)
        values = ["users", "n_pre", "j_pre", "n_post", "j_post", "ai"]
        same(d, read("hex_metrics_2026.csv"), ["hex", "in_layout"], values, "map")
        write(suppress(d, ["hex", "in_layout"], ["sex"], "users", "map by sex"), out, "hex_metrics_2026_by_sex.csv")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    only = next((sys.argv[i + 1] for i, a in enumerate(sys.argv) if a == "--only"), None)
    if only:
        args.remove(only)
    out = os.path.abspath(args[0])
    names = only.split(",") if only else list(QUERIES)
    statements = {n: snowflake_sql(QUERIES[n]()) for n in names}          # all translated and checked before connecting
    from sf_connect import connect
    conn = connect()
    cur = conn.cursor()
    log = []
    for n, (statement, cols) in statements.items():
        if "--explore" in sys.argv:
            statement = guard(f"SELECT * FROM ({statement}) AS q LIMIT 20")
        print(f"{n}: running", flush=True)
        cur.execute(statement)
        d = cur.fetch_pandas_all()
        d.columns = cols if cols and len(cols) == len(d.columns) else [c.lower() for c in d.columns]
        d.columns = [c.lower() for c in d.columns]
        for c in ("junior_n", "n", "users", "n_pre", "j_pre", "n_post", "j_post", "ai"):
            if c in d.columns:
                d[c] = d[c].astype("int64")
        log.append({"query": n, "query_id": cur.sfqid, "rows": len(d)})
        if "--explore" in sys.argv:
            print(d.to_string())
        else:
            finish(n, d, out)
    conn.close()
    print(json.dumps(log, indent=1))


if __name__ == "__main__":
    main()
