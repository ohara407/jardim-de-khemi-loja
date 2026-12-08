import assert from 'node:assert/strict';
import test from 'node:test';
import { hashPassword, verifyScryptPassword } from '../src/auth/password.ts';

test('stores a salted scrypt hash and verifies only the matching password', async () => {
  const first = await hashPassword('correct-horse-battery-staple');
  const second = await hashPassword('correct-horse-battery-staple');
  assert.notEqual(first, second);
  assert.equal(await verifyScryptPassword('correct-horse-battery-staple', first), true);
  assert.equal(await verifyScryptPassword('wrong-password', first), false);
  assert.equal(await verifyScryptPassword('anything', 'invalid'), false);
});
