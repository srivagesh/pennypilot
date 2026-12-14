import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query } from '../config/db';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

interface JwtPayload {
  sub: string;
  email: string;
}

const uuidCheck = z.string().uuid();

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

    if (!decoded?.sub || !uuidCheck.safeParse(decoded.sub).success) {
      throw new ApiError(401, 'Invalid token subject', 'UNAUTHORIZED');
    }

    const res = await query<{ id: string; email: string; name: string }>(
      `SELECT id, email, name FROM pennypilot.users WHERE id = $1`,
      [decoded.sub]
    );
    const user = res.rows[0];
    if (!user) {
      throw new ApiError(401, 'User account no longer exists', 'UNAUTHORIZED');
    }

    req.user = {
      id: user.id,
      email: user.email,
      name: user.name
    };

    next();
  }
);
