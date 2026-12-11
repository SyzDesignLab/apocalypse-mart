// GDD V1.0: confirmed rules plus provisional DEV-02 balance.
export const gameConfig = {
  chapterDays: 7,
  initialMoney: 300, // provisional
  initialWarehouseCapacity: 10,
  warehouseCapacityPerLevel: 5,
  procurementPricePercent: 10, // provisional
  supplierMinStock: 3, // provisional
  supplierMaxStock: 8, // provisional
  currency: '$', // provisional
  phases: ['清晨', '白天', '黃昏', '夜晚', '深夜'],
} as const;
