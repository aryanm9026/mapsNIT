import { randomUUID } from 'node:crypto'
import { renameSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'
import { createDriver, loadDrivers, registryFile } from './drivers.js'

async function readPassword() {
  const input = createInterface({
    input: process.stdin,
    terminal: Boolean(process.stdin.isTTY),
    output: new Writable({ write(chunk, encoding, done) { done() } }),
  })
  input.on('SIGINT', () => input.close())
  const lines = input[Symbol.asyncIterator]()
  async function prompt(label) {
    process.stdout.write(label)
    const line = await lines.next()
    process.stdout.write('\n')
    if (line.done) throw new Error('Cancelled.')
    return line.value
  }
  try {
    const password = await prompt('Password (12–256 characters, hidden): ')
    if (password !== await prompt('Repeat password: ')) throw new Error('Passwords do not match.')
    return password
  } finally {
    input.close()
  }
}

try {
  const [username, name] = process.argv.slice(2)
  if (!username || !name || process.argv.length !== 4) {
    throw new Error('Usage: npm run driver:add -- <username> "Shuttle 01"')
  }
  if (process.env.MAPSNIT_DRIVERS !== undefined) {
    throw new Error('Unset MAPSNIT_DRIVERS to edit the local registry.')
  }
  const password = await readPassword()
  const driver = await createDriver(username, name, password)
  const drivers = loadDrivers()
  if (drivers.some(d => d.username === driver.username || d.name === driver.name)) {
    throw new Error('That driver or shuttle name already exists.')
  }
  const temporaryFile = new URL(registryFile.href + '.' + randomUUID())
  writeFileSync(temporaryFile, JSON.stringify([...drivers, driver], null, 2) + '\n', {
    flag: 'wx', mode: 0o600,
  })
  renameSync(temporaryFile, registryFile)
  console.log('Saved driver for %s. Restart the server to load the new account.', driver.name)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
