import {actDefense,toggleDefensePause} from '../domain/defenseSession';
import type {DefenseAction} from '../domain/defense';
import {build,type BuildAction} from '../domain/construction';
import {buyHotWater,brew,sendPrepared} from '../domain/processing';
import { useRef, useState } from 'react';
import { advanceRun, newGame, type GameSave } from '../domain/session';
import {buyPaperBags} from '../domain/bags';
import { changeCart, packItem, canOfferPartial, canOfferSubstitute, canFulfillOrder, deliverGoods, handedTrading, finishHanded, settle, cashPenalty, type SaleMode } from '../domain/checkout';
import {editPurchaseCart,previewPurchase,selectionPlan,purchaseWarnings,orderAmount} from '../domain/purchaseCart';
import { readGameSave, writeGameSave, type ReadResult } from '../services/storage/gameSave';
export function useGameSession() {
  const [loaded, setLoaded] = useState<ReadResult>(readGameSave);
  const current = useRef(loaded);
  const [screen, setScreen] = useState<'menu' | 'game'>('menu');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [buildNotice,setBuildNotice]=useState('');
  function commit(save: GameSave): boolean {
    const previous = current.current;
    if (previous.kind === 'unavailable') { setError(previous.reason); return false; }
    const result = writeGameSave(save, previous.raw);
    if (!result.ok) { setError(result.reason); return false; }
    const next: ReadResult = { kind: 'valid', raw: result.raw, save };
    current.current = next; setLoaded(next); setError(''); return true;
  }
  function startNew() {
    setNotice('');setBuildNotice('');
    const previous = current.current;
    if (previous.kind === 'unavailable') { setError(previous.reason); return; }
    if (previous.kind === 'valid' && !window.confirm('確定開始新遊戲？目前當局進度將被取代，永久資料保留。')) return;
    if (previous.kind === 'invalid' && !window.confirm('確定覆蓋無法讀取的存檔？無法驗證的資料可能永久遺失。')) return;
    const permanent = previous.kind === 'valid' ? previous.save.permanent : previous.kind === 'invalid' ? previous.permanent : undefined;
    if (commit(newGame(permanent))) setScreen('game');
  }
  function resume() {
    const previous = current.current;
    if (previous.kind !== 'valid') return;
    if (previous.migrated && !commit(previous.save)) return;
    setNotice('');setBuildNotice(''); setError(''); setScreen('game');
  }
  function buy(id:string,delta:number):string[]{
    const previous=current.current;
    if(previous.kind!=='valid'||previous.save.run.phase!=='morning')return [];
    const before=previous.save.run;
    const warning=delta>0?selectionPlan(before,id,delta).warning:null;
    const run=editPurchaseCart(before,id,delta);
    if(run!==before){
      if(!commit({...previous.save,run}))return [];
      setNotice('');
    }
    return [...(warning?[warning]:[]),...(delta>0&&run!==before&&orderAmount(run)>run.money?['物資券不足']:[])];
  }
  function confirmPurchase():string[]{
    const previous=current.current;
    if(previous.kind!=='valid'||previous.save.run.phase!=='morning')return [];
    const before=previous.save.run;
    const result=previewPurchase(before);
    const warnings=purchaseWarnings(result);
    if(!result.bought||result.bought!==result.requested||result.run.money<0){
      setNotice('無法進貨，請調整購物車；尚未扣款');
      return warnings.length?warnings:before.money<0?['物資券不足']:[];
    }
    if(commit({...previous.save,run:result.run})){
      setNotice('已進貨 '+result.bought+' 件，花費 物資券 '+result.spent);
      return warnings;
    }
    return ['存檔失敗'];
  }
  function process(action:'buy'|'brew'|'send'){
    const previous=current.current;
    if(previous.kind!=='valid')return;
    const result=(action==='buy'?buyHotWater:action==='brew'?brew:sendPrepared)(previous.save.run);
    if(result.run!==previous.save.run&&!commit({...previous.save,run:result.run}))return;
    setNotice(result.reason);
  }
  function construct(action:BuildAction){
    const previous=current.current;
    if(previous.kind!=='valid')return;
    const result=build(previous.save.run,action);
    if(result.run!==previous.save.run&&!commit({...previous.save,run:result.run}))return;
    setBuildNotice(result.reason);
  }
  function defend(action:DefenseAction):{ok:boolean;reason:string}{
    const previous=current.current;
    if(previous.kind!=='valid')return {ok:false,reason:'無有效存檔'};
    const result=actDefense(previous.save.run,action);
    if(result.run===previous.save.run)return {ok:false,reason:result.reason};
    return commit({...previous.save,run:result.run})?{ok:true,reason:result.reason}:{ok:false,reason:'存檔失敗，未執行'};
  }
  function pauseDefense(){
    const previous=current.current;if(previous.kind!=='valid')return;
    const run=toggleDefensePause(previous.save.run);
    if(run!==previous.save.run)commit({...previous.save,run});
  }
  function buyBags(){const previous=current.current;if(previous.kind!=='valid')return;const result=buyPaperBags(previous.save.run);if(result.run!==previous.save.run&&!commit({...previous.save,run:result.run}))return;setBuildNotice(result.reason);}
  function pack(index:number){const previous=current.current;if(previous.kind!=='valid'||previous.save.run.feedbackPending)return;const run=packItem(previous.save.run,index);if(run!==previous.save.run)commit({...previous.save,run});}
  function scan(id:string,add:boolean,position?:number) {
    const previous=current.current;
    if(previous.kind!=='valid'||previous.save.run.feedbackPending)return;
    const run=changeCart(previous.save.run,id,add,position);
    if(run!==previous.save.run && commit({...previous.save,run}))setNotice('');
  }
  function deliver(source:'shelf'|'counter',id:string,orderIndex:number,agreed?:SaleMode|null){
    const previous=current.current;if(previous.kind!=='valid'||previous.save.run.feedbackPending||previous.save.run.trading.index!==orderIndex)return;
    const result=deliverGoods(previous.save.run,source,id,agreed);
    if(result.run!==previous.save.run&&!commit({...previous.save,run:{...result.run,...(result.receipt?{feedbackPending:true,...(result.run.phase==='dusk'?{deploymentPending:true as const}:{})}:{})}}))return;
    setNotice(result.reason??result.receipt?.rating??'');
  }
  function packShelf(id:string){
    const previous=current.current;if(previous.kind!=='valid'||previous.save.run.feedbackPending||!previous.save.run.trading.cart.includes('paper-bag')||previous.save.run.trading.handed?.some(i=>previous.save.run.trading.cart[i]==='paper-bag'))return;
    const selected=changeCart(previous.save.run,id,true);if(selected===previous.save.run)return;
    const run=packItem(selected,selected.trading.cart.length-1);
    if(run!==selected&&commit({...previous.save,run}))setNotice('已裝進紙袋');
  }
  function checkout(mode:SaleMode,orderIndex:number) {
    const previous=current.current;
    if(previous.kind!=='valid'||previous.save.run.feedbackPending||previous.save.run.trading.index!==orderIndex)return;
    if(mode==='substitute'&&!canOfferSubstitute(previous.save.run)||mode==='partial'&&(canFulfillOrder(previous.save.run)||!previous.save.run.trading.handed?.length||!canOfferPartial(handedTrading(previous.save.run.trading)))||mode==='reject'&&(canFulfillOrder(previous.save.run)||!!previous.save.run.trading.handed?.length))return;
    const result=mode==='partial'&&previous.save.run.trading.handed?.length?finishHanded(previous.save.run,mode):settle(previous.save.run,mode);
    if(!result.receipt){setNotice(result.reason??'未成交');return;}
    if(commit({...previous.save,run:{...result.run,feedbackPending:true,...(result.run.phase==='dusk'?{deploymentPending:true as const}:{})}}))setNotice(result.receipt.rating+(cashPenalty(result.receipt)?'｜罰款 −物資券 '+cashPenalty(result.receipt):'｜收入 物資券 '+(result.receipt.subtotal+result.receipt.tip)));
    else setNotice('');
  }
  function acknowledgeCustomer(){
    const previous=current.current;
    if(previous.kind!=='valid'||!previous.save.run.feedbackPending)return;
    if(commit({...previous.save,run:{...previous.save.run,feedbackPending:false}}))setNotice('');
  }
  function advance() {
    setNotice('');setBuildNotice('');
    const previous=current.current;
    if(previous.kind!=='valid'||previous.save.run.finished||previous.save.run.feedbackPending)return;
    if(previous.save.run.radioPending){const {radioPending:_radio,...run}=previous.save.run;commit({...previous.save,run});return;}
    if(previous.save.run.phase==='morning'&&previous.save.run.purchaseCart.length&&!window.confirm('購物車尚未確認進貨，開始營業將捨棄選購商品。確定？'))return;
    if(previous.save.run.phase==='day'&&!window.confirm('確定提前打烊？剩餘顧客將離開，未成交商品保留庫存。'))return;
    if(previous.save.run.deploymentPending){const {deploymentPending:_pending,...run}=previous.save.run;commit({...previous.save,run});return;}
    const run=advanceRun(previous.save.run);
    if(run===previous.save.run){setError('無法推進階段，請確認目前結算資料。');return;}
    const next=previous.save.run.phase==='midnight'&&!run.finished&&run.day>previous.save.run.day?{...run,radioPending:true as const}:run;
    commit({...previous.save,run:previous.save.run.phase==='day'&&next.phase==='dusk'?{...next,deploymentPending:true}:next});
  }
  function returnToMenu(){setScreen('menu');setError('');setNotice('');}
  return {loaded,screen,error,notice,buildNotice,buy,buyBags,pack,packShelf,deliver,confirmPurchase,process,construct,defend,pauseDefense,scan,checkout,acknowledgeCustomer,startNew,resume,advance,returnToMenu};
}
