import mongoose, { Document, Schema } from 'mongoose';

export interface IBudget extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  categoryId: mongoose.Types.ObjectId;
  month: number;
  year: number;
  limitPaise: number;
  alertThresholdPercent: number;
  createdAt: Date;
  updatedAt: Date;
}

const budgetSchema = new Schema<IBudget>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12,
      validate: {
        validator: Number.isInteger,
        message: 'Month must be an integer between 1 and 12'
      }
    },
    year: {
      type: Number,
      required: true,
      min: 2000,
      max: 2100,
      validate: {
        validator: Number.isInteger,
        message: 'Year must be an integer'
      }
    },
    limitPaise: {
      type: Number,
      required: true,
      min: [1, 'Budget limit must be positive'],
      validate: {
        validator: Number.isInteger,
        message: 'Budget limit must be an integer in paise'
      }
    },
    alertThresholdPercent: {
      type: Number,
      default: 80,
      min: 1,
      max: 100
    }
  },
  { timestamps: true }
);

budgetSchema.index({ userId: 1, categoryId: 1, month: 1, year: 1 }, { unique: true });

export const Budget = mongoose.model<IBudget>('Budget', budgetSchema);
