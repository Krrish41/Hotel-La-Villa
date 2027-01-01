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

// Turns the pages of an open calendar until the day is there, and takes it.
async function pickDay(page, date) {
  const calendar = page.getByRole('dialog').last();
  const day = calendar.locator(`[data-date="${date}"]`);
  const shown = calendar.locator('[data-date]');
  for (let i = 0; i < 14 && !(await day.count()); i++) {
    const isLater = (await shown.last().getAttribute('data-date')) < date;
    await calendar.getByRole('button', { name: isLater ? 'Next month' : 'Previous month' }).click();
  }
  await day.click();
}

async function pickStay(page, from, to) {
  await page.getByRole('button', { name: /^Check-in/ }).click();
  await pickDay(page, from);
  await pickDay(page, to);
  await page.getByRole('button', { name: /^Choose \d+ nights?$/ }).click();
}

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
  if (API) {
    await page.getByLabel('Email').fill(DEMO_ADMIN.email);
    await page.getByLabel('Password').fill(DEMO_ADMIN.password);
  } // the demo has filled in both
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: /^Today/ })).toBeVisible();
}

const setHour = (page, hour) => page.getByLabel('Time of day at the villa').fill(String(hour));

// Average colour of a part of the window, as the visitor sees it
async function colorOf(page, clip) {
  const picture = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async (data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const brush = new OffscreenCanvas(1, 1).getContext('2d');
    brush.imageSmoothingQuality = 'high';
    brush.drawImage(image, 0, 0, 1, 1);
    return [...brush.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, picture);
}
const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));

async function wheel(page, to, step) {
  for (let i = 0; i < 300; i++) {
    const rest = to - (await page.evaluate(() => scrollY));
    if (Math.abs(rest) < 2) return;
    await page.mouse.wheel(0, Math.sign(rest) * Math.min(step, Math.abs(rest)));
    await page.waitForTimeout(16);
  }
}

