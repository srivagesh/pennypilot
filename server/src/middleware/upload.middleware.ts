import multer from 'multer';
import { ApiError } from '../utils/ApiError';

const ALLOWED_MIME_TYPES = new Set([
  'text/csv',
  'application/csv',
  'application/vnd.ms-excel',
  'text/plain'
]);

export const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024, // 2 MB cap
    files: 1
  },
  fileFilter: (_req, file, cb) => {
    const hasCsvExtension = file.originalname.toLowerCase().endsWith('.csv');
    const isAllowedMime = ALLOWED_MIME_TYPES.has(file.mimetype);
    if (!hasCsvExtension && !isAllowedMime) {
      return cb(
        new ApiError(400, 'Only CSV files (.csv) are allowed', 'INVALID_FILE_TYPE')
      );
    }
    cb(null, true);
  }
});
