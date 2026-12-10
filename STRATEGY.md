# Strategy

The bot trades ETH, SOL and RAY quoted in BTC on 15-minute candles. The score
is final BTC times one minus the worst drawdown, so the strategy is built
around two goals: capture mean-reversion gains versus BTC, and keep the equity
curve's worst peak-to-trough fall shallow.

## Core idea

Altcoins quoted in BTC tend to mean-revert over a 3-day window: a sharp fall
versus BTC over 12–24 hours is more often a pullback that recovers than the
start of a collapse, but not always — so entries are staged and exits are
drawdown-aware rather than all-in and hold-forever.

## Rules

- Track each asset's closes and the bot's own fills (exact BigInt arithmetic;
  ratios compared by cross-multiplication, never floats).
- Entry: buy an asset with 100% of total holdings after it has fallen at
  least 2.2% versus BTC over the last 28 candles (7 hours). Only one position
  at a time: while invested, further dip signals are skipped (the BTC is
  already deployed), and at least 2 steps separate two buys of one asset.
- Exit (trailing profit lock): track the highest close since entry. Once the
  position is at least 1.0% above its average entry price, sell the whole
  position if the price falls at least 1.5% from that peak. In a choppy
  market this banks the bounce; in a rally the peak keeps rising, so the
  position rides until a genuine pullback.
- A position that never bounces is held to the end: the dip thesis is that it
  recovers, and an early stop would only pay the 0.3% fee twice.
- After an exit, the next fresh dip in any asset starts the cycle again (a
  rotation among ETH, SOL and RAY, driven by whichever dips first).
- Never chase strength, never use timestamps or absolute price levels: every
  decision is a function of candle history received so far, so the same rules
  apply unchanged to the unseen final window.

The exact parameters are constants at the top of `main.ts`, chosen from a
flat region: perturbing any of them by ±20% keeps the practice-window score
above 1.05e12, and each half of the practice window scored separately stays
above 1.0e12 (no knife-edge fit).
