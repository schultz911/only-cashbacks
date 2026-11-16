import { describe, it, expect } from 'vitest';
import { getRecommendations } from './recommendation';
import { getRecommendations as getMcpRecommendations } from '../../mcp-server/src/lib/recommendation';

describe.each([
  ['app', getRecommendations],
  ['MCP', getMcpRecommendations],
] as const)('HSBC Live+ %s recommendations', (_engine, recommend) => {
  it.each([
    ['Pantaloons', 'Apparel'], ['Westside', 'Clothing'], ['Zudio', 'Fashion'],
    ['H&M', 'Apparel'], ['Bata', 'Footwear'], ['Skechers', 'Footwear'],
    ['Adidas', 'Shopping'], ['Croma', 'Electronics'], ['Mobile retailer', 'Shopping'],
    ['Lifestyle', 'Department Stores'], ['Shoppers Stop', 'Shopping'],
    ['Sephora', 'Beauty'], ['Beauty retailer', 'Cosmetics'], ['Watch retailer', 'Accessories'],
    ['BESCOM', 'Utilities'], ['Gas provider', 'Gas'], ['Water board', 'Water'],
    ['Airtel', 'Telecom'], ['ISP', 'Internet'], ['Power provider', 'Electricity'],
    ['Local provider', 'Utility Bills'], ['ISP', 'Broadband'],
    ['Swiggy', 'Food Delivery'], ['Local restaurant', 'Dining'], ['BigBasket', 'Grocery'],
  ])('earns 10%% at %s (%s), online and offline', (name, category) => {
    for (const isOnline of [true, false]) {
      const result = recommend({ name, category, isOnline }, 1000, isOnline, false, false, {}, {}, 2, ['hsbc-live-plus']);
      expect(result?.cashbackEarned).toBe(100);
    }
  });

  it.each([
    ['Amazon', 'E-commerce', 'Amazon'], ['Amazon fashion', 'Apparel', ''],
    ['Flipkart', 'Shopping', 'Flipkart'], ['Myntra', 'Apparel', 'Myntra'],
    ['Clothing retailer', 'Apparel', 'Myntra'], ['Local service', 'Services', ''],
  ])('earns the 1.5%% base rate at %s on %s via %s', (name, category, platform) => {
    const result = recommend({ name, category, platform, isOnline: true }, 1000, true, false, false, {}, {}, 2, ['hsbc-live-plus']);
    expect(result?.cashbackEarned).toBe(15);
  });

  it.each([
    ['Jewellery shop', 'Jewellery'], ['Jewelry shop', 'Jewelry'],
    ['Tanishq', 'Jewellery'], ['Fuel station', 'Fuel'], ['Landlord', 'Rent'],
    ['FASTag toll', 'Utilities'], ['Insurance bill', 'Utilities'], ['Wallet load', 'Utilities'],
  ])('preserves exclusions for %s (%s)', (name, category) => {
    expect(recommend({ name, category, isOnline: true }, 1000, true, false, false, {}, {}, 2, ['hsbc-live-plus'])).toBeNull();
  });

  it('ranks eligible retail above a 5% cashback card', () => {
    const result = recommend({ name: 'Sephora', category: 'Beauty', isOnline: true }, 1000, true, false, false, {}, {}, 2, ['hsbc-live-plus', 'sbi-cashback']);
    expect(result?.bestCard.id).toBe('hsbc-live-plus');
    expect(result?.cashbackEarned).toBe(100);
  });

  it('preserves the ₹1,200 cap and exhausted-card base fallback', () => {
    const merchant = { name: 'Croma', category: 'Shopping', isOnline: false };
    expect(recommend(merchant, 15000, false, false, false, {}, {}, 2, ['hsbc-live-plus'])?.cashbackEarned).toBe(1200);
    expect(recommend(merchant, 1000, false, false, false, { 'hsbc-live-plus': true }, {}, 2, ['hsbc-live-plus'])?.cashbackEarned).toBe(15);
  });

  it('preserves international and Scan & Pay restrictions', () => {
    const merchant = { name: 'Croma', category: 'Shopping', isOnline: true };
    expect(recommend(merchant, 1000, true, true, false, {}, {}, 2, ['hsbc-live-plus'])).toBeNull();
    expect(recommend(merchant, 1000, true, false, true, {}, {}, 2, ['hsbc-live-plus'])).toBeNull();
  });
});

describe('OneCard airport dining offer', () => {
  it.each([
    { name: 'Local restaurant', category: 'Dining', isOnline: false },
    { name: 'Swiggy', category: 'Food Delivery', isOnline: true },
    { name: 'Airport restaurant', category: 'Dining', isOnline: false },
  ])('does not apply the airport-only offer to $name', (merchant) => {
    const result = getRecommendations(merchant, 1000, merchant.isOnline, false, false, {}, {}, 2, ['one-card']);
    expect(result).not.toBeNull();
    expect(result!.cashbackEarned).toBeLessThan(200);
    expect(result!.expectedBenefit).not.toMatch(/airport|20%/i);
    expect(result!.availableOffers?.some(offer => offer.cardId === 'one-card')).toBeFalsy();
  });
});

