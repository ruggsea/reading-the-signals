# Reading the Signals: slides

Interactive slides for the interface roundtable "Reading the Signals: Early Career Precarity and the
Future of Europe's Workforce" (The Merode, Brussels, 18 November 2026).

Live: https://ruggsea.github.io/reading-the-signals/

Seven slides: a cover, five with one interactive chart each, and a closing slide. Slide text is limited to a title and a one-line source at the request of interface (16 Nov 2026). Arrow keys move between slides; keys 1 to 8 press the buttons of the
current slide in order. Everything is vendored (Reveal.js, Plotly, fonts), so the deck also runs with no
network: `python3 -m http.server` in this folder.

| Slide | Chart | Data |
|---|---|---|
| 1 | Share of early-career graduates in work who are in a junior role, AI talent vs other graduates (plus the difference, and the older all-graduates measure for comparison), for all graduates, one predicted sex, or female minus male | `data/junior_first5_by_field_ai.csv` (new); `junior_stock_ai_vs_not.csv` from the report for the comparison view; `data/junior_first5_by_sex.csv`, `data/junior_old_by_sex.csv` for the sex selector |
| 2 | Computer science vs all other degrees, or all 15 degree groups; all jobs in the first five years, or starting job only; for all graduates, one predicted sex, or female minus male | `data/junior_first5_by_field_ai.csv` (new); `entry_by_fieldgroup_cohort.csv` from the report; `data/junior_first5_by_sex.csv`, `data/entry_by_sex.csv` for the sex selector |
| 3 | Junior share of all graduates since 2005, by predicted sex and by highest degree on file | `data/junior_stock_by_gender.csv`, `data/junior_stock_by_degree.csv` |
| 4 | Where a first internship leads: region or country, start period, and a later step (did they move up, or who hired them) | `data/internship_flows_country_year.csv` (new) |
| 5 | Map of degree names (sentence embeddings projected with UMAP), as hexagons or as single names | `field_map` and the 60,000-point cloud from the report |

Slides 1 and 2 use the report's like-for-like measure (jobs held 0 to 5 years after graduation). The older measure
(all graduates since 2005, jobs started since 2015) falls mostly because that population ages; the report says not to
quote it, and here it appears only as a labelled comparison.

## Rebuilding

Numbers come from the Oct-2026 report in `revelio_ai` (`figures/longitudinal_careers_2026`) and aggregations computed on
Snowflake. The files split by sex and highest degree are not kept in this repository; they sit in `deck_inputs/` of the
`revelio_ai` checkout. One command publishes them into the page's data:

```
cd <this repo>
~/Projects/revelio_ai/.venv/bin/python build/build_data.py ~/Projects/revelio_ai     # writes data/deck_data.js
```

To pull the split files again (`build/pull_sex.py` sends SELECT statements only), and the other aggregations
(`pull_snowflake.py` and `pull_likeforlike.py` use `sf_engine.py`, which creates temporary objects in the session):

```
cd ~/Projects/revelio_ai
export REVELIO_BASIS=2026 REVELIO_SUFFIX=full2026
.venv/bin/python <this repo>/build/pull_sex.py deck_inputs
REVELIO_ENGINE=snowflake .venv/bin/python <this repo>/build/pull_snowflake.py   <this repo>/data
REVELIO_ENGINE=snowflake .venv/bin/python <this repo>/build/pull_likeforlike.py <this repo>/data
python3 <this repo>/build/inline_logo.py                                   # index.html from build/index.src.html
.venv/bin/python <this repo>/build/check_sex.py                            # the sex numbers, read back from deck_data.js
```

The scripts stop if the new files do not reproduce the released ones:
- internship counts by country, start year, outcome and employer equal `internship_outcomes_by_country_year.csv` (9 Nov export), and the
  two-year step equals `internship_pathway_flows.csv` for the scopes checked (all, both periods, Germany, Italy, United States);
- the like-for-like totals equal the report's "age-adjusted (0-5 years after graduation)" series in `junior_stock_measures.csv` for every year;
- the point cloud lines up with the hexagon layout (worst misplacement 0.004 layout units; one hexagon is 0.130).

## Map coverage (slide 4)

The layout was drawn in September 2025 from 629,991 degree names, which cover 61.8 of the 110.3 million graduates.
The other 11.8 million names of the Oct-2026 population are placed on Snowflake (`build/map_prepare.py`, then
`build/map_place_cortex.py upload|embed|holdout|place|aggregate`): Snowflake's `multilingual-e5-large` embeds every
name, the five hexagons with the closest average are shortlisted, and the name takes the hexagon of its most similar
laid-out name among them. Test on 29,606 laid-out names left out of the averages: 59% same hexagon, 79% within one,
83% within two, 87% same field colour. (The report's own model, MiniLM, reaches 84% within one with nearest average
alone, but uploading it from the laptop was not possible on the day.) `build_data.py` stops unless the names already
in the layout still give the report's count in every hexagon. Results: `data/hex_metrics_2026.csv`.

`node build/qa_shots.cjs <path to playwright>` renders every slide and interaction to `qa/` (needs the local server on port 8765).
Edit `build/index.src.html`, not `index.html`.

## Country selector on slides 2 and 3

`build/pull_country.py` (same Snowflake engine, session-temporary objects only) splits the three series by the country of
the job: every job in the first-five-years measure, every job in the older comparison measure, and for starting jobs the
first job begun in the window. The 31 European countries and the US are kept by name, everything else is "Rest of world".
Each file is written only if its totals over countries equal the file the slides used before, so "All countries worldwide"
shows the same numbers as before. The browser sums the rows for the chosen region; a line is drawn only if every point
rests on at least 500 jobs (or graduates), and the how-to-read line names what was left out.
`node build/qa_country.cjs <path to playwright>` renders the selector for large and small countries (`PORT=` sets the port).

## Sex and highest degree

The sex buttons offer All, Female, Male and Female minus male. All reads the series the slides showed before. Sex is
Revelio's prediction per person (`INDIVIDUAL_USER.SEX_PREDICTED`); people without a prediction are left out of the Female
and Male series. Slides 1 and 2 also have a Degree list (All degrees, Bachelor, Master, Doctor). The split files leave
out cells under 10; where that could be more than 1% of a point, the page leaves the line out and says so, and a hexagon
where more than 2% of one sex could be missing is not shown for that sex. A line on slides 1 and 2 is drawn only if every
point rests on at least 500 jobs (or graduates). `build/check_sex.py` reads `data/deck_data.js` back and prints the last
year's All, Female and Male. `node build/qa_sex.cjs <path to playwright>` renders the selector (`PORT=` sets the port). `python3 build/qa_bars.py [port]` checks that every bar equals its label, that end labels do not overlap, and prints the vertical ranges.
