import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { createRoutes } from './routes.js';

const digest = (text) => crypto.createHash('sha256').update(String(text)).digest();
const safeEqual = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

export function createApp({ store, config, clock, logger = console }) {
  const app = express();
  app.disable('x-powered-by');
  if (config.corsOrigins.length) app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json({ limit: '100kb' }));
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const verifyToken = (req, res, next) => {
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (!token || scheme.toLowerCase() !== 'bearer') return res.status(401).json({ message: 'Log in first.' });
    try {
      req.user = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }).user;
    } catch {
      return res.status(403).json({ message: 'The login has expired or is not valid. Log in again.' });
    }
    next();
  };
  const requireAdmin = (req, res, next) => {
    if (req.user?.role !== 'admin') return res.status(403).json({ message: 'Only the manager can do this.' });
    next();
  };

  // After ten failed tries nobody can go on guessing for a quarter of an hour.
  const limitFailures = (message) =>
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10,
      skipSuccessfulRequests: true,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { success: false, message },
    });
  const limitFailedLogins = limitFailures('Too many failed logins. Try again in 15 minutes.');
  const limitFailedSearches = limitFailures('Too many failed tries. Try again in 15 minutes.');

  app.post('/api/admin-login', limitFailedLogins, (req, res) => {
    const { email, password } = req.body ?? {};
    const emailMatches = safeEqual(email, config.adminEmail);
    const passwordMatches = safeEqual(password, config.adminPassword);
    if (!emailMatches || !passwordMatches) {
      return res.status(401).json({ success: false, message: 'Email or password is wrong.' });
    }
    const token = jwt.sign({ user: { email: config.adminEmail, role: 'admin' } }, config.jwtSecret, {
      expiresIn: '1h',
      algorithm: 'HS256',
    });
    res.json({ success: true, token });
  });

  for (const { method, path, admin, guessable, handle } of createRoutes({ store, clock })) {
    const guards = [...(admin ? [verifyToken, requireAdmin] : []), ...(guessable ? [limitFailedSearches] : [])];
    app[method.toLowerCase()](path, guards, async (req, res) => {
      const { status, body } = await handle({ params: req.params, query: req.query, body: req.body ?? {} });
      res.status(status).json(body);
    });
  }

  app.use('/api', (req, res) => res.status(404).json({ message: 'Not found.' }));

  // Four parameters tell Express that this handles errors.
  app.use((error, req, res, next) => {
    const status = error.status ?? 500;
    if (status >= 500) logger.error(error);
    const message = status === 500 ? 'The server could not finish this request.' : error.message;
    res.status(status).json({ message });
  });

  return app;
}
