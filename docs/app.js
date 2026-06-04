const WATCHLIST = [
  "SPY",
  "QQQ",
  "IWM",
  "DIA",
  "XLK",
  "XLF",
  "NVDA",
  "AAPL",
  "MSFT",
  "META",
  "AMZN",
  "GOOGL",
  "TSLA",
  "AMD",
];

const TWELVE_DATA_FREE_PLAN = {
  creditsPerMinute: 8,
  creditsPerSymbol: 2,
  symbolsPerBatch: 4,
  batchDelayMs: 61000,
};

const STORAGE = {
  apiKey: "dmcr.twelvedata.apiKey",
  settings: "dmcr.settings.v1",
  reviews: "dmcr.reviews.v1",
};

const state = {
  apiKey: "",
  benchmark: "QQQ",
  refreshInterval: "0",
  timer: null,
  records: [],
  recommendations: [],
  selectedTicker: "SPY",
  asOfDate: null,
  lastSync: null,
  syncInProgress: false,
  apiKeySource: "",
};

const els = {};

document.addEventListener("DOMContentLoaded", () => {
  bindElements();
  loadSettings();
  bindEvents();
  renderAll();
  renderIcons();
});

function bindElements() {
  [
    "apiKey",
    "benchmark",
    "refreshInterval",
    "saveSettings",
    "refreshData",
    "clearKey",
    "marketState",
    "syncState",
    "statusPanel",
    "tabToday",
    "tabHistory",
    "todayView",
    "historyView",
    "asOfDate",
    "loadedCount",
    "queueCount",
    "avgRelative",
    "watchlistBody",
    "reviewQueue",
    "selectedTicker",
    "selectedName",
    "selectedPrice",
    "selectedChart",
    "totalReviews",
    "resolvedPredictions",
    "predictionAccuracy",
    "uncertainRate",
    "historyBody",
    "exportCsv",
    "clearReviews",
  ].forEach((id) => {
    els[id] = document.getElementById(id);
  });
}

function bindEvents() {
  els.saveSettings.addEventListener("click", saveSettings);
  els.refreshData.addEventListener("click", syncLiveData);
  els.clearKey.addEventListener("click", clearApiKey);
  els.refreshInterval.addEventListener("change", () => {
    state.refreshInterval = els.refreshInterval.value;
    persistSettings();
    scheduleRefresh();
  });
  els.benchmark.addEventListener("change", () => {
    state.benchmark = els.benchmark.value;
    persistSettings();
    if (state.apiKey) syncLiveData();
  });
  els.tabToday.addEventListener("click", () => setView("today"));
  els.tabHistory.addEventListener("click", () => setView("history"));
  els.exportCsv.addEventListener("click", exportReviewsCsv);
  els.clearReviews.addEventListener("click", clearReviews);
}

function loadSettings() {
  const localConfig = window.DMCR_LOCAL_CONFIG || {};
  state.apiKey = localConfig.twelveDataApiKey || localStorage.getItem(STORAGE.apiKey) || "";
  state.apiKeySource = localConfig.twelveDataApiKey ? "local config" : state.apiKey ? "browser storage" : "";
  const savedSettings = readJson(STORAGE.settings, {});
  state.benchmark = savedSettings.benchmark || "QQQ";
  state.refreshInterval = savedSettings.refreshInterval || "900";
  els.apiKey.value = state.apiKey;
  els.benchmark.value = state.benchmark;
  els.refreshInterval.value = state.refreshInterval;
  if (state.apiKeySource) {
    setNotice(
      "ok",
      `API key loaded from ${state.apiKeySource}.`,
      "Free plan mode syncs 4 symbols per minute to stay within 8 credits/min.",
    );
  } else {
    setNotice(
      "",
      "等待真实行情连接。",
      "线上版第一次需要粘贴 Twelve Data key 并点击 Save；之后会保存在当前浏览器。页面不会加载模拟股票数据。",
    );
  }
  scheduleRefresh();
}

function saveSettings() {
  state.apiKey = els.apiKey.value.trim();
  if (state.apiKey) {
    localStorage.setItem(STORAGE.apiKey, state.apiKey);
  } else {
    localStorage.removeItem(STORAGE.apiKey);
  }
  state.benchmark = els.benchmark.value;
  state.refreshInterval = els.refreshInterval.value;
  persistSettings();
  scheduleRefresh();
  setNotice("ok", "设置已保存。", "API key 只保存在当前浏览器；本地配置文件不会提交到 Git。");
}