test('a guest picks dates, books a room, and the manager changes and deletes the booking', async ({ page, context }) => {
  const name = uniqueName('Asha Pillai');
  await page.goto('');
  await pickStay(page, inDays(10), inDays(12));
  await page.getByRole('button', { name: 'Show free rooms' }).click();
  await expect(page.getByText('₹10,000 for 2 nights')).toBeVisible();
  await page.getByRole('link', { name: 'Double Bed' }).click();
  await expect(page.getByRole('button', { name: 'Book for ₹10,000' })).toBeVisible();

  await book(page, { name, extras: ['Spa', 'Breakfast'] });
  await expect(page.getByRole('heading', { name: 'Your room is booked' })).toBeVisible();
  await expect(page.getByText('₹12,400')).toBeVisible();
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await expect(page.getByText('Spa ₹1,500')).toBeVisible();
  await page.getByRole('button', { name: 'Copy number' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^\d+$/);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your room is booked' })).toBeVisible();
  await expect(page.getByText('₹12,400')).toBeVisible();

  await logIn(page);
  await page.getByRole('link', { name: 'Bookings' }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('1 booking, newest first')).toBeVisible();

  await page.getByRole('button', { name: `Edit booking of ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Check-out/ }).click();
  await pickDay(page, inDays(13));
  await page.getByRole('button', { name: 'Save booking' }).click();
  await expect(page.getByRole('cell', { name: '₹17,400' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('cell', { name: '₹17,400' })).toBeVisible();

  await page.getByRole('button', { name: `Delete booking of ${name}` }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete booking' }).click();
  await expect(page.getByText('No booking matches these filters.')).toBeVisible();
});

test('a guest finds a booking with its number and email, and cancels it', async ({ page }) => {
  const name = uniqueName('Changed Mind');
  await page.goto('#/rooms/twin-bed');
  const room = await page.locator('.room-view').elementHandle();
  await book(page, { name, slug: 'twin-bed', from: 30, extras: ['Gym'] });
  await expect(page.getByRole('heading', { name: 'Your room is booked' })).toBeVisible();
  expect(await room.evaluate((el) => el.isConnected), 'the room stays on the screen').toBe(true);
  const number = await page.locator('.booking-number').innerText();

  await page.goto('#/booking');
  await page.getByRole('link', { name: 'See or cancel your booking' }).click();
  await page.getByLabel('Booking number').fill(number);
  await page.getByLabel('Email').fill('someone@example.com');
  await page.getByRole('button', { name: 'Show booking' }).click();
  await expect(page.getByRole('alert')).toHaveText('No booking has this number and this email.');
  await page.getByLabel('Email').fill('guest@example.com');
  await page.getByRole('button', { name: 'Show booking' }).click();
  await expect(page.getByRole('heading', { name: 'Your booking', exact: true })).toBeVisible();
  await expect(page.getByText('Gym ₹800')).toBeVisible();

  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('button', { name: 'Keep booking' }).click();
  await page.getByRole('button', { name: 'Cancel booking' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).click();
  await expect(page.getByRole('heading', { name: 'Your booking is cancelled' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your booking is cancelled' })).toBeVisible();

  // The address alone opens nothing.
  await page.goto('about:blank');
  await page.goto(`#/your-booking/${number}`);
  await expect(page.getByLabel('Booking number')).toHaveValue(number);
  await logIn(page);
  await page.goto(`#/userdetails?name=${encodeURIComponent(name)}`);
  await expect(page.getByText('No booking matches these filters.')).toBeVisible();
});

test('the calendar works with the keyboard, and the selection list too', async ({ page }) => {
  await page.goto('#/booking');
  const field = page.getByRole('button', { name: /^Check-in/ });
  await field.press('Enter');
  const today = page.locator(`[data-date="${inDays(0)}"]`);
  await expect(today).toHaveAccessibleName(/rooms? free/);
  await today.focus();
  for (const key of ['ArrowDown', 'ArrowRight', 'Enter']) await page.keyboard.press(key);
  await expect(page.locator(`[data-date="${inDays(8)}"]`)).toBeFocused();
  for (const key of ['ArrowRight', 'ArrowRight', 'Enter']) await page.keyboard.press(key);
  await page.getByRole('button', { name: 'Choose 2 nights' }).press('Enter');
  await expect(field).toContainText(String(Number(inDays(8).slice(8))));
  await field.press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await logIn(page);
  await page.goto('#/userdetails');
  const list = page.getByRole('combobox', { name: 'Room' });
  await list.focus();
  for (const key of ['Enter', 'ArrowDown', 'ArrowDown', 'Enter']) await page.keyboard.press(key);
  await expect(list).toHaveText('Double Bed');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/roomType=Double/);
});

test('a room booked for tonight lights one more window, and the window shows the guest', async ({ page }) => {
  await logIn(page);
  const lit = page.locator('.house .lit');
  await expect(lit.first()).toBeVisible();
  const before = await lit.count();
  await expect(page.getByRole('heading', { name: `${before} of 100 rooms are taken tonight` })).toBeVisible();
  const name = uniqueName('Late Guest');
  await book(page, { name, slug: 'single-bed', from: 0, nights: 1, extras: ['Gym'] });
  await expect(page.getByRole('heading', { name: 'Your room is booked' })).toBeVisible();
  await page.goto('#/dashboard');
  await expect(page.getByRole('heading', { name: `${before + 1} of 100 rooms are taken tonight` })).toBeVisible();
  await expect(lit).toHaveCount(before + 1);
  await page.getByRole('button', { name: new RegExp(`^Room \\d+, Single Bed, ${name}$`) }).click();
  const room = page.getByRole('dialog');
  await expect(room).toContainText(name);
  await expect(room.getByRole('row', { name: /^To pay at the reception/ })).toContainText('₹3,800');
  await page.keyboard.press('Escape');
  await expect(room).toHaveCount(0);
});

test('the hour changes the light of every page and stays on the way', async ({ page }) => {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion });
    await page.goto('');
    await setHour(page, 9);
    await expect(page.locator('html')).toHaveAttribute('data-light', 'day');
    await page.getByLabel('Time of day at the villa').press('End');
    await expect(page.locator('html')).toHaveAttribute('data-light', 'night');
    await page.goto('#/dining');
    await expect(page.getByText('00:00: closed')).toBeVisible();
    await page.getByRole('button', { name: 'Set the time to 08:00' }).click();
    await expect(page.getByText('08:00: open')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-light', 'day');
  }
});

