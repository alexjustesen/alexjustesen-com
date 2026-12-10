export interface FundingGoal {
  id: string;
  label: string;
  target: number;
}

export interface FundingCampaign {
  event: {
    name: string;
    dates: string;
    location: string;
    url: string;
  };
  /** Running total raised across all goals, in whole US dollars. */
  raised: number;
  /** Date the running total was last updated (YYYY-MM-DD). */
  updated: string;
  sponsorUrl: string;
  /** Linear pace from $0 on `start` to the full target on `deadline` (YYYY-MM-DD). */
  pace: {
    start: string;
    deadline: string;
  };
  /** Goals are funded in array order. */
  goals: FundingGoal[];
}

export interface FundingPace {
  /** Amount expected by the `asOf` date, in whole dollars. */
  expected: number;
  /** Expected amount as a whole percentage of the target, rounded down. */
  percent: number;
  /** Raised minus expected; positive when ahead of pace. */
  difference: number;
  status: 'ahead' | 'on-pace' | 'behind';
}

export interface AllocatedGoal extends FundingGoal {
  raised: number;
  percent: number;
  funded: boolean;
}

export interface FundingSummary {
  goals: AllocatedGoal[];
  raised: number;
  target: number;
  percent: number;
  funded: boolean;
}

/** Whole-number percentage, rounded down so nothing reads 100% until it is fully funded. */
export function percentOf(raised: number, target: number): number {
  return Math.min(100, Math.max(0, Math.floor((raised / target) * 100)));
}

/** Distributes a running total across goals in order, filling each before the next. */
export function allocateFunding(raised: number, goals: readonly FundingGoal[]): FundingSummary {
  if (!Number.isFinite(raised)) {
    throw new Error(`Invalid funding total: ${raised}`);
  }

  for (const goal of goals) {
    if (!Number.isFinite(goal.target) || goal.target <= 0) {
      throw new Error(`Invalid target for funding goal "${goal.id}": ${goal.target}`);
    }
  }

  const total = Math.max(0, raised);
  let remaining = total;

  const allocated = goals.map((goal): AllocatedGoal => {
    const goalRaised = Math.min(remaining, goal.target);
    remaining -= goalRaised;

    return {
      ...goal,
      raised: goalRaised,
      percent: percentOf(goalRaised, goal.target),
      funded: goalRaised >= goal.target,
    };
  });

  const target = goals.reduce((sum, goal) => sum + goal.target, 0);

  return {
    goals: allocated,
    raised: total,
    target,
    percent: target > 0 ? percentOf(total, target) : 0,
    funded: target > 0 && total >= target,
  };
}

/** Parses a `YYYY-MM-DD` date as midnight UTC, throwing on malformed or impossible dates. */
export function parseDate(value: string): Date {
  const date = new Date(`${value}T00:00:00Z`);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error(`Invalid date (expected YYYY-MM-DD): ${value}`);
  }

  return date;
}

/** Compares the amount raised against a linear pace between two dates. */
export function calculatePace(options: {
  raised: number;
  target: number;
  start: string;
  deadline: string;
  asOf: string;
}): FundingPace {
  const start = parseDate(options.start).getTime();
  const deadline = parseDate(options.deadline).getTime();
  const asOf = parseDate(options.asOf).getTime();

  if (deadline <= start) {
    throw new Error(`Pace deadline ${options.deadline} must be after start ${options.start}`);
  }

  const elapsed = Math.min(1, Math.max(0, (asOf - start) / (deadline - start)));
  const expected = Math.round(options.target * elapsed);
  const difference = Math.max(0, options.raised) - expected;

  return {
    expected,
    percent: percentOf(expected, options.target),
    difference,
    status: difference > 0 ? 'ahead' : difference < 0 ? 'behind' : 'on-pace',
  };
}

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatUsd(amount: number): string {
  return usd.format(amount);
}

const clampPercent = (percent: number) => Math.min(100, Math.max(0, percent));

/**
 * Terminal-style progress bar, e.g. `[######------]`. An optional marker percentage
 * replaces one segment with `|`, e.g. to show the expected pace.
 */
export function progressBar(percent: number, width = 20, markerPercent?: number): string {
  const filled = Math.floor((clampPercent(percent) / 100) * width);
  const segments = [...'#'.repeat(filled), ...'-'.repeat(width - filled)];

  if (markerPercent !== undefined) {
    const index = Math.min(width - 1, Math.floor((clampPercent(markerPercent) / 100) * width));
    segments[index] = '|';
  }

  return `[${segments.join('')}]`;
}
