import { useEffect, useState } from "react";
import {
  Link,
  NavLink,
  useLocation,
  useSearchParams,
  Route,
  Routes,
  useParams,
} from "react-router-dom";
type Pool = {
  frozen?: boolean;
  mint?: string;
  address: string;
  name: string;
  createdAt: string | null;
  liquidityUsd: number | null;
  priceUsd: number | null;
  volume24h: number | null;
};
type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};
type Stats = {
  declineStart: number;
  troughTime: number;
  recoveryTime: number | null;
  observations: number;
  firstTime: number;
  lastTime: number;
  peakTime: number;
  peakClose: number;
  lastClose: number;
  returnPct: number;
  peakToLastPct: number;
  maxDrawdownPct: number;
  first90pctDrawdownTime: number | null;
  missingDays: number;
  totalVolumeUsd: number;
};
type History = {
  benchmark?: { id: string; prices: number[][]; drawdown: number | null };
  pool: Pool;
  candles: Candle[];
  stats: Stats | null;
  asOf: number;
  requestedDays: number;
  source: string;
  method: string;
};
const base = (import.meta.env.VITE_API_URL || "http://localhost:8081").replace(
  /\/$/,
  "",
);
async function api<T>(path: string): Promise<T> {
  const r = await fetch(base + path, { signal: AbortSignal.timeout(50000) });
  const j = await r.json().catch(() => {
    throw Error("Market service unavailable. Please retry.");
  });
  if (!r.ok) throw Error(j.error || `HTTP ${r.status}`);
  return j;
}
const money = (n: number | null | undefined) =>
  n == null
    ? "N/A"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        notation: Math.abs(n) >= 1000 ? "compact" : "standard",
        maximumSignificantDigits: 4,
      }).format(n);
const date = (n: number) => new Date(n * 1000).toISOString().slice(0, 10);
const pct = (n: number) => `${n.toFixed(1)}%`;
function err(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}
function Header() {
  return (
    <header>
      <Link className="brand" to="/">
        <svg width="30" height="28" viewBox="0 0 30 28" aria-hidden>
          <path
            fill="#ff8147"
            d="M0 26L12 2h6L6 26zm10 0L20 6l3 6-7 14zm10 0 5-10 5 10z"
          />
        </svg>
        Aftermath
      </Link>
      <nav>
        <NavLink to="/archive">Archive</NavLink>
        <NavLink to="/lab">Lab</NavLink>
        <NavLink to="/method">Method</NavLink>
      </nav>
    </header>
  );
}
const edition: Record<number, History[]> | null = JSON.parse(
  document.getElementById("edition")?.textContent || "null",
);
const studies = (days = 180) =>
  edition
    ? Promise.resolve(edition[days])
    : api<History[]>("/v1/studies?days=" + days);