function persistSettings() {
  localStorage.setItem(
    STORAGE.settings,
    JSON.stringify({
      benchmark: state.benchmark,
      refreshInterval: state.refreshInterval,
    }),
  );
}

function clearApiKey() {
  state.apiKey = "";
  els.apiKey.value = "";
  localStorage.removeItem(STORAGE.apiKey);
  stopRefresh();
  state.records = [];
  state.recommendations = [];
  renderAll();
  setNotice("error", "API key 已从浏览器清除。", "如果本地配置文件仍存在，刷新页面后会再次读取。");
}

async function syncLiveData() {
  if (state.syncInProgress) return;
  const localConfig = window.DMCR_LOCAL_CONFIG || {};
  state.apiKey = els.apiKey.value.trim() || localConfig.twelveDataApiKey || localStorage.getItem(STORAGE.apiKey) || "";
  if (!state.apiKey) {
    setNotice(
      "error",
      "缺少 API key。",
      "线上版无法读取你电脑里的 docs/local-config.js；请在输入框粘贴 key，点击 Save，再同步行情。",
    );
    return;
  }

  state.syncInProgress = true;
  setLoading(true);
  setNotice(
    "",
    "正在同步真实行情。",
    "免费额度模式：每批 4 只股票，请求 quote + 1day time_series，约 8 credits/min。",
  );

  try {
    const symbols = prioritizeSymbols(unique([...WATCHLIST, state.benchmark]));
    const chunks = chunkSymbols(symbols, TWELVE_DATA_FREE_PLAN.symbolsPerBatch);
    const quotes = {};
    const series = {};

    for (let index = 0; index < chunks.length; index += 1) {
      const chunk = chunks[index];
      setNotice(
        "",
        `正在同步第 ${index + 1}/${chunks.length} 批真实行情。`,
        `${chunk.join(", ")} · 免费额度模式约 ${TWELVE_DATA_FREE_PLAN.creditsPerMinute} credits/min。`,
      );
      const [quoteChunk, seriesChunk] = await Promise.all([fetchQuotes(chunk), fetchTimeSeries(chunk)]);
      Object.assign(quotes, quoteChunk);
      Object.assign(series, seriesChunk);
      updateRecordsFromLoadedData(symbols, quotes, series, index < chunks.length - 1);
      if (index < chunks.length - 1) {
        await delay(TWELVE_DATA_FREE_PLAN.batchDelayMs);
      }
    }

    resolveStoredReviews(series);
    updateRecordsFromLoadedData(symbols, quotes, series, false);
    setNotice("ok", "行情已同步。", `最后同步 ${formatDateTime(state.lastSync)}。`);
  } catch (error) {
    console.error(error);
    setNotice("error", "行情同步失败。", error.message || "请检查 API key、额度或网络。");
  } finally {
    state.syncInProgress = false;
    setLoading(false);
  }
}

function updateRecordsFromLoadedData(symbols, quotes, series, partial) {
  if (!series[state.benchmark] || !quotes[state.benchmark]) return;
  const loadedSymbols = symbols.filter((symbol) => series[symbol] && quotes[symbol]);
  const records = buildRecords(unique(loadedSymbols), quotes, series, state.benchmark);
  if (!records.length) return;

  state.records = records.filter((record) => WATCHLIST.includes(record.ticker));
  state.asOfDate = mostCommonDate(state.records.map((record) => record.asOfDate));
  state.lastSync = new Date();
  state.selectedTicker = state.records.some((record) => record.ticker === state.selectedTicker)
    ? state.selectedTicker
    : state.records[0]?.ticker || "SPY";
  state.recommendations = selectRecommendations(state.records);
  renderAll();

  if (partial) {
    setNotice(
      "",
      `已加载 ${state.records.length}/${WATCHLIST.length} 只股票。`,
      "正在等待下一分钟额度窗口继续同步。",
    );
  }
}

async function fetchQuotes(symbols) {
  const url = buildApiUrl("quote", {
    symbol: symbols.join(","),
    apikey: state.apiKey,
  });
  const payload = await fetchJson(url);
  return normalizeBatch(payload, symbols);
}

async function fetchTimeSeries(symbols) {
  const url = buildApiUrl("time_series", {
    symbol: symbols.join(","),
    interval: "1day",
    outputsize: "90",
    format: "JSON",
    adjust: "splits",
    apikey: state.apiKey,
  });
  const payload = await fetchJson(url);
  return normalizeBatch(payload, symbols);
}

