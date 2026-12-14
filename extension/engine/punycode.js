// Punycode decoder (RFC 3492) for one hostname label: xn--pypal-4ve → pаypal.
// Browsers and Node expose no decoder the extension can use, so it lives here.
const BASE = 36;
const TMIN = 1;
const TMAX = 26;
const SKEW = 38;
const DAMP = 700;
const MAX_CODE_POINT = 0x10ffff;

function adapt(delta, numPoints, firstTime) {
  delta = firstTime ? Math.floor(delta / DAMP) : delta >> 1;
  delta += Math.floor(delta / numPoints);
  let k = 0;
  while (delta > ((BASE - TMIN) * TMAX) >> 1) {
    delta = Math.floor(delta / (BASE - TMIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - TMIN + 1) * delta) / (delta + SKEW));
}

function digitValue(code) {
  if (code >= 0x30 && code <= 0x39) return code - 22; // 0-9 → 26-35
  if (code >= 0x61 && code <= 0x7a) return code - 0x61; // a-z → 0-25
  if (code >= 0x41 && code <= 0x5a) return code - 0x41; // A-Z → 0-25
  return BASE;
}

// Throws on malformed input.
export function decodePunycode(label) {
  const input = /^xn--/i.test(label) ? label.slice(4) : label;
  const delimiter = input.lastIndexOf('-');
  const output = [];
  for (let j = 0; j < Math.max(delimiter, 0); j++) {
    const code = input.charCodeAt(j);
    if (code >= 0x80) throw new Error('punycode: non-basic character');
    output.push(code);
  }
  let n = 128;
  let bias = 72;
  let i = 0;
  for (let index = delimiter > 0 ? delimiter + 1 : 0; index < input.length;) {
    const oldi = i;
    let w = 1;
    for (let k = BASE; ; k += BASE) {
      if (index >= input.length) throw new Error('punycode: truncated');
      const digit = digitValue(input.charCodeAt(index++));
      if (digit >= BASE) throw new Error('punycode: bad digit');
      i += digit * w;
      if (i > MAX_CODE_POINT * (output.length + 1)) throw new Error('punycode: overflow');
      const t = k <= bias ? TMIN : k >= bias + TMAX ? TMAX : k - bias;
      if (digit < t) break;
      w *= BASE - t;
    }
    bias = adapt(i - oldi, output.length + 1, oldi === 0);
    n += Math.floor(i / (output.length + 1));
    i %= output.length + 1;
    if (n > MAX_CODE_POINT) throw new Error('punycode: overflow');
    output.splice(i, 0, n);
    i++;
  }
  return String.fromCodePoint(...output);
}
