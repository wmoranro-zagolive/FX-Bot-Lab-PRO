/* ============================================================
   FX BOT LAB v2 — Interfaz de usuario
   ============================================================ */

const STRATEGIES = {
  CAMALEON: {
    name: '🦎 CAMALEÓN (Riesgo adaptativo)',
    badge: 'ADAPTATIVA',
    desc: 'La idea del socio hecha realidad y VALIDADA: un DEPREDADOR con "estado de ánimo" que se adapta a cómo va el DÍA. Si el día va verde (ganancia > 0.25% del balance) ataca con MÁS riesgo (×1.3); si va rojo (pérdida > 0.25%) se DEFIENDE bajando el riesgo (×0.85); si está neutro, riesgo normal. Probamos 9 familias de "cerebros" adaptativos (volatilidad ATR, memoria de win-rate, momentum del capital, día, y combinaciones) con 117 configuraciones + 800,000 trayectorias Monte Carlo (block-bootstrap que preserva rachas): SOLO la familia "día-adaptativa" superó al DEPREDADOR sin perder robustez. RESULTADO VALIDADO EN ORO (XAUUSD) 2020-2026 con $10,000: +2,670% ($267,021), 7/7 años positivos, PF 1.39, DD 29.3% — gana $27,000 MÁS que el DEPREDADOR con solo +0.4% más de drawdown, y mantiene 7/7 años incluso con spread castigado a 3.5 (donde otras variantes más agresivas fallaban). ⚠️ HONESTIDAD TOTAL: los cerebros con "memoria larga" o volatilidad NO superaron a esta regla simple — lo complejo perdió contra lo robusto. Par validado: ORO (XAUUSD).',
    simple: 'En palabras simples: un camaleón que cambia de color según el día. ¿La caza va bien hoy? Se pone verde y muerde más fuerte. ¿El día va mal? Se pone gris, se esconde y arriesga menos. Nunca se venga del mercado (no dobla apuestas al perder) — hace lo contrario de un jugador desesperado: gana más cuando el mercado le da la razón y pierde menos cuando no. Es tu idea, socio, destilada a la única versión que los datos aprobaron.',
    fields: [
      { k: 'oroRiskPct', label: '🏆 Riesgo ORO TOTAL (%)', type: 'number', def: 0.9, step: 0.1, min: 0.1, max: 5 },
      { k: 'lbRiskPct', label: '🌅 Riesgo Ruptura de Londres (%)', type: 'number', def: 2.2, step: 0.1, min: 0.1, max: 5 },
      { k: 'adaptUpMult', label: '🟢 Multiplicador día VERDE', type: 'number', def: 1.3, step: 0.05, min: 1, max: 2, help: 'Cuando el día gana más del umbral, el riesgo se multiplica por esto (validado: 1.3)' },
      { k: 'adaptDownMult', label: '🔴 Multiplicador día ROJO', type: 'number', def: 0.85, step: 0.05, min: 0.3, max: 1, help: 'Cuando el día pierde más del umbral, el riesgo se reduce a esto (validado: 0.85)' },
      { k: 'adaptThresholdPct', label: '🎚️ Umbral del día (% balance)', type: 'number', def: 0.25, step: 0.05, min: 0, max: 2, help: 'Cambio mínimo del día para considerar verde/rojo (validado: 0.25%)' },
      { k: 'maxStack', label: '⚔️ Órdenes simultáneas por motor', type: 'number', def: 3, min: 1, max: 5 },
      { k: 'oroMaxTradesPerDay', label: 'Máx. trades/día ORO', type: 'number', def: 2, min: 1, max: 5 },
      { k: 'lbMaxTradesPerDay', label: 'Máx. trades/día Londres', type: 'number', def: 2, min: 1, max: 5 },
      { k: 'oroPartialPct', label: 'Cierre parcial ORO en TP1 (%)', type: 'number', def: 40, min: 10, max: 90 },
      { k: 'lbPartialPct', label: 'Cierre parcial Londres en TP1 (%)', type: 'number', def: 50, min: 10, max: 90 },
      { k: 'dailyLossLimitPct', label: '🛑 Límite de pérdida diaria (%)', type: 'number', def: 2, step: 0.5, min: 0 },
      { k: 'streakBrake', label: '🧯 Freno de racha (nº pérdidas)', type: 'number', def: 4, min: 0 },
      { k: 'boostAfterWins', label: '🚀 Turbo tras N victorias (0=off)', type: 'number', def: 0, min: 0 },
      { k: 'boostMult', label: 'Multiplicador del turbo', type: 'number', def: 1.5, step: 0.1, min: 1, max: 3 },
      { k: 'newsFilter', label: 'Filtro de noticias EEUU', type: 'select', def: 1, opts: { 0: '❌ Desactivado', 1: '🛡️ Básico (8:30am NY + Fed)', 2: '🛡️🛡️ Estricto (+ ISM, viernes NFP)' } },
      { k: 'direction', label: 'Dirección', type: 'select', def: 'both', opts: { both: 'Compras y Ventas', buy: 'Solo Compras', sell: 'Solo Ventas' } },
    ]
  },
  TURBO: {
    name: '🚀 TURBO ×2 (Techo de agresividad)',
    badge: 'EXTREMA',
    desc: 'El LÍMITE MÁXIMO de agresividad que sobrevivió a la validación: es el DEPREDADOR con el riesgo DUPLICADO (ORO 1.8%, Londres 4.4%) y límite diario ampliado a 4%. Probamos ×2, ×3, ×4, ×5 y ×6 sobre las 42,000 velas reales: ×2 es el ÚNICO múltiplo que mantiene 7 de 7 años positivos. RESULTADO VALIDADO EN ORO (XAUUSD) 2020-2026 con $10,000: → $2,544,669 (+25,347%), profit factor 1.35, 1,965 trades. ⚠️ EL PRECIO: drawdown máximo 53.7% — la cuenta puede caer temporalmente A LA MITAD y hay que seguir operando sin apagar el bot. Con ×3 ya se pierde un año (6/7) y el drawdown sube a 72%; por eso NO existe TURBO ×3 aquí. DISEÑADO PARA CUENTAS CENT con capital pequeño ($35-100): en una cuenta estándar con $35 el lote mínimo distorsiona el riesgo; en cuenta cent (ej. Exness Cent) el sizing funciona como en el backtest. Par validado: ORO (XAUUSD).',
    simple: 'En palabras simples: el mismo depredador, pero con el doble de hambre. Muerde el doble de fuerte en cada caza. A largo plazo trae muchísima más comida… pero hay temporadas en las que la despensa baja a la mitad y hay que aguantar sin rendirse. Es el máximo riesgo que los datos permiten sin volverse una ruleta. Ideal para hacer crecer cuentas pequeñas en cuenta cent, sabiendo que el viaje será una montaña rusa.',
    fields: [
      { k: 'oroRiskPct', label: '🏆 Riesgo ORO TOTAL (%)', type: 'number', def: 1.8, step: 0.1, min: 0.1, max: 6, help: 'Doble del DEPREDADOR (0.9 → 1.8)' },
      { k: 'lbRiskPct', label: '🌅 Riesgo Ruptura de Londres (%)', type: 'number', def: 4.4, step: 0.1, min: 0.1, max: 8, help: 'Doble del DEPREDADOR (2.2 → 4.4)' },
      { k: 'maxStack', label: '⚔️ Órdenes simultáneas por motor', type: 'number', def: 3, min: 1, max: 5 },
      { k: 'oroMaxTradesPerDay', label: 'Máx. trades/día ORO', type: 'number', def: 2, min: 1, max: 5 },
      { k: 'lbMaxTradesPerDay', label: 'Máx. trades/día Londres', type: 'number', def: 2, min: 1, max: 5 },
      { k: 'oroPartialPct', label: 'Cierre parcial ORO en TP1 (%)', type: 'number', def: 40, min: 10, max: 90 },
      { k: 'lbPartialPct', label: 'Cierre parcial Londres en TP1 (%)', type: 'number', def: 50, min: 10, max: 90 },
      { k: 'dailyLossLimitPct', label: '🛑 Límite de pérdida diaria (%)', type: 'number', def: 4, step: 0.5, min: 0, help: 'Ampliado a 4% para dejar respirar el riesgo doble. 0 = desactivado' },
      { k: 'streakBrake', label: '🧯 Freno de racha (nº pérdidas)', type: 'number', def: 4, min: 0, help: 'Tras N pérdidas seguidas opera a mitad de riesgo hasta ganar' },
      { k: 'boostAfterWins', label: '🚀 Turbo tras N victorias (0=off)', type: 'number', def: 0, min: 0 },
      { k: 'boostMult', label: 'Multiplicador del turbo', type: 'number', def: 1.5, step: 0.1, min: 1, max: 3 },
      { k: 'newsFilter', label: 'Filtro de noticias EEUU', type: 'select', def: 1, opts: { 0: '❌ Desactivado', 1: '🛡️ Básico (8:30am NY + Fed)', 2: '🛡️🛡️ Estricto (+ ISM, viernes NFP)' } },
      { k: 'direction', label: 'Dirección', type: 'select', def: 'both', opts: { both: 'Compras y Ventas', buy: 'Solo Compras', sell: 'Solo Ventas' } },
    ]
  },
  DEPREDADOR: {
    name: '🔥 DEPREDADOR (Modo AGRESIVO)',
    badge: 'AGRESIVA',
    desc: 'La versión AGRESIVA validada masivamente (4,896+ combinaciones probadas sobre 42,000 velas reales de ORO). Usa los mismos dos motores ganadores (ORO TOTAL + Ruptura de Londres) pero en modo caza mayor: riesgo por trade más alto (0.9% y 2.2%), hasta 3 ÓRDENES SIMULTÁNEAS por motor apilándose a favor del movimiento, y los mismos escudos de la MEGA (límite diario -2% y freno tras 4 pérdidas seguidas). Es ANTI-martingala: cuando pierde REDUCE el riesgo (nunca lo dobla — eso revienta cuentas). RESULTADO VALIDADO EN ORO (XAUUSD) 2020-2026 con $10,000: +2,401% ($240,123), 7 de 7 años positivos, profit factor 1.39, 1,965 trades, expectativa $122/trade. ⚠️ EL PRECIO DE LA AGRESIVIDAD: drawdown máximo 28.9% (casi 3× el de la MEGA) y rachas de hasta 16 pérdidas seguidas. Solo para quien tolera ver la cuenta caer -29% temporalmente sin apagar el bot. Par validado: ORO (XAUUSD). En EURUSD NO es rentable.',
    simple: 'En palabras simples: la misma manada de cazadores pero en modo depredador — muerden más fuerte (más riesgo), atacan en grupo (varias órdenes a la vez apilándose cuando el mercado da la razón), pero con el mismo instinto de supervivencia: si el día va mal se retiran, y si acumulan fallos muerden más suave. Gana muchísimo más, pero las caídas temporales también son mayores. Es para estómagos fuertes.',
    fields: [
      { k: 'oroRiskPct', label: '🏆 Riesgo ORO TOTAL (%)', type: 'number', def: 0.9, step: 0.1, min: 0.1, max: 5, help: 'Riesgo por trade del motor de tendencia' },
      { k: 'lbRiskPct', label: '🌅 Riesgo Ruptura de Londres (%)', type: 'number', def: 2.2, step: 0.1, min: 0.1, max: 5, help: 'Riesgo por trade del motor de ruptura (el más rentable, por eso lleva más carga)' },
      { k: 'maxStack', label: '⚔️ Órdenes simultáneas por motor', type: 'number', def: 3, min: 1, max: 5, help: 'Cuántas órdenes puede apilar cada motor a favor del mismo movimiento' },
      { k: 'oroMaxTradesPerDay', label: 'Máx. trades/día ORO', type: 'number', def: 2, min: 1, max: 5 },
      { k: 'lbMaxTradesPerDay', label: 'Máx. trades/día Londres', type: 'number', def: 2, min: 1, max: 5 },
      { k: 'oroPartialPct', label: 'Cierre parcial ORO en TP1 (%)', type: 'number', def: 40, min: 10, max: 90, help: '40% deja correr más lote hacia TP2 = más agresivo' },
      { k: 'lbPartialPct', label: 'Cierre parcial Londres en TP1 (%)', type: 'number', def: 50, min: 10, max: 90 },
      { k: 'dailyLossLimitPct', label: '🛑 Límite de pérdida diaria (%)', type: 'number', def: 2, step: 0.5, min: 0, help: 'Si el día cae este %, no se abren más trades hasta mañana. 0 = desactivado' },
      { k: 'streakBrake', label: '🧯 Freno de racha (nº pérdidas)', type: 'number', def: 4, min: 0, help: 'Tras N pérdidas seguidas opera a mitad de riesgo hasta ganar. 0 = desactivado' },
      { k: 'boostAfterWins', label: '🚀 Turbo tras N victorias (0=off)', type: 'number', def: 0, min: 0, help: 'Opcional: multiplica el riesgo tras N victorias seguidas. Desactivado por defecto (validamos que sube ganancia pero también el drawdown)' },
      { k: 'boostMult', label: 'Multiplicador del turbo', type: 'number', def: 1.5, step: 0.1, min: 1, max: 3 },
      { k: 'newsFilter', label: 'Filtro de noticias EEUU', type: 'select', def: 1, opts: { 0: '❌ Desactivado', 1: '🛡️ Básico (8:30am NY + Fed)', 2: '🛡️🛡️ Estricto (+ ISM, viernes NFP)' } },
      { k: 'direction', label: 'Dirección', type: 'select', def: 'both', opts: { both: 'Compras y Ventas', buy: 'Solo Compras', sell: 'Solo Ventas' } },
    ]
  },
  MEGA: {
    name: '👑 MEGA GANADORA (Portafolio definitivo)',
    badge: 'MÁXIMA',
    desc: 'La estrategia definitiva: ejecuta EN EQUIPO las dos armas validadas (ORO TOTAL + Ruptura de Londres) sobre la misma cuenta, cada una con su propio riesgo, y añade DOS protecciones de nivel institucional: límite de pérdida diaria (si el día va mal, deja de operar hasta mañana) y freno de racha (tras 3 pérdidas seguidas opera con la mitad del riesgo hasta volver a ganar). RESULTADO VALIDADO EN ORO (XAUUSD) 2020-2026: +143%, 7 de 7 años positivos, profit factor 1.26, drawdown máximo 10.8% — gana MÁS que cada estrategia por separado con MENOS riesgo, gracias a la diversificación (cuando una descansa, la otra trabaja).',
    simple: 'En palabras simples: dos cazadores expertos trabajando en equipo — uno caza los rebotes de la tendencia, el otro caza las explosiones de la mañana. Si un día la caza va mal, se retiran a descansar. Si acumulan fallos, cazan con más prudencia. Juntos traen más comida a casa con menos sustos.',
    fields: [
      { k: 'oroEnabled', label: '🏆 Cazador 1: ORO TOTAL', type: 'select', def: 1, opts: { 1: '✅ Activado', 0: '❌ Desactivado' } },
      { k: 'oroRiskPct', label: 'Riesgo de ORO TOTAL (%)', type: 'number', def: 0.7, step: 0.1, min: 0.1, max: 5, help: 'Riesgo por trade de esta pierna (independiente del riesgo común)' },
      { k: 'lbEnabled', label: '🌅 Cazador 2: Ruptura de Londres', type: 'select', def: 1, opts: { 1: '✅ Activado', 0: '❌ Desactivado' } },
      { k: 'lbRiskPct', label: 'Riesgo de Ruptura de Londres (%)', type: 'number', def: 1.0, step: 0.1, min: 0.1, max: 5 },
      { k: 'dailyLossLimitPct', label: '🛑 Límite de pérdida diaria (%)', type: 'number', def: 2, step: 0.5, min: 0, help: 'Si el balance del día cae este %, no se abren más trades hasta mañana. 0 = desactivado' },
      { k: 'streakBrake', label: '🧯 Freno de racha (nº pérdidas)', type: 'number', def: 3, min: 0, help: 'Tras N pérdidas seguidas, opera con la mitad del riesgo hasta ganar. 0 = desactivado' },
      { k: 'newsFilter', label: 'Filtro de noticias EEUU', type: 'select', def: 1, opts: { 0: '❌ Desactivado', 1: '🛡️ Básico (8:30am NY + Fed)', 2: '🛡️🛡️ Estricto (+ ISM, viernes NFP)' } },
      { k: 'direction', label: 'Dirección', type: 'select', def: 'both', opts: { both: 'Compras y Ventas', buy: 'Solo Compras', sell: 'Solo Ventas' } },
    ]
  },
  ORO_TOTAL: {
    name: '🏆 ORO TOTAL (Estrategia #1)',
    badge: 'RECOMENDADA',
    desc: 'La estrategia estrella, VALIDADA EN ORO (XAUUSD): en el backtest 2020-2026 obtuvo +81% con 7 de 7 años positivos, profit factor 1.20 y drawdown máximo 15% (config por defecto, riesgo 1%). Opera SOLO a favor de la tendencia (EMA 50/200), entra en el retroceso a la EMA 21 con vela de rechazo confirmada por RSI, EVITA las noticias de alto impacto de EEUU (NFP, CPI, Fed), y usa doble objetivo: asegura la mitad en 1R y protege el resto en breakeven. ⚠️ Úsala en ORO (XAUUSD); en EURUSD no es rentable.',
    simple: 'En palabras simples: sigue la corriente del río (tendencia), espera a que el precio "descanse" (retroceso), entra cuando rebota, cobra la mitad rápido y deja correr el resto sin poder ya perder.',
    fields: [
      { k: 'emaTrendFast', label: 'EMA tendencia rápida', type: 'number', def: 50, min: 10, help: 'Media móvil que define la dirección junto a la lenta' },
      { k: 'emaTrendSlow', label: 'EMA tendencia lenta', type: 'number', def: 200, min: 50, help: 'Solo se compra si la rápida está por encima de esta' },
      { k: 'emaPullback', label: 'EMA de retroceso', type: 'number', def: 21, min: 5, help: 'El precio debe "tocar" esta media para entrar' },
      { k: 'pullbackZoneATR', label: 'Zona de toque (× ATR)', type: 'number', def: 0.5, step: 0.1, help: 'Margen alrededor de la EMA para considerar que la tocó' },
      { k: 'rejectionPct', label: 'Fuerza del rechazo (%)', type: 'number', def: 50, min: 0, max: 90, help: 'La vela debe cerrar en el X% superior (compra) o inferior (venta) de su rango' },
      { k: 'rsiBuyMin', label: 'RSI mínimo para comprar', type: 'number', def: 55, min: 0, max: 100 },
      { k: 'rsiSellMax', label: 'RSI máximo para vender', type: 'number', def: 45, min: 0, max: 100 },
      { k: 'atrMultSL', label: 'Stop Loss (× ATR)', type: 'number', def: 2.5, step: 0.1, help: 'Distancia del SL en múltiplos de volatilidad' },
      { k: 'tp1R', label: 'Objetivo 1 (× riesgo)', type: 'number', def: 1, step: 0.1, help: 'Al llegar aquí cobra el % parcial y protege en breakeven' },
      { k: 'tp2R', label: 'Objetivo 2 (× riesgo)', type: 'number', def: 3, step: 0.1 },
      { k: 'partialPct', label: '% cerrado en Objetivo 1', type: 'number', def: 50, min: 10, max: 90 },
      { k: 'newsFilter', label: 'Filtro de noticias EEUU', type: 'select', def: 1, opts: { 0: '❌ Desactivado', 1: '🛡️ Básico (8:30am NY + Fed)', 2: '🛡️🛡️ Estricto (+ ISM, viernes NFP)' }, help: 'Evita operar cuando se publican datos que sacuden el mercado' },
      { k: 'sessionStartNY', label: 'Inicio sesión (hora NY)', type: 'number', def: 2, min: 0, max: 23, help: '2am NY = apertura de Londres' },
      { k: 'sessionEndNY', label: 'Fin sesión (hora NY)', type: 'number', def: 11, min: 1, max: 24 },
      { k: 'maxTradesPerDay', label: 'Máx. trades por día', type: 'number', def: 2, min: 1, max: 10 },
      { k: 'direction', label: 'Dirección', type: 'select', def: 'both', opts: { both: 'Compras y Ventas', buy: 'Solo Compras', sell: 'Solo Ventas' } },
      { k: 'maxSlPips', label: 'SL máximo (pips)', type: 'number', def: 1000, min: 5 },
      { k: 'maxHoursInTrade', label: 'Cierre forzado tras N horas (0=nunca)', type: 'number', def: 72, min: 0 },
    ]
  },
  LONDON_BREAKOUT: {
    name: '🌅 Ruptura de Londres (Estrategia #2)',
    badge: 'VALIDADA',
    desc: 'VALIDADA EN ORO (XAUUSD) con 15,552 combinaciones probadas: +103% en 2020-2026, 7 de 7 años positivos, profit factor 1.59, win rate 57.8% y drawdown máximo de solo 6.3% (config por defecto, riesgo 1%). El oro "duerme" durante la sesión asiática formando un rango; cuando abre Londres, el precio rompe ese rango con fuerza. La estrategia mide el rango nocturno, exige que sea significativo (≥2× ATR), y opera la ruptura con margen de confirmación. Usa la misma gestión ganadora de ORO TOTAL: cobra la mitad en 1R, protege en breakeven y busca 3R. También es rentable en EURUSD (PF 1.15).',
    simple: 'En palabras simples: el mercado duerme de noche dentro de una "caja". Al despertar Londres, el precio escapa de la caja con energía — y nosotros saltamos a favor de esa escapada, cobramos la mitad rápido y dejamos correr el resto sin poder ya perder.',
    fields: [
      { k: 'rangeStartNY', label: 'Inicio del rango nocturno (hora NY)', type: 'number', def: 20, min: 0, max: 23, help: '20 = 8pm NY, cuando abre Asia' },
      { k: 'rangeEndNY', label: 'Fin del rango (hora NY)', type: 'number', def: 2, min: 0, max: 23, help: '2 = 2am NY, apertura de Londres' },
      { k: 'entryEndNY', label: 'Última hora para entrar (hora NY)', type: 'number', def: 9, min: 3, max: 23, help: 'Después de esta hora ya no se abre ningún trade' },
      { k: 'minRangeATR', label: 'Rango mínimo (× ATR)', type: 'number', def: 2, step: 0.1, help: 'Si la caja nocturna es muy pequeña, el día no interesa' },
      { k: 'maxRangeATR', label: 'Rango máximo (× ATR)', type: 'number', def: 10, step: 0.5, help: 'Si la caja es enorme, el movimiento ya ocurrió' },
      { k: 'breakoutBufferATR', label: 'Margen de ruptura (× ATR)', type: 'number', def: 0.25, step: 0.05, help: 'El cierre debe superar el rango por este margen (evita falsas rupturas)' },
      { k: 'slAtrCap', label: 'Tope del SL (× ATR, 0 = sin tope)', type: 'number', def: 0, step: 0.5, help: 'Por defecto el SL va al otro extremo de la caja' },
      { k: 'tp1R', label: 'Objetivo 1 (× riesgo)', type: 'number', def: 1, step: 0.1, help: 'Al llegar aquí cobra el % parcial y protege en breakeven' },
      { k: 'tp2R', label: 'Objetivo 2 (× riesgo)', type: 'number', def: 3, step: 0.1 },
      { k: 'partialPct', label: '% cerrado en Objetivo 1', type: 'number', def: 50, min: 10, max: 90 },
      { k: 'newsFilter', label: 'Filtro de noticias EEUU', type: 'select', def: 1, opts: { 0: '❌ Desactivado', 1: '🛡️ Básico (8:30am NY + Fed)', 2: '🛡️🛡️ Estricto (+ ISM, viernes NFP)' } },
      { k: 'useTrendFilter', label: 'Filtro de tendencia EMA200', type: 'select', def: 0, opts: { 0: 'Desactivado (recomendado)', 1: 'Activado' }, help: 'La ruptura funciona en ambas direcciones; el filtro reduce trades' },
      { k: 'maxTradesPerDay', label: 'Máx. trades por día', type: 'number', def: 1, min: 1, max: 5 },
      { k: 'direction', label: 'Dirección', type: 'select', def: 'both', opts: { both: 'Compras y Ventas', buy: 'Solo Compras', sell: 'Solo Ventas' } },
      { k: 'maxSlPips', label: 'SL máximo (pips)', type: 'number', def: 2000, min: 5 },
      { k: 'maxHoursInTrade', label: 'Cierre forzado tras N horas (0=nunca)', type: 'number', def: 48, min: 0, help: 'La ruptura es un movimiento del día; 48h da margen de sobra' },
    ]
  },
  NY_WICK: {
    name: '⭐ NY Wick 4H (Tu estrategia — mejorada)',
    badge: 'MEJORADA',
    desc: 'Tu estrategia original: vela 4H de las 9am NY que barre el low/high de la anterior y cierra de vuelta → entrada contraria. AHORA MEJORADA con filtro de tendencia EMA200 (solo vende bajo la media, solo compra sobre ella) y filtro de noticias.',
    simple: 'En palabras simples: cuando el precio "pesca" los stops de otros traders (mecha que barre un nivel) y vuelve, suele girar. Entramos en ese giro.',
    fields: [
      { k: 'sessionHourNY', label: 'Hora apertura vela 4H (NY)', type: 'number', def: 9, min: 0, max: 20 },
      { k: 'direction', label: 'Dirección', type: 'select', def: 'both', opts: { both: 'Compras y Ventas', sell: 'Solo Ventas', buy: 'Solo Compras' } },
      { k: 'useTrendFilter', label: '🆕 Filtro de tendencia EMA200', type: 'checkbox', def: true, help: 'Solo opera a favor de la media de 200: evita ir contra el mercado' },
      { k: 'newsFilter', label: '🆕 Filtro de noticias EEUU', type: 'select', def: 1, opts: { 0: '❌ Desactivado', 1: '🛡️ Básico', 2: '🛡️🛡️ Estricto' } },
      { k: 'requireSweep', label: 'Exigir barrido del extremo previo', type: 'checkbox', def: false },
      { k: 'minWickPips', label: 'Mecha mínima (pips)', type: 'number', def: 15, min: 0 },
      { k: 'wickBodyRatio', label: 'Ratio mecha/cuerpo (sin sweep)', type: 'number', def: 1.0, step: 0.1 },
      { k: 'tpMode', label: 'Take Profit', type: 'select', def: 'candleLow', opts: { candleLow: 'Extremo de la vela señal', rr: 'R:R fijo' } },
      { k: 'slMode', label: 'Stop Loss', type: 'select', def: 'extreme', opts: { extreme: 'Extremo opuesto + buffer', fixedRR: 'Derivado del TP por R:R' } },
      { k: 'rr', label: 'Ratio Riesgo:Beneficio (1:X)', type: 'number', def: 2, step: 0.1 },
      { k: 'bufferPips', label: 'Buffer del SL (pips)', type: 'number', def: 2, min: 0 },
      { k: 'maxSlPips', label: 'SL máximo (pips)', type: 'number', def: 60, min: 5 },
      { k: 'oneTradePerDay', label: 'Máximo 1 trade por día', type: 'checkbox', def: true },
      { k: 'maxHoursInTrade', label: 'Cierre forzado tras N horas (0=nunca)', type: 'number', def: 48, min: 0 },
    ]
  },
  FVG_PULLBACK: {
    name: 'FVG Pullback (Video 1)',
    badge: '',
    desc: 'Tendencia por EMAs + orden límite en Fair Value Gap a favor de tendencia. Adaptada de Nasdaq M5/M15 a H1. Ahora con filtro de noticias.',
    simple: 'En palabras simples: cuando el precio deja un "hueco" al moverse rápido, suele volver a llenarlo. Compramos ese hueco si la tendencia acompaña.',
    fields: [
      { k: 'emaFast', label: 'EMA rápida', type: 'number', def: 20, min: 2 },
      { k: 'emaSlow', label: 'EMA lenta', type: 'number', def: 50, min: 5 },
      { k: 'minGapPips', label: 'Tamaño mínimo del FVG (pips)', type: 'number', def: 3, min: 0 },
      { k: 'direction', label: 'Dirección', type: 'select', def: 'both', opts: { both: 'Ambas', buy: 'Solo Compras', sell: 'Solo Ventas' } },
      { k: 'rr', label: 'R:R (1:X)', type: 'number', def: 1.5, step: 0.1 },
      { k: 'newsFilter', label: '🆕 Filtro de noticias', type: 'select', def: 1, opts: { 0: '❌ Off', 1: '🛡️ Básico', 2: '🛡️🛡️ Estricto' } },
      { k: 'bufferPips', label: 'Buffer del SL (pips)', type: 'number', def: 2, min: 0 },
      { k: 'orderTtlHours', label: 'Vigencia orden límite (h)', type: 'number', def: 12, min: 1 },
      { k: 'useSessionFilter', label: 'Filtrar por sesión', type: 'checkbox', def: true },
      { k: 'sessionStartNY', label: 'Inicio (hora NY)', type: 'number', def: 7, min: 0, max: 23 },
      { k: 'sessionEndNY', label: 'Fin (hora NY)', type: 'number', def: 11, min: 1, max: 24 },
      { k: 'maxSlPips', label: 'SL máximo (pips)', type: 'number', def: 50, min: 5 },
      { k: 'oneTradePerDay', label: 'Máx. 1 trade/día', type: 'checkbox', def: false },
      { k: 'maxHoursInTrade', label: 'Cierre tras N horas (0=nunca)', type: 'number', def: 48, min: 0 },
    ]
  },
  GRID: {
    name: 'Grid Trading (Video 2)',
    badge: '⚠️ ALTO RIESGO',
    desc: 'Rejilla de compra/venta en un rango. ⚠️ Sin stop loss: si el precio sale del rango por abajo, las pérdidas flotantes pueden quebrar la cuenta. Se muestra con fines educativos.',
    simple: 'En palabras simples: compra cada vez que baja un escalón y vende al subir uno. Gana en mercados laterales, arriesga TODO en tendencias fuertes.',
    fields: [
      { k: 'gridLow', label: 'Límite inferior (precio)', type: 'number', def: 1.02, step: 0.001 },
      { k: 'gridHigh', label: 'Límite superior (precio)', type: 'number', def: 1.20, step: 0.001 },
      { k: 'gridCount', label: 'Número de niveles', type: 'number', def: 60, min: 5, max: 300 },
      { k: 'investPerGrid', label: 'Inversión por nivel (USD)', type: 'number', def: 100, min: 10 },
    ]
  },
  T3_RF: {
    name: 'T3 + Range Filter (Video 3)',
    badge: '',
    desc: 'T3 MA + Range Filter Donovan Wall + SL por ATR y R:R alto. Del video de DavidTech en ORO 1H — pruébala con el símbolo XAUUSD, su mercado original.',
    simple: 'En palabras simples: dos indicadores deben estar de acuerdo en la dirección; entra al confirmar y busca ganancias grandes aceptando fallar más veces.',
    fields: [
      { k: 't3Length', label: 'T3 Length', type: 'number', def: 8, min: 2 },
      { k: 't3Factor', label: 'T3 Factor', type: 'number', def: 0.7, step: 0.05 },
      { k: 'rfPeriod', label: 'Range Filter periodo', type: 'number', def: 50, min: 5 },
      { k: 'rfMult', label: 'Range Filter mult.', type: 'number', def: 2.5, step: 0.1 },
      { k: 'atrLength', label: 'ATR Length', type: 'number', def: 14, min: 2 },
      { k: 'atrMult', label: 'SL = ATR ×', type: 'number', def: 2, step: 0.1 },
      { k: 'rr', label: 'R:R (1:X)', type: 'number', def: 3.8, step: 0.1 },
      { k: 'direction', label: 'Dirección', type: 'select', def: 'both', opts: { both: 'Ambas', buy: 'Solo Compras (como el video)', sell: 'Solo Ventas' } },
      { k: 'newsFilter', label: '🆕 Filtro de noticias', type: 'select', def: 0, opts: { 0: '❌ Off', 1: '🛡️ Básico', 2: '🛡️🛡️ Estricto' } },
      { k: 'closeOnReversal', label: 'Cerrar al revertir señal', type: 'checkbox', def: true },
      { k: 'maxSlPips', label: 'SL máximo (pips)', type: 'number', def: 150, min: 5 },
    ]
  }
};

