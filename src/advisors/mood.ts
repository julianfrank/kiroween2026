import type { NetWorthState } from '../theme/theme';

/** The four faces every Advisor has. */
export type Mood = 'angry' | 'curious' | 'happy' | 'bored';
export type AdvisorId = 'assets' | 'liabilities' | 'goals' | 'budgets';
export const MOODS: readonly Mood[] = ['angry', 'curious', 'happy', 'bored'];
export const ADVISOR_IDS: readonly AdvisorId[] = ['assets', 'liabilities', 'goals', 'budgets'];

/** Goal progress below this (whole percent) makes the Advisor angry. */
export const GOAL_ANGRY_BELOW = 25;
/** Goal progress at or above this (whole percent) makes the Advisor happy. */
export const GOAL_HAPPY_AT = 75;
/** Budget use at or above this share of the limit (and not over it) makes the Advisor curious. */
export const BUDGET_NEAR_AT = 80;

/**
 * Assets and Liabilities: the Advisor follows the Net Worth State (Light happy, Twilight curious, Dark angry).
 * It is bored when the tab has no accounts of its kind.
 */
export function accountMood(state: NetWorthState, accountCount: number): Mood {
  if (accountCount <= 0) return 'bored';
  return state === 'light' ? 'happy' : state === 'twilight' ? 'curious' : 'angry';
}

/**
 * Goals: the worst single Goal decides. Below 25% is angry, 25% to under 75% is curious, 75% or more
 * is happy (being near the Goal is good). No Goals is bored. Percents are the whole numbers shown to the user.
 */
export function goalsMood(percents: readonly number[]): Mood {
  if (percents.length === 0) return 'bored';
  const worst = Math.min(...percents);
  if (worst < GOAL_ANGRY_BELOW) return 'angry';
  if (worst < GOAL_HAPPY_AT) return 'curious';
  return 'happy';
}

export interface BudgetFacts {
  /** Whole percent of the monthly limit used. */
  percent: number;
  over: boolean;
  /** Entries this calendar month (IST) that touch the Budget's accounts. */
  entries: number;
}

/**
 * Budgets need entries to mean anything. The worst single Budget decides, in this order:
 * - no Budgets, or no entries at all in the month: bored;
 * - any Budget over its limit: angry;
 * - any Budget at 80% to 100% of its limit: curious;
 * - any Budget with no entries while the others have some (nothing was logged for it): bored,
 *   because "no entries" is bad and must stop the Advisor from being happy, but it is not as bad as overspending;
 * - otherwise (every Budget under 80% and has entries): happy.
 */
export function budgetsMood(budgets: readonly BudgetFacts[]): Mood {
  if (budgets.length === 0 || budgets.every((b) => b.entries === 0)) return 'bored';
  if (budgets.some((b) => b.over)) return 'angry';
  if (budgets.some((b) => b.percent >= BUDGET_NEAR_AT)) return 'curious';
  if (budgets.some((b) => b.entries === 0)) return 'bored';
  return 'happy';
}
