import type { MigrationInterface, QueryRunner } from 'typeorm';

export class OfflineSync1761543600000 implements MigrationInterface {
  name = 'OfflineSync1761543600000';
  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE sync_operations (
        operation_id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        entity_type varchar(24) NOT NULL CHECK (entity_type IN ('survey','observation')),
        entity_id uuid NOT NULL, response jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_sync_operations_user_created ON sync_operations(user_id, created_at DESC);
      CREATE TABLE sync_changes (
        sequence bigserial PRIMARY KEY, owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        entity_type varchar(24) NOT NULL CHECK (entity_type IN ('survey','observation')),
        entity_id uuid NOT NULL, action varchar(16) NOT NULL CHECK (action IN ('upsert','delete')),
        revision integer NOT NULL CHECK (revision > 0), snapshot jsonb, created_at timestamptz NOT NULL DEFAULT now(),
        CHECK ((action = 'delete' AND snapshot IS NULL) OR (action = 'upsert' AND snapshot IS NOT NULL))
      );
      CREATE INDEX idx_sync_changes_owner_sequence ON sync_changes(owner_id, sequence);
      CREATE TABLE sync_conflicts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), operation_id uuid NOT NULL UNIQUE,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        entity_type varchar(24) NOT NULL CHECK (entity_type IN ('survey','observation')),
        entity_id uuid NOT NULL, client_base_revision integer NOT NULL CHECK (client_base_revision >= 0),
        server_revision integer NOT NULL CHECK (server_revision > 0), local_snapshot jsonb NOT NULL,
        server_snapshot jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_sync_conflicts_user_created ON sync_conflicts(user_id, created_at DESC);
    `);
  }
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS sync_conflicts; DROP TABLE IF EXISTS sync_changes; DROP TABLE IF EXISTS sync_operations;');
  }
}
