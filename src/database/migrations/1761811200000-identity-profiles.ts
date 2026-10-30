import type { MigrationInterface, QueryRunner } from 'typeorm';

export class IdentityProfiles1761811200000 implements MigrationInterface {
  name = 'IdentityProfiles1761811200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
      ALTER TABLE users ADD COLUMN phone_e164 varchar(16),
        ADD COLUMN given_name varchar(80) NOT NULL DEFAULT '',
        ADD COLUMN family_name varchar(80) NOT NULL DEFAULT '',
        ADD COLUMN terms_accepted_at timestamptz,
        ADD COLUMN terms_version varchar(24);
      CREATE UNIQUE INDEX uq_users_phone_e164 ON users(phone_e164) WHERE phone_e164 IS NOT NULL;
      ALTER TABLE users ADD CONSTRAINT ck_users_login_identifier CHECK (email IS NOT NULL OR phone_e164 IS NOT NULL);

      CREATE TABLE user_profiles (
        user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        academic_title varchar(160) NOT NULL DEFAULT '', institution varchar(200) NOT NULL DEFAULT '',
        department varchar(200) NOT NULL DEFAULT '', professional_email varchar(254),
        primary_region varchar(120) NOT NULL DEFAULT '', secondary_regions jsonb NOT NULL DEFAULT '[]'::jsonb,
        official_languages jsonb NOT NULL DEFAULT '[]'::jsonb, local_languages jsonb NOT NULL DEFAULT '[]'::jsonb,
        expertise_domains jsonb NOT NULL DEFAULT '[]'::jsonb, emergency_contact varchar(32),
        professional_status varchar(24) NOT NULL DEFAULT 'unverified'
          CHECK (professional_status IN ('unverified','pending','verified','rejected')),
        profile_photo_key varchar(512), profile_photo_mime_type varchar(64),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      INSERT INTO user_profiles(user_id) SELECT id FROM users;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS user_profiles;
      ALTER TABLE users DROP CONSTRAINT IF EXISTS ck_users_login_identifier;
      DROP INDEX IF EXISTS uq_users_phone_e164;
      ALTER TABLE users DROP COLUMN IF EXISTS terms_version, DROP COLUMN IF EXISTS terms_accepted_at,
        DROP COLUMN IF EXISTS family_name, DROP COLUMN IF EXISTS given_name, DROP COLUMN IF EXISTS phone_e164;
      ALTER TABLE users ALTER COLUMN email SET NOT NULL;
    `);
  }
}
