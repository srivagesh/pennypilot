import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  dashboardQuerySchema,
  reportQuerySchema
} from '../validators/analytics.validator';

const router = Router();

router.use(authenticate);
router.get('/dashboard', validate(dashboardQuerySchema), analyticsController.getDashboard);
router.get('/reports', validate(reportQuerySchema), analyticsController.getReports);

export default router;
