/* ============================================================
   FX BOT LAB — Interfaz de usuario
   ============================================================ */

const STRATEGIES = {
  NY_WICK: {
    name: 'NY Wick 4H (Tu estrategia)',
    desc: 'Sesión New York: vela 4H de las 9am NY. Si barre el low/high de la vela anterior y cierra de vuelta (mecha), entra en contra hasta el extremo de la mecha o con R:R fijo 1:2.',
    fields: [
      { k: 'sessionHourNY', label: 'Hora apertura vela 4H (NY)', type: 'number', def: 9, min: 0, max: 20 },
      { k: 'direction', label: 'Dirección', type: 'select', def: 'both', opts: { both: 'Compras y Ventas', sell: 'Solo Ventas', buy: 'Solo Compras' } },
      { k: 'requireSweep', label: 'Exigir barrido del extremo previo (sweep)', type: 'checkbox', def: true },
      { k: 'minWickPips', label: 'Mecha mínima (pips)', type: 'number', def: 5, min: 0, max: 100 },
      { k: 'wickBodyRatio', label: 'Ratio mecha/cuerpo mínimo (sin sweep)', type: 'number', def: 1.0, step: 0.1 },
      { k: 'tpMode', label: 'Take Profit', type: 'select', def: 'candleLow', opts: { candleLow: 'Extremo de la vela señal (low/high)', rr: 'R:R fijo' } },
      { k: 'slMode', label: 'Stop Loss', type: 'select', def: 'extreme', opts: { extreme: 'Extremo opuesto de la vela + buffer', fixedRR: 'Derivado del TP para respetar R:R' } },
      { k: 'rr', label: 'Ratio Riesgo:Beneficio (1:X)', type: 'number', def: 2, step: 0.1, min: 0.1 },
      { k: 'bufferPips', label: 'Buffer del SL (pips)', type: 'number', def: 2, min: 0 },
      { k: 'maxSlPips', label: 'SL máximo permitido (pips)', type: 'number', def: 60, min: 5 },
      { k: 'oneTradePerDay', label: 'Máximo 1 trade por día', type: 'checkbox', def: true },
      { k: 'maxHoursInTrade', label: 'Cierre forzado tras N horas (0 = nunca)', type: 'number', def: 48, min: 0 },
    ]
  },
  FVG_PULLBACK: {
    name: 'FVG Pullback (Video 1 — adaptada)',
    desc: 'Del video del short: tendencia por EMAs + entrada con orden límite en Fair Value Gap a favor de tendencia. Adaptada de Nasdaq M5/M15 a EURUSD H1.',
    fields: [
      { k: 'emaFast', label: 'EMA rápida (tendencia)', type: 'number', def: 20, min: 2 },
      { k: 'emaSlow', label: 'EMA lenta (tendencia)', type: 'number', def: 50, min: 5 },
      { k: 'minGapPips', label: 'Tamaño mínimo del FVG (pips)', type: 'number', def: 3, min: 0 },
      { k: 'direction', label: 'Dirección', type: 'select', def: 'both', opts: { both: 'Compras y Ventas', buy: 'Solo Compras', sell: 'Solo Ventas' } },
      { k: 'rr', label: 'Ratio Riesgo:Beneficio (1:X)', type: 'number', def: 1.5, step: 0.1 },
      { k: 'bufferPips', label: 'Buffer del SL (pips)', type: 'number', def: 2, min: 0 },
      { k: 'orderTtlHours', label: 'Vigencia orden límite (horas)', type: 'number', def: 12, min: 1 },
      { k: 'useSessionFilter', label: 'Filtrar por sesión NY', type: 'checkbox', def: true },
      { k: 'sessionStartNY', label: 'Inicio ventana (hora NY)', type: 'number', def: 7, min: 0, max: 23 },
      { k: 'sessionEndNY', label: 'Fin ventana (hora NY)', type: 'number', def: 11, min: 1, max: 24 },
      { k: 'maxSlPips', label: 'SL máximo (pips)', type: 'number', def: 50, min: 5 },
      { k: 'oneTradePerDay', label: 'Máximo 1 trade por día', type: 'checkbox', def: false },
      { k: 'maxHoursInTrade', label: 'Cierre forzado tras N horas (0 = nunca)', type: 'number', def: 48, min: 0 },
    ]
  },
  GRID: {
    name: 'Grid Trading (Video 2 — adaptada)',
    desc: 'Del video de Pionex: rejilla de compra/venta en un rango. Adaptada de cripto a EURUSD: compra en niveles inferiores, vende un nivel arriba. ⚠️ Sin stop loss — riesgo alto si el precio sale del rango.',
    fields: [
      { k: 'gridLow', label: 'Límite inferior del rango (precio)', type: 'number', def: 1.02, step: 0.001 },
      { k: 'gridHigh', label: 'Límite superior del rango (precio)', type: 'number', def: 1.20, step: 0.001 },
      { k: 'gridCount', label: 'Número de niveles (grids)', type: 'number', def: 60, min: 5, max: 300 },
      { k: 'investPerGrid', label: 'Inversión por nivel (USD)', type: 'number', def: 100, min: 10 },
    ]
  },
  T3_RF: {
    name: 'T3 + Range Filter (Video 3 — adaptada)',
    desc: 'Del video DavidTech: T3 Moving Average + Range Filter de Donovan Wall + SL por ATR y R:R alto. Adaptada de XAUUSD a EURUSD H1.',
    fields: [
      { k: 't3Length', label: 'T3 Length', type: 'number', def: 8, min: 2 },
      { k: 't3Factor', label: 'T3 Factor', type: 'number', def: 0.7, step: 0.05 },
      { k: 'rfPeriod', label: 'Range Filter — periodo', type: 'number', def: 50, min: 5 },
      { k: 'rfMult', label: 'Range Filter — multiplicador', type: 'number', def: 2.5, step: 0.1 },
      { k: 'atrLength', label: 'ATR Length', type: 'number', def: 14, min: 2 },
      { k: 'atrMult', label: 'SL = ATR ×', type: 'number', def: 2, step: 0.1 },
      { k: 'rr', label: 'Ratio Riesgo:Beneficio (1:X)', type: 'number', def: 3.8, step: 0.1 },
      { k: 'direction', label: 'Dirección', type: 'select', def: 'both', opts: { both: 'Compras y Ventas', buy: 'Solo Compras (como el video)', sell: 'Solo Ventas' } },
      { k: 'closeOnReversal', label: 'Cerrar al revertir la señal', type: 'checkbox', def: true },
      { k: 'maxSlPips', label: 'SL máximo (pips)', type: 'number', def: 80, min: 5 },
    ]
  }
};

