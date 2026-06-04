const fs = require("fs");

global.document = {
  addEventListener() {},
  getElementById() {
    return null;
  },
};

global.localStorage = {
  getItem() {
    return null;
  },
  setItem() {},
  removeItem() {},
};

global.window = {};

const appSource = fs.readFileSync("docs/app.js", "utf8");

const smokeTest = `
function mkSeries(symbol, base) {
  const values = [];
  const start = new Date("2026-01-01T00:00:00Z");
  for (let index = 0; index < 90; index += 1) {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    const close = base + index * 0.5 + (symbol === "NVDA" ? index * 0.2 : 0);
    values.push({
      datetime: date.toISOString().slice(0, 10),
      open: close - 0.2,
      high: close + 0.5,
      low: close - 0.5,
      close,
      volume: 1000000 + index * 1000,
    });
  }
  return { values };
}

const symbols = ["SPY", "QQQ", "NVDA", "AAPL"];
const series = Object.fromEntries(symbols.map((symbol, index) => [symbol, mkSeries(symbol, 100 + index * 10)]));
const quotes = Object.fromEntries(
  symbols.map((symbol, index) => [
    symbol,
    { close: 150 + index * 10, open: 149 + index * 10, high: 151 + index * 10, low: 148 + index * 10, volume: 2000000 },
  ]),
);

const records = buildRecords(symbols, quotes, series, "QQQ");
const recommendations = selectRecommendations(records);
state.benchmark = "QQQ";
state.selectedTicker = "NVDA";
const prioritized = prioritizeSymbols(symbols);
const chunks = chunkSymbols(prioritized, TWELVE_DATA_FREE_PLAN.symbolsPerBatch);

if (records.length !== 4) throw new Error("Expected four records.");
if (!records.every((record) => record.system_explanation && Number.isFinite(record.return_20d))) {
  throw new Error("Indicator or explanation generation failed.");
}
if (!recommendations.length) throw new Error("Recommendation queue was empty.");
if (prioritized[0] !== "QQQ" || prioritized[1] !== "NVDA") throw new Error("Symbol prioritization failed.");
if (chunks.length !== 1 || chunks[0].length !== 4) throw new Error("Free-plan chunking failed.");

console.log(
  JSON.stringify({
    records: records.length,
    recommendations: recommendations.length,
    chunks: chunks.length,
    firstTicker: records[0].ticker,
    firstTag: records[0].system_status_tag,
  }),
);
`;

eval(appSource + smokeTest);
