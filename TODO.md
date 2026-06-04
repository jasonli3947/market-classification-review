# Stock Observer Website TODO

Last updated: 2026-06-03

## Resume Update: 2026-06-03

- Re-read this handoff and confirmed the repository still has no commits and no GitHub remote.
- Re-ran local verification:
  - `node --check docs/app.js`
  - `node tests\static_site_smoke.js`
- Confirmed the smoke test still passes.
- Checked current Twelve Data documentation/support pages:
  - Batch requests support comma-separated `symbol` values for `/time_series` and `/quote`.
  - `time_series` supports `interval=1day` and `outputsize`.
  - `time_series` supports `adjust` with values including `splits`; default is also `splits`.
- Started a local static server again for checks.
- Tried Chrome headless DOM dump. In this environment Chrome exits normally but produces no DOM/screenshot output, matching the earlier screenshot limitation.
- Current blocking items remain:
  - GitHub repository URL is now known: `https://github.com/jasonli3947/market-classification-review.git`.
  - Need a Twelve Data API key to verify live API behavior in the browser.

## Deploy Update: 2026-06-03

- Target GitHub repository:
  - `https://github.com/jasonli3947/market-classification-review`
  - Git remote URL: `https://github.com/jasonli3947/market-classification-review.git`
- Remote repository checked with `git ls-remote`; it exists and appears empty.
- Deployment plan:
  - Add `origin` remote.
  - Commit only the website/deployment handoff files, not the older untracked research files.
  - Push the local `master` branch.
  - GitHub Actions workflow should deploy `docs/` to Pages after the push.

## Commit/Push Update: 2026-06-03

- Added `origin` remote:
  - `https://github.com/jasonli3947/market-classification-review.git`
- Created local root commit:
  - `e40f5d0 Add market classification review site`
- Files committed:
  - `.github/workflows/pages.yml`
  - `TODO.md`
  - `docs/README.md`
  - `docs/app.js`
  - `docs/index.html`
  - `docs/styles.css`
  - `tests/static_site_smoke.js`
- Push attempt blocked by GitHub authentication:
  - `fatal: could not read Username for 'https://github.com': terminal prompts disabled`
- To resume after GitHub login/auth is available, run:

```powershell
git -c safe.directory="C:/Users/byli3/Documents/Marketing Behavior Research" push -u origin master
```

## Pages Publish Update: 2026-06-04

- Push succeeded after Git Credential Manager/GitHub Desktop authentication became available:
  - `master -> origin/master`
- GitHub Actions created a `Deploy GitHub Pages` run, but it failed at `Configure Pages` because Pages had not yet been configured.
- Switched to the simpler static-site setup:
  - GitHub Pages source: `master` branch, `/docs` folder.
  - Published URL: `https://jasonli3947.github.io/market-classification-review/`
- Removed `.github/workflows/pages.yml` locally because the site no longer needs an Actions workflow.
- Need to commit and push this cleanup change.

## Final Deploy Update: 2026-06-04

- Committed and pushed cleanup commit:
  - `0d19563 Use docs folder for GitHub Pages`
- Current remote branch:
  - `master -> origin/master`
- Live site is reachable:
  - `https://jasonli3947.github.io/market-classification-review/`
- Verified live resources:
  - Home page returned HTTP `200`.
  - `app.js` returned HTTP `200`.
  - `styles.css` returned HTTP `200`.
- The older failed GitHub Actions run can be ignored because deployment now uses branch source `master` + `/docs`, not Actions.

## API Key And Free Quota Update: 2026-06-04

- User provided a Twelve Data free API key.
- Stored it locally in:
  - `docs/local-config.js`
- Added `docs/local-config.js` to `.gitignore`.
- Added a tracked example file:
  - `docs/local-config.example.js`
- Updated the app to read API key in this order:
  - `window.DMCR_LOCAL_CONFIG.twelveDataApiKey`
  - browser `localStorage`
  - manual input field
- Important security note:
  - `docs/local-config.js` must not be committed or pushed.
  - The deployed GitHub Pages site will still use browser-local input/storage, not the local file.
- Updated sync strategy for Twelve Data Basic/free quota:
  - `/quote` costs 1 credit per symbol.
  - `/time_series` costs 1 credit per symbol.
  - Full live + daily-history sync costs about 2 credits per symbol.
  - Basic/free quota is 8 credits/min, so the app syncs 4 symbols per minute.
  - The 14-symbol watchlist takes about 4 minute windows to fully load.
- Verified the provided key locally without printing or committing it:
  - `SPY` `/quote` returned a close value.
  - `SPY` `/time_series` returned status `ok`, 90 daily bars, latest bar `2026-06-04`.

## What Has Been Done

- Read the attached Phase 1 plan from `C:\Users\byli3\Downloads\Market Classification Review System.docx`.
- Skimmed the goal-decomposition PDF at `C:\Users\byli3\Desktop\量化目标拆解方法.pdf`.
- Reframed the request into a GitHub Pages-friendly static site:
  - Daily market classification review workflow.
  - Fixed stock/ETF observation pool.
  - Real market data only, no bundled mock prices.
  - Browser-local API key and review storage.
