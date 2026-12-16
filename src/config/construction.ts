// DEV-07 provisional balance. Store level is the inventory level.
export const constructionConfig={
 maxLevel:3,yardMaxLevel:7,gateHp:[100,160,240],
 gateUpgrade:[120,200],yardUpgrade:[150,250,400,650,1000,1600],repairPerPoint:1,
} as const;
export const gateMax=(level:number)=>constructionConfig.gateHp[level-1]!;
export const yardColumns=6;
export const yardRows=(level:number)=>level+1;
export const yardSlots=(level:number)=>yardColumns*yardRows(level);
export type BuildTarget='yard'|'gate';
export const upgradePrice=(target:BuildTarget,level:number):number|undefined=>constructionConfig[target==='yard'?'yardUpgrade':'gateUpgrade'][level-1];
export const yardMaxLevel=constructionConfig.yardMaxLevel;
export const gateRestoredHp=(level:number)=>Math.floor(gateMax(level)*4/5);
