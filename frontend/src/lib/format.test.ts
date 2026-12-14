import { describe, expect, it } from 'vitest';
import { formatAddress, parseCoordinate } from './format';

describe('parseCoordinate', () => {
  it('treats empty text as no value and accepts comma decimals', () => {
    expect(parseCoordinate('', 90)).toEqual({ ok: true, value: null });
    expect(parseCoordinate('  ', 90)).toEqual({ ok: true, value: null });
    expect(parseCoordinate('45,4642', 90)).toEqual({ ok: true, value: 45.4642 });
    expect(parseCoordinate('-9.19', 180)).toEqual({ ok: true, value: -9.19 });
    expect(parseCoordinate(' +12 ', 180)).toEqual({ ok: true, value: 12 });
  });

  it('rejects text, out-of-range values and ambiguous separators', () => {
    expect(parseCoordinate('abc', 90)).toEqual({ ok: false });
    expect(parseCoordinate('45°', 90)).toEqual({ ok: false });
    expect(parseCoordinate('1,2,3', 90)).toEqual({ ok: false });
    expect(parseCoordinate('90,01', 90)).toEqual({ ok: false });
    expect(parseCoordinate('-180.5', 180)).toEqual({ ok: false });
    expect(parseCoordinate('180', 180)).toEqual({ ok: true, value: 180 });
  });
});

describe('formatAddress', () => {
  it('prints postal code, city and province', () => {
    expect(formatAddress({ address: 'Via Roma 1', postal_code: '20100', city: 'Milano', province: 'MI', country: 'Italia' })).toBe(
      'Via Roma 1, 20100 Milano (MI), Italia',
    );
    expect(formatAddress({ address: 'Via Roma 1', postal_code: null, city: 'Milano', country: null })).toBe('Via Roma 1, Milano');
  });
});
