import mongoose, { Document, Schema } from 'mongoose';

export type GoalCategory =
  | 'emergency_fund'
  | 'laptop'
  | 'education'
  | 'travel'
  | 'personal_savings'
  | 'other';

export type GoalStatus = 'active' | 'completed' | 'paused';

export interface IGoalContribution {
  _id?: mongoose.Types.ObjectId;
  amountPaise: number;
  note: string;
  date: Date;
}

export interface IFinancialGoal extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  title: string;
  category: GoalCategory;
  targetAmountPaise: number;
  savedAmountPaise: number;
  targetDate: Date | null;
  status: GoalStatus;
  contributions: IGoalContribution[];
  createdAt: Date;
  updatedAt: Date;
}

const contributionSchema = new Schema<IGoalContribution>(
  {
    amountPaise: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Contribution amount must be an integer in paise'
      }
    },
    note: {
      type: String,
      default: '',
      trim: true,
      maxlength: 200
    },
    date: {
      type: Date,
      default: Date.now
    }
  },
  { _id: true }
);

const financialGoalSchema = new Schema<IFinancialGoal>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    title: {
      type: String,
      required: [true, 'Goal title is required'],
      trim: true,
      minlength: 2,
      maxlength: 100
    },
    category: {
      type: String,
      enum: [
        'emergency_fund',
        'laptop',
        'education',
        'travel',
        'personal_savings',
        'other'
      ],
      default: 'personal_savings'
    },
    targetAmountPaise: {
      type: Number,
      required: true,
      min: [1, 'Target amount must be positive'],
      validate: {
        validator: Number.isInteger,
        message: 'Target amount must be an integer in paise'
      }
    },
    savedAmountPaise: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Saved amount must be an integer in paise'
      }
    },
    targetDate: {
      type: Date,
      default: null
    },
    status: {
      type: String,
      enum: ['active', 'completed', 'paused'],
      default: 'active'
    },
    contributions: {
      type: [contributionSchema],
      default: []
    }
  },
  { timestamps: true }
);

financialGoalSchema.index({ userId: 1, status: 1, createdAt: -1 });

export const FinancialGoal = mongoose.model<IFinancialGoal>(
  'FinancialGoal',
  financialGoalSchema
);
