import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { LocalityEntity } from '../database/entities.js';
import { AREA_KINDS, parentKindOf } from './area-kinds.js';
import type { LocalitiesRepository } from './localities.repository.js';
import { LocalitiesService } from './localities.service.js';

/**
 * Découpage administratif en cascade (ADR-0021 amendé). Le rattachement est vérifié dans le service et pas
 * seulement en base : la contrainte SQL protège la table, le service rend une réponse compréhensible.
 */
const user = { id: 'admin-1', role: 'admin' } as never;

function repositoryWith(rows: Array<Partial<LocalityEntity>>): { repository: LocalitiesRepository; saved: Array<Partial<LocalityEntity>> } {
  const saved: Array<Partial<LocalityEntity>> = [];
  const repository = {
    list: async () => rows as LocalityEntity[],
    findOrFail: async (id: string) => {
      const found = rows.find((row) => row.id === id);
      if (!found) throw new NotFoundException('Locality not found');
      return found as LocalityEntity;
    },
    // Comme TypeORM : l'entité enregistrée est rendue, complétée de ce que la base aurait posé elle-même. Les
    // valeurs par défaut ne comblent que ce qui manque ; les écrire avant `...entity` les rendait inopérantes.
    save: async (entity: LocalityEntity) => {
      saved.push(entity);
      return {
        ...entity,
        id: entity.id ?? 'new-1', active: entity.active ?? true, position: entity.position ?? 0,
        parentId: entity.parentId ?? null, kind: entity.kind ?? 'locality',
      };
    },
  } as unknown as LocalitiesRepository;
  return { repository, saved };
}

const ouest = { id: 'r1', name: 'Ouest', kind: 'region', parentId: null, position: 0, active: true };
const nde = { id: 'd1', name: 'Ndé', kind: 'department', parentId: 'r1', position: 0, active: true };
const bangangte = { id: 's1', name: 'Bangangté', kind: 'subdivision', parentId: 'd1', position: 0, active: true };

describe('administrative areas (ADR-0021 amendé)', () => {
  it('names the levels from the widest to the finest, and gives a region no parent', () => {
    expect([...AREA_KINDS]).toEqual(['region', 'department', 'subdivision', 'locality']);
    expect(parentKindOf('region')).toBeNull();
    expect(parentKindOf('department')).toBe('region');
    expect(parentKindOf('subdivision')).toBe('department');
    expect(parentKindOf('locality')).toBe('subdivision');
  });

  it('attaches a place under the level just above it', async () => {
    const { repository, saved } = repositoryWith([ouest, nde, bangangte]);
    const service = new LocalitiesService(repository);
    await service.create({ name: ' Banekane ', kind: 'locality', parentId: 's1' }, user);
    expect(saved[0]).toMatchObject({ name: 'Banekane', kind: 'locality', parentId: 's1' });
  });

  it('refuses a parent from the wrong level, and a parent on a region', async () => {
    const service = new LocalitiesService(repositoryWith([ouest, nde, bangangte]).repository);
    await expect(service.create({ name: 'Bazou', kind: 'subdivision', parentId: 'r1' }, user)).rejects.toThrow(BadRequestException);
    await expect(service.create({ name: 'Ouest bis', kind: 'region', parentId: 'r1' }, user)).rejects.toThrow(BadRequestException);
    await expect(service.create({ name: 'Nulle part', kind: 'locality', parentId: 'inconnu' }, user)).rejects.toThrow(NotFoundException);
  });

  it('accepts a place without a parent, because a survey must not wait for a complete map', async () => {
    const { repository, saved } = repositoryWith([ouest]);
    const service = new LocalitiesService(repository);
    await service.create({ name: 'Village isolé' }, user);
    expect(saved[0]).toMatchObject({ kind: 'locality', parentId: null });
  });

  it('lists the levels from the widest to the finest, then by position', async () => {
    const rows = [{ ...bangangte }, { ...ouest }, { id: 'l1', name: 'Banekane', kind: 'locality', parentId: 's1', position: 1, active: true },
      { ...nde }, { id: 'l2', name: 'Bamena', kind: 'locality', parentId: null, position: 0, active: true }];
    const service = new LocalitiesService(repositoryWith(rows).repository);
    expect((await service.list(true)).map((item) => item.name)).toEqual(['Ouest', 'Ndé', 'Bangangté', 'Bamena', 'Banekane']);
  });

  it('reads an unknown level as a locality rather than dropping the row', async () => {
    const service = new LocalitiesService(repositoryWith([{ id: 'x', name: 'Ancienne', kind: 'canton', parentId: null, position: 0, active: true } as never]).repository);
    expect((await service.list(true))[0]).toMatchObject({ name: 'Ancienne', kind: 'locality' });
  });
});
