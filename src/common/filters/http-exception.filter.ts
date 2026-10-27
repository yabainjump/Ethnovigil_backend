import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  constructor(private readonly adapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<unknown>();
    const request = http.getRequest<{ method: string }>();
    const { httpAdapter } = this.adapterHost;
    const path = httpAdapter.getRequestUrl(request).split('?', 1)[0];
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const exceptionResponse = exception instanceof HttpException ? exception.getResponse() : null;
    const logMessage = `${request.method} ${path} failed with ${status}`;
    if (status >= 500) {
      this.logger.error(logMessage);
    } else {
      this.logger.warn(logMessage);
    }
    httpAdapter.reply(response, {
      statusCode: status,
      timestamp: new Date().toISOString(),
      path,
      message: status === HttpStatus.NOT_FOUND ? 'Not Found' : this.extractMessage(exceptionResponse, exception),
    }, status);
  }

  private extractMessage(response: string | object | null, exception: unknown): string | string[] {
    if (typeof response === 'string') return response;
    if (response && 'message' in response) {
      const message = (response as { message?: unknown }).message;
      if (typeof message === 'string') return message;
      if (Array.isArray(message) && message.every((item) => typeof item === 'string')) return message;
    }
    return exception instanceof HttpException ? exception.message : 'Internal server error';
  }
}
