/* ============================================================
   FX BOT LAB — Motor de Backtesting (EURUSD H1)
   Estrategias: NY_WICK, FVG_PULLBACK, GRID, T3_RF
   ============================================================ */

const Engine = (() => {

  // ---------- Datos ----------
  let DATA = null; // {ts[], o[], h[], l[], c[]} en precios float

  async function loadData(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('No se pudieron cargar los datos históricos');
    const raw = await res.json();
    const n = raw.dt.length;
    const ts = new Array(n), o = new Array(n), h = new Array(n), l = new Array(n), c = new Array(n);
    let t = 0;
    const P = raw.point;
    for (let i = 0; i < n; i++) {
      t = i === 0 ? raw.start : t + raw.dt[i];
      ts[i] = t;
      o[i] = raw.o[i] / P; h[i] = raw.h[i] / P; l[i] = raw.l[i] / P; c[i] = raw.c[i] / P;
    }
    DATA = { ts, o, h, l, c, n, pair: raw.pair };
    return DATA;
  }

  function getData() { return DATA; }

  // ---------- Zona horaria New York (DST EEUU) ----------
  // 2do domingo de marzo -> 1er domingo de noviembre = EDT (UTC-4), resto EST (UTC-5)
  function nthSundayUTC(year, month, nth) {
    const first = new Date(Date.UTC(year, month, 1));
    const dow = first.getUTCDay();
    const day = 1 + ((7 - dow) % 7) + (nth - 1) * 7;
    return Date.UTC(year, month, day, 0, 0, 0) / 1000;
  }
  const dstCache = {};
  function nyOffsetHours(unixSec) {
    const year = new Date(unixSec * 1000).getUTCFullYear();
    if (!dstCache[year]) {
      // Cambios ocurren a las 2am local: aprox 07:00 UTC (inicio) y 06:00 UTC (fin)
      dstCache[year] = {
        start: nthSundayUTC(year, 2, 2) + 7 * 3600,
        end: nthSundayUTC(year, 10, 1) + 6 * 3600
      };
    }
    const { start, end } = dstCache[year];
    return (unixSec >= start && unixSec < end) ? -4 : -5;
  }
  function nyParts(unixSec) {
    const off = nyOffsetHours(unixSec);
    const d = new Date((unixSec + off * 3600) * 1000);
    return {
      hour: d.getUTCHours(),
      dow: d.getUTCDay(),
      dateKey: d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(),
      off
    };
  }

  function fmtDate(unixSec) {
    const d = new Date(unixSec * 1000);
    const p = (x) => String(x).padStart(2, '0');
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
  }

  // ---------- Indicadores ----------
  function emaSeries(src, len) {
    const out = new Array(src.length).fill(NaN);
    const k = 2 / (len + 1);
    let e = src[0];
    for (let i = 0; i < src.length; i++) {
      e = i === 0 ? src[0] : src[i] * k + e * (1 - k);
      out[i] = e;
    }
    return out;
  }

  function t3Series(src, len, vf) {
    // T3 de Tillson: 6 EMAs encadenadas
    const e1 = emaSeries(src, len);
    const e2 = emaSeries(e1, len);
    const e3 = emaSeries(e2, len);
    const e4 = emaSeries(e3, len);
    const e5 = emaSeries(e4, len);
    const e6 = emaSeries(e5, len);
    const c1 = -vf * vf * vf;
    const c2 = 3 * vf * vf + 3 * vf * vf * vf;
    const c3 = -6 * vf * vf - 3 * vf - 3 * vf * vf * vf;
    const c4 = 1 + 3 * vf + vf * vf * vf + 3 * vf * vf;
    const out = new Array(src.length);
    for (let i = 0; i < src.length; i++) out[i] = c1 * e6[i] + c2 * e5[i] + c3 * e4[i] + c4 * e3[i];
    return out;
  }

  function rangeFilterSeries(close, period, mult) {
    // Range Filter (Donovan Wall, versión simplificada)
    const n = close.length;
    const absDiff = new Array(n).fill(0);
    for (let i = 1; i < n; i++) absDiff[i] = Math.abs(close[i] - close[i - 1]);
    const avr = emaSeries(absDiff, period);
    const smr = emaSeries(avr, period * 2 - 1).map(v => v * mult);
    const filt = new Array(n); const dir = new Array(n).fill(0);
    filt[0] = close[0];
    for (let i = 1; i < n; i++) {
      const r = smr[i];
      let f = filt[i - 1];
      if (close[i] > f) { f = (close[i] - r < f) ? f : close[i] - r; }
      else { f = (close[i] + r > f) ? f : close[i] + r; }
      filt[i] = f;
      dir[i] = f > filt[i - 1] ? 1 : f < filt[i - 1] ? -1 : dir[i - 1];
    }
    return { filt, dir };
  }

  function atrSeries(h, l, c, len) {
    const n = c.length;
    const tr = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      tr[i] = i === 0 ? h[i] - l[i] : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    }
    // RMA (Wilder)
    const out = new Array(n).fill(NaN);
    let a = tr[0];
    for (let i = 0; i < n; i++) {
      a = i === 0 ? tr[0] : (a * (len - 1) + tr[i]) / len;
      out[i] = a;
    }
    return out;
  }

  // ---------- Simulador de posición ----------
  const PIP = 0.0001;
  const PIP_VALUE_PER_LOT = 10; // USD por pip por lote estándar EURUSD

  function makeAccount(initialBalance) {
    return { balance: initialBalance, equityCurve: [], trades: [], peak: initialBalance, maxDD: 0 };
  }

  function closeTrade(acc, pos, exitPrice, exitTs, reason) {
    const dirMult = pos.dir === 'buy' ? 1 : -1;
    const pips = (exitPrice - pos.entry) * dirMult / PIP;
    const pnl = pips * PIP_VALUE_PER_LOT * pos.lots;
    acc.balance += pnl;
    acc.peak = Math.max(acc.peak, acc.balance);
    acc.maxDD = Math.max(acc.maxDD, (acc.peak - acc.balance) / acc.peak);
    acc.trades.push({
      dir: pos.dir, entryTs: pos.entryTs, exitTs, entry: pos.entry, exit: exitPrice,
      sl: pos.sl, tp: pos.tp, lots: pos.lots, pips: pips, pnl, reason, balance: acc.balance
    });
    acc.equityCurve.push({ t: exitTs, v: acc.balance });
  }

  // Gestiona SL/TP dentro de una vela H1. Convención conservadora: si SL y TP
  // caben en la misma vela, se asume que se ejecuta primero el SL.
  function checkExit(pos, hi, lo) {
    if (pos.dir === 'buy') {
      if (pos.sl != null && lo <= pos.sl) return { price: pos.sl, reason: 'SL' };
      if (pos.tp != null && hi >= pos.tp) return { price: pos.tp, reason: 'TP' };
    } else {
      if (pos.sl != null && hi >= pos.sl) return { price: pos.sl, reason: 'SL' };
      if (pos.tp != null && lo <= pos.tp) return { price: pos.tp, reason: 'TP' };
    }
    return null;
  }

  function lotsForRisk(balance, riskPct, slPips, fixedLots) {
    if (fixedLots > 0) return fixedLots;
    const riskUsd = balance * riskPct / 100;
    const lots = riskUsd / (Math.max(slPips, 1) * PIP_VALUE_PER_LOT);
    return Math.max(0.01, Math.round(lots * 100) / 100);
  }

  // ---------- Rango de fechas ----------
  function rangeIndexes(from, to) {
    const { ts, n } = DATA;
    const t0 = Date.UTC(...from.split('-').map((x, i) => i === 1 ? +x - 1 : +x)) / 1000;
    const t1 = Date.UTC(...to.split('-').map((x, i) => i === 1 ? +x - 1 : +x)) / 1000 + 86399;
    let i0 = 0, i1 = n - 1;
    while (i0 < n && ts[i0] < t0) i0++;
    while (i1 > 0 && ts[i1] > t1) i1--;
    return [i0, i1];
  }

  /* ============================================================
     ESTRATEGIA 1: NY_WICK — Sesión New York vela 4H
     ============================================================ */
  function runNYWick(p) {
    const { ts, o, h, l, c } = DATA;
    const [i0, i1] = rangeIndexes(p.from, p.to);
    const acc = makeAccount(p.initialBalance);
    const spread = p.spreadPips * PIP;
    let pos = null;
    let lastTradeDay = -1;

    // Construir velas 4H ancladas a la hora NY de sesión: [H-4, H) previa y [H, H+4) señal
    // Iteramos H1; cuando una vela H1 cierra completando la vela señal (hora NY == H+3), evaluamos.
    const H = p.sessionHourNY;

    function build4H(iEnd, startHourNY) {
      // agrega las velas H1 cuya hora NY ∈ [startHourNY, startHourNY+4) del mismo día
      let hi = -Infinity, lo = Infinity, op = null, cl = null, count = 0;
      for (let j = iEnd; j >= Math.max(0, iEnd - 8); j--) {
        const np = nyParts(ts[j]);
        if (np.hour >= startHourNY && np.hour < startHourNY + 4) {
          hi = Math.max(hi, h[j]); lo = Math.min(lo, l[j]);
          cl = cl === null ? c[j] : cl; // j desciende: el primero encontrado es el cierre
          op = o[j]; count++;
        } else if (count > 0) break;
      }
      return count > 0 ? { o: op, h: hi, l: lo, c: cl, count } : null;
    }

    for (let i = i0; i <= i1; i++) {
      const hi = h[i], lo = l[i];

      // 1) gestionar posición abierta
      if (pos) {
        const ex = checkExit(pos, hi, lo);
        if (ex) { closeTrade(acc, pos, ex.price, ts[i], ex.reason); pos = null; }
        else if (p.maxHoursInTrade > 0 && (ts[i] - pos.entryTs) / 3600 >= p.maxHoursInTrade) {
          closeTrade(acc, pos, c[i], ts[i], 'TIME'); pos = null;
        }
      }

      // 2) señal: la vela H1 actual es la última de la vela 4H señal (hora NY == H+3)
      const np = nyParts(ts[i]);
      if (np.dow === 0 || np.dow === 6) continue;
      if (np.hour !== H + 3) continue;
      if (pos && !p.allowMultiple) continue;
      if (p.oneTradePerDay && np.dateKey === lastTradeDay) continue;

      const sig = build4H(i, H);
      // vela previa 4H [H-4, H)
      let iPrevEnd = i - 1;
      while (iPrevEnd >= 0 && !(nyParts(ts[iPrevEnd]).hour < H)) iPrevEnd--;
      const prev = iPrevEnd >= 0 ? build4H(iPrevEnd, H - 4) : null;
      if (!sig || !prev || sig.count < 2 || prev.count < 2) continue;

      const body = Math.abs(sig.c - sig.o);
      const lowerWick = Math.min(sig.o, sig.c) - sig.l;
      const upperWick = sig.h - Math.max(sig.o, sig.c);
      const minWick = p.minWickPips * PIP;

      let dir = null;
      if ((p.direction === 'both' || p.direction === 'sell')) {
        // Mecha por debajo del low de la vela anterior; cierre de vuelta por encima
        const sweep = !p.requireSweep || (sig.l < prev.l && sig.c > prev.l);
        if (sweep && lowerWick >= minWick && (!p.requireSweep || sig.l < prev.l)) {
          if (p.requireSweep ? true : (lowerWick > body * p.wickBodyRatio)) dir = 'sell';
        }
      }
      if (!dir && (p.direction === 'both' || p.direction === 'buy')) {
        const sweep = !p.requireSweep || (sig.h > prev.h && sig.c < prev.h);
        if (sweep && upperWick >= minWick && (!p.requireSweep || sig.h > prev.h)) {
          if (p.requireSweep ? true : (upperWick > body * p.wickBodyRatio)) dir = 'buy';
        }
      }
      if (!dir) continue;

      // 3) construir orden — entrada al cierre de la vela señal
      const entry = dir === 'buy' ? c[i] + spread : c[i];
      let tp, sl;
      if (dir === 'sell') {
        tp = p.tpMode === 'candleLow' ? sig.l + spread : null;
        if (p.slMode === 'extreme') {
          sl = sig.h + p.bufferPips * PIP + spread;
          if (tp === null) tp = entry - (sl - entry) * p.rr;
        } else { // fixedRR: SL derivado del TP para respetar RR
          if (tp === null) tp = entry - p.fallbackTpPips * PIP;
          sl = entry + (entry - tp) / p.rr;
        }
        if (tp >= entry) continue; // TP inválido (mecha demasiado corta)
      } else {
        tp = p.tpMode === 'candleLow' ? sig.h - spread : null;
        if (p.slMode === 'extreme') {
          sl = sig.l - p.bufferPips * PIP;
          if (tp === null) tp = entry + (entry - sl) * p.rr;
        } else {
          if (tp === null) tp = entry + p.fallbackTpPips * PIP;
          sl = entry - (tp - entry) / p.rr;
        }
        if (tp <= entry) continue;
      }
      const slPips = Math.abs(sl - entry) / PIP;
      if (slPips < 2 || slPips > p.maxSlPips) continue;
      const lots = lotsForRisk(acc.balance, p.riskPct, slPips, p.fixedLots);
      pos = { dir, entry, sl, tp, lots, entryTs: ts[i] };
      lastTradeDay = np.dateKey;
    }
    if (pos) closeTrade(acc, pos, c[i1], ts[i1], 'END');
    return finalize(acc, p);
  }

  /* ============================================================
     ESTRATEGIA 2: FVG_PULLBACK — FVG + tendencia (adaptada a H1)
     ============================================================ */
  function runFVG(p) {
    const { ts, o, h, l, c } = DATA;
    const [i0, i1] = rangeIndexes(p.from, p.to);
    const acc = makeAccount(p.initialBalance);
    const spread = p.spreadPips * PIP;
    const emaF = emaSeries(c, p.emaFast);
    const emaS = emaSeries(c, p.emaSlow);
    let pos = null, pending = null;
    let lastTradeDay = -1;

    for (let i = Math.max(i0, p.emaSlow + 3); i <= i1; i++) {
      const np = nyParts(ts[i]);

      if (pos) {
        const ex = checkExit(pos, h[i], l[i]);
        if (ex) { closeTrade(acc, pos, ex.price, ts[i], ex.reason); pos = null; }
        else if (p.maxHoursInTrade > 0 && (ts[i] - pos.entryTs) / 3600 >= p.maxHoursInTrade) {
          closeTrade(acc, pos, c[i], ts[i], 'TIME'); pos = null;
        }
      }

      // ejecutar orden límite pendiente
      if (pending && !pos) {
        if (ts[i] - pending.createdTs > p.orderTtlHours * 3600) pending = null;
        else if (pending.dir === 'buy' && l[i] <= pending.price) {
          const entry = pending.price + spread;
          const sl = pending.sl, tp = entry + (entry - sl) * p.rr;
          const slPips = Math.abs(entry - sl) / PIP;
          if (slPips >= 2 && slPips <= p.maxSlPips) {
            pos = { dir: 'buy', entry, sl, tp, lots: lotsForRisk(acc.balance, p.riskPct, slPips, p.fixedLots), entryTs: ts[i] };
            lastTradeDay = np.dateKey;
          }
          pending = null;
          // comprobar salida en la misma vela
          if (pos) { const ex = checkExit(pos, h[i], l[i]); if (ex) { closeTrade(acc, pos, ex.price, ts[i], ex.reason); pos = null; } }
        } else if (pending.dir === 'sell' && h[i] >= pending.price) {
          const entry = pending.price;
          const sl = pending.sl, tp = entry - (sl - entry) * p.rr;
          const slPips = Math.abs(sl - entry) / PIP;
          if (slPips >= 2 && slPips <= p.maxSlPips) {
            pos = { dir: 'sell', entry, sl, tp, lots: lotsForRisk(acc.balance, p.riskPct, slPips, p.fixedLots), entryTs: ts[i] };
            lastTradeDay = np.dateKey;
          }
          pending = null;
          if (pos) { const ex = checkExit(pos, h[i], l[i]); if (ex) { closeTrade(acc, pos, ex.price, ts[i], ex.reason); pos = null; } }
        }
      }

      // detectar nueva señal FVG dentro de la ventana horaria
      if (pos || pending) continue;
      if (np.dow === 0 || np.dow === 6) continue;
      if (p.useSessionFilter && (np.hour < p.sessionStartNY || np.hour >= p.sessionEndNY)) continue;
      if (p.oneTradePerDay && np.dateKey === lastTradeDay) continue;

      const upTrend = emaF[i] > emaS[i] && c[i] > emaF[i];
      const dnTrend = emaF[i] < emaS[i] && c[i] < emaF[i];

      // FVG alcista: low[i] > high[i-2] (gap) → zona [high[i-2], low[i]]
      if (upTrend && (p.direction === 'both' || p.direction === 'buy')) {
        if (l[i] > h[i - 2] && (l[i] - h[i - 2]) >= p.minGapPips * PIP) {
          const zoneTop = l[i], zoneBottom = h[i - 2];
          pending = { dir: 'buy', price: zoneTop, sl: zoneBottom - p.bufferPips * PIP, createdTs: ts[i] };
        }
      } else if (dnTrend && (p.direction === 'both' || p.direction === 'sell')) {
        if (h[i] < l[i - 2] && (l[i - 2] - h[i]) >= p.minGapPips * PIP) {
          const zoneBottom = h[i], zoneTop = l[i - 2];
          pending = { dir: 'sell', price: zoneBottom, sl: zoneTop + p.bufferPips * PIP, createdTs: ts[i] };
        }
      }
    }
    if (pos) closeTrade(acc, pos, c[i1], ts[i1], 'END');
    return finalize(acc, p);
  }

  /* ============================================================
     ESTRATEGIA 3: GRID — Grid trading en rango
     ============================================================ */
  function runGrid(p) {
    const { ts, o, h, l, c } = DATA;
    const [i0, i1] = rangeIndexes(p.from, p.to);
    const acc = makeAccount(p.initialBalance);
    const nG = p.gridCount;
    const lo0 = p.gridLow, hi0 = p.gridHigh;
    const step = (hi0 - lo0) / nG;
    const lotPerGrid = Math.max(0.01, Math.round((p.investPerGrid / 1000) * 100) / 100); // aprox micro-lotes
    // niveles: lo0 + k*step
    const holdings = new Array(nG + 1).fill(false); // posición comprada en nivel k
    const entryPrices = new Array(nG + 1).fill(0);
    let gridProfit = 0, tradesCount = 0;

    for (let i = i0; i <= i1; i++) {
      // recorrido simple: usar low para compras, high para ventas
      for (let k = 0; k < nG; k++) {
        const buyLvl = lo0 + k * step;
        const sellLvl = buyLvl + step;
        if (!holdings[k] && l[i] <= buyLvl && c[i] < hi0) {
          holdings[k] = true; entryPrices[k] = buyLvl;
        }
        if (holdings[k] && h[i] >= sellLvl) {
          const pips = step / PIP;
          const pnl = pips * PIP_VALUE_PER_LOT * lotPerGrid - p.spreadPips * PIP_VALUE_PER_LOT * lotPerGrid;
          gridProfit += pnl; acc.balance += pnl; tradesCount++;
          acc.peak = Math.max(acc.peak, acc.balance);
          acc.trades.push({ dir: 'buy', entryTs: ts[i], exitTs: ts[i], entry: entryPrices[k], exit: sellLvl, sl: null, tp: sellLvl, lots: lotPerGrid, pips: pips - p.spreadPips, pnl, reason: 'GRID', balance: acc.balance });
          holdings[k] = false;
        }
      }
      // equity flotante para drawdown
      if (i % 24 === 0 || i === i1) {
        let float_ = 0;
        for (let k = 0; k < nG; k++) if (holdings[k]) float_ += (c[i] - entryPrices[k]) / PIP * PIP_VALUE_PER_LOT * lotPerGrid;
        const eq = acc.balance + float_;
        acc.peak = Math.max(acc.peak, eq);
        acc.maxDD = Math.max(acc.maxDD, (acc.peak - eq) / acc.peak);
        acc.equityCurve.push({ t: ts[i], v: eq });
      }
    }
    // cerrar posiciones abiertas al final
    let openCount = 0;
    for (let k = 0; k < nG; k++) if (holdings[k]) {
      const pnl = (c[i1] - entryPrices[k]) / PIP * PIP_VALUE_PER_LOT * lotPerGrid;
      acc.balance += pnl; openCount++;
      acc.trades.push({ dir: 'buy', entryTs: ts[i1], exitTs: ts[i1], entry: entryPrices[k], exit: c[i1], sl: null, tp: null, lots: lotPerGrid, pips: (c[i1] - entryPrices[k]) / PIP, pnl, reason: 'END', balance: acc.balance });
    }
    acc.equityCurve.push({ t: ts[i1], v: acc.balance });
    const r = finalize(acc, p);
    r.extra = { gridProfit: gridProfit, gridTrades: tradesCount, openAtEnd: openCount };
    return r;
  }

  /* ============================================================
     ESTRATEGIA 4: T3_RF — T3 + Range Filter + ATR
     ============================================================ */
  function runT3RF(p) {
    const { ts, o, h, l, c } = DATA;
    const [i0, i1] = rangeIndexes(p.from, p.to);
    const acc = makeAccount(p.initialBalance);
    const spread = p.spreadPips * PIP;
    const t3 = t3Series(c, p.t3Length, p.t3Factor);
    const { filt, dir: rfDir } = rangeFilterSeries(c, p.rfPeriod, p.rfMult);
    const atr = atrSeries(h, l, c, p.atrLength);
    let pos = null;

    const warm = Math.max(p.t3Length * 6, p.rfPeriod * 2, p.atrLength) + 5;
    for (let i = Math.max(i0, warm); i <= i1; i++) {
      if (pos) {
        const ex = checkExit(pos, h[i], l[i]);
        if (ex) { closeTrade(acc, pos, ex.price, ts[i], ex.reason); pos = null; }
      }
      const longSig = c[i] > t3[i] && c[i] > filt[i] && rfDir[i] === 1;
      const shortSig = c[i] < t3[i] && c[i] < filt[i] && rfDir[i] === -1;

      // cierre por reversión
      if (pos && p.closeOnReversal) {
        if ((pos.dir === 'buy' && shortSig) || (pos.dir === 'sell' && longSig)) {
          closeTrade(acc, pos, c[i], ts[i], 'REV'); pos = null;
        }
      }
      if (pos) continue;
      const np = nyParts(ts[i]);
      if (np.dow === 0 || np.dow === 6) continue;

      // entrada tipo "flip": señal recién formada
      const longPrev = c[i - 1] > t3[i - 1] && c[i - 1] > filt[i - 1] && rfDir[i - 1] === 1;
      const shortPrev = c[i - 1] < t3[i - 1] && c[i - 1] < filt[i - 1] && rfDir[i - 1] === -1;

      let d = null;
      if (longSig && !longPrev && (p.direction === 'both' || p.direction === 'buy')) d = 'buy';
      else if (shortSig && !shortPrev && (p.direction === 'both' || p.direction === 'sell')) d = 'sell';
      if (!d) continue;

      const slDist = atr[i] * p.atrMult;
      const entry = d === 'buy' ? c[i] + spread : c[i];
      const sl = d === 'buy' ? entry - slDist : entry + slDist;
      const tp = d === 'buy' ? entry + slDist * p.rr : entry - slDist * p.rr;
      const slPips = slDist / PIP;
      if (slPips < 2 || slPips > p.maxSlPips) continue;
      pos = { dir: d, entry, sl, tp, lots: lotsForRisk(acc.balance, p.riskPct, slPips, p.fixedLots), entryTs: ts[i] };
    }
    if (pos) closeTrade(acc, pos, c[i1], ts[i1], 'END');
    return finalize(acc, p);
  }

  // ---------- Métricas ----------
  function finalize(acc, p) {
    const t = acc.trades;
    const wins = t.filter(x => x.pnl > 0), losses = t.filter(x => x.pnl <= 0);
    const grossW = wins.reduce((s, x) => s + x.pnl, 0);
    const grossL = Math.abs(losses.reduce((s, x) => s + x.pnl, 0));
    const byYear = {};
    for (const tr of t) {
      const y = new Date(tr.exitTs * 1000).getUTCFullYear();
      if (!byYear[y]) byYear[y] = { trades: 0, wins: 0, pnl: 0 };
      byYear[y].trades++; if (tr.pnl > 0) byYear[y].wins++;
      byYear[y].pnl += tr.pnl;
    }
    // racha máxima de pérdidas
    let maxLossStreak = 0, cur = 0;
    for (const tr of t) { if (tr.pnl <= 0) { cur++; maxLossStreak = Math.max(maxLossStreak, cur); } else cur = 0; }
    return {
      params: p,
      initialBalance: p.initialBalance,
      finalBalance: acc.balance,
      netProfit: acc.balance - p.initialBalance,
      netProfitPct: (acc.balance / p.initialBalance - 1) * 100,
      totalTrades: t.length,
      wins: wins.length,
      losses: losses.length,
      winRate: t.length ? wins.length / t.length * 100 : 0,
      profitFactor: grossL > 0 ? grossW / grossL : (grossW > 0 ? Infinity : 0),
      maxDrawdownPct: acc.maxDD * 100,
      avgWin: wins.length ? grossW / wins.length : 0,
      avgLoss: losses.length ? grossL / losses.length : 0,
      expectancy: t.length ? (acc.balance - p.initialBalance) / t.length : 0,
      maxLossStreak,
      byYear,
      equityCurve: acc.equityCurve,
      trades: t
    };
  }

  function run(strategy, params) {
    if (!DATA) throw new Error('Datos no cargados');
    switch (strategy) {
      case 'NY_WICK': return runNYWick(params);
      case 'FVG_PULLBACK': return runFVG(params);
      case 'GRID': return runGrid(params);
      case 'T3_RF': return runT3RF(params);
      default: throw new Error('Estrategia desconocida');
    }
  }

  return { loadData, getData, run, fmtDate, nyParts };
})();
