// DEV-02 provisional greybox balancing; not final product design.
export const categories = ['飲品', '罐頭', '乾糧', '醫療', '生活用品'] as const;
export type Category = typeof categories[number];
export type Product = { id: string; name: string; category: Category; baseCost: number; baseSale: number; purpose: string; traits: readonly string[] };
export const products: readonly Product[] = [
  { id: 'water', name: '瓶裝水', category: '飲品', baseCost: 10, baseSale: 16, purpose: '補充水分', traits: ['解渴'] },
  { id: 'tea', name: '罐裝茶', category: '飲品', baseCost: 12, baseSale: 19, purpose: '補充水分', traits: ['解渴'] },
  { id: 'juice', name: '果汁', category: '飲品', baseCost: 15, baseSale: 23, purpose: '補充水分', traits: ['甜味'] },
  { id: 'beans', name: '豆類罐頭', category: '罐頭', baseCost: 14, baseSale: 22, purpose: '充飢', traits: ['即食'] },
  { id: 'fish', name: '魚肉罐頭', category: '罐頭', baseCost: 20, baseSale: 30, purpose: '充飢', traits: ['即食'] },
  { id: 'crackers', name: '餅乾', category: '乾糧', baseCost: 10, baseSale: 16, purpose: '充飢', traits: ['即食'] },
  { id: 'noodles', name: '泡麵', category: '乾糧', baseCost: 13, baseSale: 21, purpose: '充飢', traits: ['可沖泡'] },
  { id: 'ration', name: '能量棒', category: '乾糧', baseCost: 16, baseSale: 24, purpose: '充飢', traits: ['即食'] },
  { id: 'bandage', name: '繃帶', category: '醫療', baseCost: 18, baseSale: 28, purpose: '傷口照護', traits: ['醫療'] },
  { id: 'antiseptic', name: '消毒液', category: '醫療', baseCost: 22, baseSale: 34, purpose: '清潔傷口', traits: ['醫療'] },
  { id: 'soap', name: '肥皂', category: '生活用品', baseCost: 12, baseSale: 19, purpose: '清潔', traits: ['衛生'] },
  { id: 'tissue', name: '衛生紙', category: '生活用品', baseCost: 11, baseSale: 18, purpose: '日常使用', traits: ['衛生'] },
];
export const productById = (id: string) => products.find(p => p.id === id);
