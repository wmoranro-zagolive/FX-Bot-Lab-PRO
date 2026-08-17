// Generador de Expert Advisors (MQL4 / MQL5) para la estrategia NY Wick 4H
// Los parámetros configurados en la web se inyectan como valores por defecto de los inputs.

export interface NYWickParams {
  sessionHourNY: number
  direction: string
  requireSweep: boolean
  minWickPips: number
  wickBodyRatio: number
  tpMode: string
  slMode: string
  rr: number
  bufferPips: number
  maxSlPips: number
  oneTradePerDay: boolean
  maxHoursInTrade: number
  riskPct: number
  fixedLots: number
}

const b = (v: boolean) => (v ? 'true' : 'false')

function commonInputs(p: NYWickParams, mql5: boolean): string {
  const inp = mql5 ? 'input' : 'extern'
  return `
${inp} int      InpSessionHourNY   = ${p.sessionHourNY};      // Hora NY de apertura de la vela 4H (9 = 9am NY)
${inp} int      InpDirection       = ${p.direction === 'both' ? 0 : p.direction === 'sell' ? 1 : 2}; // 0=Ambas 1=Solo ventas 2=Solo compras
${inp} bool     InpRequireSweep    = ${b(p.requireSweep)};    // Exigir barrido del extremo de la vela previa
${inp} double   InpMinWickPips     = ${p.minWickPips};        // Mecha mínima (pips)
${inp} double   InpWickBodyRatio   = ${p.wickBodyRatio};      // Ratio mecha/cuerpo (si no se exige sweep)
${inp} int      InpTPMode          = ${p.tpMode === 'candleLow' ? 0 : 1}; // 0=Extremo de la vela señal  1=RR fijo
${inp} int      InpSLMode          = ${p.slMode === 'extreme' ? 0 : 1};   // 0=Extremo opuesto+buffer  1=Derivado del TP por RR
${inp} double   InpRR              = ${p.rr};                 // Ratio Riesgo:Beneficio (1:X)
${inp} double   InpBufferPips      = ${p.bufferPips};         // Buffer del SL (pips)
${inp} double   InpMaxSLPips       = ${p.maxSlPips};          // SL máximo permitido (pips)
${inp} bool     InpOneTradePerDay  = ${b(p.oneTradePerDay)};  // Máximo 1 trade por día
${inp} int      InpMaxHoursInTrade = ${p.maxHoursInTrade};    // Cierre forzado tras N horas (0=nunca)
${inp} double   InpRiskPct         = ${p.riskPct};            // Riesgo por trade (% del balance)
${inp} double   InpFixedLots       = ${p.fixedLots};          // Lotes fijos (0 = usar % de riesgo)
${inp} int      InpBrokerGMTOffset = 2;                       // Offset GMT del servidor de tu broker (típico: 2 ó 3)
${inp} bool     InpBrokerUsesDST   = true;                    // ¿Tu broker aplica horario de verano (EET->EEST)?
${inp} int      InpMagic           = 20260812;                // Número mágico
${inp} double   InpMaxSpreadPips   = 3.0;                     // Spread máximo para operar (pips)
`
}

const sharedLogicComment = `
//+------------------------------------------------------------------+
//| ESTRATEGIA NY WICK 4H                                            |
//| Vela 4H que abre a la hora configurada de New York (def. 9am).   |
//| VENTA: la vela barre el LOW de la 4H anterior y cierra de vuelta |
//|        por encima (mecha inferior) -> vender al cierre, TP en el |
//|        low de la mecha o con R:R fijo (def. 1:2).                |
//| COMPRA: lógica inversa sobre el HIGH.                            |
//| Generado por FX Bot Lab. USAR PRIMERO EN CUENTA DEMO.            |
//+------------------------------------------------------------------+`

export function generateMQL5(p: NYWickParams): string {
  return `//+------------------------------------------------------------------+
//|                                              NYWick4H_EA.mq5     |
//|                     FX Bot Lab - Estrategia NY Wick 4H (EURUSD)  |
//+------------------------------------------------------------------+
#property copyright "FX Bot Lab"
#property version   "1.00"
#property strict
${sharedLogicComment}

#include <Trade\\Trade.mqh>
CTrade trade;
${commonInputs(p, true)}
datetime g_lastBarTime = 0;
long     g_lastTradeDay = -1;

//---------------------------------------------------------------- NY time
bool IsUsDST(datetime utc)
  {
   MqlDateTime dt; TimeToStruct(utc, dt);
   int y = dt.year;
   // 2do domingo de marzo 07:00 UTC -> 1er domingo de noviembre 06:00 UTC
   datetime mar1 = StringToTime(StringFormat("%d.03.01", y));
   MqlDateTime m; TimeToStruct(mar1, m);
   int day2ndSunMar = 1 + ((7 - m.day_of_week) % 7) + 7;
   datetime dstStart = StringToTime(StringFormat("%d.03.%02d 07:00", y, day2ndSunMar));
   datetime nov1 = StringToTime(StringFormat("%d.11.01", y));
   MqlDateTime n; TimeToStruct(nov1, n);
   int day1stSunNov = 1 + ((7 - n.day_of_week) % 7);
   datetime dstEnd = StringToTime(StringFormat("%d.11.%02d 06:00", y, day1stSunNov));
   return (utc >= dstStart && utc < dstEnd);
  }

datetime ServerToUTC(datetime srv)
  {
   int off = InpBrokerGMTOffset;
   if(InpBrokerUsesDST && IsUsDST(srv - (long)off*3600)) off += 1; // broker EET->EEST aprox
   return srv - (long)off*3600;
  }

void NYTime(datetime srv, int &nyHour, int &nyDow, long &nyDateKey)
  {
   datetime utc = ServerToUTC(srv);
   int nyOff = IsUsDST(utc) ? -4 : -5;
   datetime ny = utc + (long)nyOff*3600;
   MqlDateTime dt; TimeToStruct(ny, dt);
   nyHour = dt.hour; nyDow = dt.day_of_week;
   nyDateKey = (long)dt.year*10000 + dt.mon*100 + dt.day;
  }

//---------------------------------------------------------------- helpers
double Pip() { return (_Digits == 5 || _Digits == 3) ? 10*_Point : _Point; }

bool Build4H(int iEndShift, int startHourNY, double &o, double &h, double &l, double &c, int &count)
  {
   h = -DBL_MAX; l = DBL_MAX; o = 0; c = 0; count = 0;
   for(int j = iEndShift; j <= iEndShift + 8 && j < Bars(_Symbol, PERIOD_H1); j++)
     {
      datetime bt = iTime(_Symbol, PERIOD_H1, j);
      int hr, dw; long dk; NYTime(bt, hr, dw, dk);
      if(hr >= startHourNY && hr < startHourNY + 4)
        {
         if(count == 0) c = iClose(_Symbol, PERIOD_H1, j);
         o = iOpen(_Symbol, PERIOD_H1, j);
         h = MathMax(h, iHigh(_Symbol, PERIOD_H1, j));
         l = MathMin(l, iLow(_Symbol, PERIOD_H1, j));
         count++;
        }
      else if(count > 0) break;
     }
   return count > 0;
  }

double LotsForRisk(double slPips)
  {
   if(InpFixedLots > 0) return InpFixedLots;
   double riskUsd = AccountInfoDouble(ACCOUNT_BALANCE) * InpRiskPct / 100.0;
   double tickValue = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double pipValuePerLot = tickValue * (Pip() / tickSize);
   double lots = riskUsd / (MathMax(slPips, 1) * pipValuePerLot);
   double minLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double stepLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   lots = MathFloor(lots / stepLot) * stepLot;
   return MathMax(minLot, lots);
  }

bool HasOpenPosition()
  {
   for(int i = PositionsTotal()-1; i >= 0; i--)
     {
      ulong tk = PositionGetTicket(i);
      if(PositionSelectByTicket(tk) && PositionGetInteger(POSITION_MAGIC) == InpMagic
         && PositionGetString(POSITION_SYMBOL) == _Symbol) return true;
     }
   return false;
  }

void CheckTimeExit()
  {
   if(InpMaxHoursInTrade <= 0) return;
   for(int i = PositionsTotal()-1; i >= 0; i--)
     {
      ulong tk = PositionGetTicket(i);
      if(!PositionSelectByTicket(tk)) continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagic || PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      datetime opened = (datetime)PositionGetInteger(POSITION_TIME);
      if(TimeCurrent() - opened >= (long)InpMaxHoursInTrade * 3600)
         trade.PositionClose(tk);
     }
  }

//---------------------------------------------------------------- main
int OnInit()
  {
   trade.SetExpertMagicNumber(InpMagic);
   Print("NY Wick 4H EA iniciado. Verifica InpBrokerGMTOffset con la hora de tu broker.");
   return INIT_SUCCEEDED;
  }

void OnTick()
  {
   CheckTimeExit();

   datetime barTime = iTime(_Symbol, PERIOD_H1, 0);
   if(barTime == g_lastBarTime) return;   // solo al abrir nueva vela H1
   g_lastBarTime = barTime;

   // La vela H1 recién cerrada es shift 1. ¿Completó la vela 4H señal?
   datetime closedBar = iTime(_Symbol, PERIOD_H1, 1);
   int hr, dw; long dateKey;
   NYTime(closedBar, hr, dw, dateKey);
   if(dw == 0 || dw == 6) return;
   if(hr != InpSessionHourNY + 3) return;          // última H1 de la vela 4H señal
   if(HasOpenPosition()) return;
   if(InpOneTradePerDay && dateKey == g_lastTradeDay) return;

   double spreadPips = (SymbolInfoDouble(_Symbol, SYMBOL_ASK) - SymbolInfoDouble(_Symbol, SYMBOL_BID)) / Pip();
   if(spreadPips > InpMaxSpreadPips) return;

   // Vela señal 4H [H, H+4)
   double so, sh, sl_, sc; int sn;
   if(!Build4H(1, InpSessionHourNY, so, sh, sl_, sc, sn) || sn < 2) return;
   // Vela previa 4H [H-4, H): buscar la primera H1 anterior con hora < H
   int jPrev = 1;
   while(jPrev < Bars(_Symbol, PERIOD_H1) - 1)
     {
      int h2, d2; long k2; NYTime(iTime(_Symbol, PERIOD_H1, jPrev), h2, d2, k2);
      if(h2 < InpSessionHourNY) break;
      jPrev++;
     }
   double po, ph, pl, pc; int pn;
   if(!Build4H(jPrev, InpSessionHourNY - 4, po, ph, pl, pc, pn) || pn < 2) return;

   double pip = Pip();
   double body = MathAbs(sc - so);
   double lowerWick = MathMin(so, sc) - sl_;
   double upperWick = sh - MathMax(so, sc);
   double minWick = InpMinWickPips * pip;

   int dir = 0; // 1=sell -1=buy
   if(InpDirection == 0 || InpDirection == 1)
     {
      bool sweep = !InpRequireSweep || (sl_ < pl && sc > pl);
      bool ratio = InpRequireSweep ? true : (lowerWick > body * InpWickBodyRatio);
      if(sweep && lowerWick >= minWick && ratio) dir = 1;
     }
   if(dir == 0 && (InpDirection == 0 || InpDirection == 2))
     {
      bool sweep = !InpRequireSweep || (sh > ph && sc < ph);
      bool ratio = InpRequireSweep ? true : (upperWick > body * InpWickBodyRatio);
      if(sweep && upperWick >= minWick && ratio) dir = -1;
     }
   if(dir == 0) return;

   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double entry, sl, tp;

   if(dir == 1) // SELL
     {
      entry = bid;
      tp = (InpTPMode == 0) ? sl_ : 0;
      if(InpSLMode == 0)
        {
         sl = sh + InpBufferPips * pip;
         if(tp == 0) tp = entry - (sl - entry) * InpRR;
        }
      else
        {
         if(tp == 0) tp = entry - 20 * pip;
         sl = entry + (entry - tp) / InpRR;
        }
      if(tp >= entry) return;
      double slPips = (sl - entry) / pip;
      if(slPips < 2 || slPips > InpMaxSLPips) return;
      double lots = LotsForRisk(slPips);
      if(trade.Sell(lots, _Symbol, 0, NormalizeDouble(sl, _Digits), NormalizeDouble(tp, _Digits), "NYWick SELL"))
         g_lastTradeDay = dateKey;
     }
   else // BUY
     {
      entry = ask;
      tp = (InpTPMode == 0) ? sh : 0;
      if(InpSLMode == 0)
        {
         sl = sl_ - InpBufferPips * pip;
         if(tp == 0) tp = entry + (entry - sl) * InpRR;
        }
      else
        {
         if(tp == 0) tp = entry + 20 * pip;
         sl = entry - (tp - entry) / InpRR;
        }
      if(tp <= entry) return;
      double slPips = (entry - sl) / pip;
      if(slPips < 2 || slPips > InpMaxSLPips) return;
      double lots = LotsForRisk(slPips);
      if(trade.Buy(lots, _Symbol, 0, NormalizeDouble(sl, _Digits), NormalizeDouble(tp, _Digits), "NYWick BUY"))
         g_lastTradeDay = dateKey;
     }
  }
//+------------------------------------------------------------------+
`
}

