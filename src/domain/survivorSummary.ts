import {processingFees,ratings,totals} from './checkout';
import type {Run} from './session';

// Display only: all money has already been committed by the transaction action.
export function survivorSummary(run:Run){
 const t=totals(run.trading),fees=processingFees(run.trading);
 return {...t,fees,goods:t.revenue-t.tip-fees,opening:run.money-t.revenue+t.penalty,closing:run.money,customers:run.trading.index,ratings:ratings.map(r=>run.trading.receipts.filter(receipt=>receipt.rating===r).length)};
}
