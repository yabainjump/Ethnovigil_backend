import { Body, Controller, Get, Header, HttpCode, Patch, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AuthGuard } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/auth.decorators.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { ChangePasswordDto, UpdateProfileDto } from './profile.dto.js';
import { ProfilesService } from './profiles.service.js';

@Controller('v1/users/me') @UseGuards(AuthGuard)
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}
  @Get('profile') get(@CurrentUser() user: AuthenticatedUser) { return this.profiles.get(user.id); }
  @Patch('profile') update(@CurrentUser() user: AuthenticatedUser, @Body() input: UpdateProfileDto) { return this.profiles.update(user.id, input); }
  @Post('password') @HttpCode(204) async password(@CurrentUser() user: AuthenticatedUser, @Body() input: ChangePasswordDto): Promise<void> { await this.profiles.changePassword(user.id, input); }
  @Put('profile/photo') @HttpCode(204) async uploadPhoto(@CurrentUser() user: AuthenticatedUser, @Req() request: FastifyRequest): Promise<void> {
    await this.profiles.savePhoto(user.id, String(request.headers['content-type'] ?? '').split(';', 1)[0], request.body as Buffer);
  }
  @Get('profile/photo') @Header('Cache-Control', 'private, max-age=300') async photo(@CurrentUser() user: AuthenticatedUser, @Res() response: FastifyReply): Promise<void> {
    const photo = await this.profiles.photo(user.id); response.type(photo.mimeType).send(photo.content);
  }
}
