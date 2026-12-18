import type {CashTransaction} from './engine.ts';
import {cashTiming} from './cash-animation.ts';
export const RECEIPT_STAGGER=160;
export function settlementTransactions(transactions:CashTransaction[],afterId:number){
 return transactions.filter(t=>t.id>afterId&&t.delta!==0).sort((a,b)=>a.id-b.id);
}
export function settlementDuration(count:number,speed:1|2){
 return count===0?0:(count-1)*RECEIPT_STAGGER+cashTiming(speed).duration+650;
}
