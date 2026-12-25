// The run of the day: one run for everybody, made from the UTC date. Pure, so that it can be tested without a browser.
import { type Grade, type RunState } from '../contracts';
import { newMeta, parseRun } from '../core/meta';
import { BOARDS_PER_RUN, newRun } from '../core/run';
import { dictOf, type Lang } from './i18n';

/** 'lost': the board that emptied the tank */
export type Mark = Grade | 'lost';

/** a day is written 2026-12-25, always in UTC */
export interface DailyRun {
  day: string;
  state: RunState;
  marks: Mark[];
}
export interface DailyBest {
  day: string;
  step: number;
  marks: Mark[];
}
export interface DailySave {
  v: 1;
  /** the unfinished one */
  run: DailyRun | null;
  best: DailyBest | null;
}

const MARKS: readonly Mark[] = ['perfect', 'great', 'good', 'rough', 'lost'];
const STARS: Readonly<Record<Mark, number>> = { perfect: 3, great: 2, good: 1, rough: 0, lost: 0 };
/** plain characters that every phone and chat can show */
const SIGNS: Readonly<Record<Mark, string>> = { perfect: '★', great: '●', good: '○', rough: '·', lost: '×' };

export const dayOf = (now: Date): string => now.toISOString().slice(0, 10);
/** 2026-12-25 gives 20261225: readable, and out of reach of the ordinary six-digit runs */
export const seedOf = (day: string): number => Number(day.replaceAll('-', ''));

/** Nothing from the workshop, depth 0, and no lessons: the same boards and doors for everyone. */
export function startDaily(day: string): DailyRun {
  return { day, state: newRun({ ...newMeta(), bestStep: BOARDS_PER_RUN }, seedOf(day), 0), marks: [] };
}

export const starsOf = (marks: readonly Mark[]): number => marks.reduce((sum, m) => sum + STARS[m], 0);

/** the better of two results of the day; a later day replaces an earlier one */
export function better(old: DailyBest | null, now: DailyBest): DailyBest {
  if (!old || old.day < now.day) return now;
  if (old.day > now.day) return old;
  if (old.step !== now.step) return old.step > now.step ? old : now;
  return starsOf(old.marks) >= starsOf(now.marks) ? old : now;
}

export const dayText = (day: string, lang: Lang): string =>
  new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));

export function shareText(o: DailyBest, lang: Lang, link: string): string {
  const d = dictOf(lang).daily;
  const signs = o.marks.map((m) => SIGNS[m]).join('').replace(/(.{4})(?=.)/g, '$1 ');
  return [`Soapway: ${dayText(o.day, lang)}`, `${d.boards(o.step, BOARDS_PER_RUN)}, ${d.stars(starsOf(o.marks))}`, signs, link].filter(Boolean).join('\n');
}

/** the page itself, without anything that was added to its address */
export function plainLink(href: string): string {
  const url = new URL(href);
  return `${url.protocol}//${url.host}${url.pathname}`;
}

// ---------------------------------------------------------------- reading it back

const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x));
const readMarks = (x: unknown): Mark[] | null =>
  Array.isArray(x) && x.length <= BOARDS_PER_RUN && x.every((m) => MARKS.includes(m as Mark)) ? (x as Mark[]) : null;

export function parseDaily(json: string | null): DailySave {
  const save: DailySave = { v: 1, run: null, best: null };
  let raw: unknown;
  try {
    raw = JSON.parse(json ?? 'null');
  } catch {
    return save;
  }
  if (typeof raw !== 'object' || raw === null || (raw as { v?: unknown }).v !== 1) return save;
  const { run, best } = raw as { run?: Partial<DailyRun> | null; best?: Partial<DailyBest> | null };
  if (run && isDay(run.day)) {
    const state = parseRun(JSON.stringify(run.state ?? null));
    const marks = readMarks(run.marks);
    const going = state && state.phase !== 'won' && state.phase !== 'lost' && state.seed === seedOf(run.day);
    if (going && marks && marks.length === state.step) save.run = { day: run.day, state, marks };
  }
  if (best && isDay(best.day)) {
    const marks = readMarks(best.marks);
    const step = best.step;
    if (marks && typeof step === 'number' && Number.isInteger(step) && step >= 0 && step <= marks.length) save.best = { day: best.day, step, marks };
  }
  return save;
}