function buildApiUrl(endpoint, params) {
  const url = new URL(`https://api.twelvedata.com/${endpoint}`);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  return url.toString();
}

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} from Twelve Data.`);
  }
  const payload = await response.json();
  if (payload.status === "error") {
    throw new Error(payload.message || "Twelve Data returned an error.");
  }
  return payload;
}

function normalizeBatch(payload, symbols) {
  if (payload.meta?.symbol && payload.status !== "error") {
    return { [payload.meta.symbol.toUpperCase()]: payload };
  }
  if (payload.symbol && !payload.meta) {
    return { [payload.symbol.toUpperCase()]: payload };
  }

  const normalized = {};
  symbols.forEach((symbol) => {
    const item = payload[symbol] || payload[symbol.toUpperCase()] || payload[symbol.toLowerCase()];
    if (item && item.status !== "error") normalized[symbol] = item;
  });
  return normalized;
}

function buildRecords(symbols, quotes, series, benchmarkTicker) {
  const benchmarkBars = parseBars(series[benchmarkTicker]);
  const benchmarkQuote = parseQuote(quotes[benchmarkTicker]);
  if (benchmarkBars.length < 61) {
    throw new Error(`Benchmark ${benchmarkTicker} needs at least 61 daily bars.`);
  }
  const benchmarkCurrent = mergeCurrentBar(benchmarkBars, benchmarkQuote);
  const benchmarkReturn20 = pctChange(benchmarkCurrent.close, nthFromEnd(benchmarkBars, 21)?.close);

  const baseRecords = symbols
    .map((ticker) => {
      const bars = parseBars(series[ticker]);
      if (bars.length < 61) return null;
      const quote = parseQuote(quotes[ticker]);
      const current = mergeCurrentBar(bars, quote);
      const closes = bars.map((bar) => bar.close);
      const currentCloses = [...closes.slice(0, -1), current.close];
      const returns = dailyReturns(currentCloses);
      return {
        ticker,
        asOfDate: bars[bars.length - 1].date,
        quoteTime: quote?.timestamp || null,
        closePrice: current.close,
        previousClose: quote?.previousClose || nthFromEnd(bars, 2)?.close || null,
        dayHigh: quote?.high || current.high,
        dayLow: quote?.low || current.low,
        dayOpen: quote?.open || current.open,
        volume: quote?.volume || current.volume,
        bars: bars.map((bar, index) =>
          index === bars.length - 1
            ? { ...bar, close: current.close, high: Math.max(bar.high, current.high), low: Math.min(bar.low, current.low) }
            : bar,
        ),
        return_5d: pctChange(current.close, nthFromEnd(bars, 6)?.close),
        return_20d: pctChange(current.close, nthFromEnd(bars, 21)?.close),
        return_60d: pctChange(current.close, nthFromEnd(bars, 61)?.close),
        volatility_20d: annualizedVolatility(returns.slice(-20)),
        volatility_60d: annualizedVolatility(returns.slice(-60)),
        benchmark_ticker: benchmarkTicker,
        benchmark_return_20d: benchmarkReturn20,
        relative_return_20d_vs_benchmark: null,
        drawdown_from_20d_high: drawdownFromHigh(current.close, currentCloses.slice(-20)),
        volume_ratio_20d_vs_60d: volumeRatio(bars),
        system_status_tag: "Unclear",
        system_volatility_tag: "Unclear",
        system_relative_tag: "Unclear",
        system_explanation: "",
      };
    })
    .filter(Boolean);

  const volMedian = median(baseRecords.map((record) => record.volatility_20d).filter(Number.isFinite));
  return baseRecords.map((record) => {
    record.relative_return_20d_vs_benchmark = record.return_20d - benchmarkReturn20;
    const tags = tagRecord(record, volMedian);
    return { ...record, ...tags };
  });
}

function parseBars(payload) {
  const values = payload?.values;
  if (!Array.isArray(values)) return [];
  return values
    .map((row) => ({
      date: String(row.datetime).slice(0, 10),
      open: toNumber(row.open),
      high: toNumber(row.high),
      low: toNumber(row.low),
      close: toNumber(row.close),
      volume: toNumber(row.volume),
    }))
    .filter((row) => [row.open, row.high, row.low, row.close].every(Number.isFinite))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function parseQuote(payload) {
  if (!payload) return null;
  const current = toNumber(payload.close ?? payload.price ?? payload.c);
  if (!Number.isFinite(current)) return null;
  return {
    close: current,
    open: toNumber(payload.open ?? payload.o),
    high: toNumber(payload.high ?? payload.h),
    low: toNumber(payload.low ?? payload.l),
    previousClose: toNumber(payload.previous_close ?? payload.previousClose ?? payload.pc),
    volume: toNumber(payload.volume),
    timestamp: payload.timestamp || payload.datetime || null,
  };
}

function mergeCurrentBar(bars, quote) {
  const latest = bars[bars.length - 1];
  if (!quote) return latest;
  return {
    ...latest,
    close: quote.close,
    open: Number.isFinite(quote.open) ? quote.open : latest.open,
    high: Number.isFinite(quote.high) ? quote.high : Math.max(latest.high, quote.close),
    low: Number.isFinite(quote.low) ? quote.low : Math.min(latest.low, quote.close),
    volume: Number.isFinite(quote.volume) ? quote.volume : latest.volume,
  };
}

function tagRecord(record, volMedian) {
  const statusHits = [];
  if (record.drawdown_from_20d_high <= -0.08) statusHits.push(["Pullback", 1]);
  if (record.return_5d > 0 && record.return_20d < 0) statusHits.push(["Rebound", 2]);
  if (record.return_20d > 0 && record.relative_return_20d_vs_benchmark > 0) statusHits.push(["Strong", 3]);
  if (record.return_20d < 0 && record.relative_return_20d_vs_benchmark < 0) statusHits.push(["Weak", 4]);
  if (Math.abs(record.return_20d) < 0.01 && Math.abs(record.relative_return_20d_vs_benchmark) < 0.01) {
    statusHits.push(["Sideways", 5]);
  }
  statusHits.push(["Unclear", 6]);
  const system_status_tag = statusHits.sort((a, b) => a[1] - b[1])[0][0];

  let system_volatility_tag = "Normal Volatility";
  if (record.volatility_20d > record.volatility_60d * 1.2) {
    system_volatility_tag = "Volatility Expanding";
  } else if (record.volatility_20d < record.volatility_60d * 0.8) {
    system_volatility_tag = "Volatility Contracting";
  } else if (Number.isFinite(volMedian) && record.volatility_20d > volMedian * 1.25) {
    system_volatility_tag = "High Volatility";
  } else if (Number.isFinite(volMedian) && record.volatility_20d < volMedian * 0.75) {
    system_volatility_tag = "Low Volatility";
  }

  let system_relative_tag = "Near Benchmark";
  if (record.relative_return_20d_vs_benchmark > 0.03) system_relative_tag = "Outperforming Benchmark";
  if (record.relative_return_20d_vs_benchmark < -0.03) system_relative_tag = "Underperforming Benchmark";

  return {
    system_status_tag,
    system_volatility_tag,
    system_relative_tag,
    system_explanation: buildExplanation(record, system_status_tag, system_volatility_tag, system_relative_tag),
  };
}

function buildExplanation(record, statusTag, volatilityTag, relativeTag) {
  const pieces = [
    `${record.ticker} 20D return is ${formatPct(record.return_20d)}, and 20D relative return versus ${record.benchmark_ticker} is ${formatPct(record.relative_return_20d_vs_benchmark)}.`,
    `Volatility: 20D ${formatPct(record.volatility_20d)} vs 60D ${formatPct(record.volatility_60d)}.`,
    `Tags: ${statusTag}, ${volatilityTag}, ${relativeTag}.`,
  ];
  return pieces.join(" ");
}

function selectRecommendations(records) {
  const picks = [];
  const add = (record, reason) => {
    if (record && !picks.some((item) => item.ticker === record.ticker)) {
      picks.push({ ...record, recommendation_reason: reason });
    }
  };

  const byRelative = [...records].filter((r) => Number.isFinite(r.relative_return_20d_vs_benchmark));
  add(maxBy(byRelative, "relative_return_20d_vs_benchmark"), "20D relative strength leader");
  add(minBy(byRelative, "relative_return_20d_vs_benchmark"), "20D relative weakness leader");

  const byVolExpansion = records.filter((record) => record.volatility_60d > 0);
  add(
    byVolExpansion
      .map((record) => ({ ...record, vol_ratio: record.volatility_20d / record.volatility_60d }))
      .sort((a, b) => b.vol_ratio - a.vol_ratio)[0],
    "largest 20D / 60D volatility expansion",
  );

  add(
    [...records].sort((a, b) => a.drawdown_from_20d_high - b.drawdown_from_20d_high)[0],
    "deepest 20D drawdown",
  );

  add(
    records.find((record) => Math.sign(record.return_5d) !== Math.sign(record.return_20d) && record.return_5d !== 0),
    "5D and 20D direction conflict",
  );

  return picks.slice(0, 5);
}

function renderAll() {
  renderHeader();
  renderSummary();
  renderWatchlist();
  renderSelectedChart();
  renderReviewQueue();
  renderHistory();
  renderIcons();
}

function renderHeader() {
  els.marketState.textContent = marketSessionLabel();
  els.syncState.textContent = state.lastSync ? `Synced ${formatTime(state.lastSync)}` : "Not synced";
  els.syncState.className = `pill ${state.lastSync ? "live" : ""}`;
}

function renderSummary() {
  els.asOfDate.textContent = state.asOfDate || "--";
  els.loadedCount.textContent = `${state.records.length} / ${WATCHLIST.length}`;
  els.queueCount.textContent = String(state.recommendations.length);
  els.avgRelative.textContent = formatPct(mean(state.records.map((record) => record.relative_return_20d_vs_benchmark)));
}

function renderWatchlist() {
  if (!state.records.length) {
    els.watchlistBody.innerHTML = `<tr><td colspan="11" class="empty">No live market data loaded.</td></tr>`;
    return;
  }

  const recommended = new Set(state.recommendations.map((record) => record.ticker));
  els.watchlistBody.innerHTML = state.records
    .map((record) => {
      const rowClass = [
        record.ticker === state.selectedTicker ? "selected" : "",
        recommended.has(record.ticker) ? "recommended" : "",
      ]
        .filter(Boolean)
        .join(" ");
      return `
        <tr class="${rowClass}" data-ticker="${record.ticker}">
          <td><span class="ticker-chip">${record.ticker}</span></td>
          <td>${formatCurrency(record.closePrice)}</td>
          <td class="${signedClass(record.return_5d)}">${formatPct(record.return_5d)}</td>
          <td class="${signedClass(record.return_20d)}">${formatPct(record.return_20d)}</td>
          <td class="${signedClass(record.return_60d)}">${formatPct(record.return_60d)}</td>
          <td class="${signedClass(record.relative_return_20d_vs_benchmark)}">${formatPct(record.relative_return_20d_vs_benchmark)}</td>
          <td>${formatPct(record.volatility_20d)}</td>
          <td class="${signedClass(record.drawdown_from_20d_high)}">${formatPct(record.drawdown_from_20d_high)}</td>
          <td>${tagHtml(record.system_status_tag)}</td>
          <td>${tagHtml(record.system_volatility_tag)}</td>
          <td>${tagHtml(record.system_relative_tag)}</td>
        </tr>`;
    })
    .join("");

  els.watchlistBody.querySelectorAll("tr[data-ticker]").forEach((row) => {
    row.addEventListener("click", () => {
      state.selectedTicker = row.dataset.ticker;
      renderWatchlist();
      renderSelectedChart();
    });
  });
}

function renderSelectedChart() {
  const record = state.records.find((item) => item.ticker === state.selectedTicker);
  if (!record) {
    els.selectedTicker.textContent = "--";
    els.selectedName.textContent = "Live quote and 60D path";
    els.selectedPrice.textContent = "--";
    clearCanvas();
    return;
  }

  els.selectedTicker.textContent = record.ticker;
  els.selectedName.textContent = `${record.system_status_tag} · ${record.system_relative_tag}`;
  els.selectedPrice.innerHTML = `${formatCurrency(record.closePrice)} <span class="${signedClass(record.return_5d)}">${formatPct(record.return_5d)}</span>`;
  drawLineChart(record.bars.slice(-60), record.ticker);
}

function renderReviewQueue() {
  if (!state.recommendations.length) {
    els.reviewQueue.innerHTML = `<div class="empty">Sync live data to build today's review queue.</div>`;
    return;
  }

  const template = document.getElementById("reviewCardTemplate");
  els.reviewQueue.innerHTML = "";
  state.recommendations.forEach((record) => {
    const node = template.content.cloneNode(true);
    const card = node.querySelector(".review-card");
    card.dataset.ticker = record.ticker;
    node.querySelector(".review-ticker").textContent = record.ticker;
    node.querySelector(".review-reason").textContent = record.recommendation_reason;
    node.querySelector(".review-price").textContent = formatCurrency(record.closePrice);
    node.querySelector(".review-explanation").textContent = record.system_explanation;
    node.querySelector(".save-review").addEventListener("click", () => saveReviewFromCard(card, record));
    els.reviewQueue.appendChild(node);
  });
}

