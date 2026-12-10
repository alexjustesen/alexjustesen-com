import { describe, expect, it } from 'vitest';
import {
  allocateFunding,
  calculatePace,
  formatUsd,
  parseDate,
  percentOf,
  progressBar,
} from '../src/lib/funding';
import type { FundingGoal } from '../src/lib/funding';

const goals: FundingGoal[] = [
  { id: 'ticket', label: 'Ticket', target: 600 },
  { id: 'hotel', label: 'Hotel', target: 1200 },
  { id: 'flight', label: 'Flight', target: 500 },
];

const raisedByGoal = (raised: number) =>
  allocateFunding(raised, goals).goals.map(({ raised, percent }) => [raised, percent]);

describe('allocateFunding', () => {
  it('shows every goal empty when nothing is raised', () => {
    const summary = allocateFunding(0, goals);

    expect(raisedByGoal(0)).toEqual([[0, 0], [0, 0], [0, 0]]);
    expect(summary).toMatchObject({ raised: 0, target: 2300, percent: 0, funded: false });
  });

  it('partially funds the first goal', () => {
    const summary = allocateFunding(380, goals);

    expect(raisedByGoal(380)).toEqual([[380, 63], [0, 0], [0, 0]]);
    expect(summary).toMatchObject({ raised: 380, percent: 16, funded: false });
    expect(summary.goals[0].funded).toBe(false);
  });

  it('fully funds a goal without starting the next', () => {
    const summary = allocateFunding(600, goals);

    expect(raisedByGoal(600)).toEqual([[600, 100], [0, 0], [0, 0]]);
    expect(summary.goals.map((goal) => goal.funded)).toEqual([true, false, false]);
  });

  it('spills the remainder into the next goal', () => {
    expect(raisedByGoal(700)).toEqual([[600, 100], [100, 8], [0, 0]]);
  });

  it('marks the campaign funded at the total target', () => {
    const summary = allocateFunding(2300, goals);

    expect(summary.goals.every((goal) => goal.funded)).toBe(true);
    expect(summary).toMatchObject({ raised: 2300, percent: 100, funded: true });
  });

  it('caps goals and percentages when over-funded but reports the actual total', () => {
    const summary = allocateFunding(2500, goals);

    expect(raisedByGoal(2500)).toEqual([[600, 100], [1200, 100], [500, 100]]);
    expect(summary).toMatchObject({ raised: 2500, percent: 100, funded: true });
  });

  it('treats a negative total as zero', () => {
    expect(allocateFunding(-50, goals)).toMatchObject({ raised: 0, percent: 0 });
    expect(raisedByGoal(-50)).toEqual([[0, 0], [0, 0], [0, 0]]);
  });

  it('rejects invalid totals and targets', () => {
    expect(() => allocateFunding(Number.NaN, goals)).toThrow('Invalid funding total');
    expect(() => allocateFunding(100, [{ id: 'bad', label: 'Bad', target: 0 }])).toThrow(
      'Invalid target for funding goal "bad"',
    );
  });
});

describe('percentOf', () => {
  it('rounds down so a goal never reads 100% early', () => {
    expect(percentOf(599, 600)).toBe(99);
    expect(percentOf(2299, 2300)).toBe(99);
  });
});

describe('formatUsd', () => {
  it('formats whole US dollars', () => {
    expect(formatUsd(0)).toBe('$0');
    expect(formatUsd(380)).toBe('$380');
    expect(formatUsd(1200)).toBe('$1,200');
  });
});

describe('progressBar', () => {
  it('renders filled and empty segments at a fixed width', () => {
    expect(progressBar(0, 10)).toBe('[----------]');
    expect(progressBar(63, 10)).toBe('[######----]');
    expect(progressBar(100, 10)).toBe('[##########]');
  });

  it('only fills completely at 100%', () => {
    expect(progressBar(99, 20)).toBe(`[${'#'.repeat(19)}-]`);
  });

  it('clamps out-of-range percentages', () => {
    expect(progressBar(-10, 4)).toBe('[----]');
    expect(progressBar(150, 4)).toBe('[####]');
  });

  it('draws a marker over empty or filled segments', () => {
    expect(progressBar(0, 10, 50)).toBe('[-----|----]');
    expect(progressBar(80, 10, 50)).toBe('[#####|##--]');
  });

  it('keeps the marker inside the bar at the edges', () => {
    expect(progressBar(0, 10, 0)).toBe('[|---------]');
    expect(progressBar(0, 10, 100)).toBe('[---------|]');
    expect(progressBar(0, 10, 150)).toBe('[---------|]');
  });
});

describe('calculatePace', () => {
  const pace = { target: 2300, start: '2026-11-01', deadline: '2027-09-01' };

  it('expects nothing at the start date', () => {
    expect(calculatePace({ ...pace, raised: 0, asOf: '2026-11-01' })).toEqual({
      expected: 0,
      percent: 0,
      difference: 0,
      status: 'on-pace',
    });
  });

  it('reports being ahead of a linear pace', () => {
    // 30 of 304 days elapsed: 2300 * 30 / 304 ≈ 227.
    expect(calculatePace({ ...pace, raised: 380, asOf: '2026-12-01' })).toEqual({
      expected: 227,
      percent: 9,
      difference: 153,
      status: 'ahead',
    });
  });

  it('reports being behind a linear pace', () => {
    expect(calculatePace({ ...pace, raised: 100, asOf: '2026-12-01' })).toMatchObject({
      difference: -127,
      status: 'behind',
    });
  });

  it('expects the full target on or after the deadline', () => {
    expect(calculatePace({ ...pace, raised: 2000, asOf: '2027-10-01' })).toMatchObject({
      expected: 2300,
      percent: 100,
      difference: -300,
    });
  });

  it('expects nothing before the start date', () => {
    expect(calculatePace({ ...pace, raised: 50, asOf: '2026-10-01' })).toMatchObject({
      expected: 0,
      status: 'ahead',
    });
  });

  it('rejects a deadline that is not after the start', () => {
    expect(() =>
      calculatePace({ ...pace, raised: 0, deadline: '2026-11-01', asOf: '2026-11-01' }),
    ).toThrow('must be after start');
  });
});

describe('parseDate', () => {
  it('parses YYYY-MM-DD as midnight UTC', () => {
    expect(parseDate('2026-12-01').toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('rejects malformed or impossible dates', () => {
    expect(() => parseDate('12/01/2026')).toThrow('Invalid date');
    expect(() => parseDate('2027-02-30')).toThrow('Invalid date');
  });
});