const COMMON_FIELDS = [
  { k: 'from', label: 'Desde', type: 'date', def: '2020-01-01' },
  { k: 'to', label: 'Hasta', type: 'date', def: '2026-04-30' },
  { k: 'initialBalance', label: 'Balance inicial (USD)', type: 'number', def: 10000, min: 100 },
  { k: 'riskPct', label: 'Riesgo por trade (%)', type: 'number', def: 1, step: 0.1, min: 0.1, max: 10 },
  { k: 'fixedLots', label: 'Lotes fijos (0 = usar % riesgo)', type: 'number', def: 0, step: 0.01, min: 0 },
  { k: 'spreadPips', label: 'Spread (pips)', type: 'number', def: 1.0, step: 0.1, min: 0 },
];

let equityChart = null, yearChart = null;
let lastResult = null;

function el(id) { return document.getElementById(id); }

function buildField(f, prefix) {
  const id = `${prefix}_${f.k}`;
  if (f.type === 'checkbox') {
    return `<label class="flex items-center gap-2 py-1.5 cursor-pointer">
      <input type="checkbox" id="${id}" ${f.def ? 'checked' : ''} class="accent-emerald-500 w-4 h-4">
      <span class="text-sm text-slate-300">${f.label}</span></label>`;
  }
  if (f.type === 'select') {
    const opts = Object.entries(f.opts).map(([v, t]) => `<option value="${v}" ${v === f.def ? 'selected' : ''}>${t}</option>`).join('');
    return `<label class="block py-1.5"><span class="text-xs text-slate-400 block mb-1">${f.label}</span>
      <select id="${id}" class="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 outline-none">${opts}</select></label>`;
  }
  const extra = ['min', 'max', 'step'].map(a => f[a] !== undefined ? `${a}="${f[a]}"` : '').join(' ');
  return `<label class="block py-1.5"><span class="text-xs text-slate-400 block mb-1">${f.label}</span>
    <input type="${f.type}" id="${id}" value="${f.def}" ${extra} class="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-emerald-500 outline-none"></label>`;
}

