// DEV-19 candidate values; DEV-20 validates joint combat / economy balance.
export const enhancedBattle={
 damageBonusCap:1,critChanceCap:.5,critMultiplierCap:2,penetrationCap:.8,secondaryLimit:2,
 slowBaseCap:45,slowCap:70,strongMs:2000,strongRecoveryMs:3000,attackSlowCap:40,
 shockAmplifyCap:.1,burnMs:3000,burnTickMs:500,burnDps:.1,
 common:{damage:.2,frequency:20,crit:.2,critMultiplier:1.5,giant:.3,penetration:.5,execute:.4,executeHp:.2},
 machine:{pierceHits:2,pierceDecay:.5,split:.3,frequency:25,focusStep:.1,focusCap:.3},
 mortar:{radius:.15,damage:.25,echoChance:.2,echoDamage:.5,range:1},
 shock:{chainHits:2,chainDecay:.6,damage:.25,slow:10,attackSlow:10,amplify:.1,duration:.25},
} as const;
