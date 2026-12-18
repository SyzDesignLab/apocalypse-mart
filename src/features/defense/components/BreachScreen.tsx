import {constructionOf} from '../../../domain/construction';
import {gateMax} from '../../../config/construction';
import type {Run} from '../../../domain/session';
import {Voucher} from '../../../components/layout/Voucher';
import {useEffect,useState} from 'react';
import {StoreExterior} from './DeploymentArt';
import {BreachBalance,reducedBreachMotion} from './BreachBalance';
import './breachScreen.css';

// The presentation only reads the already committed result. Refreshing cannot
// reapply the restoration charge or change the gate or the player's inventory.
export function BreachScreen({run,onReport}:{run:Run;onReport:()=>void}){
 const result=run.battleResult!,gate=constructionOf(run);
 const [attacking,setAttacking]=useState(()=>!reducedBreachMotion());
 useEffect(()=>{
  if(!attacking)return;
  const timer=window.setTimeout(()=>setAttacking(false),2500);
  return()=>window.clearTimeout(timer);
 },[attacking]);
 if(attacking)return <section className="panel report-full breach-attack" data-testid="battle-result" aria-label="商店遭到攻擊">
  <div className="breach-attack-world" data-testid="breach-attack-world"><div className="breach-attack-sky"><span>DAY {result.day} ・夜間</span><strong>商店遭到攻擊</strong></div><div className="breach-intact-store"><StoreExterior/></div><div className="breach-attack-ground"/></div>
  <div className="breach-flash" data-testid="breach-flash" aria-hidden="true"/>
  <button type="button" className="action breach-skip" onClick={()=>setAttacking(false)}>略過動畫</button>
 </section>;
 return <section className="panel report-full breach-screen" data-testid="battle-result" aria-label="商店攻陷結算">
  <header className="report-header"><small>DEFENSE FAILED</small><h2>商店遭到攻陷</h2><p>DAY {result.day} ・防禦失敗{result.test?' · 測試戰報':''}</p></header>
  <div className="report-scroll breach-scroll">
   <svg className="breach-art" viewBox="0 0 320 159" aria-label="招牌熄滅、玻璃破裂及大門失守的商店">
    <rect width="320" height="159" fill="#29272a"/><circle cx="263" cy="30" r="17" fill="#9a6559" opacity=".45"/>
    <path d="M0 123h320v36H0Z" fill="#36312c"/><rect x="38" y="30" width="244" height="85" fill="#786e60" stroke="#4d433d" strokeWidth="2"/>
    <rect x="32" y="21" width="256" height="40" fill="#534b45" stroke="#63544c"/>
    <g transform="rotate(-5 160 41)"><rect x="72" y="28" width="176" height="25" rx="2" fill="#353b36" stroke="#79715e"/><text x="160" y="45" textAnchor="middle" fill="#9e927e" fontSize="16" fontWeight="bold">LAST MART</text></g>
    {[53,206].map(x=><g key={x}><rect x={x} y="73" width="62" height="32" fill="#303535" stroke="#635b50" strokeWidth="2"/><path d={`M${x} 73l24 17-10 15m10-15 28-11 10 26`} fill="none" stroke="#9a877a" strokeWidth="1.5"/></g>)}
    <rect x="138" y="68" width="44" height="47" fill="#222525"/><path d="M139 69l31 23-31 22Z" fill="#62685a" stroke="#484d43"/>
    <g fill="#8d8271" stroke="#51483e" strokeWidth="2"><path d="M27 136l56-18 25 12-57 17Z"/><path d="M206 139l53-22 33 11-55 18Z"/><path d="M108 145l13-15 22 8-10 14Z"/></g><path d="M40 126l61 13m111-10 67 12" stroke="#a58c70" strokeWidth="3"/>
   </svg>
   <p className="breach-copy">大門失守，殭屍突破了最後防線。</p>
   <p className="breach-player-copy">物資券直接噴掉三分之二拿去修店，好在工班給力，大門已經修到80%，明天還能撐。</p>
   <dl className="finance-rows breach-loss"><div><dt>戰前物資券</dt><dd data-testid="battle-before"><Voucher amount={result.beforeCash}/></dd></div><div><dt>店面修繕費</dt><dd className="finance-negative" data-testid="battle-restoration"><Voucher amount={-result.repairCost}/></dd></div></dl>
   <BreachBalance before={result.beforeCash} after={run.money}/>
   <div className="battle-recovered" data-testid="battle-recovered"><p>大門修繕完成：{gate.gateHp} / {gateMax(gate.gateLevel)}</p><progress value={gate.gateHp} max={gateMax(gate.gateLevel)} aria-label="修繕後大門耐久"/><p>庫存、設備及經營進度均已保留。</p></div>
  </div>
  <div className="report-actions"><button className="action primary" onClick={onReport}>查看完整戰報</button></div>
 </section>;
}