async function middleOfSun(page) {
  const box = await page.locator('.in-sky .handle').boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
}
// Nothing lies over the sun, and it is in the window and below the header.
const isSunFree = async (page) =>
  page.evaluate(
    ([x, y]) => !!document.elementFromPoint(x, y)?.closest('.handle') && x > 0 && x < innerWidth && y > 64,
    await middleOfSun(page)
  );

// Without a graphics card the processor draws the villa, and every move of the pointer waits for a picture.
test('the sun can be taken and pulled at every place on its way, and back out of the night', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('');
  const light = page.locator('html');
  await expect(page.getByText('Drag the sun')).toBeVisible();
  await page.waitForTimeout(4200); // the sun shows by itself that it moves
  const path = await page.locator('.in-sky').boundingBox();
  const pull = async (share) => {
    await page.mouse.move(...(await middleOfSun(page)));
    await page.mouse.down();
    await page.mouse.move(path.x + path.width * share, 300, { steps: 2 });
    await page.mouse.up();
    await page.waitForTimeout(1000);
  };
  for (const share of [0.25, 0.5, 0.78, 1]) {
    await pull(share);
    expect(await isSunFree(page), `the sun is free at ${share}`).toBe(true);
  }
  await expect(page.getByLabel('Time of day at the villa')).toHaveValue('24');
  await expect(light).toHaveAttribute('data-light', 'night');
  await expect(page.getByText(/^Drag the/)).toHaveCount(0);
  await pull(0.08);
  await expect(light).toHaveAttribute('data-light', 'day');
  await pull(0);
  expect(await isSunFree(page), 'the sun is free at its left end').toBe(true);
});

test('the four times of the day move the sun, and who has moved it once isn’t told again', async ({ page }) => {
  test.setTimeout(60000);
  await page.emulateMedia({ reducedMotion: 'reduce' }); // then the villa is a picture and the sun is there at once
  await page.goto('');
  await expect(page.getByText('Drag the sun')).toBeVisible();
  for (const [name, value] of [['Night', '22'], ['Evening', '18'], ['Noon', '12'], ['Morning', '9']]) {
    await page.locator('.in-sky').getByRole('button', { name }).click();
    await expect(page.getByLabel('Time of day at the villa')).toHaveValue(value);
    await expect(page.locator('.in-sky [aria-pressed=true]')).toHaveText(name);
    expect(await isSunFree(page), `the sun is free at ${name}`).toBe(true);
  }
  await page.goto('about:blank');
  await page.goto('');
  await expect(page.locator('.in-sky .handle')).toBeVisible();
  await expect(page.getByText(/^Drag the/)).toHaveCount(0);
});

test('the window of a room or a place changes the hour too, and the hour stays', async ({ page }) => {
  test.setTimeout(60000);
  for (const path of ['rooms/twin-bed', 'dining', 'swimming']) {
    await page.goto(`#/${path}`);
    const view = page.locator('.hour-window');
    await view.getByRole('button', { name: 'Night' }).click();
    await expect(view).toContainText('Night, 22:00');
    await expect(page.locator('html')).toHaveAttribute('data-light', 'night');
    await page.waitForTimeout(1000);
    const moon = await view.locator('.handle').boundingBox();
    await page.mouse.move(moon.x + moon.width / 2, moon.y + moon.height / 2);
    await page.mouse.down();
    await page.mouse.move(moon.x - 100, moon.y, { steps: 5 });
    await page.mouse.up();
    await expect(page.locator('html')).toHaveAttribute('data-light', 'day');
    await view.getByRole('button', { name: 'Evening' }).click();
    await expect(view).toContainText('Evening, 18:00');
  }
  await page.goto('');
  await expect(page.getByLabel('Time of day at the villa')).toHaveValue('18');
});

