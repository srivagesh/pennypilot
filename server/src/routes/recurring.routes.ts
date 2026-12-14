import { Router } from 'express';
import * as recurringController from '../controllers/recurring.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { idParamSchema } from '../validators/common.validator';
import {
  createRecurringSchema,
  recordPaymentSchema,
  updateRecurringSchema
} from '../validators/recurring.validator';

const router = Router();

router.use(authenticate);
router.get('/', recurringController.listRecurring);
router.post('/', validate(createRecurringSchema), recurringController.createRecurring);
router.patch('/:id', validate(updateRecurringSchema), recurringController.updateRecurring);
router.post(
  '/:id/record-payment',
  validate(recordPaymentSchema),
  recurringController.recordPayment
);
router.get(
  '/:id/history',
  validate({ params: idParamSchema }),
  recurringController.getRecurringHistory
);
router.delete('/:id', validate({ params: idParamSchema }), recurringController.deleteRecurring);

export default router;
