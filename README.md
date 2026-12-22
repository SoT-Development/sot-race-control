# SoT Racing Hub / Race Control 2.0

Permanent home of Sons of Tornachy racing championships. The root is the current Winter Sprint Series. The complete 16-round Fall championship and legacy root data remain unchanged.

## Winter 2026–27

The rules and initial registrations were migrated from the organizer's December 22 workbook:
- 16 rounds, Tue/Wed/Thu at 06:00 TCT beginning December 22 (revised Discord announcement supersedes workbook calendar), with the workbook's lap counts.
- Own stock Class E vehicle, same registered model throughout. No RS handicap or divisions.
- $2.5M entry fee, all fees enter the prize pool; 31 paid entrants (including BB).
- Last registered finisher +30s for a miss, +15s for a crash; sixth miss disqualifies. Cancelled rounds do not count.
- Top third receive prizes. Exact number of places/rounding and per-place prizes must be confirmed.
- $292.5M cash; recorded item value at donation $451,801,460; total recorded prize pool $744,301,460 (fully reconciled with the updated workbook). These are not current market values.

## Race Control dashboard

Open `race-control/index.html` via a local HTTP server (from repo root: `python -m http.server 8000`, then `http://localhost:8000/race-control/`) or via the eventual GitHub Pages URL. This is an offline-first working-copy editor, not an authenticated server. It does not grant anyone repository write access. Do not upload raw payment messages, private race links, passwords or API credentials. A public Torn key can be entered in the API settings for direct Torn lookups and is never persisted.

- Registration names and registered vehicle models are public championship data, not raw payment logs. 21 IDs were matched to the historical Fall roster; the December 22 live preflight resolved the other 10 via exact Torn name lookup. The dashboard can resolve names or verify individual IDs through the API. Results cannot be imported until all IDs are resolved.
- Import a completed Torn race by explicit ID and schedule round; preview finisher/DNS/DNF scoring, guests, and vehicle discrepancy flags before accepting. The tool cannot prove car upgrades or model where the API omits details; organizers must verify vehicle compliance. Do not assume an unreturned car is stock.
- Donation lots have quantities, historical values, and separate current market values. Refresh from the Torn items catalog or import JSON. Exact normalized names only; unresolved/zero/missing prices stay pending rather than inventing totals.
- Set eligible prize places and allocations; validate against cash pool before export. Item allocation is organizer-reviewed; the editor does not enforce item inventory conservation.
- Download validated `data.json` then commit it to `seasons/winter-2026/data.json`. Review changes, deploy from the configured GitHub Pages source, and preserve the Fall archive.

## CLI / automation

Node 20+ (no dependencies). Provide `TORN_API_KEY` only via environment variable or secure GitHub Actions repository secret.

```sh
node --test tests/race-control.test.mjs
node race-control/cli.mjs --resolve-ids --refresh-values
node race-control/cli.mjs --resolve-ids --refresh-values --apply
node race-control/cli.mjs --round 1 --race-id YOUR_RACE_ID
node race-control/cli.mjs --round 1 --race-id YOUR_RACE_ID --apply
```

Without `--apply`, the CLI previews only. Explicit round and ID prevent unrelated races from being automatically treated as championship rounds. Vehicle-review flags prevent applying unless reviewed (`--approve-car-review`). The December 22 live preflight verified the Public API key, resolved all 31 IDs and refreshed all 19 donation lots. Live race-response validation remains required. A read-only discovery workflow has verified Round 1 as Torn race 22084954, SoT-Winter Series Race 1 (13 laps). Future IDs must be reviewed before polling will import them. A scheduled workflow polls explicitly linked rounds, skipping unfinished races; it stops rather than silently approving vehicle mismatches. The schedule starts once the workflow is merged onto the default branch. When the CLI applies, only the current season file changes; commit it through the normal Git workflow.

A dispatched automation can fetch the explicit race ID or resolve IDs/refresh item values, validate and commit changes to the selected branch; see the workflow. It requires a repository Actions secret named TORN_API_KEY and write permission. Do not place a key in any source file. GitHub Pages deployment is separate from saving changes and must be verified before making the hub live.

## Data contract

`entries` stores id, name, car, paid, fee and idVerified. Non-numeric temporary IDs are allowed only for unresolved registrations before results; no fake Torn IDs. `races` stores the actual completed round ID and raw results (seconds); missed results are derived from the roster. `donations` stores cash and structured item lots. `prizes` stores place, cash and item descriptions. `prizeCount` and `prizesConfirmed` remain unset/false until organizer confirmation. Keep entries fixed after scoring begins. Do not replace previously published race results silently.

The current branch is a review build. The preflight updated IDs and live market prices directly from Torn; no race result has been invented. The public site will show pending results until verified.
