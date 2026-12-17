import {gameAudio} from '../services/audio/gameAudio';
import {actDefense,toggleDefensePause,tickDefense} from '../domain/defenseSession';
import {createNightCombat} from '../domain/nightCombat';
import type {DefenseAction} from '../domain/defense';
import {build,type BuildAction} from '../domain/construction';
import {buyHotWater,brew,sendPrepared,brewAndSend} from '../domain/processing';
import { useCallback,useEffect,useRef, useState } from 'react';
import { advanceRun, newGame, type GameSave } from '../domain/session';
import {buyPaperBags} from '../domain/bags';
import { changeCart, packItem, canFulfillOrder, deliverGoods, settle, negotiate, type SaleMode } from '../domain/checkout';
import {editPurchaseCart,previewPurchase,selectionPlan,purchaseWarnings,orderAmount} from '../domain/purchaseCart';
import { readGameSave, writeGameSave, type ReadResult } from '../services/storage/gameSave';
export function useGameSession() {
  const [loaded, setLoaded] = useState<ReadResult>(readGameSave);
  const current = useRef(loaded);
  const [screen, setScreen] = useState<'menu' | 'game'>('menu');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [buildNotice,setBuildNotice]=useState('');
  const [combatSpeed,setCombatSpeed]=useState<1|2>(1);
  const [combatStalled,setCombatStalled]=useState(false);
  const commit=useCallback((save: GameSave): boolean=>{
    const previous = current.current;
    if (previous.kind === 'unavailable') { setError(previous.reason); return false; }
    const result = writeGameSave(save, previous.raw);
    if (!result.ok) { setError(result.reason); return false; }
    const next: ReadResult = { kind: 'valid', raw: result.raw, save };
    if(previous.kind==='valid'&&screen==='game'){
      const a=previous.save.run,b=save.run;
      if(b.trading.receipts.length>a.trading.receipts.length&&b.day===a.day){gameAudio.cue('checkout');if((b.trading.receipts.at(-1)?.tip??0)>0)gameAudio.cue('coin');}
      if(a.phase==='morning'&&b.phase==='day'||a.phase==='day'&&b.phase==='day'&&a.trading.index!==b.trading.index)gameAudio.cue('customer');
      if(b.battleResult?.pending&&!a.battleResult)gameAudio.cue('result');
      if(b.nightCombat&&b.nightCombat.elapsed>(a.nightCombat?.elapsed??0)){
        const kinds=new Set(b.nightCombat.effects.filter(e=>e.at>(a.nightCombat?.elapsed??0)).map(e=>e.kind));
        for(const kind of kinds)gameAudio.cue(kind==='shot'?'combat-shot':kind==='mortar'?'combat-mortar':kind==='shock'?'combat-shock':kind==='gate'?'combat-gate':'combat-kill');
      }
    }
    current.current = next; setLoaded(next); setError(''); return true;
  },[screen]);
  const combatActive=screen==='game'&&loaded.kind==='valid'&&loaded.save.run.phase==='night'&&!loaded.save.run.defensePaused&&!loaded.save.run.finished;
  useEffect(()=>{
    if(!combatActive||combatStalled)return;
    const timer=window.setInterval(()=>{
      if(document.hidden)return;
      const previous=current.current;if(previous.kind!=='valid')return;
      const run=tickDefense(previous.save.run,combatSpeed);
      if(run!==previous.save.run&&!commit({...previous.save,run})){window.clearInterval(timer);setCombatStalled(true);}
    },100);
    return()=>window.clearInterval(timer);
  },[combatActive,combatStalled,combatSpeed,commit]);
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
      gameAudio.cue('purchase');setNotice('已進貨 '+result.bought+' 件，花費 物資券 '+result.spent);
      return warnings;
    }
    return ['存檔失敗'];
  }
  function process(action:'buy'|'brew'|'send'|'brewSend'):boolean{
    const previous=current.current;
    if(previous.kind!=='valid')return false;
    const result=(action==='buy'?buyHotWater:action==='brew'?brew:action==='brewSend'?brewAndSend:sendPrepared)(previous.save.run);
    if(result.run!==previous.save.run&&!commit({...previous.save,run:result.run}))return false;
    if(result.run!==previous.save.run)gameAudio.cue(action==='buy'?'purchase':'complete');setNotice(result.reason);
    return result.run!==previous.save.run;
  }
  function construct(action:BuildAction){
    const previous=current.current;
    if(previous.kind!=='valid')return;
    const result=build(previous.save.run,action);
    if(result.run!==previous.save.run&&!commit({...previous.save,run:result.run}))return;
    if(result.run!==previous.save.run)gameAudio.cue(action.kind==='repair'?'repair':'upgrade');else gameAudio.cue('error');setBuildNotice(result.reason);
  }
  function defend(action:DefenseAction):{ok:boolean;reason:string}{
    const previous=current.current;
    if(previous.kind!=='valid')return {ok:false,reason:'無有效存檔'};
    const result=actDefense(previous.save.run,action);
    if(result.run===previous.save.run)return {ok:false,reason:result.reason};
    if(!commit({...previous.save,run:result.run}))return {ok:false,reason:'存檔失敗，未執行'};gameAudio.cue(action.kind==='purchase'?'purchase':action.kind==='sell'?'coin':action.kind==='enhance'||action.kind==='merge'?'upgrade':'place');return {ok:true,reason:result.reason};
  }
  function pauseDefense(){
    const previous=current.current;if(previous.kind!=='valid')return;
    const run=toggleDefensePause(previous.save.run);
    if(run!==previous.save.run&&commit({...previous.save,run}))setCombatStalled(false);
  }
  function buyBags(){const previous=current.current;if(previous.kind!=='valid')return;const result=buyPaperBags(previous.save.run);if(result.run!==previous.save.run&&!commit({...previous.save,run:result.run}))return;setBuildNotice(result.reason);}
  function pack(index:number){const previous=current.current;if(previous.kind!=='valid'||previous.save.run.feedbackPending)return;const run=packItem(previous.save.run,index);if(run!==previous.save.run&&commit({...previous.save,run}))gameAudio.cue('paper');}
  function scan(id:string,add:boolean,position?:number) {
    const previous=current.current;
    if(previous.kind!=='valid'||previous.save.run.feedbackPending)return;
    const run=changeCart(previous.save.run,id,add,position);
    if(run!==previous.save.run && commit({...previous.save,run})){gameAudio.cue('item');setNotice('');}
  }
  function deliver(source:'shelf'|'counter',id:string,orderIndex:number){
    const previous=current.current;if(previous.kind!=='valid'||previous.save.run.feedbackPending||previous.save.run.trading.index!==orderIndex)return;
    const result=deliverGoods(previous.save.run,source,id);
    if(result.run!==previous.save.run&&!commit({...previous.save,run:{...result.run,...(result.receipt?{feedbackPending:true,...(result.run.phase==='dusk'?{deploymentPending:true as const}:{})}:{})}}))return;
    setNotice(result.reason??result.receipt?.rating??'');
  }
  function negotiateCustomer(orderIndex:number){
    const previous=current.current;if(previous.kind!=='valid'||previous.save.run.feedbackPending||previous.save.run.trading.index!==orderIndex)return;
    const result=negotiate(previous.save.run);
    if(result.run!==previous.save.run&&!commit({...previous.save,run:{...result.run,...(result.receipt?{feedbackPending:true,...(result.run.phase==='dusk'?{deploymentPending:true as const}:{})}:{})}}))return;
    setNotice(result.reason??result.receipt?.rating??'');
  }
  function checkout(mode:SaleMode,orderIndex:number) {
    const previous=current.current;
    if(previous.kind!=='valid'||previous.save.run.feedbackPending||previous.save.run.trading.index!==orderIndex)return;
    if(mode!=='reject'||previous.save.run.trading.negotiation||canFulfillOrder(previous.save.run))return;
    const result=settle(previous.save.run,mode);
    if(!result.receipt){setNotice(result.reason??'未成交');return;}
    if(commit({...previous.save,run:{...result.run,feedbackPending:true,...(result.run.phase==='dusk'?{deploymentPending:true as const}:{})}}))setNotice(result.receipt.rating);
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
    if(previous.save.run.deploymentPending){const {deploymentPending:_pending,...run}=previous.save.run;commit({...previous.save,run});return;}
    if(previous.save.run.phase==='night')return;
    const run=advanceRun(previous.save.run);
    if(run===previous.save.run){setError('無法推進階段，請確認目前結算資料。');return;}
    const next=previous.save.run.phase==='midnight'&&!run.finished&&run.day>previous.save.run.day?{...run,radioPending:true as const}:run;
    const prepared=next.phase==='night'?{...next,nightCombat:next.nightCombat??createNightCombat()}:next;
    if(commit({...previous.save,run:previous.save.run.phase==='day'&&prepared.phase==='dusk'?{...prepared,deploymentPending:true}:prepared})&&prepared.phase==='night'){setCombatSpeed(1);setCombatStalled(false);}
  }
  function returnToMenu(){setScreen('menu');setError('');setNotice('');setCombatSpeed(1);setCombatStalled(false);}
  return {loaded,screen,error,notice,buildNotice,buy,buyBags,pack,deliver,negotiateCustomer,confirmPurchase,process,construct,defend,pauseDefense,combatSpeed,setCombatSpeed,combatStalled,retryCombat:()=>setCombatStalled(false),scan,checkout,acknowledgeCustomer,startNew,resume,advance,returnToMenu};
}
