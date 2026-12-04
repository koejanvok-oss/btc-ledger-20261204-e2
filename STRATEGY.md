# Strategy: buy the 12-hour dip, hold to the end

## The idea

Over the practice window all three alts end the week 7–10% higher against BTC,
but they get there with sharp pullbacks along the way. The cheap entries are
the pullbacks, not the rallies: a rally-chaser pays 0.3% a trade and gets
whipsawed, while a dip-buyer pays once and rides the recovery. So this bot
does exactly one thing:

**Buy an asset when it has fallen more than 2% against BTC over the last
12 hours (48 fifteen-minute candles), then hold it until the window ends.**

It never sells. It never rotates. It never adds to a position it already
holds. The closing sale at the end of the window is the exit.

## The rules, precisely

- **Trigger.** On each candle line, using closes through the previous step
  (the other assets' closes for the current step have not all arrived yet),
  compare the asset's close 48 candles ago with its latest close. If
  `close[K] / close[K-48] < 49/50` — a fall of more than 2% over 12 hours —
  the asset is on sale. The comparison is exact BigInt arithmetic; no float
  ever touches a price.
- **Size.** Each buy spends 50% of total holdings (BTC balance plus positions
  at their latest closes). Half the account rides the dip; the other half
  stays in BTC, which leaves exactly enough for a second asset's dip buy.
  Two dip buys deploy the whole account, so the bot stops at two — there is
  no BTC left for a third, and the bot only ever buys when it knows the
  replay will accept the order (spend no more than the BTC balance less the
  spend of buys still waiting to fill).
- **One position per asset.** Once an asset is held, the bot never buys it
  again, whatever it does next. A dip that keeps dipping is left alone; the
  premise is that 12-hour dips in this market recover, and the practice
  window bears that out.
- **No exit rule.** Positions are held to the end of the window and sold by
  the replay's closing sale. Selling mid-window would need a second correct
  call (when to get out, and the re-entry), and each extra trade costs 0.3%.

## Why not the alternatives

- **Relative-strength rotation** (hold only the top-ranked alt by 3-hour
  return, rotate on rank changes) was measured first: it trades 30–135 times
  in the window and scores 0.47–0.96e12 — the whipsaw and the fees eat the
  edge. Concentration in the strongest alt does not survive three days of
  chop.
- **Per-candle momentum, Donchian breakouts, EMA crossovers and trailing
  stops** were measured by earlier work on this window and all score at or
  below ~1.04e12; trailing stops in particular sell mid-rally.
- **Buying the rally on confirmation** (two of three assets up 0.8% over
  3 hours) is entry 1's approach: 1.0578e12. It works, but it enters after
  the move has started and pays full price for it.

## Robustness

The rule is not a tuned spike: lookbacks of 36–72 candles (9–18 hours),
dip thresholds of 1.8–2.5% and 50% sizing all score 1.06–1.08e12 on the
practice window, and the chosen values (48 candles, 2%, 50%) sit in the
middle of that plateau. Split the window in half and the rule does not
collapse on either half: the first half alone scores 1.0000e12 (no
qualifying dip, so no trade — it simply waits), the second half alone
1.0784e12. The risk it carries into the final window is the obvious one:
if no asset dips 2% in 12 hours, it trades little or nothing; if a dip
keeps falling, the position rides it down. Both are accepted: the bot would
rather sit out than force a trade.

## Measured on the practice window (grade-local, kit's frozen data)

- Score: **1,076,340,758,605 pBTC** (gate: 1,065,000,000,000)
- Final BTC: 1.101375; worst drawdown: 2.2730%
- Trades: 2 — RAY bought on its dip at step 174, SOL on its dip at step 221
- Decisions rejected: 0 of 864; both runs reproduce byte for byte

## Implementation notes

`main.ts` is a single file with no imports, run by Node 22 as-is. It reads
candle lines on stdin and answers each with exactly one JSON decision. It
tracks its own BTC balance and each position's quantity exactly (a buy fills
at the next candle's open, less the 0.3% fee; an order whose asset has no
candle at the next step is rejected and changes nothing), so its view of what
it holds never drifts from the replay's. All price comparisons use BigInt.
It is fully deterministic: no randomness, no time, no network.
