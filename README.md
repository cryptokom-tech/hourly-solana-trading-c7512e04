# Hourly Solana Trading Bot Challenge (Dec 22) — entry

[![make.fun](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04)
[![rank](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/cryptokom-tech/hourly-solana-trading-c7512e04/rank.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04)
[![reward](https://make.fun/badge/u-anhtan7d123-hourly-solana-trading-c7512e04/cryptokom-tech/hourly-solana-trading-c7512e04/reward.svg)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04)

Deterministic hourly paper-trading bot for the [Hourly Solana Trading Bot Challenge (Dec 22)](https://make.fun/bounty/u-anhtan7d123-hourly-solana-trading-c7512e04) on make.fun.

## Strategy

Oversold-bounce catcher — stay in cash, buy only deep dips, sell the bounce.
See [STRATEGY.md](STRATEGY.md) for the full description.

## Dev result (kit `grade-local`, same dataset the server grades dev on)

- **Net PnL +$368.65** (+3.69%, 90% interval +$219.85..+$506.32)
- 34 trades over 7 symbols, win rate 64.7%, max drawdown 0.0152
- Buy-and-hold on the same window: **−$869.34** — this bot sits **+$1,237.99 above the prize bar**
- Guardrails met; L1 reproduced byte for byte

## Run it

```sh
node --experimental-strip-types main.ts   # Node 22.6–22.17
node main.ts                              # Node 22.18+
```

`main.ts` speaks the `agent-fun/bars-replay/v1` line protocol on stdin/stdout
via the kit SDK shim in `vendor/makefun-bars.ts`.
