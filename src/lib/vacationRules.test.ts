/// <reference types="node" />
import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { annualVacationTotal, vacationYear, vacationRemaining, exceedsAnnualVacationLimit } from './vacationRules';

describe('Annual vacation entitlements', () => {
  it('Marcos has eight total days in 2026, before approved usage', () => {
    assert.equal(annualVacationTotal({ 2026: 8 }, 2026), 8);
    assert.equal(vacationRemaining(8, 3), 5);
    assert.equal(exceedsAnnualVacationLimit(8, 3, 6), true);
    assert.equal(exceedsAnnualVacationLimit(8, 3, 5), false);
  });
  it('renews all annual entitlements to 22 on January 1 in Madrid', () => {
    const year = vacationYear(new Date('2026-12-31T23:00:00Z'));
    assert.equal(year, 2027);
    assert.equal(annualVacationTotal({ 2026: 8 }, year), 22);
    assert.equal(annualVacationTotal({ 2026: 13 }, year), 22);
  });
  it('keeps previous unused days separate from the new available balance', () => {
    const history = { 2026: 8 };
    assert.equal(vacationRemaining(annualVacationTotal(history, 2026), 3), 5);
    assert.equal(vacationRemaining(annualVacationTotal(history, 2027), 0), 22);
  });
});