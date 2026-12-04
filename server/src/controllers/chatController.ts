
import type { RequestHandler } from 'express'
import mongoose from 'mongoose'

import { Message } from '../models/Message.js'
import { User } from '../models/User.js'

import type { SendMessageInput } from '../schemas/chatSchema.js'

// GET ACTIVE WORKSPACE MEMBERS
export const getChatUsers: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }
    console.log('[CHAT USERS DIAGNOSTIC]', {
  authenticatedName: req.user.name,
  authenticatedId: req.user._id.toString(),
})
    const users = await User.find({
      isActive: true,
      _id: { $ne: req.user._id },
    })
      .select('_id name role')
      .sort({ name: 1 })
      .lean()

    res.status(200).json({
      success: true,
      data: users.map((user) => ({
        id: user._id.toString(),
        name: user.name,
        role: user.role,
      })),
    })
  } catch (error) {
    next(error)
  }
}

// GET PRIVATE CONVERSATION HISTORY
export const getConversation: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    const userId = req.params.userId

    if (!mongoose.isValidObjectId(userId)) {
      res.status(400).json({
        success: false,
        message: 'Invalid user ID',
      })
      return
    }

    const otherUser = await User.findOne({
      _id: userId,
      isActive: true,
    }).select('_id')

    if (!otherUser) {
      res.status(404).json({
        success: false,
        message: 'Workspace member not found',
      })
      return
    }

    const currentUserId = req.user._id

    const messages = await Message.find({
      $or: [
        {
          senderId: currentUserId,
          recipientId: otherUser._id,
        },
        {
          senderId: otherUser._id,
          recipientId: currentUserId,
        },
      ],
    })
      .sort({ createdAt: 1 })
      .limit(200)
      .lean()

    // Mark received messages as read.
    await Message.updateMany(
      {
        senderId: otherUser._id,
        recipientId: currentUserId,
        readAt: null,
      },
      {
        $set: { readAt: new Date() },
      }
    )

    res.status(200).json({
      success: true,
      data: messages.map((message) => ({
        id: message._id.toString(),
        senderId: message.senderId.toString(),
        recipientId: message.recipientId.toString(),
        content: message.content,
        readAt:
          message.senderId.toString() === currentUserId.toString()
            ? message.readAt
            : message.readAt ?? new Date(),
        createdAt: message.createdAt,
      })),
    })
  } catch (error) {
    next(error)
  }
}

// SEND PRIVATE MESSAGE
export const sendMessage: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    const messageData = req.body as SendMessageInput

    if (messageData.recipientId === req.user._id.toString()) {
      res.status(400).json({
        success: false,
        message: 'You cannot send a message to yourself',
      })
      return
    }

    const recipient = await User.findOne({
      _id: messageData.recipientId,
      isActive: true,
    }).select('_id')

    if (!recipient) {
      res.status(404).json({
        success: false,
        message: 'Recipient not found or inactive',
      })
      return
    }

    const message = await Message.create({
      senderId: req.user._id,
      recipientId: recipient._id,
      content: messageData.content,
      readAt: null,
    })

    res.status(201).json({
      success: true,
      message: 'Message sent successfully',
      data: {
        id: message._id.toString(),
        senderId: message.senderId.toString(),
        recipientId: message.recipientId.toString(),
        content: message.content,
        readAt: message.readAt,
        createdAt: message.createdAt,
      },
    })
  } catch (error) {
    next(error)
  }
}

// GET UNREAD MESSAGE COUNT
export const getUnreadCount: RequestHandler = async (
  req,
  res,
  next
) => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: 'Authentication required',
      })
      return
    }

    const count = await Message.countDocuments({
      recipientId: req.user._id,
      readAt: null,
    })

    res.status(200).json({
      success: true,
      data: { count },
    })
  } catch (error) {
    next(error)
  }
}
