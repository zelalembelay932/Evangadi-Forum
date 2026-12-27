-- Add password-reset fields without recreating or deleting existing tables.
ALTER TABLE users
ADD COLUMN reset_token_hash CHAR(64) NULL,
ADD COLUMN reset_token_expires_at DATETIME NULL,
ADD INDEX idx_users_reset_token_hash (reset_token_hash);
