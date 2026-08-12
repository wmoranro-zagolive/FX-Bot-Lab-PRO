# FX Bot Lab — Backtester EURUSD + Generador de EA para MetaTrader 4/5

## Descripción del proyecto
- **Nombre**: FX Bot Lab (webapp)
- **Objetivo**: Probar estrategias de trading en Forex contra datos históricos reales de EURUSD (desde 2019/2020 hasta hoy) y generar el Expert Advisor (bot) listo para instalar en MetaTrader 4 o 5 con los mismos parámetros validados.
- **Idea central**: "Viajar al pasado" (p. ej. año 2020) y ver cómo le habría ido a la estrategia operando de forma real hasta el presente, con métricas profesionales.

## URLs
- **Desarrollo (sandbox)**: https://3000-iuufido2l7g6l4etwsrua-b32ec7bb.sandbox.novita.ai
- **Producción**: (pendiente de desplegar a Cloudflare Pages)

## Funcionalidades completadas
1. **Backtester en el navegador** sobre ~44.000 velas H1 (2019-07 → 2026-07) reales de EURUSD (fuente: Dukascopy, BID).
2. **4 estrategias configurables**:
   - ⭐ **NY Wick 4H** (estrategia del usuario): vela 4H que abre a las 9am NY; si barre el low/high de la vela 4H anterior y cierra de vuelta (mecha), entra en contra hasta el extremo de la mecha o con R:R fijo 1:2. Compras y ventas simétricas.
   - **FVG Pullback** (Video 1 - short): tendencia por EMA 20/50 + orden límite en Fair Value Gap a favor de tendencia, ventana horaria pre-NY. Adaptada de Nasdaq M5/M15 a EURUSD H1.
   - **Grid Trading** (Video 2 - Pionex): rejilla de compra/venta por niveles en un rango de precio. Adaptada de cripto a EURUSD. Sin SL (riesgo alto documentado en la UI).
   - **T3 + Range Filter** (Video 3 - DavidTech): T3(8, 0.7) + Range Filter(50, 2.5) + SL por ATR(14) y R:R 3.8. Adaptada de XAUUSD 1H a EURUSD H1.
3. **Métricas completas**: beneficio neto, win rate, profit factor, drawdown máximo, expectativa por trade, racha máxima de pérdidas, desglose por año (gráfico + tabla), curva de equity, historial de trades y exportación CSV.
4. **Veredicto automático** con semáforo (prometedora / frágil / no rentable / muestra insuficiente).
5. **Generador de Expert Advisor** (.mq4 y .mq5) para la estrategia NY Wick 4H con los parámetros de la web inyectados como inputs, incluyendo:
   - Conversión de hora del broker → UTC → hora New York con DST automático de EEUU.
   - Gestión de riesgo por % de balance o lotes fijos, filtro de spread, 1 trade/día, cierre por tiempo, número mágico.

## Endpoints funcionales
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/` | Interfaz principal (configuración + resultados) |
| GET | `/static/data/EURUSD_H1.json` | Datos históricos comprimidos (columnas + delta de tiempo) |
| GET | `/api/ea/mq4?params={json}` | Descarga EA para MetaTrader 4 |
| GET | `/api/ea/mq5?params={json}` | Descarga EA para MetaTrader 5 |

## Arquitectura de datos
- **Datos**: velas H1 EURUSD (BID) de Dukascopy, empaquetadas en JSON compacto (`start` + deltas de tiempo + OHLC en enteros de punto).
- **Motor de backtest**: JavaScript puro en el navegador (`public/static/engine.js`), sin servidor — instantáneo y sin límites de CPU del edge.
- **Backend Hono**: sirve la página y genera el código MQL4/MQL5 dinámicamente (`src/ea.ts`).
- **Sin almacenamiento persistente** (no se requiere D1/KV/R2): todo el estado vive en el navegador.

## Guía de uso
1. Elige la estrategia y ajusta sus parámetros (hora de sesión NY, R:R, mecha mínima, filtros...).
2. Define periodo (ej. 2020-01-01 → hoy), balance inicial, % de riesgo y spread.
3. Pulsa **Ejecutar Backtest** y analiza equity, métricas y trades año a año.
4. Descarga el EA (.mq4/.mq5) → MetaTrader: `Archivo → Abrir carpeta de datos → MQL4|MQL5 → Experts` → compilar en MetaEditor (F7) → arrastrar al gráfico **EURUSD H1** con *Algo Trading* activado.
5. **Valida en cuenta demo 1-3 meses** antes de considerar dinero real.

### Nota importante sobre el EA
- Ajusta `InpBrokerGMTOffset` al offset GMT de tu broker (típicamente 2 o 3 en brokers EET). El EA convierte a hora de Nueva York automáticamente con DST.
- El EA implementa la estrategia **NY Wick 4H**. Las otras 3 estrategias son backtesteable en la web.

## Pendiente / próximos pasos recomendados
- [ ] Desplegar a Cloudflare Pages (producción).
- [ ] Completar meses de datos faltantes si Dukascopy limitó alguna descarga.
- [ ] Generador de EA para las estrategias FVG y T3+RF.
- [ ] Optimizador de parámetros (grid search) con tabla comparativa.
- [ ] Más pares (GBPUSD, XAUUSD) y timeframes.

## Despliegue
- **Plataforma**: Cloudflare Pages (Hono + Vite)
- **Estado**: ✅ Activo en sandbox de desarrollo
- **Stack**: Hono + TypeScript + TailwindCSS (CDN) + Chart.js
- **Última actualización**: 2026-08-12

## Aviso de riesgo
El trading de divisas conlleva alto riesgo de pérdida de capital. Los resultados de backtest son históricos y no garantizan rendimiento futuro. Este proyecto es educativo y no constituye asesoramiento financiero.
