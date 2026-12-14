import { Router } from 'express';
import { getDatabaseHealth } from '../config/db';
import analyticsRoutes from './analytics.routes';
import authRoutes from './auth.routes';
import budgetRoutes from './budget.routes';
import categoryRoutes from './category.routes';
import forecastRoutes from './forecast.routes';
import goalRoutes from './goal.routes';
import importExportRoutes from './importExport.routes';
import notificationRoutes from './notification.routes';
import recurringRoutes from './recurring.routes';
import transactionRoutes from './transaction.routes';
import userRoutes from './user.routes';

const router = Router();

router.get('/health', async (_req, res) => {
  const dbState = await getDatabaseHealth();
  res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      service: 'pennypilot-api',
      database: 'supabase-postgres',
      dbState,
      uptimeSeconds: Math.round(process.uptime())
    }
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/categories', categoryRoutes);
router.use('/transactions', transactionRoutes);
router.use('/budgets', budgetRoutes);
router.use('/goals', goalRoutes);
router.use('/recurring', recurringRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/forecast', forecastRoutes);
router.use('/import-export', importExportRoutes);
router.use('/notifications', notificationRoutes);

export default router;