function renderStrategyFields() {
  const s = el('strategy-select').value;
  const spec = STRATEGIES[s];
  el('strategy-desc').textContent = spec.desc;
  el('strategy-fields').innerHTML = spec.fields.map(f => buildField(f, 's')).join('');
  el('ea-strategy-note').classList.toggle('hidden', s === 'NY_WICK');
}

function collectParams() {
  const s = el('strategy-select').value;
  const p = {};
  for (const f of COMMON_FIELDS) {
    const v = el(`c_${f.k}`);
    p[f.k] = f.type === 'number' ? parseFloat(v.value) : v.value;
  }
  for (const f of STRATEGIES[s].fields) {
    const v = el(`s_${f.k}`);
    p[f.k] = f.type === 'checkbox' ? v.checked : f.type === 'number' ? parseFloat(v.value) : v.value;
  }
  // defaults de seguridad
  p.maxSlPips = p.maxSlPips ?? 100;
  p.maxHoursInTrade = p.maxHoursInTrade ?? 0;
  p.allowMultiple = false;
  p.fallbackTpPips = 20;
  return { strategy: s, params: p };
}

function fmt(n, d = 2) { return n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function fmtUsd(n) { return (n < 0 ? '-$' : '$') + fmt(Math.abs(n)); }

function runBacktest() {
  const btn = el('run-btn');
  btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Ejecutando…';
  setTimeout(() => {
    try {
      const { strategy, params } = collectParams();
      const r = Engine.run(strategy, params);
      lastResult = r;
      renderResults(r);
      el('results-section').classList.remove('hidden');
      el('results-section').scrollIntoView({ behavior: 'smooth' });
    } catch (e) {
      alert('Error: ' + e.message);
      console.error(e);
    } finally {
      btn.disabled = false; btn.innerHTML = '<i class="fas fa-play mr-2"></i>Ejecutar Backtest';
    }
  }, 50);
}

function metricCard(label, value, cls = '', sub = '') {
  return `<div class="bg-slate-800/60 border border-slate-700/60 rounded-xl p-4">
    <div class="text-xs text-slate-400 uppercase tracking-wide">${label}</div>
    <div class="text-xl font-bold mt-1 ${cls}">${value}</div>
    ${sub ? `<div class="text-xs text-slate-500 mt-0.5">${sub}</div>` : ''}</div>`;
}

function renderResults(r) {
  const pos = r.netProfit >= 0;
  el('metrics-grid').innerHTML = [
    metricCard('Beneficio Neto', fmtUsd(r.netProfit), pos ? 'text-emerald-400' : 'text-red-400', `${pos ? '+' : ''}${fmt(r.netProfitPct)}%`),
    metricCard('Balance Final', fmtUsd(r.finalBalance), 'text-slate-100', `Inicial: ${fmtUsd(r.initialBalance)}`),
    metricCard('Trades', r.totalTrades, 'text-slate-100', `${r.wins} ganados / ${r.losses} perdidos`),
    metricCard('Win Rate', fmt(r.winRate, 1) + '%', r.winRate >= 50 ? 'text-emerald-400' : 'text-amber-400'),
    metricCard('Profit Factor', r.profitFactor === Infinity ? '∞' : fmt(r.profitFactor), r.profitFactor >= 1.3 ? 'text-emerald-400' : r.profitFactor >= 1 ? 'text-amber-400' : 'text-red-400'),
    metricCard('Drawdown Máx.', fmt(r.maxDrawdownPct, 1) + '%', r.maxDrawdownPct < 15 ? 'text-emerald-400' : r.maxDrawdownPct < 30 ? 'text-amber-400' : 'text-red-400'),
    metricCard('Ganancia Media', fmtUsd(r.avgWin), 'text-emerald-400'),
    metricCard('Pérdida Media', fmtUsd(-r.avgLoss), 'text-red-400'),
    metricCard('Expectativa/Trade', fmtUsd(r.expectancy), r.expectancy >= 0 ? 'text-emerald-400' : 'text-red-400'),
    metricCard('Racha Pérdidas Máx.', r.maxLossStreak, 'text-slate-100'),
  ].join('');

  // Veredicto
  const verdict = el('verdict');
  if (r.totalTrades < 10) {
    verdict.className = 'rounded-xl p-4 border bg-slate-800/60 border-slate-600 text-slate-300';
    verdict.innerHTML = '<i class="fas fa-circle-info mr-2"></i><b>Muestra insuficiente:</b> menos de 10 trades. Ajusta parámetros o amplía el rango de fechas.';
  } else if (r.netProfit > 0 && r.profitFactor >= 1.3 && r.maxDrawdownPct < 25) {
    verdict.className = 'rounded-xl p-4 border bg-emerald-900/30 border-emerald-700 text-emerald-200';
    verdict.innerHTML = `<i class="fas fa-check-circle mr-2"></i><b>Estrategia prometedora en el histórico:</b> rentable con Profit Factor ${fmt(r.profitFactor)} y drawdown controlado. Recuerda: rendimiento pasado no garantiza resultados futuros. Prueba en demo antes de usar dinero real.`;
  } else if (r.netProfit > 0) {
    verdict.className = 'rounded-xl p-4 border bg-amber-900/30 border-amber-700 text-amber-200';
    verdict.innerHTML = `<i class="fas fa-triangle-exclamation mr-2"></i><b>Rentable pero frágil:</b> ganó dinero pero el Profit Factor (${fmt(r.profitFactor)}) o el drawdown (${fmt(r.maxDrawdownPct, 1)}%) sugieren riesgo elevado. Optimiza parámetros antes de operar en real.`;
  } else {
    verdict.className = 'rounded-xl p-4 border bg-red-900/30 border-red-700 text-red-200';
    verdict.innerHTML = `<i class="fas fa-times-circle mr-2"></i><b>No rentable en este periodo:</b> la estrategia perdió ${fmtUsd(-r.netProfit)} con esta configuración. Prueba otros parámetros (dirección, R:R, filtros) o revisa la lógica.`;
  }

  renderEquityChart(r);
  renderYearTable(r);
  renderTrades(r);
}

function renderEquityChart(r) {
  const ctx = el('equity-chart').getContext('2d');
  if (equityChart) equityChart.destroy();
  const labels = r.equityCurve.map(p => new Date(p.t * 1000).toISOString().slice(0, 10));
  equityChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Equity (USD)',
        data: r.equityCurve.map(p => p.v),
        borderColor: r.netProfit >= 0 ? '#34d399' : '#f87171',
        backgroundColor: (r.netProfit >= 0 ? 'rgba(52,211,153,0.08)' : 'rgba(248,113,113,0.08)'),
        fill: true, pointRadius: 0, borderWidth: 2, tension: 0.15
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#64748b', maxTicksLimit: 10 }, grid: { color: 'rgba(100,116,139,0.1)' } },
        y: { ticks: { color: '#64748b' }, grid: { color: 'rgba(100,116,139,0.1)' } }
      }
    }
  });
}

