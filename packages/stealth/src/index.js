// EXPERIMENTAL and OFF (STEALTH_ENABLED = false). Private: not published to npm.
// ERC-5564 scheme 1 (secp256k1 with view tags) + the ERC-6538 registry, for RouterHouse orders whose recipient is a
// one-time address. Nothing here is wired into the RouterHouse app, widget or SDK client. Every key stays with the
// caller: this file never sends anything anywhere.
//
// The order API already pays any `recipient`. The Gully Wallet signs a RouterHouse swap on a site it has not reviewed
// only when the recipient is the account itself, so a stealth recipient is not supported there yet.
import { secp256k1 } from '@noble/curves/secp256k1';
import { keccak_256 } from '@noble/hashes/sha3';
import { bytesToHex, hexToBytes, concatBytes } from '@noble/hashes/utils';

export const STEALTH_ENABLED = false;
/** Built but not open yet on RouterHouse: experimental, switched off. */
export const notOpenYet = true;
export const SCHEME_ID = 1;

/** Canonical CREATE2 deployments (same bytecode), read with eth_getCode on 2026-12-08. */
export const ERC5564_ANNOUNCER = '0x55649E01B5Df198D18D95b5cc5051630cfD45564';
export const ERC6538_REGISTRY = '0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538';
export const DEPLOYED_ON = Object.freeze([1, 8453, 56, 4663, 99901]); // not on Anubis 6714 or Gully Chain testnet 485590

const N = secp256k1.CURVE.n;
const hex = (b) => '0x' + bytesToHex(b);
const unhex = (h) => hexToBytes(String(h).replace(/^0x/i, ''));
const mod = (a) => ((a % N) + N) % N;
const toBig = (b) => BigInt('0x' + bytesToHex(b));
const to32 = (x) => unhex(x.toString(16).padStart(64, '0'));

function addressOf(point) {
  const raw = point.toRawBytes(false).slice(1);
  return checksum(hex(keccak_256(raw).slice(12)));
}

/** EIP-55 checksum. */
export function checksum(addr) {
  const a = String(addr).toLowerCase().replace(/^0x/, '');
  const h = bytesToHex(keccak_256(new TextEncoder().encode(a)));
  let out = '0x';
  for (let i = 0; i < 40; i++) out += parseInt(h[i], 16) >= 8 ? a[i].toUpperCase() : a[i];
  return out;
}

/** New spending + viewing keys. Returns private keys: the caller keeps them. */
export function generateKeys(rand = secp256k1.utils.randomPrivateKey) {
  const spendingKey = rand();
  const viewingKey = rand();
  return {
    spendingKey: hex(spendingKey),
    viewingKey: hex(viewingKey),
    metaAddress: encodeMetaAddress(secp256k1.getPublicKey(spendingKey, true), secp256k1.getPublicKey(viewingKey, true)),
  };
}

/** st:eth:0x<33-byte spending pubkey><33-byte viewing pubkey> (ERC-5564 meta-address, compressed keys). */
export function encodeMetaAddress(spendingPub, viewingPub) {
  return 'st:eth:' + hex(concatBytes(spendingPub, viewingPub));
}

export function parseMetaAddress(meta) {
  const m = /^(?:st:eth:)?0x([0-9a-fA-F]{132})$/.exec(String(meta).trim());
  if (!m) throw new Error('Not a stealth meta-address (st:eth:0x + 66 bytes)');
  const b = unhex(m[1]);
  const spendingPub = b.slice(0, 33); const viewingPub = b.slice(33);
  secp256k1.ProjectivePoint.fromHex(spendingPub); secp256k1.ProjectivePoint.fromHex(viewingPub); // throws if not on the curve
  return { spendingPub, viewingPub };
}

function hashedSecret(sharedPoint) {
  // shared secret = compressed point, hashed with keccak256 (as the ScopeLift reference SDK does)
  return keccak_256(sharedPoint.toRawBytes(true));
}

/**
 * The sender side: a one-time address for `meta`. For a RouterHouse order the user pays themselves, so sender and
 * receiver are the same wallet. Returns what goes into the order (stealthAddress = recipient) and into the
 * ERC-5564 announcement (ephemeralPubKey, viewTag).
 */
export function generateStealthAddress(meta, ephemeralKey = secp256k1.utils.randomPrivateKey()) {
  const { spendingPub, viewingPub } = parseMetaAddress(meta);
  const eph = typeof ephemeralKey === 'string' ? unhex(ephemeralKey) : ephemeralKey;
  const ephemeralPub = secp256k1.getPublicKey(eph, true);
  const shared = secp256k1.ProjectivePoint.fromHex(viewingPub).multiply(toBig(eph));
  const h = hashedSecret(shared);
  const viewTag = h[0];
  const S = secp256k1.ProjectivePoint.BASE.multiply(mod(toBig(h)));
  const stealth = secp256k1.ProjectivePoint.fromHex(spendingPub).add(S);
  return { stealthAddress: addressOf(stealth), ephemeralPubKey: hex(ephemeralPub), viewTag };
}

