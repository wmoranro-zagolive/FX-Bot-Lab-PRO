import { Hono } from 'hono'
import { generateMQL4, generateMQL5, generateOroTotalMQL5, generateOroTotalMQL4, generateLondonBreakoutMQL5, generateLondonBreakoutMQL4, DEFAULT_PARAMS, DEFAULT_ORO, DEFAULT_LB, type NYWickParams, type OroTotalParams, type LondonBreakoutParams } from './ea'

const app = new Hono()

// ---------- API: descarga de Expert Advisor ----------
app.get('/api/ea/:version', (c) => {
  const version = c.req.param('version')
  if (version !== 'mq4' && version !== 'mq5') return c.text('Versión inválida', 400)
  const strategy = c.req.query('strategy') || 'NY_WICK'

  let parsed: Record<string, unknown> = {}
  const raw = c.req.query('params')
  if (raw) { try { parsed = JSON.parse(raw) } catch { /* defaults */ } }

  let code: string, fname: string
  if (strategy === 'ORO_TOTAL') {
    const p: OroTotalParams = { ...DEFAULT_ORO, ...parsed } as OroTotalParams
    code = version === 'mq5' ? generateOroTotalMQL5(p) : generateOroTotalMQL4(p)
    fname = `OroTotal_EA.${version}`
  } else if (strategy === 'LONDON_BREAKOUT') {
    const p: LondonBreakoutParams = { ...DEFAULT_LB, ...parsed } as LondonBreakoutParams
    code = version === 'mq5' ? generateLondonBreakoutMQL5(p) : generateLondonBreakoutMQL4(p)
    fname = `LondonBreakout_EA.${version}`
  } else {
    const p: NYWickParams = { ...DEFAULT_PARAMS, ...parsed } as NYWickParams
    code = version === 'mq5' ? generateMQL5(p) : generateMQL4(p)
    fname = `NYWick4H_EA.${version}`
  }
  return new Response(code, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fname}"`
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
<title>FX Bot Lab PRO — Laboratorio de Bots de Trading</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🏆</text></svg>">
<script src="/static/vendor/tailwind.js"></script>
<link href="/static/vendor/fontawesome.css" rel="stylesheet">
<style>
  body { font-family: ui-sans-serif, system-ui, sans-serif; }
  ::-webkit-scrollbar { width: 8px; height: 8px; }
  ::-webkit-scrollbar-thumb { background: #334155; border-radius: 4px; }
  .gold-gradient { background: linear-gradient(135deg, #f59e0b 0%, #fbbf24 40%, #d97706 100%); }
  .gold-text { background: linear-gradient(135deg, #fbbf24, #f59e0b); -webkit-background-clip: text; background-clip: text; color: transparent; }
  .step-glow { box-shadow: 0 0 24px rgba(251,191,36,0.12); }
</style>
</head>
<body class="bg-slate-950 text-slate-100 min-h-screen">

<header id="main-header" class="border-b border-slate-800 bg-slate-900/70 backdrop-blur sticky top-0 z-20">
  <div class="max-w-7xl mx-auto px-4 py-3.5 flex items-center justify-between flex-wrap gap-3">
    <div class="flex items-center gap-3">
      <div class="w-11 h-11 rounded-xl gold-gradient flex items-center justify-center shadow-lg shadow-amber-900/40">
        <i class="fas fa-crown text-slate-900 text-lg"></i>
      </div>
      <div>
        <h1 class="text-lg font-extrabold leading-tight">FX Bot Lab <span class="gold-text">PRO</span></h1>
        <p class="text-[11px] text-slate-400">Prueba estrategias en el pasado · Descarga tu bot para MetaTrader</p>
      </div>
    </div>
    <div id="data-status" class="text-xs text-slate-400"><i class="fas fa-spinner fa-spin mr-1.5"></i>Cargando datos…</div>
  </div>
</header>

<main class="max-w-7xl mx-auto px-4 py-6 space-y-6">

  <!-- Pasos visuales -->
  <section id="steps-banner" class="grid grid-cols-2 md:grid-cols-4 gap-3">
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex items-center gap-3">
      <span class="w-8 h-8 rounded-full gold-gradient text-slate-900 font-extrabold flex items-center justify-center shrink-0">1</span>
      <span class="text-xs text-slate-300 leading-snug"><b>Elige</b> mercado y estrategia</span>
    </div>
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex items-center gap-3">
      <span class="w-8 h-8 rounded-full gold-gradient text-slate-900 font-extrabold flex items-center justify-center shrink-0">2</span>
      <span class="text-xs text-slate-300 leading-snug"><b>Prueba</b> cómo le habría ido desde 2020</span>
    </div>
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex items-center gap-3">
      <span class="w-8 h-8 rounded-full gold-gradient text-slate-900 font-extrabold flex items-center justify-center shrink-0">3</span>
      <span class="text-xs text-slate-300 leading-snug"><b>Optimiza</b> con 1 clic (busca lo mejor solo)</span>
    </div>
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex items-center gap-3">
      <span class="w-8 h-8 rounded-full gold-gradient text-slate-900 font-extrabold flex items-center justify-center shrink-0">4</span>
      <span class="text-xs text-slate-300 leading-snug"><b>Descarga</b> tu bot para MetaTrader</span>
    </div>
  </section>

  <div class="grid lg:grid-cols-3 gap-6">

    <!-- Panel de configuración -->
    <section id="config-panel" class="lg:col-span-1 space-y-4">

      <div class="bg-slate-900 border border-amber-700/40 rounded-2xl p-5 step-glow">
        <h2 class="font-bold text-base mb-3"><i class="fas fa-earth-americas text-amber-400 mr-2"></i>Mercado</h2>
        <select id="symbol-select" class="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm focus:border-amber-500 outline-none">
          <option value="XAUUSD" selected>🥇 XAUUSD — ORO (recomendado)</option>
          <option value="EURUSD">💶 EURUSD — Euro / Dólar</option>
        </select>

        <h2 class="font-bold text-base mb-3 mt-5"><i class="fas fa-chess text-amber-400 mr-2"></i>Estrategia</h2>
        <select id="strategy-select" class="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm focus:border-amber-500 outline-none">
          <option value="MEGA">👑 MEGA GANADORA — Portafolio definitivo</option>
            <option value="DEPREDADOR">🔥 DEPREDADOR — Modo AGRESIVO</option>
            <option value="TURBO">🚀 TURBO ×2 — Techo de agresividad (cuentas cent)</option>
            <option value="CAMALEON">🦎 CAMALEÓN — Riesgo adaptativo (ataca/defiende según el día)</option>
          <option value="ORO_TOTAL">🏆 ORO TOTAL — Estrategia #1</option>
          <option value="LONDON_BREAKOUT">🌅 Ruptura de Londres — Estrategia #2</option>
          <option value="NY_WICK">⭐ NY Wick 4H (tuya, mejorada)</option>
          <option value="FVG_PULLBACK">FVG Pullback (Video 1)</option>
          <option value="GRID">Grid Trading (Video 2) ⚠️</option>
          <option value="T3_RF">T3 + Range Filter (Video 3)</option>
        </select>
        <p id="strategy-desc" class="text-xs text-slate-400 mt-3 leading-relaxed"></p>
        <p id="strategy-simple" class="text-xs text-amber-200/80 mt-2 leading-relaxed bg-amber-900/20 border border-amber-800/40 rounded-lg p-2.5"></p>
      </div>

      <details class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden" open>
        <summary class="font-bold text-sm p-4 cursor-pointer select-none hover:bg-slate-800/50"><i class="fas fa-sliders text-amber-400 mr-2"></i>Ajustes de la estrategia</summary>
        <div class="px-5 pt-1 pb-2 flex flex-wrap gap-2">
          <button id="reset-defaults" class="text-xs bg-slate-800 hover:bg-slate-700 border border-amber-600/50 text-amber-300 rounded-lg px-3 py-1.5"><i class="fas fa-rotate-left mr-1"></i>Restaurar valores validados</button>
          <button id="save-config" class="text-xs bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 rounded-lg px-3 py-1.5"><i class="fas fa-floppy-disk mr-1"></i>Guardar mi config</button>
          <button id="load-config" class="text-xs bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 rounded-lg px-3 py-1.5"><i class="fas fa-folder-open mr-1"></i>Cargar mi config</button>
        </div>
        <p id="config-msg" class="px-5 text-[11px] text-emerald-400 hidden"></p>
        <div id="strategy-fields" class="px-5 pb-4"></div>
      </details>

      <details class="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        <summary class="font-bold text-sm p-4 cursor-pointer select-none hover:bg-slate-800/50"><i class="fas fa-wallet text-amber-400 mr-2"></i>Cuenta, riesgo y fechas</summary>
        <div id="common-fields" class="px-5 pb-4"></div>
      </details>

      <button id="run-btn" disabled class="w-full gold-gradient hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-slate-900 font-extrabold py-4 rounded-xl transition text-sm shadow-lg shadow-amber-900/40">
        <i class="fas fa-play mr-2"></i>Probar Estrategia
      </button>

      <button id="optimize-btn" disabled class="w-full bg-slate-800 hover:bg-slate-700 border border-amber-700/50 disabled:opacity-40 disabled:cursor-not-allowed text-amber-300 font-bold py-3 rounded-xl transition text-sm">
        <i class="fas fa-wand-magic-sparkles mr-2"></i>Optimizar automáticamente
      </button>

      <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
        <h2 class="font-bold text-base mb-2"><i class="fas fa-robot text-amber-400 mr-2"></i>Tu Bot para MetaTrader</h2>
        <p class="text-xs text-slate-400 mb-3 leading-relaxed">Descarga el robot con <b>tus ajustes actuales</b> ya dentro. Disponible para <b>ORO TOTAL</b> y <b>NY Wick 4H</b>.</p>
        <p id="ea-strategy-note" class="hidden text-xs text-amber-300/90 mb-3"><i class="fas fa-circle-info mr-1"></i>El bot descargable existe para ORO TOTAL, Ruptura de Londres y NY Wick 4H. Selecciona una de ellas.</p>
        <div class="grid grid-cols-2 gap-3">
          <button id="dl-mq4" class="bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg py-2.5 text-sm font-medium transition"><i class="fas fa-download mr-1.5 text-cyan-400"></i>MT4</button>
          <button id="dl-mq5" class="bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg py-2.5 text-sm font-medium transition"><i class="fas fa-download mr-1.5 text-amber-400"></i>MT5</button>
        </div>
      </div>
    </section>

    <!-- Panel de resultados -->
    <section class="lg:col-span-2 space-y-4">

      <!-- Optimizador -->
      <div id="optimizer-panel" class="hidden bg-slate-900 border border-amber-700/40 rounded-2xl p-5 step-glow">
        <h3 class="font-bold text-sm mb-3"><i class="fas fa-wand-magic-sparkles text-amber-400 mr-2"></i>Optimizador automático</h3>
        <div id="opt-progress-wrap" class="hidden mb-3">
          <div class="w-full bg-slate-800 rounded-full h-2.5 overflow-hidden">
            <div id="opt-progress-bar" class="gold-gradient h-2.5 rounded-full transition-all" style="width:0%"></div>
          </div>
          <p id="opt-progress-text" class="text-xs text-slate-400 mt-2">Iniciando…</p>
        </div>
        <div id="opt-results"></div>
      </div>

      <div id="results-section" class="hidden space-y-4">
        <div id="verdict"></div>
        <div id="metrics-grid" class="grid grid-cols-2 md:grid-cols-5 gap-3"></div>

        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <h3 class="font-bold text-sm mb-3"><i class="fas fa-chart-line text-amber-400 mr-2"></i>Evolución de tu dinero (curva de equity)</h3>
          <div class="h-72"><canvas id="equity-chart"></canvas></div>
        </div>

        <div class="grid md:grid-cols-2 gap-4">
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
            <h3 class="font-bold text-sm mb-3"><i class="fas fa-chart-column text-amber-400 mr-2"></i>Resultado por año</h3>
            <div class="h-56"><canvas id="year-chart"></canvas></div>
          </div>
          <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5 overflow-auto">
            <h3 class="font-bold text-sm mb-3"><i class="fas fa-calendar text-amber-400 mr-2"></i>Detalle anual</h3>
            <table id="year-table" class="w-full text-sm"></table>
          </div>
        </div>

        <div class="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
            <h3 class="font-bold text-sm"><i class="fas fa-list text-amber-400 mr-2"></i>Cada operación, una por una <span id="trades-count-note" class="text-xs text-slate-500 font-normal ml-2"></span></h3>
            <button id="export-csv" class="text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg px-3 py-1.5 transition"><i class="fas fa-file-csv mr-1.5 text-emerald-400"></i>Exportar CSV</button>
          </div>
          <div class="overflow-auto max-h-96">
            <table id="trades-table" class="w-full text-xs whitespace-nowrap"></table>
          </div>
        </div>
      </div>

      <!-- Guía inicial -->
      <div id="intro-panel" class="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
        <div class="text-center py-4">
          <div class="w-16 h-16 rounded-2xl gold-gradient flex items-center justify-center mx-auto mb-4 shadow-xl shadow-amber-900/40">
            <i class="fas fa-crown text-slate-900 text-2xl"></i>
          </div>
          <h2 class="font-extrabold text-2xl">Bienvenido a tu laboratorio de bots</h2>
          <p class="text-sm text-slate-400 mt-2 max-w-xl mx-auto">Aquí compruebas <b class="text-amber-300">con datos reales del pasado</b> si una estrategia gana o pierde ANTES de arriesgar un solo dólar. Luego te llevas el bot listo para MetaTrader.</p>
        </div>

        <div class="grid md:grid-cols-2 gap-4">
          <div class="bg-gradient-to-br from-amber-900/30 to-slate-900 border border-amber-700/40 rounded-xl p-4">
            <h3 class="font-bold text-sm text-amber-300 mb-2"><i class="fas fa-trophy mr-1.5"></i>ORO TOTAL — la estrategia #1</h3>
            <ul class="text-xs text-slate-300 space-y-1.5 leading-relaxed">
              <li>✅ Solo opera a favor de la tendencia (nunca contra la corriente)</li>
              <li>✅ Espera el retroceso perfecto con confirmación (EMA 21 + RSI + vela de rechazo)</li>
              <li>🛡️ <b>Evita las noticias</b> que sacuden el mercado (NFP, CPI, Fed) de forma autónoma</li>
              <li>💰 Cobra la mitad rápido (1R) y protege el resto: <b>ya no puede perder</b></li>
              <li>🥇 <b>Validada en ORO (XAUUSD)</b>: +81% en 2020-2026, 7/7 años positivos, drawdown máx. 15%</li>
            </ul>
          </div>
          <div class="bg-slate-800/40 border border-slate-700/60 rounded-xl p-4">
            <h3 class="font-bold text-sm text-slate-200 mb-2"><i class="fas fa-wand-magic-sparkles mr-1.5 text-amber-400"></i>Optimizador con 1 clic</h3>
            <p class="text-xs text-slate-300 leading-relaxed mb-2">¿No sabes qué ajustes usar? Pulsa <b>"Optimizar automáticamente"</b> y el sistema probará cientos de combinaciones por ti, mostrándote el Top 10 ordenado por solidez (no solo ganancia: también consistencia año a año y bajo riesgo).</p>
            <p class="text-xs text-slate-400 leading-relaxed">Luego pulsa <b>Aplicar</b> en la que te guste y descarga el bot con esos ajustes exactos.</p>
          </div>
        </div>

        <div class="bg-slate-800/40 border border-slate-700/60 rounded-xl p-4">
          <h3 class="font-bold text-sm mb-2"><i class="fas fa-shield-halved text-amber-400 mr-1.5"></i>La verdad que nadie te dice</h3>
          <p class="text-xs text-slate-300 leading-relaxed">Nadie puede garantizar 90-100% de aciertos de forma sostenida — desconfía de quien lo prometa. Lo que SÍ existe: estrategias con ventaja estadística real (Profit Factor > 1.3), riesgo controlado y consistencia. ORO TOTAL usa toma parcial de beneficios + breakeven, la técnica legítima que más eleva el % de acierto. Valida siempre en <b>cuenta demo</b> antes de usar dinero real.</p>
        </div>
      </div>
    </section>

    <section id="guia-automatizacion" class="mt-6">
      <details class="bg-slate-900/70 border border-amber-500/30 rounded-xl overflow-hidden">
        <summary class="cursor-pointer px-4 py-3 font-bold text-sm text-amber-300 hover:bg-slate-800/50 transition"><i class="fas fa-robot mr-2"></i>📖 GUÍA COMPLETA: Cómo automatizar todo, paso a paso (bróker → MetaTrader → VPS → bot 24/5)</summary>
        <div class="px-4 pb-4 pt-2 text-xs text-slate-300 leading-relaxed space-y-3">

          <div class="bg-slate-800/50 rounded-lg p-3">
            <h4 class="font-bold text-amber-300 mb-1">PASO 1 — Abre la cuenta en el bróker (empieza SIEMPRE en demo)</h4>
            <p>Busca un bróker <b>regulado</b> (ASIC, FCA o CySEC) con cuenta tipo <b>Raw/ECN</b> (spread bajo en oro), MetaTrader 5 y apalancamiento 1:200+. Opciones populares desde Colombia: <b>Exness</b> (Raw Spread — depósito/retiro local rápido), <b>IC Markets</b> (Raw — regulación ASIC de primera línea), <b>Pepperstone</b> (Razor — ASIC/FCA). Al registrarte crea primero una <b>CUENTA DEMO</b> con $10,000 virtuales — la misma cifra del backtest para comparar.</p>
          </div>

          <div class="bg-orange-900/20 border border-orange-500/30 rounded-lg p-3">
            <h4 class="font-bold text-orange-300 mb-1">PASO 1-B — ¿Capital pequeño ($35-$500)? Abre una cuenta CENT (Exness Standard Cent)</h4>
            <p><b>Por qué:</b> con menos de ~$500 en cuenta estándar, el lote mínimo 0.01 en oro arriesga $7-20 por trade (¡20-57% de una cuenta de $35!). En cuenta cent el lote mínimo vale 100 veces menos → el riesgo funciona EXACTAMENTE como en el backtest.<br/><br/>
            <b>Cómo abrirla en Exness (disponible en Colombia, sin depósito mínimo):</b><br/>
            1) Regístrate en exness.com → verifica identidad (cédula) y dirección.<br/>
            2) En tu Área Personal → <b>"Abrir nueva cuenta"</b> → elige <b>MT5</b> → tipo <b>"Standard Cent"</b> → moneda <b>USC</b> → apalancamiento 1:200 o superior → crea contraseña de trading.<br/>
            3) Deposita tus $35-40 → el saldo aparecerá como <b>3,500-4,000 USC</b> (centavos). Es normal: 100 centavos = $1.<br/>
            4) En MT5, conéctate a esa cuenta y busca el símbolo <b>XAUUSDc</b> (con la "c" al final — es el oro de las cuentas cent). Ábrelo en gráfico H1.<br/>
            5) Instala los bots (PASO 3) sobre el gráfico <b>XAUUSDc</b> — funcionan sin cambiar nada: leen el balance y el lote mínimo del propio símbolo, así que el riesgo % se calcula solo.<br/>
            6) Estrategia recomendada para crecer desde $35: <b>🚀 TURBO ×2</b> (drawdown hasta 54% — decidido de antemano, no apagar el bot en las caídas) o 🔥 DEPREDADOR si prefieres la mitad de sustos. Cuando superes ~$500, retira a cuenta estándar y pasa a 👑 MEGA/🔥 DEPREDADOR según lo planeado.</p>
          </div>

          <div class="bg-slate-800/50 rounded-lg p-3">
            <h4 class="font-bold text-amber-300 mb-1">PASO 2 — Instala MetaTrader 5 y conéctalo</h4>
            <p>Descarga MT5 desde la web del bróker (no desde otro sitio). Ábrelo → Archivo → "Conectarse a cuenta comercial" → introduce el número de cuenta, contraseña y servidor que el bróker te envió por correo. Verifica abajo a la derecha que diga "Conectado".</p>
          </div>

          <div class="bg-slate-800/50 rounded-lg p-3">
            <h4 class="font-bold text-amber-300 mb-1">PASO 3 — Instala los bots descargados de esta web</h4>
            <p>1) Aquí arriba selecciona 👑 MEGA (o 🔥 DEPREDADOR) y pulsa MT5 → se descargan <b>2 archivos</b> (OroTotal_EA.mq5 y LondonBreakout_EA.mq5).<br/>2) En MT5: <b>Archivo → Abrir carpeta de datos → MQL5 → Experts</b> → copia ahí los 2 archivos.<br/>3) En MT5 abre el <b>MetaEditor</b> (F4), localiza cada archivo en el panel izquierdo, ábrelo y pulsa <b>Compilar</b> (deben salir 0 errores).<br/>4) Vuelve a MT5, abre un gráfico de <b>XAUUSD</b> y ponlo en temporalidad <b>H1</b>.<br/>5) En el Navegador (Ctrl+N) → Asesores Expertos → arrastra <b>OroTotal_EA</b> al gráfico → acepta ("Permitir trading algorítmico") → repite arrastrando <b>LondonBreakout_EA</b> al MISMO gráfico.<br/>6) Activa el botón <b>"Algo Trading"</b> (arriba, debe quedar verde). Verás dos caritas 😊 en la esquina del gráfico = ambos bots vivos.</p>
          </div>

          <div class="bg-slate-800/50 rounded-lg p-3">
            <h4 class="font-bold text-amber-300 mb-1">PASO 4 — VPS para que funcione 24/5 sin tu computador</h4>
            <p>Los bots solo operan mientras MT5 está abierto. Para que trabajen solos: contrata un <b>VPS</b> (computador en la nube encendido siempre). La opción más fácil: dentro del propio MT5 → clic derecho en tu cuenta → <b>"Registrarse en un Virtual Hosting"</b> (~$12-15/mes, sincroniza tus gráficos y bots con 2 clics). Alternativa: muchos brókers regalan VPS si mantienes cierto depósito. Una vez migrado al VPS, puedes apagar tu computador — los bots siguen operando.</p>
          </div>

          <div class="bg-slate-800/50 rounded-lg p-3">
            <h4 class="font-bold text-amber-300 mb-1">PASO 5 — Protocolo de validación (NO te lo saltes)</h4>
            <p><b>Mes 1-2 en demo:</b> deja correr los bots sin tocar nada. Compara sus trades con el backtest de esta web (botón "Exportar CSV"). Si se parecen razonablemente → <b>Mes 3:</b> pasa a cuenta real con poco capital ($200-500). Si tras 2-3 meses en real la curva sigue sana → sube gradualmente. <b>Nunca</b> pongas de golpe todo tu capital.</p>
          </div>

          <div class="bg-slate-800/50 rounded-lg p-3">
            <h4 class="font-bold text-amber-300 mb-1">PASO 6 — Supervisión (5 minutos a la semana)</h4>
            <p>Instala la app <b>MT5 en tu celular</b> (misma cuenta) para ver las operaciones en vivo. Cada domingo el sistema re-valida las estrategias con datos frescos automáticamente (GitHub Actions) — si alguna se degrada, aparece ⚠️ en GitHub → Actions: esa es tu señal para pausar y revisar. Regla de oro: si el drawdown real supera el máximo del backtest (MEGA 10.8% / DEPREDADOR 28.9%) de forma sostenida, pausa el bot.</p>
          </div>

          <p class="text-slate-400 italic">⚠️ Esta guía es educativa, no asesoramiento financiero. El trading conlleva alto riesgo de pérdida. Opera solo con dinero que puedas permitirte perder.</p>
        </div>
      </details>
    </section>
  </div>
</main>

<footer id="main-footer" class="border-t border-slate-800 mt-8">
  <div class="max-w-7xl mx-auto px-4 py-5 text-xs text-slate-500 flex flex-wrap gap-2 justify-between">
    <span>FX Bot Lab PRO · Datos: Dukascopy (BID, H1) · Herramienta educativa</span>
    <span>El trading conlleva alto riesgo. No es asesoramiento financiero.</span>
  </div>
</footer>

<script src="/static/vendor/chart.umd.min.js"></script>
<script src="/static/engine.js"></script>
<script src="/static/optimizer.js"></script>
<script src="/static/app.js"></script>
</body>
</html>`)
})

export default app
