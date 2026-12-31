const REQUIRED = ['JWT_SECRET', 'ADMIN_EMAIL', 'ADMIN_PASSWORD'];

export function loadConfig(env = process.env) {
  const missing = REQUIRED.filter((key) => !env[key]);
  if (missing.length) throw new Error(`Set ${missing.join(', ')} in backend/.env (see backend/.env.example).`);

  if (env.NODE_ENV === 'production') {
    const placeholders = REQUIRED.filter((key) => env[key].startsWith('replace_with'));
    if (placeholders.length) throw new Error(`Replace the example value of ${placeholders.join(', ')}.`);
    if (env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET needs at least 32 characters.');
  }

  return {
    port: Number(env.PORT) || 5000,
    db: {
      host: env.DB_HOST || 'localhost',
      port: Number(env.DB_PORT) || 3306,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_DATABASE,
    },
    jwtSecret: env.JWT_SECRET,
    adminEmail: env.ADMIN_EMAIL,
    adminPassword: env.ADMIN_PASSWORD,
    corsOrigins: (env.CORS_ORIGIN ?? '').split(',').map((origin) => origin.trim()).filter(Boolean),
  };
}
