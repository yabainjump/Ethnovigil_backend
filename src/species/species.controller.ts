import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common'; import { CurrentUser, Roles } from '../auth/auth.decorators.js'; import { AuthGuard } from '../auth/auth.guard.js'; import { RolesGuard } from '../auth/roles.guard.js'; import type { AuthenticatedUser } from '../auth/auth.types.js'; import { SpeciesDto, SpeciesImportDto } from './species.dto.js'; import { SpeciesService } from './species.service.js';
@Controller('v1/species') @UseGuards(AuthGuard,RolesGuard) export class SpeciesController {constructor(private readonly service:SpeciesService){}
@Get() list(@CurrentUser() user:AuthenticatedUser,@Query('search') search?:string,@Query('family') family?:string){return this.service.list(user,search,family);}
@Get(':id') get(@Param('id',ParseUUIDPipe)id:string,@CurrentUser()user:AuthenticatedUser){return this.service.get(id,user);}
@Post() @Roles('admin') create(@Body()input:SpeciesDto,@CurrentUser()user:AuthenticatedUser){return this.service.create(input,user);}
@Patch(':id') @Roles('admin') update(@Param('id',ParseUUIDPipe)id:string,@Body()input:SpeciesDto,@CurrentUser()user:AuthenticatedUser){return this.service.update(id,input,user);}
@Post('import/batch') @Roles('admin') import(@Body()input:SpeciesImportDto,@CurrentUser()user:AuthenticatedUser){return this.service.import(input.items,user);}}
