import mongoose from 'mongoose';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        objectId: mongoose.Types.ObjectId;
        email: string;
        name: string;
      };
    }
  }
}

export {};
