/* ============================================================
   FX BOT LAB — Motor de Backtesting v2
   Símbolos: EURUSD, XAUUSD (ORO) · Estrategias: ORO_TOTAL,
   NY_WICK, FVG_PULLBACK, GRID, T3_RF
   ============================================================ */

const Engine = (() => {

  // ---------- Datos multi-símbolo ----------
  const STORE = {}; // symbol -> {ts,o,h,l,c,n,pip,pipValue}
  let CURRENT = null;

  const SYMBOL_META = {
    EURUSD: { pip: 0.0001, pipValue: 10, digits: 5, spreadDef: 1.0 },
    XAUUSD: { pip: 0.1, pipValue: 10, digits: 2, spreadDef: 2.5 }
  };

  async function loadData(symbol, url) {
    if (STORE[symbol]) { CURRENT = STORE[symbol]; return CURRENT; }
    const res = await fetch(url);
    if (!res.ok) throw new Error('No se pudieron cargar los datos de ' + symbol);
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
    const meta = SYMBOL_META[symbol] || SYMBOL_META.EURUSD;
    STORE[symbol] = { ts, o, h, l, c, n, pair: symbol, ...meta };
    CURRENT = STORE[symbol];
    return CURRENT;
  }

  function selectSymbol(symbol) {
    if (!STORE[symbol]) throw new Error('Datos de ' + symbol + ' no cargados');
    CURRENT = STORE[symbol];
    return CURRENT;
  }
  function getData(symbol) { return symbol ? STORE[symbol] : CURRENT; }

  // ---------- Zona horaria New York (DST EEUU) ----------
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
      hour: d.getUTCHours(), dow: d.getUTCDay(),
      day: d.getUTCDate(),
      dateKey: d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(),
      off
    };
  }

  // ---------- FILTRO DE NOTICIAS (autónomo, sin API) ----------
  // Bloquea las ventanas horarias donde se publican los datos de alto
  // impacto de EEUU, que mueven violentamente EURUSD y ORO:
  //  · 8:30 am NY -> NFP (1er viernes), CPI, PIB, ventas minoristas...
  //    (bloqueamos la hora 8 NY entera todos los días laborables)
  //  · 2:00 pm NY los miércoles -> decisiones de la Fed (FOMC)
  //  · 10:00 am NY -> ISM / confianza del consumidor (opcional agresivo)
  function isNewsWindow(unixSec, level) {
    // level: 0=off, 1=básico (8:30 y Fed), 2=estricto (además 10am y 1er viernes todo el día)
    if (!level) return false;
    const np = nyParts(unixSec);
    if (np.dow === 0 || np.dow === 6) return false;
    if (np.hour === 8) return true;                    // datos 8:30 NY
    if (np.dow === 3 && np.hour === 14) return true;   // FOMC 2pm miércoles
    if (level >= 2) {
      if (np.hour === 10) return true;                 // ISM 10am NY
      if (np.dow === 5 && np.day <= 7 && np.hour >= 8 && np.hour <= 10) return true; // NFP: 1er viernes mañana
    }
    return false;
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
    const e1 = emaSeries(src, len), e2 = emaSeries(e1, len), e3 = emaSeries(e2, len);
    const e4 = emaSeries(e3, len), e5 = emaSeries(e4, len), e6 = emaSeries(e5, len);
    const v2 = vf * vf, v3 = vf * vf * vf;
    const c1 = -v3, c2 = 3 * v2 + 3 * v3, c3 = -6 * v2 - 3 * vf - 3 * v3, c4 = 1 + 3 * vf + v3 + 3 * v2;
    const out = new Array(src.length);
    for (let i = 0; i < src.length; i++) out[i] = c1 * e6[i] + c2 * e5[i] + c3 * e4[i] + c4 * e3[i];
    return out;
  }
  function rangeFilterSeries(close, period, mult) {
    const n = close.length;
    const absDiff = new Array(n).fill(0);
    for (let i = 1; i < n; i++) absDiff[i] = Math.abs(close[i] - close[i - 1]);
    const avr = emaSeries(absDiff, period);
    const smr = emaSeries(avr, period * 2 - 1).map(v => v * mult);
    const filt = new Array(n); const dir = new Array(n).fill(0);
    filt[0] = close[0];
    for (let i = 1; i < n; i++) {
      const r = smr[i]; let f = filt[i - 1];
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
    for (let i = 0; i < n; i++)
      tr[i] = i === 0 ? h[i] - l[i] : Math.max(h[i] - l[i], Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
    const out = new Array(n).fill(NaN);
    let a = tr[0];
    for (let i = 0; i < n; i++) { a = i === 0 ? tr[0] : (a * (len - 1) + tr[i]) / len; out[i] = a; }
    return out;
  }
  function rsiSeries(c, len) {
    const n = c.length;
    const out = new Array(n).fill(50);
    let g = 0, l_ = 0;
    for (let i = 1; i < n; i++) {
      const ch = c[i] - c[i - 1];
      const up = Math.max(ch, 0), dn = Math.max(-ch, 0);
      if (i <= len) { g += up; l_ += dn; if (i === len) { g /= len; l_ /= len; out[i] = 100 - 100 / (1 + (l_ === 0 ? 100 : g / l_)); } }
      else {
        g = (g * (len - 1) + up) / len;
        l_ = (l_ * (len - 1) + dn) / len;
        out[i] = 100 - 100 / (1 + (l_ === 0 ? 100 : g / l_));
      }
    }
    return out;
  }

  // ---------- Cuenta y trades ----------
  function makeAccount(initialBalance) {
    return { balance: initialBalance, equityCurve: [], trades: [], peak: initialBalance, maxDD: 0 };
  }
  function bookPnl(acc, pnl) {
    acc.balance += pnl;
    acc.peak = Math.max(acc.peak, acc.balance);
    acc.maxDD = Math.max(acc.maxDD, (acc.peak - acc.balance) / acc.peak);
  }
  function pushTrade(acc, tr) { acc.trades.push(tr); acc.equityCurve.push({ t: tr.exitTs, v: acc.balance }); }

  function lotsForRisk(D, balance, riskPct, slPips, fixedLots) {
    if (fixedLots > 0) return fixedLots;
    const riskUsd = balance * riskPct / 100;
    const lots = riskUsd / (Math.max(slPips, 1) * D.pipValue);
    return Math.max(0.01, Math.round(lots * 100) / 100);
  }

  function rangeIndexes(D, from, to) {
    const { ts, n } = D;
    const t0 = Date.UTC(...from.split('-').map((x, i) => i === 1 ? +x - 1 : +x)) / 1000;
    const t1 = Date.UTC(...to.split('-').map((x, i) => i === 1 ? +x - 1 : +x)) / 1000 + 86399;
    let i0 = 0, i1 = n - 1;
    while (i0 < n && ts[i0] < t0) i0++;
    while (i1 > 0 && ts[i1] > t1) i1--;
    return [i0, i1];
  }

  // Salida simple SL/TP (convención conservadora: SL primero)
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

  /* ============================================================
     ⭐ ESTRATEGIA ORO TOTAL
     Diseñada para MAXIMIZAR el % de acierto de forma honesta:
     1. Tendencia: EMA50 vs EMA200 + precio (solo opera a favor)
     2. Entrada: pullback a la EMA21 con vela de rechazo + RSI
     3. Sesión: solo Londres+NY (2:00–11:00 NY por defecto)
     4. NOTICIAS: no abre en ventanas de alto impacto de EEUU
     5. TP1 a 1R -> cierra 50% y mueve SL a breakeven (el "seguro")
     6. TP2 a 2R con el resto
     Resultado: muchos trades terminan en TP1+BE (ganancia pequeña
     asegurada), lo que eleva el % de acierto sin inflar el riesgo.
     ============================================================ */
  function runOroTotal(p) {
    const D = CURRENT;
    const { ts, o, h, l, c } = D;
    const PIP = D.pip;
    const [i0raw, i1] = rangeIndexes(D, p.from, p.to);
    const acc = makeAccount(p.initialBalance);
    const spread = p.spreadPips * PIP;

    const emaTrendF = emaSeries(c, p.emaTrendFast); // 50
    const emaTrendS = emaSeries(c, p.emaTrendSlow); // 200
    const emaPull = emaSeries(c, p.emaPullback);    // 21
    const atr = atrSeries(h, l, c, 14);
    const rsi = rsiSeries(c, 14);

    let pos = null; // {dir, entry, sl, tp1, tp2, lots, entryTs, phase, realized}
    let tradesToday = 0, curDay = -1;
    const i0 = Math.max(i0raw, p.emaTrendSlow + 5);

    for (let i = i0; i <= i1; i++) {
      const np = nyParts(ts[i]);
      if (np.dateKey !== curDay) { curDay = np.dateKey; tradesToday = 0; }

      // ---- gestionar posición (con parciales) ----
      if (pos) {
        const dirM = pos.dir === 'buy' ? 1 : -1;
        let closed = false;

        if (pos.phase === 1) {
          // fase 1: tamaño completo, SL inicial, objetivo TP1
          const hitSL = pos.dir === 'buy' ? l[i] <= pos.sl : h[i] >= pos.sl;
          const hitTP1 = pos.dir === 'buy' ? h[i] >= pos.tp1 : l[i] <= pos.tp1;
          if (hitSL) {
            const pips = (pos.sl - pos.entry) * dirM / PIP;
            const pnl = pips * D.pipValue * pos.lots;
            bookPnl(acc, pnl);
            pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.sl, sl: pos.sl, tp: pos.tp2, lots: pos.lots, pips, pnl, reason: 'SL', balance: acc.balance });
            pos = null; closed = true;
          } else if (hitTP1) {
            // cierra 50% en TP1 y mueve SL a breakeven
            const half = pos.lots * p.partialPct / 100;
            const pips1 = (pos.tp1 - pos.entry) * dirM / PIP;
            pos.realized = pips1 * D.pipValue * half;
            pos.lots -= half;
            pos.sl = pos.entry; // breakeven
            pos.phase = 2;
            // en la misma vela podría tocar TP2
            const hitTP2 = pos.dir === 'buy' ? h[i] >= pos.tp2 : l[i] <= pos.tp2;
            if (hitTP2) {
              const pips2 = (pos.tp2 - pos.entry) * dirM / PIP;
              const pnl = pos.realized + pips2 * D.pipValue * pos.lots;
              bookPnl(acc, pnl);
              pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.tp2, sl: pos.entry, tp: pos.tp2, lots: pos.lots, pips: pips1 * (p.partialPct / 100) + pips2 * (1 - p.partialPct / 100), pnl, reason: 'TP1+TP2', balance: acc.balance });
              pos = null; closed = true;
            }
          }
        } else if (pos.phase === 2) {
          const hitBE = pos.dir === 'buy' ? l[i] <= pos.sl : h[i] >= pos.sl;
          const hitTP2 = pos.dir === 'buy' ? h[i] >= pos.tp2 : l[i] <= pos.tp2;
          if (hitBE) {
            const pnl = pos.realized; // la mitad restante sale a breakeven
            bookPnl(acc, pnl);
            const pips1 = (pos.tp1 - pos.entry) * dirM / PIP;
            pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.entry, sl: pos.entry, tp: pos.tp2, lots: pos.lots, pips: pips1 * (p.partialPct / 100), pnl, reason: 'TP1+BE', balance: acc.balance });
            pos = null; closed = true;
          } else if (hitTP2) {
            const pips1 = (pos.tp1 - pos.entry) * dirM / PIP;
            const pips2 = (pos.tp2 - pos.entry) * dirM / PIP;
            const pnl = pos.realized + pips2 * D.pipValue * pos.lots;
            bookPnl(acc, pnl);
            pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.tp2, sl: pos.entry, tp: pos.tp2, lots: pos.lots, pips: pips1 * (p.partialPct / 100) + pips2 * (1 - p.partialPct / 100), pnl, reason: 'TP1+TP2', balance: acc.balance });
            pos = null; closed = true;
          }
        }
        if (!closed && pos && p.maxHoursInTrade > 0 && (ts[i] - pos.entryTs) / 3600 >= p.maxHoursInTrade) {
          const pips = (c[i] - pos.entry) * (pos.dir === 'buy' ? 1 : -1) / PIP;
          const pnl = (pos.realized || 0) + pips * D.pipValue * pos.lots;
          bookPnl(acc, pnl);
          pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: c[i], sl: pos.sl, tp: pos.tp2, lots: pos.lots, pips, pnl, reason: 'TIME', balance: acc.balance });
          pos = null;
        }
        if (pos) continue;
      }

      // ---- buscar nueva entrada ----
      if (np.dow === 0 || np.dow === 6) continue;
      if (np.hour < p.sessionStartNY || np.hour >= p.sessionEndNY) continue;
      if (tradesToday >= p.maxTradesPerDay) continue;
      if (p.newsFilter > 0 && isNewsWindow(ts[i], p.newsFilter)) continue;

      const upTrend = emaTrendF[i] > emaTrendS[i] && c[i] > emaTrendF[i];
      const dnTrend = emaTrendF[i] < emaTrendS[i] && c[i] < emaTrendF[i];
      const zone = atr[i] * p.pullbackZoneATR;

      let dir = null;
      if (upTrend && (p.direction === 'both' || p.direction === 'buy')) {
        // pullback: el low tocó la EMA21 (±zona) y la vela cierra alcista con rechazo
        const touched = l[i] <= emaPull[i] + zone && l[i] >= emaPull[i] - zone * 2;
        const rejection = c[i] > o[i] && (c[i] - l[i]) / Math.max(h[i] - l[i], PIP) >= p.rejectionPct / 100;
        if (touched && rejection && rsi[i] >= p.rsiBuyMin && c[i] > emaPull[i]) dir = 'buy';
      }
      if (!dir && dnTrend && (p.direction === 'both' || p.direction === 'sell')) {
        const touched = h[i] >= emaPull[i] - zone && h[i] <= emaPull[i] + zone * 2;
        const rejection = c[i] < o[i] && (h[i] - c[i]) / Math.max(h[i] - l[i], PIP) >= p.rejectionPct / 100;
        if (touched && rejection && rsi[i] <= p.rsiSellMax && c[i] < emaPull[i]) dir = 'sell';
      }
      if (!dir) continue;

      const slDist = Math.max(atr[i] * p.atrMultSL, PIP * 5);
      const entry = dir === 'buy' ? c[i] + spread : c[i];
      const sl = dir === 'buy' ? entry - slDist : entry + slDist;
      const tp1 = dir === 'buy' ? entry + slDist * p.tp1R : entry - slDist * p.tp1R;
      const tp2 = dir === 'buy' ? entry + slDist * p.tp2R : entry - slDist * p.tp2R;
      const slPips = slDist / PIP;
      if (slPips > p.maxSlPips) continue;
      const lots = lotsForRisk(D, acc.balance, p.riskPct, slPips, p.fixedLots);
      pos = { dir, entry, sl, tp1, tp2, lots, entryTs: ts[i], phase: 1, realized: 0 };
      tradesToday++;
    }
    if (pos) {
      const pips = (c[i1] - pos.entry) * (pos.dir === 'buy' ? 1 : -1) / CURRENT.pip;
      const pnl = (pos.realized || 0) + pips * CURRENT.pipValue * pos.lots;
      bookPnl(acc, pnl);
      pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i1], entry: pos.entry, exit: c[i1], sl: pos.sl, tp: pos.tp2, lots: pos.lots, pips, pnl, reason: 'END', balance: acc.balance });
    }
    return finalize(acc, p);
  }

  /* ============================================================
     ESTRATEGIA MEGA GANADORA (Portafolio ORO TOTAL + LONDRES)
     Ejecuta las DOS estrategias validadas simultáneamente sobre
     la misma cuenta (cada una con su propio riesgo), añadiendo
     capas de protección de nivel institucional:
       - Límite de pérdida diaria (circuit breaker): si el día va
         muy mal, deja de operar hasta mañana.
       - Freno de racha: tras N pérdidas seguidas reduce el riesgo
         a la mitad hasta volver a ganar.
     La diversificación entre dos ventajas de baja correlación
     (pullback de tendencia + ruptura de apertura) suaviza la
     curva y reduce el drawdown del conjunto.
     ============================================================ */
  function runMega(p) {
    const D = CURRENT;
    const { ts, o, h, l, c } = D;
    const PIP = D.pip;
    const [i0raw, i1] = rangeIndexes(D, p.from, p.to);
    const acc = makeAccount(p.initialBalance);
    const spread = p.spreadPips * PIP;

    // --- sub-parámetros validados (sobreescribibles) ---
    const O = {
      emaTrendFast: p.oroEmaTrendFast ?? 50, emaTrendSlow: p.oroEmaTrendSlow ?? 200,
      emaPullback: p.oroEmaPullback ?? 21, zone: p.oroPullbackZoneATR ?? 0.5,
      rejection: p.oroRejectionPct ?? 50, rsiBuy: p.oroRsiBuyMin ?? 55, rsiSell: p.oroRsiSellMax ?? 45,
      atrMult: p.oroAtrMultSL ?? 2.5, tp1R: p.oroTp1R ?? 1, tp2R: p.oroTp2R ?? 3,
      partial: p.oroPartialPct ?? 50, sessStart: p.oroSessionStartNY ?? 2, sessEnd: p.oroSessionEndNY ?? 11,
      maxTrades: p.oroMaxTradesPerDay ?? 2, maxHours: p.oroMaxHours ?? 72, maxSlPips: 100000
    };
    const B = {
      rangeStart: p.lbRangeStartNY ?? 20, rangeEnd: p.lbRangeEndNY ?? 2, entryEnd: p.lbEntryEndNY ?? 9,
      minRange: p.lbMinRangeATR ?? 2, maxRange: p.lbMaxRangeATR ?? 10, buffer: p.lbBreakoutBufferATR ?? 0.25,
      slCap: p.lbSlAtrCap ?? 0, tp1R: p.lbTp1R ?? 1, tp2R: p.lbTp2R ?? 3,
      partial: p.lbPartialPct ?? 50, maxTrades: p.lbMaxTradesPerDay ?? 1, maxHours: p.lbMaxHours ?? 48, maxSlPips: 100000
    };
    const oroOn = p.oroEnabled === undefined ? true : !!+p.oroEnabled;
    const lbOn = p.lbEnabled === undefined ? true : !!+p.lbEnabled;
    const riskOro = p.oroRiskPct ?? 0.7;
    const riskLb = p.lbRiskPct ?? 0.7;
    const dailyLimit = p.dailyLossLimitPct ?? 3;   // % de pérdida diaria que frena el día (0 = off)
    const streakBrake = p.streakBrake ?? 3;        // pérdidas seguidas que activan riesgo mitad (0 = off)
    const newsLvl = p.newsFilter ?? 1;

    // --- indicadores ---
    const emaF = emaSeries(c, O.emaTrendFast);
    const emaS = emaSeries(c, O.emaTrendSlow);
    const emaP = emaSeries(c, O.emaPullback);
    const atr = atrSeries(h, l, c, 14);
    const rsi = rsiSeries(c, 14);

    let posA = null, posB = null;   // A = OroTotal, B = LondonBreakout
    let tradesA = 0, tradesB = 0, curDay = -1;
    let dayStartBalance = acc.balance;
    let dayHalted = false;
    let lossStreak = 0;
    let range = null;
    const i0 = Math.max(i0raw, O.emaTrendSlow + 5);

    const inAsianRange = (hour) => {
      if (B.rangeStart <= B.rangeEnd) return hour >= B.rangeStart && hour < B.rangeEnd;
      return hour >= B.rangeStart || hour < B.rangeEnd;
    };

    // gestor de posición en dos fases; devuelve pos actualizada o null si cerró
    function manage(pos, i, tag, maxHours) {
      const dirM = pos.dir === 'buy' ? 1 : -1;
      if (pos.phase === 1) {
        const hitSL = pos.dir === 'buy' ? l[i] <= pos.sl : h[i] >= pos.sl;
        const hitTP1 = pos.dir === 'buy' ? h[i] >= pos.tp1 : l[i] <= pos.tp1;
        if (hitSL) {
          const pips = (pos.sl - pos.entry) * dirM / PIP;
          const pnl = pips * D.pipValue * pos.lots;
          bookPnl(acc, pnl);
          pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.sl, sl: pos.sl, tp: pos.tp2, lots: pos.lots, pips, pnl, reason: tag + ':SL', balance: acc.balance });
          lossStreak++;
          return null;
        }
        if (hitTP1) {
          const part = pos.lots * pos.partial / 100;
          const pips1 = (pos.tp1 - pos.entry) * dirM / PIP;
          pos.realized = pips1 * D.pipValue * part;
          pos.lots -= part;
          pos.sl = pos.entry;
          pos.phase = 2;
          const hitTP2 = pos.dir === 'buy' ? h[i] >= pos.tp2 : l[i] <= pos.tp2;
          if (hitTP2) {
            const pips2 = (pos.tp2 - pos.entry) * dirM / PIP;
            const pnl = pos.realized + pips2 * D.pipValue * pos.lots;
            bookPnl(acc, pnl);
            pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.tp2, sl: pos.entry, tp: pos.tp2, lots: pos.lots, pips: pips1 * (pos.partial / 100) + pips2 * (1 - pos.partial / 100), pnl, reason: tag + ':TP1+TP2', balance: acc.balance });
            lossStreak = 0;
            return null;
          }
        }
      } else {
        const hitBE = pos.dir === 'buy' ? l[i] <= pos.sl : h[i] >= pos.sl;
        const hitTP2 = pos.dir === 'buy' ? h[i] >= pos.tp2 : l[i] <= pos.tp2;
        if (hitBE) {
          bookPnl(acc, pos.realized);
          const pips1 = (pos.tp1 - pos.entry) * dirM / PIP;
          pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.entry, sl: pos.entry, tp: pos.tp2, lots: pos.lots, pips: pips1 * (pos.partial / 100), pnl: pos.realized, reason: tag + ':TP1+BE', balance: acc.balance });
          lossStreak = 0;
          return null;
        }
        if (hitTP2) {
          const pips1 = (pos.tp1 - pos.entry) * dirM / PIP;
          const pips2 = (pos.tp2 - pos.entry) * dirM / PIP;
          const pnl = pos.realized + pips2 * D.pipValue * pos.lots;
          bookPnl(acc, pnl);
          pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.tp2, sl: pos.entry, tp: pos.tp2, lots: pos.lots, pips: pips1 * (pos.partial / 100) + pips2 * (1 - pos.partial / 100), pnl, reason: tag + ':TP1+TP2', balance: acc.balance });
          lossStreak = 0;
          return null;
        }
      }
      if (maxHours > 0 && (ts[i] - pos.entryTs) / 3600 >= maxHours) {
        const pips = (c[i] - pos.entry) * (pos.dir === 'buy' ? 1 : -1) / PIP;
        const pnl = (pos.realized || 0) + pips * D.pipValue * pos.lots;
        bookPnl(acc, pnl);
        pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: c[i], sl: pos.sl, tp: pos.tp2, lots: pos.lots, pips, pnl, reason: tag + ':TIME', balance: acc.balance });
        if (pnl < 0) lossStreak++; else lossStreak = 0;
        return null;
      }
      return pos;
    }

    const effRisk = (r) => (streakBrake > 0 && lossStreak >= streakBrake) ? r / 2 : r;

    for (let i = i0; i <= i1; i++) {
      const np = nyParts(ts[i]);
      if (np.dateKey !== curDay) {
        curDay = np.dateKey;
        tradesA = 0; tradesB = 0;
        dayStartBalance = acc.balance;
        dayHalted = false;
      }

      if (posA) posA = manage(posA, i, 'ORO', O.maxHours);
      if (posB) posB = manage(posB, i, 'LDN', B.maxHours);

      // circuit breaker diario
      if (dailyLimit > 0 && !dayHalted && acc.balance <= dayStartBalance * (1 - dailyLimit / 100)) dayHalted = true;

      // rango asiático para Londres
      if (inAsianRange(np.hour)) {
        if (!range || !range.building) range = { hi: -Infinity, lo: Infinity, building: true, day: null };
        range.hi = Math.max(range.hi, h[i]);
        range.lo = Math.min(range.lo, l[i]);
      } else if (range && range.building) {
        range.building = false;
        range.day = np.dateKey;
      }

      if (np.dow === 0 || np.dow === 6) continue;
      if (dayHalted) continue;
      const newsBlocked = newsLvl > 0 && isNewsWindow(ts[i], newsLvl);

      // ---- entrada ORO TOTAL ----
      if (oroOn && !posA && !newsBlocked && tradesA < O.maxTrades && np.hour >= O.sessStart && np.hour < O.sessEnd) {
        const upTrend = emaF[i] > emaS[i] && c[i] > emaF[i];
        const dnTrend = emaF[i] < emaS[i] && c[i] < emaF[i];
        const zone = atr[i] * O.zone;
        let dir = null;
        if (upTrend && (p.direction === 'both' || p.direction === 'buy')) {
          const touched = l[i] <= emaP[i] + zone && l[i] >= emaP[i] - zone * 2;
          const rejection = c[i] > o[i] && (c[i] - l[i]) / Math.max(h[i] - l[i], PIP) >= O.rejection / 100;
          if (touched && rejection && rsi[i] >= O.rsiBuy && c[i] > emaP[i]) dir = 'buy';
        }
        if (!dir && dnTrend && (p.direction === 'both' || p.direction === 'sell')) {
          const touched = h[i] >= emaP[i] - zone && h[i] <= emaP[i] + zone * 2;
          const rejection = c[i] < o[i] && (h[i] - c[i]) / Math.max(h[i] - l[i], PIP) >= O.rejection / 100;
          if (touched && rejection && rsi[i] <= O.rsiSell && c[i] < emaP[i]) dir = 'sell';
        }
        if (dir) {
          const slDist = Math.max(atr[i] * O.atrMult, PIP * 5);
          const entry = dir === 'buy' ? c[i] + spread : c[i];
          const slPips = slDist / PIP;
          const lots = lotsForRisk(D, acc.balance, effRisk(riskOro), slPips, p.fixedLots);
          posA = {
            dir, entry,
            sl: dir === 'buy' ? entry - slDist : entry + slDist,
            tp1: dir === 'buy' ? entry + slDist * O.tp1R : entry - slDist * O.tp1R,
            tp2: dir === 'buy' ? entry + slDist * O.tp2R : entry - slDist * O.tp2R,
            lots, entryTs: ts[i], phase: 1, realized: 0, partial: O.partial
          };
          tradesA++;
        }
      }

      // ---- entrada RUPTURA DE LONDRES ----
      if (lbOn && !posB && !newsBlocked && tradesB < B.maxTrades && range && !range.building && range.day === np.dateKey
          && np.hour >= B.rangeEnd && np.hour < B.entryEnd) {
        const rangeSize = range.hi - range.lo;
        const a = atr[i];
        if (rangeSize >= a * B.minRange && rangeSize <= a * B.maxRange) {
          const buffer = a * B.buffer;
          let dir = null;
          if (c[i] > range.hi + buffer && (p.direction === 'both' || p.direction === 'buy')) dir = 'buy';
          else if (c[i] < range.lo - buffer && (p.direction === 'both' || p.direction === 'sell')) dir = 'sell';
          if (dir) {
            const entry = dir === 'buy' ? c[i] + spread : c[i];
            const rawSl = dir === 'buy' ? range.lo - buffer : range.hi + buffer;
            let slDist = Math.abs(entry - rawSl);
            if (B.slCap > 0 && slDist > a * B.slCap) slDist = a * B.slCap;
            slDist = Math.max(slDist, PIP * 5);
            const slPips = slDist / PIP;
            const lots = lotsForRisk(D, acc.balance, effRisk(riskLb), slPips, p.fixedLots);
            posB = {
              dir, entry,
              sl: dir === 'buy' ? entry - slDist : entry + slDist,
              tp1: dir === 'buy' ? entry + slDist * B.tp1R : entry - slDist * B.tp1R,
              tp2: dir === 'buy' ? entry + slDist * B.tp2R : entry - slDist * B.tp2R,
              lots, entryTs: ts[i], phase: 1, realized: 0, partial: B.partial
            };
            tradesB++;
          }
        }
      }
    }
    for (const [pos, tag] of [[posA, 'ORO'], [posB, 'LDN']]) {
      if (!pos) continue;
      const pips = (c[i1] - pos.entry) * (pos.dir === 'buy' ? 1 : -1) / PIP;
      const pnl = (pos.realized || 0) + pips * D.pipValue * pos.lots;
      bookPnl(acc, pnl);
      pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i1], entry: pos.entry, exit: c[i1], sl: pos.sl, tp: pos.tp2, lots: pos.lots, pips, pnl, reason: tag + ':END', balance: acc.balance });
    }
    return finalize(acc, p);
  }

  /* ============================================================
     ESTRATEGIA DEPREDADOR 🔥 (portafolio AGRESIVO)
     Los mismos dos motores validados (ORO TOTAL + Ruptura de
     Londres) pero en modo caza mayor:
     - Riesgo base más alto por pata.
     - APILAMIENTO: hasta N órdenes simultáneas por motor
       (varias órdenes vivas a la vez).
     - TURBO ANTI-MARTINGALA: tras X victorias seguidas el riesgo
       se multiplica (se ataca cuando el mercado da la razón);
       tras Y pérdidas seguidas el riesgo se reduce a la mitad
       (nunca se promedia una pérdida — lo contrario de la
       martingala que revienta cuentas).
     - Escudos: límite de pérdida diaria + freno de racha.
     ============================================================ */
  function runDepredador(p) {
    const D = CURRENT;
    const { ts, o, h, l, c } = D;
    const PIP = D.pip;
    const [i0raw, i1] = rangeIndexes(D, p.from, p.to);
    const acc = makeAccount(p.initialBalance);
    const spread = p.spreadPips * PIP;

    // --- sub-parámetros de los motores (validados; sobreescribibles) ---
    const O = {
      emaTrendFast: 50, emaTrendSlow: 200, emaPullback: 21, zone: 0.5,
      rejection: 50, rsiBuy: 55, rsiSell: 45, atrMult: 2.5,
      tp1R: 1, tp2R: p.oroTp2R ?? 3, partial: p.oroPartialPct ?? 50,
      sessStart: 2, sessEnd: 11,
      maxTrades: p.oroMaxTradesPerDay ?? 3, maxHours: 72
    };
    const B = {
      rangeStart: 20, rangeEnd: 2, entryEnd: p.lbEntryEndNY ?? 9,
      minRange: p.lbMinRangeATR ?? 2, maxRange: 10, buffer: 0.25,
      tp1R: 1, tp2R: p.lbTp2R ?? 3, partial: p.lbPartialPct ?? 50,
      maxTrades: p.lbMaxTradesPerDay ?? 2, maxHours: 48
    };
    const riskOro = p.oroRiskPct ?? 1.2;
    const riskLb = p.lbRiskPct ?? 1.6;
    const maxStack = Math.max(1, p.maxStack ?? 2);          // órdenes simultáneas por motor
    const boostAfter = p.boostAfterWins ?? 2;               // victorias seguidas para activar turbo (0 = off)
    const boostMult = p.boostMult ?? 1.5;                   // multiplicador de riesgo en turbo
    const dailyLimit = p.dailyLossLimitPct ?? 3;            // % pérdida diaria que frena el día (0 = off)
    const streakBrake = p.streakBrake ?? 2;                 // pérdidas seguidas → riesgo mitad (0 = off)
    const newsLvl = p.newsFilter ?? 1;

    const emaF = emaSeries(c, O.emaTrendFast);
    const emaS = emaSeries(c, O.emaTrendSlow);
    const emaP = emaSeries(c, O.emaPullback);
    const atr = atrSeries(h, l, c, 14);
    const rsi = rsiSeries(c, 14);

    let posAs = [], posBs = [];       // arrays: varias órdenes vivas por motor
    let tradesA = 0, tradesB = 0, curDay = -1;
    let dayStartBalance = acc.balance;
    let dayHalted = false;
    let lossStreak = 0, winStreak = 0;
    let range = null;
    const i0 = Math.max(i0raw, O.emaTrendSlow + 5);

    const inAsianRange = (hour) => {
      if (B.rangeStart <= B.rangeEnd) return hour >= B.rangeStart && hour < B.rangeEnd;
      return hour >= B.rangeStart || hour < B.rangeEnd;
    };

    const onClose = (pnl) => {
      if (pnl < 0) { lossStreak++; winStreak = 0; }
      else if (pnl > 0) { winStreak++; lossStreak = 0; }
    };

    function manage(pos, i, tag, maxHours) {
      const dirM = pos.dir === 'buy' ? 1 : -1;
      if (pos.phase === 1) {
        const hitSL = pos.dir === 'buy' ? l[i] <= pos.sl : h[i] >= pos.sl;
        const hitTP1 = pos.dir === 'buy' ? h[i] >= pos.tp1 : l[i] <= pos.tp1;
        if (hitSL) {
          const pips = (pos.sl - pos.entry) * dirM / PIP;
          const pnl = pips * D.pipValue * pos.lots;
          bookPnl(acc, pnl);
          pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.sl, sl: pos.sl, tp: pos.tp2, lots: pos.lots, pips, pnl, reason: tag + ':SL', balance: acc.balance });
          onClose(pnl);
          return null;
        }
        if (hitTP1) {
          const part = pos.lots * pos.partial / 100;
          const pips1 = (pos.tp1 - pos.entry) * dirM / PIP;
          pos.realized = pips1 * D.pipValue * part;
          pos.lots -= part;
          pos.sl = pos.entry;
          pos.phase = 2;
          const hitTP2 = pos.dir === 'buy' ? h[i] >= pos.tp2 : l[i] <= pos.tp2;
          if (hitTP2) {
            const pips2 = (pos.tp2 - pos.entry) * dirM / PIP;
            const pnl = pos.realized + pips2 * D.pipValue * pos.lots;
            bookPnl(acc, pnl);
            pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.tp2, sl: pos.entry, tp: pos.tp2, lots: pos.lots, pips: pips1 * (pos.partial / 100) + pips2 * (1 - pos.partial / 100), pnl, reason: tag + ':TP1+TP2', balance: acc.balance });
            onClose(pnl);
            return null;
          }
        }
      } else {
        const hitBE = pos.dir === 'buy' ? l[i] <= pos.sl : h[i] >= pos.sl;
        const hitTP2 = pos.dir === 'buy' ? h[i] >= pos.tp2 : l[i] <= pos.tp2;
        if (hitBE) {
          bookPnl(acc, pos.realized);
          const pips1 = (pos.tp1 - pos.entry) * dirM / PIP;
          pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.entry, sl: pos.entry, tp: pos.tp2, lots: pos.lots, pips: pips1 * (pos.partial / 100), pnl: pos.realized, reason: tag + ':TP1+BE', balance: acc.balance });
          onClose(pos.realized);
          return null;
        }
        if (hitTP2) {
          const pips1 = (pos.tp1 - pos.entry) * dirM / PIP;
          const pips2 = (pos.tp2 - pos.entry) * dirM / PIP;
          const pnl = pos.realized + pips2 * D.pipValue * pos.lots;
          bookPnl(acc, pnl);
          pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.tp2, sl: pos.entry, tp: pos.tp2, lots: pos.lots, pips: pips1 * (pos.partial / 100) + pips2 * (1 - pos.partial / 100), pnl, reason: tag + ':TP1+TP2', balance: acc.balance });
          onClose(pnl);
          return null;
        }
      }
      if (maxHours > 0 && (ts[i] - pos.entryTs) / 3600 >= maxHours) {
        const pips = (c[i] - pos.entry) * (pos.dir === 'buy' ? 1 : -1) / PIP;
        const pnl = (pos.realized || 0) + pips * D.pipValue * pos.lots;
        bookPnl(acc, pnl);
        pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: c[i], sl: pos.sl, tp: pos.tp2, lots: pos.lots, pips, pnl, reason: tag + ':TIME', balance: acc.balance });
        onClose(pnl);
        return null;
      }
      return pos;
    }

    // CAMALEÓN (opcional, retro-compatible): adapta el riesgo según cómo va el DÍA.
    // Día verde (> +umbral% del balance) → ataca con más riesgo; día rojo (< -umbral%) → se defiende.
    // Validado masivamente: up 1.3 / down 0.85 / umbral 0.25% mantiene 7/7 años incluso con spread 3.5.
    const adUp = p.adaptUpMult ?? 1;        // 1 = desactivado
    const adDn = p.adaptDownMult ?? 1;      // 1 = desactivado
    const adTh = p.adaptThresholdPct ?? 0.25;
    const dayMood = () => {
      if (adUp === 1 && adDn === 1) return 1;
      const chg = (acc.balance - dayStartBalance) / dayStartBalance * 100;
      return chg > adTh ? adUp : chg < -adTh ? adDn : 1;
    };

    // riesgo efectivo: turbo tras victorias, freno tras pérdidas, humor del día (camaleón)
    const effRisk = (r) => {
      let rr = r * dayMood();
      if (boostAfter > 0 && winStreak >= boostAfter) rr *= boostMult;
      if (streakBrake > 0 && lossStreak >= streakBrake) rr /= 2;
      return rr;
    };

    for (let i = i0; i <= i1; i++) {
      const np = nyParts(ts[i]);
      if (np.dateKey !== curDay) {
        curDay = np.dateKey;
        tradesA = 0; tradesB = 0;
        dayStartBalance = acc.balance;
        dayHalted = false;
      }

      posAs = posAs.map(pos => manage(pos, i, 'ORO', O.maxHours)).filter(Boolean);
      posBs = posBs.map(pos => manage(pos, i, 'LDN', B.maxHours)).filter(Boolean);

      if (dailyLimit > 0 && !dayHalted && acc.balance <= dayStartBalance * (1 - dailyLimit / 100)) dayHalted = true;

      if (inAsianRange(np.hour)) {
        if (!range || !range.building) range = { hi: -Infinity, lo: Infinity, building: true, day: null };
        range.hi = Math.max(range.hi, h[i]);
        range.lo = Math.min(range.lo, l[i]);
      } else if (range && range.building) {
        range.building = false;
        range.day = np.dateKey;
      }

      if (np.dow === 0 || np.dow === 6) continue;
      if (dayHalted) continue;
      const newsBlocked = newsLvl > 0 && isNewsWindow(ts[i], newsLvl);

      // ---- entradas ORO TOTAL (apilables) ----
      if (posAs.length < maxStack && !newsBlocked && tradesA < O.maxTrades && np.hour >= O.sessStart && np.hour < O.sessEnd) {
        const upTrend = emaF[i] > emaS[i] && c[i] > emaF[i];
        const dnTrend = emaF[i] < emaS[i] && c[i] < emaF[i];
        const zone = atr[i] * O.zone;
        let dir = null;
        if (upTrend && (p.direction === 'both' || p.direction === 'buy')) {
          const touched = l[i] <= emaP[i] + zone && l[i] >= emaP[i] - zone * 2;
          const rejection = c[i] > o[i] && (c[i] - l[i]) / Math.max(h[i] - l[i], PIP) >= O.rejection / 100;
          if (touched && rejection && rsi[i] >= O.rsiBuy && c[i] > emaP[i]) dir = 'buy';
        }
        if (!dir && dnTrend && (p.direction === 'both' || p.direction === 'sell')) {
          const touched = h[i] >= emaP[i] - zone && h[i] <= emaP[i] + zone * 2;
          const rejection = c[i] < o[i] && (h[i] - c[i]) / Math.max(h[i] - l[i], PIP) >= O.rejection / 100;
          if (touched && rejection && rsi[i] <= O.rsiSell && c[i] < emaP[i]) dir = 'sell';
        }
        // apilar solo en la misma dirección que las órdenes vivas
        if (dir && posAs.every(x => x.dir === dir)) {
          const slDist = Math.max(atr[i] * O.atrMult, PIP * 5);
          const entry = dir === 'buy' ? c[i] + spread : c[i];
          const slPips = slDist / PIP;
          const lots = lotsForRisk(D, acc.balance, effRisk(riskOro), slPips, p.fixedLots);
          posAs.push({
            dir, entry,
            sl: dir === 'buy' ? entry - slDist : entry + slDist,
            tp1: dir === 'buy' ? entry + slDist * O.tp1R : entry - slDist * O.tp1R,
            tp2: dir === 'buy' ? entry + slDist * O.tp2R : entry - slDist * O.tp2R,
            lots, entryTs: ts[i], phase: 1, realized: 0, partial: O.partial
          });
          tradesA++;
        }
      }

      // ---- entradas RUPTURA DE LONDRES (apilables) ----
      if (posBs.length < maxStack && !newsBlocked && tradesB < B.maxTrades && range && !range.building && range.day === np.dateKey
          && np.hour >= B.rangeEnd && np.hour < B.entryEnd) {
        const rangeSize = range.hi - range.lo;
        const a = atr[i];
        if (rangeSize >= a * B.minRange && rangeSize <= a * B.maxRange) {
          const buffer = a * B.buffer;
          let dir = null;
          if (c[i] > range.hi + buffer && (p.direction === 'both' || p.direction === 'buy')) dir = 'buy';
          else if (c[i] < range.lo - buffer && (p.direction === 'both' || p.direction === 'sell')) dir = 'sell';
          if (dir && posBs.every(x => x.dir === dir)) {
            const entry = dir === 'buy' ? c[i] + spread : c[i];
            const rawSl = dir === 'buy' ? range.lo - buffer : range.hi + buffer;
            let slDist = Math.max(Math.abs(entry - rawSl), PIP * 5);
            const slPips = slDist / PIP;
            const lots = lotsForRisk(D, acc.balance, effRisk(riskLb), slPips, p.fixedLots);
            posBs.push({
              dir, entry,
              sl: dir === 'buy' ? entry - slDist : entry + slDist,
              tp1: dir === 'buy' ? entry + slDist * B.tp1R : entry - slDist * B.tp1R,
              tp2: dir === 'buy' ? entry + slDist * B.tp2R : entry - slDist * B.tp2R,
              lots, entryTs: ts[i], phase: 1, realized: 0, partial: B.partial
            });
            tradesB++;
          }
        }
      }
    }
    for (const [list, tag] of [[posAs, 'ORO'], [posBs, 'LDN']]) {
      for (const pos of list) {
        const pips = (c[i1] - pos.entry) * (pos.dir === 'buy' ? 1 : -1) / PIP;
        const pnl = (pos.realized || 0) + pips * D.pipValue * pos.lots;
        bookPnl(acc, pnl);
        pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i1], entry: pos.entry, exit: c[i1], sl: pos.sl, tp: pos.tp2, lots: pos.lots, pips, pnl, reason: tag + ':END', balance: acc.balance });
      }
    }
    return finalize(acc, p);
  }

  /* ============================================================
     ESTRATEGIA LONDON_BREAKOUT (Ruptura de Londres)
     El precio consolida en la sesión asiática y rompe al abrir
     Londres. Se opera la ruptura del rango asiático con filtros
     de tamaño de rango, tendencia y noticias, y la misma gestión
     en dos fases de ORO TOTAL (TP1 parcial + breakeven + TP2).
     ============================================================ */
  function runLondonBreakout(p) {
    const D = CURRENT;
    const { ts, o, h, l, c } = D;
    const PIP = D.pip;
    const [i0raw, i1] = rangeIndexes(D, p.from, p.to);
    const acc = makeAccount(p.initialBalance);
    const spread = p.spreadPips * PIP;

    const atr = atrSeries(h, l, c, 14);
    const ema200 = p.useTrendFilter ? emaSeries(c, 200) : null;

    let pos = null;
    let tradesToday = 0, curDay = -1;
    let range = null; // {hi, lo, day}
    const i0 = Math.max(i0raw, p.useTrendFilter ? 205 : 30);

    // ventana del rango asiático (horas NY), puede cruzar medianoche
    const inAsianRange = (hour) => {
      if (p.rangeStartNY <= p.rangeEndNY) return hour >= p.rangeStartNY && hour < p.rangeEndNY;
      return hour >= p.rangeStartNY || hour < p.rangeEndNY;
    };

    for (let i = i0; i <= i1; i++) {
      const np = nyParts(ts[i]);
      if (np.dateKey !== curDay) { curDay = np.dateKey; tradesToday = 0; }

      // ---- gestionar posición (dos fases, igual que ORO TOTAL) ----
      if (pos) {
        const dirM = pos.dir === 'buy' ? 1 : -1;
        let closed = false;
        if (pos.phase === 1) {
          const hitSL = pos.dir === 'buy' ? l[i] <= pos.sl : h[i] >= pos.sl;
          const hitTP1 = pos.dir === 'buy' ? h[i] >= pos.tp1 : l[i] <= pos.tp1;
          if (hitSL) {
            const pips = (pos.sl - pos.entry) * dirM / PIP;
            const pnl = pips * D.pipValue * pos.lots;
            bookPnl(acc, pnl);
            pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.sl, sl: pos.sl, tp: pos.tp2, lots: pos.lots, pips, pnl, reason: 'SL', balance: acc.balance });
            pos = null; closed = true;
          } else if (hitTP1) {
            const part = pos.lots * p.partialPct / 100;
            const pips1 = (pos.tp1 - pos.entry) * dirM / PIP;
            pos.realized = pips1 * D.pipValue * part;
            pos.lots -= part;
            pos.sl = pos.entry;
            pos.phase = 2;
            const hitTP2 = pos.dir === 'buy' ? h[i] >= pos.tp2 : l[i] <= pos.tp2;
            if (hitTP2) {
              const pips2 = (pos.tp2 - pos.entry) * dirM / PIP;
              const pnl = pos.realized + pips2 * D.pipValue * pos.lots;
              bookPnl(acc, pnl);
              pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.tp2, sl: pos.entry, tp: pos.tp2, lots: pos.lots, pips: pips1 * (p.partialPct / 100) + pips2 * (1 - p.partialPct / 100), pnl, reason: 'TP1+TP2', balance: acc.balance });
              pos = null; closed = true;
            }
          }
        } else if (pos.phase === 2) {
          const hitBE = pos.dir === 'buy' ? l[i] <= pos.sl : h[i] >= pos.sl;
          const hitTP2 = pos.dir === 'buy' ? h[i] >= pos.tp2 : l[i] <= pos.tp2;
          if (hitBE) {
            const pnl = pos.realized;
            bookPnl(acc, pnl);
            const pips1 = (pos.tp1 - pos.entry) * dirM / PIP;
            pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.entry, sl: pos.entry, tp: pos.tp2, lots: pos.lots, pips: pips1 * (p.partialPct / 100), pnl, reason: 'TP1+BE', balance: acc.balance });
            pos = null; closed = true;
          } else if (hitTP2) {
            const pips1 = (pos.tp1 - pos.entry) * dirM / PIP;
            const pips2 = (pos.tp2 - pos.entry) * dirM / PIP;
            const pnl = pos.realized + pips2 * D.pipValue * pos.lots;
            bookPnl(acc, pnl);
            pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: pos.tp2, sl: pos.entry, tp: pos.tp2, lots: pos.lots, pips: pips1 * (p.partialPct / 100) + pips2 * (1 - p.partialPct / 100), pnl, reason: 'TP1+TP2', balance: acc.balance });
            pos = null; closed = true;
          }
        }
        if (!closed && pos && p.maxHoursInTrade > 0 && (ts[i] - pos.entryTs) / 3600 >= p.maxHoursInTrade) {
          const pips = (c[i] - pos.entry) * (pos.dir === 'buy' ? 1 : -1) / PIP;
          const pnl = (pos.realized || 0) + pips * D.pipValue * pos.lots;
          bookPnl(acc, pnl);
          pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i], entry: pos.entry, exit: c[i], sl: pos.sl, tp: pos.tp2, lots: pos.lots, pips, pnl, reason: 'TIME', balance: acc.balance });
          pos = null;
        }
        if (pos) continue;
      }

      // ---- construir/actualizar rango asiático ----
      if (inAsianRange(np.hour)) {
        // el rango cruza medianoche: usamos el dateKey del día en que termina
        if (!range || !range.building) range = { hi: -Infinity, lo: Infinity, building: true, day: null };
        range.hi = Math.max(range.hi, h[i]);
        range.lo = Math.min(range.lo, l[i]);
        continue;
      } else if (range && range.building) {
        range.building = false;
        range.day = np.dateKey; // el rango pertenece al día en que termina
      }

      // ---- buscar ruptura en la ventana de entrada ----
      if (!range || range.building || range.day !== np.dateKey) continue;
      if (np.dow === 0 || np.dow === 6) continue;
      if (np.hour < p.rangeEndNY || np.hour >= p.entryEndNY) continue;
      if (tradesToday >= p.maxTradesPerDay) continue;
      if (p.newsFilter > 0 && isNewsWindow(ts[i], p.newsFilter)) continue;

      const rangeSize = range.hi - range.lo;
      const a = atr[i];
      if (rangeSize < a * p.minRangeATR || rangeSize > a * p.maxRangeATR) continue;
      const buffer = a * p.breakoutBufferATR;

      let dir = null;
      if (c[i] > range.hi + buffer && (p.direction === 'both' || p.direction === 'buy')) {
        if (!p.useTrendFilter || c[i] > ema200[i]) dir = 'buy';
      } else if (c[i] < range.lo - buffer && (p.direction === 'both' || p.direction === 'sell')) {
        if (!p.useTrendFilter || c[i] < ema200[i]) dir = 'sell';
      }
      if (!dir) continue;

      const entry = dir === 'buy' ? c[i] + spread : c[i];
      // SL: extremo opuesto del rango (clásico) o tope por ATR, lo que sea menor
      const rawSl = dir === 'buy' ? range.lo - buffer : range.hi + buffer;
      let slDist = Math.abs(entry - rawSl);
      const maxDist = a * p.slAtrCap;
      if (p.slAtrCap > 0 && slDist > maxDist) slDist = maxDist;
      slDist = Math.max(slDist, PIP * 5);
      const sl = dir === 'buy' ? entry - slDist : entry + slDist;
      const tp1 = dir === 'buy' ? entry + slDist * p.tp1R : entry - slDist * p.tp1R;
      const tp2 = dir === 'buy' ? entry + slDist * p.tp2R : entry - slDist * p.tp2R;
      const slPips = slDist / PIP;
      if (slPips > p.maxSlPips) continue;
      const lots = lotsForRisk(D, acc.balance, p.riskPct, slPips, p.fixedLots);
      pos = { dir, entry, sl, tp1, tp2, lots, entryTs: ts[i], phase: 1, realized: 0 };
      tradesToday++;
    }
    if (pos) {
      const pips = (c[i1] - pos.entry) * (pos.dir === 'buy' ? 1 : -1) / CURRENT.pip;
      const pnl = (pos.realized || 0) + pips * CURRENT.pipValue * pos.lots;
      bookPnl(acc, pnl);
      pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i1], entry: pos.entry, exit: c[i1], sl: pos.sl, tp: pos.tp2, lots: pos.lots, pips, pnl, reason: 'END', balance: acc.balance });
    }
    return finalize(acc, p);
  }

  /* ============================================================
     ESTRATEGIA NY_WICK (mejorada: filtro tendencia + noticias)
     ============================================================ */
  function runNYWick(p) {
    const D = CURRENT;
    const { ts, o, h, l, c } = D;
    const PIP = D.pip;
    const [i0, i1] = rangeIndexes(D, p.from, p.to);
    const acc = makeAccount(p.initialBalance);
    const spread = p.spreadPips * PIP;
    const ema200 = p.useTrendFilter ? emaSeries(c, 200) : null;
    let pos = null;
    let lastTradeDay = -1;
    const H = p.sessionHourNY;

    function build4H(iEnd, startHourNY) {
      let hi = -Infinity, lo = Infinity, op = null, cl = null, count = 0;
      for (let j = iEnd; j >= Math.max(0, iEnd - 8); j--) {
        const np = nyParts(ts[j]);
        if (np.hour >= startHourNY && np.hour < startHourNY + 4) {
          hi = Math.max(hi, h[j]); lo = Math.min(lo, l[j]);
          cl = cl === null ? c[j] : cl;
          op = o[j]; count++;
        } else if (count > 0) break;
      }
      return count > 0 ? { o: op, h: hi, l: lo, c: cl, count } : null;
    }

    function closeSimple(exitPrice, exitTs, reason) {
      const dirM = pos.dir === 'buy' ? 1 : -1;
      const pips = (exitPrice - pos.entry) * dirM / PIP;
      const pnl = pips * D.pipValue * pos.lots;
      bookPnl(acc, pnl);
      pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs, entry: pos.entry, exit: exitPrice, sl: pos.sl, tp: pos.tp, lots: pos.lots, pips, pnl, reason, balance: acc.balance });
      pos = null;
    }

    for (let i = i0; i <= i1; i++) {
      if (pos) {
        const ex = checkExit(pos, h[i], l[i]);
        if (ex) closeSimple(ex.price, ts[i], ex.reason);
        else if (p.maxHoursInTrade > 0 && (ts[i] - pos.entryTs) / 3600 >= p.maxHoursInTrade) closeSimple(c[i], ts[i], 'TIME');
      }

      const np = nyParts(ts[i]);
      if (np.dow === 0 || np.dow === 6) continue;
      if (np.hour !== H + 3) continue;
      if (pos) continue;
      if (p.oneTradePerDay && np.dateKey === lastTradeDay) continue;
      if (p.newsFilter > 0 && isNewsWindow(ts[i], p.newsFilter)) continue;

      const sig = build4H(i, H);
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
        const sweep = !p.requireSweep || (sig.l < prev.l && sig.c > prev.l);
        if (sweep && lowerWick >= minWick && (p.requireSweep || lowerWick > body * p.wickBodyRatio)) dir = 'sell';
      }
      if (!dir && (p.direction === 'both' || p.direction === 'buy')) {
        const sweep = !p.requireSweep || (sig.h > prev.h && sig.c < prev.h);
        if (sweep && upperWick >= minWick && (p.requireSweep || upperWick > body * p.wickBodyRatio)) dir = 'buy';
      }
      if (!dir) continue;

      // filtro de tendencia EMA200: solo vender bajo la EMA, comprar sobre ella
      if (p.useTrendFilter) {
        if (dir === 'sell' && c[i] > ema200[i]) continue;
        if (dir === 'buy' && c[i] < ema200[i]) continue;
      }

      const entry = dir === 'buy' ? c[i] + spread : c[i];
      let tp, sl;
      if (dir === 'sell') {
        tp = p.tpMode === 'candleLow' ? sig.l + spread : null;
        if (p.slMode === 'extreme') {
          sl = sig.h + p.bufferPips * PIP + spread;
          if (tp === null) tp = entry - (sl - entry) * p.rr;
        } else {
          if (tp === null) tp = entry - p.fallbackTpPips * PIP;
          sl = entry + (entry - tp) / p.rr;
        }
        if (tp >= entry) continue;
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
      const lots = lotsForRisk(D, acc.balance, p.riskPct, slPips, p.fixedLots);
      pos = { dir, entry, sl, tp, lots, entryTs: ts[i] };
      lastTradeDay = np.dateKey;
    }
    if (pos) {
      const dirM = pos.dir === 'buy' ? 1 : -1;
      const pips = (c[i1] - pos.entry) * dirM / PIP;
      const pnl = pips * D.pipValue * pos.lots;
      bookPnl(acc, pnl);
      pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i1], entry: pos.entry, exit: c[i1], sl: pos.sl, tp: pos.tp, lots: pos.lots, pips, pnl, reason: 'END', balance: acc.balance });
    }
    return finalize(acc, p);
  }

  /* ============================================================
     ESTRATEGIA FVG_PULLBACK
     ============================================================ */
  function runFVG(p) {
    const D = CURRENT;
    const { ts, o, h, l, c } = D;
    const PIP = D.pip;
    const [i0, i1] = rangeIndexes(D, p.from, p.to);
    const acc = makeAccount(p.initialBalance);
    const spread = p.spreadPips * PIP;
    const emaF = emaSeries(c, p.emaFast);
    const emaS = emaSeries(c, p.emaSlow);
    let pos = null, pending = null;
    let lastTradeDay = -1;

    function closeSimple(exitPrice, exitTs, reason) {
      const dirM = pos.dir === 'buy' ? 1 : -1;
      const pips = (exitPrice - pos.entry) * dirM / PIP;
      const pnl = pips * D.pipValue * pos.lots;
      bookPnl(acc, pnl);
      pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs, entry: pos.entry, exit: exitPrice, sl: pos.sl, tp: pos.tp, lots: pos.lots, pips, pnl, reason, balance: acc.balance });
      pos = null;
    }

    for (let i = Math.max(i0, p.emaSlow + 3); i <= i1; i++) {
      const np = nyParts(ts[i]);
      if (pos) {
        const ex = checkExit(pos, h[i], l[i]);
        if (ex) closeSimple(ex.price, ts[i], ex.reason);
        else if (p.maxHoursInTrade > 0 && (ts[i] - pos.entryTs) / 3600 >= p.maxHoursInTrade) closeSimple(c[i], ts[i], 'TIME');
      }
      if (pending && !pos) {
        if (ts[i] - pending.createdTs > p.orderTtlHours * 3600) pending = null;
        else if (pending.dir === 'buy' && l[i] <= pending.price) {
          const entry = pending.price + spread;
          const sl = pending.sl, tp = entry + (entry - sl) * p.rr;
          const slPips = Math.abs(entry - sl) / PIP;
          if (slPips >= 2 && slPips <= p.maxSlPips) {
            pos = { dir: 'buy', entry, sl, tp, lots: lotsForRisk(D, acc.balance, p.riskPct, slPips, p.fixedLots), entryTs: ts[i] };
            lastTradeDay = np.dateKey;
          }
          pending = null;
          if (pos) { const ex = checkExit(pos, h[i], l[i]); if (ex) closeSimple(ex.price, ts[i], ex.reason); }
        } else if (pending.dir === 'sell' && h[i] >= pending.price) {
          const entry = pending.price;
          const sl = pending.sl, tp = entry - (sl - entry) * p.rr;
          const slPips = Math.abs(sl - entry) / PIP;
          if (slPips >= 2 && slPips <= p.maxSlPips) {
            pos = { dir: 'sell', entry, sl, tp, lots: lotsForRisk(D, acc.balance, p.riskPct, slPips, p.fixedLots), entryTs: ts[i] };
            lastTradeDay = np.dateKey;
          }
          pending = null;
          if (pos) { const ex = checkExit(pos, h[i], l[i]); if (ex) closeSimple(ex.price, ts[i], ex.reason); }
        }
      }
      if (pos || pending) continue;
      if (np.dow === 0 || np.dow === 6) continue;
      if (p.useSessionFilter && (np.hour < p.sessionStartNY || np.hour >= p.sessionEndNY)) continue;
      if (p.oneTradePerDay && np.dateKey === lastTradeDay) continue;
      if (p.newsFilter > 0 && isNewsWindow(ts[i], p.newsFilter)) continue;

      const upTrend = emaF[i] > emaS[i] && c[i] > emaF[i];
      const dnTrend = emaF[i] < emaS[i] && c[i] < emaF[i];
      if (upTrend && (p.direction === 'both' || p.direction === 'buy')) {
        if (l[i] > h[i - 2] && (l[i] - h[i - 2]) >= p.minGapPips * PIP)
          pending = { dir: 'buy', price: l[i], sl: h[i - 2] - p.bufferPips * PIP, createdTs: ts[i] };
      } else if (dnTrend && (p.direction === 'both' || p.direction === 'sell')) {
        if (h[i] < l[i - 2] && (l[i - 2] - h[i]) >= p.minGapPips * PIP)
          pending = { dir: 'sell', price: h[i], sl: l[i - 2] + p.bufferPips * PIP, createdTs: ts[i] };
      }
    }
    if (pos) {
      const dirM = pos.dir === 'buy' ? 1 : -1;
      const pips = (c[i1] - pos.entry) * dirM / PIP;
      const pnl = pips * D.pipValue * pos.lots;
      bookPnl(acc, pnl);
      pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs: ts[i1], entry: pos.entry, exit: c[i1], sl: pos.sl, tp: pos.tp, lots: pos.lots, pips, pnl, reason: 'END', balance: acc.balance });
    }
    return finalize(acc, p);
  }

  /* ============================================================
     ESTRATEGIA GRID
     ============================================================ */
  function runGrid(p) {
    const D = CURRENT;
    const { ts, h, l, c } = D;
    const PIP = D.pip;
    const [i0, i1] = rangeIndexes(D, p.from, p.to);
    const acc = makeAccount(p.initialBalance);
    const nG = p.gridCount;
    const lo0 = p.gridLow, hi0 = p.gridHigh;
    const step = (hi0 - lo0) / nG;
    const lotPerGrid = Math.max(0.01, Math.round((p.investPerGrid / 1000) * 100) / 100);
    const holdings = new Array(nG + 1).fill(false);
    const entryPrices = new Array(nG + 1).fill(0);
    let gridProfit = 0, tradesCount = 0;

    for (let i = i0; i <= i1; i++) {
      for (let k = 0; k < nG; k++) {
        const buyLvl = lo0 + k * step;
        const sellLvl = buyLvl + step;
        if (!holdings[k] && l[i] <= buyLvl && c[i] < hi0) { holdings[k] = true; entryPrices[k] = buyLvl; }
        if (holdings[k] && h[i] >= sellLvl) {
          const pips = step / PIP;
          const pnl = pips * D.pipValue * lotPerGrid - p.spreadPips * D.pipValue * lotPerGrid;
          gridProfit += pnl; acc.balance += pnl; tradesCount++;
          acc.peak = Math.max(acc.peak, acc.balance);
          acc.trades.push({ dir: 'buy', entryTs: ts[i], exitTs: ts[i], entry: entryPrices[k], exit: sellLvl, sl: null, tp: sellLvl, lots: lotPerGrid, pips: pips - p.spreadPips, pnl, reason: 'GRID', balance: acc.balance });
          holdings[k] = false;
        }
      }
      if (i % 24 === 0 || i === i1) {
        let float_ = 0;
        for (let k = 0; k < nG; k++) if (holdings[k]) float_ += (c[i] - entryPrices[k]) / PIP * D.pipValue * lotPerGrid;
        const eq = acc.balance + float_;
        acc.peak = Math.max(acc.peak, eq);
        acc.maxDD = Math.max(acc.maxDD, (acc.peak - eq) / acc.peak);
        acc.equityCurve.push({ t: ts[i], v: eq });
      }
    }
    let openCount = 0;
    for (let k = 0; k < nG; k++) if (holdings[k]) {
      const pnl = (c[i1] - entryPrices[k]) / PIP * D.pipValue * lotPerGrid;
      acc.balance += pnl; openCount++;
      acc.trades.push({ dir: 'buy', entryTs: ts[i1], exitTs: ts[i1], entry: entryPrices[k], exit: c[i1], sl: null, tp: null, lots: lotPerGrid, pips: (c[i1] - entryPrices[k]) / PIP, pnl, reason: 'END', balance: acc.balance });
    }
    acc.equityCurve.push({ t: ts[i1], v: acc.balance });
    const r = finalize(acc, p);
    r.extra = { gridProfit, gridTrades: tradesCount, openAtEnd: openCount };
    return r;
  }

  /* ============================================================
     ESTRATEGIA T3_RF
     ============================================================ */
  function runT3RF(p) {
    const D = CURRENT;
    const { ts, h, l, c } = D;
    const PIP = D.pip;
    const [i0, i1] = rangeIndexes(D, p.from, p.to);
    const acc = makeAccount(p.initialBalance);
    const spread = p.spreadPips * PIP;
    const t3 = t3Series(c, p.t3Length, p.t3Factor);
    const { filt, dir: rfDir } = rangeFilterSeries(c, p.rfPeriod, p.rfMult);
    const atr = atrSeries(h, l, c, p.atrLength);
    let pos = null;

    function closeSimple(exitPrice, exitTs, reason) {
      const dirM = pos.dir === 'buy' ? 1 : -1;
      const pips = (exitPrice - pos.entry) * dirM / PIP;
      const pnl = pips * D.pipValue * pos.lots;
      bookPnl(acc, pnl);
      pushTrade(acc, { dir: pos.dir, entryTs: pos.entryTs, exitTs, entry: pos.entry, exit: exitPrice, sl: pos.sl, tp: pos.tp, lots: pos.lots, pips, pnl, reason, balance: acc.balance });
      pos = null;
    }

    const warm = Math.max(p.t3Length * 6, p.rfPeriod * 2, p.atrLength) + 5;
    for (let i = Math.max(i0, warm); i <= i1; i++) {
      if (pos) {
        const ex = checkExit(pos, h[i], l[i]);
        if (ex) closeSimple(ex.price, ts[i], ex.reason);
      }
      const longSig = c[i] > t3[i] && c[i] > filt[i] && rfDir[i] === 1;
      const shortSig = c[i] < t3[i] && c[i] < filt[i] && rfDir[i] === -1;
      if (pos && p.closeOnReversal) {
        if ((pos.dir === 'buy' && shortSig) || (pos.dir === 'sell' && longSig)) closeSimple(c[i], ts[i], 'REV');
      }
      if (pos) continue;
      const np = nyParts(ts[i]);
      if (np.dow === 0 || np.dow === 6) continue;
      if (p.newsFilter > 0 && isNewsWindow(ts[i], p.newsFilter)) continue;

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
      pos = { dir: d, entry, sl, tp, lots: lotsForRisk(D, acc.balance, p.riskPct, slPips, p.fixedLots), entryTs: ts[i] };
    }
    if (pos) closeSimple(c[i1], ts[i1], 'END');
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
    let maxLossStreak = 0, cur = 0;
    for (const tr of t) { if (tr.pnl <= 0) { cur++; maxLossStreak = Math.max(maxLossStreak, cur); } else cur = 0; }
    return {
      params: p,
      initialBalance: p.initialBalance,
      finalBalance: acc.balance,
      netProfit: acc.balance - p.initialBalance,
      netProfitPct: (acc.balance / p.initialBalance - 1) * 100,
      totalTrades: t.length,
      wins: wins.length, losses: losses.length,
      winRate: t.length ? wins.length / t.length * 100 : 0,
      profitFactor: grossL > 0 ? grossW / grossL : (grossW > 0 ? Infinity : 0),
      maxDrawdownPct: acc.maxDD * 100,
      avgWin: wins.length ? grossW / wins.length : 0,
      avgLoss: losses.length ? grossL / losses.length : 0,
      expectancy: t.length ? (acc.balance - p.initialBalance) / t.length : 0,
      maxLossStreak, byYear,
      equityCurve: acc.equityCurve,
      trades: t
    };
  }

  function run(strategy, params) {
    if (params.symbol) selectSymbol(params.symbol);
    if (!CURRENT) throw new Error('Datos no cargados');
    switch (strategy) {
      case 'MEGA': return runMega(params);
      case 'DEPREDADOR': return runDepredador(params);
      case 'TURBO': return runDepredador(params); // TURBO = DEPREDADOR con riesgos ×2 (defaults vienen de la UI)
      case 'CAMALEON': return runDepredador(params); // CAMALEÓN = DEPREDADOR + riesgo adaptativo por día (adaptUpMult/adaptDownMult)
      case 'ORO_TOTAL': return runOroTotal(params);
      case 'LONDON_BREAKOUT': return runLondonBreakout(params);
      case 'NY_WICK': return runNYWick(params);
      case 'FVG_PULLBACK': return runFVG(params);
      case 'GRID': return runGrid(params);
      case 'T3_RF': return runT3RF(params);
      default: throw new Error('Estrategia desconocida');
    }
  }

  return { loadData, selectSymbol, getData, run, fmtDate, nyParts, isNewsWindow, SYMBOL_META };
})();
