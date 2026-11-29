// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { todayIso } from '../dates/dates';
import { buildSample } from '../sample/sample';
import { CHAR_MS, ERASE_MS, GhostNote } from './GhostNote';
import { pickQuip, quips, REFRESH_MS, situation } from './quips';

describe('quips', () => {
  const today = todayIso();
  const neg = situation(buildSample('negative', today), today);
  const pos = situation(buildSample('positive', today), today);

  it('read the real situation', () => {
    expect(neg.state).toBe('dark');
    expect(pos.state).toBe('light');
    expect(neg.netWorth).toBeLessThan(0);
    expect(pos.goalsGoing.length + pos.goalsReached.length).toBe(2);
  });

  it('only say things that are true, with the real figures', () => {
    const n = quips(neg).join('\n');
    expect(n).toContain('-₹1,02,050');
    expect(n).not.toMatch(/jealous of your vault|in the black/);
    const p = quips(pos).join('\n');
    expect(p).toContain('₹8,90,401');
    expect(p).not.toMatch(/Lights out|in the red/);
    expect(p).toMatch(/Emergency fund/);
  });

  it('never repeat the previous line when another is available', () => {
    const lines = quips(pos);
    for (let i = 0; i < lines.length; i++) {
      const rng = () => i / lines.length;
      const first = pickQuip(pos, rng);
      expect(pickQuip(pos, rng, first)).not.toBe(first);
    }
  });

  it('refresh every 16 seconds', () => {
    expect(REFRESH_MS).toBe(16_000);
  });
});

describe('GhostNote', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const ink = (c: HTMLElement) => [...c.querySelectorAll('.ghost-note-ink .ink')].map((s) => s.textContent).join('');
  /** Advance the clock in small steps so each scheduled letter gets its turn. */
  const run = (ms: number, step = CHAR_MS) => {
    for (let t = 0; t < ms; t += step) act(() => vi.advanceTimersByTime(step));
  };
  const spoken = (c: HTMLElement) => c.querySelector('.ghost-note [aria-live]')!.textContent;

  it('a ghost writes the line letter by letter, rests, and starts a new line every 16 seconds', () => {
    const data = buildSample('positive', todayIso());
    const t0 = Date.now();
    const { container } = render(<GhostNote data={data} />);
    const phase = () => container.querySelector('.ghost-note')!.className;
    expect(ink(container)).toBe('');
    expect(container.querySelector('.ghost-scribe .quill')).not.toBeNull();

    run(CHAR_MS * 5);
    expect(ink(container).length).toBe(5);
    expect(spoken(container)).toBe(''); // screen readers hear it once, complete

    // Write until the line is finished (a long line takes about 5 s).
    for (let i = 0; i < 400 && !phase().includes('phase-shown'); i++) run(CHAR_MS);
    const first = ink(container);
    expect(first.length).toBeGreaterThan(20);
    expect(spoken(container)).toBe(first);
    expect(container.querySelector('.ghost-scribe.resting')).not.toBeNull();

    // It rests until just before the fade, which ends exactly 16 s after it started writing.
    run(REFRESH_MS - ERASE_MS - 500 - (Date.now() - t0), 100);
    expect(ink(container)).toBe(first);
    expect(phase()).toContain('phase-shown');
    run(500 + 100, 100);
    expect(phase()).toContain('phase-erasing');
    run(ERASE_MS, 100);
    expect(phase()).toContain('phase-writing'); // the next line starts at 16 s
    expect(Date.now() - t0).toBeGreaterThanOrEqual(REFRESH_MS);
    expect(Date.now() - t0).toBeLessThan(REFRESH_MS + 300);

    // And the one after that, 16 s later again.
    const second = Date.now();
    for (let i = 0; i < 400 && !phase().includes('phase-shown'); i++) run(CHAR_MS);
    expect(ink(container)).not.toBe(first);
    for (let i = 0; i < 400 && !phase().includes('phase-writing'); i++) run(100, 100);
    expect(Date.now() - second).toBeGreaterThanOrEqual(REFRESH_MS - 200);
    expect(Date.now() - second).toBeLessThan(REFRESH_MS + 300);
  });

  it('rewrites at once when the Net Worth State changes', () => {
    const today = todayIso();
    const { container, rerender } = render(<GhostNote data={buildSample('positive', today)} />);
    run(CHAR_MS * 400);
    expect(container.querySelector('.ghost-note')!.getAttribute('data-state')).toBe('light');
    rerender(<GhostNote data={buildSample('negative', today)} />);
    expect(container.querySelector('.ghost-note')!.getAttribute('data-state')).toBe('dark');
    expect(ink(container)).toBe(''); // started again from the first letter
    const note = () => container.querySelector('.ghost-note')!.className;
    for (let i = 0; i < 400 && !note().includes('phase-shown'); i++) run(CHAR_MS);
    expect(quips(situation(buildSample('negative', today), today))).toContain(ink(container));
  });
});
