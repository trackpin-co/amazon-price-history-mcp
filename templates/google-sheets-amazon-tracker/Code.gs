/**
 * @OnlyCurrentDoc
 *
 * TrackPin Amazon Price History & Verdict Formulas for Google Sheets
 * Replaces broken =IMPORTXML() Amazon formulas (#N/A) with clean live JSON.
 *
 * Uses strictly @OnlyCurrentDoc + UrlFetchApp (zero Drive access required).
 * Docs & Playground: https://trackpin.co/developers/playground
 */

var TRACKPIN_BASE = "https://trackpin.co";

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("TrackPin")
    .addItem("Set API Key", "trackpinSetApiKey")
    .addItem("Batch Refresh Selected ASINs (Pro+)", "trackpinBatchRefreshSelection")
    .addToUi();
}

function trackpinSetApiKey() {
  var ui = SpreadsheetApp.getUi();
  var res = ui.prompt(
    "TrackPin API Key",
    "Paste your TrackPin API key (pk_...). Get a free key at https://trackpin.co/developers/request?plan=free",
    ui.ButtonSet.OK_CANCEL
  );
  if (res.getSelectedButton() === ui.Button.OK) {
    PropertiesService.getDocumentProperties().setProperty("TRACKPIN_API_KEY", res.getResponseText().trim());
    ui.alert("Saved! You can now use =TRACKPIN_PRICE(A2), =TRACKPIN_NORMAL(A2), and =TRACKPIN_VERDICT(A2).");
  }
}

function _getApiKey_() {
  var key = PropertiesService.getDocumentProperties().getProperty("TRACKPIN_API_KEY");
  if (!key) throw new Error("Set your key via TrackPin -> Set API Key (free at trackpin.co/developers/request)");
  return key;
}

function _fetchProduct_(asin, market) {
  var clean = String(asin || "").trim().toUpperCase();
  var mp = String(market || "us").trim().toLowerCase();
  if (!/^(B0[A-Z0-9]{8}|\d{9}[\dX])$/.test(clean)) throw new Error("Invalid ASIN: " + clean);

  var cache = CacheService.getDocumentCache();
  var cacheKey = "tp:" + mp + ":" + clean;
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  var url = TRACKPIN_BASE + "/api/v1/product/" + encodeURIComponent(clean) + "?history=0" + (mp !== "us" ? "&market=" + encodeURIComponent(mp) : "");
  var res = UrlFetchApp.fetch(url, {
    headers: { "x-api-key": _getApiKey_(), Accept: "application/json" },
    muteHttpExceptions: true,
  });
  var code = res.getResponseCode();
  var body = JSON.parse(res.getContentText() || "{}");
  if (code !== 200) throw new Error("TrackPin " + code + ": " + (body.message || body.error || "error"));

  cache.put(cacheKey, JSON.stringify(body), 1800);
  return body;
}

/**
 * Returns the current Amazon price (number) for an ASIN.
 * @param {string} asin Amazon ASIN (e.g. "B01NBKTPTS")
 * @param {string=} market Optional marketplace: "us" (default), "uk", or "de" (Pro+)
 * @return {number} Current price
 * @customfunction
 */
function TRACKPIN_PRICE(asin, market) {
  var p = _fetchProduct_(asin, market);
  return p.price && p.price.current_cents != null ? p.price.current_cents / 100 : "N/A";
}

/**
 * Returns the 45-day normal selling price (number) for an ASIN.
 * @param {string} asin Amazon ASIN
 * @param {string=} market Optional marketplace: "us", "uk", or "de"
 * @return {number} 45-day normal selling price
 * @customfunction
 */
function TRACKPIN_NORMAL(asin, market) {
  var p = _fetchProduct_(asin, market);
  return p.price && p.price.reference_cents != null ? p.price.reference_cents / 100 : "N/A";
}

/**
 * Returns the plain-English deal verdict (e.g. "Great price", "Normal price").
 * @param {string} asin Amazon ASIN
 * @param {string=} market Optional marketplace: "us", "uk", or "de"
 * @return {string} Deal verdict
 * @customfunction
 */
function TRACKPIN_VERDICT(asin, market) {
  var p = _fetchProduct_(asin, market);
  return p.verdict ? p.verdict.text : "N/A";
}

/**
 * Batch-refreshes up to 50 selected ASINs in ONE HTTP call using POST /api/v1/products/batch (Pro/Business).
 * Writes [Current Price, Normal Price, Discount %, Verdict, In Stock] into the 5 columns right of the selection.
 */
function trackpinBatchRefreshSelection() {
  var sheet = SpreadsheetApp.getActiveSheet();
  var range = sheet.getActiveRange();
  var values = range.getValues();
  var asins = [];
  for (var i = 0; i < values.length; i++) {
    var a = String(values[i][0] || "").trim().toUpperCase();
    if (/^(B0[A-Z0-9]{8}|\d{9}[\dX])$/.test(a)) asins.push(a);
  }
  if (!asins.length) {
    SpreadsheetApp.getUi().alert("Select a column of valid Amazon ASINs first.");
    return;
  }
  var res = UrlFetchApp.fetch(TRACKPIN_BASE + "/api/v1/products/batch", {
    method: "post",
    contentType: "application/json",
    headers: { "x-api-key": _getApiKey_() },
    payload: JSON.stringify({ asins: asins.slice(0, 50), market: "us", history: false }),
    muteHttpExceptions: true,
  });
  var body = JSON.parse(res.getContentText() || "{}");
  if (res.getResponseCode() !== 200) {
    SpreadsheetApp.getUi().alert("TrackPin Batch Error: " + (body.message || body.error || res.getResponseCode()));
    return;
  }
  var byAsin = {};
  (body.products || []).forEach(function (p) { byAsin[p.asin] = p; });
  var out = values.map(function (row) {
    var a = String(row[0] || "").trim().toUpperCase();
    var p = byAsin[a];
    if (!p) return ["Not tracked", "", "", "", ""];
    return [
      p.price && p.price.current_cents != null ? p.price.current_cents / 100 : "",
      p.price && p.price.reference_cents != null ? p.price.reference_cents / 100 : "",
      p.price && p.price.discount_pct != null ? p.price.discount_pct / 100 : "",
      p.verdict ? p.verdict.text : "",
      p.in_stock === true ? "Yes" : p.in_stock === false ? "No" : "",
    ];
  });
  sheet.getRange(range.getRow(), range.getColumn() + 1, out.length, 5).setValues(out);
}
