// The login of the demo and of the example settings. Everyone can read it here, so production refuses it.
export const DEMO_ADMIN = { email: 'demo.manager@example.com', password: 'demo-admin-123' };

const REQUIRED = ['JWT_SECRET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];
const THIS_COMPUTER = ['localhost', '127.0.0.1', '::1'];

export function loadConfig(env = process.env) {
  const missing = REQUIRED.filter((key) => !env[key]);
  if (missing.length) throw new Error(`Set ${missing.join(', ')} in backend/.env (see backend/.env.example).`);

  const production = env.NODE_ENV === 'production';
  if (production) {
    const placeholders = REQUIRED.filter((key) => env[key].startsWith('replace_with'));
    if (placeholders.length) throw new Error(`Replace the example value of ${placeholders.join(', ')}.`);
    if (env.ADMIN_PASSWORD === DEMO_ADMIN.password) throw new Error('Replace ADMIN_PASSWORD, the demo password is public.');
    if (env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET needs at least 32 characters.');
  }

  const dbHost = env.DB_HOST || 'localhost';
  const encrypted = env.DB_TLS ? env.DB_TLS !== 'off' : !THIS_COMPUTER.includes(dbHost);
  return {
    production,
    // Outside production only this computer can reach the API.
    host: env.HOST || (production ? '0.0.0.0' : '127.0.0.1'),
    port: Number(env.PORT) || 5000,
    db: {
      host: dbHost,
      port: Number(env.DB_PORT) || 3306,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_DATABASE,
      // MySQL 8 only takes the first login over TLS or with the public key of the server. Asking the server
      // for that key is safe as long as nobody can sit between the two.
      ...(encrypted ? { ssl: {} } : { allowPublicKeyRetrieval: true }),
    },
    jwtSecret: env.JWT_SECRET,
    adminEmail: env.ADMIN_EMAIL,
    adminPassword: env.ADMIN_PASSWORD,
    corsOrigins: (env.CORS_ORIGIN ?? '').split(',').map((origin) => origin.trim()).filter(Boolean),
  };
}
