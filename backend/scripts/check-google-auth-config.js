import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const backendDirectory = path.resolve(scriptDirectory, '..');
const frontendDirectory = path.resolve(backendDirectory, '..', 'frontend');
const backendEnvPath = path.join(backendDirectory, '.env');
const frontendEnvPaths = [
  '.env',
  '.env.local',
  '.env.development',
  '.env.development.local',
].map(file => path.join(frontendDirectory, file));

const readEnvFile = file =>
  fs.existsSync(file) ? dotenv.parse(fs.readFileSync(file)) : {};

const frontendFileEnv = Object.assign(
  {},
  ...frontendEnvPaths.map(readEnvFile),
);
const backendFileEnv = readEnvFile(backendEnvPath);

const frontendClientId = (
  process.env.VITE_GOOGLE_CLIENT_ID ||
  frontendFileEnv.VITE_GOOGLE_CLIENT_ID ||
  ''
).trim();
const backendClientId = (
  process.env.GOOGLE_CLIENT_ID ||
  backendFileEnv.GOOGLE_CLIENT_ID ||
  ''
).trim();

console.log(
  `Frontend Client ID: ${frontendClientId ? 'PRESENT' : 'MISSING'}`,
);
console.log(
  `Backend Client ID: ${backendClientId ? 'PRESENT' : 'MISSING'}`,
);

if (!frontendClientId || !backendClientId) {
  console.log('Client ID comparison: MISSING CONFIGURATION');
  process.exitCode = 1;
} else if (frontendClientId !== backendClientId) {
  console.log('Client ID comparison: MISMATCH');
  process.exitCode = 1;
} else {
  console.log('Client ID comparison: MATCH');
}
