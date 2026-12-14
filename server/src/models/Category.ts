import mongoose, { Document, Schema } from 'mongoose';

export type CategoryType = 'income' | 'expense';

export interface ICategory extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const categorySchema = new Schema<ICategory>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    name: {
      type: String,
      required: [true, 'Category name is required'],
      trim: true,
      minlength: 1,
      maxlength: 40
    },
    type: {
      type: String,
      enum: ['income', 'expense'],
      required: true
    },
    icon: {
      type: String,
      default: 'tag',
      trim: true
    },
    color: {
      type: String,
      default: '#10b981',
      match: [/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code']
    },
    isDefault: {
      type: Boolean,
      default: false
    }
  },
  { timestamps: true }
);

categorySchema.index({ userId: 1, name: 1, type: 1 }, { unique: true });

export const Category = mongoose.model<ICategory>('Category', categorySchema);
