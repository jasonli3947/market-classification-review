# Daily Market Classification Review

Static GitHub Pages version of the Phase 1 market classification review system.

## Data

The site uses real market data from Twelve Data:

- `/quote` for live quote snapshots.
- `/time_series` with `interval=1day` for 5D, 20D, 60D indicators.

No sample or mock prices are bundled. The API key is stored only in browser `localStorage`.

References:

- https://twelvedata.com/docs
- https://support.twelvedata.com/en/articles/5203360-batch-api-requests
- https://support.twelvedata.com/en/articles/5620512-how-to-create-a-request

## Run Locally

Open `docs/index.html` directly, or serve the folder:

```bash
python -m http.server 8080 -d docs
```

## Deploy

This repository includes a GitHub Pages workflow that publishes the `docs/` folder.
After pushing to GitHub, enable Pages for GitHub Actions if it is not already enabled.

The repository currently needs a GitHub remote before it can be deployed:

```bash
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin master
```
