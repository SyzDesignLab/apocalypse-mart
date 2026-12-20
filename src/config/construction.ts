// DEV-17 gate rules. Previous levels 1–3 and actual repair price stay unchanged.
export const constructionConfig={
 maxLevel:20,yardMaxLevel:7,gateHp:[100,160,240],
 gateUpgrade:[120,200],yardUpgrade:[150,250,400,650,1000,1600],repairPerPoint:2,
} as const;
export const gateMax=(level:number)=>level<=3?constructionConfig.gateHp[level-1]!:Math.round(240*1.15**(level-3));
export const gateReduction=(level:number)=>Math.min(60,Math.max(0,level-3)*4);
export const gateCents=(hp:number)=>Math.round(hp*100);
export const hasGatePrecision=(hp:unknown):hp is number=>typeof hp==='number'&&Number.isSafeInteger(gateCents(hp))&&hp===gateCents(hp)/100;
export const gateFloatingAmount=(hp:number)=>Math.max(.1,Math.round(hp*10)/10);
export const yardColumns=6;
export const yardRows=(level:number)=>level+1;
export const yardSlots=(level:number)=>yardColumns*yardRows(level);
export type BuildTarget='yard'|'gate';
export const upgradePrice=(target:BuildTarget,level:number):number|undefined=>{
 if(target==='yard')return constructionConfig.yardUpgrade[level-1];
 if(level<1||!Number.isInteger(level)||level>=constructionConfig.maxLevel)return undefined;
 return level<3?constructionConfig.gateUpgrade[level-1]:Math.round(30*1.2**(level-3))*10;
};
export const yardMaxLevel=constructionConfig.yardMaxLevel;
export const gateRestoredHp=(level:number)=>Math.floor(gateMax(level)*4/5);
