import { readFile } from 'node:fs/promises';
import { expect, test as base } from '@playwright/test';
import { addDays, formatDate } from '../../backend/dates.js';
import { DEMO_ADMIN } from '../../backend/config.js';

const API = process.env.VITE_API_URL;
const inDays = (days) => formatDate(addDays(new Date(), days));
const uniqueName = (text) => `${text} ${Date.now()}${Math.floor(Math.random() * 1000)}`;

// Every test fails if the page writes an error to the console, except for the answers a test provokes.
const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !/status of 4\d\d/.test(message.text())) errors.push(message.text());
    });
    await use(page);
    expect(errors).toEqual([]);
  },
});

async function book(page, { name, slug = 'double-bed', from = 10, nights = 2, extras = [] }) {
  await page.goto(`#/rooms/${slug}?checkIn=${inDays(from)}&checkOut=${inDays(from + nights)}`);
  for (const extra of extras) await page.getByLabel(extra).check();
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email').fill('guest@example.com');
  await page.getByLabel('Phone number').fill('+91 00000 00000');
  await page.getByRole('button', { name: /^Book for/ }).click();
}

async function logIn(page) {
  await page.goto('#/login');
  await page.getByLabel('Email').fill(DEMO_ADMIN.email);
  await page.getByLabel('Password').fill(DEMO_ADMIN.password);
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: /^Today/ })).toBeVisible();
}