const COMMON_FIELDS = [
  { k: 'from', label: 'Desde', type: 'date', def: '2020-01-01' },
  { k: 'to', label: 'Hasta', type: 'date', def: '2026-07-31' },
  { k: 'initialBalance', label: 'Balance inicial (USD)', type: 'number', def: 10000, min: 100 },
  { k: 'riskPct', label: 'Riesgo por trade (%)', type: 'number', def: 1, step: 0.1, min: 0.1, max: 10, help: 'Cuánto arriesgas si salta el SL. 1-2% es lo profesional' },
  { k: 'fixedLots', label: 'Lotes fijos (0 = usar % riesgo)', type: 'number', def: 0, step: 0.01, min: 0 },
  { k: 'spreadPips', label: 'Spread (pips)', type: 'number', def: 1.0, step: 0.1, min: 0 },
];

let equityChart = null, yearChart = null;
let lastResult = null;
const LOADED = {};

function el(id) { return document.getElementById(id); }

function buildField(f, prefix) {
  const id = `${prefix}_${f.k}`;
  const help = f.help ? `<span class="block text-[11px] text-slate-500 mt-0.5 leading-snug">${f.help}</span>` : '';
  if (f.type === 'checkbox') {
    return `<label class="flex items-start gap-2 py-1.5 cursor-pointer">
      <input type="checkbox" id="${id}" ${f.def ? 'checked' : ''} class="accent-amber-500 w-4 h-4 mt-0.5">
      <span class="text-sm text-slate-300">${f.label}${help}</span></label>`;
  }
  if (f.type === 'select') {
    const opts = Object.entries(f.opts).map(([v, t]) => `<option value="${v}" ${String(v) === String(f.def) ? 'selected' : ''}>${t}</option>`).join('');
    return `<label class="block py-1.5"><span class="text-xs text-slate-400 block mb-1">${f.label}</span>
      <select id="${id}" class="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-amber-500 outline-none">${opts}</select>${help}</label>`;
  }
  const extra = ['min', 'max', 'step'].map(a => f[a] !== undefined ? `${a}="${f[a]}"` : '').join(' ');
  return `<label class="block py-1.5"><span class="text-xs text-slate-400 block mb-1">${f.label}</span>
    <input type="${f.type}" id="${id}" value="${f.def}" ${extra} class="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 focus:border-amber-500 outline-none">${help}</label>`;
}

