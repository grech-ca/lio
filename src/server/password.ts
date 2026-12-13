import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

// Keep the original seed's scrypt parameters so existing passwords still work.
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 ** 2 },
      (error, key) => error ? reject(error) : resolve(key))
  })
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const key = await derive(password, salt)
  return `scrypt$131072$8$1$${salt}$${key.toString('hex')}`
}

export async function verifyPassword({ hash, password }: { hash: string; password: string }) {
  const match = /^scrypt\$131072\$8\$1\$([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(hash)
  return !!match && timingSafeEqual(await derive(password, match[1]), Buffer.from(match[2], 'hex'))
}
