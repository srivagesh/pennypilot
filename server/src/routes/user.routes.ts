import { Router } from 'express';
import * as authController from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  changePasswordSchema,
  updateProfileSchema
} from '../validators/auth.validator';

const router = Router();

router.use(authenticate);
router.patch('/profile', validate(updateProfileSchema), authController.updateProfile);
router.patch('/password', validate(changePasswordSchema), authController.changePassword);

export default router;
