// localStorage, or memory for the visit when storage is refused.
import { type Meta, type RunState } from '../contracts';
import { parseMeta, parseRun } from '../core/meta';
import { parseDaily, type DailySave } from './daily';
import { browserLang, isLang, type Lang } from './i18n';

const memory = new Map<string, string>();

function read(key: string): string | null {
  try {
    const value = localStorage.getItem(key);
    if (value !== null) return value;
  } catch {
    // storage is blocked: fall through
  }
  return memory.get(key) ?? null;
}

function write(key: string, value: string | null): void {
  if (value === null) memory.delete(key);
  else memory.set(key, value);
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // blocked or full: the visit goes on from memory
  }
}

/** one-time explanations already given */
export type Lesson = 'ring' | 'thorn' | 'pearl';

export interface Settings {
  lang: Lang;
  sound: boolean;
  /** null follows the system */
  calm: boolean | null;
  depth: number;
  seen: Lesson[];
}

export function loadSettings(): Settings {
  const base: Settings = { lang: browserLang(), sound: true, calm: null, depth: 0, seen: [] };
  try {
    const raw: unknown = JSON.parse(read('soapway.settings') ?? 'null');
    if (typeof raw !== 'object' || raw === null) return base;
    const s = raw as Record<string, unknown>;
    if (isLang(s.lang)) base.lang = s.lang;
    if (typeof s.sound === 'boolean') base.sound = s.sound;
    if (typeof s.calm === 'boolean') base.calm = s.calm;
    if (typeof s.depth === 'number' && Number.isInteger(s.depth) && s.depth >= 0) base.depth = s.depth;
    if (Array.isArray(s.seen)) base.seen = s.seen.filter((x): x is Lesson => x === 'ring' || x === 'thorn' || x === 'pearl');
  } catch {
    // unreadable: defaults
  }
  return base;
}

export const saveSettings = (s: Settings): void => write('soapway.settings', JSON.stringify(s));
export const loadMeta = (): Meta => parseMeta(read('soapway.meta'));
export const saveMeta = (m: Meta): void => write('soapway.meta', JSON.stringify(m));
export const loadDaily = (): DailySave => parseDaily(read('soapway.daily'));
export const saveDaily = (d: DailySave): void => write('soapway.daily', JSON.stringify(d));
export const loadRun = (): RunState | null => parseRun(read('soapway.run'));
export const saveRun = (r: RunState | null): void => write('soapway.run', r ? JSON.stringify(r) : null);
