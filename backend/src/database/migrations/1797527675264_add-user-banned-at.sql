-- Up Migration
ALTER TABLE "users" ADD COLUMN banned_at timestamptz;

-- Down Migration
ALTER TABLE "users" DROP COLUMN banned_at;