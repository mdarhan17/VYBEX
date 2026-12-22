// Creates .env from .env.example with fresh random secrets. Never overwrites an existing file.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
if (existsSync('.env')) console.log('.env already exists, so it was left alone.');
else {
  writeFileSync('.env', readFileSync('.env.example', 'utf8').replace(/^(JWT_SECRET|CODE_SECRET)=.*$/gm, (_, k) => `${k}=${randomBytes(48).toString('base64url')}`));
  console.log('Created .env with new secrets.');
}
const ip = Object.values(networkInterfaces()).flat().find((n) => n?.family === 'IPv4' && !n.internal)?.address;
if (ip) console.log(`To use a real phone on the same Wi-Fi, the server address is http://${ip}:4000`);
