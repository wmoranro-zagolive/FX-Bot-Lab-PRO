#!/usr/bin/env node
/**
 * FX Bot Lab PRO — Re-validación automática de estrategias
 * Ejecuta el MISMO motor de backtest de la web (engine.js) contra los
 * datos recién actualizados y comprueba la salud de cada estrategia.
 *
 * Genera scripts/health_report.json y muestra el resumen.
 * Sale con código 1 si alguna estrategia se degradó (para que el
 * workflow marque el aviso), pero los datos ya quedaron actualizados.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.dirname(__dirname);
const DATA = path.join(ROOT, 'public', 'static', 'data');

global.fetch = async (url) => ({
  ok: true,
  json: async () => JSON.parse(fs.readFileSync(path.join(DATA, url.split('/').pop()), 'utf8'))
});
const code = fs.readFileSync(path.join(ROOT, 'public', 'static', 'engine.js'), 'utf8');
eval(code.replace('const Engine', 'globalThis.Engine'));

// Estrategias vigiladas con sus configs validadas y umbrales mínimos de salud
const WATCH = [
  {
    strategy: 'MEGA', label: '👑 MEGA GANADORA',
    params: { oroRiskPct: 0.7, lbRiskPct: 1.0, dailyLossLimitPct: 2, streakBrake: 3 },
    min: { profitFactor: 1.10, maxDrawdownPct: 20 }
  },
  {
    strategy: 'DEPREDADOR', label: '🔥 DEPREDADOR',
    params: { oroRiskPct: 0.9, lbRiskPct: 2.2, maxStack: 3, boostAfterWins: 0, boostMult: 1,
              dailyLossLimitPct: 2, streakBrake: 4, oroMaxTradesPerDay: 2, lbMaxTradesPerDay: 2,
              oroTp2R: 3, lbTp2R: 3, lbEntryEndNY: 9, lbMinRangeATR: 2, oroPartialPct: 40, lbPartialPct: 50 },
    min: { profitFactor: 1.15, maxDrawdownPct: 45 }
  },
  {
    strategy: 'CAMALEON', label: '🦎 CAMALEÓN',
    params: { oroRiskPct: 0.9, lbRiskPct: 2.2, maxStack: 3, boostAfterWins: 0, boostMult: 1,
              dailyLossLimitPct: 2, streakBrake: 4, oroMaxTradesPerDay: 2, lbMaxTradesPerDay: 2,
              oroTp2R: 3, lbTp2R: 3, lbEntryEndNY: 9, lbMinRangeATR: 2, oroPartialPct: 40, lbPartialPct: 50,
              adaptUpMult: 1.3, adaptDownMult: 0.85, adaptThresholdPct: 0.25 },
    min: { profitFactor: 1.15, maxDrawdownPct: 45 }
  },
  {
    strategy: 'TURBO', label: '🚀 TURBO ×2',
    params: { oroRiskPct: 1.8, lbRiskPct: 4.4, maxStack: 3, boostAfterWins: 0, boostMult: 1,
              dailyLossLimitPct: 4, streakBrake: 4, oroMaxTradesPerDay: 2, lbMaxTradesPerDay: 2,
              oroTp2R: 3, lbTp2R: 3, lbEntryEndNY: 9, lbMinRangeATR: 2, oroPartialPct: 40, lbPartialPct: 50 },
    min: { profitFactor: 1.10, maxDrawdownPct: 65 }
  },
  {
    strategy: 'LONDON_BREAKOUT', label: '🌅 Ruptura de Londres',
    params: { rangeStartNY: 20, rangeEndNY: 2, entryEndNY: 9, minRangeATR: 2, maxRangeATR: 10,
              breakoutBufferATR: 0.25, slAtrCap: 0, tp1R: 1, tp2R: 3, partialPct: 50,
              useTrendFilter: 0, maxTradesPerDay: 1, maxSlPips: 100000, maxHoursInTrade: 48 },
    min: { profitFactor: 1.20, maxDrawdownPct: 15 }
  },
  {
    strategy: 'ORO_TOTAL', label: '🏆 ORO TOTAL',
    params: { emaTrendFast: 50, emaTrendSlow: 200, emaPullback: 21, pullbackZoneATR: 0.5,
              rejectionPct: 50, rsiBuyMin: 55, rsiSellMax: 45, atrMultSL: 2.5, tp1R: 1, tp2R: 3,
              partialPct: 50, sessionStartNY: 2, sessionEndNY: 11, maxTradesPerDay: 2,
              maxSlPips: 100000, maxHoursInTrade: 72 },
    min: { profitFactor: 1.05, maxDrawdownPct: 25 }
  },
];

(async () => {
  await Engine.loadData('XAUUSD', 'x/XAUUSD_H1.json');
  const D = Engine.getData('XAUUSD');
  const lastDate = Engine.fmtDate(D.ts[D.n - 1]);
  const to = lastDate.slice(0, 10);
  console.log(`Datos XAUUSD: ${D.n} velas, última: ${lastDate}\n`);

  const base = { from: '2020-01-01', to, initialBalance: 10000, riskPct: 1,
                 fixedLots: 0, spreadPips: 2.5, direction: 'both', newsFilter: 1 };

  const report = { generatedAt: new Date().toISOString(), dataLastCandle: lastDate, results: [] };
  let degraded = false;

  for (const w of WATCH) {
    const r = Engine.run(w.strategy, { ...base, ...w.params });
    const years = Object.entries(r.byYear);
    const posYears = years.filter(([, d]) => d.pnl > 0).length;
    const healthy = r.profitFactor >= w.min.profitFactor && r.maxDrawdownPct <= w.min.maxDrawdownPct;
    if (!healthy) degraded = true;
    const row = {
      strategy: w.strategy, label: w.label, healthy,
      netProfit: +r.netProfit.toFixed(0), netPct: +(r.netProfit / 100).toFixed(1),
      winRate: +r.winRate.toFixed(1), profitFactor: +r.profitFactor.toFixed(2),
      maxDrawdownPct: +r.maxDrawdownPct.toFixed(1), totalTrades: r.totalTrades,
      posYears: `${posYears}/${years.length}`,
      byYear: Object.fromEntries(years.map(([y, d]) => [y, +d.pnl.toFixed(0)])),
      thresholds: w.min
    };
    report.results.push(row);
    const icon = healthy ? '✅' : '⚠️ DEGRADADA';
    console.log(`${icon} ${w.label}: Net $${row.netProfit} (+${row.netPct}%) | PF ${row.profitFactor} | DD ${row.maxDrawdownPct}% | años+ ${row.posYears} | N ${row.totalTrades}`);
  }

  fs.writeFileSync(path.join(__dirname, 'health_report.json'), JSON.stringify(report, null, 2));
  console.log(`\nInforme guardado en scripts/health_report.json`);
  if (degraded) {
    console.log('\n⚠️ ATENCIÓN: alguna estrategia cayó por debajo de sus umbrales de salud. Revisar antes de seguir operando en real.');
    process.exit(1);
  }
  console.log('\n✅ Todas las estrategias siguen sanas con los datos frescos.');
})().catch(e => { console.error('ERROR:', e.message); process.exit(2); });
