import {processingConfig as c} from '../../../data/processing';
import {available,currentOrder,checkoutPrice} from '../../../domain/checkout';
import type {Run} from '../../../domain/session';
import './processing.css';
export type ProcessingAction='buy'|'brew'|'send';
export function ProcessingPanel({run,notice,onProcess}:{run:Run;notice:string;onProcess:(a:ProcessingAction)=>void}){
 const p=run.processing;
 if(run.phase==='morning')return <section className="panel processing-panel" aria-label="加工設備"><h2>加工設備｜熱水機</h2><p>{p?'已購買｜次日起可接沖泡訂單':'原型設備 物資券 '+c.price+'；購買後隔日起可接沖泡訂單'}</p>{!p&&<button className="action" onClick={()=>onProcess('buy')}>購買熱水機 {'物資券 '+c.price}</button>}<p aria-live="polite">{notice}</p></section>;
 if(!p)return null;
 const requested=currentOrder(run.trading)?.needs.some(n=>n.kind==='product'&&n.value===c.outputId);
 const ready=p.preparedCost>0;
 return <section className="panel processing-panel" aria-label="加工工作台"><h2>加工工作台｜熱水機</h2><p>泡麵原料 {available(run,c.ingredientId)} 包｜成品 {ready?1:0} 份</p>
 <p className="small">{requested?'本位顧客需要沖泡泡麵｜售價 物資券 '+checkoutPrice(run.trading,c.outputId):'僅接到沖泡訂單後可加工'}</p>
 <button className="action" disabled={!requested||ready||available(run,c.ingredientId)<1} onClick={()=>onProcess('brew')}>1. 沖泡泡麵</button>
 <button className="action" disabled={!ready||available(run,c.outputId)<1} onClick={()=>onProcess('send')}>2. 送至收銀台</button>
 <p className="small">未售成品當日結算報廢；無需等待。</p></section>;
}
