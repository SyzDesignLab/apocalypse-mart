export function StoreGreybox({level}:{level:number}) {
 return <section className="scene" aria-label="商店畫面占位">
 <p className="eyebrow">GREYBOX / 商店 Lv.{level}</p>
 <div className="shelves" aria-hidden="true">{Array.from({length:Math.min(5,level+2)},(_,i)=><span key={i}/>)}</div>
 <div className="counter" aria-hidden="true">收銀台占位</div>
 <p>商店升級外觀示意｜非正式美術</p>
 </section>;
}