function saveReviewFromCard(card, record) {
  const review = {
    id: `${record.ticker}-${record.asOfDate}-${Date.now()}`,
    ticker: record.ticker,
    date: record.asOfDate,
    close_price: record.closePrice,
    benchmark_ticker: record.benchmark_ticker,
    benchmark_close_price: benchmarkClose(record.benchmark_ticker),
    return_5d: record.return_5d,
    return_20d: record.return_20d,
    return_60d: record.return_60d,
    volatility_20d: record.volatility_20d,
    volatility_60d: record.volatility_60d,
    relative_return_20d_vs_benchmark: record.relative_return_20d_vs_benchmark,
    drawdown_from_20d_high: record.drawdown_from_20d_high,
    volume_ratio_20d_vs_60d: record.volume_ratio_20d_vs_60d,
    system_status_tag: record.system_status_tag,
    system_volatility_tag: record.system_volatility_tag,
    system_relative_tag: record.system_relative_tag,
    system_explanation: record.system_explanation,
    user_review: card.querySelector(".user-review").value,
    user_expectation_5d: card.querySelector(".user-expectation").value,
    user_confidence: card.querySelector(".user-confidence").value,
    user_reason_type: card.querySelector(".user-reason").value,
    user_note: card.querySelector(".user-note").value.trim(),
    future_5d_return: null,
    future_5d_benchmark_return: null,
    future_5d_relative_return: null,
    expectation_result: card.querySelector(".user-expectation").value === "No Prediction" ? "Not Applicable" : "Pending",
    review_created_at: new Date().toISOString(),
    review_resolved_at: null,
  };

  const reviews = readReviews();
  const sameDayIndex = reviews.findIndex((item) => item.ticker === review.ticker && item.date === review.date);
  if (sameDayIndex >= 0) {
    reviews[sameDayIndex] = { ...reviews[sameDayIndex], ...review, id: reviews[sameDayIndex].id };
  } else {
    reviews.unshift(review);
  }
  writeReviews(reviews);
  renderHistory();
  setNotice("ok", `${record.ticker} review 已保存。`, "5 个交易日后会用真实行情回填结果。");
}

