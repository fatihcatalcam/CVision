import { describe, it, expect } from 'vitest';
import api from './api';
import { getDeviceId } from '../utils/deviceId';

describe('api client', () => {
  it('tells the server which browser the request came from', async () => {
    let seen: unknown;
    await api.get('/x', {
      adapter: async (config) => {
        seen = config.headers['X-Device-Id'];
        return { data: {}, status: 200, statusText: 'OK', headers: {}, config };
      },
    });
    expect(seen).toBe(getDeviceId());
    expect(seen).toBeTruthy();
  });
});
