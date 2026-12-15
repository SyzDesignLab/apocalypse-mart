// DEV-07 provisional balance. Store level is the inventory level.
export const constructionConfig={
 maxLevel:3,storeHp:[100,160,240],gateHp:[100,160,240],
 storeUpgrade:[180,300],gateUpgrade:[120,200],yardUpgrade:[150,250],repairPerPoint:1,
} as const;
export const storeMax=(level:number)=>constructionConfig.storeHp[Math.min(3,Math.max(1,level))-1]!;
export const gateMax=(level:number)=>constructionConfig.gateHp[level-1]!;
export const yardColumns=6;
export const yardRows=(level:number)=>level+5;
export const yardSlots=(level:number)=>yardColumns*yardRows(level);
export type BuildTarget='yard'|'gate';
export const upgradePrice=(target:BuildTarget,level:number):number|undefined=>constructionConfig[target==='yard'?'yardUpgrade':'gateUpgrade'][level-1];
