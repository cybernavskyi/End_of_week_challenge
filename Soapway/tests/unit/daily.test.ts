import { describe, expect, it } from 'vitest';
import { type RunState } from '../../src/contracts';
import { better, dayOf, parseDaily, plainLink, seedOf, shareText, startDaily, type DailyBest, type DailySave, type Mark } from '../../src/app/daily';
import { newMeta } from '../../src/core/meta';
import { chooseDoor, finishBoard, leave, newRun, next, takeCharm } from '../../src/core/run';

/** plays a whole run by a fixed habit and writes down everything the player was offered */
function diary(start: RunState): string[] {
  const seen: string[] = [];
  let run = start;
  for (let i = 0; i < 100 && run.phase !== 'won' && run.phase !== 'lost'; i++) {
    seen.push(JSON.stringify([run.phase, run.step, run.door, run.doors, run.offer, run.shop, run.tank]));
    if (run.phase === 'board') run = finishBoard(run, { length: 10, best: 10, pearlsJoined: 0 });
    else if (run.phase === 'result') run = next(run);
    else if (run.phase === 'charm') run = takeCharm(run, 0);
    else if (run.phase === 'doors') run = chooseDoor(run, run.doors.length - 1);
    else run = leave(run);
  }
  expect(run.phase).toBe('won');
  return seen;
}

describe('the run of a day', () => {
  it('is the same run for the same date and another one for the next', () => {
    expect(diary(startDaily('2026-12-25').state)).toEqual(diary(startDaily('2026-12-25').state));
    expect(diary(startDaily('2026-12-25').state)).not.toEqual(diary(startDaily('2026-12-26').state));
  });

  it('leaves out lessons, depths and everything bought', () => {
    const { state, marks } = startDaily('2026-12-25');
    const plain = newRun({ ...newMeta(), bestStep: 12 }, 1, 0);
    expect(marks).toEqual([]);
    expect(state.phase).toBe('board');
    expect(state.door?.spec?.lesson).toBeUndefined();
    expect(state).toMatchObject({ seed: 20261225, depth: 0, step: 0, charms: [], pearls: 0, freePops: 0, doorCount: 2, tank: plain.tank, tankMax: plain.tankMax });
  });

  it('takes its date from UTC and changes it at midnight there', () => {
    expect(dayOf(new Date('2026-12-25T23:59:59.999Z'))).toBe('2026-12-25');
    expect(dayOf(new Date('2026-12-26T00:00:00Z'))).toBe('2026-12-26');
    expect(dayOf(new Date('2026-12-26T01:30:00+02:00'))).toBe('2026-12-25');
    expect(dayOf(new Date('2026-12-31T20:00:00-05:00'))).toBe('2027-01-01');
    expect(seedOf('2027-01-01')).toBe(20270101);
  });
});

describe('the best of the day', () => {
  const a: DailyBest = { day: '2026-12-25', step: 2, marks: ['perfect', 'good', 'lost'] };
  it('goes by boards, then stars', () => {
    expect(better(null, a)).toBe(a);
    const further: DailyBest = { ...a, step: 3, marks: ['rough', 'rough', 'rough', 'lost'] };
    expect(better(a, further)).toBe(further);
    expect(better(further, a)).toBe(further);
    const finer: DailyBest = { ...a, marks: ['perfect', 'great', 'lost'] };
    expect(better(a, finer)).toBe(finer);
    expect(better(finer, a)).toBe(finer);
  });
  it('starts again with a new day, and a run finished after midnight does not replace the new day', () => {
    const tomorrow: DailyBest = { day: '2026-12-26', step: 0, marks: ['lost'] };
    expect(better(a, tomorrow)).toBe(tomorrow);
    expect(better(tomorrow, a)).toBe(tomorrow);
  });
});

describe('the text to copy', () => {
  const won: Mark[] = ['perfect', 'perfect', 'great', 'perfect', 'perfect', 'good', 'rough', 'great', 'perfect', 'perfect', 'perfect', 'great'];
  const link = 'https://example.org/soapway/';
  it('is right in English', () => {
    expect(shareText({ day: '2026-12-25', step: 12, marks: won }, 'en', link)).toBe('Soapway: December 25, 2026\n12 of 12 boards, 28 stars\n★★●★ ★○·● ★★★●\nhttps://example.org/soapway/');
  });
  it('is right in Russian and Ukrainian, plurals included', () => {
    const ru = shareText({ day: '2026-12-25', step: 4, marks: ['perfect', 'perfect', 'perfect', 'great', 'lost'] }, 'ru', link).split('\n');
    expect(ru[0]).toContain('25 декабря 2026');
    expect(ru.slice(1)).toEqual(['Поля: 4 из 12, 11 звёзд', '★★★● ×', link]);
    const uk = shareText({ day: '2026-12-25', step: 1, marks: ['great', 'lost'] }, 'uk', link).split('\n');
    expect(uk[0]).toContain('25 грудня 2026');
    expect(uk.slice(1)).toEqual(['Поля: 1 з 12, 2 зірки', '●×', link]);
    expect(shareText({ day: '2026-12-25', step: 1, marks: ['good', 'lost'] }, 'ru', link)).toContain('1 звезда');
  });
  it('leaves an empty row out when nothing was finished', () => {
    expect(shareText({ day: '2026-12-25', step: 0, marks: [] }, 'en', link).split('\n')).toEqual(['Soapway: December 25, 2026', '0 of 12 boards, 0 stars', link]);
  });
  it('links to the page only, without what was added to the address', () => {
    expect(plainLink('https://user:pw@example.org/soapway/?utm=me#seed=5')).toBe('https://example.org/soapway/');
    expect(plainLink('http://127.0.0.1:5350/')).toBe('http://127.0.0.1:5350/');
  });
});

describe('the save', () => {
  const day = '2026-12-25';
  const begun = startDaily(day);
  const after = finishBoard(begun.state, { length: 10, best: 10, pearlsJoined: 0 });
  const save: DailySave = { v: 1, run: { day, state: after, marks: ['perfect'] }, best: { day, step: 3, marks: ['good', 'good', 'good', 'lost'] } };

  it('comes back as it was, and plays on to the same doors', () => {
    const back = parseDaily(JSON.stringify(save));
    expect(back.best).toEqual(save.best);
    expect(back.run?.marks).toEqual(['perfect']);
    expect(diary(back.run!.state)).toEqual(diary(after));
  });
  it('turns anything broken into an empty one', () => {
    const empty = { v: 1, run: null, best: null };
    for (const bad of [null, '', '{', '7', '[]', '{"v":2}', '{"v":1,"run":5,"best":"x"}']) expect(parseDaily(bad)).toEqual(empty);
    expect(parseDaily(JSON.stringify({ ...save, run: { ...save.run, marks: [] } })).run).toBeNull();
    expect(parseDaily(JSON.stringify({ ...save, run: { ...save.run, day: '2026-12-24' } })).run).toBeNull();
    expect(parseDaily(JSON.stringify({ ...save, best: { day: 'soon', step: 1, marks: ['good'] } })).best).toBeNull();
    expect(parseDaily(JSON.stringify({ ...save, best: { day, step: 9, marks: ['good'] } })).best).toBeNull();
  });
});