function renderYearTable(r) {
  const years = Object.keys(r.byYear).sort();
  const ctx = el('year-chart').getContext('2d');
  if (yearChart) yearChart.destroy();
  yearChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: years,
      datasets: [{
        label: 'P&L por año (USD)',
        data: years.map(y => r.byYear[y].pnl),
        backgroundColor: years.map(y => r.byYear[y].pnl >= 0 ? 'rgba(52,211,153,0.7)' : 'rgba(248,113,113,0.7)')
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#64748b' }, grid: { display: false } },
        y: { ticks: { color: '#64748b' }, grid: { color: 'rgba(100,116,139,0.1)' } }
      }
    }
  });
  el('year-table').innerHTML = `<tr class="text-slate-400 text-xs uppercase">
      <th class="text-left py-2 px-3">Año</th><th class="text-right py-2 px-3">Trades</th>
      <th class="text-right py-2 px-3">Win Rate</th><th class="text-right py-2 px-3">P&L</th></tr>` +
    years.map(y => {
      const d = r.byYear[y];
      return `<tr class="border-t border-slate-700/50">
        <td class="py-2 px-3 font-medium">${y}</td>
        <td class="py-2 px-3 text-right">${d.trades}</td>
        <td class="py-2 px-3 text-right">${fmt(d.wins / d.trades * 100, 1)}%</td>
        <td class="py-2 px-3 text-right font-medium ${d.pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}">${fmtUsd(d.pnl)}</td></tr>`;
    }).join('');
}

