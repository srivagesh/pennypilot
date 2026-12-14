import mongoose, { Document, Schema } from 'mongoose';

export type TransactionType = 'income' | 'expense';
export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer';

export interface ITransaction extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  type: TransactionType;
  amountPaise: number;
  categoryId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  paymentMethod: PaymentMethod;
  date: Date;
  isRecurring: boolean;
  recurringPaymentId: mongoose.Types.ObjectId | null;
  importBatchId: string | null;
  dedupFingerprint: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const transactionSchema = new Schema<ITransaction>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    type: {
      type: String,
      enum: ['income', 'expense'],
      required: true
    },
    amountPaise: {
      type: Number,
      required: true,
      min: [1, 'Amount must be greater than zero'],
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
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: 1,
      maxlength: 120
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500
    },
    paymentMethod: {
      type: String,
      enum: ['cash', 'upi', 'card', 'bank_transfer'],
      required: true
    },
    date: {
      type: Date,
      required: true
    },
    isRecurring: {
      type: Boolean,
      default: false
    },
    recurringPaymentId: {
      type: Schema.Types.ObjectId,
      ref: 'RecurringPayment',
      default: null
    },
    importBatchId: {
      type: String,
      default: null
    },
    dedupFingerprint: {
      type: String,
      default: null
    }
  },
  { timestamps: true }
);

transactionSchema.index({ userId: 1, date: -1 });
transactionSchema.index({ userId: 1, type: 1, date: -1 });
transactionSchema.index({ userId: 1, categoryId: 1, date: -1 });
transactionSchema.index({ userId: 1, dedupFingerprint: 1 });
transactionSchema.index({ userId: 1, recurringPaymentId: 1, date: -1 });

export const Transaction = mongoose.model<ITransaction>('Transaction', transactionSchema);
