import { hashPassword, verifyPassword } from './password.js';

describe('password hashing', () => {
  it('accepts the original password and rejects another value', async () => {
    const hash = await hashPassword('a sufficiently long passphrase');
    expect(hash).not.toContain('sufficiently long');
    await expect(verifyPassword('a sufficiently long passphrase', hash)).resolves.toBe(true);
    await expect(verifyPassword('a different long passphrase', hash)).resolves.toBe(false);
  });
});
