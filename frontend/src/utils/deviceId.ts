// A random id kept in this browser and sent with every request. The server
// gives the free opening credits to the first account opened with it, so one
// person cannot collect them again by signing up with another address. It
// says nothing about who the person is, and signing out leaves it in place.
const KEY = 'cv_device_id';

function randomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
}

export function getDeviceId(): string | null {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = randomId();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return null; // storage blocked: the server treats the browser as new
  }
}