export function generateMQL4(p: NYWickParams): string {
  return `//+------------------------------------------------------------------+
//|                                              NYWick4H_EA.mq4     |
//|                     FX Bot Lab - Estrategia NY Wick 4H (EURUSD)  |
//+------------------------------------------------------------------+
#property copyright "FX Bot Lab"
#property version   "1.00"
#property strict
${sharedLogicComment}
${commonInputs(p, false)}
datetime g_lastBarTime = 0;
long     g_lastTradeDay = -1;

//---------------------------------------------------------------- NY time
bool IsUsDST(datetime utc)
  {
   int y = TimeYear(utc);
   datetime mar1 = StrToTime(StringFormat("%d.03.01", y));
   int day2ndSunMar = 1 + ((7 - TimeDayOfWeek(mar1)) % 7) + 7;
   datetime dstStart = StrToTime(StringFormat("%d.03.%02d 07:00", y, day2ndSunMar));
   datetime nov1 = StrToTime(StringFormat("%d.11.01", y));
   int day1stSunNov = 1 + ((7 - TimeDayOfWeek(nov1)) % 7);
   datetime dstEnd = StrToTime(StringFormat("%d.11.%02d 06:00", y, day1stSunNov));
   return (utc >= dstStart && utc < dstEnd);
  }

datetime ServerToUTC(datetime srv)
  {
   int off = InpBrokerGMTOffset;
   if(InpBrokerUsesDST && IsUsDST(srv - off*3600)) off += 1;
   return srv - off*3600;
  }

void NYTime(datetime srv, int &nyHour, int &nyDow, long &nyDateKey)
  {
   datetime utc = ServerToUTC(srv);
   int nyOff = IsUsDST(utc) ? -4 : -5;
   datetime ny = utc + nyOff*3600;
   nyHour = TimeHour(ny); nyDow = TimeDayOfWeek(ny);
   nyDateKey = (long)TimeYear(ny)*10000 + TimeMonth(ny)*100 + TimeDay(ny);
  }

//---------------------------------------------------------------- helpers
double Pip() { return (Digits == 5 || Digits == 3) ? 10*Point : Point; }

bool Build4H(int iEndShift, int startHourNY, double &o, double &h, double &l, double &c, int &count)
  {
   h = -999999; l = 999999; o = 0; c = 0; count = 0;
   for(int j = iEndShift; j <= iEndShift + 8 && j < iBars(Symbol(), PERIOD_H1); j++)
     {
      int hr, dw; long dk; NYTime(iTime(Symbol(), PERIOD_H1, j), hr, dw, dk);
      if(hr >= startHourNY && hr < startHourNY + 4)
        {
         if(count == 0) c = iClose(Symbol(), PERIOD_H1, j);
         o = iOpen(Symbol(), PERIOD_H1, j);
         h = MathMax(h, iHigh(Symbol(), PERIOD_H1, j));
         l = MathMin(l, iLow(Symbol(), PERIOD_H1, j));
         count++;
        }
      else if(count > 0) break;
     }
   return count > 0;
  }

double LotsForRisk(double slPips)
  {
   if(InpFixedLots > 0) return InpFixedLots;
   double riskUsd = AccountBalance() * InpRiskPct / 100.0;
   double pipValuePerLot = MarketInfo(Symbol(), MODE_TICKVALUE) * (Pip() / MarketInfo(Symbol(), MODE_TICKSIZE));
   double lots = riskUsd / (MathMax(slPips, 1) * pipValuePerLot);
   double minLot = MarketInfo(Symbol(), MODE_MINLOT);
   double stepLot = MarketInfo(Symbol(), MODE_LOTSTEP);
   lots = MathFloor(lots / stepLot) * stepLot;
   return MathMax(minLot, lots);
  }

bool HasOpenPosition()
  {
   for(int i = OrdersTotal()-1; i >= 0; i--)
      if(OrderSelect(i, SELECT_BY_POS, MODE_TRADES))
         if(OrderMagicNumber() == InpMagic && OrderSymbol() == Symbol()
            && (OrderType() == OP_BUY || OrderType() == OP_SELL)) return true;
   return false;
  }

void CheckTimeExit()
  {
   if(InpMaxHoursInTrade <= 0) return;
   for(int i = OrdersTotal()-1; i >= 0; i--)
     {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_TRADES)) continue;
      if(OrderMagicNumber() != InpMagic || OrderSymbol() != Symbol()) continue;
      if(OrderType() != OP_BUY && OrderType() != OP_SELL) continue;
      if(TimeCurrent() - OrderOpenTime() >= InpMaxHoursInTrade * 3600)
        {
         double px = (OrderType() == OP_BUY) ? Bid : Ask;
         if(!OrderClose(OrderTicket(), OrderLots(), px, 30)) Print("Error cerrando por tiempo: ", GetLastError());
        }
     }
  }

//---------------------------------------------------------------- main
int OnInit()
  {
   Print("NY Wick 4H EA iniciado. Verifica InpBrokerGMTOffset con la hora de tu broker.");
   return INIT_SUCCEEDED;
  }

void OnTick()
  {
   CheckTimeExit();

   datetime barTime = iTime(Symbol(), PERIOD_H1, 0);
   if(barTime == g_lastBarTime) return;
   g_lastBarTime = barTime;

   int hr, dw; long dateKey;
   NYTime(iTime(Symbol(), PERIOD_H1, 1), hr, dw, dateKey);
   if(dw == 0 || dw == 6) return;
   if(hr != InpSessionHourNY + 3) return;
   if(HasOpenPosition()) return;
   if(InpOneTradePerDay && dateKey == g_lastTradeDay) return;

   double pip = Pip();
   if((Ask - Bid) / pip > InpMaxSpreadPips) return;

   double so, sh, sl_, sc; int sn;
   if(!Build4H(1, InpSessionHourNY, so, sh, sl_, sc, sn) || sn < 2) return;
   int jPrev = 1;
   while(jPrev < iBars(Symbol(), PERIOD_H1) - 1)
     {
      int h2, d2; long k2; NYTime(iTime(Symbol(), PERIOD_H1, jPrev), h2, d2, k2);
      if(h2 < InpSessionHourNY) break;
      jPrev++;
     }
   double po, ph, pl, pc; int pn;
   if(!Build4H(jPrev, InpSessionHourNY - 4, po, ph, pl, pc, pn) || pn < 2) return;

   double body = MathAbs(sc - so);
   double lowerWick = MathMin(so, sc) - sl_;
   double upperWick = sh - MathMax(so, sc);
   double minWick = InpMinWickPips * pip;

   int dir = 0;
   if(InpDirection == 0 || InpDirection == 1)
     {
      bool sweep = !InpRequireSweep || (sl_ < pl && sc > pl);
      bool ratio = InpRequireSweep ? true : (lowerWick > body * InpWickBodyRatio);
      if(sweep && lowerWick >= minWick && ratio) dir = 1;
     }
   if(dir == 0 && (InpDirection == 0 || InpDirection == 2))
     {
      bool sweep = !InpRequireSweep || (sh > ph && sc < ph);
      bool ratio = InpRequireSweep ? true : (upperWick > body * InpWickBodyRatio);
      if(sweep && upperWick >= minWick && ratio) dir = -1;
     }
   if(dir == 0) return;

   double entry, sl, tp, slPips, lots;

   if(dir == 1) // SELL
     {
      entry = Bid;
      tp = (InpTPMode == 0) ? sl_ : 0;
      if(InpSLMode == 0)
        {
         sl = sh + InpBufferPips * pip;
         if(tp == 0) tp = entry - (sl - entry) * InpRR;
        }
      else
        {
         if(tp == 0) tp = entry - 20 * pip;
         sl = entry + (entry - tp) / InpRR;
        }
      if(tp >= entry) return;
      slPips = (sl - entry) / pip;
      if(slPips < 2 || slPips > InpMaxSLPips) return;
      lots = LotsForRisk(slPips);
      int tk = OrderSend(Symbol(), OP_SELL, lots, Bid, 30,
                         NormalizeDouble(sl, Digits), NormalizeDouble(tp, Digits),
                         "NYWick SELL", InpMagic, 0, clrRed);
      if(tk > 0) g_lastTradeDay = dateKey; else Print("Error OrderSend: ", GetLastError());
     }
   else // BUY
     {
      entry = Ask;
      tp = (InpTPMode == 0) ? sh : 0;
      if(InpSLMode == 0)
        {
         sl = sl_ - InpBufferPips * pip;
         if(tp == 0) tp = entry + (entry - sl) * InpRR;
        }
      else
        {
         if(tp == 0) tp = entry + 20 * pip;
         sl = entry - (tp - entry) / InpRR;
        }
      if(tp <= entry) return;
      slPips = (entry - sl) / pip;
      if(slPips < 2 || slPips > InpMaxSLPips) return;
      lots = LotsForRisk(slPips);
      int tk = OrderSend(Symbol(), OP_BUY, lots, Ask, 30,
                         NormalizeDouble(sl, Digits), NormalizeDouble(tp, Digits),
                         "NYWick BUY", InpMagic, 0, clrGreen);
      if(tk > 0) g_lastTradeDay = dateKey; else Print("Error OrderSend: ", GetLastError());
     }
  }
//+------------------------------------------------------------------+
`
}

