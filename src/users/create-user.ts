import { randomUUID } from 'node:crypto';
import dataSource from '../database/data-source.js';
import { UserEntity, UserProfileEntity, type UserRole } from '../database/entities.js';
import { splitDisplayName } from './display-name.js';
import { hashPassword } from './password.js';

const email = String(process.env['BOOTSTRAP_USER_EMAIL'] ?? '').trim().toLowerCase();
const password = String(process.env['BOOTSTRAP_USER_PASSWORD'] ?? '');
const displayName = String(process.env['BOOTSTRAP_USER_NAME'] ?? '').trim();
const role = String(process.env['BOOTSTRAP_USER_ROLE'] ?? '') as UserRole;
if (!/^\S+@\S+\.\S+$/.test(email) || !displayName || !['collector', 'reviewer', 'admin'].includes(role)) {
  throw new Error('BOOTSTRAP_USER_EMAIL, BOOTSTRAP_USER_NAME and BOOTSTRAP_USER_ROLE are invalid');
}
const { givenName, familyName } = splitDisplayName(displayName);

await dataSource.initialize();
try {
  const repository = dataSource.getRepository(UserEntity);
  if (await repository.findOneBy({ email })) throw new Error('A user with this email already exists');
  const id = randomUUID();
  const passwordHash = await hashPassword(password);
  // Comme l'inscription publique, on crée la ligne de profil : sans elle, la photo de
  // profil et toute écriture sur user_profiles échouent pour ce compte.
  await dataSource.transaction(async (manager) => {
    await manager.getRepository(UserEntity).insert({ id, email, displayName, givenName, familyName, role, active: true, passwordHash });
    await manager.getRepository(UserProfileEntity).insert({ userId: id });
  });
  process.stdout.write(`User created: ${email} (${role})\n`);
} finally { await dataSource.destroy(); }
