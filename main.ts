// BTC Ledger entry 2: dip-buy mean reversion.
//
// The bot buys an asset only after it has fallen hard against BTC over the
// last 12 hours (48 fifteen-minute candles), then holds it to the end of the
// window. No selling, no rotation, no chasing rallies: in a window where the
// alts end the week higher, the cheap entries are the dips, and every extra
// trade pays 0.3% and risks whipsaw. Each buy spends 50% of total holdings:
// half the account rides the dip, and the other half stays in BTC so a
// second asset's dip can be bought too (a 50% buy leaves exactly enough BTC
// for one more). Two dip buys deploy the whole account; a third would need
// BTC the account no longer has, so the bot stops at two.
//
// The protocol (agent-fun/btc-ledger/v1), one JSON object per line each way:
//   - In: {"asset":"ETH","t":<close ms>,"open":"…","high":"…","low":"…","close":"…","volume":"0"}
//     Prices are decimal integer strings in pBTC per whole unit. One line per
//     asset per 15-minute step, in the order ETH, SOL, RAY.
//   - Out: {"action":"hold"} | {"action":"buy","pct":N} | {"action":"sell","pct":N}
//     (N a whole number 20 to 100). Anything else counts as a hold.
//   - Read lines until end of input, then exit.
//
// What the bot tracks, only as far as its one question (should it buy this
// asset now?) needs:
//   - An order decided on an asset's line fills at the open of that asset's
//     next candle, the next step (t + 15 minutes). So when the asset's next
//     line closes at exactly t + 15 minutes the order filled; when the next
//     line is later (no candle at the next step) the order was rejected and
//     nothing changed. An order on the last step never fills.
//   - Its BTC balance and each position's quantity, exactly: a buy's spend is
//     floor(E x pct / 100) where E is total holdings (BTC plus positions at
//     their latest closes), the fill quantity is floor(spend x 9970 / 10000 x
//     10^12 / open), and the balance falls by the spend at the fill. It only
//     decides a buy it knows the replay will accept (spend no more than the
//     BTC balance less the spend of buys still waiting to fill), so its view
//     of what it holds never drifts from the replay's.
//   - Prices are compared as integers (BigInt): the strings are exact, no
//     float touches them. The dip test is exact too: close[K] x 50 <
//     close[K-48] x 49 means the 48-candle return is below -2%.
//
// One file, no import, erasable TypeScript (node 22 runs it as it is). Lines
// are split on "\n" alone, never on a lone "\r"; every line read is
// answered, an empty one or one it cannot read with a hold.

const STEP_MS = 15 * 60_000;
const LOOKBACK = 48; // 48 fifteen-minute candles = 12 hours
const DIP_NUM = 49n; // buy when close[K] / close[K-48] < 49/50, i.e. below -2%
const DIP_DEN = 50n;
const BUY_PCT = 50; // percent of total holdings per dip buy
const PBTC = 10n ** 12n;
const HOLD = { action: 'hold' } as const;

interface AssetView {
  qty: bigint; // quantity held, in 10^-12 units
  latestClose: bigint; // latest close seen, pBTC per unit
  pending: { side: 'buy'; spend: bigint; t: number } | null;
  closes: (bigint | undefined)[]; // closes by step index
}

const views = new Map<string, AssetView>();
let btc = 1_000_000_000_000n; // 1 BTC in pBTC
let t0: number | null = null;

function view(asset: string): AssetView {
  let v = views.get(asset);
  if (v === undefined) views.set(asset, (v = { qty: 0n, latestClose: 0n, pending: null, closes: [] }));
  return v;
}

/** Total holdings E: BTC balance plus every position at its latest close. */
function totalHoldings(): bigint {
  let e = btc;
  for (const v of views.values()) if (v.qty > 0n && v.latestClose > 0n) e += (v.qty * v.latestClose) / PBTC;
  return e;
}

/** Spend of buys still waiting to fill, across all assets. */
function waitingBuys(): bigint {
  let s = 0n;
  for (const v of views.values()) if (v.pending !== null) s += v.pending.spend;
  return s;
}

async function* stdinLines(): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const chunk of process.stdin as AsyncIterable<Buffer>) {
    rest = rest.length === 0 ? chunk : Buffer.concat([rest, chunk]);
    for (let nl = rest.indexOf(0x0a); nl !== -1; nl = rest.indexOf(0x0a)) {
      yield rest.subarray(0, nl).toString('utf8');
      rest = rest.subarray(nl + 1);
    }
  }
  if (rest.length > 0) yield rest.toString('utf8');
}

function decide(line: string): object {
  let c: { asset?: unknown; t?: unknown; open?: unknown; close?: unknown };
  try {
    c = JSON.parse(line);
  } catch {
    return HOLD;
  }
  if (c === null || typeof c !== 'object') return HOLD;
  const { asset, t, open, close } = c;
  if (
    typeof asset !== 'string' ||
    !Number.isSafeInteger(t) ||
    typeof open !== 'string' ||
    typeof close !== 'string' ||
    !/^[0-9]{1,20}$/.test(open) ||
    !/^[0-9]{1,20}$/.test(close)
  ) {
    return HOLD;
  }
  const tt = t as number;
  if (t0 === null) t0 = tt;
  const k = Math.round((tt - t0) / STEP_MS);
  const v = view(asset as string);
  const o = BigInt(open);
  const cl = BigInt(close);
  // Settle the order decided on this asset's previous line: it filled at
  // this candle's open when this is the very next step, else it was rejected.
  if (v.pending !== null) {
    if (tt === v.pending.t + STEP_MS) {
      const spend = v.pending.spend;
      const q = ((spend * 9970n) / 10000n) * PBTC / o;
      if (q > 0n) {
        btc -= spend;
        v.qty += q;
      }
    }
    v.pending = null;
  }
  v.latestClose = cl;
  v.closes[k] = cl;
  // The dip test uses closes through the previous step (K = k - 1): the other
  // assets' closes for this step have not all arrived yet.
  const K = k - 1;
  if (K - LOOKBACK < 0) return HOLD;
  const now = v.closes[K];
  const then = v.closes[K - LOOKBACK];
  if (now === undefined || then === undefined) return HOLD;
  if (v.qty > 0n) return HOLD; // already holding this asset: never add, never sell
  if (now * DIP_DEN >= then * DIP_NUM) return HOLD; // not a -2% dip over 12h
  const e = totalHoldings();
  const spend = (e * BigInt(BUY_PCT)) / 100n;
  if (spend > btc - waitingBuys()) return HOLD; // the replay would reject it
  v.pending = { side: 'buy', spend, t: tt };
  return { action: 'buy', pct: BUY_PCT };
}

for await (const line of stdinLines()) {
  if (!process.stdout.write(`${JSON.stringify(decide(line))}\n`)) await new Promise<void>((resolve) => process.stdout.once('drain', resolve));
}
