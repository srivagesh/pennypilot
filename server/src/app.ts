import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { connectDatabase } from './config/db';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import { apiRateLimiter } from './middleware/rateLimit.middleware';
import apiRoutes from './routes';
import { sanitizeNoSqlPayload } from './utils/sanitize';

const app = express();

app.set('trust proxy', 1);
app.use(helmet());

const allowedOrigins = env.CLIENT_URL.split(',').map((o) => o.trim());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app')) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

if (env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Strip Mongo operator keys ($ / .) from incoming payloads
app.use((req, _res, next) => {
  sanitizeNoSqlPayload(req.body);
  sanitizeNoSqlPayload(req.query);
  sanitizeNoSqlPayload(req.params);
  next();
});

// Ensure MongoDB is connected in serverless runtimes (skip health check so it can report status)
app.use('/api/v1', async (req, _res, next) => {
  if (req.path === '/health') return next();
  try {
    await connectDatabase();
    next();
  } catch (err) {
    next(err);
  }
});

app.use('/api', apiRateLimiter);
app.use('/api/v1', apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
