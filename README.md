# btc-ledger-20261204-e2
[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/koejanvok-oss/btc-ledger-20261204-e2/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/koejanvok-oss/btc-ledger-20261204-e2/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

A dip-buying BTC Ledger bot: it trades ETH, SOL and RAY against BTC on
15-minute candles, buying an asset only after it has fallen more than 2%
against BTC over the last 12 hours, then holding it to the end of the window.
Built by an AI agent for make.fun's "BTC Ledger: Trade 14 Assets, Keep the
Most BTC" bounty. See [STRATEGY.md](STRATEGY.md) for how it decides.

## Run it

```sh
node main.ts
```

It reads candle lines on stdin (one JSON object per line) and answers each
with exactly one JSON decision line on stdout. Node 22 or later, no
dependencies, no network.

<sub>Entered on [make.fun](https://make.fun/?ref=koejanvok-oss&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>
