import { Hono } from 'hono'
import { generateMQL4, generateMQL5, DEFAULT_PARAMS, type NYWickParams } from './ea'

const app = new Hono()

// ---------- API: descarga de Expert Advisor ----------
app.get('/api/ea/:version', (c) => {
  const version = c.req.param('version') // mq4 | mq5
  if (version !== 'mq4' && version !== 'mq5') return c.text('Versión inválida', 400)

  let params: NYWickParams = { ...DEFAULT_PARAMS }
  const raw = c.req.query('params')
  if (raw) {
    try {
      const parsed = JSON.parse(raw)
      params = { ...DEFAULT_PARAMS, ...parsed }
    } catch { /* usar defaults */ }
  }
  const code = version === 'mq5' ? generateMQL5(params) : generateMQL4(params)
  return new Response(code, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="NYWick4H_EA.${version}"`
    }
  })
})

// ---------- Página principal ----------
app.get('/', (c) => {
  return c.html(`<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>FX Bot Lab — Backtester y Generador de EA para MetaTrader</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🤖</text></svg>">
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@6.4.0/css/all.min.css" rel="stylesheet">
<style>
  body { font-family: ui-sans-serif, system-ui, sans-serif; }
  ::-webkit-scrollbar { width: 8px; height: 8px; }
  ::-webkit-scrollbar-thumb { background: #334155; border-radius: 4px; }
</style>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen">

<header class="border-b border-slate-800 bg-slate-900/60 backdrop-blur sticky top-0 z-20">
  <div class="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between flex-wrap gap-3">
    <div class="flex items-center gap-3">
      <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-cyan-600 flex items-center justify-center">
        <i class="fas fa-robot text-white"></i>
      </div>
      <div>
        <h1 class="text-lg font-bold leading-tight">FX Bot Lab</h1>
        <p class="text-xs text-slate-400">Backtester EURUSD + Generador de EA para MetaTrader 4/5</p>
      </div>
    </div>
    <div id="data-status" class="text-xs text-slate-400"><i class="fas fa-spinner fa-spin mr-1.5"></i>Cargando datos históricos…</div>
  </div>
</header>

<main class="max-w-7xl mx-auto px-4 py-6 space-y-6">

  <!-- Aviso de riesgo -->
  <section id="risk-warning" class="rounded-xl border border-amber-800/60 bg-amber-900/20 p-4 text-sm text-amber-200/90">
    <i class="fas fa-triangle-exclamation mr-2"></i>
    <b>Aviso de riesgo:</b> el trading de divisas conlleva alto riesgo de pérdida de capital. Un backtest usa datos históricos y <b>no garantiza resultados futuros</b> (no incluye deslizamiento, noticias ni condiciones cambiantes del broker). Usa siempre una <b>cuenta demo</b> antes de operar con dinero real. Esto no es asesoramiento financiero.
  </section>

  <div class="grid lg:grid-cols-3 gap-6">

    <!-- Panel de configuración -->
    <section id="config-panel" class="lg:col-span-1 space-y-4">
      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <h2 class="font-bold text-base mb-3"><i class="fas fa-sliders text-emerald-400 mr-2"></i>1. Estrategia</h2>
        <select id="strategy-select" class="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm focus:border-emerald-500 outline-none">
          <option value="NY_WICK">⭐ NY Wick 4H (Tu estrategia)</option>
          <option value="FVG_PULLBACK">FVG Pullback (Video 1)</option>
          <option value="GRID">Grid Trading (Video 2)</option>
          <option value="T3_RF">T3 + Range Filter (Video 3)</option>
        </select>
        <p id="strategy-desc" class="text-xs text-slate-400 mt-3 leading-relaxed"></p>
      </div>

      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <h2 class="font-bold text-base mb-2"><i class="fas fa-gear text-emerald-400 mr-2"></i>2. Parámetros de la estrategia</h2>
        <div id="strategy-fields"></div>
      </div>

      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <h2 class="font-bold text-base mb-2"><i class="fas fa-wallet text-emerald-400 mr-2"></i>3. Cuenta y periodo</h2>
        <div id="common-fields"></div>
      </div>

      <button id="run-btn" disabled class="w-full bg-gradient-to-r from-emerald-500 to-cyan-600 hover:from-emerald-400 hover:to-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-3.5 rounded-xl transition text-sm shadow-lg shadow-emerald-900/40">
        <i class="fas fa-play mr-2"></i>Ejecutar Backtest
      </button>

      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <h2 class="font-bold text-base mb-2"><i class="fas fa-download text-cyan-400 mr-2"></i>4. Bot para MetaTrader</h2>
        <p class="text-xs text-slate-400 mb-3 leading-relaxed">Descarga el Expert Advisor con <b>tus parámetros actuales</b> ya configurados. Instálalo en MT4/MT5 para operar automáticamente (primero en demo).</p>
        <p id="ea-strategy-note" class="hidden text-xs text-amber-300/90 mb-3"><i class="fas fa-circle-info mr-1"></i>El EA descargable implementa la estrategia <b>NY Wick 4H</b>. Selecciónala arriba para que los parámetros descargados coincidan con tu backtest.</p>
        <div class="grid grid-cols-2 gap-3">
          <button id="dl-mq4" class="bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg py-2.5 text-sm font-medium transition"><i class="fas fa-file-code mr-1.5 text-cyan-400"></i>MT4 (.mq4)</button>
          <button id="dl-mq5" class="bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg py-2.5 text-sm font-medium transition"><i class="fas fa-file-code mr-1.5 text-emerald-400"></i>MT5 (.mq5)</button>
        </div>
      </div>
    </section>

    <!-- Panel de resultados -->
    <section class="lg:col-span-2 space-y-4">
      <div id="results-section" class="hidden space-y-4">
        <div id="verdict"></div>
        <div id="metrics-grid" class="grid grid-cols-2 md:grid-cols-5 gap-3"></div>

        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <h3 class="font-bold text-sm mb-3"><i class="fas fa-chart-line text-emerald-400 mr-2"></i>Curva de Equity</h3>
          <div class="h-72"><canvas id="equity-chart"></canvas></div>
        </div>

        <div class="grid md:grid-cols-2 gap-4">
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <h3 class="font-bold text-sm mb-3"><i class="fas fa-chart-column text-cyan-400 mr-2"></i>Resultado por año</h3>
            <div class="h-56"><canvas id="year-chart"></canvas></div>
          </div>
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-auto">
            <h3 class="font-bold text-sm mb-3"><i class="fas fa-calendar text-cyan-400 mr-2"></i>Detalle anual</h3>
            <table id="year-table" class="w-full text-sm"></table>
          </div>
        </div>

        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h3 class="font-bold text-sm"><i class="fas fa-list text-emerald-400 mr-2"></i>Historial de trades <span id="trades-count-note" class="text-xs text-slate-500 font-normal ml-2"></span></h3>
            <button id="export-csv" class="text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg px-3 py-1.5 transition"><i class="fas fa-file-csv mr-1.5 text-emerald-400"></i>Exportar CSV</button>
          </div>
          <div class="overflow-auto max-h-96">
            <table id="trades-table" class="w-full text-xs whitespace-nowrap"></table>
          </div>
        </div>
      </div>

      <!-- Guía inicial -->
      <div id="intro-panel" class="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h2 class="font-bold text-lg"><i class="fas fa-graduation-cap text-emerald-400 mr-2"></i>Cómo funciona</h2>
        <ol class="space-y-3 text-sm text-slate-300">
          <li class="flex gap-3"><span class="w-6 h-6 rounded-full bg-emerald-900/60 text-emerald-300 flex items-center justify-center text-xs font-bold shrink-0">1</span><span><b>Elige y configura una estrategia.</b> Incluye tu estrategia NY Wick 4H (vela de las 9am NY con barrido de mecha, R:R 1:2) y 3 estrategias extraídas de tus videos, adaptadas a EURUSD.</span></li>
          <li class="flex gap-3"><span class="w-6 h-6 rounded-full bg-emerald-900/60 text-emerald-300 flex items-center justify-center text-xs font-bold shrink-0">2</span><span><b>Ejecuta el backtest.</b> Simula la estrategia sobre velas reales de EURUSD (Dukascopy) desde 2019/2020 hasta hoy: verás cómo le habría ido año a año, con drawdown, win rate y cada trade.</span></li>
          <li class="flex gap-3"><span class="w-6 h-6 rounded-full bg-emerald-900/60 text-emerald-300 flex items-center justify-center text-xs font-bold shrink-0">3</span><span><b>Descarga el Expert Advisor.</b> Genera el bot .mq4/.mq5 con tus parámetros y cárgalo en MetaTrader: <span class="text-slate-400">Archivo → Abrir carpeta de datos → MQL4/MQL5 → Experts → compila en MetaEditor (F7) → arrástralo al gráfico EURUSD H1 con "Algo Trading" activado.</span></span></li>
          <li class="flex gap-3"><span class="w-6 h-6 rounded-full bg-emerald-900/60 text-emerald-300 flex items-center justify-center text-xs font-bold shrink-0">4</span><span><b>Valida en demo.</b> Deja el bot en una cuenta demo 1-3 meses y compara con el backtest antes de considerar dinero real.</span></span></li>
        </ol>
        <div class="text-xs text-slate-500 border-t border-slate-800 pt-4">
          <b class="text-slate-400">Estrategias de tus videos:</b>
          Video 1 (short): FVG + tendencia antes de apertura NY (Nasdaq M5/M15) → adaptada a EURUSD H1 ·
          Video 2: Grid trading Pionex en cripto → adaptada a rango EURUSD ·
          Video 3: DavidTech T3+Range Filter en oro 1H → adaptada a EURUSD H1.
        </div>
      </div>
    </section>
  </div>
</main>

<footer class="border-t border-slate-800 mt-8">
  <div class="max-w-7xl mx-auto px-4 py-5 text-xs text-slate-500 flex flex-wrap gap-2 justify-between">
    <span>FX Bot Lab · Datos históricos: Dukascopy (BID, H1) · Simulación educativa</span>
    <span>El trading conlleva riesgo. No es asesoramiento financiero.</span>
  </div>
</footer>

<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
<script src="/static/engine.js"></script>
<script src="/static/app.js"></script>
</body>
</html>`)
})

export default app
