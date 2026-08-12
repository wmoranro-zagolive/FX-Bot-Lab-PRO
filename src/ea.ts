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