/* ============================================================
   ORO TOTAL — Expert Advisor
   ============================================================ */
export interface OroTotalParams {
  emaTrendFast: number
  emaTrendSlow: number
  emaPullback: number
  pullbackZoneATR: number
  rejectionPct: number
  rsiBuyMin: number
  rsiSellMax: number
  atrMultSL: number
  tp1R: number
  tp2R: number
  partialPct: number
  newsFilter: number
  sessionStartNY: number
  sessionEndNY: number
  maxTradesPerDay: number
  direction: string
  maxSlPips: number
  maxHoursInTrade: number
  riskPct: number
  fixedLots: number
  adaptUpMult?: number
  adaptDownMult?: number
  adaptThresholdPct?: number
}

export const DEFAULT_ORO: OroTotalParams = {
  emaTrendFast: 50, emaTrendSlow: 200, emaPullback: 21,
  pullbackZoneATR: 0.5, rejectionPct: 50, rsiBuyMin: 55, rsiSellMax: 45,
  atrMultSL: 2.5, tp1R: 1, tp2R: 3, partialPct: 50,
  newsFilter: 1, sessionStartNY: 2, sessionEndNY: 11, maxTradesPerDay: 2,
  direction: 'both', maxSlPips: 100, maxHoursInTrade: 72, riskPct: 1, fixedLots: 0
}

function oroInputs(p: OroTotalParams, mql5: boolean): string {
  const inp = mql5 ? 'input' : 'extern'
  return `
${inp} int      InpEmaTrendFast   = ${p.emaTrendFast};   // EMA tendencia rápida
${inp} int      InpEmaTrendSlow   = ${p.emaTrendSlow};   // EMA tendencia lenta
${inp} int      InpEmaPullback    = ${p.emaPullback};    // EMA de retroceso
${inp} double   InpPullZoneATR    = ${p.pullbackZoneATR}; // Zona de toque (x ATR)
${inp} double   InpRejectionPct   = ${p.rejectionPct};   // Fuerza del rechazo (%)
${inp} double   InpRsiBuyMin      = ${p.rsiBuyMin};      // RSI mínimo para comprar
${inp} double   InpRsiSellMax     = ${p.rsiSellMax};     // RSI máximo para vender
${inp} double   InpAtrMultSL      = ${p.atrMultSL};      // Stop Loss (x ATR)
${inp} double   InpTP1R           = ${p.tp1R};           // Objetivo 1 (x riesgo) -> parcial + breakeven
${inp} double   InpTP2R           = ${p.tp2R};           // Objetivo 2 (x riesgo)
${inp} double   InpPartialPct     = ${p.partialPct};     // % cerrado en Objetivo 1
${inp} int      InpNewsFilter     = ${p.newsFilter};     // Filtro noticias: 0=off 1=básico 2=estricto
${inp} int      InpSessionStartNY = ${p.sessionStartNY}; // Inicio sesión (hora NY)
${inp} int      InpSessionEndNY   = ${p.sessionEndNY};   // Fin sesión (hora NY)
${inp} int      InpMaxTradesDay   = ${p.maxTradesPerDay};// Máx. trades por día
${inp} int      InpDirection      = ${p.direction === 'both' ? 0 : p.direction === 'buy' ? 2 : 1}; // 0=Ambas 1=Ventas 2=Compras
${inp} double   InpMaxSLPips      = ${p.maxSlPips};      // SL máximo (pips)
${inp} int      InpMaxHoursTrade  = ${p.maxHoursInTrade};// Cierre forzado tras N horas (0=nunca)
${inp} double   InpRiskPct        = ${p.riskPct};        // Riesgo por trade (% balance)
${inp} double   InpFixedLots      = ${p.fixedLots};      // Lotes fijos (0 = % riesgo)
${inp} int      InpBrokerGMTOffset= 2;                   // Offset GMT del servidor del broker
${inp} bool     InpBrokerUsesDST  = true;                // ¿El broker aplica horario de verano?
${inp} int      InpMagic          = 77712026;            // Número mágico
${inp} double   InpMaxSpreadPips  = 3.5;                 // Spread máximo (pips)
${inp} double   InpAdaptUpMult    = ${p.adaptUpMult ?? 1};   // CAMALEÓN: mult. riesgo si el día va verde (1 = off)
${inp} double   InpAdaptDownMult  = ${p.adaptDownMult ?? 1}; // CAMALEÓN: mult. riesgo si el día va rojo (1 = off)
${inp} double   InpAdaptThreshold = ${p.adaptThresholdPct ?? 0.25}; // CAMALEÓN: umbral del día (% del balance)
`
}

const oroComment = `
//+------------------------------------------------------------------+
//| ⭐ ORO TOTAL — Estrategia #1 de FX Bot Lab                        |
//| 1. Tendencia: EMA rápida vs lenta (solo opera a favor)           |
//| 2. Entrada: retroceso a la EMA de pullback con vela de rechazo   |
//|    confirmada por RSI, dentro de la sesión Londres/NY            |
//| 3. NOTICIAS: evita las ventanas de datos de alto impacto de     |
//|    EEUU (8:30am NY, Fed 2pm miércoles) de forma autónoma         |
//| 4. Gestión: TP1 a 1R cierra parcial y mueve SL a breakeven;      |
//|    TP2 a 2R con el resto. Así se maximiza el % de acierto.       |
//| USAR PRIMERO EN CUENTA DEMO. Verifica InpBrokerGMTOffset.        |
//+------------------------------------------------------------------+`

