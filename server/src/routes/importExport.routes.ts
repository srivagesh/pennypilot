import { Router } from 'express';
import * as importExportController from '../controllers/importExport.controller';
import { authenticate } from '../middleware/auth.middleware';
import { csvUpload } from '../middleware/upload.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  commitCsvImportSchema,
  exportQuerySchema
} from '../validators/importExport.validator';

const router = Router();

router.use(authenticate);
router.post('/csv/preview', csvUpload.single('file'), importExportController.previewCsv);
router.post('/csv/commit', validate(commitCsvImportSchema), importExportController.commitCsv);
router.get(
  '/transactions.csv',
  validate(exportQuerySchema),
  importExportController.exportTransactionsCsv
);
router.get(
  '/report.csv',
  validate(exportQuerySchema),
  importExportController.exportReportCsv
);

export default router;
