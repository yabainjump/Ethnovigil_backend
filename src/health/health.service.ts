import { Injectable } from '@nestjs/common';

export interface HealthResponse {
  status: 'ok';
  service: 'ethnovigil-api';
  timestamp: string;
}

@Injectable()
export class HealthService {
  getStatus(): HealthResponse {
    return { status: 'ok', service: 'ethnovigil-api', timestamp: new Date().toISOString() };
  }
}
