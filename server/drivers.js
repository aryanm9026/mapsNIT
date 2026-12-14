import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { promisify } from 'node:util'

export const registryFile = new URL('./.env.drivers.json', import.meta.url)
const derive = promisify(scrypt)
const usernamePattern = /^[a-z0-9][a-z0-9._-]{0,63}$/

function validName(name) {
  return typeof name === 'string' && name.trim().length > 0 && name.length <= 64
}

function deriveKey(password, salt) {
  // OWASP's 32 MiB scrypt profile limits memory per concurrent sign-in.
  // https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#scrypt
  return derive(password, Buffer.from(salt, 'hex'), 32, {
    N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024,
  })
}

export function loadDrivers() {
  let raw = process.env.MAPSNIT_DRIVERS
  if (raw === undefined) {
    try {
      raw = readFileSync(registryFile, 'utf8')
    } catch (error) {
      if (error.code === 'ENOENT') return []
      throw error
    }
  }
  try {
    const drivers = JSON.parse(raw)
    if (
      Array.isArray(drivers) &&
      drivers.every(d => typeof d.username === 'string' && usernamePattern.test(d.username)
        && validName(d.name) && typeof d.id === 'string' && /^[a-f0-9-]{36}$/.test(d.id)
        && typeof d.salt === 'string' && /^[a-f0-9]{32}$/.test(d.salt)
        && typeof d.hash === 'string' && /^[a-f0-9]{64}$/.test(d.hash)) &&
      new Set(drivers.map(d => d.username)).size === drivers.length &&
      new Set(drivers.map(d => d.id)).size === drivers.length
    ) return drivers
  } catch {
    // Do not include the registry itself in a JSON parse error.
  }
  throw new Error('Invalid driver registry. Check MAPSNIT_DRIVERS or server/.env.drivers.json.')
}

export async function createDriver(username, name, password) {
  username = username.trim().toLowerCase()
  if (!usernamePattern.test(username)) {
    throw new Error('Use 1–64 letters, digits, dots, hyphens or underscores. Start with a letter or digit.')
  }
  if (!validName(name)) throw new Error('Enter a shuttle name of 1–64 characters.')
  if (password.length < 12 || password.length > 256) {
    throw new Error('Choose a password of 12–256 characters.')
  }
  const salt = randomBytes(16).toString('hex')
  const hash = (await deriveKey(password, salt)).toString('hex')
  return { username, id: randomUUID(), name: name.trim(), salt, hash }
}

export async function authenticate(drivers, username, password) {
  if (!drivers.length || typeof username !== 'string' || typeof password !== 'string' || password.length > 256) {
    return null
  }
  const driver = drivers.find(d => d.username === username.trim().toLowerCase())
  // Perform the same costly comparison for an unknown username.
  const { salt, hash } = driver ?? drivers[0]
  const provided = await deriveKey(password, salt)
  if (!timingSafeEqual(provided, Buffer.from(hash, 'hex')) || !driver) return null
  return { username: driver.username, id: driver.id, name: driver.name }
}
