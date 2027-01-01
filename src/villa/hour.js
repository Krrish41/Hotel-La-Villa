// The hour of the day at the villa, from 6 to 24. The visitor moves it, and every page follows.
import { useSyncExternalStore } from 'react';

export const FIRST_HOUR = 6;
export const LAST_HOUR = 24;
const MORNING = 9;
const KEY = 'villa-hour';

const listeners = new Set();
const isHour = (n) => n >= FIRST_HOUR && n <= LAST_HOUR;

function saved() {
  try {
    const value = Number(sessionStorage.getItem(KEY));
    return isHour(value) ? value : MORNING;
  } catch {
    return MORNING; // blocked storage
  }
}

let hour = saved();

// Which of three palettes the page wears. The pictures change without steps.
export const lightOf = (h) => (h < 17 ? 'day' : h < 19.25 ? 'evening' : 'night');

const paint = () => {
  document.documentElement.dataset.light = lightOf(hour);
};

export const getHour = () => hour;

export function setHour(next) {
  hour = Math.min(LAST_HOUR, Math.max(FIRST_HOUR, next));
  try {
    sessionStorage.setItem(KEY, String(hour));
  } catch {
    // The hour then lasts until the page is closed.
  }
  paint();
  listeners.forEach((tell) => tell());
}

export function onHour(tell) {
  listeners.add(tell);
  return () => listeners.delete(tell);
}

export const useHour = () => useSyncExternalStore(onHour, getHour);

// 18.5 as '18:30'
export const clock = (h) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;

// Value on a line through [hour, value] points
export function along(points, h) {
  if (h <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [h1, v1] = points[i];
    const [h0, v0] = points[i - 1];
    if (h <= h1) return v0 + ((v1 - v0) * (h - h0)) / (h1 - h0);
  }
  return points.at(-1)[1];
}

paint();
