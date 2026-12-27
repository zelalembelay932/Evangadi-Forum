import express from 'express';
import {
  registerController,
  loginController,
  forgotPasswordController,
  resetPasswordController,
  googleAuthController,
} from '../controller/auth.controller.js';
import {
  registerValidation,
  loginValidation,
  forgotPasswordValidation,
  resetPasswordValidation,
  googleAuthValidation,
} from '../validations/auth.validation.js';

const router = express.Router();

const forgotPasswordAttempts = new Map();

const forgotPasswordRateLimit = (req, res, next) => {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const limit = 5;
  const attempts = (forgotPasswordAttempts.get(key) || []).filter(
    timestamp => now - timestamp < windowMs,
  );

  if (attempts.length >= limit) {
    return res.status(429).json({
      msg: 'Too many password-reset requests. Please try again later.',
    });
  }

  attempts.push(now);
  forgotPasswordAttempts.set(key, attempts);
  next();
};

/**
 * @route POST http://localhost:3777/api/auth/register
 * @desc Register a new user
 * @access Public
 */
router.post('/register', registerValidation, registerController);

/**
 * @route POST http://localhost:3777/api/auth/login
 * @desc Authenticate user and get token
 * @access Public
 */
router.post('/login', loginValidation, loginController);

router.post('/google', googleAuthValidation, googleAuthController);

// New feature start
router.post(
  '/forgot-password',
  forgotPasswordRateLimit,
  forgotPasswordValidation,
  forgotPasswordController,
);

router.post(
  '/reset-password/:token',
  resetPasswordValidation,
  resetPasswordController,
);
// New feature end

export default router;