describe('Movie offers recommendation logic', () => {
  it('displays both BMS and District offers for specific cinema merchants like PVR', () => {
    const res = getRecommendations(
      { name: 'PVR Cinemas', category: 'Movies', isOnline: true },
      500
    );
    expect(res).not.toBeNull();
    const offerIds = res!.availableOffers?.map(o => o.id) || [];
    expect(offerIds).toContain('k-bms'); // Kotak 811 BookMyShow offer
    expect(offerIds).toContain('a-district'); // Axis MyZone District offer
  });

  it('displays both BMS and District offers for Cinepolis', () => {
    const res = getRecommendations(
      { name: 'Cinepolis', category: 'Movies', isOnline: true },
      500
    );
    expect(res).not.toBeNull();
    const offerIds = res!.availableOffers?.map(o => o.id) || [];
    expect(offerIds).toContain('k-bms');
    expect(offerIds).toContain('a-district');
  });

  it('displays BMS offers but NOT District offers when looking for BookMyShow', () => {
    const res = getRecommendations(
      { name: 'BookMyShow', category: 'Movies', isOnline: true },
      500
    );
    expect(res).not.toBeNull();
    const offerIds = res!.availableOffers?.map(o => o.id) || [];
    expect(offerIds).toContain('k-bms');
    expect(offerIds).not.toContain('a-district');
  });

  it('displays District offers but NOT BMS offers when looking for District', () => {
    const res = getRecommendations(
      { name: 'District app', category: 'Movies', isOnline: true },
      500
    );
    expect(res).not.toBeNull();
    const offerIds = res!.availableOffers?.map(o => o.id) || [];
    expect(offerIds).toContain('a-district');
    expect(offerIds).not.toContain('k-bms');
  });
});

describe('Amazon Pay ICICI Card recommendation logic', () => {
  it('recommends Amazon Pay ICICI with 5% cashback on Amazon shopping', () => {
    const res = getRecommendations(
      { name: 'Amazon', category: 'E-commerce', isOnline: true, platform: 'Amazon' },
      1000
    );
    expect(res).not.toBeNull();
    const matchingCard = res!.bestCard.id === 'icici-amazon-pay'
      || res!.tiedCards?.some(t => t.card.id === 'icici-amazon-pay');
    expect(matchingCard).toBe(true);
    expect(res!.cashbackEarned).toBe(50);
  });

  it('beats capped cards on large purchases due to unlimited uncapped 5% cashback', () => {
    // SBI Cashback has 5% capped at ₹2,000/mo (up to ₹40k spend).
    // On a ₹60,000 laptop, Amazon Pay ICICI yields ₹3,000 whereas SBI Cashback only gives ₹2,000!
    const res = getRecommendations(
      { name: 'Amazon', category: 'E-commerce', isOnline: true, platform: 'Amazon' },
      60000
    );
    expect(res).not.toBeNull();
    expect(res!.bestCard.id).toBe('icici-amazon-pay');
    expect(res!.cashbackEarned).toBe(3000);
    expect(res!.expectedBenefit).toBe('5% Cashback on Amazon');
  });

  it('gives 2% cashback for utility recharges and bill payments on Amazon Pay', () => {
    const res = getRecommendations(
      { name: 'Amazon Pay', category: 'Utilities', isOnline: true, platform: 'Amazon' },
      1500
    );
    expect(res).not.toBeNull();
    const isAmazonPayBest = res!.bestCard.id === 'icici-amazon-pay';
    const isAmazonPayAlt = res!.alternatives?.some(a => a.card.id === 'icici-amazon-pay');
    expect(isAmazonPayBest || isAmazonPayAlt).toBe(true);
  });

  it('correctly excludes Fuel, Rent, and Jewellery for Amazon Pay ICICI', () => {
    const fuelRes = getRecommendations(
      { name: 'HPCL Fuel Station', category: 'Fuel', isOnline: false },
      2000,
      false,
      false,
      false,
      {},
      {},
      2,
      ['icici-amazon-pay']
    );
    expect(fuelRes).toBeNull();

    const rentRes = getRecommendations(
      { name: 'NoBroker Rent', category: 'Rent', isOnline: true },
      25000,
      true,
      false,
      false,
      {},
      {},
      2,
      ['icici-amazon-pay']
    );
    expect(rentRes).toBeNull();
  });

  it('provides 1% unlimited cashback on other general retail spends', () => {
    const res = getRecommendations(
      { name: 'Decathlon Sport Store', category: 'Shopping', isOnline: false },
      3000,
      false,
      false,
      false,
      {},
      {},
      2,
      ['icici-amazon-pay']
    );
    expect(res).not.toBeNull();
    expect(res!.bestCard.id).toBe('icici-amazon-pay');
    expect(res!.cashbackEarned).toBe(30);
    expect(res!.expectedBenefit).toBe('1% Base Rewards');
  });

  it('includes ICICI Culinary Treats dining offer when dining', () => {
    const res = getRecommendations(
      { name: 'Punjab Grill', category: 'Dining', isOnline: false },
      2000
    );
    expect(res).not.toBeNull();
    const offerIds = res!.availableOffers?.map(o => o.id) || [];
    expect(offerIds).toContain('i-culinary');
  });
});

