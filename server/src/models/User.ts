import mongoose, { Document, Schema } from 'mongoose';

export type ThemePreference = 'light' | 'dark' | 'system';

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  currency: string;
  monthlyIncomeTargetPaise: number;
  themePreference: ThemePreference;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Invalid email address']
    },
    passwordHash: {
      type: String,
      required: true,
      select: false
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true
    },
    monthlyIncomeTargetPaise: {
      type: Number,
      default: 0,
      min: [0, 'Monthly income target cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Amount must be stored as an integer in paise'
      }
    },
    themePreference: {
      type: String,
      enum: ['light', 'dark', 'system'],
      default: 'system'
    }
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', userSchema);
