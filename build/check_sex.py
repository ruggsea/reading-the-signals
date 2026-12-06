"""Check the sex selector's numbers from the built data/deck_data.js, not from a dataframe.

Slides 1 and 2 read their three sex options straight out of data/deck_data.js, so this reads that file back and
prints, for the last (provisional) year, the junior share for All, Female and Male:

  slide 1, first five years at work   cy.first5 / cy.first5_sex, every country
  slide 1, all graduates since 2005   cy.old / cy.old_sex, every country
  slide 2, starting job only          cy.entry / cy.entry_sex, every country, last graduation cohort

Two checks:
  - All is the series the slides showed before the selector existed and must be unchanged: female + male + the
    residual group with no predicted sex (kept in the csv, out of the deck) must equal All, exactly, job for job;
  - the all-graduates-since-2005 split must be the same series as data/junior_stock_by_gender.csv (slide 5):
    Female 60.3%, Male 50.4% in 2026.

Every row of a split array ends with [sex, junior_n, n] (sex 0 = Female, 1 = Male); every row of the array it splits
ends with [junior_n, n].

Run from the repo root: .venv/bin/python build/check_sex.py
"""
import csv
import json
import os
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(HERE, "data", "deck_data.js"), encoding="utf-8").read()
D = json.loads(src[src.index("=") + 1:].rstrip().rstrip(";"))
CY = D["cy"]
LAST_YEAR = max(r[1] for r in CY["first5"])
LAST_COHORT = max(r[1] for r in CY["entry"])
pct = lambda j, n: 100 * j / n


def read_csv(name):
    inputs = os.environ.get("DECK_INPUTS", os.path.expanduser("~/Projects/revelio_ai/deck_inputs"))
    path = os.path.join(inputs, name)                # split files live outside the repository
    with open(path if os.path.exists(path) else os.path.join(HERE, "data", name), encoding="utf-8") as f:
        return list(csv.DictReader(f))


def csv_cells(rows, xk, x, sex):
    """junior jobs and jobs in the csv for one year (or cohort) and one sex value."""
    s = [r for r in rows if int(r[xk]) == x and r["sex"] == sex]
    return sum(int(r["junior_n"]) for r in s), sum(int(r["n"]) for r in s)


bad = []
for label, allkey, sexkey, x, csv_name, xk in (
        ("slide 1, first five years at work", "first5", "first5_sex", LAST_YEAR, "junior_first5_by_sex.csv", "cal_year"),
        ("slide 1, all graduates since 2005 (comparison)", "old", "old_sex", LAST_YEAR, "junior_old_by_sex.csv", "cal_year"),
        ("slide 2, starting job only", "entry", "entry_sex", LAST_COHORT, "entry_by_sex.csv", "cohort")):
    ja, na = sum(r[-2] for r in CY[allkey] if r[1] == x), sum(r[-1] for r in CY[allkey] if r[1] == x)
    out, jt, nt = [], 0, 0
    for sex, name in ((0, "Female"), (1, "Male")):
        rows = [r for r in CY[sexkey] if r[1] == x and r[-3] == sex]
        j, n = sum(r[-2] for r in rows), sum(r[-1] for r in rows)
        out.append(f"{name} {pct(j, n):.1f}% (n={n:,})")
        jt, nt = jt + j, nt + n
    je, ne = csv_cells(read_csv(csv_name), xk, x, "empty")          # no predicted sex: in the csv, out of the deck
    print(f"{label}, {x}: All {pct(ja, na):.1f}% (n={na:,}) · " + " · ".join(out) + f" · no prediction {pct(je, ne):.1f}% (n={ne:,})")
    if (jt + je, nt + ne) != (ja, na):
        bad.append(f"{label}: female + male + no prediction is not All")

# the same series as the existing slide-5 csv, year by year
csv_tot = {}
for row in read_csv("junior_stock_by_gender.csv"):
    k = (int(row["cal_year"]), row["gender"])
    a = csv_tot.get(k, (0, 0))
    csv_tot[k] = (a[0] + int(row["junior_n"]), a[1] + int(row["n"]))
for sex, name in ((0, "Female"), (1, "Male")):
    j, n = [sum(r[i] for r in CY["old_sex"] if r[1] == LAST_YEAR and r[-3] == sex) for i in (-2, -1)]
    cj, cn = csv_tot[(LAST_YEAR, name)]
    print(f"all graduates since 2005, {name} {LAST_YEAR}: deck {pct(j, n):.3f}% (n={n:,}) · "
          f"junior_stock_by_gender.csv {pct(cj, cn):.3f}% (n={cn:,})")
    if cn != n or abs(pct(cj, cn) - pct(j, n)) > 1e-9:
        bad.append(f"{name} {LAST_YEAR}: the deck and junior_stock_by_gender.csv disagree")
print("\nchecks:", "all pass" if not bad else "; ".join(bad))
sys.exit(1 if bad else 0)
