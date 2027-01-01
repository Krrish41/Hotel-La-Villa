// The hour of the day at the villa, from 7 to 24. The visitor moves it, and every page follows.
import { useSyncExternalStore } from 'react';

export const FIRST_HOUR = 7;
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

// The four times with a name, and the hour each one stands for
export const TIMES = [['Morning', 9], ['Noon', 12], ['Evening', 18], ['Night', 22]];
export const timeOf = (h) => (h < 11 ? 'Morning' : { day: 'Noon', evening: 'Evening', night: 'Night' }[lightOf(h)]);

// Where on the way across the sky the sun or the moon stands at which hour, from 0 to 1. The named times are equally far apart.
const WAY = [[FIRST_HOUR, 0], [9, 0.08], [12, 0.36], [18, 0.64], [22, 0.92], [LAST_HOUR, 1]];
export const placeOf = (h) => along(WAY, h);
export const hourAt = (place) => Math.round(along(WAY.map(([h, p]) => [p, h]), place) * 60) / 60;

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
export function clock(h) {
  const minutes = Math.round(h * 60);
  return [Math.floor(minutes / 60) % 24, minutes % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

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
