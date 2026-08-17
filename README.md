# FX Bot Lab PRO — Backtester Multi-Símbolo + ORO TOTAL + Generador de EA para MetaTrader 4/5

## Descripción del proyecto
- **Nombre**: FX Bot Lab PRO (webapp)
- **Objetivo**: Probar estrategias de trading contra datos históricos reales (EURUSD y XAUUSD/Oro, desde 2019 hasta hoy), optimizarlas automáticamente y generar el Expert Advisor (bot) listo para instalar en MetaTrader 4 o 5 con los mismos parámetros validados.
- **Idea central**: "Viajar al pasado" (p. ej. año 2020) y ver cómo le habría ido a la estrategia operando de forma real hasta el presente, con métricas profesionales y total honestidad (sin promesas falsas de % de acierto).

## URLs
- **Desarrollo (sandbox)**: https://3000-iuufido2l7g6l4etwsrua-b32ec7bb.sandbox.novita.ai
- **Producción**: (pendiente de desplegar a Cloudflare Pages)

## Funcionalidades completadas (v8)
0000. **🦎 CAMALEÓN (riesgo adaptativo — idea del usuario, validada)**: DEPREDADOR con "estado de ánimo" según el DÍA: día verde (> +0.25% del balance) → riesgo ×1.3; día rojo (< -0.25%) → riesgo ×0.85; neutro → normal. **Metodología**: se probaron 9 familias de cerebros adaptativos (percentil de volatilidad ATR-400, memoria de win-rate 20 trades, momentum del capital, día-adaptativo y combinaciones) → solo la familia "día" superó a la base manteniendo 7/7 años; grid de 117 configuraciones (up 1.0-1.6 × down 0.55-1.0 × umbral 0-0.5 × freno de vol) con doble estrés de spread (2.5 y 3.5); la elegida (1.3/0.85/0.25) es la MÁS ROBUSTA: 7/7 años en ambos spreads (las variantes más codiciosas 1.45-1.6 pierden 2021 con spread 3.5). **Resultado XAUUSD 2020-2026 $10k: +2,670% ($267,021), PF 1.39, DD 29.3%** (vs DEPREDADOR +2,401%, DD 28.9%). Monte Carlo 800,000 trayectorias (block-bootstrap de 20 trades que preserva rachas + bootstrap simple de control): mediana 12 meses 62-66% vs 60-63% base, con riesgo de cola idéntico (DD p95 ~35%). Mitades temporales ambas rentables (2020-22 PF 1.22, 2023-26 PF 1.43). Combinable con TURBO ×2 (mantiene 7/7, DD 55.1%, net $2.98M). **Implementado también en los EAs MQL4/MQL5** (inputs InpAdaptUpMult/InpAdaptDownMult/InpAdaptThreshold: el EA rastrea el balance de inicio del día NY y ajusta el lote de cada orden). **Cerebros RECHAZADOS con datos** (honestidad): volatilidad-defensa (-$54k), volatilidad-ataque (pierde 2021), memoria WR (DD +4.4%), momentum equity (-$98k, DD 35.8%), combinados (pierden 2021). Nota sobre "noticias en vivo": el filtro de noticias autónomo ya existente (ventanas horarias NFP/CPI/Fed) ES la versión validable de esa idea; depender de feeds externos en tiempo real introduce un punto de fallo no-backtesteable y no lo aprobamos.
000. **🚀 TURBO ×2 (techo de agresividad, para cuentas cent)**: el DEPREDADOR con riesgo duplicado (ORO 1.8% + Londres 4.4%, límite diario 4%). Se probaron los múltiplos ×2 a ×6 sobre las 42,000 velas reales: **×2 es el único que conserva 7/7 años positivos** ($10k → $2,544,669, PF 1.35, 1,965 trades). **Precio: drawdown máx. 53.7%** (×3 pierde un año y sube a 72% — rechazado). Diseñado para crecer cuentas pequeñas ($35-100) **en cuenta CENT** (en estándar el lote mínimo 0.01 distorsiona el riesgo). Monte Carlo honesto (50k sims, bootstrap de trades reales): desde $35 sin aportes la mediana a 24 meses es ~$190 (solo 10% alcanza $500); **con aportes de $40-60/mes la meta de $500 se alcanza en mediana 7-9 meses con probabilidad ~100% y ruina ~0%**. NO existe configuración validada que convierta $35 en $500 en un mes: se comprobó que exigiría ×20 de riesgo con 3.8% de éxito y 25% de ruina (documentado abajo).
00. **🔥 DEPREDADOR (modo AGRESIVO)**: la versión agresiva validada masivamente (4,896+ combinaciones en dos pasadas de optimización + análisis de sensibilidad + ventanas temporales + comparación de pares). Mismos dos motores validados (ORO TOTAL 0.9% + Ruptura de Londres 2.2%) pero con **apilamiento de hasta 3 órdenes simultáneas por motor** (solo en la misma dirección — anti-martingala: nunca promedia pérdidas), 2 trades/día por motor, cierre parcial ORO 40% (deja correr más lote), y los escudos de la MEGA (límite diario -2%, freno tras 4 pérdidas → riesgo mitad). Turbo opcional tras victorias (desactivado por defecto: sube neto pero también drawdown). **VALIDADO EN XAUUSD 2020-01 → 2026-07 con $10,000: +2,401% neto ($240,123), 7/7 años positivos, PF 1.39, WR 54.6%, 1,965 trades, expectativa $122/trade. PRECIO DE LA AGRESIVIDAD: drawdown máx. 28.9% y rachas de hasta 16 pérdidas**. Sensibilidad verificada (spread 3.5 sigue 7/7 con +$218k; vecinos de riesgo todos 7/7). Ambas mitades temporales rentables (2020-22 PF 1.22, 2023-26 PF 1.42). Par elegido tras comparación: XAUUSD (en EURUSD PF 0.98, no rentable). Descarga dual de EAs con los riesgos agresivos inyectados.
0. **👑 MEGA GANADORA (portafolio definitivo)**: ejecuta a la vez las 2 estrategias validadas (ORO TOTAL al 0.7% + Ruptura de Londres al 1.0%) sobre la misma cuenta, con dos protecciones automáticas: **límite de pérdida diaria** (si el día cae -2%, deja de operar hasta mañana) y **freno de racha** (tras 3 pérdidas seguidas, opera a mitad de riesgo hasta volver a ganar). **VALIDADA EN XAUUSD 2020-01 → 2026-07 con $10,000: +143% neto ($14,295), 7/7 años positivos, PF 1.26, WR 53.9%, drawdown máx. 10.8%, 1,090 trades, expectativa $13.11/trade**. Años: 2020 +28.1%, 2021 +1.0%, 2022 +23.3%, 2023 +15.7%, 2024 +13.3%, 2025 +54.7%, 2026 +6.8%. La mezcla de riesgos se eligió entre 81 combinaciones optimizadas. Al descargar el EA se obtienen los 2 bots (OroTotal_EA + LondonBreakout_EA) que conviven en el mismo gráfico gracias a números mágicos distintos (77712026 / 77722026).
1. **Backtester multi-símbolo en el navegador**: EURUSD (~44.000 velas H1, 2019-07 → 2026-07) y XAUUSD/Oro (mismo rango). Fuente: Dukascopy, BID. Cambio de símbolo con carga automática de datos.
2. **6 estrategias configurables**:
   - 👑 **ORO TOTAL** (estrategia nº 1, creada a medida): tendencia EMA50/200 + pullback a EMA21 (zona ATR) + vela de rechazo + confirmación RSI + ventana de sesión NY + **filtro de noticias autónomo** (sin API externa: bloquea 8:30 NY —NFP/CPI/GDP—, miércoles FOMC 2pm, con nivel estricto para ISM y primer viernes). Gestión en dos fases: **TP1 a 1R → cierre parcial + SL a breakeven → TP2 a 3R**. **VALIDADA EN XAUUSD (ORO)**: backtest 2020-01 → 2026-07, riesgo 1%: **+81.6% neto, 7/7 años positivos, PF 1.20, WR 53.1%, drawdown máx. 15.0%, 680 trades** (config por defecto: EMA21, zona 0.5 ATR, rechazo 50%, RSI 55/45, SL 2.5×ATR, TP1 1R/50%, TP2 3R, noticias nivel 1, máx. 2 trades/día). En EURUSD no es rentable (PF 0.88) — el mercado es demasiado eficiente/lateral para pullbacks de tendencia.
   - 🌅 **RUPTURA DE LONDRES** (estrategia nº 2, creada y validada masivamente): mide el rango de la sesión asiática (8pm→2am NY); si el rango es significativo (≥2× ATR) y el precio cierra fuera con margen de confirmación (0.25× ATR) tras abrir Londres, opera la ruptura con SL en el extremo opuesto del rango. Misma gestión en dos fases que ORO TOTAL. **VALIDADA EN XAUUSD con 15,552 combinaciones**: +103% en 2020-2026, **7/7 años positivos, PF 1.59, WR 57.8%, drawdown máx. 6.3%**, 372 trades, racha máx. de pérdidas 5. Sensibilidad verificada (parámetros vecinos siguen rentables, PF 1.26-1.62). También rentable en EURUSD (PF 1.15). EA MQL4/MQL5 disponible.
   - ⭐ **NY Wick 4H** (estrategia del usuario): vela 4H de las 9am NY; mecha que barre el extremo de la vela anterior → entrada en contra con R:R 1:2. Ahora con filtro de tendencia EMA200 y filtro de noticias opcionales.
   - **FVG Pullback** (Video 1): tendencia EMA 20/50 + orden en Fair Value Gap, ventana pre-NY.
   - **Grid Trading** (Video 2 - Pionex): rejilla por niveles, sin SL (riesgo documentado).
   - **T3 + Range Filter** (Video 3 - DavidTech): T3(8, 0.7) + Range Filter(50, 2.5) + SL ATR y R:R 3.8.
