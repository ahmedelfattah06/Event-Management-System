import { describe, expect, it } from 'vitest';
import { clockFromMs, mapsLink, shortCountdown } from './format';

describe('clockFromMs', () => {
  it('formats a hold countdown as mm:ss', () => {
    expect(clockFromMs(0)).toBe('00:00');
    expect(clockFromMs(65_000)).toBe('01:05');
    expect(clockFromMs(599_000)).toBe('09:59');
  });

  it('adds hours when the countdown is longer than an hour', () => {
    expect(clockFromMs(3_661_000)).toBe('1:01:01');
  });

  it('never goes negative', () => {
    expect(clockFromMs(-5_000)).toBe('00:00');
  });
});

describe('shortCountdown', () => {
  it('switches from minutes to hours to days', () => {
    expect(shortCountdown(5 * 60_000)).toBe('5m');
    expect(shortCountdown(2 * 3_600_000 + 15 * 60_000)).toBe('2h 15m');
    expect(shortCountdown(3 * 86_400_000 + 4 * 3_600_000)).toBe('3d 4h');
  });
});

describe('mapsLink', () => {
  it('encodes the venue for Google Maps', () => {
    expect(mapsLink('Cairo Opera House, Zamalek')).toBe(
      'https://www.google.com/maps/search/?api=1&query=Cairo%20Opera%20House%2C%20Zamalek',
    );
  });
});
