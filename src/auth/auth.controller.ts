import { Body, Controller, Get, Header, HttpCode, Post, UseGuards } from '@nestjs/common';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { CurrentUser } from './auth.decorators.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import type { AuthenticatedUser } from './auth.types.js';

class LoginDto {
  @IsEmail() @MaxLength(254) email: string;
  @IsString() @MinLength(1) @MaxLength(256) password: string;
}

@Controller('v1/auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Post('login') @HttpCode(200) @Header('Cache-Control', 'no-store') login(@Body() input: LoginDto) { return this.auth.login(input.email, input.password); }
  @Get('me') @UseGuards(AuthGuard) me(@CurrentUser() user: AuthenticatedUser) { return this.auth.me(user); }
}
