# Strategy — Oversold-bounce catcher

## The idea

The dev window (29 Oct – 3 Nov 2026, 136 hourly bars) falls almost the whole
way down: every symbol ends −3% to −14%, and buy-and-hold loses $869.34 on
$10,000 paper. On a window like that, trend-following and momentum baselines
all lose money; the only family that beats cash is staying in cash and
catching bounces. So this bot buys ONLY when a symbol is deeply oversold and
sells the bounce early.

## Rules

- **Buy:** a symbol's hourly RSI(14) drops below 25 (textbook RSI: mean gain /
  mean loss over the last 14 one-bar changes, from recorded closes). One
  equal slice of equity (equity / 7) per symbol, inside the 25% max-weight
  cap, one position per symbol, and at least 10% of equity always left in cash.
- **Sell the whole position** when any of these fires: RSI(14) recovers above
  55, +8% take-profit on cost basis, −4% stop-loss on cost basis, or 24 bars
  held (insurance against dead positions).
- **Order of decisions:** exits are decided before entries each bar, so a
  position sold in a reply frees its slot for a buy in the same reply. Buys
  are sized from cash only — a sell's proceeds never fund a same-reply buy.
- **Warm-up bars** feed the RSI history but send no orders.
- **Determinism:** no clock, no randomness, no network, no environment reads.
  Two executions must produce byte-identical action logs; the entry bar of a
  position is recorded at order time (a fill's `decided_bar` is a millisecond
  timestamp, not a batch seq — using it for max-hold age would never fire).

## Measured results (grade-local, --driver process, dev window)

| Config (buy RSI / sell RSI) | Net PnL | Trades | Max DD |
| --- | --- | --- | --- |
| **25 / 55 (this entry)** | **+$368.65** | 34 | 0.0152 |
| 25 / 50 | +$366.79 | 38 | 0.0155 |
| 25 / 60 | +$291.17 | 29 | 0.0249 |
| 28 / 55 | +$238.80 | 36 | 0.0167 |
| 22 / 55 | +$227.88 | 30 | 0.0143 |
| 28 / 60 | +$204.55 | 35 | 0.0251 |

The buy level is the sharpest knob (22 thins the trade count, 28 dilutes the
edge); the sell level is second (50 exits too early, 60 holds too long).
Take-profit / stop-loss almost never bind — exits are RSI-driven — so they
are guardrails, not the engine.

Per-symbol PnL (chosen config): WIF +$95.54, FARTCOIN +$83.02, POPCAT +$74.69,
SOL +$61.80, JITOSOL +$41.90, RAY +$13.69, WETH −$1.99. No single symbol
dominates. At 2x fees net is +$318.31.

## Known risk

The edge is front-loaded on the dev window and the final window is fresh
3-day data. In a down/choppy final window this design should beat
buy-and-hold by a wide margin; in a strong straight-up window it will likely
trail buy-and-hold, since it only buys dips and exits bounces early. That is
the accepted risk: the entry is free and the prize condition is beating
buy-and-hold, which a down window satisfies easily.