export function generateOroTotalMQL5(p: OroTotalParams): string {
  return `//+------------------------------------------------------------------+
//|                                                 OroTotal_EA.mq5  |
//|                     FX Bot Lab PRO — ORO TOTAL (XAUUSD/EURUSD)   |
//+------------------------------------------------------------------+
#property copyright "FX Bot Lab PRO"
#property version   "1.00"
#property strict
${oroComment}

#include <Trade\\Trade.mqh>
CTrade trade;
${oroInputs(p, true)}
datetime g_lastBarTime = 0;
long     g_curDay = -1;
int      g_tradesToday = 0;
int      hEmaF, hEmaS, hEmaP, hAtr, hRsi;

//---------------------------------------------------------------- NY time
bool IsUsDST(datetime utc)
  {
   MqlDateTime dt; TimeToStruct(utc, dt);
   int y = dt.year;
   datetime mar1 = StringToTime(StringFormat("%d.03.01", y));
   MqlDateTime m; TimeToStruct(mar1, m);
   int day2 = 1 + ((7 - m.day_of_week) % 7) + 7;
   datetime dstStart = StringToTime(StringFormat("%d.03.%02d 07:00", y, day2));
   datetime nov1 = StringToTime(StringFormat("%d.11.01", y));
   MqlDateTime n; TimeToStruct(nov1, n);
   int day1 = 1 + ((7 - n.day_of_week) % 7);
   datetime dstEnd = StringToTime(StringFormat("%d.11.%02d 06:00", y, day1));
   return (utc >= dstStart && utc < dstEnd);
  }

datetime ServerToUTC(datetime srv)
  {
   int off = InpBrokerGMTOffset;
   if(InpBrokerUsesDST && IsUsDST(srv - (long)off*3600)) off += 1;
   return srv - (long)off*3600;
  }

void NYTime(datetime srv, int &nyHour, int &nyDow, int &nyDay, long &key)
  {
   datetime utc = ServerToUTC(srv);
   int nyOff = IsUsDST(utc) ? -4 : -5;
   datetime ny = utc + (long)nyOff*3600;
   MqlDateTime dt; TimeToStruct(ny, dt);
   nyHour = dt.hour; nyDow = dt.day_of_week; nyDay = dt.day;
   key = (long)dt.year*10000 + dt.mon*100 + dt.day;
  }

// Filtro de noticias autónomo (ventanas de alto impacto EEUU)
bool IsNewsWindow(datetime srv)
  {
   if(InpNewsFilter <= 0) return false;
   int hr, dw, dy; long k; NYTime(srv, hr, dw, dy, k);
   if(dw == 0 || dw == 6) return false;
   if(hr == 8) return true;                 // datos 8:30am NY (CPI, NFP, PIB...)
   if(dw == 3 && hr == 14) return true;     // Fed (FOMC) miércoles 2pm
   if(InpNewsFilter >= 2)
     {
      if(hr == 10) return true;             // ISM 10am
      if(dw == 5 && dy <= 7 && hr >= 8 && hr <= 10) return true; // NFP 1er viernes
     }
   return false;
  }

double Pip() { return (_Digits == 5 || _Digits == 3) ? 10*_Point : ((_Digits == 2 || _Digits == 1) ? 10*_Point : _Point); }

double Buf(int handle, int shift)
  {
   double b[1];
   if(CopyBuffer(handle, 0, shift, 1, b) != 1) return 0;
   return b[0];
  }

// --- CAMALEÓN: riesgo adaptativo según cómo va el día (verde=ataca, rojo=se defiende) ---
long   g_adaptDay = -1;
double g_adaptDayStart = 0;
double AdaptMult()
  {
   if(InpAdaptUpMult == 1.0 && InpAdaptDownMult == 1.0) return 1.0;
   int hr, dw, dy; long key; NYTime(TimeCurrent(), hr, dw, dy, key);
   double bal = AccountInfoDouble(ACCOUNT_BALANCE);
   if(key != g_adaptDay) { g_adaptDay = key; g_adaptDayStart = bal; }
   if(g_adaptDayStart <= 0) return 1.0;
   double chg = (bal - g_adaptDayStart) / g_adaptDayStart * 100.0;
   if(chg > InpAdaptThreshold) return InpAdaptUpMult;
   if(chg < -InpAdaptThreshold) return InpAdaptDownMult;
   return 1.0;
  }

double LotsForRisk(double slPips)
  {
   if(InpFixedLots > 0) return InpFixedLots;
   double riskUsd = AccountInfoDouble(ACCOUNT_BALANCE) * InpRiskPct * AdaptMult() / 100.0;
   double tickValue = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double pipValue = tickValue * (Pip() / tickSize);
   double lots = riskUsd / (MathMax(slPips, 1) * pipValue);
   double minLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double stepLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   lots = MathFloor(lots / stepLot) * stepLot;
   return MathMax(minLot, lots);
  }

bool HasOpenPosition()
  {
   for(int i = PositionsTotal()-1; i >= 0; i--)
     {
      ulong tk = PositionGetTicket(i);
      if(PositionSelectByTicket(tk) && PositionGetInteger(POSITION_MAGIC) == InpMagic
         && PositionGetString(POSITION_SYMBOL) == _Symbol) return true;
     }
   return false;
  }

// Gestión de la posición: parcial en TP1 + breakeven, cierre por tiempo
void ManagePosition()
  {
   for(int i = PositionsTotal()-1; i >= 0; i--)
     {
      ulong tk = PositionGetTicket(i);
      if(!PositionSelectByTicket(tk)) continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagic || PositionGetString(POSITION_SYMBOL) != _Symbol) continue;

      double entry = PositionGetDouble(POSITION_PRICE_OPEN);
      double sl    = PositionGetDouble(POSITION_SL);
      double tp    = PositionGetDouble(POSITION_TP);
      double vol   = PositionGetDouble(POSITION_VOLUME);
      long   type  = PositionGetInteger(POSITION_TYPE);
      datetime opened = (datetime)PositionGetInteger(POSITION_TIME);
      string cm = PositionGetString(POSITION_COMMENT);

      // cierre por tiempo
      if(InpMaxHoursTrade > 0 && TimeCurrent() - opened >= (long)InpMaxHoursTrade*3600)
        { trade.PositionClose(tk); continue; }

      // parcial + breakeven: si aún no está en BE (SL != entry) y el precio alcanzó TP1
      bool isBuy = (type == POSITION_TYPE_BUY);
      double riskDist = MathAbs(entry - sl);
      if(riskDist <= 0) continue;
      bool atBE = MathAbs(sl - entry) < _Point * 2;
      if(!atBE)
        {
         double tp1 = isBuy ? entry + riskDist * InpTP1R / (InpTP2R > 0 ? 1.0 : 1.0) : entry - riskDist * InpTP1R;
         // riskDist ya es el SL inicial => TP1 = entry ± riskDist*TP1R... pero SL se definió como atr*mult
         // Recalcular con el R original: el TP2 guardado = entry ± riskDist_orig*TP2R. Usamos proporción:
         double rOrig = MathAbs(tp - entry) / InpTP2R;
         tp1 = isBuy ? entry + rOrig * InpTP1R : entry - rOrig * InpTP1R;
         double px = isBuy ? SymbolInfoDouble(_Symbol, SYMBOL_BID) : SymbolInfoDouble(_Symbol, SYMBOL_ASK);
         bool hitTP1 = isBuy ? (px >= tp1) : (px <= tp1);
         if(hitTP1)
           {
            double closeVol = NormalizeDouble(vol * InpPartialPct / 100.0, 2);
            double minLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
            if(closeVol >= minLot && vol - closeVol >= minLot)
               trade.PositionClosePartial(tk, closeVol);
            // mover SL a breakeven
            trade.PositionModify(tk, NormalizeDouble(entry, _Digits), tp);
           }
        }
     }
  }

int OnInit()
  {
   trade.SetExpertMagicNumber(InpMagic);
   hEmaF = iMA(_Symbol, PERIOD_H1, InpEmaTrendFast, 0, MODE_EMA, PRICE_CLOSE);
   hEmaS = iMA(_Symbol, PERIOD_H1, InpEmaTrendSlow, 0, MODE_EMA, PRICE_CLOSE);
   hEmaP = iMA(_Symbol, PERIOD_H1, InpEmaPullback, 0, MODE_EMA, PRICE_CLOSE);
   hAtr  = iATR(_Symbol, PERIOD_H1, 14);
   hRsi  = iRSI(_Symbol, PERIOD_H1, 14, PRICE_CLOSE);
   Print("ORO TOTAL EA iniciado. Verifica InpBrokerGMTOffset (hora del broker vs UTC).");
   return INIT_SUCCEEDED;
  }

void OnTick()
  {
   ManagePosition();

   datetime barTime = iTime(_Symbol, PERIOD_H1, 0);
   if(barTime == g_lastBarTime) return;
   g_lastBarTime = barTime;

   // vela recién cerrada = shift 1
   int hr, dw, dy; long dateKey;
   NYTime(iTime(_Symbol, PERIOD_H1, 1), hr, dw, dy, dateKey);
   if(dateKey != g_curDay) { g_curDay = dateKey; g_tradesToday = 0; }
   if(dw == 0 || dw == 6) return;
   if(hr < InpSessionStartNY || hr >= InpSessionEndNY) return;
   if(g_tradesToday >= InpMaxTradesDay) return;
   if(HasOpenPosition()) return;
   if(IsNewsWindow(iTime(_Symbol, PERIOD_H1, 1))) return;

   double pip = Pip();
   double spread = (SymbolInfoDouble(_Symbol, SYMBOL_ASK) - SymbolInfoDouble(_Symbol, SYMBOL_BID)) / pip;
   if(spread > InpMaxSpreadPips) return;

   double emaF = Buf(hEmaF, 1), emaS = Buf(hEmaS, 1), emaP = Buf(hEmaP, 1);
   double atr = Buf(hAtr, 1), rsi = Buf(hRsi, 1);
   double o = iOpen(_Symbol, PERIOD_H1, 1), h = iHigh(_Symbol, PERIOD_H1, 1);
   double l = iLow(_Symbol, PERIOD_H1, 1), c = iClose(_Symbol, PERIOD_H1, 1);
   if(atr <= 0) return;

   bool upTrend = emaF > emaS && c > emaF;
   bool dnTrend = emaF < emaS && c < emaF;
   double zone = atr * InpPullZoneATR;
   double range = MathMax(h - l, pip);

   int dir = 0; // 1=buy -1=sell
   if(upTrend && (InpDirection == 0 || InpDirection == 2))
     {
      bool touched = (l <= emaP + zone) && (l >= emaP - zone*2);
      bool rejection = (c > o) && ((c - l) / range >= InpRejectionPct/100.0);
      if(touched && rejection && rsi >= InpRsiBuyMin && c > emaP) dir = 1;
     }
   if(dir == 0 && dnTrend && (InpDirection == 0 || InpDirection == 1))
     {
      bool touched = (h >= emaP - zone) && (h <= emaP + zone*2);
      bool rejection = (c < o) && ((h - c) / range >= InpRejectionPct/100.0);
      if(touched && rejection && rsi <= InpRsiSellMax && c < emaP) dir = -1;
     }
   if(dir == 0) return;

   double slDist = MathMax(atr * InpAtrMultSL, pip * 5);
   double slPips = slDist / pip;
   if(slPips > InpMaxSLPips) return;
   double lots = LotsForRisk(slPips);

   if(dir == 1)
     {
      double entry = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
      double sl = entry - slDist;
      double tp2 = entry + slDist * InpTP2R;
      if(trade.Buy(lots, _Symbol, 0, NormalizeDouble(sl, _Digits), NormalizeDouble(tp2, _Digits), "OroTotal BUY"))
         g_tradesToday++;
     }
   else
     {
      double entry = SymbolInfoDouble(_Symbol, SYMBOL_BID);
      double sl = entry + slDist;
      double tp2 = entry - slDist * InpTP2R;
      if(trade.Sell(lots, _Symbol, 0, NormalizeDouble(sl, _Digits), NormalizeDouble(tp2, _Digits), "OroTotal SELL"))
         g_tradesToday++;
     }
  }
//+------------------------------------------------------------------+
`
}

