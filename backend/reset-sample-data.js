// npm run sample-data: puts the sample data back, with dates up to today. Bookings of your own stay.
import dotenv from 'dotenv';
import { loadConfig } from './config.js';
import { createSampleData } from './sample-data.js';
import { createMysqlStore, createPool } from './store.mysql.js';

dotenv.config({ quiet: true });
const config = loadConfig();
if (config.production) throw new Error('Sample data is not written in production.');

const store = createMysqlStore(createPool(config.db));
try {
  const rows = await store.replaceSampleData((ownStays) => createSampleData(new Date(), ownStays));
  console.log(`Sample data is back: ${rows.bookings.length} bookings, ${rows.feedback.length} ratings.`);
} finally {
  await store.close();
}
