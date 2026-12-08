import crypto from 'node:crypto';

export function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

export function verifyScryptPassword(password: string, stored: string): Promise<boolean> {
  const [salt, keyHex, ...extra] = stored.split(':');
  if (!salt || !keyHex || extra.length > 0 || !/^[a-f\d]{128}$/i.test(keyHex)) {
    return Promise.resolve(false);
  }
  const expected = Buffer.from(keyHex, 'hex');
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, expected.length, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }
      resolve(crypto.timingSafeEqual(expected, derivedKey));
    });
  });
}
