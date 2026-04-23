// @nacoblabs | github.com/NacobLab/datadome-wasm | Free version | Educational use only | DMCA: Telegram @nacoblabs

const K1 = 0x11010048;
const C5 = 0x4ebd1887;
const C6 = 0x4ef4faae;
const C7 = 0x1ab87740;
const C9 = 0x44ab293e;

function ag(str, seed) {
  seed = Number(seed) >>> 0;
  let h1 = 0xDEADBEEF ^ seed;
  let h2 = 0x41C6CE57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

function wasm_b(inputU32Array, userEnv, hardwareConcurrency, outerWidth) {
  const inp = [
    inputU32Array[0] >>> 0,
    inputU32Array[1] >>> 0,
    inputU32Array[2] >>> 0,
    inputU32Array[3] >>> 0,
  ];

  const H = ag(userEnv, hardwareConcurrency) >>> 0;

  const left  = ((Math.imul(H, H) >>> 0) + (inp[2] & K1)) >>> 0;
  const inner = (((C9 + inp[0]) >>> 0) & inp[2] & C5) >>> 0;
  const mid   = ((C7 & inp[3]) ^ inner) >>> 0;
  const right = (((C6 + inp[1]) >>> 0) ^ mid) >>> 0;

  return Math.imul(left, right) >>> 0;
}

function wasm_c() {
  return 0;
}

module.exports = { ag, wasm_b, wasm_c, K1, C5, C6, C7, C9 };
