// backend/config.js
// Reads configuration from environment variables (see .env.example).

// DEV-ONLY defaults. They are used only when NODE_ENV !== 'production'.
// In production the server refuses to start unless the real values are provided.
const DEV_DEFAULTS = {
  JWT_SECRET: 'dev-only-insecure-jwt-secret-do-not-use-in-production',
  ADMIN_EMAIL: 'manager@gmail.com',
  ADMIN_PASSWORD: 'admin123',
};

export function loadConfig(env = process.env) {
  const isProd = env.NODE_ENV === 'production';

  if (isProd) {
    const missing = ['JWT_SECRET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'].filter((k) => !env[k]);
    if (missing.length) {
      throw new Error(`Missing required environment variables in production: ${missing.join(', ')}`);
    }
    if (env.JWT_SECRET.length < 16) {
      throw new Error('JWT_SECRET must be at least 16 characters in production.');
    }
  }

  const pick = (k) => env[k] || (isProd ? undefined : DEV_DEFAULTS[k]);

  // CORS_ORIGIN: comma separated origins. Unset => allow all (dev) / none (production).
  let corsOrigin;
  if (env.CORS_ORIGIN) {
    corsOrigin = env.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
    if (corsOrigin.includes('*')) corsOrigin = '*';
  } else {
    corsOrigin = isProd ? false : '*';
  }

  return {
    isProd,
    port: Number(env.PORT) || 5000,
    db: {
      host: env.DB_HOST || 'localhost',
      port: Number(env.DB_PORT) || 3306,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_DATABASE,
    },
    jwtSecret: pick('JWT_SECRET'),
    adminEmail: pick('ADMIN_EMAIL'),
    adminPassword: pick('ADMIN_PASSWORD'),
    corsOrigin,
    usingDevDefaults: !isProd && !(env.JWT_SECRET && env.ADMIN_EMAIL && env.ADMIN_PASSWORD),
  };
}
