/* ============================================================
   FX BOT LAB — Optimizador automático (grid search)
   Prueba cientos de combinaciones y rankea por robustez.
   ============================================================ */

const Optimizer = (() => {

  // Espacios de búsqueda por estrategia (combinaciones razonables)
  const SPACES = {
    CAMALEON: {
      oroRiskPct: [0.9],
      lbRiskPct: [2.2],
      adaptUpMult: [1.15, 1.3, 1.45],
      adaptDownMult: [0.7, 0.85, 1.0],
      adaptThresholdPct: [0.25, 0.5],
      maxStack: [3],
      oroMaxTradesPerDay: [2],
      lbMaxTradesPerDay: [2],
      oroPartialPct: [40],
      lbPartialPct: [50],
      dailyLossLimitPct: [2],
      streakBrake: [4],
      boostAfterWins: [0],
      boostMult: [1.5],
      newsFilter: [1],
      direction: ['both']
    },
    TURBO: {
      oroRiskPct: [1.6, 1.8, 2.0],
      lbRiskPct: [4.0, 4.4, 4.8],
      maxStack: [2, 3],
      oroMaxTradesPerDay: [2],
      lbMaxTradesPerDay: [2],
      oroPartialPct: [40, 50],
      lbPartialPct: [50],
      dailyLossLimitPct: [3.5, 4, 4.5],
      streakBrake: [3, 4],
      boostAfterWins: [0],
      boostMult: [1.5],
      newsFilter: [1],
      direction: ['both']
    },
    DEPREDADOR: {
      oroRiskPct: [0.8, 0.9, 1.0],
      lbRiskPct: [2.0, 2.2, 2.4],
      maxStack: [2, 3],
      oroMaxTradesPerDay: [2],
      lbMaxTradesPerDay: [2],
      oroPartialPct: [40, 50],
      lbPartialPct: [50],
      dailyLossLimitPct: [2, 2.5],
      streakBrake: [3, 4],
      boostAfterWins: [0],
      boostMult: [1.5],
      newsFilter: [1],
      direction: ['both']
    },
    MEGA: {
      oroEnabled: [1],
      lbEnabled: [1],
      oroRiskPct: [0.5, 0.7, 1.0],
      lbRiskPct: [0.7, 1.0, 1.3],
      dailyLossLimitPct: [2, 3],
      streakBrake: [2, 3, 4],
      newsFilter: [1],
      direction: ['both']
    },
    ORO_TOTAL: {
      emaTrendFast: [50],
      emaTrendSlow: [200],
      emaPullback: [13, 21, 34],
      pullbackZoneATR: [0.3, 0.5],
      rejectionPct: [50, 60],
      rsiBuyMin: [50, 55],
      rsiSellMax: [45, 50],
      atrMultSL: [2.0, 2.5],
      tp1R: [1.0],
      tp2R: [2.0, 3.0],
      partialPct: [50, 70],
      newsFilter: [1],
      sessionStartNY: [2, 3],
      sessionEndNY: [11, 12],
      maxTradesPerDay: [2],
      direction: ['both']
    },
    LONDON_BREAKOUT: {
      rangeStartNY: [19, 20, 21],
      rangeEndNY: [2, 3],
      entryEndNY: [6, 9],
      minRangeATR: [1.5, 2.0, 2.5],
      maxRangeATR: [10],
      breakoutBufferATR: [0.15, 0.25, 0.35],
      slAtrCap: [0, 3],
      tp1R: [1.0],
      tp2R: [2.0, 3.0],
      partialPct: [50, 60],
      newsFilter: [1],
      useTrendFilter: [0],
      maxTradesPerDay: [1],
      direction: ['both']
    },
    NY_WICK: {
      sessionHourNY: [8, 9],
      direction: ['both', 'sell', 'buy'],
      requireSweep: [true, false],
      minWickPips: [5, 10, 15],
      tpMode: ['candleLow', 'rr'],
      rr: [1.5, 2],
      useTrendFilter: [true, false],
      newsFilter: [0, 1]
    },
    FVG_PULLBACK: {
      emaFast: [20, 34],
      emaSlow: [50, 100],
      minGapPips: [3, 5, 8],
      rr: [1.5, 2, 2.5],
      useSessionFilter: [true],
      sessionStartNY: [2, 7],
      sessionEndNY: [11],
      newsFilter: [0, 1],
      direction: ['both']
    },
    T3_RF: {
      t3Length: [8, 12],
      t3Factor: [0.7],
      rfPeriod: [50, 100],
      rfMult: [2.5, 3.5],
      atrMult: [1.5, 2, 3],
      rr: [2, 3, 3.8],
      closeOnReversal: [true, false],
      direction: ['both'],
      newsFilter: [0, 1]
    }
  };

  function* combos(space) {
    const keys = Object.keys(space);
    const idx = keys.map(() => 0);
    while (true) {
      const c = {};
      keys.forEach((k, j) => c[k] = space[k][idx[j]]);
      yield c;
      let j = keys.length - 1;
      while (j >= 0) {
        idx[j]++;
        if (idx[j] < space[keys[j]].length) break;
        idx[j] = 0; j--;
      }
      if (j < 0) return;
    }
  }

  function countCombos(space) {
    return Object.values(space).reduce((a, v) => a * v.length, 1);
  }

  // Puntuación de robustez: prioriza PF y estabilidad, penaliza DD y pocas muestras
  function score(r) {
    if (r.totalTrades < 30) return -1e9;
    const pf = Math.min(r.profitFactor, 3);
    const ddPenalty = r.maxDrawdownPct / 100;
    const years = Object.values(r.byYear);
    const posYears = years.filter(y => y.pnl > 0).length;
    const yearConsistency = years.length ? posYears / years.length : 0;
    return (pf - 1) * 2 + yearConsistency * 1.5 - ddPenalty * 1.2 + Math.min(r.netProfitPct, 200) / 200;
  }

  async function optimize(strategy, baseParams, onProgress) {
    const space = SPACES[strategy];
    if (!space) throw new Error('El optimizador no soporta esta estrategia (Grid es demasiado dependiente del rango elegido)');
    const total = countCombos(space);
    const results = [];
    let done = 0;
    for (const combo of combos(space)) {
      const params = { ...baseParams, ...combo };
      // coherencias
      if (params.emaFast >= params.emaSlow) { done++; continue; }
      try {
        const r = Engine.run(strategy, params);
        results.push({
          combo, score: score(r),
          winRate: r.winRate, profitFactor: r.profitFactor,
          netProfitPct: r.netProfitPct, maxDrawdownPct: r.maxDrawdownPct,
          totalTrades: r.totalTrades,
          posYears: Object.values(r.byYear).filter(y => y.pnl > 0).length,
          totalYears: Object.keys(r.byYear).length
        });
      } catch (e) { /* combo inválido */ }
      done++;
      if (done % 10 === 0) {
        onProgress && onProgress(done, total);
        await new Promise(rs => setTimeout(rs, 0)); // ceder al UI
      }
    }
    onProgress && onProgress(total, total);
    results.sort((a, b) => b.score - a.score);
    return { results: results.slice(0, 10), total };
  }

  return { optimize, countCombos, SPACES };
})();