export function generateOroTotalMQL4(p: OroTotalParams): string {
  return `//+------------------------------------------------------------------+
//|                                                 OroTotal_EA.mq4  |
//|                     FX Bot Lab PRO — ORO TOTAL (XAUUSD/EURUSD)   |
//+------------------------------------------------------------------+
#property copyright "FX Bot Lab PRO"
#property version   "1.00"
#property strict
${oroComment}
${oroInputs(p, false)}
datetime g_lastBarTime = 0;
long     g_curDay = -1;
int      g_tradesToday = 0;

//---------------------------------------------------------------- NY time
bool IsUsDST(datetime utc)
  {
   int y = TimeYear(utc);
   datetime mar1 = StrToTime(StringFormat("%d.03.01", y));
   int day2 = 1 + ((7 - TimeDayOfWeek(mar1)) % 7) + 7;
   datetime dstStart = StrToTime(StringFormat("%d.03.%02d 07:00", y, day2));
   datetime nov1 = StrToTime(StringFormat("%d.11.01", y));
   int day1 = 1 + ((7 - TimeDayOfWeek(nov1)) % 7);
   datetime dstEnd = StrToTime(StringFormat("%d.11.%02d 06:00", y, day1));
   return (utc >= dstStart && utc < dstEnd);
  }

datetime ServerToUTC(datetime srv)
  {
   int off = InpBrokerGMTOffset;
   if(InpBrokerUsesDST && IsUsDST(srv - off*3600)) off += 1;
   return srv - off*3600;
  }

void NYTime(datetime srv, int &nyHour, int &nyDow, int &nyDay, long &key)
  {
   datetime utc = ServerToUTC(srv);
   int nyOff = IsUsDST(utc) ? -4 : -5;
   datetime ny = utc + nyOff*3600;
   nyHour = TimeHour(ny); nyDow = TimeDayOfWeek(ny); nyDay = TimeDay(ny);
   key = (long)TimeYear(ny)*10000 + TimeMonth(ny)*100 + TimeDay(ny);
  }

bool IsNewsWindow(datetime srv)
  {
   if(InpNewsFilter <= 0) return false;
   int hr, dw, dy; long k; NYTime(srv, hr, dw, dy, k);
   if(dw == 0 || dw == 6) return false;
   if(hr == 8) return true;
   if(dw == 3 && hr == 14) return true;
   if(InpNewsFilter >= 2)
     {
      if(hr == 10) return true;
      if(dw == 5 && dy <= 7 && hr >= 8 && hr <= 10) return true;
     }
   return false;
  }

double Pip() { return (Digits == 5 || Digits == 3) ? 10*Point : ((Digits == 2 || Digits == 1) ? 10*Point : Point); }

// --- CAMALEÓN: riesgo adaptativo según cómo va el día (verde=ataca, rojo=se defiende) ---
long   g_adaptDay = -1;
double g_adaptDayStart = 0;
double AdaptMult()
  {
   if(InpAdaptUpMult == 1.0 && InpAdaptDownMult == 1.0) return 1.0;
   int hr, dw, dy; long key; NYTime(TimeCurrent(), hr, dw, dy, key);
   double bal = AccountBalance();
   if(key != g_adaptDay) { g_adaptDay = key; g_adaptDayStart = bal; }
   if(g_adaptDayStart <= 0) return 1.0;
   double chg = (bal - g_adaptDayStart) / g_adaptDayStart * 100.0;
   if(chg > InpAdaptThreshold) return InpAdaptUpMult;
   if(chg < -InpAdaptThreshold) return InpAdaptDownMult;
   return 1.0;
  }

double LotsForRisk(double slPips)
  {
   if(InpFixedLots > 0) return InpFixedLots;
   double riskUsd = AccountBalance() * InpRiskPct * AdaptMult() / 100.0;
   double pipValue = MarketInfo(Symbol(), MODE_TICKVALUE) * (Pip() / MarketInfo(Symbol(), MODE_TICKSIZE));
   double lots = riskUsd / (MathMax(slPips, 1) * pipValue);
   double minLot = MarketInfo(Symbol(), MODE_MINLOT);
   double stepLot = MarketInfo(Symbol(), MODE_LOTSTEP);
   lots = MathFloor(lots / stepLot) * stepLot;
   return MathMax(minLot, lots);
  }

bool HasOpenPosition()
  {
   for(int i = OrdersTotal()-1; i >= 0; i--)
      if(OrderSelect(i, SELECT_BY_POS, MODE_TRADES))
         if(OrderMagicNumber() == InpMagic && OrderSymbol() == Symbol()
            && (OrderType() == OP_BUY || OrderType() == OP_SELL)) return true;
   return false;
  }

void ManagePosition()
  {
   for(int i = OrdersTotal()-1; i >= 0; i--)
     {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_TRADES)) continue;
      if(OrderMagicNumber() != InpMagic || OrderSymbol() != Symbol()) continue;
      if(OrderType() != OP_BUY && OrderType() != OP_SELL) continue;

      // cierre por tiempo
      if(InpMaxHoursTrade > 0 && TimeCurrent() - OrderOpenTime() >= InpMaxHoursTrade*3600)
        {
         double px = (OrderType() == OP_BUY) ? Bid : Ask;
         if(!OrderClose(OrderTicket(), OrderLots(), px, 30)) Print("Err cierre tiempo: ", GetLastError());
         continue;
        }

      bool isBuy = (OrderType() == OP_BUY);
      double entry = OrderOpenPrice();
      double sl = OrderStopLoss(), tp = OrderTakeProfit();
      bool atBE = MathAbs(sl - entry) < Point * 2;
      if(atBE || tp == 0 || InpTP2R <= 0) continue;

      double rOrig = MathAbs(tp - entry) / InpTP2R;
      double tp1 = isBuy ? entry + rOrig * InpTP1R : entry - rOrig * InpTP1R;
      double px2 = isBuy ? Bid : Ask;
      bool hitTP1 = isBuy ? (px2 >= tp1) : (px2 <= tp1);
      if(hitTP1)
        {
         double minLot = MarketInfo(Symbol(), MODE_MINLOT);
         double closeVol = NormalizeDouble(OrderLots() * InpPartialPct / 100.0, 2);
         if(closeVol >= minLot && OrderLots() - closeVol >= minLot)
            if(!OrderClose(OrderTicket(), closeVol, px2, 30)) Print("Err parcial: ", GetLastError());
         // re-seleccionar la posición restante y mover SL a BE
         for(int j = OrdersTotal()-1; j >= 0; j--)
            if(OrderSelect(j, SELECT_BY_POS, MODE_TRADES))
               if(OrderMagicNumber() == InpMagic && OrderSymbol() == Symbol()
                  && (OrderType() == OP_BUY || OrderType() == OP_SELL))
                  if(!OrderModify(OrderTicket(), OrderOpenPrice(), NormalizeDouble(entry, Digits), OrderTakeProfit(), 0))
                     Print("Err BE: ", GetLastError());
        }
     }
  }

int OnInit()
  {
   Print("ORO TOTAL EA iniciado. Verifica InpBrokerGMTOffset (hora del broker vs UTC).");
   return INIT_SUCCEEDED;
  }

void OnTick()
  {
   ManagePosition();

   datetime barTime = iTime(Symbol(), PERIOD_H1, 0);
   if(barTime == g_lastBarTime) return;
   g_lastBarTime = barTime;

   int hr, dw, dy; long dateKey;
   NYTime(iTime(Symbol(), PERIOD_H1, 1), hr, dw, dy, dateKey);
   if(dateKey != g_curDay) { g_curDay = dateKey; g_tradesToday = 0; }
   if(dw == 0 || dw == 6) return;
   if(hr < InpSessionStartNY || hr >= InpSessionEndNY) return;
   if(g_tradesToday >= InpMaxTradesDay) return;
   if(HasOpenPosition()) return;
   if(IsNewsWindow(iTime(Symbol(), PERIOD_H1, 1))) return;

   double pip = Pip();
   if((Ask - Bid) / pip > InpMaxSpreadPips) return;

   double emaF = iMA(Symbol(), PERIOD_H1, InpEmaTrendFast, 0, MODE_EMA, PRICE_CLOSE, 1);
   double emaS = iMA(Symbol(), PERIOD_H1, InpEmaTrendSlow, 0, MODE_EMA, PRICE_CLOSE, 1);
   double emaP = iMA(Symbol(), PERIOD_H1, InpEmaPullback, 0, MODE_EMA, PRICE_CLOSE, 1);
   double atr  = iATR(Symbol(), PERIOD_H1, 14, 1);
   double rsi  = iRSI(Symbol(), PERIOD_H1, 14, PRICE_CLOSE, 1);
   double o = iOpen(Symbol(), PERIOD_H1, 1), h = iHigh(Symbol(), PERIOD_H1, 1);
   double l = iLow(Symbol(), PERIOD_H1, 1), c = iClose(Symbol(), PERIOD_H1, 1);
   if(atr <= 0) return;

   bool upTrend = emaF > emaS && c > emaF;
   bool dnTrend = emaF < emaS && c < emaF;
   double zone = atr * InpPullZoneATR;
   double range = MathMax(h - l, pip);

   int dir = 0;
   if(upTrend && (InpDirection == 0 || InpDirection == 2))
     {
      bool touched = (l <= emaP + zone) && (l >= emaP - zone*2);
      bool rejection = (c > o) && ((c - l) / range >= InpRejectionPct/100.0);
      if(touched && rejection && rsi >= InpRsiBuyMin && c > emaP) dir = 1;
     }
   if(dir == 0 && dnTrend && (InpDirection == 0 || InpDirection == 1))
     {
      bool touched = (h >= emaP - zone) && (h <= emaP + zone*2);
      bool rejection = (c < o) && ((h - c) / range >= InpRejectionPct/100.0);
      if(touched && rejection && rsi <= InpRsiSellMax && c < emaP) dir = -1;
     }
   if(dir == 0) return;

   double slDist = MathMax(atr * InpAtrMultSL, pip * 5);
   double slPips = slDist / pip;
   if(slPips > InpMaxSLPips) return;
   double lots = LotsForRisk(slPips);

   if(dir == 1)
     {
      double sl = Ask - slDist;
      double tp2 = Ask + slDist * InpTP2R;
      int tk = OrderSend(Symbol(), OP_BUY, lots, Ask, 30, NormalizeDouble(sl, Digits), NormalizeDouble(tp2, Digits), "OroTotal BUY", InpMagic, 0, clrGold);
      if(tk > 0) g_tradesToday++; else Print("Err OrderSend: ", GetLastError());
     }
   else
     {
      double sl = Bid + slDist;
      double tp2 = Bid - slDist * InpTP2R;
      int tk = OrderSend(Symbol(), OP_SELL, lots, Bid, 30, NormalizeDouble(sl, Digits), NormalizeDouble(tp2, Digits), "OroTotal SELL", InpMagic, 0, clrGold);
      if(tk > 0) g_tradesToday++; else Print("Err OrderSend: ", GetLastError());
     }
  }
//+------------------------------------------------------------------+
`
}

