import { describe, it, expect, beforeEach, vi } from 'vitest';
import { getDeviceId } from './deviceId';

describe('getDeviceId', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('gives the same id every time in one browser', () => {
    const first = getDeviceId();
    expect(first).toMatch(/^[A-Za-z0-9-]{8,64}$/);
    expect(getDeviceId()).toBe(first);
  });

  it('survives signing out, which clears the token', () => {
    const id = getDeviceId();
    localStorage.removeItem('token');
    expect(getDeviceId()).toBe(id);
  });

  it('sends nothing when the browser refuses storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(getDeviceId()).toBeNull();
  });
});