function renderHistory() {
  const reviews = readReviews();
  const predictions = reviews.filter((review) => review.user_expectation_5d !== "No Prediction");
  const resolved = predictions.filter((review) => ["Correct", "Incorrect"].includes(review.expectation_result));
  const correct = resolved.filter((review) => review.expectation_result === "Correct");
  const uncertain = reviews.filter((review) => review.user_review === "Uncertain");

  els.totalReviews.textContent = String(reviews.length);
  els.resolvedPredictions.textContent = String(resolved.length);
  els.predictionAccuracy.textContent = resolved.length ? formatPct(correct.length / resolved.length) : "--";
  els.uncertainRate.textContent = reviews.length ? formatPct(uncertain.length / reviews.length) : "--";

  if (!reviews.length) {
    els.historyBody.innerHTML = `<tr><td colspan="9" class="empty">No reviews saved yet.</td></tr>`;
    return;
  }

  els.historyBody.innerHTML = reviews
    .map(
      (review) => `
      <tr>
        <td>${escapeHtml(review.date)}</td>
        <td><span class="ticker-chip">${escapeHtml(review.ticker)}</span></td>
        <td>${tagHtml(review.system_status_tag)} ${tagHtml(review.system_relative_tag)}</td>
        <td>${escapeHtml(review.user_review)}</td>
        <td>${escapeHtml(review.user_expectation_5d)}</td>
        <td>${escapeHtml(review.user_confidence)}</td>
        <td>${escapeHtml(review.user_reason_type)}</td>
        <td class="${signedClass(review.future_5d_relative_return)}">${formatPct(review.future_5d_relative_return)}</td>
        <td>${tagHtml(review.expectation_result || "Pending")}</td>
      </tr>`,
    )
    .join("");
}

