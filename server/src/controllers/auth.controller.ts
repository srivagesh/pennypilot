import { Request, Response } from 'express';
import * as authService from '../services/auth.service';
import { sendSuccess } from '../utils/ApiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const register = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.registerUser(req.body);
  sendSuccess(res, {
    statusCode: 201,
    message: 'Account created successfully',
    data: result
  });
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const result = await authService.loginUser(req.body);
  sendSuccess(res, {
    message: 'Logged in successfully',
    data: result
  });
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getProfile(req.user!.objectId);
  sendSuccess(res, { data: { user } });
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.updateProfile(req.user!.objectId, req.body);
  sendSuccess(res, {
    message: 'Profile updated successfully',
    data: { user }
  });
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  await authService.changePassword(req.user!.objectId, req.body);
  sendSuccess(res, {
    message: 'Password updated successfully',
    data: null
  });
});