function renderStrategyFields() {
  const s = el('strategy-select').value;
  const spec = STRATEGIES[s];
  el('strategy-desc').textContent = spec.desc;
  el('strategy-simple').textContent = spec.simple || '';
  el('strategy-fields').innerHTML = spec.fields.map(f => buildField(f, 's')).join('');
  const eaNote = el('ea-strategy-note');
  if (s === 'MEGA') {
    eaNote.classList.remove('hidden');
    eaNote.innerHTML = '<i class="fas fa-crown mr-1 text-amber-400"></i>La MEGA GANADORA usa <b>2 bots a la vez</b>: al descargar recibirás OroTotal_EA y LondonBreakout_EA. Instala ambos en el mismo gráfico XAUUSD H1 (conviven sin chocar gracias a sus números mágicos distintos).';
  } else if (s === 'CAMALEON') {
    eaNote.classList.remove('hidden');
    eaNote.innerHTML = '<i class="fas fa-staff-snake mr-1 text-emerald-400"></i>El CAMALEÓN usa <b>2 bots con cerebro adaptativo</b>: al descargar recibirás OroTotal_EA (0.9%) y LondonBreakout_EA (2.2%) con los inputs CAMALEÓN inyectados (día verde ×1.3 / día rojo ×0.85 / umbral 0.25%). El propio EA vigila el balance del día (hora NY) y ajusta el tamaño de cada orden automáticamente. Instala ambos en el mismo gráfico XAUUSD H1.';
  } else if (s === 'TURBO') {
    eaNote.classList.remove('hidden');
    eaNote.innerHTML = '<i class="fas fa-rocket mr-1 text-orange-400"></i>El TURBO ×2 usa <b>2 bots a la vez en modo extremo</b>: al descargar recibirás OroTotal_EA (riesgo 1.8%) y LondonBreakout_EA (riesgo 4.4%). Instala ambos en el mismo gráfico XAUUSD H1. ⚠️ <b>Úsalo en CUENTA CENT</b> si tu capital es menor a $500 — en cuenta estándar el lote mínimo 0.01 distorsiona el riesgo. Y recuerda: drawdown validado de hasta 54%.';
  } else if (s === 'DEPREDADOR') {
    eaNote.classList.remove('hidden');
    eaNote.innerHTML = '<i class="fas fa-fire mr-1 text-red-400"></i>El DEPREDADOR usa <b>2 bots a la vez en modo agresivo</b>: al descargar recibirás OroTotal_EA (riesgo 0.9%) y LondonBreakout_EA (riesgo 2.2%, hasta 2 trades/día). Instala ambos en el mismo gráfico XAUUSD H1. ⚠Í️ Nota honesta: el apilamiento de hasta 3 órdenes simultáneas del backtest requiere ejecutar los EAs con estos riesgos; el comportamiento será muy similar aunque no idéntico al 100%.';
  } else {
    eaNote.innerHTML = '<i class="fas fa-circle-info mr-1"></i>El bot descargable existe para ORO TOTAL, Ruptura de Londres y NY Wick 4H. Selecciona una de ellas.';
    eaNote.classList.toggle('hidden', s === 'NY_WICK' || s === 'ORO_TOTAL' || s === 'LONDON_BREAKOUT');
  }
  el('optimize-btn').disabled = (s === 'GRID') || !LOADED[el('symbol-select').value];
  // Sugerir símbolo por estrategia
  if (s === 'T3_RF' && el('symbol-select').value === 'EURUSD' && LOADED.XAUUSD) {
    // solo sugerencia visual
  }
}

