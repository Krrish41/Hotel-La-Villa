// backend/index.js - server entry point
import 'dotenv/config';
import { loadConfig } from './config.js';
import { createApp } from './app.js';
import { createPool, createMysqlStore } from './store.mysql.js';

const config = loadConfig();
if (config.usingDevDefaults) {
  console.warn(
    '[config] WARNING: JWT_SECRET / ADMIN_EMAIL / ADMIN_PASSWORD not all set - using INSECURE DEV DEFAULTS. ' +
      'Never run like this in production (set NODE_ENV=production and real values).'
  );
}

const store = createMysqlStore(createPool(config.db));
const app = createApp({ store, config });

const server = app.listen(config.port, () => {
  console.log(`Server running on http://localhost:${config.port}`);
});

const shutdown = () => {
  server.close(() => store.close().finally(() => process.exit(0)));
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
