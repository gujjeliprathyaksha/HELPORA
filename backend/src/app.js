const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const api = require('./routes/api');

const app = express();
app.disable('x-powered-by');
app.use(helmet());
const origins = new Set([
  process.env.FRONTEND_BASE_URL || process.env.CLIENT_URL || 'http://127.0.0.1:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
]);
app.use(cors({
  origin(origin, callback) {
    if (!origin || origins.has(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS'));
  },
}));
app.use(express.json({ limit: '100kb' }));
app.use('/api', api);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