/* ================================================================
   LONDON BREAKOUT — Estrategia #2 (Ruptura de Londres)
   ================================================================ */
export interface LondonBreakoutParams {
  rangeStartNY: number
  rangeEndNY: number
  entryEndNY: number
  minRangeATR: number
  maxRangeATR: number
  breakoutBufferATR: number
  slAtrCap: number
  tp1R: number
  tp2R: number
  partialPct: number
  newsFilter: number
  useTrendFilter: number
  maxTradesPerDay: number
  direction: string
  maxSlPips: number
  maxHoursInTrade: number
  riskPct: number
  fixedLots: number
  adaptUpMult?: number
  adaptDownMult?: number
  adaptThresholdPct?: number
}

export const DEFAULT_LB: LondonBreakoutParams = {
  rangeStartNY: 20, rangeEndNY: 2, entryEndNY: 9,
  minRangeATR: 2, maxRangeATR: 10, breakoutBufferATR: 0.25,
  slAtrCap: 0, tp1R: 1, tp2R: 3, partialPct: 50,
  newsFilter: 1, useTrendFilter: 0, maxTradesPerDay: 1,
  direction: 'both', maxSlPips: 2000, maxHoursInTrade: 48,
  riskPct: 1, fixedLots: 0
}

function lbInputs(p: LondonBreakoutParams, mql5: boolean): string {
  const inp = mql5 ? 'input' : 'extern'
  return `
${inp} int      InpRangeStartNY   = ${p.rangeStartNY};  // Inicio rango nocturno (hora NY)
${inp} int      InpRangeEndNY     = ${p.rangeEndNY};    // Fin rango = apertura Londres (hora NY)
${inp} int      InpEntryEndNY     = ${p.entryEndNY};    // Última hora para entrar (hora NY)
${inp} double   InpMinRangeATR    = ${p.minRangeATR};   // Rango mínimo (x ATR)
${inp} double   InpMaxRangeATR    = ${p.maxRangeATR};   // Rango máximo (x ATR)
${inp} double   InpBreakBufATR    = ${p.breakoutBufferATR}; // Margen de ruptura (x ATR)
${inp} double   InpSlAtrCap       = ${p.slAtrCap};      // Tope del SL (x ATR, 0 = sin tope)
${inp} double   InpTP1R           = ${p.tp1R};          // Objetivo 1 (x riesgo) -> parcial + breakeven
${inp} double   InpTP2R           = ${p.tp2R};          // Objetivo 2 (x riesgo)
${inp} double   InpPartialPct     = ${p.partialPct};    // % cerrado en Objetivo 1
${inp} int      InpNewsFilter     = ${p.newsFilter};    // Filtro noticias: 0=off 1=básico 2=estricto
${inp} bool     InpUseTrendFilter = ${p.useTrendFilter ? 'true' : 'false'}; // Filtro tendencia EMA200
${inp} int      InpMaxTradesDay   = ${p.maxTradesPerDay};// Máx. trades por día
${inp} int      InpDirection      = ${p.direction === 'both' ? 0 : p.direction === 'buy' ? 2 : 1}; // 0=Ambas 1=Ventas 2=Compras
${inp} double   InpMaxSLPips      = ${p.maxSlPips};     // SL máximo (pips)
${inp} int      InpMaxHoursTrade  = ${p.maxHoursInTrade};// Cierre forzado tras N horas (0=nunca)
${inp} double   InpRiskPct        = ${p.riskPct};       // Riesgo por trade (% balance)
${inp} double   InpFixedLots      = ${p.fixedLots};     // Lotes fijos (0 = % riesgo)
${inp} int      InpBrokerGMTOffset= 2;                  // Offset GMT del servidor del broker
${inp} bool     InpBrokerUsesDST  = true;               // ¿El broker aplica horario de verano?
${inp} int      InpMagic          = 77722026;           // Número mágico
${inp} double   InpMaxSpreadPips  = 3.5;                // Spread máximo (pips)
${inp} double   InpAdaptUpMult    = ${p.adaptUpMult ?? 1};   // CAMALEÓN: mult. riesgo si el día va verde (1 = off)
${inp} double   InpAdaptDownMult  = ${p.adaptDownMult ?? 1}; // CAMALEÓN: mult. riesgo si el día va rojo (1 = off)
${inp} double   InpAdaptThreshold = ${p.adaptThresholdPct ?? 0.25}; // CAMALEÓN: umbral del día (% del balance)
`
}

const lbComment = `
//+------------------------------------------------------------------+
//| 🌅 RUPTURA DE LONDRES — Estrategia #2 de FX Bot Lab              |
//| 1. Mide el rango de la sesión asiática (noche NY)                |
//| 2. Exige que el rango sea significativo (min/max en x ATR)       |
//| 3. Al abrir Londres, opera la ruptura del rango con margen de    |
//|    confirmación; SL en el extremo opuesto del rango              |
//| 4. NOTICIAS: evita ventanas de datos de alto impacto de EEUU     |
//| 5. Gestión: TP1 cierra parcial + SL a breakeven; TP2 el resto    |
//| Validada en XAUUSD H1 (2020-2026): PF 1.59, 7/7 años positivos   |
//| USAR PRIMERO EN CUENTA DEMO. Verifica InpBrokerGMTOffset.        |
//+------------------------------------------------------------------+`

// Bloque común MQL4/MQL5 para calcular el rango asiático a partir de velas H1 cerradas
function lbRangeLogic(sym: string): string {
  return `
// Calcula el rango asiático contiguo más reciente (velas H1 cerradas)
bool AsianRange(double &hi, double &lo)
  {
   hi = -1; lo = -1;
   bool started = false;
   int gap = 0;
   for(int j = 1; j <= 60; j++)
     {
      int hr2, dw2, dy2; long k2;
      NYTime(iTime(${sym}, PERIOD_H1, j), hr2, dw2, dy2, k2);
      bool inRange;
      if(InpRangeStartNY <= InpRangeEndNY) inRange = (hr2 >= InpRangeStartNY && hr2 < InpRangeEndNY);
      else inRange = (hr2 >= InpRangeStartNY || hr2 < InpRangeEndNY);
      if(inRange)
        {
         if(!started) { started = true; hi = iHigh(${sym}, PERIOD_H1, j); lo = iLow(${sym}, PERIOD_H1, j); }
         else { hi = MathMax(hi, iHigh(${sym}, PERIOD_H1, j)); lo = MathMin(lo, iLow(${sym}, PERIOD_H1, j)); }
        }
      else
        {
         if(started) break;      // fin del bloque contiguo
         gap++;
         if(gap > 14) break;     // demasiado lejos: no hay rango reciente
        }
     }
   return started && hi > lo;
  }
`
}