/** The receiver side, scanning: does this announcement pay me? Needs the viewing key and the spending PUBLIC key. */
export function checkStealthAddress({ stealthAddress, ephemeralPubKey, viewTag }, viewingKey, spendingPub) {
  const shared = secp256k1.ProjectivePoint.fromHex(unhex(ephemeralPubKey)).multiply(toBig(unhex(viewingKey)));
  const h = hashedSecret(shared);
  if (viewTag !== undefined && viewTag !== null && Number(viewTag) !== h[0]) return false; // cheap skip for 255/256
  const S = secp256k1.ProjectivePoint.BASE.multiply(mod(toBig(h)));
  const sp = typeof spendingPub === 'string' ? unhex(spendingPub) : spendingPub;
  return addressOf(secp256k1.ProjectivePoint.fromHex(sp).add(S)).toLowerCase() === String(stealthAddress).toLowerCase();
}

/** The private key that controls a stealth address (spending key + hashed secret, mod n). Keep it local. */
export function computeStealthKey(ephemeralPubKey, viewingKey, spendingKey) {
  const shared = secp256k1.ProjectivePoint.fromHex(unhex(ephemeralPubKey)).multiply(toBig(unhex(viewingKey)));
  const k = mod(toBig(unhex(spendingKey)) + toBig(hashedSecret(shared)));
  return hex(to32(k));
}

// ---- calldata (unsigned; the user's own wallet sends it) ---------------------------------------------------------
const sel = (sig) => bytesToHex(keccak_256(new TextEncoder().encode(sig)).slice(0, 4));
const word = (x) => x.toString(16).padStart(64, '0');
function encBytes(b) { const h = bytesToHex(b); return word(BigInt(b.length)) + h.padEnd(Math.ceil(h.length / 64) * 64, '0'); }

/** ERC-6538 registerKeys(uint256 schemeId, bytes stealthMetaAddress): publish my meta-address. */
export function registerKeysCall(meta) {
  const { spendingPub, viewingPub } = parseMetaAddress(meta);
  const data = '0x' + sel('registerKeys(uint256,bytes)') + word(BigInt(SCHEME_ID)) + word(64n) + encBytes(concatBytes(spendingPub, viewingPub));
  return { to: ERC6538_REGISTRY, data, value: '0' };
}

/** ERC-6538 stealthMetaAddressOf(address registrant, uint256 schemeId): read call data. */
export function metaAddressOfCall(registrant) {
  const a = String(registrant).toLowerCase().replace(/^0x/, '');
  if (!/^[0-9a-f]{40}$/.test(a)) throw new Error('registrant must be an address');
  return { to: ERC6538_REGISTRY, data: '0x' + sel('stealthMetaAddressOf(address,uint256)') + a.padStart(64, '0') + word(BigInt(SCHEME_ID)) };
}

/** ERC-5564 announce(uint256 schemeId, address stealthAddress, bytes ephemeralPubKey, bytes metadata); metadata[0] = view tag. */
export function announceCall({ stealthAddress, ephemeralPubKey, viewTag }, extraMetadata = new Uint8Array()) {
  const eph = unhex(ephemeralPubKey);
  const metadata = concatBytes(new Uint8Array([viewTag & 0xff]), extraMetadata);
  const a = String(stealthAddress).toLowerCase().replace(/^0x/, '');
  const head = word(BigInt(SCHEME_ID)) + a.padStart(64, '0') + word(128n) + word(BigInt(128 + 32 + Math.ceil(eph.length / 32) * 32));
  return { to: ERC5564_ANNOUNCER, data: '0x' + sel('announce(uint256,address,bytes,bytes)') + head + encBytes(eph) + encBytes(metadata), value: '0' };
}

/** Topic0 of ERC-5564 Announcement(uint256 indexed, address indexed, address indexed, bytes, bytes), for log scans. */
export const ANNOUNCEMENT_TOPIC = '0x' + bytesToHex(keccak_256(new TextEncoder().encode('Announcement(uint256,address,address,bytes,bytes)')));

/** Guard for callers: refuse unless the feature flag is on (it is off). */
export function assertEnabled(flag = STEALTH_ENABLED) {
  if (!flag) throw new Error('Stealth receive addresses are off (experimental, owner decision pending).');
}
