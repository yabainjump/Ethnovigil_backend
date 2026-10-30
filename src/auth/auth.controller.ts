import { Body, Controller, Get, Header, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { CurrentUser } from './auth.decorators.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import type { AuthenticatedUser } from './auth.types.js';
import { LoginDto, RegisterDto } from './auth.dto.js';

@Controller('v1/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Post('register') @Header('Cache-Control', 'no-store') register(@Body() input: RegisterDto, @Req() request: FastifyRequest) { return this.auth.register(input, request.ip); }
  @Post('login') @HttpCode(200) @Header('Cache-Control', 'no-store') login(@Body() input: LoginDto, @Req() request: FastifyRequest) { return this.auth.login(input.identifier, input.password, request.ip); }
  @Get('me') @UseGuards(AuthGuard) me(@CurrentUser() user: AuthenticatedUser) { return this.auth.me(user); }
}
