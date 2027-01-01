# Hotel La Villa

A booking site for a made-up hotel, with a dashboard for its manager. Guests pick dates, see which rooms are free and book one. The manager sees who arrives, which rooms are taken and what the income is, and can change or delete bookings. It is a student project built with React, Express and MySQL.

**Try it:** https://hotel-la-villa.vercel.app

The hosted version is a demo without a server. It runs the same booking rules in your browser and keeps everything there, so nobody else sees what you book. To open the manager pages, click **Manager** and then **Log in**. The demo login is filled in already: `demo.manager@example.com` and `demo-admin-123`.

![Start page: a villa by day, with the night and lit windows where the pointer has been](docs/day-and-night.jpg)

The sun in the sky of the start page sets the hour for the whole site. Pull it along its way, or choose one of the four times on it, and morning turns into night, at the villa and in every room. At night the moon stands there and leads back. The pages of the rooms and the other places have the same way in a small window. Moving the pointer over the villa opens the other time of day for a moment, and scrolling leads through the gate, past the reception and through the four rooms.

![The Double Bed room at 9:00, 18:00 and 21:30](docs/one-room-three-hours.jpg)

## What it does

For guests:

- A calendar with the price of every night, which says when only a few rooms are left, and the total for a stay of up to 60 nights
- Four room types and four extras (spa, gym, breakfast, airport transfer)
- A summary after booking, with the extras and a booking number to copy
- A page where a guest opens a booking with its number and email and can cancel it up to the day of arrival
- A feedback page with two ratings and a comment

For the manager:

- The house tonight: 100 windows with room numbers, lit if the room is taken. A click shows the guest, the dates and what the guest has to pay
- Arrivals, departures and rooms taken for the next 14 days, income by month and by day, refreshed every 10 seconds
- Rings that show what the nights are made of by room type, which extras are booked, and how many stars the guests give
- Search in bookings by name, email, phone, room and dates. The address of the page keeps the filters
- Editing a booking. If the stay or the extras change, the price is worked out again and the rooms are checked again
- Export of the filtered bookings as CSV for Excel or Google Sheets
- Income per extra with the bookings behind it, and all ratings with their average

It works with the keyboard and on a phone 360 pixels wide. If the system asks for reduced motion, the rooms lie below each other without the walk, and the sun still changes the light.

![Manager page: a house with 100 windows, lit for the rooms that are taken tonight](docs/manager-today.jpg)

## Run it with the real server

You need Node.js 22 or newer and Docker.

```bash
git clone https://github.com/Krrish41/Hotel-La-Villa.git
cd Hotel-La-Villa
cp .env.example .env
docker compose --profile api up -d --build --wait
npm ci
npm run dev
```

Open http://localhost:5173, click **Manager** and log in with the demo login from above. It is in `.env`, together with the other settings.

On the first start the empty database fills itself with sample guests, bookings and ratings of the last months up to today, so the manager pages have something to show. This command puts them back, with new dates, and keeps the bookings you made yourself:

```bash
docker compose --profile api exec api npm run sample-data
```

Only your own computer can reach the API and the database. For a public server, set `NODE_ENV=production`. The API then refuses to start with the demo password, example values or a short `JWT_SECRET`, and never writes sample data.

Without `.env`, `npm run dev` starts the demo, and you don't need Docker.

## How the code is organised

Two guests who book the last room at the same moment can't both get it. The server locks the row of the room type, counts the stays on every night, and only then saves the booking. The test for this sends 30 bookings for 10 suites at once and expects exactly 10 to succeed.

The rules live in files without any framework: [pricing.js](backend/pricing.js) for prices and free rooms, [routes.js](backend/routes.js) for what each address checks and answers. Express serves them on the server. In the demo, [demoServer.js](src/demoServer.js) serves the same files in the browser, with `localStorage` in place of MySQL.

| Request | Purpose |
| --- | --- |
| `GET /api/health` | Says whether the database answers |
| `GET /api/availability` | Free rooms per type for a stay |
| `GET /api/calendar` | Free rooms per type for every night between two dates |
| `POST /api/bookings` | Books a room. The server works out the price |
| `POST /api/your-booking`, `/cancel` | Shows or cancels a booking, for its number and email |
| `POST /api/feedback` | Saves a rating |
| `POST /api/admin-login` | Gives the manager a token for one hour |
| `GET /api/admin/bookings` | Searches bookings |
| `PUT`, `DELETE /api/admin/bookings/:id` | Changes or deletes a booking |
| `GET /api/admin/stats` | Numbers for the start page of the manager |
| `GET /api/admin/rooms` | The hundred rooms of tonight with their guests |
| `GET /api/admin/amenities/stats`, `/bookings` | Income per extra and the bookings behind it |
| `GET /api/admin/feedback` | All ratings |

Addresses under `/api/admin/` need the token of the manager. After 10 failed logins in 15 minutes the login is locked for the rest of that time, and the search for a booking has the same lock. A wrong number and a wrong email get the same answer, so nobody can find out which booking numbers exist. The demo has no lock, because it holds only the visitor's own data.

The rooms, the breakfast table and the reception are built and rendered in Blender, [each light separately](render/README.md): morning, noon, evening, moon and lamps. [room-light.js](src/villa/room-light.js), a WebGL shader without a library, adds the lights up for the hour, so there are no steps between day and night. The [About page](https://hotel-la-villa.vercel.app/#/aboutus) shows the five lights of one room and the share of each at the hour. The distance of every point is stored too, which lets the view follow the pointer a little. [night-light.js](src/villa/night-light.js) shows the night at the villa. Without WebGL, or if one picture takes too long to draw (30 ms in a room, 80 ms at the villa), the page shows finished pictures of the day, the evening and the night.

## Tests

```bash
npm test                    # CSV export and demo
npx playwright install chromium
npm run test:e2e            # the demo in a browser, computer and phone size
cd backend && npm ci && npm test
```

The API tests use memory instead of MySQL. The comment at the top of [api.test.js](backend/test/api.test.js) says how to run them with MySQL. GitHub Actions runs all of them on every push, the API tests both ways.

## Limits

- No payment, and no emails to guests.
- One manager account, set in the environment variables of the server.
- Guests can't change a booking, only cancel it. Changes are up to the manager.
- The demo login is public and protects nothing. It only opens the data in your own browser or on your own computer.

## License

The code is under the [MIT license](LICENSE). The photos come from Wikimedia Commons under their own licenses, listed on the [About page](https://hotel-la-villa.vercel.app/#/aboutus) and in [content.js](src/content.js). The spa and the pool by night were calculated from them. The villa doesn’t exist, and its picture by night was calculated from the one by day. Most of the furniture and all fabrics, woods and tiles in the rendered rooms come from [Poly Haven](https://polyhaven.com) under CC0. The fonts Rozha One and Hind are under the SIL Open Font License.
