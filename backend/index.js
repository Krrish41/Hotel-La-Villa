import dotenv from 'dotenv';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createMysqlStore, createPool } from './store.mysql.js';

dotenv.config({ quiet: true });
const config = loadConfig();
const store = createMysqlStore(createPool(config.db));

const server = createApp({ store, config }).listen(config.port, (error) => {
  if (error) throw error;
  console.log(`API on http://localhost:${config.port}`);
});

const shutdown = () => server.close(() => store.close());
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