test('the pointer opens the night by day and the day by night', async ({ page }, { project }) => {
  test.skip(project.name === 'phone', 'A phone has no pointer.');
  test.setTimeout(60000);
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto('');
  await page.waitForTimeout(1500);
  test.skip(!(await page.locator('.scene canvas.lit').count()), 'Without WebGL, or with a slow one, the villa is a picture.');
  const wall = { x: 435, y: 194, width: 90, height: 24 }; // between the roof and the windows
  for (const [hour, isBrighter] of [[10, false], [22, true]]) {
    await setHour(page, hour);
    await page.mouse.move(5, 535);
    await page.waitForTimeout(3500);
    const before = await colorOf(page, wall);
    await page.mouse.move(400, 260);
    await page.mouse.move(520, 262, { steps: 20 });
    await page.waitForTimeout(150);
    const under = await colorOf(page, wall);
    const change = under[2] + under[1] - before[2] - before[1];
    expect(distance(before, under), `at ${hour}:00 the pointer changes the wall`).toBeGreaterThan(40);
    expect(change > 0, `at ${hour}:00 the wall gets ${isBrighter ? 'brighter' : 'darker'}`).toBe(isBrighter);
    await page.waitForTimeout(4500);
    expect(distance(before, await colorOf(page, wall)), `at ${hour}:00 the wall is as before when the pointer rests`).toBeLessThan(12);
  }
});

test('title, header and dates are there again after the way into the house and back', async ({ page }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: page.viewportSize().width, height: 800 });
  await page.goto('');
  await page.waitForTimeout(800);
  await page.mouse.move(2, 790);
  await expect(page.locator('.stay-bar')).toBeVisible();
  const { width } = page.viewportSize();
  const title = await page.getByRole('heading', { level: 1 }).boundingBox();
  const parts = { title, header: { x: 0, y: 4, width, height: 56 }, dates: { x: 0, y: 740, width, height: 50 } };
  await page.waitForTimeout(4000); // the tour of the night over the windows
  const before = {};
  await page.evaluate(() => {
    const title = document.querySelector('.sky-title');
    window.largestTitle = 0;
    addEventListener('scroll', () => requestAnimationFrame(() => {
      if (title.checkVisibility({ visibilityProperty: true })) window.largestTitle = Math.max(window.largestTitle, title.getBoundingClientRect().width / innerWidth);
    }));
  });
  for (const [part, clip] of Object.entries(parts)) before[part] = await colorOf(page, clip);
  for (const [depth, step] of [[1300, 90], [3600, 700]]) {
    await wheel(page, depth, step);
    await wheel(page, 0, step);
    // Its letters once grew to thirty times their size and used up the memory for the layers. Then all three were gone.
    expect(await page.evaluate(() => window.largestTitle), 'width of the title, in windows').toBeLessThan(12);
    await page.waitForTimeout(500);
    for (const [part, clip] of Object.entries(parts)) {
      expect(distance(await colorOf(page, clip), before[part]), `${part} after ${depth} px and back`).toBeLessThan(16);
    }
  }
});

test('the header scrolls away and comes back on the way up, then on the ground of the page', async ({ page }) => {
  const header = page.locator('.site-header');
  const clear = 'rgba(0, 0, 0, 0)';
  await page.setViewportSize({ width: page.viewportSize().width, height: 500 }); // every page is longer than this
  await page.goto('');
  await expect(header).toHaveCSS('background-color', clear);
  for (const path of ['', 'booking', 'rooms/double-bed', 'aboutus']) {
    await page.goto(`#/${path}`);
    await expect(page.locator('h1')).toHaveCount(1);
    await page.evaluate(() => scrollTo(0, 400));
    await expect(header, `#/${path}, down`).not.toBeInViewport();
    await page.evaluate(() => scrollBy(0, -80));
    await expect(header, `#/${path}, up`).toBeInViewport({ ratio: 1 });
    await expect(header).not.toHaveCSS('background-color', clear);
    await page.evaluate(() => scrollTo(0, 400));
    await expect(header, `#/${path}, down again`).not.toBeInViewport();
  }
});

