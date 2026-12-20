// DEV-11 initial tuning. All formulas use day only, never the player's assets.
export const nightBalance={
 baseHp:12,baseSpeed:.62,baseGateDamage:3,hpGrowth:.09,gateGrowth:.03,
 exponentialUntil:30,lateEnemyStep:10,lateStepDays:5,firstCount:15,dailyCount:5,
 towerGrowth:1.8,maxSlow:70,armorMachineResistance:.3,
 spawnStartMs:1500,spawnSpanMs:36000,waveGapMs:2500,corpseMs:800,
} as const;
export const dailyMultiplier=(day:number,growth:number)=>Math.pow(1+growth,Math.min(day,nightBalance.exponentialUntil)-1)*(1+Math.max(0,day-nightBalance.exponentialUntil)*growth);
export const dailyEnemyCount=(day:number)=>nightBalance.firstCount+nightBalance.dailyCount*(Math.min(day,30)-1)+nightBalance.lateEnemyStep*Math.floor(Math.max(0,day-30)/nightBalance.lateStepDays);
export const dailyWaveCount=(day:number)=>day===1?1:day<=4?2:day<=10?3:day<=20?4:5;

/** DEV-16 candidates. Preserve the original day-only wave schedule and model 2 values for active saves. */
export const combat16={
 hpGrowth:.03,gateGrowth:.02,
 weapon:{
  machine:{damage:2,damageGrowth:.20,intervalMs:400,frequencyGrowth:.08,minIntervalMs:100,pierceStep:.015,pierceMax:.30},
  mortar:{damage:25,damageGrowth:.20,intervalMs:3000,frequencyGrowth:.04,minIntervalMs:1200,radius:1.2,radiusGrowth:.03,radiusMax:2},
  shock:{damage:3,damageGrowth:.12,intervalMs:1500,frequencyGrowth:.06,minIntervalMs:500,slow:25,slowStep:1,slowMax:45,controlMs:2000,controlStepMs:50},
 },
 enemy:{
  walker:{hp:10,ballistic:0,blast:0,shock:0,control:0},
  runner:{hp:6,ballistic:0,blast:0,shock:0,control:.25},
  swarm:{hp:4,ballistic:0,blast:0,shock:0,control:0},
  brute:{hp:30,ballistic:.30,blast:.15,shock:0,control:0},
  giant:{hp:80,ballistic:.15,blast:.20,shock:.10,control:.30},
 },
} as const;

/** DEV-20 measured candidate for newly started nights. Saved enhanced nights
 * without a balance marker continue using the DEV-16 curve above. */
export const combat20={hpGrowth:.005,gateGrowth:.005} as const;
