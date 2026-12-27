import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { safeExecute } from '../../../../db/config.js';
import { sendPasswordResetEmail } from '../../../utils/email/password-reset-email.js';
import {
  BadRequestError,
  UnauthenticatedError,
} from '../../../utils/errors/index.js';

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1d';

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

const normalizeEmail = email => email.trim().toLowerCase();

export const generateApplicationToken = user => {
  const payload = {
    id: user.user_id,
    firstName: user.first_name,
    lastName: user.last_name,
  };

  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
};

export const toApplicationUser = user => ({
  id: user.user_id,
  firstName: user.first_name,
  lastName: user.last_name,
  email: user.email,
});

/**
 * Checks if a user exists by email.
 *
 * @param {string} email - The email to check.
 * @returns {Promise<boolean>} True if the user exists, false otherwise.
 */

export const checkUserExists = async email => {
  const normalizedEmail = normalizeEmail(email);
  const sql = 'SELECT user_id FROM users WHERE email = ? LIMIT 1';
  const rows = await safeExecute(sql, [normalizedEmail]);
  return rows.length > 0;
};

/**
 * Registers a new user in the database.
 *
 * @param {Object} userData - The user data.
 * @param {string} userData.firstName - The first name.
 * @param {string} userData.lastName - The last name.
 * @param {string} userData.email - The email address.
 * @param {string} userData.password - The plain text password.
 * @returns {Promise<Object>} The created user object (without password).
 */
export const registerService = async ({
  firstName,
  lastName,
  email,
  password,
}) => {
  const normalizedEmail = normalizeEmail(email);
  const userExists = await checkUserExists(normalizedEmail);
  if (userExists) {
    throw new BadRequestError('User already exists with this email.');
  }

  // every time we call bcrypt.genSalt, it generates a new random salt string.
  const salt = await bcrypt.genSalt(10); // generates a unique random salt each call
  const hashedPassword = await bcrypt.hash(password, salt);
  const sql =
    'INSERT INTO users (first_name, last_name, email, password_hash) VALUES (?, ?, ?, ?)';
  let result;
  try {
    result = await safeExecute(sql, [
      firstName,
      lastName,
      normalizedEmail,
      hashedPassword,
    ]);
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      throw new BadRequestError('User already exists with this email.');
    }
    throw error;
  }

  return {
    id: result.insertId,
    firstName,
    lastName,
    email: normalizedEmail,
  };
};

/**
 * Authenticates a user and generates a JWT token.
 *
 * @param {Object} credentials - The login credentials.
 * @param {string} credentials.email - The user's email.
 * @param {string} credentials.password - The user's plain text password.
 * @returns {Promise<Object>} An object containing the user and token.
 * @throws {UnauthenticatedError} If authentication fails.
 */
export const loginService = async ({ email, password }) => {
  const normalizedEmail = normalizeEmail(email);
  const sql =
    'SELECT user_id, first_name, last_name, email, password_hash FROM users WHERE email = ? LIMIT 1';
  const rows = await safeExecute(sql, [normalizedEmail]);

  if (rows.length === 0) {
    throw new UnauthenticatedError('Invalid email or password');
  }

  const user = rows[0];
  if (!user.password_hash) {
    throw new UnauthenticatedError(
      'This account uses Google sign-in. Continue with Google to sign in.',
    );
  }

  const isMatch = await bcrypt.compare(password, user.password_hash);

  if (!isMatch) {
    throw new UnauthenticatedError('Invalid email or password');
  }

  const payload = {
    id: user.user_id,
    firstName: user.first_name,
    lastName: user.last_name,
  };

  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

  return {
    user: {
      id: user.user_id,
      firstName: user.first_name,
      lastName: user.last_name,
      email: user.email,
    },
    token,
  };
};

// New feature start
export const forgotPasswordService = async email => {
  const normalizedEmail = normalizeEmail(email);
  const publicMessage =
    'If that email address is registered, a password-reset link has been sent.';

  const sql =
    'SELECT user_id, email FROM users WHERE email = ? LIMIT 1';
  const rows = await safeExecute(sql, [normalizedEmail]);

  if (rows.length > 0) {
    // Generate a new random token and store only its SHA-256 hash.
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenHash = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');

    const updateSql =
      'UPDATE users SET reset_token_hash = ?, reset_token_expires_at = UTC_TIMESTAMP() + INTERVAL 5 MINUTE WHERE user_id = ?';
    await safeExecute(updateSql, [resetTokenHash, rows[0].user_id]);

    try {
      await sendPasswordResetEmail({
        email: rows[0].email,
        resetToken,
      });
    } catch (error) {
      // Do not reveal delivery problems or account existence to the API caller.
      // Log only the safe SMTP error code/message, never SMTP credentials or the reset token.
      console.error(
        'Password reset email could not be sent:',
        error.code || 'SMTP error',
        error.command || '',
        error.message || 'Unknown SMTP error',
      );
      await safeExecute(
        'UPDATE users SET reset_token_hash = NULL, reset_token_expires_at = NULL WHERE user_id = ?',
        [rows[0].user_id],
      );
    }
  }

  return { message: publicMessage };
};

export const resetPasswordService = async (token, newPassword) => {
  if (!token || !token.trim()) {
    throw new BadRequestError('Reset token is required.');
  }

  if (!newPassword || !newPassword.trim()) {
    throw new BadRequestError('New password is required.');
  }

  const resetTokenHash = crypto
    .createHash('sha256')
    .update(token.trim())
    .digest('hex');

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(newPassword, salt);

  // This update is atomic: the hash and unexpired time must match, and success clears both fields.
  const sql =
    'UPDATE users SET password_hash = ?, reset_token_hash = NULL, reset_token_expires_at = NULL WHERE reset_token_hash = ? AND reset_token_expires_at IS NOT NULL AND reset_token_expires_at >= UTC_TIMESTAMP()';
  const result = await safeExecute(sql, [hashedPassword, resetTokenHash]);

  if (!result.affectedRows || result.affectedRows !== 1) {
    throw new BadRequestError(
      'This reset link is invalid or has expired. Please request a new one.',
    );
  }

  return {
    message: 'Password reset successfully. You can now sign in with your new password.',
  };
};
// New feature end
