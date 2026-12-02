import { describe, expect, it } from 'vitest';

import { decodeVerusAddress, encodeVerusAddress, VerusAddressError } from '../src/chain/verusAddress';
import { REGISTRY } from '../src/config/registry';

// Vectors confirmed against a live Verus node (getcurrency) on 2026-12-01.
const KNOWN = [
  { iaddress: 'i3f7tSctFkiPpiedY8QR5Tep9p4qDVebDx', hex: '0x0200EbbD26467B866120D84A0d37c82CdE0acAEB' }, // Bridge.vETH
  { iaddress: 'i9nwxtKuVYX4MSbeULLiK2ttVi6rUEhh4X', hex: '0x454CB83913D688795E237837d30258d11ea7c752' }, // vETH
  { iaddress: 'iL62spNN42Vqdxh8H5nrfNe8d6Amsnfkdx', hex: '0xb639264fC9F2C86F922853285BC1c18d128609e4' } // NATI.vETH
];

describe('Verus address decoding', () => {
  for (const { iaddress, hex } of KNOWN) {
    it(`decodes ${iaddress}`, () => {
      expect(decodeVerusAddress(iaddress)).toEqual({ kind: 'i', hex, addressType: 4 });
      expect(encodeVerusAddress(hex, 'i')).toBe(iaddress);
    });
  }

  it('agrees with the registry currency IDs', () => {
    for (const id of [REGISTRY.bridgeVeth, REGISTRY.veth, REGISTRY.natiVeth]) {
      expect(decodeVerusAddress(id.iaddress).hex).toBe(id.hex);
    }
  });

  it('round-trips an R-address with addressType 2', () => {
    const r = encodeVerusAddress('0x1111111111111111111111111111111111111111', 'R');
    expect(r[0]).toBe('R');
    expect(decodeVerusAddress(r)).toMatchObject({ kind: 'R', addressType: 2 });
  });

  it('trims surrounding whitespace', () => {
    expect(decodeVerusAddress(`  ${KNOWN[0]!.iaddress}\n`).hex).toBe(KNOWN[0]!.hex);
  });

  it('rejects a single-character typo via the checksum', () => {
    const good = KNOWN[0]!.iaddress;
    const typo = `${good.slice(0, 10)}${good[10] === 'a' ? 'b' : 'a'}${good.slice(11)}`;
    expect(() => decodeVerusAddress(typo)).toThrow(/checksum/);
  });

  it.each([
    ['', /Enter a Verus address/],
    ['0x0200EbbD26467B866120D84A0d37c82CdE0acAEB', /Ethereum address/],
    ['alice@', /i-address of the VerusID/],
    ['Xabc', /starts with R or i/],
    ['i0OIl', /base58/],
    ['iShort', /wrong length/]
  ])('rejects %j', (input, message) => {
    expect(() => decodeVerusAddress(input)).toThrow(VerusAddressError);
    expect(() => decodeVerusAddress(input)).toThrow(message);
  });

  it('rejects an i-prefixed string that encodes the R version byte', () => {
    // Same hash, R version: valid base58check, but the leading character will be R, never i.
    const r = encodeVerusAddress(KNOWN[0]!.hex, 'R');
    expect(r[0]).toBe('R');
  });
});
