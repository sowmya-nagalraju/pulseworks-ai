
import type { Types } from 'mongoose'
import type { UserRole } from '../models/User.js'

export interface AuthenticatedUser {
  _id: Types.ObjectId
  name: string
  email: string
  role: UserRole
  isActive: boolean
}