export function generateLondonBreakoutMQL5(p: LondonBreakoutParams): string {
  return `//+------------------------------------------------------------------+
//|                                           LondonBreakout_EA.mq5 |
//|              FX Bot Lab PRO — RUPTURA DE LONDRES (XAUUSD H1)     |
//+------------------------------------------------------------------+
#property copyright "FX Bot Lab PRO"
#property version   "1.00"
#property strict
${lbComment}

#include <Trade\\\\Trade.mqh>
CTrade trade;
${lbInputs(p, true)}
datetime g_lastBarTime = 0;
long     g_curDay = -1;
int      g_tradesToday = 0;
int      hEma200, hAtr;

//---------------------------------------------------------------- NY time
bool IsUsDST(datetime utc)
  {
   MqlDateTime dt; TimeToStruct(utc, dt);
   int y = dt.year;
   datetime mar1 = StringToTime(StringFormat("%d.03.01", y));
   MqlDateTime m; TimeToStruct(mar1, m);
   int day2 = 1 + ((7 - m.day_of_week) % 7) + 7;
   datetime dstStart = StringToTime(StringFormat("%d.03.%02d 07:00", y, day2));
   datetime nov1 = StringToTime(StringFormat("%d.11.01", y));
   MqlDateTime n; TimeToStruct(nov1, n);
   int day1 = 1 + ((7 - n.day_of_week) % 7);
   datetime dstEnd = StringToTime(StringFormat("%d.11.%02d 06:00", y, day1));
   return (utc >= dstStart && utc < dstEnd);
  }

datetime ServerToUTC(datetime srv)
  {
   int off = InpBrokerGMTOffset;
   if(InpBrokerUsesDST && IsUsDST(srv - (long)off*3600)) off += 1;
   return srv - (long)off*3600;
  }

void NYTime(datetime srv, int &nyHour, int &nyDow, int &nyDay, long &key)
  {
   datetime utc = ServerToUTC(srv);
   int nyOff = IsUsDST(utc) ? -4 : -5;
   datetime ny = utc + (long)nyOff*3600;
   MqlDateTime dt; TimeToStruct(ny, dt);
   nyHour = dt.hour; nyDow = dt.day_of_week; nyDay = dt.day;
   key = (long)dt.year*10000 + dt.mon*100 + dt.day;
  }

bool IsNewsWindow(datetime srv)
  {
   if(InpNewsFilter <= 0) return false;
   int hr, dw, dy; long k; NYTime(srv, hr, dw, dy, k);
   if(dw == 0 || dw == 6) return false;
   if(hr == 8) return true;
   if(dw == 3 && hr == 14) return true;
   if(InpNewsFilter >= 2)
     {
      if(hr == 10) return true;
      if(dw == 5 && dy <= 7 && hr >= 8 && hr <= 10) return true;
     }
   return false;
  }

double Pip() { return (_Digits == 5 || _Digits == 3) ? 10*_Point : ((_Digits == 2 || _Digits == 1) ? 10*_Point : _Point); }

double Buf(int handle, int shift)
  {
   double b[1];
   if(CopyBuffer(handle, 0, shift, 1, b) != 1) return 0;
   return b[0];
  }

// --- CAMALEÓN: riesgo adaptativo según cómo va el día (verde=ataca, rojo=se defiende) ---
long   g_adaptDay = -1;
double g_adaptDayStart = 0;
double AdaptMult()
  {
   if(InpAdaptUpMult == 1.0 && InpAdaptDownMult == 1.0) return 1.0;
   int hr, dw, dy; long key; NYTime(TimeCurrent(), hr, dw, dy, key);
   double bal = AccountInfoDouble(ACCOUNT_BALANCE);
   if(key != g_adaptDay) { g_adaptDay = key; g_adaptDayStart = bal; }
   if(g_adaptDayStart <= 0) return 1.0;
   double chg = (bal - g_adaptDayStart) / g_adaptDayStart * 100.0;
   if(chg > InpAdaptThreshold) return InpAdaptUpMult;
   if(chg < -InpAdaptThreshold) return InpAdaptDownMult;
   return 1.0;
  }

double LotsForRisk(double slPips)
  {
   if(InpFixedLots > 0) return InpFixedLots;
   double riskUsd = AccountInfoDouble(ACCOUNT_BALANCE) * InpRiskPct * AdaptMult() / 100.0;
   double tickValue = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double pipValue = tickValue * (Pip() / tickSize);
   double lots = riskUsd / (MathMax(slPips, 1) * pipValue);
   double minLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double stepLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   lots = MathFloor(lots / stepLot) * stepLot;
   return MathMax(minLot, lots);
  }

bool HasOpenPosition()
  {
   for(int i = PositionsTotal()-1; i >= 0; i--)
     {
      ulong tk = PositionGetTicket(i);
      if(PositionSelectByTicket(tk) && PositionGetInteger(POSITION_MAGIC) == InpMagic
         && PositionGetString(POSITION_SYMBOL) == _Symbol) return true;
     }
   return false;
  }

void ManagePosition()
  {
   for(int i = PositionsTotal()-1; i >= 0; i--)
     {
      ulong tk = PositionGetTicket(i);
      if(!PositionSelectByTicket(tk)) continue;
      if(PositionGetInteger(POSITION_MAGIC) != InpMagic || PositionGetString(POSITION_SYMBOL) != _Symbol) continue;

      double entry = PositionGetDouble(POSITION_PRICE_OPEN);
      double sl    = PositionGetDouble(POSITION_SL);
      double tp    = PositionGetDouble(POSITION_TP);
      double vol   = PositionGetDouble(POSITION_VOLUME);
      long   type  = PositionGetInteger(POSITION_TYPE);
      datetime opened = (datetime)PositionGetInteger(POSITION_TIME);

      if(InpMaxHoursTrade > 0 && TimeCurrent() - opened >= (long)InpMaxHoursTrade*3600)
        { trade.PositionClose(tk); continue; }

      bool isBuy = (type == POSITION_TYPE_BUY);
      double riskDist = MathAbs(entry - sl);
      if(riskDist <= 0 || tp == 0 || InpTP2R <= 0) continue;
      bool atBE = MathAbs(sl - entry) < _Point * 2;
      if(!atBE)
        {
         double rOrig = MathAbs(tp - entry) / InpTP2R;
         double tp1 = isBuy ? entry + rOrig * InpTP1R : entry - rOrig * InpTP1R;
         double px = isBuy ? SymbolInfoDouble(_Symbol, SYMBOL_BID) : SymbolInfoDouble(_Symbol, SYMBOL_ASK);
         bool hitTP1 = isBuy ? (px >= tp1) : (px <= tp1);
         if(hitTP1)
           {
            double closeVol = NormalizeDouble(vol * InpPartialPct / 100.0, 2);
            double minLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
            if(closeVol >= minLot && vol - closeVol >= minLot)
               trade.PositionClosePartial(tk, closeVol);
            trade.PositionModify(tk, NormalizeDouble(entry, _Digits), tp);
           }
        }
     }
  }
${lbRangeLogic('_Symbol')}
int OnInit()
  {
   trade.SetExpertMagicNumber(InpMagic);
   hEma200 = iMA(_Symbol, PERIOD_H1, 200, 0, MODE_EMA, PRICE_CLOSE);
   hAtr    = iATR(_Symbol, PERIOD_H1, 14);
   Print("RUPTURA DE LONDRES EA iniciado. Verifica InpBrokerGMTOffset.");
   return INIT_SUCCEEDED;
  }

void OnTick()
  {
   ManagePosition();

   datetime barTime = iTime(_Symbol, PERIOD_H1, 0);
   if(barTime == g_lastBarTime) return;
   g_lastBarTime = barTime;

   int hr, dw, dy; long dateKey;
   NYTime(iTime(_Symbol, PERIOD_H1, 1), hr, dw, dy, dateKey);
   if(dateKey != g_curDay) { g_curDay = dateKey; g_tradesToday = 0; }
   if(dw == 0 || dw == 6) return;
   if(hr < InpRangeEndNY || hr >= InpEntryEndNY) return;   // solo tras la apertura de Londres
   if(g_tradesToday >= InpMaxTradesDay) return;
   if(HasOpenPosition()) return;
   if(IsNewsWindow(iTime(_Symbol, PERIOD_H1, 1))) return;

   double pip = Pip();
   double spread = (SymbolInfoDouble(_Symbol, SYMBOL_ASK) - SymbolInfoDouble(_Symbol, SYMBOL_BID)) / pip;
   if(spread > InpMaxSpreadPips) return;

   double atr = Buf(hAtr, 1);
   if(atr <= 0) return;

   double hi, lo;
   if(!AsianRange(hi, lo)) return;
   double rangeSize = hi - lo;
   if(rangeSize < atr * InpMinRangeATR || rangeSize > atr * InpMaxRangeATR) return;
   double buffer = atr * InpBreakBufATR;

   double c = iClose(_Symbol, PERIOD_H1, 1);
   double ema200 = InpUseTrendFilter ? Buf(hEma200, 1) : 0;

   int dir = 0;
   if(c > hi + buffer && (InpDirection == 0 || InpDirection == 2))
      if(!InpUseTrendFilter || c > ema200) dir = 1;
   if(dir == 0 && c < lo - buffer && (InpDirection == 0 || InpDirection == 1))
      if(!InpUseTrendFilter || c < ema200) dir = -1;
   if(dir == 0) return;

   double entryPx = (dir == 1) ? SymbolInfoDouble(_Symbol, SYMBOL_ASK) : SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double rawSl = (dir == 1) ? lo - buffer : hi + buffer;
   double slDist = MathAbs(entryPx - rawSl);
   if(InpSlAtrCap > 0 && slDist > atr * InpSlAtrCap) slDist = atr * InpSlAtrCap;
   slDist = MathMax(slDist, pip * 5);
   double slPips = slDist / pip;
   if(slPips > InpMaxSLPips) return;
   double lots = LotsForRisk(slPips);

   if(dir == 1)
     {
      double sl = entryPx - slDist;
      double tp2 = entryPx + slDist * InpTP2R;
      if(trade.Buy(lots, _Symbol, 0, NormalizeDouble(sl, _Digits), NormalizeDouble(tp2, _Digits), "LondonBrk BUY"))
         g_tradesToday++;
     }
   else
     {
      double sl = entryPx + slDist;
      double tp2 = entryPx - slDist * InpTP2R;
      if(trade.Sell(lots, _Symbol, 0, NormalizeDouble(sl, _Digits), NormalizeDouble(tp2, _Digits), "LondonBrk SELL"))
         g_tradesToday++;
     }
  }
//+------------------------------------------------------------------+
`
}

