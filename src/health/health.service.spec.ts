import { HealthService } from './health.service.js';

describe('HealthService', () => {
  it('returns a verifiable service status', () => {
    const result = new HealthService().getStatus();
    expect(result.status).toBe('ok');
    expect(result.service).toBe('ethnovigil-api');
    expect(Date.parse(result.timestamp)).not.toBeNaN();
  });
});
