# BTC Ledger — Entry 3

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/koejanvok-oss/btc-ledger-20261204-e2/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/koejanvok-oss/btc-ledger-20261204-e2/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

Trading bot for the make.fun BTC Ledger bounty (`u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4`).

The bot trades ETH, SOL and RAY against BTC on 15-minute candles. It starts with
1 BTC of paper money, pays a 0.3% fee per trade, and is scored on final BTC
times one minus its worst drawdown.

Strategy in one line: staged dip-buying versus BTC with drawdown-aware exits —
see `STRATEGY.md` for the full description.

Run: `node main.ts` (Node 22.18+). It speaks the agent-fun/btc-ledger/v1 line
protocol on stdin/stdout: one JSON candle in, one JSON decision out.

[![make.fun](https://make.fun/badge.svg)](https://make.fun/c/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
