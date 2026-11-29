import { formatDate, monthRange } from '../dates/dates';
import { formatRupees } from '../money/money';
import type { LoadedData } from '../store/repo';
import { budgetProgress, goalProgress } from '../targets/progress';
import type { NetWorthState } from '../theme/theme';
import { accountMood, budgetsMood, goalsMood, type AdvisorId, type BudgetFacts, type Mood } from './mood';

export interface Advice {
  id: AdvisorId;
  /** Generic name shown in the UI. */
  name: string;
  mood: Mood;
  /** One short line with real figures from the user's data. */
  line: string;
}

export const ADVISOR_NAMES: Record<AdvisorId, string> = {
  assets: 'Asset Goblin',
  liabilities: 'Bob Cratchit',
  goals: 'Goal Gardener',
  budgets: 'Budget Cricket',
};

const quote = (s: string) => `"${s}"`;

/** Totals as of today, worked out the same way as the theme in AppShell. */
function totals(data: LoadedData, today: string) {
  const accounts = [...data.accounts.values()];
  const sum = (kind: 'asset' | 'liability') =>
    accounts.filter((a) => a.kind === kind).reduce((s, a) => s + data.ledger.balance(a.key, today), 0);
  const assets = sum('asset');
  const liabilities = sum('liability');
  return { assets, liabilities, netWorth: assets - liabilities };
}

function accountAdvice(id: 'assets' | 'liabilities', data: LoadedData, state: NetWorthState, today: string): Advice {
  const kind = id === 'assets' ? 'asset' : 'liability';
  const count = [...data.accounts.values()].filter((a) => a.kind === kind && !a.system).length;
  const mood = accountMood(state, count);
  const { assets, liabilities, netWorth } = totals(data, today);
  const nw = `Net Worth is ${formatRupees(netWorth)}`;
  let line: string;
  if (id === 'assets') {
    line = {
      bored: 'No Asset accounts yet. Tell me what you own and I will count it twice.',
      happy: `${nw}, with Assets of ${formatRupees(assets)}. The vault gleams!`,
      curious: `${nw}, close to zero against Assets of ${formatRupees(assets)}. What lurks in the dark?`,
      angry: `${nw}. Liabilities of ${formatRupees(liabilities)} are eating your Assets of ${formatRupees(assets)}!`,
    }[mood];
  } else {
    line = {
      bored: 'No Liability accounts on the books. My quill has nothing to scratch.',
      happy: `Liabilities of ${formatRupees(liabilities)} against Assets of ${formatRupees(assets)}. ${nw}. A cheerful ledger, sir.`,
      curious: `Liabilities of ${formatRupees(liabilities)} nearly match Assets of ${formatRupees(assets)}. ${nw}. Shall we look closer?`,
      angry: `Liabilities of ${formatRupees(liabilities)} are above Assets of ${formatRupees(assets)}. ${nw}. Scrooge would shudder!`,
    }[mood];
  }
  return { id, name: ADVISOR_NAMES[id], mood, line };
}

function goalsAdvice(data: LoadedData, today: string): Advice {
  const rows = [...data.goals.values()].map((goal) => ({ goal, p: goalProgress(goal, data.ledger, today) }));
  const mood = goalsMood(rows.map((r) => r.p.percent));
  const worst = rows.reduce<(typeof rows)[number] | null>((w, r) => (w === null || r.p.percent < w.p.percent ? r : w), null);
  let line = 'No Goals planted yet. Give me a seed and I will grow it.';
  if (worst) {
    const { goal, p } = worst;
    const by = goal.targetDate ? `, due ${formatDate(goal.targetDate)}` : '';
    const figures = `${quote(goal.name)} is at ${p.percent}%: ${formatRupees(p.saved)} of ${formatRupees(p.target)}${by}.`;
    line = {
      angry: `${figures} The pumpkin patch is bare!`,
      curious: `${figures} Growing, but the harvest is far.`,
      happy: `${figures} Nearly ripe for harvest!`,
      bored: figures,
    }[mood];
  }
  return { id: 'goals', name: ADVISOR_NAMES.goals, mood, line };
}

function budgetsAdvice(data: LoadedData, today: string): Advice {
  const { from, to } = monthRange(today);
  const since = formatDate(from);
  const rows = [...data.budgets.values()].map((budget) => {
    const p = budgetProgress(budget, data.ledger, today);
    let entries = 0;
    for (const e of data.ledger.entries.values()) {
      if (e.date < from || e.date > to) continue;
      if (e.lines.some((l) => budget.accounts.includes(l.account))) entries++;
    }
    const facts: BudgetFacts = { percent: p.percent, over: p.over, entries };
    return { budget, p, facts };
  });
  const mood = budgetsMood(rows.map((r) => r.facts));
  let line: string;
  if (rows.length === 0) {
    line = 'No Budgets yet. Set a limit and I will chirp when you near it.';
  } else if (rows.every((r) => r.facts.entries === 0)) {
    line = `No entries since ${since}, so I cannot judge a thing. Log some spending!`;
  } else if (mood === 'bored') {
    const quiet = rows.find((r) => r.facts.entries === 0)!;
    line = `${quote(quiet.budget.name)} has no entries since ${since}. Nothing logged, nothing known.`;
  } else {
    const worst = rows.reduce((w, r) => (r.p.percent > w.p.percent ? r : w));
    const { budget, p } = worst;
    const figures = `${quote(budget.name)} has used ${formatRupees(p.spent)} of ${formatRupees(p.limit)} (${p.percent}%) since ${since}.`;
    line = {
      angry: `${figures} Over by ${formatRupees(-p.remaining)}!`,
      curious: `${figures} ${formatRupees(p.remaining)} left. Mind your step.`,
      happy: `${figures} ${formatRupees(p.remaining)} left. Splendid!`,
      bored: figures,
    }[mood];
  }
  return { id: 'budgets', name: ADVISOR_NAMES.budgets, mood, line };
}

/** What the Advisor of one tab looks like and says today (`today` is the IST date). */
export function advise(id: AdvisorId, data: LoadedData, state: NetWorthState, today: string): Advice {
  switch (id) {
    case 'assets':
    case 'liabilities':
      return accountAdvice(id, data, state, today);
    case 'goals':
      return goalsAdvice(data, today);
    case 'budgets':
      return budgetsAdvice(data, today);
  }
}
