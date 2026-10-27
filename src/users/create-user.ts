import { randomUUID } from 'node:crypto';
import dataSource from '../database/data-source.js';
import { UserEntity, type UserRole } from '../database/entities.js';
import { hashPassword } from './password.js';

const email = String(process.env['BOOTSTRAP_USER_EMAIL'] ?? '').trim().toLowerCase();
const password = String(process.env['BOOTSTRAP_USER_PASSWORD'] ?? '');
const displayName = String(process.env['BOOTSTRAP_USER_NAME'] ?? '').trim();
const role = String(process.env['BOOTSTRAP_USER_ROLE'] ?? '') as UserRole;
if (!/^\S+@\S+\.\S+$/.test(email) || !displayName || !['collector', 'reviewer', 'admin'].includes(role)) {
  throw new Error('BOOTSTRAP_USER_EMAIL, BOOTSTRAP_USER_NAME and BOOTSTRAP_USER_ROLE are invalid');
}

await dataSource.initialize();
try {
  const repository = dataSource.getRepository(UserEntity);
  if (await repository.findOneBy({ email })) throw new Error('A user with this email already exists');
  await repository.insert({ id: randomUUID(), email, displayName, role, active: true, passwordHash: await hashPassword(password) });
  process.stdout.write(`User created: ${email} (${role})\n`);
} finally { await dataSource.destroy(); }
