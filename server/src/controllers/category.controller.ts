import { Request, Response } from 'express';
import * as categoryService from '../services/category.service';
import { CategoryType } from '../types/domain';
import { sendSuccess } from '../utils/ApiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const listCategories = asyncHandler(async (req: Request, res: Response) => {
  const type = req.query.type as CategoryType | undefined;
  const categories = await categoryService.listCategories(req.user!.id, type);
  sendSuccess(res, { data: categories });
});

export const createCategory = asyncHandler(async (req: Request, res: Response) => {
  const category = await categoryService.createCategory(req.user!.id, req.body);
  sendSuccess(res, {
    statusCode: 201,
    message: 'Category created',
    data: category
  });
});

export const updateCategory = asyncHandler(async (req: Request, res: Response) => {
  const category = await categoryService.updateCategory(
    req.user!.id,
    req.params.id,
    req.body
  );
  sendSuccess(res, {
    message: 'Category updated',
    data: category
  });
});

export const deleteCategory = asyncHandler(async (req: Request, res: Response) => {
  await categoryService.deleteCategory(req.user!.id, req.params.id);
  sendSuccess(res, {
    message: 'Category deleted',
    data: null
  });
});