- Built the static website under `docs/`.
- Added GitHub Pages deployment workflow under `.github/workflows/pages.yml`.
- Added a static site smoke test at `tests/static_site_smoke.js`.
- Started and stopped a temporary local server for verification.

## Files Changed Or Added

- `docs/index.html`
  - Main static page.
  - Contains settings controls, Today view, Review History view, watchlist table, chart canvas, and review-card template.
- `docs/styles.css`
  - Responsive UI styling.
  - Desktop and mobile layout rules.
  - Status pills, tags, tables, cards, metrics, and controls.
- `docs/app.js`
  - Client-side app logic.
  - Uses Twelve Data `quote` and `time_series` endpoints.
  - Calculates 5D, 20D, 60D returns, volatility, relative return, drawdown, and volume ratio.
  - Generates system tags and explanations.
  - Selects 3-5 recommended review symbols.
  - Saves user reviews to `localStorage`.
  - Resolves future 5 trading day outcomes when enough real data is available.
  - Exports review history as CSV.
- `docs/README.md`
  - Short run/deploy notes for the static site.
- `.github/workflows/pages.yml`
  - GitHub Actions workflow to publish the `docs/` folder to GitHub Pages.
- `tests/static_site_smoke.js`
  - Node smoke test for pure calculation/tagging/recommendation logic.
- `TODO.md`
  - This handoff file.

## Current Behavior

- The site requires a Twelve Data API key entered in the page.
- The API key is stored only in the current browser's `localStorage`.
- The app does not store an API key in GitHub or in source code.
- If no API key is present, the page shows a setup notice and does not display fake stock prices.
- Default watchlist:
  - `SPY`, `QQQ`, `IWM`, `DIA`, `XLK`, `XLF`, `NVDA`, `AAPL`, `MSFT`, `META`, `AMZN`, `GOOGL`, `TSLA`, `AMD`
- Default benchmark:
  - `QQQ`
- Alternate benchmark:
  - `SPY`

## Verification Already Run

From `C:\Users\byli3\Documents\Marketing Behavior Research`:

```powershell
node --check docs/app.js
node tests\static_site_smoke.js
python -m http.server 8080 -d docs
Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8080
```

Observed results:

- `node --check docs/app.js` passed.
- `node tests\static_site_smoke.js` passed and returned valid records/recommendations.
- Local HTTP request returned status `200`.

Visual/browser verification notes:

- The Codex in-app Browser connection failed due to local browser sandbox initialization.
- Bundled Playwright was incomplete because `playwright-core` was missing.
- Chrome/Edge headless commands exited without producing screenshot files in this environment.
- So full visual screenshot QA is still recommended once the laptop/browser environment is stable.

## What Remains To Do

1. Get a Twelve Data API key.
   - Create or use an account at Twelve Data.
   - Open `docs/index.html` or the deployed GitHub Pages URL.
   - Paste the key into the page.
   - Click `Save`, then `Sync live data`.

2. Verify real API behavior in a normal browser.
   - Confirm all symbols load.
   - Confirm quote values and dates look current.
   - Confirm no CORS/API quota issue appears.
   - Confirm mobile layout is usable.

3. Provide or create a GitHub repository.
   - Current repo has no GitHub remote.
   - `gh` CLI was not installed/available during this session.
   - Need a target remote URL, for example:

```text
https://github.com/<username>/<repo>.git
```

4. Commit and push.
   - This repository currently has no commits and many untracked files.
   - Decide whether to commit the whole existing project or only the new static-site deployment files.
   - Suggested minimal files to commit for the website:
     - `.github/workflows/pages.yml`
     - `docs/index.html`
     - `docs/styles.css`
     - `docs/app.js`
     - `docs/README.md`
     - `tests/static_site_smoke.js`
     - `TODO.md`

5. Enable GitHub Pages.
   - The workflow is already set up for GitHub Actions Pages deployment.
   - After pushing, configure Pages to use GitHub Actions if it is not already enabled.

6. Run a deployed-site smoke test.
   - Open the GitHub Pages URL.
   - Save the Twelve Data key locally in that browser.
   - Sync live data.
   - Save one review.
   - Export CSV from Review History.

## Known Constraints And Risks

- Static GitHub Pages cannot safely hold a private API key server-side.
- The API key is intentionally browser-local.
- Review history is local to the browser/device because there is no backend database.
- Twelve Data free-tier limits may affect refresh frequency and symbol batch size.
- Future 5D feedback can only resolve after enough later daily bars are available from the API.
- This is not a trading system, not an auto-trader, and not buy/sell advice.

## Good Resume Prompt

Use this when resuming:

```text
Continue from TODO.md. First inspect git status and the docs/ static site. Then help me deploy the stock observer website to GitHub Pages using this repository URL: <paste repo URL>.
```
