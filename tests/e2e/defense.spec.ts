import {test,expect} from '@playwright/test';
import {defenseTransaction,emptyDefense,validDefenseBoard,type DefenseContext,type DefenseSpec} from '../../src/domain/defense';
const catalog:readonly DefenseSpec[]=[{type:'fixture-a',price:35,maxHp:[100,160,240]},{type:'fixture-b',price:20,maxHp:[80,120]}];
const initial=(money=100):DefenseContext=>({money,yardLevel:1,phase:'dusk',paused:false,finished:false,board:emptyDefense()});
const buy=(s:DefenseContext,slots:number[],type='fixture-a')=>defenseTransaction(s,{kind:'purchase',orders:slots.map(slot=>({type,slot}))},catalog);
const merge=(s:DefenseContext,from:number,to:number)=>defenseTransaction(s,{kind:'merge',from,to},catalog).state;
const sell=(s:DefenseContext,slot:number)=>defenseTransaction(s,{kind:'sell',slot},catalog).state;
test('atomic defense purchase and no overdraft',()=>{
 const s=initial(69);expect(buy(s,[1,2]).state).toBe(s);expect(buy(s,[1,2]).reason).toBe('物資券不足');
 expect(buy(s,[1,1]).state).toBe(s);expect(buy(s,[1,13]).state).toBe(s);expect(buy(s,[1],'unknown').state).toBe(s);
 const exact=buy(initial(70),[1,2]).state;expect(exact.money).toBe(0);expect(exact.board.purchased).toBe(70);expect(exact.board.units).toHaveLength(2);
 expect(buy(exact,[1],'fixture-b').state).toBe(exact);expect(buy(initial(-10),[1]).state.money).toBe(-10);
});
test('fixed slots follow yard levels',()=>{
 const s={...initial(1000),yardLevel:2};const next=buy(s,[1,18]).state;
 expect(next.board.units.map(u=>u.slot)).toEqual([1,18]);expect(buy(s,[19]).state).toBe(s);
 expect(buy({...next,yardLevel:3},[24]).state.board.units.map(u=>u.slot)).toEqual([1,18,24]);expect(buy({...next,yardLevel:7},[48]).state.board.units.map(u=>u.slot)).toEqual([1,18,48]);expect(buy({...next,yardLevel:7},[49]).reason).toBe('前院格位不足或已占用');
});
test('free merge preserves type, paid cost and accumulated damage even in debt',()=>{
 const bought=buy(initial(),[1,2]).state;
 const s={...bought,money:-5,board:{...bought.board,units:bought.board.units.map((u,i)=>({...u,hp:i===0?80:60}))}};
 const m=merge(s,1,2);expect(m.money).toBe(-5);expect(m.board.purchased).toBe(70);
 expect(m.board.units).toEqual([{slot:2,type:'fixture-a',level:2,hp:100,paidCost:70,specials:[],pendingSpecial:{level:2,options:[]}}]);
 const sold=sell(m,2);expect(sold.money).toBe(65);expect(sold.board.sold).toBe(70);expect(sold.board.units).toEqual([]);
});
test('merge rejects mismatches, destroyed units and maximum level',()=>{
 const a=buy(initial(300),[1,2,3]).state;const b=buy(a,[4],'fixture-b').state;
 expect(merge(b,1,4)).toBe(b);expect(merge(b,1,1)).toBe(b);
 const c=merge(b,1,2);expect(merge(c,2,3)).toBe(c);
 for(const hp of [0,1]){const d={...b,board:{...b.board,units:b.board.units.map(u=>({...u,hp}))}};expect(merge(d,1,2)).toBe(d);}
 const capped={...b,board:{...b.board,units:[{slot:1,type:'fixture-a',level:1,hp:100,paidCost:35},{slot:2,type:'fixture-a',level:3,hp:240,paidCost:140}]}};
 expect(merge(capped,1,2)).toBe(capped);
});
test('sale uses actual paid cost and free equipment has no refund',()=>{
 const s=buy(initial(),[1]).state;expect(sell(s,1).money).toBe(100);expect(sell(s,1).board.sold).toBe(35);const night={...s,phase:"night" as const};expect(sell(night,1).money).toBe(82);expect(sell(night,1).board.sold).toBe(17);
 const free={...initial(),board:{...emptyDefense(),units:[{slot:1,type:'fixture-a',level:1,hp:100,paidCost:0}]}};
 expect(sell(free,1).money).toBe(free.money);
});
test('phase, pause and movement restrictions',()=>{
 const s=buy(initial(),[1,2]).state;
 const actions=[{kind:'sell',slot:1},{kind:'move',from:1,to:3},{kind:'merge',from:1,to:2},{kind:'purchase',orders:[{type:'fixture-b',slot:3}]}] as const;
 for(const blocked of [{...s,phase:'day' as const},{...s,phase:'midnight' as const},{...s,phase:'night' as const,paused:true},{...s,finished:true}]){
  for(const a of actions)expect(defenseTransaction(blocked,a,catalog).state).toBe(blocked);
 }
 const night={...s,phase:'night' as const};const moved=defenseTransaction(night,actions[1],catalog).state;expect(moved.board.units).toEqual(s.board.units.map(u=>u.slot===1?{...u,slot:3}:u));expect(moved.money).toBe(night.money);expect(moved.board.purchased).toBe(night.board.purchased);expect(moved.board.sold).toBe(night.board.sold);
 expect(merge(night,1,2).board.units).toHaveLength(1);expect(sell(night,1).board.units).toHaveLength(1);expect(buy(night,[3],'fixture-b').state.board.units).toHaveLength(3);
 expect(defenseTransaction(s,actions[1],catalog).state.board.units.map(u=>u.slot)).toEqual([3,2]);
 expect(defenseTransaction(s,{kind:'move',from:1,to:2},catalog).state).toBe(s);
});
test('board validation rejects corrupt slots, HP and costs',()=>{
 const s=buy(initial(),[1,2]).state;const u=s.board.units[0]!;
 expect(validDefenseBoard(s.board,1,catalog)).toBe(true);
 for(const patch of [{slot:2},{slot:13},{hp:101},{hp:-1},{paidCost:-1},{level:4},{type:'unknown'}]){
  expect(validDefenseBoard({...s.board,units:[{...u,...patch},s.board.units[1]!]},1,catalog)).toBe(false);
 }
 expect(validDefenseBoard({...s.board,sold:-1},1,catalog)).toBe(false);
});