test('a guest picks dates, books a room, and the manager changes and deletes the booking', async ({ page, context }) => {
  const name = uniqueName('Asha Pillai');
  await page.goto('');
  await page.getByLabel('Check-in').fill(inDays(10));
  await page.getByLabel('Check-out').fill(inDays(12));
  await page.getByRole('button', { name: 'Show free rooms' }).click();
  await expect(page.getByText('₹10,000 for 2 nights')).toBeVisible();
  await page.getByRole('link', { name: 'Book Double Bed' }).click();
  await expect(page.getByRole('button', { name: 'Book for ₹10,000' })).toBeVisible();

  await book(page, { name, extras: ['Spa', 'Breakfast'] });
  await expect(page.getByRole('heading', { name: 'Your room is booked' })).toBeVisible();
  await expect(page.getByText('₹12,400')).toBeVisible();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: /^Copy: booking number/ }).click();
  await expect(page.getByRole('button', { name: /^Copied/ })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^\d+$/);

  await logIn(page);
  await page.getByRole('link', { name: 'Bookings' }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('1 booking, newest first')).toBeVisible();

  await page.getByRole('button', { name: `Edit booking of ${name}` }).click();
  await page.getByRole('dialog').getByLabel('Check-out').fill(inDays(13));
  await page.getByRole('button', { name: 'Save booking' }).click();
  await expect(page.getByRole('cell', { name: '₹17,400' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('cell', { name: '₹17,400' })).toBeVisible();

  await page.getByRole('button', { name: `Delete booking of ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete booking' }).click();
  await expect(page.getByText('No booking matches these filters.')).toBeVisible();
});

test('a room booked for tonight lights one more window in the manager’s house', async ({ page }) => {
  await logIn(page);
  const lit = page.locator('.house .lit');
  await expect(lit.first()).toBeVisible();
  const before = await lit.count();
  await expect(page.getByRole('heading', { name: `${before} of 100 rooms are taken tonight` })).toBeVisible();
  await book(page, { name: uniqueName('Late Guest'), slug: 'single-bed', from: 0, nights: 1 });
  await expect(page.getByRole('heading', { name: 'Your room is booked' })).toBeVisible();
  await page.goto('#/dashboard');
  await expect(page.getByRole('heading', { name: `${before + 1} of 100 rooms are taken tonight` })).toBeVisible();
  await expect(lit).toHaveCount(before + 1);
});

test('the night on the start page is switched on and off with the keyboard', async ({ page }) => {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion });
    await page.goto('');
    await page.reload();
    await page.getByRole('button', { name: 'Let it be night' }).press('Enter');
    const day = page.getByRole('button', { name: 'Back to day' });
    await expect(day).toHaveAttribute('aria-pressed', 'true');
    await day.press('Enter');
    await expect(page.getByRole('button', { name: 'Let it be night' })).toBeFocused();
  }
});

test('scrolling leads through the gate, and with reduced motion the villa stands still', async ({ page }) => {
  await page.goto('');
  const courtyard = page.getByText('100 rooms around a courtyard');
  await expect(courtyard).toBeHidden();
  await page.evaluate(() => window.scrollTo(0, innerHeight * 1.65));
  await expect(courtyard).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.evaluate(() => window.scrollTo(0, innerHeight * 1.65));
  await expect(page.getByRole('heading', { name: 'Single Bed' })).toBeVisible();
  await expect(courtyard).toBeHidden();
});

test('the menu of a small screen opens, leads to a page and closes', async ({ page }, { project }) => {
  test.skip(project.name !== 'phone', 'The pages are always in view on a computer.');
  await page.goto('');
  await expect(page.getByRole('link', { name: 'Feedback' })).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('link', { name: 'Feedback' }).click();
  await expect(page.getByRole('heading', { name: 'How was your stay?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible();
});

test('a sold-out room says so and can’t be booked', async ({ page }, { project }) => {
  // Each project gets its own nights, because both may share one server.
  const from = (project.name === 'phone' ? 200 : 100) + Math.floor(Math.random() * 90);
  for (let i = 0; i < 10; i++) {
    await book(page, { name: uniqueName('Group'), slug: 'four-bed-suite', from, nights: 1 });
    const done = page.getByRole('heading', { name: 'Your room is booked' });
    const refused = page.getByRole('alert');
    await expect(done.or(refused)).toBeVisible();
    await page.goto('#/');
  }
  await book(page, { name: 'Too Late', slug: 'four-bed-suite', from, nights: 1 });
  await expect(page.getByRole('alert')).toContainText('Four Bed Suite');
  await page.getByRole('link', { name: 'See all rooms' }).click();
  await expect(page.getByText('Sold out for these dates')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Book Four Bed Suite' })).toHaveCount(0);
});

test('the CSV export writes a formula in a name as text', async ({ page }) => {
  const name = uniqueName('=HYPERLINK("http://example.com")');
  await book(page, { name, from: 20 });
  await expect(page.getByRole('heading', { name: 'Your room is booked' })).toBeVisible();
  await logIn(page);
  await page.goto(`#/userdetails?name=${encodeURIComponent(name)}`);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export as CSV' }).click();
  const text = await readFile(await (await download).path(), 'utf8');
  expect(text).toContain(`"'${name.replaceAll('"', '""')}"`);
});

test('feedback reaches the manager', async ({ page }) => {
  const name = uniqueName('Farid Ali');
  await page.goto('#/feedback');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email').fill('farid@example.com');
  await page.getByRole('group', { name: 'Spa, gym, breakfast and transfer' }).getByLabel('Fair').check();
  await page.getByRole('group', { name: 'Staff and service' }).getByLabel('Very good').check();
  await page.getByLabel('Comment (optional)').fill('<b>Quiet</b> room');
  await page.getByRole('button', { name: 'Send feedback' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();
  await logIn(page);
  await page.getByRole('link', { name: 'Ratings' }).click();
  await expect(page.getByRole('row').filter({ hasText: name })).toContainText('<b>Quiet</b> room');
});

test('manager pages need a login that is still valid', async ({ page }) => {
  await page.goto('#/userdetails');
  await expect(page.getByRole('heading', { name: 'Manager login' })).toBeVisible();
  await page.getByLabel('Email').fill(DEMO_ADMIN.email);
  await page.getByLabel('Password').fill('wrong');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Email or password is wrong.');

  const forged = btoa(JSON.stringify({ user: { email: 'forged@example.com', role: 'admin' }, exp: 9999999999 }));
  await page.evaluate((token) => localStorage.setItem('adminToken', token), `a.${forged}.b`);
  await page.goto('#/dashboard');
  await expect(page.getByRole('heading', { name: 'Manager login' })).toBeVisible();
});

test('a dialog opens and closes with the keyboard and gives the focus back', async ({ page }) => {
  await book(page, { name: uniqueName('Key Board'), from: 30 });
  await expect(page.getByRole('heading', { name: 'Your room is booked' })).toBeVisible();
  await logIn(page);
  await page.getByRole('link', { name: 'Bookings' }).click();
  const edit = page.getByRole('button', { name: /^Edit booking of/ }).first();
  await edit.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(edit).toBeFocused();
});

test('every page fits the screen and its targets are large enough to tap', async ({ page }) => {
  await logIn(page);
  const paths = ['', 'booking', 'rooms/twin-bed', 'dining', 'spa', 'gym', 'swimming', 'aboutus', 'feedback', 'nothing', 'dashboard', 'userdetails', 'amenities?show=Spa', 'roomratings'];
  for (const path of paths) {
    await page.goto(`#/${path}`);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByText('Loading…')).toHaveCount(0);
    const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(tooWide, `#/${path} is ${tooWide} px too wide`).toBeLessThanOrEqual(0);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('a, button, input, select, textarea')]
        .filter((el) => el.tagName !== 'A' || ![...el.parentElement.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.data.trim()))
        .map((el) => (['checkbox', 'radio'].includes(el.type) ? el.closest('label') : el))
        .filter((el) => el.getClientRects().length && (el.offsetWidth < 44 || el.offsetHeight < 44))
        .map((el) => `${el.innerText || el.name} ${el.offsetWidth}x${el.offsetHeight}`)
    );
    expect(small, `#/${path} has targets under 44 px`).toEqual([]);
  }
});

test('the demo says that it is one', async ({ page }) => {
  test.skip(!!API, 'The site is connected to a server.');
  for (const path of ['', 'booking', 'dashboard']) {
    await page.goto(`#/${path}`);
    await expect(page.getByText('Demo without a server.')).toBeVisible();
  }
});