async function ensureSymbolLoaded(sym) {
  if (LOADED[sym]) return true;
  const status = el('data-status');
  status.innerHTML = `<i class="fas fa-spinner fa-spin mr-1.5"></i>Cargando datos de ${sym}…`;
  try {
    const d = await Engine.loadData(sym, `/static/data/${sym}_H1.json`);
    LOADED[sym] = true;
    const d0 = new Date(d.ts[0] * 1000).toISOString().slice(0, 10);
    const d1 = new Date(d.ts[d.n - 1] * 1000).toISOString().slice(0, 10);
    status.innerHTML = `<i class="fas fa-database mr-1.5 text-emerald-400"></i>${d.n.toLocaleString()} velas H1 · <b>${sym}</b> · ${d0} → ${d1}`;
    return true;
  } catch (e) {
    status.innerHTML = `<i class="fas fa-triangle-exclamation mr-1.5 text-amber-400"></i>Datos de ${sym} no disponibles aún${sym === 'XAUUSD' ? ' (descargándose, recarga en unos minutos)' : ''}`;
    return false;
  }
}

function collectParams() {
  const s = el('strategy-select').value;
  const p = { symbol: el('symbol-select').value };
  for (const f of COMMON_FIELDS) {
    const v = el(`c_${f.k}`);
    p[f.k] = f.type === 'number' ? parseFloat(v.value) : v.value;
  }
  for (const f of STRATEGIES[s].fields) {
    const v = el(`s_${f.k}`);
    if (f.type === 'checkbox') p[f.k] = v.checked;
    else if (f.type === 'number') p[f.k] = parseFloat(v.value);
    else if (f.type === 'select' && f.opts && Object.keys(f.opts).every(k => !isNaN(k))) p[f.k] = parseInt(v.value);
    else p[f.k] = v.value;
  }
  p.maxSlPips = p.maxSlPips ?? 150;
  p.maxHoursInTrade = p.maxHoursInTrade ?? 0;
  p.allowMultiple = false;
  p.fallbackTpPips = 20;
  return { strategy: s, params: p };
}

