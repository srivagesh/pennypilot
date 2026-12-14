import { Router } from 'express';
import * as budgetController from '../controllers/budget.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  createBudgetSchema,
  listBudgetsSchema,
  updateBudgetSchema
} from '../validators/budget.validator';
import { idParamSchema } from '../validators/common.validator';

const router = Router();

router.use(authenticate);
router.get('/', validate(listBudgetsSchema), budgetController.listBudgets);
router.post('/', validate(createBudgetSchema), budgetController.createBudget);
router.patch('/:id', validate(updateBudgetSchema), budgetController.updateBudget);
router.delete('/:id', validate({ params: idParamSchema }), budgetController.deleteBudget);

export default router;
