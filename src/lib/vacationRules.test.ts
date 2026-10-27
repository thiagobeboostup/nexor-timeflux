import { describe, it, expect } from 'bun:test';
import { annualVacationTotal, vacationYear, vacationRemaining, exceedsAnnualVacationLimit } from './vacationRules';

describe('Annual vacation entitlements', () => {
  it('Marcos has eight total days in 2026, before approved usage', () => {
    expect(annualVacationTotal({ 2026: 8 }, 2026)).toBe(8);
    expect(vacationRemaining(8, 3)).toBe(5);
    expect(exceedsAnnualVacationLimit(8, 3, 6)).toBe(true);
    expect(exceedsAnnualVacationLimit(8, 3, 5)).toBe(false);
  });
  it('renews all annual entitlements to 22 on January 1 in Madrid', () => {
    const year = vacationYear(new Date('2026-12-31T23:00:00Z'));
    expect(year).toBe(2027);
    expect(annualVacationTotal({ 2026: 8 }, year)).toBe(22);
    expect(annualVacationTotal({ 2026: 13 }, year)).toBe(22);
  });
  it('keeps previous unused days separate from the new available balance', () => {
    const history = { 2026: 8 };
    expect(vacationRemaining(annualVacationTotal(history, 2026), 3)).toBe(5);
    expect(vacationRemaining(annualVacationTotal(history, 2027), 0)).toBe(22);
  });
});