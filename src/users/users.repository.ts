import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserEntity } from '../database/entities.js';

@Injectable()
export class UsersRepository {
  constructor(@InjectRepository(UserEntity) private readonly repository: Repository<UserEntity>) {}

  findActiveById(id: string): Promise<UserEntity | null> {
    return this.repository.findOneBy({ id, active: true });
  }

  findForAuthentication(email: string): Promise<UserEntity | null> {
    return this.repository.createQueryBuilder('user').addSelect('user.passwordHash')
      .where('(lower(user.email) = :identifier OR user.phoneE164 = :identifier) AND user.active = true', { identifier: email.trim().toLowerCase() }).getOne();
  }
  findForAuthenticationById(id: string): Promise<UserEntity | null> {
    return this.repository.createQueryBuilder('user').addSelect('user.passwordHash').where('user.id = :id AND user.active = true', { id }).getOne();
  }

  existsByPhone(phoneE164: string): Promise<boolean> { return this.repository.existsBy({ phoneE164 }); }
  createPublic(input: Pick<UserEntity, 'id' | 'phoneE164' | 'givenName' | 'familyName' | 'displayName' | 'passwordHash' | 'termsAcceptedAt' | 'termsVersion'>): Promise<UserEntity> {
    return this.repository.save(this.repository.create({ ...input, email: null, role: 'collector', active: true }));
  }

  async updatePassword(id: string, passwordHash: string): Promise<void> { await this.repository.update({ id }, { passwordHash }); }
}
