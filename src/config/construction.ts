// DEV-07 provisional balance. Store level is the inventory level.
export const constructionConfig={
 maxLevel:3,storeHp:[100,160,240],gateHp:[100,160,240],
 storeUpgrade:[180,300],gateUpgrade:[120,200],yardUpgrade:[150,250],repairPerPoint:1,
} as const;
export const storeMax=(level:number)=>constructionConfig.storeHp[Math.min(3,Math.max(1,level))-1]!;
export const gateMax=(level:number)=>constructionConfig.gateHp[level-1]!;
export const yardSlots=(level:number)=>3*(level+2);
export type BuildTarget='store'|'yard'|'gate';
export const upgradePrice=(target:BuildTarget,level:number):number|undefined=>constructionConfig[target==='store'?'storeUpgrade':target==='yard'?'yardUpgrade':'gateUpgrade'][level-1];
