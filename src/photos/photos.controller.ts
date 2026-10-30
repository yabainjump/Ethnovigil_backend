import { Body, Controller, Delete, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Put, Res, StreamableFile, UseGuards } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { RegisterPhotoDto } from './photo.dto.js';
import { PhotosService } from './photos.service.js';

@Controller('v1/observations/:observationId/photos')
@UseGuards(AuthGuard, RolesGuard)
export class PhotosController {
  constructor(private readonly photos: PhotosService) {}

  @Post() @Roles('collector', 'admin')
  register(@Param('observationId', ParseUUIDPipe) observationId: string, @Body() input: RegisterPhotoDto,
    @CurrentUser() user: AuthenticatedUser) { return this.photos.register(observationId, input, user); }

  @Put(':photoId/content') @Roles('collector', 'admin')
  upload(@Param('observationId', ParseUUIDPipe) observationId: string, @Param('photoId', ParseUUIDPipe) photoId: string,
    @Headers('content-type') contentType: string | undefined, @Body() content: Buffer, @CurrentUser() user: AuthenticatedUser) {
    return this.photos.upload(observationId, photoId, contentType?.split(';', 1)[0]?.trim(), content, user);
  }

  @Get(':photoId/content')
  async download(@Param('observationId', ParseUUIDPipe) observationId: string, @Param('photoId', ParseUUIDPipe) photoId: string,
    @CurrentUser() user: AuthenticatedUser, @Res({ passthrough: true }) response: FastifyReply) {
    const { photo, stream } = await this.photos.download(observationId, photoId, user);
    response.header('Content-Type', photo.mimeType);
    response.header('Content-Length', photo.size);
    response.header('ETag', `"sha256-${photo.sha256}"`);
    response.header('Cache-Control', 'private, no-store');
    response.header('Content-Disposition', `inline; filename="${photo.id}.${photo.mimeType === 'image/png' ? 'png' : 'jpg'}"`);
    return new StreamableFile(stream);
  }

  @Delete(':photoId') @Roles('collector', 'admin') @HttpCode(204)
  remove(@Param('observationId', ParseUUIDPipe) observationId: string, @Param('photoId', ParseUUIDPipe) photoId: string,
    @CurrentUser() user: AuthenticatedUser) { return this.photos.remove(observationId, photoId, user); }
}
