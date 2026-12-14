// GDD V1.0: confirmed rules plus provisional DEV-02 balance.
export const gameConfig = {
  legacyChapterDays: 7, // V1–V9 validation only
  legacyBankruptcyDays: 3,
  bankruptcyDays: 7,
  initialMoney: 300, // provisional
  initialWarehouseCapacity: 10,
  warehouseCapacityPerLevel: 5,
  procurementPricePercent: 10, // provisional
  supplierMinStock: 3, // provisional
  supplierMaxStock: 8, // provisional
  firstDailyCustomers: 4, // provisional
  maxDailyCustomers: 10, // provisional
  legacyCheckoutTipPercent: 10, // validate historical receipts only
  checkoutTip: {exact:2,package:1,partial:0,mixed:0,reject:0}, // independent of product budget
  negotiationChance: {exact:100,package:90,partial:75,mixed:65}, // initial test balance
  checkoutCartLimit: 4, // greybox counter capacity; not warehouse limit
  currency: '物資券 ',
  phases: ['清晨', '白天', '黃昏', '夜晚', '深夜'],
} as const;
