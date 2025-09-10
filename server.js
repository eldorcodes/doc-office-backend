// server.js
import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import path from 'path';
import { fileURLToPath } from 'url';
import compression from 'compression';

import convertRouter from './src/routes/convert.js';
import editRouter from './src/routes/edit.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Let Express honor X-Forwarded-* from Cloud Run
app.set('trust proxy', 1);

// Basic hardening / perf
app.use(cors()); // optionally pass { origin: ['https://yourapp.com'] }
app.use(compression());
app.use(express.json({ limit: '30mb' }));
app.use(morgan('tiny'));

// Health endpoints for Cloud Run
app.get('/healthz', (_, res) => res.status(200).send('ok'));
app.get('/readyz', (_, res) => res.status(200).send('ok'));

// Root
app.get('/', (_req, res) => res.json({ ok: true, name: 'doc-office-backend' }));

// Routers
app.use('/convert', convertRouter);
app.use('/edit', editRouter);

// Plain-text error handler (so Multer errors aren't HTML)
app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  const msg = err?.message || 'Server error';
  res.status(status).type('text/plain').send(msg);
});

// Start
const PORT = process.env.PORT || 8080;
app.listen(PORT, () => console.log('Backend listening on ' + PORT));