-- Drop unused email verification and password reset tables from existing Cloudflare D1 / SQLite databases

DROP INDEX IF EXISTS idx_email_verifications_user_id;
DROP INDEX IF EXISTS idx_password_resets_token_hash;
DROP INDEX IF EXISTS idx_password_resets_user_id;

DROP TABLE IF EXISTS email_verifications;
DROP TABLE IF EXISTS password_resets;
