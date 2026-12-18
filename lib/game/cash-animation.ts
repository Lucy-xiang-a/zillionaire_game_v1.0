import type { CashTransaction } from "./engine.ts";
export function unseenTransactions(transactions: CashTransaction[], playerId: string, afterId: number) {
  return transactions.filter((entry) => entry.playerId === playerId && entry.id > afterId && entry.delta !== 0).sort((a,b) => a.id-b.id);
}
export function rollingAmount(from: number, to: number, progress: number) {
  const t=Math.max(0,Math.min(1,progress));
  return Math.round(from+(to-from)*(1-Math.pow(1-t,3)));
}
export function cashTiming(speed:1|2){return {duration:speed===2?380:650,hold:speed===2?650:900};}