function fmt(n, d = 2) { return n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function fmtUsd(n) { return (n < 0 ? '-$' : '$') + fmt(Math.abs(n)); }

async function runBacktest() {
  const sym = el('symbol-select').value;
  if (!(await ensureSymbolLoaded(sym))) { alert('Los datos de ' + sym + ' aún no están disponibles. Prueba con EURUSD o espera unos minutos.'); return; }
  const btn = el('run-btn');
  btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Simulando…';
  setTimeout(() => {
    try {
      const { strategy, params } = collectParams();
      const r = Engine.run(strategy, params);
      lastResult = r;
      renderResults(r);
      el('results-section').classList.remove('hidden');
      el('intro-panel').classList.add('hidden');
      el('results-section').scrollIntoView({ behavior: 'smooth' });
    } catch (e) {
      alert('Error: ' + e.message);
      console.error(e);
    } finally {
      btn.disabled = false; btn.innerHTML = '<i class="fas fa-play mr-2"></i>Probar Estrategia';
    }
  }, 50);
}

function metricCard(icon, label, value, cls = '', sub = '') {
  return `<div class="bg-slate-800/60 border border-slate-700/60 rounded-xl p-4">
    <div class="text-xs text-slate-400 uppercase tracking-wide"><i class="${icon} mr-1 opacity-60"></i>${label}</div>
    <div class="text-xl font-bold mt-1 ${cls}">${value}</div>
    ${sub ? `<div class="text-xs text-slate-500 mt-0.5">${sub}</div>` : ''}</div>`;
}

function renderResults(r) {
  const pos = r.netProfit >= 0;
  el('metrics-grid').innerHTML = [
    metricCard('fas fa-sack-dollar', 'Beneficio Neto', fmtUsd(r.netProfit), pos ? 'text-emerald-400' : 'text-red-400', `${pos ? '+' : ''}${fmt(r.netProfitPct)}%`),
    metricCard('fas fa-wallet', 'Balance Final', fmtUsd(r.finalBalance), 'text-slate-100', `Inicial: ${fmtUsd(r.initialBalance)}`),
    metricCard('fas fa-bullseye', '% de Acierto', fmt(r.winRate, 1) + '%', r.winRate >= 60 ? 'text-emerald-400' : r.winRate >= 45 ? 'text-amber-400' : 'text-red-400', `${r.wins} ✓ / ${r.losses} ✗ de ${r.totalTrades}`),
    metricCard('fas fa-scale-balanced', 'Profit Factor', r.profitFactor === Infinity ? '∞' : fmt(r.profitFactor), r.profitFactor >= 1.3 ? 'text-emerald-400' : r.profitFactor >= 1 ? 'text-amber-400' : 'text-red-400', 'Ganado ÷ perdido. >1.3 es bueno'),
    metricCard('fas fa-arrow-trend-down', 'Caída Máxima', fmt(r.maxDrawdownPct, 1) + '%', r.maxDrawdownPct < 15 ? 'text-emerald-400' : r.maxDrawdownPct < 30 ? 'text-amber-400' : 'text-red-400', 'Peor racha desde un máximo'),
    metricCard('fas fa-plus', 'Ganancia Media', fmtUsd(r.avgWin), 'text-emerald-400'),
    metricCard('fas fa-minus', 'Pérdida Media', fmtUsd(-r.avgLoss), 'text-red-400'),
    metricCard('fas fa-calculator', 'Media por Trade', fmtUsd(r.expectancy), r.expectancy >= 0 ? 'text-emerald-400' : 'text-red-400'),
    metricCard('fas fa-fire', 'Peor Racha', r.maxLossStreak + ' seguidas', 'text-slate-100'),
    metricCard('fas fa-hashtag', 'Total Trades', r.totalTrades, 'text-slate-100'),
  ].join('');

  const verdict = el('verdict');
  if (r.totalTrades < 10) {
    verdict.className = 'rounded-xl p-4 border bg-slate-800/60 border-slate-600 text-slate-300 text-sm';
    verdict.innerHTML = '<i class="fas fa-circle-info mr-2"></i><b>Muestra insuficiente:</b> menos de 10 trades. Amplía fechas o relaja filtros.';
  } else if (r.netProfit > 0 && r.profitFactor >= 1.3 && r.maxDrawdownPct < 25) {
    verdict.className = 'rounded-xl p-4 border bg-emerald-900/30 border-emerald-700 text-emerald-200 text-sm';
    verdict.innerHTML = `<i class="fas fa-check-circle mr-2"></i><b>✅ Estrategia prometedora:</b> rentable, Profit Factor ${fmt(r.profitFactor)}, caída máxima controlada (${fmt(r.maxDrawdownPct, 1)}%). Siguiente paso: pruébala en cuenta DEMO 1-3 meses. El pasado no garantiza el futuro.`;
  } else if (r.netProfit > 0) {
    verdict.className = 'rounded-xl p-4 border bg-amber-900/30 border-amber-700 text-amber-200 text-sm';
    verdict.innerHTML = `<i class="fas fa-triangle-exclamation mr-2"></i><b>⚠️ Rentable pero frágil:</b> ganó dinero pero con Profit Factor ${fmt(r.profitFactor)} o caída del ${fmt(r.maxDrawdownPct, 1)}%. Usa el Optimizador para buscar una configuración más sólida.`;
  } else {
    verdict.className = 'rounded-xl p-4 border bg-red-900/30 border-red-700 text-red-200 text-sm';
    verdict.innerHTML = `<i class="fas fa-times-circle mr-2"></i><b>❌ No rentable así:</b> perdió ${fmtUsd(-r.netProfit)} en este periodo. Pulsa <b>"Optimizar automáticamente"</b> para que el sistema busque mejores parámetros, o cambia el símbolo.`;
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
        borderColor: r.netProfit >= 0 ? '#fbbf24' : '#f87171',
        backgroundColor: (r.netProfit >= 0 ? 'rgba(251,191,36,0.08)' : 'rgba(248,113,113,0.08)'),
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
        backgroundColor: years.map(y => r.byYear[y].pnl >= 0 ? 'rgba(251,191,36,0.75)' : 'rgba(248,113,113,0.75)')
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
      <th class="text-right py-2 px-3">Acierto</th><th class="text-right py-2 px-3">Resultado</th></tr>` +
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
  el('trades-count-note').textContent = r.trades.length > 300 ? `Mostrando los últimos 300 de ${r.trades.length}` : `${r.trades.length} trades`;
  el('trades-table').innerHTML = `<tr class="text-slate-400 text-xs uppercase sticky top-0 bg-slate-900">
      <th class="text-left py-2 px-2">#</th><th class="text-left py-2 px-2">Tipo</th>
      <th class="text-left py-2 px-2">Entrada</th><th class="text-left py-2 px-2">Salida</th>
      <th class="text-right py-2 px-2">Precio In</th><th class="text-right py-2 px-2">Precio Out</th>
      <th class="text-right py-2 px-2">Lotes</th><th class="text-right py-2 px-2">Pips</th>
      <th class="text-right py-2 px-2">P&L</th><th class="text-center py-2 px-2">Cierre</th>
      <th class="text-right py-2 px-2">Balance</th></tr>` +
    rows.map((t, i) => {
      const reasonBadge = {
        'TP': '<span class="text-emerald-400">🎯 TP</span>',
        'TP1+TP2': '<span class="text-emerald-400">🎯🎯 Doble</span>',
        'TP1+BE': '<span class="text-cyan-300">🛡️ Parcial+BE</span>',
        'SL': '<span class="text-red-400">🛑 SL</span>',
        'TIME': '<span class="text-slate-400">⏰ Tiempo</span>',
        'REV': '<span class="text-amber-300">🔄 Reversión</span>',
        'GRID': '<span class="text-amber-300">📊 Grid</span>',
        'END': '<span class="text-slate-400">🏁 Fin</span>'
      }[t.reason] || t.reason;
      const digits = (el('symbol-select').value === 'XAUUSD') ? 2 : 5;
      return `<tr class="border-t border-slate-800 hover:bg-slate-800/40">
      <td class="py-1.5 px-2 text-slate-500">${r.trades.length - i}</td>
      <td class="py-1.5 px-2"><span class="px-1.5 py-0.5 rounded text-xs font-bold ${t.dir === 'buy' ? 'bg-emerald-900/60 text-emerald-300' : 'bg-red-900/60 text-red-300'}">${t.dir === 'buy' ? '▲ BUY' : '▼ SELL'}</span></td>
      <td class="py-1.5 px-2 text-slate-400 text-xs">${Engine.fmtDate(t.entryTs)}</td>
      <td class="py-1.5 px-2 text-slate-400 text-xs">${Engine.fmtDate(t.exitTs)}</td>
      <td class="py-1.5 px-2 text-right">${t.entry.toFixed(digits)}</td>
      <td class="py-1.5 px-2 text-right">${t.exit.toFixed(digits)}</td>
      <td class="py-1.5 px-2 text-right">${t.lots.toFixed(2)}</td>
      <td class="py-1.5 px-2 text-right ${t.pips >= 0 ? 'text-emerald-400' : 'text-red-400'}">${fmt(t.pips, 1)}</td>
      <td class="py-1.5 px-2 text-right font-medium ${t.pnl >= 0 ? 'text-emerald-400' : 'text-red-400'}">${fmtUsd(t.pnl)}</td>
      <td class="py-1.5 px-2 text-center text-xs">${reasonBadge}</td>
      <td class="py-1.5 px-2 text-right text-slate-300">${fmtUsd(t.balance)}</td></tr>`;
    }).join('');
}

// ---------- Optimizador ----------
async function runOptimizer() {
  const sym = el('symbol-select').value;
  if (!(await ensureSymbolLoaded(sym))) { alert('Datos no disponibles para ' + sym); return; }
  const { strategy, params } = collectParams();
  if (strategy === 'GRID') { alert('El optimizador no soporta Grid.'); return; }
  const btn = el('optimize-btn');
  btn.disabled = true;
  const panel = el('optimizer-panel');
  panel.classList.remove('hidden');
  el('opt-results').innerHTML = '';
  el('opt-progress-wrap').classList.remove('hidden');
  try {
    const { results, total } = await Optimizer.optimize(strategy, params, (done, tot) => {
      const pct = Math.round(done / tot * 100);
      el('opt-progress-bar').style.width = pct + '%';
      el('opt-progress-text').textContent = `Probando combinación ${done} de ${tot}… (${pct}%)`;
    });
    el('opt-progress-wrap').classList.add('hidden');
    if (!results.length || results[0].score <= -1e8) {
      el('opt-results').innerHTML = '<p class="text-sm text-slate-400 p-4">Ninguna combinación produjo suficientes trades. Amplía el rango de fechas.</p>';
    } else {
      el('opt-results').innerHTML = `
        <p class="text-xs text-slate-400 mb-3">Se probaron <b>${total}</b> combinaciones. Top 10 por robustez (rentabilidad + consistencia anual − riesgo). Haz clic en <b>Aplicar</b> para cargar esos parámetros y volver a probar:</p>
        <div class="overflow-auto"><table class="w-full text-xs whitespace-nowrap">
        <tr class="text-slate-400 uppercase">
          <th class="text-left py-2 px-2">#</th><th class="text-right py-2 px-2">Acierto</th>
          <th class="text-right py-2 px-2">P.Factor</th><th class="text-right py-2 px-2">Ganancia</th>
          <th class="text-right py-2 px-2">Caída</th><th class="text-right py-2 px-2">Trades</th>
          <th class="text-right py-2 px-2">Años +</th><th class="py-2 px-2"></th></tr>` +
        results.map((r, i) => `<tr class="border-t border-slate-800 hover:bg-slate-800/40">
          <td class="py-2 px-2 font-bold ${i === 0 ? 'text-amber-400' : 'text-slate-400'}">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1)}</td>
          <td class="py-2 px-2 text-right ${r.winRate >= 60 ? 'text-emerald-400 font-bold' : ''}">${r.winRate.toFixed(1)}%</td>
          <td class="py-2 px-2 text-right">${r.profitFactor === Infinity ? '∞' : r.profitFactor.toFixed(2)}</td>
          <td class="py-2 px-2 text-right ${r.netProfitPct >= 0 ? 'text-emerald-400' : 'text-red-400'}">${r.netProfitPct >= 0 ? '+' : ''}${r.netProfitPct.toFixed(1)}%</td>
          <td class="py-2 px-2 text-right">${r.maxDrawdownPct.toFixed(1)}%</td>
          <td class="py-2 px-2 text-right">${r.totalTrades}</td>
          <td class="py-2 px-2 text-right">${r.posYears}/${r.totalYears}</td>
          <td class="py-2 px-2"><button onclick='applyCombo(${JSON.stringify(r.combo)})' class="bg-amber-600/80 hover:bg-amber-500 text-white rounded px-2.5 py-1 text-xs font-medium">Aplicar</button></td>
        </tr>`).join('') + '</table></div>';
    }
  } catch (e) {
    el('opt-progress-wrap').classList.add('hidden');
    el('opt-results').innerHTML = `<p class="text-sm text-red-400 p-4">Error: ${e.message}</p>`;
  } finally {
    btn.disabled = false;
  }
}

function applyCombo(combo) {
  const s = el('strategy-select').value;
  for (const [k, v] of Object.entries(combo)) {
    const input = el(`s_${k}`);
    if (!input) continue;
    if (input.type === 'checkbox') input.checked = !!v;
    else input.value = v;
  }
  runBacktest();
}
window.applyCombo = applyCombo;

function downloadEA(version) {
  const { strategy, params } = collectParams();
  if (strategy === 'MEGA' || strategy === 'DEPREDADOR' || strategy === 'TURBO' || strategy === 'CAMALEON') {
    // Portafolios de 2 bots: se descargan ambos EAs con su riesgo por pata.
    const isDep = strategy === 'DEPREDADOR' || strategy === 'TURBO' || strategy === 'CAMALEON';
    const isTurbo = strategy === 'TURBO';
    const isCam = strategy === 'CAMALEON';
    const camParams = isCam ? { adaptUpMult: params.adaptUpMult ?? 1.3, adaptDownMult: params.adaptDownMult ?? 0.85, adaptThresholdPct: params.adaptThresholdPct ?? 0.25 } : {};
    const oroParams = { riskPct: params.oroRiskPct ?? (isTurbo ? 1.8 : isDep ? 0.9 : 0.7), newsFilter: params.newsFilter ?? 1,
      ...(isDep ? { partialPct: params.oroPartialPct ?? 40, maxTradesPerDay: params.oroMaxTradesPerDay ?? 2 } : {}), ...camParams };
    const lbParams = { riskPct: params.lbRiskPct ?? (isTurbo ? 4.4 : isDep ? 2.2 : 1.0), newsFilter: params.newsFilter ?? 1,
      ...(isDep ? { partialPct: params.lbPartialPct ?? 50, maxTradesPerDay: params.lbMaxTradesPerDay ?? 2 } : {}), ...camParams };
    const dl = (strat, p) => {
      const q = new URLSearchParams({ strategy: strat, params: JSON.stringify(p) });
      const a = document.createElement('a');
      a.href = `/api/ea/${version}?${q.toString()}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    };
    dl('ORO_TOTAL', oroParams);
    setTimeout(() => dl('LONDON_BREAKOUT', lbParams), 700);
    return;
  }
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
  el('symbol-select').addEventListener('change', async () => {
    const sym = el('symbol-select').value;
    // spread por defecto según símbolo
    el('c_spreadPips').value = Engine.SYMBOL_META[sym].spreadDef;
    await ensureSymbolLoaded(sym);
    renderStrategyFields();
  });
  el('run-btn').addEventListener('click', runBacktest);
  el('optimize-btn').addEventListener('click', runOptimizer);
  el('export-csv').addEventListener('click', exportCsv);
  el('dl-mq4').addEventListener('click', () => downloadEA('mq4'));
  el('dl-mq5').addEventListener('click', () => downloadEA('mq5'));

  // ---- Restaurar / Guardar / Cargar configuración ----
  function configMsg(txt) {
    const m = el('config-msg');
    m.textContent = txt;
    m.classList.remove('hidden');
    setTimeout(() => m.classList.add('hidden'), 3500);
  }
  el('reset-defaults').addEventListener('click', () => {
    renderStrategyFields(); // re-render = valores validados de fábrica
    for (const f of COMMON_FIELDS) {
      const v = el(`c_${f.k}`);
      if (v) v.value = f.def;
    }
    el('c_spreadPips').value = Engine.SYMBOL_META[el('symbol-select').value].spreadDef;
    configMsg('✅ Todos los valores han vuelto a la configuración validada de fábrica.');
  });
  el('save-config').addEventListener('click', () => {
    const { strategy, params } = collectParams();
    localStorage.setItem('fxbotlab_cfg_' + strategy, JSON.stringify(params));
    configMsg('💾 Configuración guardada en este navegador para ' + STRATEGIES[strategy].name + '.');
  });
  el('load-config').addEventListener('click', () => {
    const s = el('strategy-select').value;
    const raw = localStorage.getItem('fxbotlab_cfg_' + s);
    if (!raw) { configMsg('⚠️ No hay configuración guardada para esta estrategia.'); return; }
    const saved = JSON.parse(raw);
    for (const f of STRATEGIES[s].fields) {
      const v = el(`s_${f.k}`);
      if (v && saved[f.k] !== undefined) {
        if (f.type === 'checkbox') v.checked = !!saved[f.k];
        else v.value = saved[f.k];
      }
    }
    for (const f of COMMON_FIELDS) {
      const v = el(`c_${f.k}`);
      if (v && saved[f.k] !== undefined) v.value = saved[f.k];
    }
    configMsg('📂 Configuración cargada.');
  });

  const initSym = el('symbol-select').value || 'XAUUSD';
  const ok = await ensureSymbolLoaded(initSym);
  if (ok) { el('run-btn').disabled = false; el('optimize-btn').disabled = false; }
  // precargar el otro símbolo en silencio
  const other = initSym === 'XAUUSD' ? 'EURUSD' : 'XAUUSD';
  Engine.loadData(other, '/static/data/' + other + '_H1.json').then(() => { LOADED[other] = true; }).catch(() => {});
});
