import dotenv from 'dotenv';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createSampleData } from './sample-data.js';
import { createMysqlStore, createPool } from './store.mysql.js';

dotenv.config({ quiet: true });
const config = loadConfig();
const store = createMysqlStore(createPool(config.db));

if (!config.production && (await store.isEmpty())) {
  const { bookings } = await store.replaceSampleData((ownStays) => createSampleData(new Date(), ownStays));
  console.log(`The database was empty and now holds ${bookings.length} sample bookings.`);
}

const server = createApp({ store, config }).listen(config.port, config.host, (error) => {
  if (error) throw error;
  console.log(`API on http://localhost:${config.port}`);
});

const shutdown = () => server.close(() => store.close());
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
