import { Body, Controller, Get, HttpCode, Patch, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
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
  @Get('profile/photo') async photo(@CurrentUser() user: AuthenticatedUser, @Res() response: FastifyReply): Promise<void> {
    const photo = await this.profiles.photo(user.id);
    // En-tête posé à la main : avec @Res() sans passthrough, Nest n'applique pas @Header().
    response.header('Cache-Control', 'private, max-age=300');
    response.type(photo.mimeType).send(photo.content);
  }
}
