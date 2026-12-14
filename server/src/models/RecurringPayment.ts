import mongoose, { Document, Schema } from 'mongoose';
import { PaymentMethod, TransactionType } from './Transaction';
import { RecurringFrequency } from '../utils/date';

export type RecurringKind = 'rent' | 'subscription' | 'bill' | 'emi' | 'income' | 'other';

export interface IRecurringPayment extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  title: string;
  kind: RecurringKind;
  type: TransactionType;
  amountPaise: number;
  categoryId: mongoose.Types.ObjectId;
  paymentMethod: PaymentMethod;
  frequency: RecurringFrequency;
  startDate: Date;
  nextDueDate: Date;
  lastPaidDate: Date | null;
  reminderDaysBefore: number;
  isActive: boolean;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const recurringPaymentSchema = new Schema<IRecurringPayment>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    title: {
      type: String,
      required: [true, 'Recurring payment title is required'],
      trim: true,
      maxlength: 120
    },
    kind: {
      type: String,
      enum: ['rent', 'subscription', 'bill', 'emi', 'income', 'other'],
      default: 'subscription'
    },
    type: {
      type: String,
      enum: ['income', 'expense'],
      default: 'expense'
    },
    amountPaise: {
      type: Number,
      required: true,
      min: [1, 'Amount must be positive'],
      validate: {
        validator: Number.isInteger,
        message: 'Amount must be an integer in paise'
      }
    },
    categoryId: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true
    },
    paymentMethod: {
      type: String,
      enum: ['cash', 'upi', 'card', 'bank_transfer'],
      required: true
    },
    frequency: {
      type: String,
      enum: ['weekly', 'monthly', 'quarterly', 'yearly'],
      required: true
    },
    startDate: {
      type: Date,
      required: true
    },
    nextDueDate: {
      type: Date,
      required: true
    },
    lastPaidDate: {
      type: Date,
      default: null
    },
    reminderDaysBefore: {
      type: Number,
      default: 3,
      min: 0,
      max: 30
    },
    isActive: {
      type: Boolean,
      default: true
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300
    }
  },
  { timestamps: true }
);

recurringPaymentSchema.index({ userId: 1, isActive: 1, nextDueDate: 1 });

export const RecurringPayment = mongoose.model<IRecurringPayment>(
  'RecurringPayment',
  recurringPaymentSchema
);
