import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from '../database/entities.js';
import { UsersRepository } from '../users/users.repository.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { RolesGuard } from './roles.guard.js';
import { AuthRateLimiter } from './auth-rate-limiter.service.js';

@Module({
  imports: [JwtModule.register({}), TypeOrmModule.forFeature([UserEntity])],
  controllers: [AuthController], providers: [AuthService, AuthGuard, RolesGuard, UsersRepository, AuthRateLimiter],
  exports: [JwtModule, AuthGuard, RolesGuard, UsersRepository],
})
export class AuthModule {}
