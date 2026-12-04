# Reading the Signals: slides

Interactive slides for the interface roundtable "Reading the Signals: Early Career Precarity and the
Future of Europe's Workforce" (The Merode, Brussels, 18 November 2026).

Live: https://ruggsea.github.io/reading-the-signals/

Six slides: a cover, four with one interactive chart each, and a closing slide. Slide text is limited to a title and a one-line source at the request of interface (16 Nov 2026). Arrow keys move between slides; keys 1 to 6 press the buttons of the
current slide in order. Everything is vendored (Reveal.js, Plotly, fonts), so the deck also runs with no
network: `python3 -m http.server` in this folder.

| Slide | Chart | Data |
|---|---|---|
| 1 | Share of early-career graduates in work who are in a junior role, AI talent vs other graduates (plus the difference, and the older all-graduates measure for comparison), for all graduates or one predicted sex | `data/junior_first5_by_field_ai.csv` (new); `junior_stock_ai_vs_not.csv` from the report for the comparison view; `data/junior_first5_by_sex.csv`, `data/junior_old_by_sex.csv` for the sex selector |
| 2 | Computer science vs all other degrees, or all 15 degree groups; all jobs in the first five years, or starting job only; for all graduates or one predicted sex | `data/junior_first5_by_field_ai.csv` (new); `entry_by_fieldgroup_cohort.csv` from the report; `data/junior_first5_by_sex.csv`, `data/entry_by_sex.csv` for the sex selector |
| 3 | Where a first internship leads: region or country, start period, and a later step (did they move up, or who hired them) | `data/internship_flows_country_year.csv` (new) |
| 4 | Map of degree names (sentence embeddings projected with UMAP), as hexagons or as single names | `field_map` and the 60,000-point cloud from the report |

Slides 1 and 2 use the report's like-for-like measure (jobs held 0 to 5 years after graduation). The older measure
(all graduates since 2005, jobs started since 2015) falls mostly because that population ages; the report says not to
quote it, and here it appears only as a labelled comparison.

## Rebuilding

Numbers come from the Oct-2026 report in `revelio_ai` (`figures/longitudinal_careers_2026`) and four aggregations
computed on Snowflake with that repo's engine (`sf_engine.py`, session-temporary objects only):

```
cd ~/Projects/revelio_ai
export REVELIO_BASIS=2026 REVELIO_SUFFIX=full2026 REVELIO_ENGINE=snowflake
.venv/bin/python <this repo>/build/pull_snowflake.py   <this repo>/data    # internships (its second part is no longer used)
.venv/bin/python <this repo>/build/pull_likeforlike.py <this repo>/data    # junior share, first five years, by AI talent and field
.venv/bin/python <this repo>/build/pull_sex.py         <this repo>/data    # the same three series, by predicted sex
.venv/bin/python <this repo>/build/build_data.py                           # data/deck_data.js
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

## Sex selector on slides 1 and 2

`build/pull_sex.py` (same Snowflake engine, session-temporary objects only) splits the same three series by the sex
Revelio predicts for each person (`INDIVIDUAL_USER.SEX_PREDICTED`), keeping the country column so the where selector
and the sex selector work together. Each file is written only if its rows add up, sex by sex, to the country file the
slides already use: same person-years, same junior jobs, cell by cell. People with no prediction are kept in the csv as
`not predicted` so the sum still reconciles, and left out of the deck, which offers All, Female and Male.

All is the series the slides showed before the selector existed: with All chosen the browser reads `cy.first5`,
`cy.old` and `cy.entry` exactly as before, and only a chosen sex reads the `*_sex` arrays. The how-to-read line says,
only when a sex is chosen, whose jobs are counted. `build/check_sex.py` reads the built `data/deck_data.js` back and
prints the last year's All, Female and Male, and checks the all-graduates-since-2005 split against
`data/junior_stock_by_gender.csv` (the slide-5 file: Female 60.3%, Male 50.4% in 2026).
`node build/qa_sex.cjs <path to playwright>` renders the selector across the views, measures and countries
(`PORT=` sets the port); the screenshots go to `qa/`.
