import { describe, expect, it } from 'vitest';
import { Ledger } from '../ledger/ledger';
import type { Account, Entry } from '../ledger/types';
import type { LoadedData } from '../store/repo';
import { advise } from './advisors';
import { ADVISOR_ART } from './art.generated';
import { ADVISOR_IDS, MOODS, accountMood, budgetsMood, goalsMood } from './mood';

const TODAY = '2026-11-22';
const acct = (key: string, kind: Account['kind'], extra: Partial<Account> = {}): Account => ({
  key, name: key, kind, asOfDate: '2026-01-01', ...extra,
});
const ACCOUNTS = new Map([
  ['cash', acct('cash', 'asset')],
  ['save', acct('save', 'asset', { category: 'savings' })],
  ['loan', acct('loan', 'liability')],
  ['food', acct('food', 'expense')],
  ['fun', acct('fun', 'expense')],
  ['eq', acct('eq', 'equity', { system: 'opening-equity' })],
]);
const entry = (date: string, debit: string, credit: string, rupees: number): Entry => ({
  date, note: 'x', kind: 'normal', reverses: null, correctionOf: null, source: 'manual-form',
  lines: [
    { account: debit, debitRupees: rupees, creditRupees: 0 },
    { account: credit, debitRupees: 0, creditRupees: rupees },
  ],
});

function data(opts: { entries?: Entry[]; budgets?: [string, number, string[]][]; goals?: [string, number, string | null][] }): LoadedData {
  const ledger = new Ledger(ACCOUNTS);
  (opts.entries ?? []).forEach((e, i) => ledger.load(`k${i}`, e));
  return {
    accounts: ACCOUNTS,
    ledger,
    budgets: new Map((opts.budgets ?? []).map(([n, limit, accounts], i) => [`b${i}`, { name: n, monthlyLimitRupees: limit, accounts }])),
    goals: new Map((opts.goals ?? []).map(([n, target, targetDate], i) => [`g${i}`, { name: n, targetRupees: target, targetDate, account: 'save' }])),
  };
}

describe('accountMood (Assets and Liabilities)', () => {
  it('follows the Net Worth State', () => {
    expect(accountMood('light', 1)).toBe('happy');
    expect(accountMood('twilight', 1)).toBe('curious');
    expect(accountMood('dark', 1)).toBe('angry');
  });
  it('is bored with no accounts, whatever the state', () => {
    for (const s of ['light', 'twilight', 'dark'] as const) expect(accountMood(s, 0)).toBe('bored');
  });
});

describe('goalsMood', () => {
  it('is bored with no Goals', () => expect(goalsMood([])).toBe('bored'));
  it('has its boundaries at 25% and 75%', () => {
    expect(goalsMood([0])).toBe('angry');
    expect(goalsMood([24])).toBe('angry');
    expect(goalsMood([25])).toBe('curious');
    expect(goalsMood([74])).toBe('curious');
    expect(goalsMood([75])).toBe('happy');
    expect(goalsMood([100])).toBe('happy');
    expect(goalsMood([150])).toBe('happy');
  });
  it('is decided by the worst Goal', () => {
    expect(goalsMood([100, 80, 24])).toBe('angry');
    expect(goalsMood([100, 60])).toBe('curious');
    expect(goalsMood([100, 75])).toBe('happy');
  });
});

describe('budgetsMood', () => {
  const b = (percent: number, entries = 3, over = percent > 100) => ({ percent, over, entries });
  it('is bored with no Budgets, or with no entries at all', () => {
    expect(budgetsMood([])).toBe('bored');
    expect(budgetsMood([b(0, 0), b(0, 0)])).toBe('bored');
  });
  it('is happy under 80% with entries', () => {
    expect(budgetsMood([b(0, 1)])).toBe('happy');
    expect(budgetsMood([b(79)])).toBe('happy');
  });
  it('is curious from 80% up to and including 100%', () => {
    expect(budgetsMood([b(80)])).toBe('curious');
    expect(budgetsMood([b(100)])).toBe('curious');
  });
  it('is angry over the limit', () => {
    expect(budgetsMood([b(101)])).toBe('angry');
  });
  it('is decided by the worst Budget', () => {
    expect(budgetsMood([b(10), b(85), b(150)])).toBe('angry');
    expect(budgetsMood([b(10), b(85)])).toBe('curious');
  });
  it('treats a Budget with no entries among others that have some as bored, unless something is worse', () => {
    expect(budgetsMood([b(10), b(0, 0)])).toBe('bored');
    expect(budgetsMood([b(85), b(0, 0)])).toBe('curious');
    expect(budgetsMood([b(150), b(0, 0)])).toBe('angry');
  });
});

