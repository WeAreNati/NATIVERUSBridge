// Verus R- and i-addresses are base58check: 1 version byte, 20-byte hash, 4-byte checksum.
// The checksum catches typos, so a mistyped address is rejected instead of losing funds.

import { decodeBase58, encodeBase58, getAddress, getBytes, hexlify, sha256, toBeArray, concat } from 'ethers';

export const VERSION_R = 60; // 0x3c, R-addresses
export const VERSION_I = 102; // 0x66, i-addresses (VerusIDs and currencies)

export type VerusAddressKind = 'R' | 'i';

export interface DecodedVerusAddress {
  readonly kind: VerusAddressKind;
  /** 20-byte hash as a checksummed hex address, the form swapToBridge takes. */
  readonly hex: string;
  /** 2 for R, 4 for i: the swapToBridge addressType. */
  readonly addressType: 2 | 4;
}

export class VerusAddressError extends Error {
  override name = 'VerusAddressError';
}

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]+$/;

const checksumOf = (payload: Uint8Array): Uint8Array => getBytes(sha256(sha256(payload))).slice(0, 4);

export const decodeVerusAddress = (input: string): DecodedVerusAddress => {
  const address = input.trim();
  if (address.length === 0) throw new VerusAddressError('Enter a Verus address.');
  if (address.startsWith('0x')) {
    throw new VerusAddressError('That is an Ethereum address. Enter a Verus R-address or i-address.');
  }
  if (address.includes('@')) {
    throw new VerusAddressError('Enter the i-address of the VerusID, not its name. Verus Desktop shows it on the identity page.');
  }
  if (!BASE58.test(address) || (address[0] !== 'R' && address[0] !== 'i')) {
    throw new VerusAddressError('A Verus address starts with R or i and uses base58 characters only.');
  }

  const bytes = toBeArray(decodeBase58(address));
  if (bytes.length !== 25) throw new VerusAddressError('That address is the wrong length.');

  const payload = bytes.slice(0, 21);
  const checksum = bytes.slice(21);
  const expected = checksumOf(payload);
  if (!expected.every((byte, index) => byte === checksum[index])) {
    throw new VerusAddressError('That address has a typo (its checksum does not match). Copy it again.');
  }

  const version = payload[0];
  const hex = getAddress(hexlify(payload.slice(1)));
  if (version === VERSION_R && address[0] === 'R') return { kind: 'R', hex, addressType: 2 };
  if (version === VERSION_I && address[0] === 'i') return { kind: 'i', hex, addressType: 4 };
  throw new VerusAddressError('That is not a Verus R-address or i-address.');
};

/** Inverse of decodeVerusAddress: 20-byte hex plus kind back to the base58 address. */
export const encodeVerusAddress = (hex: string, kind: VerusAddressKind): string => {
  const hash = getBytes(getAddress(hex));
  const payload = concat([new Uint8Array([kind === 'R' ? VERSION_R : VERSION_I]), hash]);
  return encodeBase58(concat([payload, checksumOf(getBytes(payload))]));
};