function resolveStoredReviews(series) {
  const reviews = readReviews();
  let changed = false;
  const seriesMap = {};
  Object.entries(series).forEach(([ticker, payload]) => {
    seriesMap[ticker] = parseBars(payload);
  });

  reviews.forEach((review) => {
    if (["Correct", "Incorrect", "Not Applicable"].includes(review.expectation_result)) return;
    const tickerBars = seriesMap[review.ticker] || [];
    const benchmarkBars = seriesMap[review.benchmark_ticker] || [];
    const tickerFuture = futureClose(tickerBars, review.date, 5);
    const benchmarkFuture = futureClose(benchmarkBars, review.date, 5);
    if (!tickerFuture || !benchmarkFuture) return;

    review.future_5d_return = tickerFuture.close / review.close_price - 1;
    review.future_5d_benchmark_return = benchmarkFuture.close / review.benchmark_close_price - 1;
    review.future_5d_relative_return = review.future_5d_return - review.future_5d_benchmark_return;
    review.expectation_result = scoreExpectation(review.user_expectation_5d, review.future_5d_relative_return);
    review.review_resolved_at = new Date().toISOString();
    changed = true;
  });

  if (changed) writeReviews(reviews);
}

function futureClose(bars, startDate, tradingDays) {
  const index = bars.findIndex((bar) => bar.date === startDate);
  if (index < 0) return null;
  return bars[index + tradingDays] || null;
}

