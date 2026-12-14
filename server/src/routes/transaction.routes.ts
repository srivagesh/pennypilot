import { Router } from 'express';
import * as transactionController from '../controllers/transaction.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { idParamSchema } from '../validators/common.validator';
import {
  createTransactionSchema,
  listTransactionsSchema,
  updateTransactionSchema
} from '../validators/transaction.validator';

const router = Router();

router.use(authenticate);
router.get('/', validate(listTransactionsSchema), transactionController.listTransactions);
router.get('/:id', validate({ params: idParamSchema }), transactionController.getTransaction);
router.post('/', validate(createTransactionSchema), transactionController.createTransaction);
router.patch('/:id', validate(updateTransactionSchema), transactionController.updateTransaction);
router.delete('/:id', validate({ params: idParamSchema }), transactionController.deleteTransaction);

export default router;
