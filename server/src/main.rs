use axum::{
    extract::{Path, Query, State},
    http::{HeaderValue, Method, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::Arc,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tokio::sync::Mutex;
use tower_http::cors::CorsLayer;

type Cache = Arc<Mutex<HashMap<String, (Instant, Value)>>>;
#[derive(Clone)]
struct App {
    client: reqwest::Client,
    key: String,
    base: String,
    header: &'static str,
    cache: Cache,
    gate: Arc<Mutex<(Instant, u32)>>,
}
fn limited() -> ApiError {
    ApiError(
        StatusCode::TOO_MANY_REQUESTS,
        "Request limit reached. Retry in one minute.".into(),
    )
}
struct ApiError(StatusCode, String);
impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(json!({"error":self.1}))).into_response()
    }
}
fn bad(msg: &str) -> ApiError {
    ApiError(StatusCode::BAD_REQUEST, msg.into())
}
fn upstream(msg: impl Into<String>) -> ApiError {
    ApiError(StatusCode::BAD_GATEWAY, msg.into())
}
fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64
}
fn valid_address(a: &str) -> bool {
    (32..=44).contains(&a.len())
        && a.bytes()
            .all(|b| b"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz".contains(&b))
}
impl App {
    async fn cg(&self, path: &str, query: &[(&str, String)]) -> Result<Value, ApiError> {
        let public = self.key.is_empty();
        let path = if public {
            path.trim_start_matches("/onchain")
        } else {
            path
        };
        let url = reqwest::Url::parse_with_params(
            &format!("{}{}", self.base, path),
            query.iter().map(|(k, v)| (*k, v.as_str())),
        )
        .map_err(|_| upstream("Invalid provider URL"))?;
        let cache_key = format!("{}:{}", now() / 86400, url);
        // Serialize misses to coalesce concurrent requests and protect provider quota.
        let mut gate = self.gate.lock().await;
        if let Some((t, v)) = self.cache.lock().await.get(&cache_key) {
            if t.elapsed() < Duration::from_secs(120) {
                return Ok(v.clone());
            }
        }
        if gate.0.elapsed().as_secs() >= 60 {
            *gate = (Instant::now(), 0);
        }
        if gate.1 >= 25 {
            return Err(limited());
        }
        gate.1 += 1;
        let req = self.client.get(url);
        let req = if public {
            req
        } else {
            req.header(self.header, &self.key)
        };
        let r = req
            .send()
            .await
            .map_err(|_| upstream("CoinGecko request failed"))?;
        if r.status() == 429 {
            gate.1 = 25;
            gate.0 = Instant::now();
            return Err(limited());
        }
        if !r.status().is_success() {
            return Err(upstream(format!(
                "CoinGecko HTTP {}, check plan, key and rate limit",
                r.status()
            )));
        }
        let v: Value = r
            .json()
            .await
            .map_err(|_| upstream("Unexpected CoinGecko response"))?;
        let mut cache = self.cache.lock().await;
        if cache.len() >= 256 {
            cache.clear();
        }
        cache.insert(cache_key, (Instant::now(), v.clone()));
        Ok(v)
    }
}
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct Pool {
    mint: Option<String>,
    address: String,
    name: String,
    created_at: Option<String>,
    liquidity_usd: Option<f64>,
    price_usd: Option<f64>,
    volume_24h: Option<f64>,
}
fn num(v: &Value) -> Option<f64> {
    v.as_f64()
        .or_else(|| v.as_str()?.parse().ok())
        .filter(|n| n.is_finite())
}
fn pool(v: &Value) -> Option<Pool> {
    let a = &v["attributes"];
    let address = a["address"].as_str()?.to_owned();
    if !valid_address(&address) {
        return None;
    }
    Some(Pool {
        mint: v["relationships"]["base_token"]["data"]["id"]
            .as_str()
            .and_then(|id| id.strip_prefix("solana_"))
            .map(str::to_owned),
        address,
        name: a["name"].as_str().unwrap_or("Unnamed pool").to_owned(),
        created_at: a["pool_created_at"].as_str().map(str::to_owned),
        liquidity_usd: num(&a["reserve_in_usd"]),
        price_usd: num(&a["base_token_price_usd"]),
        volume_24h: num(&a["volume_usd"]["h24"]),
    })
}
#[derive(Deserialize)]
struct Search {
    q: Option<String>,
    page: Option<u32>,
}
async fn discover(
    State(app): State<App>,
    Query(q): Query<Search>,
) -> Result<Json<Value>, ApiError> {
    let page = q.page.unwrap_or(1);
    if !(1..=5).contains(&page) {
        return Err(bad("page must be 1–5"));
    }
    let term = q.q.unwrap_or_default();
    let term = term.trim();
    if term.len() > 100 {
        return Err(bad("Query too long"));
    }
    let v = if term.is_empty() {
        app.cg(
            "/onchain/networks/solana/new_pools",
            &[("page", page.to_string())],
        )
        .await?
    } else {
        app.cg(
            "/onchain/search/pools",
            &[
                ("query", term.into()),
                ("network", "solana".into()),
                ("page", page.to_string()),
            ],
        )
        .await?
    };
    let rows = v["data"]
        .as_array()
        .ok_or_else(|| upstream("Pool list missing"))?
        .iter()
        .filter_map(pool)
        .collect::<Vec<_>>();
    Ok(Json(
        json!({"pools":rows,"sample":if term.is_empty(){"Recent pools returned by provider; not a representative historical cohort"}else{"Search results; not a representative historical cohort"}}),
    ))
}
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Candle {
    time: i64,
    open: f64,
    high: f64,
    low: f64,
    close: f64,
    volume: f64,
}
fn candles(v: &Value, as_of: i64) -> Vec<Candle> {
    let mut rows: Vec<Candle> = v
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|r| {
            let a = r.as_array()?;
            if a.len() < 6 {
                return None;
            }
            let c = Candle {
                time: a[0].as_i64()?,
                open: num(&a[1])?,
                high: num(&a[2])?,
                low: num(&a[3])?,
                close: num(&a[4])?,
                volume: num(&a[5])?,
            };
            if c.time > 0
                && c.time % 86400 == 0
                && c.time <= as_of - 86400
                && c.close > 0.0
                && c.low > 0.0
                && c.high >= c.close.max(c.open)
                && c.low <= c.close.min(c.open)
                && c.open > 0.0
                && c.volume >= 0.0
            {
                Some(c)
            } else {
                None
            }
        })
        .collect();
    rows.sort_by_key(|c| c.time);
    rows.dedup_by_key(|c| c.time);
    rows
}
#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
struct Stats {
    decline_start: i64,
    trough_time: i64,
    recovery_time: Option<i64>,
    observations: usize,
    first_time: i64,
    last_time: i64,
    peak_time: i64,
    peak_close: f64,
    last_close: f64,
    return_pct: f64,
    peak_to_last_pct: f64,
    max_drawdown_pct: f64,
    first_90pct_drawdown_time: Option<i64>,
    missing_days: i64,
    total_volume_usd: f64,
}
fn analyze(rows: &[Candle]) -> Option<Stats> {
    if rows.len() < 2 {
        return None;
    }
    let first = rows.first()?;
    let mut start = first;
    let mut trough = first;
    let last = rows.last()?;
    let mut peak = first;
    let mut max_dd: f64 = 0.0;
    let mut first90 = None;
    for c in rows {
        if c.close > peak.close {
            peak = c;
        }
        let dd = (1.0 - c.close / peak.close) * 100.0;
        if dd > max_dd {
            max_dd = dd;
            start = peak;
            trough = c;
        }
        if dd >= 90.0 && first90.is_none() {
            first90 = Some(c.time);
        }
    }
    Some(Stats {
        decline_start: start.time,
        trough_time: trough.time,
        recovery_time: rows
            .iter()
            .find(|r| max_dd > 0. && r.time > trough.time && r.close >= start.close)
            .map(|r| r.time),
        observations: rows.len(),
        first_time: first.time,
        last_time: last.time,
        peak_time: peak.time,
        peak_close: peak.close,
        last_close: last.close,
        return_pct: (last.close / first.close - 1.0) * 100.0,
        peak_to_last_pct: (last.close / peak.close - 1.0) * 100.0,
        max_drawdown_pct: max_dd,
        first_90pct_drawdown_time: first90,
        missing_days: ((last.time - first.time) / 86400 + 1 - rows.len() as i64).max(0),
        total_volume_usd: rows.iter().map(|c| c.volume).sum(),
    })
}
#[derive(Deserialize)]
struct HistoryQuery {
    days: Option<u32>,
}
async fn history(
    State(app): State<App>,
    Path(address): Path<String>,
    Query(q): Query<HistoryQuery>,
) -> Result<Json<Value>, ApiError> {
    if !valid_address(&address) {
        return Err(bad("Invalid Solana pool address"));
    }
    let days = q.days.unwrap_or(180);
    if !(7..=180).contains(&days) {
        return Err(bad("Days must be 7–180"));
    }
    let path = format!("/onchain/networks/solana/pools/{address}");
    let meta = app.cg(&path, &[]).await?;
    let p = pool(&meta["data"]).ok_or_else(|| upstream("Pool metadata unavailable"))?;
    if p.address != address {
        return Err(upstream("Provider returned unexpected pool identity"));
    }
    let as_of = now();
    let v = app
        .cg(
            &format!("{path}/ohlcv/day"),
            &[
                ("aggregate", "1".into()),
                ("limit", (days + 1).to_string()),
                ("currency", "usd".into()),
                ("token", "base".into()),
                ("include_empty_intervals", "false".into()),
            ],
        )
        .await?;
    let series = &v["data"]["attributes"]["ohlcv_list"];
    if !series.is_array() {
        return Err(upstream("Historical candle list missing"));
    }
    let rows = candles(series, as_of)
        .into_iter()
        .filter(|c| c.time >= as_of - as_of % 86400 - days as i64 * 86400)
        .collect::<Vec<_>>();
    let stats = analyze(&rows);
    Ok(Json(
        json!({"pool":p,"candles":rows,"stats":stats,"asOf":as_of,"requestedDays":days,"source":format!("https://www.geckoterminal.com/solana/pools/{address}"),"method":"Closed UTC daily base-token USD candles from the selected pool. Drawdown uses closes, not intraday highs. Missing days are not zero prices. Pool creation and first observation are different."}),
    ))
}
const CAPTURE: i64 = 1797372870;
async fn studies(Query(q): Query<HistoryQuery>) -> Json<Value> {
    let days = q.days.unwrap_or(180).clamp(7, 180);
    let cutoff = CAPTURE / 86400 * 86400;
    let raw: Value = serde_json::from_str(include_str!("studies.json")).unwrap();
    let mut result = vec![];
    for study in raw.as_array().unwrap() {
        let p = pool(&study["pool"]).unwrap();
        let rows = candles(&study["rows"], CAPTURE)
            .into_iter()
            .filter(|c| c.time >= cutoff - i64::from(days) * 86400)
            .collect::<Vec<_>>();
        let prices = study["prices"]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(|r| {
                let t = r[0].as_i64()? / 1000;
                let price = num(&r[1])?;
                (t % 86400 == 0
                    && t <= cutoff
                    && t > cutoff - i64::from(days) * 86400
                    && price > 0.)
                    .then_some((t, price))
            })
            .collect::<Vec<_>>();
        let mut peak = 0_f64;
        let mut dd = 0_f64;
        for (_, price) in &prices {
            peak = peak.max(*price);
            dd = dd.max(100. * (1. - price / peak));
        }
        result.push(json!({"pool":p,"stats":analyze(&rows),"candles":rows,"asOf":CAPTURE,"requestedDays":days,"benchmark":{"id":study["base"]["coingecko_coin_id"],"prices":prices,"drawdown":(prices.len()>1).then_some(dd)},"source":format!("https://www.geckoterminal.com/solana/pools/{}",p.address),"method":"Frozen CoinGecko onchain daily pool closes compared with CoinGecko coin prices sampled at the following UTC midnight. Liquidity and 24h volume reflect the capture date."}));
    }
    Json(json!(result))
}
async fn health(State(app): State<App>) -> Json<Value> {
    Json(json!({"ok":true,"configured":!app.key.is_empty()}))
}
#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();
    let pro = std::env::var("CG_PLAN").unwrap_or_default() == "pro";
    let app = App {
        client: reqwest::Client::builder()
            .timeout(Duration::from_secs(20))
            .build()
            .expect("HTTP client"),
        key: std::env::var("CG_API_KEY").unwrap_or_default(),
        base: (if std::env::var("CG_API_KEY").unwrap_or_default().is_empty() {
            "https://api.geckoterminal.com/api/v2"
        } else if pro {
            "https://pro-api.coingecko.com/api/v3"
        } else {
            "https://api.coingecko.com/api/v3"
        })
        .into(),
        header: if pro {
            "x-cg-pro-api-key"
        } else {
            "x-cg-demo-api-key"
        },
        gate: Arc::new(Mutex::new((Instant::now(), 0))),
        cache: Arc::new(Mutex::new(HashMap::new())),
    };
    let origin: HeaderValue = std::env::var("WEB_ORIGIN")
        .unwrap_or_else(|_| "http://localhost:5173".into())
        .parse()
        .expect("valid WEB_ORIGIN");
    let cors = CorsLayer::new()
        .allow_origin(origin)
        .allow_methods([Method::GET]);
    let router = Router::new()
        .route("/v1/studies", get(studies))
        .route("/health", get(health))
        .route("/v1/pools", get(discover))
        .route("/v1/pools/{address}/history", get(history))
        .layer(cors)
        .with_state(app);
    let port = std::env::var("PORT").unwrap_or_else(|_| "8081".into());
    let listener = tokio::net::TcpListener::bind(format!("0.0.0.0:{port}"))
        .await
        .expect("bind");
    println!("Aftermath API :{port}");
    axum::serve(listener, router).await.expect("serve");
}
#[cfg(test)]
mod tests {
    use super::*;
    fn c(day: i64, p: f64) -> Candle {
        Candle {
            time: day * 86400,
            open: p,
            high: p,
            low: p,
            close: p,
            volume: 1.0,
        }
    }
    #[test]
    fn drawdown() {
        let s = analyze(&[c(1, 10.), c(2, 100.), c(4, 5.), c(5, 30.)]).unwrap();
        assert!((s.max_drawdown_pct - 95.).abs() < 1e-9);
        assert_eq!(s.first_90pct_drawdown_time, Some(4 * 86400));
        assert_eq!(s.missing_days, 1);
        assert!((s.peak_to_last_pct + 70.).abs() < 1e-9);
    }
    #[test]
    fn missing_is_not_death() {
        assert!(analyze(&[]).is_none());
    }
    #[test]
    fn invalid_address() {
        assert!(!valid_address("../../foo"));
    }
    #[test]
    fn boundaries() {
        let v = json!([
            [86400, 1e-12, 1e-12, 1e-12, 1e-12, 0],
            [172800, 1, 1, 1, 1, 1],
            [86400, 1, 1],
            [0, null]
        ]);
        let r = candles(&v, 172800);
        assert_eq!(r.len(), 1);
        assert_eq!(r[0].close, 1e-12);
        assert!(analyze(&r).is_none());
        assert!(candles(&v, 172799).is_empty());
    }
    #[test]
    fn recovery() {
        let s = analyze(&[c(1, 8.), c(2, 1.), c(4, 8.), c(5, 12.)]).unwrap();
        assert_eq!(s.decline_start, 86400);
        assert_eq!(s.recovery_time, Some(345600));
        assert_eq!(s.peak_time, 432000);
    }
    #[tokio::test]
    async fn captures() {
        for days in [30, 90, 180] {
            let Json(r) = studies(Query(HistoryQuery { days: Some(days) })).await;
            for row in r.as_array().unwrap() {
                assert_eq!(row["stats"]["observations"], days);
                assert_eq!(
                    row["benchmark"]["prices"].as_array().unwrap().len(),
                    days as usize
                );
            }
        }
    }
}