function scoreExpectation(expectation, relativeReturn) {
  if (expectation === "No Prediction") return "Not Applicable";
  if (expectation === "Outperform Benchmark") return relativeReturn > 0 ? "Correct" : "Incorrect";
  if (expectation === "Underperform Benchmark") return relativeReturn < 0 ? "Correct" : "Incorrect";
  if (expectation === "Near Benchmark") return relativeReturn >= -0.02 && relativeReturn <= 0.02 ? "Correct" : "Incorrect";
  return "Pending";
}

function exportReviewsCsv() {
  const reviews = readReviews();
  if (!reviews.length) {
    setNotice("error", "没有可导出的复盘记录。", "");
    return;
  }
  const columns = [
    "date",
    "ticker",
    "benchmark_ticker",
    "system_status_tag",
    "system_volatility_tag",
    "system_relative_tag",
    "user_review",
    "user_expectation_5d",
    "user_confidence",
    "user_reason_type",
    "future_5d_relative_return",
    "expectation_result",
    "review_created_at",
    "review_resolved_at",
    "user_note",
  ];
  const csv = [columns.join(",")]
    .concat(reviews.map((review) => columns.map((column) => csvCell(review[column])).join(",")))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `market-review-history-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function clearReviews() {
  if (!confirm("Clear all local review history?")) return;
  localStorage.removeItem(STORAGE.reviews);
  renderHistory();
  setNotice("ok", "复盘记录已清空。", "");
}

function setView(view) {
  const today = view === "today";
  els.todayView.classList.toggle("hidden", !today);
  els.historyView.classList.toggle("hidden", today);
  els.tabToday.classList.toggle("active", today);
  els.tabHistory.classList.toggle("active", !today);
}

function setNotice(type, strong, detail) {
  els.statusPanel.className = `notice ${type || ""}`.trim();
  els.statusPanel.innerHTML = `<strong>${escapeHtml(strong)}</strong>${detail ? `<span>${escapeHtml(detail)}</span>` : ""}`;
}

function setLoading(isLoading) {
  els.refreshData.disabled = isLoading;
  els.refreshData.innerHTML = isLoading
    ? `<i data-lucide="loader-circle" aria-hidden="true"></i> Syncing...`
    : `<i data-lucide="refresh-cw" aria-hidden="true"></i> Sync live data`;
  renderIcons();
}

function scheduleRefresh() {
  stopRefresh();
  const seconds = Number(state.refreshInterval);
  if (state.apiKey && seconds > 0) {
    state.timer = window.setInterval(syncLiveData, seconds * 1000);
  }
}

function stopRefresh() {
  if (state.timer) {
    window.clearInterval(state.timer);
    state.timer = null;
  }
}

function drawLineChart(bars, ticker) {
  const canvas = els.selectedChart;
  const ctx = canvas.getContext("2d");
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth || canvas.width;
  const height = canvas.clientHeight || canvas.height;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  ctx.scale(ratio, ratio);
  ctx.clearRect(0, 0, width, height);

  if (!bars.length) return;
  const padding = { top: 18, right: 18, bottom: 28, left: 48 };
  const prices = bars.map((bar) => bar.close);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = max - min || 1;
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const y = (price) => padding.top + (1 - (price - min) / span) * plotHeight;
  const x = (index) => padding.left + (index / Math.max(1, bars.length - 1)) * plotWidth;

  ctx.strokeStyle = "#d8dee9";
  ctx.lineWidth = 1;
  ctx.beginPath();
  [0, 0.5, 1].forEach((level) => {
    const gridY = padding.top + level * plotHeight;
    ctx.moveTo(padding.left, gridY);
    ctx.lineTo(width - padding.right, gridY);
  });
  ctx.stroke();

  const positive = prices[prices.length - 1] >= prices[0];
  ctx.strokeStyle = positive ? "#047857" : "#b42318";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  prices.forEach((price, index) => {
    if (index === 0) ctx.moveTo(x(index), y(price));
    else ctx.lineTo(x(index), y(price));
  });
  ctx.stroke();

  ctx.fillStyle = "#667085";
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillText(formatCurrency(max), 6, padding.top + 4);
  ctx.fillText(formatCurrency(min), 6, padding.top + plotHeight);
  ctx.fillText(`${ticker} · ${bars[0].date} to ${bars[bars.length - 1].date}`, padding.left, height - 8);
}

function clearCanvas() {
  const canvas = els.selectedChart;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function readReviews() {
  return readJson(STORAGE.reviews, []);
}

function writeReviews(reviews) {
  localStorage.setItem(STORAGE.reviews, JSON.stringify(reviews));
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function benchmarkClose(ticker) {
  return state.records.find((record) => record.ticker === ticker)?.closePrice || null;
}

function toNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function pctChange(current, previous) {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
  return current / previous - 1;
}

function nthFromEnd(array, n) {
  return array[array.length - n] || null;
}

function dailyReturns(closes) {
  const returns = [];
  for (let index = 1; index < closes.length; index += 1) {
    const value = pctChange(closes[index], closes[index - 1]);
    if (Number.isFinite(value)) returns.push(value);
  }
  return returns;
}

function annualizedVolatility(returns) {
  if (!returns.length) return null;
  const avg = mean(returns);
  const variance = mean(returns.map((value) => (value - avg) ** 2));
  return Math.sqrt(variance) * Math.sqrt(252);
}

function drawdownFromHigh(current, closes) {
  const high = Math.max(...closes.filter(Number.isFinite));
  if (!Number.isFinite(high) || high === 0) return null;
  return current / high - 1;
}

function volumeRatio(bars) {
  const volumes = bars.map((bar) => bar.volume).filter(Number.isFinite);
  const avg20 = mean(volumes.slice(-20));
  const avg60 = mean(volumes.slice(-60));
  if (!Number.isFinite(avg20) || !Number.isFinite(avg60) || avg60 === 0) return null;
  return avg20 / avg60;
}

function mean(values) {
  const valid = values.filter(Number.isFinite);
  if (!valid.length) return null;
  return valid.reduce((sum, value) => sum + value, 0) / valid.length;
}

function median(values) {
  const valid = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!valid.length) return null;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

function maxBy(items, key) {
  return [...items].sort((a, b) => b[key] - a[key])[0] || null;
}

function minBy(items, key) {
  return [...items].sort((a, b) => a[key] - b[key])[0] || null;
}

function unique(items) {
  return [...new Set(items)];
}

function prioritizeSymbols(symbols) {
  return unique([state.benchmark, state.selectedTicker, ...WATCHLIST, ...symbols]).filter((symbol) => symbols.includes(symbol));
}

function chunkSymbols(symbols, size) {
  const chunks = [];
  for (let index = 0; index < symbols.length; index += size) {
    chunks.push(symbols.slice(index, index + size));
  }
  return chunks;
}

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function mostCommonDate(dates) {
  const counts = dates.reduce((acc, date) => {
    if (date) acc[date] = (acc[date] || 0) + 1;
    return acc;
  }, {});
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

function marketSessionLabel() {
  const now = new Date();
  const eastern = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(now);
  const parts = Object.fromEntries(eastern.map((part) => [part.type, part.value]));
  const weekday = parts.weekday;
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);
  const total = hour * 60 + minute;
  const isWeekday = !["Sat", "Sun"].includes(weekday);
  if (isWeekday && total >= 570 && total <= 960) return "US market open";
  if (isWeekday && total > 960) return "US market closed";
  return "US market offline";
}

function formatPct(value) {
  if (!Number.isFinite(value)) return "--";
  return `${value >= 0 ? "+" : ""}${(value * 100).toFixed(2)}%`;
}

function formatCurrency(value) {
  if (!Number.isFinite(value)) return "--";
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDateTime(date) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatTime(date) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function signedClass(value) {
  if (!Number.isFinite(value) || Math.abs(value) < 0.0001) return "neutral";
  return value > 0 ? "positive" : "negative";
}

function tagHtml(label) {
  const slug = String(label || "Unclear")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace("benchmark", "")
    .replace(/-$/, "");
  return `<span class="tag ${escapeHtml(slug)}">${escapeHtml(label || "Unclear")}</span>`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function csvCell(value) {
  const safe = String(value ?? "");
  if (/[",\n]/.test(safe)) return `"${safe.replaceAll('"', '""')}"`;
  return safe;
}

function renderIcons() {
  if (window.lucide) window.lucide.createIcons();
}
