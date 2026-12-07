import { describe, expect, it } from 'vitest';
import { PHOTO_SIZE, squareCrop, toSquareJpeg } from './photo';

describe('squareCrop', () => {
  it('takes the middle of a landscape photo', () => {
    expect(squareCrop(1200, 800)).toEqual({ sx: 200, sy: 0, side: 800 });
  });

  it('takes the top-middle of a portrait photo, where the face usually is', () => {
    expect(squareCrop(800, 1200)).toEqual({ sx: 0, sy: 100, side: 800 });
  });

  it('keeps a square photo whole', () => {
    expect(squareCrop(500, 500)).toEqual({ sx: 0, sy: 0, side: 500 });
  });

  it('makes a 480 px square', () => {
    expect(PHOTO_SIZE).toBe(480);
  });
});

describe('toSquareJpeg', () => {
  it('refuses a file that is not a picture', async () => {
    const file = new File(['hello'], 'cv.txt', { type: 'text/plain' });
    await expect(toSquareJpeg(file)).rejects.toThrow('unreadable');
  });

  it('refuses a picture too large to be a photo', async () => {
    const file = new File([new Uint8Array(21 * 1024 * 1024)], 'huge.jpg', { type: 'image/jpeg' });
    await expect(toSquareJpeg(file)).rejects.toThrow('unreadable');
  });
});