function renderTrades(r) {
  const rows = r.trades.slice(-300).reverse();
  el('trades-count-note').textContent = r.trades.length > 300 ? `Mostrando los últimos 300 de ${r.trades.length} trades` : `${r.trades.length} trades`;
  el('trades-table').innerHTML = `<tr class="text-slate-400 text-xs uppercase sticky top-0 bg-slate-900">
      <th class="text-left py-2 px-2">#</th><th class="text-left py-2 px-2">Dir</th>
      <th class="text-left py-2 px-2">Entrada</th><th class="text-left py-2 px-2">Salida</th>
      <th class="text-right py-2 px-2">Precio In</th><th class="text-right py-2 px-2">Precio Out</th>
      <th class="text-right py-2 px-2">Lotes</th><th class="text-right py-2 px-2">Pips</th>
      <th class="text-right py-2 px-2">P&L</th><th class="text-center py-2 px-2">Motivo</th>
      <th class="text-right py-2 px-2">Balance</th></tr>` +
    rows.map((t, i) => `<tr class="border-t border-slate-800 hover:bg-slate-800/40">
      <td class="py-1.5 px-2 text-slate-500">${r.trades.length - i}</td>
      <td class="py-1.5 px-2"><span class="px-1.5 py-0.5 rounded text-xs font-bold ${t.dir === 'buy' ? 'bg-emerald-900/60 text-emerald-300' : 'bg-red-900/60 text-red-300'}">${t.dir === 'buy' ? 'BUY' : 'SELL'}</span></td>
      <td class="py-1.5 px-2 text-slate-400 text-xs">${Engine.fmtDate(t.entryTs)}</td>
      <td class="py-1.5 px-2 text-slate-400 text-xs">${Engine.fmtDate(t.exitTs)}</td>
      <td class="py-1.5 px-2 text-right">${t.entry.toFixed(5)}</td>
      <td class="py-1.5 px-2 text-right">${t.exit.toFixed(5)}</td>
      <td class="py-1.5 px-2 text-right">${t.lots.toFixed(2)}</td>
      <td class="py-1.5 px-2 text-right ${t.pips >= 0 ? 'text-emerald-400' : 'text-red-400'}">${fmt(t.pips, 1)}</td>
      <td class="py-1.5 px-2 text-right font-medium ${t.pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}">${fmtUsd(t.pnl)}</td>
      <td class="py-1.5 px-2 text-center text-xs text-slate-400">${t.reason}</td>
      <td class="py-1.5 px-2 text-right text-slate-300">${fmtUsd(t.balance)}</td></tr>`).join('');
}

function downloadEA(version) {
  const { strategy, params } = collectParams();
  const q = new URLSearchParams({ strategy, params: JSON.stringify(params) });
  window.location.href = `/api/ea/${version}?${q.toString()}`;
}

function exportCsv() {
  if (!lastResult) return;
  const head = 'dir,entry_time_utc,exit_time_utc,entry,exit,sl,tp,lots,pips,pnl,reason,balance\n';
  const body = lastResult.trades.map(t =>
    [t.dir, Engine.fmtDate(t.entryTs), Engine.fmtDate(t.exitTs), t.entry.toFixed(5), t.exit.toFixed(5),
     t.sl ? t.sl.toFixed(5) : '', t.tp ? t.tp.toFixed(5) : '', t.lots.toFixed(2),
     t.pips.toFixed(1), t.pnl.toFixed(2), t.reason, t.balance.toFixed(2)].join(',')).join('\n');
  const blob = new Blob([head + body], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'backtest_trades.csv';
  a.click();
}

// ---------- Init ----------
window.addEventListener('DOMContentLoaded', async () => {
  el('common-fields').innerHTML = COMMON_FIELDS.map(f => buildField(f, 'c')).join('');
  renderStrategyFields();
  el('strategy-select').addEventListener('change', renderStrategyFields);
  el('run-btn').addEventListener('click', runBacktest);
  el('export-csv').addEventListener('click', exportCsv);
  el('dl-mq4').addEventListener('click', () => downloadEA('mq4'));
  el('dl-mq5').addEventListener('click', () => downloadEA('mq5'));

  try {
    const d = await Engine.loadData('/static/data/EURUSD_H1.json');
    const d0 = new Date(d.ts[0] * 1000).toISOString().slice(0, 10);
    const d1 = new Date(d.ts[d.n - 1] * 1000).toISOString().slice(0, 10);
    el('data-status').innerHTML = `<i class="fas fa-database mr-1.5 text-emerald-400"></i>${d.n.toLocaleString()} velas H1 de <b>EURUSD</b> · ${d0} → ${d1} · Fuente: Dukascopy`;
    el('run-btn').disabled = false;
  } catch (e) {
    el('data-status').innerHTML = `<i class="fas fa-triangle-exclamation mr-1.5 text-red-400"></i>Error cargando datos: ${e.message}`;
  }
});
