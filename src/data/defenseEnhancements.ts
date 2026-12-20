import type {DefenseEnhancement,EnhancementCategory,DefenseStats,SpecialEffects} from '../domain/defense';
import {enhancedBattle as b} from '../config/combatEnhancements';
type Row=readonly [id:string,category:EnhancementCategory,name:string,description:string,effect:Partial<SpecialEffects>,bonus?:Partial<DefenseStats>];
const make=(rows:readonly Row[]):DefenseEnhancement[]=>rows.map(([id,category,name,description,effect,bonus])=>({id,category,name,description,effect,bonus:bonus??{}}));
const shared=make([
 ['power-percent','performance','輸出強化','傷害 +20%',{damage:b.common.damage}],
 ['quick-cycle','performance','快速循環','攻擊頻率 +20%',{},{frequencyPercent:b.common.frequency}],
 ['critical','mechanism','暴擊','20% 機率造成 150% 傷害',{critical:b.common.crit}],
 ['giant-slayer','mechanism','巨型獵手','對巨型殭屍傷害 +30%',{giant:b.common.giant}],
 ['resistance-pierce','mechanism','破抗','忽略對應抗性的 50%',{penetration:b.common.penetration}],
 ['execute','mechanism','收尾','敵人低於 20% 耐久時傷害 +40%',{execute:b.common.execute}],
]);
export const machineSpecials=[...shared,...make([
 ['machine-pierce','mechanism','貫穿彈','額外穿透 2 名敵人，傷害逐次減半',{pierce:b.machine.pierceHits}],
 ['machine-split','mechanism','分裂彈','額外命中 1 名敵人，造成 30% 傷害',{split:b.machine.split}],
 ['machine-burn','element','燃燒彈','點燃主目標 3 秒，每秒造成基礎 DPS 的 10%',{burn:1}],
 ['machine-feed','performance','高速供彈','攻擊頻率 +25%',{},{frequencyPercent:b.machine.frequency}],
 ['machine-focus','mechanism','集中火力','連續命中同一敵人，傷害逐步增加，最高 +30%',{focus:b.machine.focusCap}],
])];
export const mortarSpecials=[...shared,...make([
 ['mortar-radius','performance','擴散爆炸','爆炸半徑 +15%',{radius:b.mortar.radius}],
 ['mortar-power','performance','強力爆炸','爆炸傷害 +25%',{damage:b.mortar.damage}],
 ['mortar-burn','element','燃燒迫擊','爆炸主範圍附加 3 秒燃燒',{burn:1}],
 ['mortar-echo','mechanism','二次爆炸','20% 機率在附近未命中目標引發 50% 傷害的爆炸',{echo:b.mortar.echoChance}],
])]; // Existing "range" identifier already provides approved +1 tile.
export const shockSpecials=[...shared,...make([
 ['shock-chain','mechanism','連鎖電擊','額外連鎖 2 名敵人，傷害逐次乘 60%',{chain:b.shock.chainHits}],
 ['shock-power','performance','高壓電擊','電擊傷害 +25%',{damage:b.shock.damage}],
 ['shock-slow','mechanism','強化緩速','移動緩速 +10 個百分點，強控有冷卻',{},{slowPercent:b.shock.slow}],
 ['shock-suppress','mechanism','電流抑制','攻速削弱 +10 個百分點',{},{attackSlowPercent:b.shock.attackSlow}],
 ['shock-vulnerable','element','感電','其他設備對此目標造成的傷害 +10%，不疊加',{shock:b.shock.amplify}],
 ['shock-duration','mechanism','延時控制','控制持續時間 +25%',{duration:b.shock.duration}],
])];
export const extendEnhancements=(legacy:readonly DefenseEnhancement[],choices:readonly DefenseEnhancement[],reuseRange=false)=>[
 ...legacy.map(e=>({...e,offer:reuseRange&&e.id==='range',archived:true})),...choices,
];