test('the places of the hotel show their name and price without a pointer', async ({ page }, { project }) => {
  await page.goto('');
  const places = page.getByRole('region', { name: 'Also in the hotel' });
  const links = places.getByRole('link');
  await expect(links).toHaveText(['Breakfast₹900 per stay', 'Spa₹1,500 per stay', 'Gym₹800 per stay', 'Swimming poolFree for all guests']);
  await places.evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY));
  // Loaded since the first step of scrolling, not only on sight
  await expect.poll(() => places.locator('img').evaluateAll((all) => all.filter((img) => img.complete && img.naturalWidth).length)).toBeGreaterThanOrEqual(4);
  const boxes = () => links.evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON()));
  const before = await boxes();
  if (project.name === 'phone') {
    for (let i = 1; i < 4; i++) expect(before[i].top).toBeGreaterThanOrEqual(before[i - 1].bottom - 1);
  } else {
    for (const link of await links.all()) await expect(link).toBeInViewport({ ratio: 0.9 });
    await links.nth(1).hover();
    await expect.poll(async () => (await boxes())[1].width).toBeGreaterThan(before[1].width * 1.2);
  }
  await links.nth(1).click();
  await expect(page).toHaveURL(/#\/spa$/);
});

test('scrolling leads through the gate and from room to room, with reduced motion everything stands still', async ({ page }) => {
  test.setTimeout(60000); // six scenes, drawn without a graphics card
  await page.goto('');
  const keys = page.getByText('100 rooms, 100 keys');
  await expect(keys).toBeHidden();
  await page.evaluate(() => scrollTo(0, innerHeight * 1.65));
  await expect(keys).toBeVisible();
  await page.getByRole('navigation', { name: 'Rooms' }).getByRole('button', { name: 'Twin Bed' }).click();
  await expect(page.getByRole('link', { name: 'See this room: Twin Bed' })).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'Single Bed' })).toBeHidden();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  for (const room of ['Single Bed', 'Double Bed', 'Twin Bed', 'Four Bed Suite']) {
    await page.getByRole('link', { name: `See this room: ${room}` }).scrollIntoViewIfNeeded();
    await expect(page.getByRole('heading', { name: room })).toBeInViewport();
  }
  await expect(keys).toBeHidden();
});

