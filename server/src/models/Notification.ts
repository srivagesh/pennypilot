import mongoose, { Document, Schema } from 'mongoose';

export type NotificationType =
  | 'budget_warning'
  | 'budget_exceeded'
  | 'recurring_due'
  | 'cashflow_shortage'
  | 'goal_milestone';

export interface INotification extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  relatedEntityId: mongoose.Types.ObjectId | null;
  dedupKey: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    type: {
      type: String,
      enum: [
        'budget_warning',
        'budget_exceeded',
        'recurring_due',
        'cashflow_shortage',
        'goal_milestone'
      ],
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500
    },
    isRead: {
      type: Boolean,
      default: false
    },
    relatedEntityId: {
      type: Schema.Types.ObjectId,
      default: null
    },
    dedupKey: {
      type: String,
      default: null
    }
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, dedupKey: 1 });

export const Notification = mongoose.model<INotification>(
  'Notification',
  notificationSchema
);
