import { DataSource } from 'typeorm';
import { appEnvironment } from '../config/environment.js';
import { databaseOptions } from './database.options.js';

try { process.loadEnvFile(); } catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}
const environment = appEnvironment();
export default new DataSource(databaseOptions(environment.databaseUrl, environment.databaseSsl));
