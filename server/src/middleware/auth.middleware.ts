import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { User } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

interface JwtPayload {
  sub: string;
  email: string;
}

export const authenticate = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiError(401, 'Authentication required', 'UNAUTHORIZED');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new ApiError(401, 'Authentication token missing', 'UNAUTHORIZED');
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    } catch {
      throw new ApiError(401, 'Invalid or expired authentication token', 'UNAUTHORIZED');
    }

    if (!decoded?.sub || !mongoose.isValidObjectId(decoded.sub)) {
      throw new ApiError(401, 'Invalid token subject', 'UNAUTHORIZED');
    }

    const user = await User.findById(decoded.sub).select('_id email name');
    if (!user) {
      throw new ApiError(401, 'User account no longer exists', 'UNAUTHORIZED');
    }

    req.user = {
      id: user._id.toString(),
      objectId: user._id,
      email: user.email,
      name: user.name
    };

    next();
  }
);
