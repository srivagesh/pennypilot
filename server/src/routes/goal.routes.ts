import { Router } from 'express';
import * as goalController from '../controllers/goal.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { idParamSchema } from '../validators/common.validator';
import {
  contributeGoalSchema,
  createGoalSchema,
  updateGoalSchema
} from '../validators/goal.validator';

const router = Router();

router.use(authenticate);
router.get('/', goalController.listGoals);
router.post('/', validate(createGoalSchema), goalController.createGoal);
router.patch('/:id', validate(updateGoalSchema), goalController.updateGoal);
router.post('/:id/contribute', validate(contributeGoalSchema), goalController.contributeGoal);
router.delete('/:id', validate({ params: idParamSchema }), goalController.deleteGoal);

export default router;