test('the start page can be left while it still moves', async ({ page }) => {
  test.setTimeout(60000);
  for (let i = 0; i < 6; i++) {
    await page.goto('');
    await expect(page.locator('.walk')).toBeAttached();
    await page.evaluate(() => scrollTo(0, 3000));
    await page.waitForTimeout(100);
    await page.evaluate(() => {
      scrollTo(0, 2500);
      document.querySelector('.stay-bar .stay-form > .button').click();
    });
    await expect(page.getByRole('heading', { name: 'Rooms', exact: true })).toBeVisible();
    await page.goto('about:blank');
  }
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
  test.setTimeout(60000);
  // Each project gets its own nights, because both may share one server.
  const from = (project.name === 'phone' ? 200 : 100) + Math.floor(Math.random() * 90);
  for (let i = 0; i < 10; i++) {
    await book(page, { name: uniqueName('Group'), slug: 'four-bed-suite', from, nights: 1 });
    const done = page.getByRole('heading', { name: 'Your room is booked' });
    const refused = page.getByRole('alert');
    await expect(done.or(refused)).toBeVisible();
    await page.goto('#/aboutus');
  }
  await book(page, { name: 'Too Late', slug: 'four-bed-suite', from, nights: 1 });
  await expect(page.getByRole('alert')).toContainText('No room of this type is free');
  await page.goto(`#/booking?checkIn=${inDays(from)}&checkOut=${inDays(from + 1)}`);
  await expect(page.getByText('Sold out for these dates')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Four Bed Suite' })).toHaveCount(0);

  await page.goto(`#/rooms/four-bed-suite?checkIn=${inDays(from)}&checkOut=${inDays(from + 1)}`);
  await page.getByRole('button', { name: /^Check-in/ }).click();
  await expect(page.locator(`[data-date="${inDays(from)}"]`)).toHaveAccessibleName(/no room free/);
});

test('an empty form says under each field what is missing, in the words of the site', async ({ page }) => {
  await page.goto('#/rooms/double-bed');
  const name = page.getByLabel('Name');
  const email = page.getByLabel('Email');
  const phone = page.getByLabel('Phone number');
  const send = page.getByRole('button', { name: /^Book for/ });
  // Without this attribute the browser shows its own bubble, which a test can't see.
  await expect(page.locator('form.booking')).toHaveAttribute('novalidate');
  await send.click();
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute('aria-invalid', 'true');
  await expect(name).toHaveAccessibleDescription('Enter your name.');
  await expect(page.getByText('Enter your email.')).toBeVisible();
  await name.fill('Asha');
  await expect(page.getByText('Enter your name.')).toHaveCount(0);
  await expect(name).not.toHaveAttribute('aria-invalid');
  await phone.fill('12');
  await expect(phone).toHaveAccessibleDescription('Enter at least 7 digits. Spaces and a + are fine.');
  await phone.fill('+91 00000 00000');
  await email.fill('asha');
  await send.click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription('An email looks like name@example.com.');
  await email.fill('asha@example.com');
  await send.click();
  await expect(page.getByRole('heading', { name: 'Your room is booked' })).toBeVisible();

  await page.goto('#/feedback');
  await page.getByRole('button', { name: 'Send feedback' }).click();
  await expect(page.getByRole('radiogroup', { name: 'Staff and service' })).toHaveAccessibleDescription('Light one to five lanterns.');
  await page.goto('#/login');
  await page.getByLabel('Password').fill('');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByText('Enter the password.')).toBeVisible();
});

test('the rings of the manager follow the bookings and the ratings', async ({ page }) => {
  test.skip(!!API, 'Other tests book on the same server.');
  const row = (title, name) => page.getByRole('region', { name: title }).getByRole('row').filter({ hasText: name });
  const value = async (title, name) => Number((await row(title, name).getByRole('cell').first().innerText()).replaceAll(',', ''));
  const read = async () => ({
    suites: await value('Nights by room type', 'Four Bed Suite'),
    spa: await value('Extras in bookings', 'Spa'),
    one: await value('Ratings by guests', '1 star'),
  });
  await logIn(page);
  const before = await read();

  await book(page, { name: uniqueName('Ring'), slug: 'four-bed-suite', from: 300, nights: 7, extras: ['Spa'] });
  await expect(page.getByRole('heading', { name: 'Your room is booked' })).toBeVisible();
  await page.goto('#/feedback');
  await page.getByLabel('Name').fill('Ring');
  await page.getByLabel('Email').fill('ring@example.com');
  for (const lanterns of await page.getByRole('radiogroup').all()) await lanterns.getByLabel('1, Bad').check();
  await page.getByRole('button', { name: 'Send feedback' }).click();
  await expect(page.getByRole('heading', { name: 'Thank you' })).toBeVisible();

  await page.goto('#/dashboard');
  await expect(row('Nights by room type', 'Single Bed')).toBeVisible();
  expect(await read()).toEqual({ suites: before.suites + 7, spa: before.spa + 1, one: before.one + 2 });

  // Pointing at a part, or tapping it, puts its share into the middle.
  const middle = page.getByRole('region', { name: 'Nights by room type' }).locator('.ring p');
  await expect(middle).toContainText('nights booked');
  const share = await row('Nights by room type', 'Double Bed').getByRole('cell').last().innerText();
  await row('Nights by room type', 'Double Bed').click();
  await expect(middle).toHaveText(share + 'Double Bed');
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
  await page.getByRole('radiogroup', { name: 'Spa, gym, breakfast and transfer' }).getByLabel('3, Fair').check();
  await page.getByRole('radiogroup', { name: 'Staff and service' }).getByLabel('5, Very good').check();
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
  // Escape closes only the list, then only the calendar, then the dialog.
  await page.getByRole('dialog').getByRole('combobox').press('Enter');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toBeHidden();
  await page.getByRole('dialog').getByRole('button', { name: /^Check-in/ }).press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(edit).toBeFocused();
});

