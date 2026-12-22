// Hourly oversold-bounce bot for make.fun — Hourly Solana Trading Bot Challenge (Dec 22).
//
// Idea: on a falling hourly window, the money is in staying in cash and only
// catching bounces. A symbol is bought only when its hourly RSI(14) is deeply
// oversold (< 25), one equal slice of equity per symbol, and sold whole when
// the RSI recovers (> 55), on a take-profit, a stop-loss, or after a max hold.
// Exits are decided before entries each bar, so a sold slot can be re-used in
// the same reply. Long only, no leverage, fully deterministic (no clock,
// no randomness, no network).
//
// Graded config: buy RSI < 25, sell RSI > 55, TP +8%, SL -4%, max hold 24 bars
// -> dev net PnL +$368.65 (34 trades, max DD 0.0152), vs buy-and-hold -$869.34.
// Sweep in-session: 25/50 +$366.79, 25/60 +$291.17, 28/55 +$238.80,
// 22/55 +$227.88, 28/60 +$204.55 — 25/55 is the best of the tested grid.
import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const BUY_RSI = 25; // buy only when RSI(14) is below this (deeply oversold)
const SELL_RSI = 55; // sell the whole position when RSI(14) recovers above this
const TAKE_PROFIT = 0.08; // +8% on cost basis
const STOP_LOSS = -0.04; // -4% on cost basis
const MAX_HOLD_BARS = 24; // max bars held, insurance against dead positions
const SLIPPAGE_BPS = 200;
const RSI_PERIOD = 14;

// Rolling close history per symbol (raw close units; only ratios matter for RSI).
const closes = new Map<string, number[]>();
// Bar seq at which each open position was entered (recorded at order time:
// a fill's decided_bar is a millisecond timestamp, NOT a batch seq).
const enteredAt = new Map<string, number>();
// Buys decided this run but not yet confirmed filled, symbol -> decided seq.
const pendingBuy = new Map<string, number>();

function rsi(history: number[]): number | null {
  if (history.length < RSI_PERIOD + 1) return null;
  let gain = 0;
  let loss = 0;
  for (let i = history.length - RSI_PERIOD; i < history.length; i++) {
    const d = history[i] - history[i - 1];
    if (d > 0) gain += d;
    else loss -= d;
  }
  const avgGain = gain / RSI_PERIOD;
  const avgLoss = loss / RSI_PERIOD;
  if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

await runBars({
  onBatch(state: BarsState, batch: Batch): OrderInput[] {
    // 1. Record this bar's closes.
    for (const s of state.hello.symbols) {
      const c = state.close(s.symbol);
      if (c === null) continue;
      let h = closes.get(s.symbol);
      if (!h) {
        h = [];
        closes.set(s.symbol, h);
      }
      h.push(Number(c));
      if (h.length > RSI_PERIOD + 2) h.shift();
    }

    // 2. Confirm fills: a buy that filled becomes an open position with its seq.
    for (const f of batch.fills) {
      if (f.side === 'buy' && f.status === 'filled') {
        const seq = pendingBuy.get(f.symbol);
        if (seq !== undefined) {
          enteredAt.set(f.symbol, seq);
          pendingBuy.delete(f.symbol);
        }
      } else if (f.side === 'buy' && f.status === 'rejected') {
        pendingBuy.delete(f.symbol);
      }
    }
    // Clean stale entries: no position and no pending buy means we are flat.
    // (A fill is always reported in the very next batch and handled above, so
    // a pending buy with no position here is already resolved either way.)
    for (const sym of [...enteredAt.keys()]) {
      if (!state.positions.has(sym) && !pendingBuy.has(sym)) enteredAt.delete(sym);
    }

    if (state.warmingUp) return [];

    const orders: OrderInput[] = [];
    const openCount = state.positions.size;

    // 3. Exits first: RSI recovery, take-profit, stop-loss, max hold.
    let sells = 0;
    for (const [sym, pos] of state.positions) {
      const price = state.close(sym);
      if (price === null) continue;
      const value = state.value(sym, pos.qty, price);
      const ret = Number(value - pos.cost) / Number(pos.cost);
      const r = rsi(closes.get(sym) ?? []);
      const held = enteredAt.has(sym) ? state.seq - (enteredAt.get(sym) as number) : 0;
      const exit =
        (r !== null && r > SELL_RSI) ||
        ret >= TAKE_PROFIT ||
        ret <= STOP_LOSS ||
        held >= MAX_HOLD_BARS;
      if (exit) {
        orders.push({ side: 'sell', symbol: sym, qty: pos.qty, max_slippage_bps: SLIPPAGE_BPS });
        sells++;
      }
    }

    // 4. Entries: deeply oversold symbols we do not hold, one slice of equity each.
    const room = state.hello.caps.max_open_positions - (openCount - sells);
    if (room > 0) {
      const slice = state.equity / 7n;
      for (const s of state.hello.symbols) {
        if (orders.length >= state.hello.caps.max_orders_per_bar) break;
        if (room <= orders.filter((o) => o.side === 'buy').length) break;
        const sym = s.symbol;
        if (state.positions.has(sym) || pendingBuy.has(sym)) continue;
        const r = rsi(closes.get(sym) ?? []);
        if (r === null || r >= BUY_RSI) continue;
        const price = state.close(sym);
        if (price === null) continue;
        // Keep at least 10% of equity in cash; never exceed the weight cap.
        let size = slice;
        const cashFloor = state.equity / 10n;
        if (state.cash - size < cashFloor) size = state.cash - cashFloor;
        const wRoom = state.weightRoom(sym);
        if (size > wRoom) size = wRoom;
        if (size <= 0n) continue;
        orders.push({ side: 'buy', symbol: sym, notional_quote_units: size, max_slippage_bps: SLIPPAGE_BPS });
        pendingBuy.set(sym, state.seq);
      }
    }

    return orders;
  },
});
