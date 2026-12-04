import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { readFileSync, statSync } from 'node:fs';
const scrypt = promisify(crypto.scrypt);
const common = new Set(JSON.parse(readFileSync(new URL('./data/common-passwords.json', import.meta.url), 'utf8')));
const knownLong = new Set(['passwordpassword', 'passwordpasswordpassword', 'password123456789', '12345678901234567890', 'correcthorsebatterystaple', 'administrador123456']);
export function loadCompromisedHashes(filename) {
  if (!filename) return [];
  if (statSync(filename).size > 32 * 1024 * 1024) throw Error('Corpus local de contraseñas excede el límite permitido');
  const hashes=readFileSync(filename,'utf8').split(/\r?\n/).filter(Boolean);
  if(hashes.some(hash=>!/^[a-f0-9]{64}$/i.test(hash))) throw Error('Corpus local de contraseñas inválido; usar SHA-256 por línea');
  return hashes;
}
export function createPasswordBlocklist({ compromisedHashes = [] } = {}) {
  if(compromisedHashes.some(hash=>!/^[a-f0-9]{64}$/i.test(hash))) throw Error('Corpus local de contraseñas inválido');
  const hashes=new Set(compromisedHashes.map(hash=>hash.toLowerCase()));
  const contextual=new Set(['greenalert','greenalertwebcompany','administrador','administrator']);
  return {
    isBlocked(value, original=value) {
      const stem=value.replace(/[\p{N}\p{P}\p{S}]+$/gu,'');
      const unleet=stem.replace(/[@$01357]/g,c=>({'@':'a','$':'s','0':'o','1':'i','3':'e','5':'s','7':'t'})[c]);
      return common.has(value)||knownLong.has(value)||/^(.)\1+$/u.test(value)||/^(.{1,8})\1{2,}$/u.test(value)||
        common.has(stem)||contextual.has(stem)||knownLong.has(unleet)||common.has(unleet)||contextual.has(unleet)||
        hashes.has(crypto.createHash('sha256').update(original).digest('hex'));
    },
  };
}
// Corpus de hashes opcional y exclusivamente local: jamás se consulta una API con la contraseña.
export const passwordBlocklist=createPasswordBlocklist({compromisedHashes:loadCompromisedHashes(process.env.PASSWORD_COMPROMISED_SHA256_FILE)});

// Mismo formato salt:key y parámetros históricos; no invalida hashes existentes.
export const hashPassword = async (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${(await scrypt(password, salt, 64)).toString('hex')}`;
};
export const verifyPassword = async (password, storedHash) => {
  if (typeof storedHash !== 'string' || !/^[a-f0-9]{32}:[a-f0-9]{128}$/i.test(storedHash)) return false;
  const [salt, key] = storedHash.split(':');
  return crypto.timingSafeEqual(Buffer.from(key, 'hex'), await scrypt(password, salt, 64));
};
