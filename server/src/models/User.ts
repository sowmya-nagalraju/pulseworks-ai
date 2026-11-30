
import { Schema, model } from 'mongoose'

export interface IUser {
  name: string
  email: string
  role: 'admin' | 'manager' | 'member'
  isActive: boolean
  createdAt?: Date
  updatedAt?: Date
}

const userSchema = new Schema<IUser>(
  {
    name: {
      type: String,
      required: [true, 'User name is required'],
      trim: true,
      minlength: 2,
      maxlength: 80,
    },

    email: {
      type: String,
      required: [true, 'Email address is required'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },

    role: {
      type: String,
      enum: ['admin', 'manager', 'member'],
      default: 'member',
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
)

export const User = model<IUser>('User', userSchema)
