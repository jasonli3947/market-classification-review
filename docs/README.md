# Daily Market Classification Review

Static GitHub Pages version of the Phase 1 market classification review system.

## Data

The site uses real market data from Twelve Data:

- `/quote` for live quote snapshots.
- `/time_series` with `interval=1day` for 5D, 20D, 60D indicators.

No sample or mock prices are bundled. The API key is stored only in browser `localStorage`.

For local development, you can also create a non-committed local config file:

```js
// docs/local-config.js
window.DMCR_LOCAL_CONFIG = {
  twelveDataApiKey: "YOUR_KEY",
};
```

`docs/local-config.js` is intentionally ignored by Git.

## Free Plan Sync Mode

Twelve Data charges credits per endpoint and per symbol. This app uses both:

- `/quote`: 1 credit per symbol.
- `/time_series`: 1 credit per symbol.

That means one symbol costs about 2 API credits per full sync. The Basic/free quota is 8 credits per minute, so the app syncs 4 symbols per minute. A 14-symbol watchlist takes about 4 minute windows to fully load.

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

This repository is configured to publish the `docs/` folder through GitHub Pages.

Current Pages source:

- Branch: `master`
- Folder: `/docs`

Published site:

- https://jasonli3947.github.io/market-classification-review/
