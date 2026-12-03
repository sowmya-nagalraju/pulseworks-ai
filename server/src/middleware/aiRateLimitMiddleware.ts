
import { rateLimit } from 'express-rate-limit'

export const aiRateLimitMiddleware = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 5,

  standardHeaders: true,

  legacyHeaders: false,

  keyGenerator: (req) => {
    return req.user?._id.toString() ?? 'unauthenticated'
  },

  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message:
        'AI summary limit reached. You can try again after 15 minutes.',
    })
  },
})