describe('advise', () => {
  const open = [entry('2026-01-01', 'cash', 'eq', 100000), entry('2026-01-01', 'eq', 'loan', 30000)];
  it('Assets and Liabilities follow the Net Worth State and quote real figures', () => {
    const d = data({ entries: open });
    const a = advise('assets', d, 'light', TODAY);
    expect(a.mood).toBe('happy');
    expect(a.line).toContain('Net Worth is ₹70,000');
    expect(a.line).toContain('Assets of ₹1,00,000');
    const l = advise('liabilities', d, 'dark', TODAY);
    expect(l.mood).toBe('angry');
    expect(l.name).toBe('Bob Cratchit');
    expect(l.line).toContain('Liabilities of ₹30,000');
  });
  it('is bored on a tab with no accounts of its kind', () => {
    const noLoans = new Map([...ACCOUNTS].filter(([k]) => k !== 'loan'));
    const d = { ...data({}), accounts: noLoans };
    expect(advise('liabilities', d, 'light', TODAY).mood).toBe('bored');
    expect(advise('assets', d, 'light', TODAY).mood).toBe('happy');
  });
  it('Goals: the worst Goal decides, with its IST date', () => {
    const d = data({
      entries: [entry('2026-01-02', 'save', 'eq', 50000)],
      goals: [['Trip', 100000, '2027-03-05'], ['Fund', 60000, null]],
    });
    const g = advise('goals', d, 'light', TODAY);
    expect(g.mood).toBe('curious');
    expect(g.line).toContain('"Trip" is at 50%');
    expect(g.line).toContain('05/Mar/2027');
    expect(advise('goals', data({}), 'light', TODAY).mood).toBe('bored');
  });
  it('Budgets: needs entries this month (IST); last month does not count', () => {
    const budgets: [string, number, string[]][] = [['Food', 1000, ['food']]];
    expect(advise('budgets', data({ budgets }), 'light', TODAY).mood).toBe('bored');
    const old = data({ budgets, entries: [entry('2026-10-30', 'food', 'cash', 5000)] });
    expect(advise('budgets', old, 'light', TODAY).mood).toBe('bored');
    const ok = data({ budgets, entries: [entry('2026-11-02', 'food', 'cash', 500)] });
    expect(advise('budgets', ok, 'light', TODAY).mood).toBe('happy');
    const near = data({ budgets, entries: [entry('2026-11-02', 'food', 'cash', 900)] });
    expect(advise('budgets', near, 'light', TODAY).mood).toBe('curious');
    const over = data({ budgets, entries: [entry('2026-11-02', 'food', 'cash', 1200)] });
    const a = advise('budgets', over, 'light', TODAY);
    expect(a.mood).toBe('angry');
    expect(a.line).toContain('Over by ₹200');
    expect(a.line).toContain('01/Nov/2026');
  });
  it('Budgets: one Budget with no entries among others that have some is bored', () => {
    const d = data({
      budgets: [['Food', 1000, ['food']], ['Fun', 1000, ['fun']]],
      entries: [entry('2026-11-02', 'food', 'cash', 100)],
    });
    const a = advise('budgets', d, 'light', TODAY);
    expect(a.mood).toBe('bored');
    expect(a.line).toContain('"Fun" has no entries since 01/Nov/2026');
  });
});

describe('art', () => {
  it('has one 96x96 GIF per Advisor and mood, embedded as a data URI', () => {
    for (const id of ADVISOR_IDS)
      for (const m of MOODS) {
        const uri = ADVISOR_ART[id][m];
        expect(uri.startsWith('data:image/gif;base64,')).toBe(true);
        const bytes = Buffer.from(uri.split(',')[1], 'base64');
        expect(bytes.subarray(0, 6).toString('latin1')).toMatch(/^GIF8[79]a$/);
        expect([bytes.readUInt16LE(6), bytes.readUInt16LE(8)]).toEqual([96, 96]);
      }
  });
  it('keeps the added size modest', () => {
    const total = ADVISOR_IDS.flatMap((id) => MOODS.map((m) => ADVISOR_ART[id][m].length)).reduce((a, b) => a + b, 0);
    expect(total).toBeLessThan(250_000);
  });
});
