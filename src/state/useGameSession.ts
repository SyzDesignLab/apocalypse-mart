import { useRef, useState } from 'react';
import { advanceRun, newGame, type GameSave } from '../domain/session';
import { changeCart, settle, cashPenalty, type SaleMode } from '../domain/checkout';
import {editPurchaseCart,previewPurchase} from '../domain/purchaseCart';
import { readGameSave, writeGameSave, type ReadResult } from '../services/storage/gameSave';
export function useGameSession() {
  const [loaded, setLoaded] = useState<ReadResult>(readGameSave);
  const current = useRef(loaded);
  const [screen, setScreen] = useState<'menu' | 'game'>('menu');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  function commit(save: GameSave): boolean {
    const previous = current.current;
    if (previous.kind === 'unavailable') { setError(previous.reason); return false; }
    const result = writeGameSave(save, previous.raw);
    if (!result.ok) { setError(result.reason); return false; }
    const next: ReadResult = { kind: 'valid', raw: result.raw, save };
    current.current = next; setLoaded(next); setError(''); return true;
  }
  function startNew() {
    setNotice('');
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
    setNotice(''); setError(''); setScreen('game');
  }
  function buy(id:string,delta:number){
    const previous=current.current;
    if(previous.kind!=='valid')return;
    const run=editPurchaseCart(previous.save.run,id,delta);
    if(run!==previous.save.run&&commit({...previous.save,run}))setNotice('');
  }
  function confirmPurchase(){
    const previous=current.current;
    if(previous.kind!=='valid'||previous.save.run.phase!=='morning')return;
    const result=previewPurchase(previous.save.run);
    if(!result.bought){setNotice('目前無可成交商品');return;}
    if(commit({...previous.save,run:{...result.run,purchaseCart:[]}})){
      setNotice('已進貨 '+result.bought+' 件，花費 $'+result.spent+(result.bought<result.requested?'；未成交 '+(result.requested-result.bought)+' 件（已清空購物車）':''));
    }
  }
  function scan(id:string,add:boolean) {
    const previous=current.current;
    if(previous.kind!=='valid')return;
    const run=changeCart(previous.save.run,id,add);
    if(run!==previous.save.run && commit({...previous.save,run}))setNotice('');
  }
  function checkout(mode:SaleMode,orderIndex:number) {
    const previous=current.current;
    if(previous.kind!=='valid'||previous.save.run.trading.index!==orderIndex)return;
    const result=settle(previous.save.run,mode);
    if(!result.receipt){setNotice(result.reason??'未成交');return;}
    if(commit({...previous.save,run:result.run}))setNotice(result.receipt.rating+(cashPenalty(result.receipt)?'｜罰款 −);
    else setNotice('');
  }
  function advance() {
    setNotice('');
    const previous=current.current;
    if(previous.kind!=='valid'||previous.save.run.finished)return;
    if(previous.save.run.phase==='morning'&&previous.save.run.purchaseCart.length&&!window.confirm('購物車尚未確認進貨，開始營業將捨棄選購商品。確定？'))return;
    if(previous.save.run.phase==='day'&&!window.confirm('確定提前打烊？剩餘顧客將離開，未成交商品保留庫存。'))return;
    commit({...previous.save,run:advanceRun(previous.save.run)});
  }
  function returnToMenu(){setScreen('menu');setError('');setNotice('');}
  return {loaded,screen,error,notice,buy,confirmPurchase,scan,checkout,startNew,resume,advance,returnToMenu};
}
+cashPenalty(result.receipt):'｜收入 );
    else setNotice('');
  }
  function advance() {
    setNotice('');
    const previous=current.current;
    if(previous.kind!=='valid'||previous.save.run.finished)return;
    if(previous.save.run.phase==='day'&&!window.confirm('確定提前打烊？剩餘顧客將離開，未成交商品保留庫存。'))return;
    commit({...previous.save,run:advanceRun(previous.save.run)});
  }
  function returnToMenu(){setScreen('menu');setError('');setNotice('');}
  return {loaded,screen,error,notice,buy,scan,checkout,startNew,resume,advance,returnToMenu};
}
+(result.receipt.subtotal+result.receipt.tip)));
    else setNotice('');
  }
  function advance() {
    setNotice('');
    const previous=current.current;
    if(previous.kind!=='valid'||previous.save.run.finished)return;
    if(previous.save.run.phase==='day'&&!window.confirm('確定提前打烊？剩餘顧客將離開，未成交商品保留庫存。'))return;
    commit({...previous.save,run:advanceRun(previous.save.run)});
  }
  function returnToMenu(){setScreen('menu');setError('');setNotice('');}
  return {loaded,screen,error,notice,buy,scan,checkout,startNew,resume,advance,returnToMenu};
}
