import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { PushBatchDto } from './sync.dto.js';
import { SyncService } from './sync.service.js';

@Controller('v1/sync')
@UseGuards(AuthGuard, RolesGuard)
export class SyncController {
  constructor(private readonly sync: SyncService) {}
  @Post('push') @Roles('collector', 'admin') push(@Body() batch: PushBatchDto, @CurrentUser() user: AuthenticatedUser) { return this.sync.push(batch, user); }
  @Get('pull') pull(@Query('cursor') cursor: string | undefined, @Query('limit') limit: string | undefined, @CurrentUser() user: AuthenticatedUser) { return this.sync.pull(user, cursor, limit); }
}
