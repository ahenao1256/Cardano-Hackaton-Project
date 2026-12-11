// Verificación de checksum bech32 (BIP-173) sin dependencias. Cardano usa bech32 (no bech32m)
// y sus address superan el límite de 90 caracteres del BIP, así que aquí no se aplica.

const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const GENERATORS = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3] as const;

function polymod(values: number[]): number {
  let chk = 1;
  for (const value of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ value;
    GENERATORS.forEach((generator, i) => {
      if ((top >>> i) & 1) chk ^= generator;
    });
  }
  return chk >>> 0;
}

function expandHrp(hrp: string): number[] {
  const high = [...hrp].map((c) => c.charCodeAt(0) >>> 5);
  const low = [...hrp].map((c) => c.charCodeAt(0) & 31);
  return [...high, 0, ...low];
}

/** Devuelve el prefijo humano (hrp) si la cadena es bech32 válida; si no, null. */
export function bech32Prefix(input: string): string | null {
  // Bech32 no admite mayúsculas y minúsculas mezcladas; las address de Cardano van en minúsculas.
  if (input !== input.toLowerCase()) return null;
  const separator = input.lastIndexOf("1");
  if (separator < 1 || separator + 7 > input.length) return null;

  const hrp = input.slice(0, separator);
  const data: number[] = [];
  for (const char of input.slice(separator + 1)) {
    const index = CHARSET.indexOf(char);
    if (index === -1) return null;
    data.push(index);
  }
  return polymod([...expandHrp(hrp), ...data]) === 1 ? hrp : null;
}