async function study(id: string, days: number) {
  const h = (await studies(days)).find((r) => r.pool.address === id);
  if (!h) throw Error("Study unavailable");
  return h;
}
function useStudies() {
  const [data, set] = useState<History[]>([]),
    [error, fail] = useState("");
  useEffect(() => {
    studies()
      .then(set)
      .catch((e) => fail(err(e)));
  }, []);
  return { data, error };
}
function Landing() {
  const { data, error } = useStudies();
  const [i, choose] = useState(2);
  const h = data[i];
  return (
    <section className="hero">
      <div>
        <div className="kicker">Solana market history</div>
        <h1>
          Every token
          <br />
          has a story.
          <br />
          <em>Not all survive.</em>
        </h1>
        <p>
          Replay the rise and fall of Solana markets, one daily close at a time.
        </p>
        <Link className="button" to="/archive">
          Explore the archive　→
        </Link>
      </div>
      <div className="figure">
        {h ? (
          <>
            <div className="split">
              <span className="kicker">Fig. 0{i + 1} / Daily close</span>
              <select
                aria-label="Featured pool"
                value={i}
                onChange={(e) => choose(+e.target.value)}
              >
                {data.map((r, j) => (
                  <option key={j} value={j}>
                    {r.pool.name}
                  </option>
                ))}
              </select>
            </div>
            <Replay key={i} history={h} compact />
            <div className="split caption">
              <span>180 days · USD</span>
              <Link to={"/pool/" + h.pool.address + "?study=1"}>
                Inspect pool ↗
              </Link>
            </div>
          </>
        ) : (
          <p role="status">{error || "Loading market history…"}</p>
        )}
      </div>
    </section>
  );
}
function Findings({ h }: { h: History }) {
  const s = h.stats!;
  const price = (t: number) =>
    money(h.candles.find((c) => c.time === t)?.close);
  const b = h.benchmark;
  return (
    <>
      <p>
        {s.observations} closes across a {h.requestedDays}-day window.{" "}
        {s.maxDrawdownPct > 0
          ? `The steepest decline ran from ${price(s.declineStart)} on ${date(s.declineStart)} to ${price(s.troughTime)} on ${date(s.troughTime)}, a ${pct(s.maxDrawdownPct)} drop over ${(s.troughTime - s.declineStart) / 86400} days. ${s.recoveryTime ? "The first observed close back at or above that high was " + date(s.recoveryTime) + "." : "No later close in this window regained that high."}`
          : "No decline observed."}{" "}
        Highest close {money(s.peakClose)}.
      </p>
      {b && b.drawdown != null && (
        <p>
          CoinGecko’s{" "}
          <a href={"https://www.coingecko.com/en/apien/coins/" + b.id}>
            coin-wide series ↗
          </a>{" "}
          fell {pct(b.drawdown)} at worst across {b.prices.length} midnight
          prices. The pool’s maximum drawdown differed by{" "}
          {Math.abs(s.maxDrawdownPct - b.drawdown).toFixed(2)} percentage
          points.
        </p>
      )}
    </>
  );
}
function Share() {
  const [status, set] = useState("Copy link");
  return (
    <button
      className="outline"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(location.href);
          set("Copied");
        } catch {
          set("Copy the URL from your address bar");
        }
        setTimeout(() => set("Copy link"), 3000);
      }}
    >
      {status}
    </button>
  );
}
function Detail() {
  const { address } = useParams();
  const [params, setParams] = useSearchParams();
  const frozen = !!edition || params.has("study");
  const [h, setH] = useState<History | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true);
  const days =
    [30, 90, 180].find((x) => String(x) === params.get("days")) ?? 180;
  useEffect(() => {
    let live = true;
    setBusy(true);
    setH(null);
    setError("");
    (frozen
      ? study(address || "", days)
      : api<History>(
          `/v1/pools/${encodeURIComponent(address || "")}/history?days=${days}`,
        )
    )
      .then((v) => {
        if (live) setH(v);
      })
      .catch((e) => {
        if (live) setError(err(e));
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [address, days, frozen]);
  return (
    <section className="page">
      <Link to="/archive" className="muted">
        ← Archive
      </Link>
      <div className="split">
        <h1>{h?.pool.name || "Pool exhibit"}</h1>
        <select
          aria-label="History window"
          value={days}
          onChange={(e) =>
            setParams({ ...Object.fromEntries(params), days: e.target.value })
          }
        >
          {[30, 90, 180].map((n) => (
            <option key={n} value={n}>
              {n} days
            </option>
          ))}
        </select>
      </div>
      {busy && <p role="status">Retrieving historical candles…</p>}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {h && (
        <>
          <small className="mono">
            Pool {h.pool.address} · Mint {h.pool.mint ?? "unavailable"}
          </small>
          {frozen && !edition && (
            <Link to={"/pool/" + address + "?days=" + days}>
              Snapshot · Open live pool ↗
            </Link>
          )}
          <div className="metrics">
            <div>
              <small>Peak to last close</small>
              <strong>{h.stats ? pct(h.stats.peakToLastPct) : "N/A"}</strong>
            </div>
            <div>
              <small>Maximum drawdown</small>
              <strong>{h.stats ? pct(h.stats.maxDrawdownPct) : "N/A"}</strong>
            </div>
            <div>
              <small>{frozen ? "Snapshot" : "Current"} liquidity</small>
              <strong>{money(h.pool.liquidityUsd)}</strong>
            </div>
          </div>
          {h.candles.length < days && (
            <p role="status">
              {h.candles.length} of {days} requested daily closes available.
              Coverage can reflect pool age, trading gaps or provider limits. At
              least two closes are needed for drawdown.
            </p>
          )}
          <Replay
            key={`${h.pool.address}-${h.requestedDays}-${frozen}`}
            history={h}
          />
          <div className="panel">
            <h2>Observed milestones</h2>
            {h.stats && <Findings h={h} />}
            {h.stats && (
              <div className="timeline">
                {[
                  [h.stats.firstTime, "First observed close"],
                  [h.stats.peakTime, "Highest observed close"],
                  ...(h.stats.first90pctDrawdownTime
                    ? [
                        [
                          h.stats.first90pctDrawdownTime,
                          "First 90% close drawdown",
                        ],
                      ]
                    : []),
                  [h.stats.lastTime, "Last observed close"],
                ]
                  .sort((a, b) => Number(a[0]) - Number(b[0]))
                  .map(([t, label], i) => (
                    <div key={i}>
                      <time>{date(Number(t))}</time>
                      <strong>{label}</strong>
                    </div>
                  ))}
              </div>
            )}
            <p>{h.method}</p>
            <p>
              Missing days between first and last observation:{" "}
              {h.stats?.missingDays ?? "unknown"}. Pool created:{" "}
              {h.pool.createdAt ?? "unknown"}.
            </p>
            <a href={h.source} target="_blank" rel="noreferrer">
              Inspect source ↗
            </a>{" "}
            ·{" "}
            <small>Analysis time {new Date(h.asOf * 1000).toISOString()}</small>
          </div>
          <Share />{" "}
          <button
            onClick={() => {
              const blob = new Blob([JSON.stringify(h, null, 2)], {
                type: "application/json",
              });
              const u = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = u;
              a.download = `aftermath-${h.pool.address}.json`;
              a.click();
              URL.revokeObjectURL(u);
            }}
          >
            Export evidence JSON
          </button>
        </>
      )}
    </section>
  );
}
function Lab() {
  const [selected, setSelected] = useState<Pool[]>([]),
    [results, setResults] = useState<History[]>([]),
    [errors, setErrors] = useState<string[]>([]),
    [busy, setBusy] = useState(false),
    [threshold, setThreshold] = useState(90);
  async function run() {
    setBusy(true);
    setResults([]);
    setErrors([]);
    const ok: History[] = [];
    const fail: string[] = [];
    for (const p of selected) {
      try {
        ok.push(
          p.frozen
            ? await study(p.address, 180)
            : await api<History>(`/v1/pools/${p.address}/history?days=180`),
        );
      } catch (e) {
        fail.push(`${p.name}: ${err(e)}`);
      }
    }
    setResults(ok);
    setErrors(fail);
    setBusy(false);
  }
  const valid = results.filter((r) => r.stats && r.stats.observations >= 2);
  const differences = valid.flatMap((r) =>
    r.benchmark?.drawdown != null
      ? [Math.abs(r.benchmark.drawdown - r.stats!.maxDrawdownPct)]
      : [],
  );
  const hit = valid.filter((r) => r.stats!.maxDrawdownPct >= threshold);
  return (
    <section className="page">
      <div className="kicker">02 / COMPARISON LAB</div>
      <h1>Compare market lifecycles.</h1>
      <p>
        Choose up to eight pools. Measure severe observed drawdowns in this
        sample, over 180 days. Selected pools may share a mint and cover
        different dates.
      </p>
      <fieldset disabled={busy}>
        <Search
          selected={selected}
          onPick={(p) => {
            if (
              !selected.some((x) => x.address === p.address) &&
              selected.length < 8
            ) {
              setSelected([...selected, p]);
              setResults([]);
              setErrors([]);
            }
          }}
        />
        <div className="chips">
          {selected.map((p) => (
            <button
              className="outline"
              key={p.address}
              onClick={() => {
                setSelected(selected.filter((x) => x.address !== p.address));
                setResults([]);
                setErrors([]);
              }}
            >
              {p.name} {p.frozen ? "· study" : "· live"} ×
            </button>
          ))}
        </div>
        <button disabled={!selected.length || busy} onClick={() => void run()}>
          Analyze {selected.length} pools
        </button>
      </fieldset>
      {busy && <p>Fetching histories sequentially…</p>}
      {errors.map((e) => (
        <p key={e} className="error">
          {e}
        </p>
      ))}
      {results.length > 0 && (
        <div className="panel">
          <div className="split">
            <h2>Observed drawdown frequency</h2>
            <select
              aria-label="Drawdown threshold"
              value={threshold}
              onChange={(e) => setThreshold(+e.target.value)}
            >
              {[50, 60, 70, 90, 95].map((n) => (
                <option key={n} value={n}>
                  {n}% drawdown
                </option>
              ))}
            </select>
          </div>
          <div className="number">
            {valid.length
              ? `${hit.length} / ${valid.length}`
              : "Insufficient data"}
          </div>
          <p>
            {valid.length
              ? `${pct((hit.length / valid.length) * 100)} of analyzable selected pools reached the threshold.`
              : "No pool has at least two observations."}{" "}
            {results.length - valid.length} histories have insufficient
            observations; {errors.length} retrievals failed.
          </p>
          {differences.length > 0 && (
            <p>
              Across {differences.length} benchmarked histories, the largest
              difference between pool and coin-wide maximum drawdown was{" "}
              {Math.max(...differences).toFixed(2)} percentage points.
            </p>
          )}
          {valid.map((r) => (
            <div key={r.pool.address} className="bar-row">
              <Link
                to={"/pool/" + r.pool.address + (r.benchmark ? "?study=1" : "")}
              >
                {r.pool.name}
                <small>
                  {r.stats!.observations}/180 closes ·{" "}
                  {1 + (r.stats!.lastTime - r.stats!.firstTime) / 86400}d span ·{" "}
                  {pct(r.stats!.returnPct)} return
                </small>
              </Link>
              <div className="bar" aria-hidden="true">
                <span style={{ left: threshold + "%" }} />
                <i
                  style={{
                    width: `${Math.min(100, r.stats!.maxDrawdownPct)}%`,
                    backgroundColor:
                      r.stats!.maxDrawdownPct >= threshold
                        ? "#ff854c"
                        : "#989c9e",
                  }}
                />
              </div>
              <strong>{pct(r.stats!.maxDrawdownPct)}</strong>
            </div>
          ))}
          <button
            className="outline"
            onClick={() => {
              const blob = new Blob(
                [
                  JSON.stringify(
                    {
                      threshold,
                      selected,
                      results,
                      errors,
                      method:
                        "Manual pool sample; not a population survival estimate",
                    },
                    null,
                    2,
                  ),
                ],
                { type: "application/json" },
              );
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = "aftermath-comparison.json";
              link.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Export comparison evidence
          </button>
          <small>
            Selection bias: manually chosen pools; unequal observed windows;
            pool-level observations, not unique tokens. Not a survival rate or
            causal finding.
          </small>
        </div>
      )}
    </section>
  );
}
function Method() {
  return (
    <section className="page prose">
      <div className="kicker">03 / METHODOLOGY</div>
      <h1>Evidence before narrative.</h1>
      <h2>What is measured?</h2>
      <p>
        Daily USD base-token closing prices in individual Solana liquidity pools
        from CoinGecko onchain OHLCV. The three case studies use a 15 December
        2026 snapshot of reserve and trailing volume. Live searches show the
        latest available pool metadata. Volume bars use each day's trading
        volume.
      </p>
      <h2>Drawdown</h2>
      <p>
        At each observation, 1 − close / highest preceding-or-current close.
        Maximum drawdown is the largest value in the requested window.
        Peak-to-last compares the latest close to the highest close.
      </p>
      <h2>Does the pool reflect the coin?</h2>
      <p>
        We compare each archived pool with CoinGecko’s coin-wide USD price at
        the following UTC midnight. The difference in maximum declines is
        measured in percentage points. Two series can have similar drawdowns and
        still follow different paths.
      </p>
      <p>
        Recovery means the first observed close after the trough at or above the
        high that preceded the worst decline. Durations count elapsed calendar
        days, including gaps.
      </p>
      <h2>What is not measured?</h2>
      <p>
        Missing candles are not evidence of death, and severe price declines do
        not prove fraud. Pool creation dates are not token launch dates. Search
        and recent-pool results are biased. The comparison lab is descriptive
        only. Data access, missing observations, incomplete windows and provider
        rate limits can restrict coverage.
      </p>
      <h2>Sources</h2>
      <p>
        <a href="https://docs.coingecko.com/">CoinGecko API</a> and pool links
        to GeckoTerminal. Reports are exportable as JSON for independent review.
      </p>
    </section>
  );
}
export default function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/archive" element={<Archive />} />
          <Route path="/pool/:address" element={<Detail />} />
          <Route path="/lab" element={<Lab />} />
          <Route path="/method" element={<Method />} />
          <Route path="*" element={<Archive />} />
        </Routes>
      </main>
      <footer>
        <span>AFTERMATH / SOLANA</span>
        <a href="https://www.coingecko.com/en/api">
          Data provided by CoinGecko ↗
        </a>
      </footer>
    </>
  );
}
function Replay({
  history: h,
  compact = false,
}: {
  history: History;
  compact?: boolean;
}) {
  const c = h.candles,
    end = c.length - 1;
  const [i, set] = useState(end),
    [playing, play] = useState(false),
    [hover, point] = useState<number | null>(null);
  useEffect(() => {
    if (!playing) return;
    if (i >= end) {
      play(false);
      return;
    }
    const timer = setTimeout(() => set(i + 1), 110);
    return () => clearTimeout(timer);
  }, [playing, i, end]);
  if (!c.length)
    return (
      <p>
        No closed candles available. This tells us nothing about inactivity.
      </p>
    );
  const k = hover ?? i,
    sel = c[k],
    peak = Math.max(...c.map((v) => v.close)),
    floor = Math.min(...c.map((v) => v.close)),
    vol = Math.max(...c.map((v) => v.volume)) || 1;
  const x = (j: number) =>
    10 + (700 * (c[j].time - c[0].time)) / Math.max(1, c[end].time - c[0].time);
  const y = (j: number) =>
    265 - (210 * (c[j].close - floor)) / (peak - floor || 1);
  const top = c.findIndex((r) => r.close === peak);
  const dd =
    100 * (1 - sel.close / Math.max(...c.slice(0, k + 1).map((v) => v.close)));
  const segs: number[][] = [];
  c.forEach((v, j) => {
    if (!j || v.time - c[j - 1].time > 86400) segs.push([]);
    segs[segs.length - 1].push(j);
  });
  return (
    <div className={compact ? "plot" : "panel"}>
      <div className="split">
        <div className="number">{money(sel.close)}</div>
        <div className="readout">
          {date(sel.time)}
          <small>{pct(dd)} below running high</small>
        </div>
      </div>
      <svg
        viewBox="0 0 720 350"
        className="chart"
        role="img"
        aria-label="Daily USD closes and volume. Use the slider to inspect values."
        onPointerLeave={() => point(null)}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse") play(false);
        }}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect(),
            pos = ((e.clientX - r.left) * 720) / r.width;
          point(
            c.reduce(
              (a, _, j) =>
                Math.abs(x(j) - pos) < Math.abs(x(a) - pos) ? j : a,
              0,
            ),
          );
        }}
      >
        <defs>
          <linearGradient id="shade" x2="0" y2="1">
            <stop stopColor="#ff7736" stopOpacity=".55" />
            <stop offset="1" stopColor="#ff7736" stopOpacity=".015" />
          </linearGradient>
          <clipPath id="past">
            <rect width={x(i) + 1} height="350" />
          </clipPath>
        </defs>
        {[55, 110, 165, 220, 275, 340].map((t) => (
          <path
            key={t}
            d={"M10 " + t + "h700"}
            stroke="#363737"
            strokeDasharray="3 5"
          />
        ))}
        {segs.map((arr) => {
          const d = "M" + arr.map((j) => x(j) + "," + y(j)).join(" L");
          return (
            <g key={arr[0]}>
              <path d={d} stroke="#635b53" fill="none" />
              <g clipPath="url(#past)">
                <path d={d + " V278 H" + x(arr[0]) + "Z"} fill="url(#shade)" />
                <path
                  d={d}
                  fill="none"
                  stroke="#ff8649"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
                {arr.length === 1 && (
                  <circle cx={x(arr[0])} cy={y(arr[0])} r="4" fill="orange" />
                )}
              </g>
            </g>
          );
        })}
        {c.map((v, j) => (
          <rect
            key={j}
            x={x(j) - 1}
            y={340 - (v.volume / vol) * 55}
            width={Math.min(9, 530 / h.requestedDays)}
            height={(v.volume / vol) * 55}
            fill={j <= i ? "#c7784c" : "#484441"}
          />
        ))}
        {i >= top && (
          <g fill="#ffc299">
            <circle cx={x(top)} cy="55" r="5" />
            <text
              x={Math.max(112, Math.min(600, x(top)))}
              y="29"
              textAnchor="middle"
              fontSize="19"
            >
              Peak {money(peak)}
            </text>
          </g>
        )}
        <path
          d={"M" + x(k) + " 42 V340"}
          stroke="#edd8c9"
          strokeDasharray="5 4"
        />
        <circle
          cx={x(k)}
          cy={y(k)}
          r="7"
          stroke="#ff8147"
          strokeWidth="4"
          fill="#fff"
        />
        {hover !== null && (
          <g
            pointerEvents="none"
            transform={`translate(${x(k) > 360 ? x(k) - 216 : x(k) + 14},${Math.max(38, y(k) - 68)})`}
          >
            <rect
              width="202"
              height="90"
              fill="#131415"
              stroke="#88776a"
              rx="6"
            />
            <text x="12" y="24" fontSize="20" fill="#efebe7">
              {date(sel.time)}
            </text>
            <text x="12" y="51" fontSize="21" fill="#ff9964">
              {money(sel.close)}
            </text>
            <text x="12" y="76" fontSize="19" fill="#efebe7">
              Vol {money(sel.volume)}
            </text>
          </g>
        )}
      </svg>
      <input
        className="range"
        type="range"
        aria-label="Historical replay day"
        aria-valuetext={date(c[i].time) + " close " + money(c[i].close)}
        min={0}
        max={end}
        value={i}
        onChange={(e) => {
          play(false);
          set(+e.target.value);
        }}
      />
      <div className="split muted">
        <span>{date(c[0].time)}</span>
        <span>Vol {money(sel.volume)}</span>
        <span>{date(c[end].time)}</span>
      </div>
      {!compact && (
        <>
          <div className="chips">
            <button
              disabled={!end}
              onClick={() => {
                if (i === end) set(0);
                play(!playing);
              }}
            >
              {playing ? "Pause" : "Play"}
            </button>
            <button
              className="outline"
              onClick={() => {
                set(0);
                play(false);
              }}
            >
              Restart
            </button>
            <button
              className="outline"
              onClick={() => {
                set(top);
                play(false);
              }}
            >
              Peak
            </button>
            {h.stats && h.stats.maxDrawdownPct > 0 && (
              <button
                className="outline"
                onClick={() => {
                  set(c.findIndex((v) => v.time === h.stats!.troughTime));
                  play(false);
                }}
              >
                Trough
              </button>
            )}
          </div>
          <small>
            UTC · Open {money(sel.open)} · High {money(sel.high)} · Low{" "}
            {money(sel.low)} · Close {money(sel.close)} · Bars show USD volume.
            Gaps mark missing days.
          </small>
        </>
      )}
    </div>
  );
}
function Archive() {
  return (
    <section className="page">
      <div className="kicker">01 / Archive</div>
      <h1>Market histories.</h1>
      <p>
        {edition
          ? "Offline edition · Three verified Solana pools. Search this collection by name, pool address or mint."
          : "Browse fixed case studies or search live Solana pools. Open a live pool to measure its drawdown."}
      </p>
      <Search />
    </section>
  );
}
function Search({
  onPick,
  selected = [],
}: {
  onPick?: (p: Pool) => void;
  selected?: Pool[];
}) {
  const { data, error } = useStudies();
  const [q, query] = useState(""),
    [live, show] = useState<Pool[] | null>(null),
    [busy, loading] = useState(false),
    [failure, fail] = useState(""),
    [sort, order] = useState("Drawdown"),
    [filter, limit] = useState(false);
  const [measured, measure] = useState<Record<string, Stats | null>>({});
  async function scan() {
    loading(true);
    fail("");
    const next = { ...measured };
    try {
      for (const { pool } of visible
        .filter((r) => !(r.pool.address in next))
        .slice(0, 3)) {
        next[pool.address] = (
          await api<History>("/v1/pools/" + pool.address + "/history?days=180")
        ).stats;
      }
    } catch (e) {
      fail(err(e));
    } finally {
      measure(next);
      loading(false);
    }
  }
  async function load(term: string) {
    measure({});
    loading(true);
    fail("");
    show(null);
    limit(false);
    order("Liquidity");
    try {
      show(
        (
          await api<{ pools: Pool[] }>(
            "/v1/pools?q=" + encodeURIComponent(term),
          )
        ).pools,
      );
    } catch (e) {
      fail(err(e));
    } finally {
      loading(false);
    }
  }
  type Row = { pool: Pool; stats: Stats | null };
  const list: Row[] = live
    ? live.map((pool) => ({ pool, stats: measured[pool.address] ?? null }))
    : edition
      ? data.filter(({ pool }) =>
          [pool.name, pool.address, pool.mint].some((v) =>
            v?.toLowerCase().includes(q.trim().toLowerCase()),
          ),
        )
      : data;
  const score = (r: Row) =>
    sort === "Liquidity"
      ? r.pool.liquidityUsd
      : sort === "Volume"
        ? r.pool.volume24h
        : r.stats?.maxDrawdownPct;
  const visible = list
    .filter(
      (r) =>
        !filter ||
        (live
          ? (r.pool.liquidityUsd ?? 0) >= 10000
          : (r.stats?.maxDrawdownPct ?? 0) >= 70),
    )
    .sort((a, b) => (score(b) ?? -1) - (score(a) ?? -1));
  return (
    <>
      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (!edition) void load(q);
        }}
      >
        <input
          aria-label="Search Solana pools"
          placeholder="Pool address, token name or mint"
          value={q}
          onChange={(e) => query(e.target.value)}
        />
        {!edition && (
          <>
            <button disabled={busy}>Search</button>
            <button
              className="outline"
              type="button"
              disabled={busy}
              onClick={() => {
                query("");
                void load("");
              }}
            >
              Recent pools
            </button>
          </>
        )}
      </form>
      {failure && <p role="alert">{failure}</p>}
      <div className="split">
        <div className="kicker">
          {live ? "Live results" : "Case studies / 15 Dec 2026"}
        </div>
        <div className="chips">
          {live && (
            <button
              className="outline"
              onClick={() => {
                show(null);
                order("Drawdown");
                query("");
                limit(false);
              }}
            >
              Case studies
            </button>
          )}
          <label>
            <input
              type="checkbox"
              checked={filter}
              onChange={(e) => limit(e.target.checked)}
            />
            {live ? " $10k+ liquidity" : " 70%+ decline"}
          </label>
          <select
            aria-label="Sort pools"
            value={sort}
            onChange={(e) => order(e.target.value)}
          >
            {[
              ...(live && !Object.keys(measured).length ? [] : ["Drawdown"]),
              "Liquidity",
              "Volume",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
      </div>
      {live && !onPick && visible.length > 0 && (
        <div className="split">
          <button
            disabled={busy || visible.every((r) => r.pool.address in measured)}
            className="outline"
            onClick={scan}
          >
            Measure next 3
          </button>
          <small>
            180 days · {Object.keys(measured).length} checked · Unchecked pools
            are unranked by drawdown.
          </small>
        </div>
      )}
      {busy || (!live && !data.length) ? (
        <p role="status">
          {busy ? "Retrieving market data…" : error || "Loading studies…"}
        </p>
      ) : !visible.length ? (
        <p>No matching pools. Try another search or clear the filter.</p>
      ) : (
        <div className="pool-list">
          {visible.map(({ pool: p, stats }) => (
            <article key={p.address}>
              <div>
                <strong>{p.name}</strong>
                <small className="mono">{p.address}</small>
              </div>
              <div>
                <small>{live ? "Current" : "Snapshot"} liquidity</small>
                {money(p.liquidityUsd)}
              </div>
              <div>
                <small>24h volume</small>
                {money(p.volume24h)}
              </div>
              {live && !stats && !onPick && (
                <small>
                  {p.address in measured ? "Insufficient history" : "Unchecked"}
                </small>
              )}
              {stats && (
                <div>
                  <small>Max drawdown · peak</small>
                  {pct(stats.maxDrawdownPct)} · {money(stats.peakClose)}
                  <small>
                    {date(stats.firstTime)} to {date(stats.lastTime)}
                  </small>
                </div>
              )}
              {onPick ? (
                <button
                  className="outline"
                  disabled={
                    selected.length >= 8 ||
                    selected.some((x) => x.address === p.address)
                  }
                  onClick={() => onPick({ ...p, frozen: !live })}
                >
                  {selected.some((x) => x.address === p.address)
                    ? "Added"
                    : "Add"}
                </button>
              ) : (
                <Link
                  className="outline"
                  to={"/pool/" + p.address + (live ? "" : "?study=1")}
                >
                  Investigate ↗
                </Link>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