3. **Optimizador automático** (grid search en el navegador): prueba cientos/miles de combinaciones, puntúa por robustez (PF + años positivos − drawdown + neto, mínimo 30 trades) y permite aplicar la mejor combinación con un clic. Incluye espacio de búsqueda para la MEGA (mezclas de riesgo, límite diario, freno de racha).
3b. **Seguridad de configuración**: botones **"Restaurar valores validados"** (vuelve a los valores por defecto probados, imposible dañar nada), **"Guardar mi config"** y **"Cargar mi config"** (localStorage por estrategia, clave `fxbotlab_cfg_*`).
4. **Filtro de noticias autónomo** (`Engine.isNewsWindow`): 3 niveles (apagado / normal / estricto). No depende de ninguna API: usa las ventanas horarias fijas de las publicaciones económicas de EEUU.
5. **Métricas completas**: beneficio neto, win rate, profit factor, drawdown máximo, expectativa, racha máxima de pérdidas, desglose por año, curva de equity, historial de trades y exportación CSV. Convención conservadora: si SL y TP caben en la misma vela H1, se ejecuta el SL.
6. **Veredicto automático** con semáforo (prometedora / frágil / no rentable / muestra insuficiente).
7. **Generador de Expert Advisor** (.mq4 y .mq5) para **ORO TOTAL** (con cierre parcial + breakeven reales vía PositionClosePartial / OrderClose parcial) y **NY Wick 4H**, con los parámetros de la web inyectados como inputs. Manejo de dígitos para oro (2/1 dígitos) y forex (5/3 dígitos). DST de EEUU automático.
8. **Interfaz PRO**: tema dorado, banner de 4 pasos (Elige → Prueba → Optimiza → Descarga), explicaciones en lenguaje sencillo por estrategia y por campo, secciones plegables, panel "La verdad que nadie te dice" (honestidad sobre % de acierto).

