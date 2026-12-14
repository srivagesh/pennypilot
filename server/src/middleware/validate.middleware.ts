import { NextFunction, Request, Response } from 'express';
import { ZodObject, ZodRawShape, ZodTypeAny } from 'zod';
import { ApiError } from '../utils/ApiError';

interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

type SchemaInput = ZodObject<ZodRawShape> | ValidationSchemas;

function isZodSchema(input: SchemaInput): input is ZodObject<ZodRawShape> {
  return 'safeParse' in input && typeof input.safeParse === 'function';
}

export function validate(schemaOrMap: SchemaInput) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const fieldErrors: Array<{ field: string; message: string }> = [];

    if (isZodSchema(schemaOrMap)) {
      const result = schemaOrMap.safeParse({
        body: req.body,
        query: req.query,
        params: req.params
      });

      if (!result.success) {
        for (const issue of result.error.issues) {
          fieldErrors.push({
            field: issue.path.slice(1).join('.') || issue.path.join('.') || 'request',
            message: issue.message
          });
        }
        return next(
          new ApiError(400, 'Validation failed', 'VALIDATION_ERROR', fieldErrors)
        );
      }

      if (result.data.body !== undefined) req.body = result.data.body;
      if (result.data.query !== undefined) req.query = result.data.query;
      if (result.data.params !== undefined) req.params = result.data.params;
      return next();
    }

    if (schemaOrMap.params) {
      const result = schemaOrMap.params.safeParse(req.params);
      if (!result.success) {
        for (const issue of result.error.issues) {
          fieldErrors.push({
            field: issue.path.join('.') || 'params',
            message: issue.message
          });
        }
      } else {
        req.params = result.data;
      }
    }

    if (schemaOrMap.query) {
      const result = schemaOrMap.query.safeParse(req.query);
      if (!result.success) {
        for (const issue of result.error.issues) {
          fieldErrors.push({
            field: issue.path.join('.') || 'query',
            message: issue.message
          });
        }
      } else {
        req.query = result.data;
      }
    }

    if (schemaOrMap.body) {
      const result = schemaOrMap.body.safeParse(req.body);
      if (!result.success) {
        for (const issue of result.error.issues) {
          fieldErrors.push({
            field: issue.path.join('.') || 'body',
            message: issue.message
          });
        }
      } else {
        req.body = result.data;
      }
    }

    if (fieldErrors.length > 0) {
      return next(
        new ApiError(400, 'Validation failed', 'VALIDATION_ERROR', fieldErrors)
      );
    }

    next();
  };
}
