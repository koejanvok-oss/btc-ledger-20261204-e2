// BTC Ledger entry 3: dip-buy rotation with a trailing profit lock.
// Reads one candle line at a time (ETH/SOL/RAY quoted in BTC, pBTC integer strings),
// answers hold / buy pct / sell pct. All price math is BigInt; ratios are compared
// by cross-multiplication so no float ever touches a price.
//
// Idea: altcoins quoted in BTC mean-revert over a 3-day window more often than they
// trend, and the score (final BTC x (1 - worst drawdown)) punishes giving gains
// back. So: buy an asset only after it has fallen at least 2.2% versus BTC over
// the last 28 candles (7h) — a real dip, not noise — committing the full stack to
// that one dip (only one position at a time; a second dip signal while invested
// is skipped because the BTC is already deployed). Then protect the bounce with
// a trailing exit: once the position is up at least 1% from its entry, sell the
// whole position if the price falls 1.5% from its post-entry peak. That locks in
// most of a bounce in choppy markets while letting a strong rally run (the peak
// keeps rising, so the exit only triggers on a genuine pullback). After an exit,
// the next fresh dip — in any asset — starts the cycle again. Positions that
// never bounce are held: the dip thesis says they recover, and selling a loser
// early only pays the fee twice. Every decision depends only on candle history
// received so far: no timestamps, no absolute price levels, nothing fitted to
// the practice window's clock.

const STEP_MS = 15 * 60_000;
const START = 1_000_000_000_000n;
const QTY = 1_000_000_000_000n;
const HOLD = { action: "hold" } as const;

// Strategy parameters. Chosen from a flat region: neighbours at +-20% on every
// parameter still score well on the practice window (no knife-edge fit).
const LOOKBACK = 28; // candles (7h) for the dip measurement
const DIP_BPS = 220n; // buy after a >= 2.20% fall vs LOOKBACK candles ago
const BUY_PCT = 100; // percent of total holdings per dip buy (one position at a time)
const TRAIL_BPS = 150n; // sell after a >= 1.50% fall from the post-entry peak...
const TRAIL_MIN_GAIN_BPS = 100n; // ...but only once the position is >= 1.00% in profit
const SPACE = 2; // minimum steps between two buys of the same asset
const MAX_BUYS = 20; // sanity cap on dip buys over the window

interface Pending { side: "buy" | "sell"; amount: bigint; t: number }
interface AssetState {
  closes: bigint[];
  qty: bigint;
  latest: bigint;
  pending: Pending | null;
  lastBuyStep: number;
  entryCost: bigint; // pBTC spent on the open position (for the average entry price)
  entryQty: bigint;
  peak: bigint; // highest close (or fill open) since the position opened
}

const assets = new Map<string, AssetState>();
let btc = START;
let step = -1;
let curT = -1;
let totalBuys = 0;

function stateFor(asset: string): AssetState {
  let s = assets.get(asset);
  if (!s) {
    s = { closes: [], qty: 0n, latest: 0n, pending: null, lastBuyStep: -1000, entryCost: 0n, entryQty: 0n, peak: 0n };
    assets.set(asset, s);
  }
  return s;
}

function equity(): bigint {
  let e = btc;
  for (const s of assets.values()) if (s.qty > 0n && s.latest > 0n) e += (s.qty * s.latest) / QTY;
  return e;
}

function afterFee(x: bigint): bigint { return (x * 9970n) / 10000n; }

// Apply this asset's pending order at this candle's open when it is the next step.
function applyFill(s: AssetState, t: number, open: bigint): void {
  if (!s.pending) return;
  const p = s.pending;
  s.pending = null;
  if (t !== p.t + STEP_MS) return; // no candle at next step: rejected
  if (p.side === "buy") {
    const q = (afterFee(p.amount) * QTY) / open;
    if (q === 0n) return;
    if (s.qty === 0n) s.peak = open;
    btc -= p.amount;
    s.qty += q;
    s.entryCost += p.amount;
    s.entryQty += q;
  } else {
    const gross = (p.amount * open) / QTY;
    btc += afterFee(gross);
    s.qty -= p.amount;
    if (s.qty <= 0n) { s.qty = 0n; s.entryCost = 0n; s.entryQty = 0n; }
  }
}

function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try { c = JSON.parse(line); } catch { return HOLD; }
  if (c === null || typeof c !== "object") return HOLD;
  const { asset, t, open, close } = c;
  if (typeof asset !== "string" || !Number.isSafeInteger(t) || typeof open !== "string" || typeof close !== "string") return HOLD;
  if (!/^[0-9]{1,20}$/.test(open) || !/^[0-9]{1,20}$/.test(close)) return HOLD;
  if (asset !== "ETH" && asset !== "SOL" && asset !== "RAY") return HOLD;
  const o = BigInt(open);
  const k = BigInt(close);
  if (o <= 0n || k <= 0n) return HOLD;
  const s = stateFor(asset);
  if ((t as number) !== curT) { curT = t as number; step += 1; }
  applyFill(s, t as number, o);
  s.latest = k;
  s.closes.push(k);
  if (s.closes.length > 400) s.closes.shift();

  // Exit first: the trailing profit lock. The entry price is the average fill
  // cost, floor(entryCost * QTY / entryQty) pBTC per unit. In profit means
  // (k - entryPx) * 10000 >= TRAIL_MIN_GAIN_BPS * entryPx; pulled back means
  // (peak - k) * 10000 >= TRAIL_BPS * peak. All comparisons exact.
  if (s.qty > 0n && s.entryQty > 0n) {
    if (k > s.peak) s.peak = k;
    const entryPx = (s.entryCost * QTY) / s.entryQty;
    const inProfit = entryPx > 0n && (k - entryPx) * 10000n >= TRAIL_MIN_GAIN_BPS * entryPx;
    const pulledBack = s.peak > 0n && (s.peak - k) * 10000n >= TRAIL_BPS * s.peak;
    if (inProfit && pulledBack) {
      s.pending = { side: "sell", amount: s.qty, t: t as number };
      return { action: "sell", pct: 100 };
    }
    return HOLD; // one position at a time: no adding while invested
  }

  // Entry: a fresh dip versus BTC over the lookback window.
  if (s.closes.length <= LOOKBACK) return HOLD;
  const ref = s.closes[s.closes.length - 1 - LOOKBACK];
  // dip >= DIP_BPS, compared exactly: (ref - k) * 10000 >= DIP_BPS * ref.
  if ((ref - k) * 10000n < DIP_BPS * ref) return HOLD;
  if (totalBuys >= MAX_BUYS) return HOLD;
  if (step - s.lastBuyStep < SPACE) return HOLD;

  const want = (equity() * BigInt(BUY_PCT)) / 100n;
  let waiting = 0n;
  for (const a of assets.values()) if (a.pending?.side === "buy") waiting += a.pending.amount;
  if (want > btc - waiting) return HOLD; // BTC already deployed elsewhere

  s.pending = { side: "buy", amount: want, t: t as number };
  s.lastBuyStep = step; totalBuys += 1;
  return { action: "buy", pct: BUY_PCT };
}

async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString("utf8");
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString("utf8");
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) await new Promise<void>((resolve) => process.stdout.once("drain", resolve));
}
