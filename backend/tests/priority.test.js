import { addDays, calculatePriority, daysUntil } from '../src/services/orderService.js';

const NOW = new Date('2026-12-14T02:00:00.000Z');
const dueIn = (days) => addDays('2026-12-14', days);

describe('daysUntil', () => {
  it('counts whole Kuala Lumpur calendar days, not UTC hours', () => {
    expect(daysUntil('2026-12-14', NOW)).toBe(0);
    expect(daysUntil('2026-12-15', NOW)).toBe(1);
    expect(daysUntil('2026-12-12', NOW)).toBe(-2);
  });

  it('rolls the business date over at Kuala Lumpur midnight', () => {
    const justAfterMidnight = new Date('2026-12-13T16:30:00.000Z');
    expect(daysUntil('2026-12-14', justAfterMidnight)).toBe(0);
  });
});

describe('calculatePriority', () => {
  it.each([
    ['overdue by 5 days', -5, 60, 'High'],
    ['due today', 0, 60, 'High'],
    ['due in 2 days', 2, 60, 'High'],
    ['due in 3 days', 3, 56, 'High'],
    ['due in 17 days', 17, 1, 'Normal'],
    ['due in 30 days', 30, 1, 'Normal'],
  ])('clamps urgency for an order %s', (_label, days, score, tier) => {
    const result = calculatePriority(1, dueIn(days), NOW);
    expect(result.days).toBe(days);
    expect(result.score).toBe(score);
    expect(result.tier).toBe(tier);
    expect(result.urgent).toBe(days <= 2);
    expect(result.overdue).toBe(days < 0);
  });

  it.each([
    [1, 0],
    [12, 0],
    [13, 1],
    [1000, 40],
    [5000, 40],
  ])('scales volume for quantity %i to %i', (quantity, expectedVolume) => {
    const result = calculatePriority(quantity, dueIn(10), NOW);
    const urgency = 60 - 4 * (10 - 2);
    expect(result.score).toBe(Math.max(1, Math.min(100, urgency + expectedVolume)));
  });

  it.each([
    [6, 1, 44, 'Normal'],
    [6, 25, 45, 'High'],
    [2, 350, 74, 'High'],
    [2, 375, 75, 'Critical'],
  ])('maps a score of %i to the %s tier', (days, quantity, score, tier) => {
    const result = calculatePriority(quantity, dueIn(days), NOW);
    expect(result.score).toBe(score);
    expect(result.tier).toBe(tier);
  });

  it('never returns a score below 1 or above 100', () => {
    expect(calculatePriority(1, dueIn(365), NOW).score).toBe(1);
    expect(calculatePriority(1_000_000, dueIn(0), NOW).score).toBe(100);
  });

  it('addDays crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
});