## Endpoints funcionales
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/` | Interfaz principal (símbolo + estrategia + optimizador + resultados) |
| GET | `/static/data/EURUSD_H1.json` | Datos históricos EURUSD (columnas + delta de tiempo) |
| GET | `/static/data/XAUUSD_H1.json` | Datos históricos XAUUSD/Oro |
| GET | `/api/ea/mq4?strategy=X&params={json}` | Descarga EA MT4 (ORO_TOTAL, LONDON_BREAKOUT o NY_WICK) |
| GET | `/api/ea/mq5?strategy=X&params={json}` | Descarga EA MT5 |

## Arquitectura de datos
- **Formato de datos**: JSON columnar comprimido `{pair, tf, point, start, dt[], o[], h[], l[], c[]}` — precios como enteros ÷ point, tiempos como deltas.
- **Motor de backtest**: 100% en el navegador (JS puro) para evitar límites de CPU de Cloudflare Workers.
- **Sin base de datos**: los datos históricos son estáticos; los parámetros viajan en la URL del EA.

## Guía de uso
1. Abre la web, elige el símbolo (ORO/XAUUSD viene por defecto) y la estrategia (👑 MEGA GANADORA viene primera y ya trae todos los valores validados — no hay que tocar nada).
1b. Si algún valor se mueve por error, pulsa **Restaurar valores validados** y todo vuelve a la configuración probada.
2. Pulsa **Ejecutar Backtest** para ver cómo habría funcionado desde 2020.
3. (Opcional) Pulsa **Optimizar** para que el sistema busque la mejor combinación de parámetros y aplícala.
4. Descarga el EA (.mq5 o .mq4) y colócalo en la carpeta `Experts` de tu MetaTrader. Actívalo en el gráfico H1 del símbolo elegido.

## Advertencia honesta
Ningún sistema garantiza 89-100% de aciertos de forma sostenida. ORO TOTAL usa cierre parcial + breakeven para maximizar el % de operaciones no perdedoras de forma legítima, pero el rendimiento pasado no garantiza resultados futuros. La web lo explica claramente al usuario.

## Actualización automática de datos (GitHub Actions)
- **Workflow**: `.github/workflows/update-data.yml` — corre **cada domingo 06:00 UTC** (semanal), el **día 2 de cada mes 06:30 UTC** (mensual profundo) y **manualmente** con el botón "Run workflow" en la pestaña Actions de GitHub.
- **Qué hace**: 1) descarga velas H1 frescas de Dukascopy (XAUUSD + EURUSD, meses completos + días del mes en curso vía min1→H1), 2) re-ejecuta el motor de backtest contra las 4 estrategias vigiladas con umbrales de salud, 3) guarda `scripts/health_report.json`, 4) hace commit+push automático de los datos nuevos, 5) marca el workflow con ⚠️ si alguna estrategia se degradó por debajo de sus umbrales.
- **Scripts**: `scripts/update_data.py` (descarga incremental, atómica, aborta sin tocar nada si falla) y `scripts/revalidate.cjs` (mismo engine.js de la web).
- **Umbrales de salud**: MEGA PF≥1.10/DD≤20% · DEPREDADOR PF≥1.15/DD≤45% · Londres PF≥1.20/DD≤15% · ORO TOTAL PF≥1.05/DD≤25%.

## Despliegue
- **Plataforma**: Cloudflare Pages (pendiente de elegir cuenta)
- **Stack**: Hono + TypeScript + Vite + TailwindCSS (CDN) + Chart.js
- **Dev local**: `npm run build && pm2 start ecosystem.config.cjs` (puerto 3000)
- **Recursos auto-alojados**: Tailwind, FontAwesome y Chart.js se sirven localmente (sin CDNs externos)
- **Última actualización**: 2026-08-16 (v5: DEPREDADOR modo agresivo validado con 4,896+ combos + v4: MEGA GANADORA + botones de configuración)

## Investigación "$35 → $500 en un mes" (honestidad del laboratorio)
Se investigó a fondo (agosto 2026) si existía alguna configuración capaz de multiplicar $35 a $500 en 1 semana–1 mes:
- **Monte Carlo** (bootstrap de los 1,965 trades reales del DEPREDADOR, 50k-200k sims): probabilidad ≈ **0%** en 1 mes a cualquier riesgo sano. Forzando ×20 de riesgo: 3.8% de éxito vs **25% de ruina** — eso no es trading, es ruleta.
- **Barrido TURBO** (backtests reales ×1…×6 del riesgo): ×2 mantiene 7/7 años (DD 53.7%); ×3 cae a 6/7 (DD 72.5%); ×4+ rozan la ruina. **Conclusión: ×2 es el techo físico de agresividad** → se integró como estrategia 🚀 TURBO en la web.
- **Plan híbrido validado** (TURBO ×2 en cuenta cent + aportes): $0/mes → mediana 29 meses (49.5% lo logra en ≤36m); **$20/mes → 13 meses; $40/mes → 9 meses; $60/mes → 7 meses** (todos ~100% de éxito, 0% ruina en simulación).

## Pares investigados y descartados (honestidad del laboratorio)
- **AUDCAD** (investigado 2026-08-16): descargadas 44,682 velas H1 reales (2019-2026) y probados **13,632 combinaciones** sobre 4 familias de estrategias (ORO_TOTAL, LONDON_BREAKOUT, T3_RF, FVG_PULLBACK). Resultado: **NO rentable** — 0% de combos rentables en 3 familias; en Londres solo 0.8% rentables y ninguno robusto (mejor caso: PF 1.19 con solo 78 trades y 5/7 años). Motivo estructural: AUDCAD es un par de rango con volatilidad muy baja (dos economías ligadas a materias primas que se mueven juntas) — no genera las tendencias ni rupturas que nuestros motores explotan. **Veredicto: seguir en XAUUSD.**
- **EURUSD**: rentable solo para LONDON_BREAKOUT (PF 1.15); ORO_TOTAL y DEPREDADOR no rentables. XAUUSD sigue siendo el par óptimo.
