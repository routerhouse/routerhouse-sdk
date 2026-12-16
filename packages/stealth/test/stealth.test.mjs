import { test } from 'node:test';
import assert from 'node:assert/strict';
import { secp256k1 } from '@noble/curves/secp256k1';
import * as S from '../src/index.js';

const addrOfKey = (k) => S.checksum('0x' + Buffer.from(require_keccak(secp256k1.getPublicKey(Buffer.from(k.slice(2), 'hex'), false).slice(1))).subarray(12).toString('hex'));
import { keccak_256 } from '@noble/hashes/sha3';
function require_keccak(b) { return keccak_256(b); }

test('flag is off and the guard refuses', () => {
  assert.equal(S.STEALTH_ENABLED, false);
  assert.throws(() => S.assertEnabled(), /off/);
  assert.doesNotThrow(() => S.assertEnabled(true));
});

test('round trip: the receiver finds the payment and its key controls the stealth address', () => {
  for (let i = 0; i < 20; i++) {
    const me = S.generateKeys();
    const out = S.generateStealthAddress(me.metaAddress);
    const spendingPub = S.parseMetaAddress(me.metaAddress).spendingPub;
    assert.equal(S.checkStealthAddress(out, me.viewingKey, spendingPub), true);
    const key = S.computeStealthKey(out.ephemeralPubKey, me.viewingKey, me.spendingKey);
    assert.equal(addrOfKey(key), out.stealthAddress);
  }
});

test('someone else does not match; a wrong view tag is skipped', () => {
  const me = S.generateKeys(); const other = S.generateKeys();
  const out = S.generateStealthAddress(me.metaAddress);
  assert.equal(S.checkStealthAddress(out, other.viewingKey, S.parseMetaAddress(other.metaAddress).spendingPub), false);
  assert.equal(S.checkStealthAddress({ ...out, viewTag: (out.viewTag + 1) & 0xff }, me.viewingKey, S.parseMetaAddress(me.metaAddress).spendingPub), false);
});

test('every order gets a fresh address', () => {
  const me = S.generateKeys();
  const a = S.generateStealthAddress(me.metaAddress); const b = S.generateStealthAddress(me.metaAddress);
  assert.notEqual(a.stealthAddress, b.stealthAddress);
});

test('meta-address parsing refuses bad input', () => {
  assert.throws(() => S.parseMetaAddress('st:eth:0x1234'));
  assert.throws(() => S.parseMetaAddress('st:eth:0x' + '00'.repeat(66)));
});

test('calldata shapes and the Announcement topic', () => {
  const me = S.generateKeys();
  const out = S.generateStealthAddress(me.metaAddress);
  const reg = S.registerKeysCall(me.metaAddress);
  assert.equal(reg.to, S.ERC6538_REGISTRY);
  assert.equal((reg.data.length - 2) / 2, 4 + 32 + 32 + 32 + 96);
  const ann = S.announceCall(out);
  assert.equal(ann.to, S.ERC5564_ANNOUNCER);
  assert.equal((ann.data.length - 2) / 2, 4 + 4 * 32 + (32 + 64) + (32 + 32));
  assert.equal(S.ANNOUNCEMENT_TOPIC, '0x5f0eab8057630ba7676c49b4f21a0231414e79474595be8e4c432fbf6bf0f4e7');
  assert.ok(S.DEPLOYED_ON.includes(99901) && !S.DEPLOYED_ON.includes(6714));
});
