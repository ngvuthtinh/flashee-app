import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import './config/db';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/auth';
import productRoutes from './routes/product'
import webhookRoutes from './routes/webhook'
import cartRoutes from './routes/cart'
import orderRoutes from './routes/order'
import adminRoutes from './routes/admin';
import { googleConfig } from './config/google';
import redis from './config/redis';

const app = express();
const PORT = process.env['PORT'] ?? 3000;

app.use(cors({ origin: googleConfig.frontendUrl, credentials: true }));
// Webhook
app.use('/api/webhooks', webhookRoutes);
// Middleware parse JSON body
app.use(express.json());
//Midleware parse Cookie
app.use(cookieParser());
// Health check route - checks that the server is still alive
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/product', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);

app.use(errorHandler);

async function start() {
  await redis.connect();
  console.log('✅ Redis connected successfully');

  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('❌ Failed to start server:', err);
  process.exit(1);
});