// GDD V1.0: confirmed rules plus provisional DEV-02 balance.
export const gameConfig = {
  chapterDays: 7,
  bankruptcyDays: 3,
  initialMoney: 300, // provisional
  initialWarehouseCapacity: 10,
  warehouseCapacityPerLevel: 5,
  procurementPricePercent: 10, // provisional
  supplierMinStock: 3, // provisional
  supplierMaxStock: 8, // provisional
  firstDailyCustomers: 4, // provisional
  maxDailyCustomers: 10, // provisional
  legacyCheckoutTipPercent: 10, // validate historical receipts only; no new tips
  checkoutCartLimit: 4, // greybox counter capacity; not warehouse limit
  currency: '$', // provisional
  phases: ['清晨', '白天', '黃昏', '夜晚', '深夜'],
} as const;
