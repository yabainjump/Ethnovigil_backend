import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { SyncChangeEntity, SyncOperationEntity } from '../database/entities.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';

export type OperationResponse = {
  operationId: string; entityType: 'survey' | 'observation'; entityId: string;
  status: 'accepted' | 'rejected' | 'conflict'; serverRevision?: number;
  code?: string; serverSnapshot?: Record<string, unknown>;
};

@Injectable()
export class SyncRepository {
  constructor(private readonly dataSource: DataSource) {}

  processOperation(operationId: string, userId: string, entityType: OperationResponse['entityType'], entityId: string,
    work: (manager: EntityManager) => Promise<OperationResponse>): Promise<OperationResponse> {
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [operationId]);
      const previous = await manager.findOneBy(SyncOperationEntity, { operationId });
      if (previous) {
        if (previous.userId !== userId || previous.entityType !== entityType || previous.entityId !== entityId) {
          throw new Error('Operation identifier collision');
        }
        const previousResponse = previous.response as OperationResponse;
        if (previousResponse.status !== 'rejected') return previousResponse;
        const retriedResponse = await work(manager);
        previous.entityType = retriedResponse.entityType;
        previous.entityId = retriedResponse.entityId;
        previous.response = retriedResponse as unknown as Record<string, unknown>;
        await manager.save(SyncOperationEntity, previous);
        return retriedResponse;
      }
      const response = await work(manager);
      await manager.save(SyncOperationEntity, Object.assign(new SyncOperationEntity(), {
        operationId, userId, entityType: response.entityType, entityId: response.entityId,
        response: response as unknown as Record<string, unknown>,
      }));
      return response;
    });
  }

  async pull(user: AuthenticatedUser, cursor: number, limit: number): Promise<{ changes: SyncChangeEntity[]; nextCursor: string; hasMore: boolean }> {
    const highWatermarkRows = await this.dataSource.query<Array<{ maximum: string }>>('SELECT COALESCE(MAX(sequence), 0)::text AS maximum FROM sync_changes');
    const highWatermark = Number(highWatermarkRows[0]?.maximum ?? 0);
    const parameters: unknown[] = [cursor, highWatermark, limit + 1];
    const ownerClause = user.role === 'collector' ? 'AND owner_id = $4' : '';
    if (user.role === 'collector') parameters.push(user.id);
    const rows = await this.dataSource.query<Array<Record<string, unknown>>>(
      `SELECT sequence::text, owner_id, entity_type, entity_id, action, revision, snapshot, created_at
       FROM sync_changes WHERE sequence > $1 AND sequence <= $2 ${ownerClause}
       ORDER BY sequence ASC LIMIT $3`, parameters,
    );
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit).map((row) => Object.assign(new SyncChangeEntity(), {
      sequence: String(row['sequence']), ownerId: String(row['owner_id']), entityType: row['entity_type'],
      entityId: String(row['entity_id']), action: row['action'], revision: Number(row['revision']),
      snapshot: row['snapshot'] as Record<string, unknown> | null, createdAt: new Date(String(row['created_at'])),
    }));
    const nextCursor = page.length ? page.at(-1)!.sequence : String(highWatermark);
    return { changes: page, nextCursor, hasMore };
  }
}
