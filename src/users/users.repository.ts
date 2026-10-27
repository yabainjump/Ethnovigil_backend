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
      .where('user.email = :email AND user.active = true', { email: email.trim().toLowerCase() }).getOne();
  }
}
