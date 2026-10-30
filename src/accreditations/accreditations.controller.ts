import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { CurrentUser, Roles } from '../auth/auth.decorators.js'; import { AuthGuard } from '../auth/auth.guard.js'; import { RolesGuard } from '../auth/roles.guard.js'; import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CreateAccreditationDto, ReviewAccreditationDto } from './accreditation.dto.js'; import { AccreditationsService } from './accreditations.service.js';
@Controller('v1/accreditations') @UseGuards(AuthGuard, RolesGuard)
export class AccreditationsController {
  constructor(private readonly service: AccreditationsService) {}
  @Get() mine(@CurrentUser() user: AuthenticatedUser) { return this.service.listMine(user.id); }
  @Post() create(@CurrentUser() user: AuthenticatedUser, @Body() input: CreateAccreditationDto) { return this.service.create(user.id,input); }
  @Get('queue') @Roles('reviewer','admin') queue() { return this.service.queue(); }
  @Patch(':id/review') @Roles('reviewer','admin') review(@Param('id',ParseUUIDPipe) id:string,@CurrentUser() user:AuthenticatedUser,@Body() input:ReviewAccreditationDto){return this.service.review(id,user,input);}
  @Put(':id/document') @HttpCode(204) upload(@Param('id',ParseUUIDPipe) id:string,@CurrentUser() user:AuthenticatedUser,@Req() req:FastifyRequest){return this.service.upload(id,user,String(req.headers['content-type']??'').split(';',1)[0],req.body as Buffer);}
  @Get(':id/document') @Header('Cache-Control','private, no-store') async document(@Param('id',ParseUUIDPipe) id:string,@CurrentUser() user:AuthenticatedUser,@Res() res:FastifyReply){const doc=await this.service.document(id,user);res.type(doc.mime).send(doc.content);}
}
