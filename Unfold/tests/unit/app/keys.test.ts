import { describe, expect, it } from 'vitest';
import { keyAction } from '../../../src/app/keys';

describe('the key map', () => {
  it('moves the mark with the four arrow keys', () => {
    expect(keyAction({ key: 'ArrowLeft' })).toEqual({ type: 'move', direction: 'left' });
    expect(keyAction({ key: 'ArrowRight' })).toEqual({ type: 'move', direction: 'right' });
    expect(keyAction({ key: 'ArrowUp' })).toEqual({ type: 'move', direction: 'up' });
    expect(keyAction({ key: 'ArrowDown' })).toEqual({ type: 'move', direction: 'down' });
  });

  it('keeps moving while an arrow is held', () => {
    expect(keyAction({ key: 'ArrowRight', repeat: true })).toEqual({ type: 'move', direction: 'right' });
  });

  it('cuts or rejoins with Enter and with Space', () => {
    expect(keyAction({ key: 'Enter' })).toEqual({ type: 'tap' });
    expect(keyAction({ key: ' ' })).toEqual({ type: 'tap' });
    expect(keyAction({ key: 'Spacebar' })).toEqual({ type: 'tap' });
  });

  it('acts once when Enter or Space is held', () => {
    expect(keyAction({ key: 'Enter', repeat: true })).toBeNull();
    expect(keyAction({ key: ' ', repeat: true })).toBeNull();
  });

  it('puts the mark away with Escape', () => {
    expect(keyAction({ key: 'Escape' })).toEqual({ type: 'clear' });
  });

  it('leaves every other key to the browser', () => {
    for (const key of ['Tab', 'a', 'A', 'Home', 'PageDown', 'F5', 'Shift', '+', 'toString', 'constructor', '']) {
      expect(keyAction({ key })).toBeNull();
    }
  });

  it('leaves a key with Ctrl, Alt or the command key to the browser', () => {
    expect(keyAction({ key: 'ArrowLeft', altKey: true })).toBeNull();
    expect(keyAction({ key: 'ArrowRight', metaKey: true })).toBeNull();
    expect(keyAction({ key: 'Enter', ctrlKey: true })).toBeNull();
    expect(keyAction({ key: ' ', ctrlKey: true })).toBeNull();
    expect(keyAction({ key: 'Escape', altKey: true })).toBeNull();
  });
});