test('every page fits the screen and its targets are large enough to tap', async ({ page }) => {
  test.setTimeout(60000);
  await logIn(page);
  const paths = ['', 'booking', 'rooms/twin-bed', 'dining', 'spa', 'gym', 'swimming', 'aboutus', 'feedback', 'your-booking', 'nothing', 'dashboard', 'userdetails', 'amenities?show=Spa', 'roomratings'];
  for (const path of paths) {
    await page.goto(`#/${path}`);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByText('Loading…')).toHaveCount(0);
    const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(tooWide, `#/${path} is ${tooWide} px too wide`).toBeLessThanOrEqual(0);
    // The hundred windows of the hotel can't be 44 px wide on a phone. They are at least 24, and as high as a finger needs.
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('a, button, input, textarea')]
        .filter((el) => el.tagName !== 'A' || ![...el.parentElement.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.data.trim()))
        .map((el) => (['checkbox', 'radio'].includes(el.type) ? el.closest('label') : el))
        .map((el) => (el.closest('.door') ?? el))
        .filter((el) => el.getClientRects().length && (el.offsetWidth < (el.closest('.windows') ? 24 : 44) || el.offsetHeight < 44))
        .map((el) => `${el.innerText || el.name} ${el.offsetWidth}x${el.offsetHeight}`)
    );
    expect(small, `#/${path} has targets under 44 px`).toEqual([]);
  }
});

// The build rewrites the styles, so a picture can sit right while developing and beside its frame on the site.
test('every picture of a room or a place fills its frame', async ({ page }) => {
  for (const [path, frame, count] of [['booking', '.arch', 4], ['', '.place-picture', 4]]) {
    await page.goto(`#/${path}`);
    const frames = page.locator(frame);
    await expect(frames).toHaveCount(count);
    const gaps = await frames.evaluateAll((all) => all.flatMap((one) => {
      const outer = one.getBoundingClientRect();
      return [...one.querySelectorAll('img')].map((img) => {
        const inner = img.getBoundingClientRect();
        return Math.round(Math.max(inner.left - outer.left, outer.right - inner.right, 0));
      });
    }));
    expect(gaps.length).toBeGreaterThanOrEqual(count);
    expect(Math.max(...gaps), `empty pixels beside a picture in ${frame}`).toBeLessThanOrEqual(1);
  }
});

test('an address without # leads to its page', async ({ page }) => {
  await page.goto('/rooms/twin-bed?checkIn=' + inDays(3) + '&checkOut=' + inDays(5));
  await expect(page.getByRole('heading', { name: 'Twin Bed' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Check-in/ })).toContainText('2 nights');
  await page.goto('/no-such-page');
  await expect(page.getByRole('heading', { name: /doesn/ })).toBeVisible();
});

test('names from the menu work as addresses too', async ({ page }) => {
  for (const [typed, real] of [['pool', 'swimming'], ['breakfast', 'dining'], ['rooms', 'booking'], ['about', 'aboutus'], ['manager', 'login']]) {
    await page.goto(`#/${typed}`);
    await expect(page).toHaveURL(new RegExp(`#/${real}`));
    await expect(page.getByRole('heading', { name: /doesn/ })).toHaveCount(0);
  }
});

