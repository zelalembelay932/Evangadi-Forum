-- Add Google authentication support without recreating or deleting existing tables.
ALTER TABLE users
MODIFY COLUMN password_hash VARCHAR(255) NULL,
ADD COLUMN google_sub VARCHAR(255) NULL,
ADD UNIQUE KEY uq_users_google_sub (google_sub);