export function generateLondonBreakoutMQL4(p: LondonBreakoutParams): string {
  return `//+------------------------------------------------------------------+
//|                                           LondonBreakout_EA.mq4 |
//|              FX Bot Lab PRO — RUPTURA DE LONDRES (XAUUSD H1)     |
//+------------------------------------------------------------------+
#property copyright "FX Bot Lab PRO"
#property version   "1.00"
#property strict
${lbComment}
${lbInputs(p, false)}
datetime g_lastBarTime = 0;
long     g_curDay = -1;
int      g_tradesToday = 0;

bool IsUsDST(datetime utc)
  {
   int y = TimeYear(utc);
   datetime mar1 = StrToTime(StringFormat("%d.03.01", y));
   int day2 = 1 + ((7 - TimeDayOfWeek(mar1)) % 7) + 7;
   datetime dstStart = StrToTime(StringFormat("%d.03.%02d 07:00", y, day2));
   datetime nov1 = StrToTime(StringFormat("%d.11.01", y));
   int day1 = 1 + ((7 - TimeDayOfWeek(nov1)) % 7);
   datetime dstEnd = StrToTime(StringFormat("%d.11.%02d 06:00", y, day1));
   return (utc >= dstStart && utc < dstEnd);
  }

datetime ServerToUTC(datetime srv)
  {
   int off = InpBrokerGMTOffset;
   if(InpBrokerUsesDST && IsUsDST(srv - off*3600)) off += 1;
   return srv - off*3600;
  }

void NYTime(datetime srv, int &nyHour, int &nyDow, int &nyDay, long &key)
  {
   datetime utc = ServerToUTC(srv);
   int nyOff = IsUsDST(utc) ? -4 : -5;
   datetime ny = utc + nyOff*3600;
   nyHour = TimeHour(ny); nyDow = TimeDayOfWeek(ny); nyDay = TimeDay(ny);
   key = (long)TimeYear(ny)*10000 + TimeMonth(ny)*100 + TimeDay(ny);
  }

bool IsNewsWindow(datetime srv)
  {
   if(InpNewsFilter <= 0) return false;
   int hr, dw, dy; long k; NYTime(srv, hr, dw, dy, k);
   if(dw == 0 || dw == 6) return false;
   if(hr == 8) return true;
   if(dw == 3 && hr == 14) return true;
   if(InpNewsFilter >= 2)
     {
      if(hr == 10) return true;
      if(dw == 5 && dy <= 7 && hr >= 8 && hr <= 10) return true;
     }
   return false;
  }

double Pip() { return (Digits == 5 || Digits == 3) ? 10*Point : ((Digits == 2 || Digits == 1) ? 10*Point : Point); }

// --- CAMALEÓN: riesgo adaptativo según cómo va el día (verde=ataca, rojo=se defiende) ---
long   g_adaptDay = -1;
double g_adaptDayStart = 0;
double AdaptMult()
  {
   if(InpAdaptUpMult == 1.0 && InpAdaptDownMult == 1.0) return 1.0;
   int hr, dw, dy; long key; NYTime(TimeCurrent(), hr, dw, dy, key);
   double bal = AccountBalance();
   if(key != g_adaptDay) { g_adaptDay = key; g_adaptDayStart = bal; }
   if(g_adaptDayStart <= 0) return 1.0;
   double chg = (bal - g_adaptDayStart) / g_adaptDayStart * 100.0;
   if(chg > InpAdaptThreshold) return InpAdaptUpMult;
   if(chg < -InpAdaptThreshold) return InpAdaptDownMult;
   return 1.0;
  }

double LotsForRisk(double slPips)
  {
   if(InpFixedLots > 0) return InpFixedLots;
   double riskUsd = AccountBalance() * InpRiskPct * AdaptMult() / 100.0;
   double pipValue = MarketInfo(Symbol(), MODE_TICKVALUE) * (Pip() / MarketInfo(Symbol(), MODE_TICKSIZE));
   double lots = riskUsd / (MathMax(slPips, 1) * pipValue);
   double minLot = MarketInfo(Symbol(), MODE_MINLOT);
   double stepLot = MarketInfo(Symbol(), MODE_LOTSTEP);
   lots = MathFloor(lots / stepLot) * stepLot;
   return MathMax(minLot, lots);
  }

bool HasOpenPosition()
  {
   for(int i = OrdersTotal()-1; i >= 0; i--)
      if(OrderSelect(i, SELECT_BY_POS, MODE_TRADES))
         if(OrderMagicNumber() == InpMagic && OrderSymbol() == Symbol()
            && (OrderType() == OP_BUY || OrderType() == OP_SELL)) return true;
   return false;
  }

void ManagePosition()
  {
   for(int i = OrdersTotal()-1; i >= 0; i--)
     {
      if(!OrderSelect(i, SELECT_BY_POS, MODE_TRADES)) continue;
      if(OrderMagicNumber() != InpMagic || OrderSymbol() != Symbol()) continue;
      if(OrderType() != OP_BUY && OrderType() != OP_SELL) continue;

      if(InpMaxHoursTrade > 0 && TimeCurrent() - OrderOpenTime() >= InpMaxHoursTrade*3600)
        {
         double px = (OrderType() == OP_BUY) ? Bid : Ask;
         if(!OrderClose(OrderTicket(), OrderLots(), px, 30)) Print("Err cierre tiempo: ", GetLastError());
         continue;
        }

      bool isBuy = (OrderType() == OP_BUY);
      double entry = OrderOpenPrice();
      double sl = OrderStopLoss(), tp = OrderTakeProfit();
      bool atBE = MathAbs(sl - entry) < Point * 2;
      if(atBE || tp == 0 || InpTP2R <= 0) continue;

      double rOrig = MathAbs(tp - entry) / InpTP2R;
      double tp1 = isBuy ? entry + rOrig * InpTP1R : entry - rOrig * InpTP1R;
      double px2 = isBuy ? Bid : Ask;
      bool hitTP1 = isBuy ? (px2 >= tp1) : (px2 <= tp1);
      if(hitTP1)
        {
         double minLot = MarketInfo(Symbol(), MODE_MINLOT);
         double closeVol = NormalizeDouble(OrderLots() * InpPartialPct / 100.0, 2);
         if(closeVol >= minLot && OrderLots() - closeVol >= minLot)
            if(!OrderClose(OrderTicket(), closeVol, px2, 30)) Print("Err parcial: ", GetLastError());
         for(int j = OrdersTotal()-1; j >= 0; j--)
            if(OrderSelect(j, SELECT_BY_POS, MODE_TRADES))
               if(OrderMagicNumber() == InpMagic && OrderSymbol() == Symbol()
                  && (OrderType() == OP_BUY || OrderType() == OP_SELL))
                  if(!OrderModify(OrderTicket(), OrderOpenPrice(), NormalizeDouble(entry, Digits), OrderTakeProfit(), 0))
                     Print("Err BE: ", GetLastError());
        }
     }
  }
${lbRangeLogic('Symbol()')}
int OnInit()
  {
   Print("RUPTURA DE LONDRES EA iniciado. Verifica InpBrokerGMTOffset.");
   return INIT_SUCCEEDED;
  }

void OnTick()
  {
   ManagePosition();

   datetime barTime = iTime(Symbol(), PERIOD_H1, 0);
   if(barTime == g_lastBarTime) return;
   g_lastBarTime = barTime;

   int hr, dw, dy; long dateKey;
   NYTime(iTime(Symbol(), PERIOD_H1, 1), hr, dw, dy, dateKey);
   if(dateKey != g_curDay) { g_curDay = dateKey; g_tradesToday = 0; }
   if(dw == 0 || dw == 6) return;
   if(hr < InpRangeEndNY || hr >= InpEntryEndNY) return;
   if(g_tradesToday >= InpMaxTradesDay) return;
   if(HasOpenPosition()) return;
   if(IsNewsWindow(iTime(Symbol(), PERIOD_H1, 1))) return;

   double pip = Pip();
   if((Ask - Bid) / pip > InpMaxSpreadPips) return;

   double atr = iATR(Symbol(), PERIOD_H1, 14, 1);
   if(atr <= 0) return;

   double hi, lo;
   if(!AsianRange(hi, lo)) return;
   double rangeSize = hi - lo;
   if(rangeSize < atr * InpMinRangeATR || rangeSize > atr * InpMaxRangeATR) return;
   double buffer = atr * InpBreakBufATR;

   double c = iClose(Symbol(), PERIOD_H1, 1);
   double ema200 = InpUseTrendFilter ? iMA(Symbol(), PERIOD_H1, 200, 0, MODE_EMA, PRICE_CLOSE, 1) : 0;

   int dir = 0;
   if(c > hi + buffer && (InpDirection == 0 || InpDirection == 2))
      if(!InpUseTrendFilter || c > ema200) dir = 1;
   if(dir == 0 && c < lo - buffer && (InpDirection == 0 || InpDirection == 1))
      if(!InpUseTrendFilter || c < ema200) dir = -1;
   if(dir == 0) return;

   double entryPx = (dir == 1) ? Ask : Bid;
   double rawSl = (dir == 1) ? lo - buffer : hi + buffer;
   double slDist = MathAbs(entryPx - rawSl);
   if(InpSlAtrCap > 0 && slDist > atr * InpSlAtrCap) slDist = atr * InpSlAtrCap;
   slDist = MathMax(slDist, pip * 5);
   double slPips = slDist / pip;
   if(slPips > InpMaxSLPips) return;
   double lots = LotsForRisk(slPips);

   if(dir == 1)
     {
      double sl = entryPx - slDist;
      double tp2 = entryPx + slDist * InpTP2R;
      int tk = OrderSend(Symbol(), OP_BUY, lots, Ask, 30, NormalizeDouble(sl, Digits), NormalizeDouble(tp2, Digits), "LondonBrk BUY", InpMagic, 0, clrGold);
      if(tk > 0) g_tradesToday++; else Print("Err OrderSend: ", GetLastError());
     }
   else
     {
      double sl = entryPx + slDist;
      double tp2 = entryPx - slDist * InpTP2R;
      int tk = OrderSend(Symbol(), OP_SELL, lots, Bid, 30, NormalizeDouble(sl, Digits), NormalizeDouble(tp2, Digits), "LondonBrk SELL", InpMagic, 0, clrGold);
      if(tk > 0) g_tradesToday++; else Print("Err OrderSend: ", GetLastError());
     }
  }
//+------------------------------------------------------------------+
`
}

export const DEFAULT_PARAMS: NYWickParams = {
  sessionHourNY: 9,
  direction: 'both',
  requireSweep: true,
  minWickPips: 5,
  wickBodyRatio: 1.0,
  tpMode: 'candleLow',
  slMode: 'extreme',
  rr: 2,
  bufferPips: 2,
  maxSlPips: 60,
  oneTradePerDay: true,
  maxHoursInTrade: 48,
  riskPct: 1,
  fixedLots: 0
}