test('the points of the house show their place, and a time of day its room', async ({ page }) => {
  await page.goto('#/aboutus');
  const card = page.locator('.place-card');
  for (const [name, link, to] of [['Spa', 'See the spa', 'spa'], ['Pool', 'See the pool', 'swimming'], ['Breakfast', 'See breakfast', 'dining'], ['Rooms', 'See the rooms', 'booking']]) {
    await page.locator('.point').filter({ hasText: name }).click();
    await expect(card.getByRole('heading', { name })).toBeVisible();
    await expect(card.getByRole('link', { name: link })).toHaveAttribute('href', `#/${to}`);
    await expect.poll(() => card.locator('img').first().evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
  }
  await page.locator('.day').getByRole('button', { name: 'Evening' }).click();
  await expect(page.getByText('the guests come back and ask for their keys')).toBeVisible();
  await expect(page.getByAltText(/^Reception/)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-light', 'evening');
});

test('the About page shows a room and the share of each of its lights', async ({ page }) => {
  const light = (name) => page.locator('.five-lights li').filter({ hasText: name });
  const look = async (hour) => {
    await page.goto('');
    await setHour(page, hour);
    await page.goto('#/aboutus');
  };
  await look(9);
  await expect(light('Morning')).toContainText('100 %');
  await expect(light('Moon')).toContainText(/\b0 %/);
  await look(21);
  await expect(light('Morning')).toContainText(/\b0 %/);
  await expect(light('Lamps')).toContainText('100 %');
  await expect(page.getByAltText(/^Blue room/)).toBeVisible();
});

test('a stay is one shape in the calendar, round at its two ends', async ({ page }) => {
  test.setTimeout(60000);
  for (const nights of [1, 2, 10]) {
    await page.goto(`#/booking?checkIn=${inDays(20)}&checkOut=${inDays(20 + nights)}`);
    await page.getByRole('button', { name: /^Check-in/ }).click();
    const from = page.locator(`[data-date="${inDays(20)}"]`);
    await expect(from).toBeVisible();
    const days = await page.locator('.month :is(.start, .in, .end) button').evaluateAll((all) => all.map((el) => {
      const { left, right, top } = el.getBoundingClientRect();
      const { backgroundColor, borderTopLeftRadius, borderTopRightRadius } = getComputedStyle(el);
      return { date: el.dataset.date, left, right, top, backgroundColor, round: [borderTopLeftRadius !== '0px', borderTopRightRadius !== '0px'] };
    }));
    // On a phone the calendar shows one month, and the stay may end in the next.
    expect(days[0].date).toBe(inDays(20));
    expect(new Set(days.map((day) => day.backgroundColor)).size, `${nights} nights in one colour`).toBe(1);
    days.forEach((day, i) => {
      expect(day.round, day.date).toEqual([day.date === inDays(20), day.date === inDays(20 + nights)]);
      const next = days[i + 1];
      if (next?.top === day.top && next.left > day.left && next.left - day.right < 20) expect(Math.abs(next.left - day.right), `gap after ${day.date}`).toBeLessThan(1);
    });
    await page.keyboard.press('Escape');
  }
});

test('the demo says that it is one where somebody books and on the About page, and nowhere else', async ({ page }) => {
  test.skip(!!API, 'The site is connected to a server.');
  const note = page.getByText(/doesn’t exist|made-up hotel/);
  for (const path of ['', 'booking', 'your-booking', 'dining', 'feedback']) {
    await page.goto(`#/${path}`);
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(note, `#/${path}`).toHaveCount(0);
  }
  await page.goto('#/rooms/double-bed');
  await expect(page.getByText('Demo: the hotel doesn’t exist, and nothing is charged.')).toBeVisible();

  const name = uniqueName('Soon Gone');
  await book(page, { name, from: 40 });
  await expect(page.getByRole('heading', { name: 'Your room is booked' })).toBeVisible();
  await page.goto('#/aboutus');
  await expect(note.first()).toBeVisible();
  await page.getByRole('button', { name: 'Reset demo data' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset demo data' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await logIn(page);
  await page.goto(`#/userdetails?name=${encodeURIComponent(name)}`);
  await expect(page.getByText('No booking matches these filters.')).toBeVisible();
});
