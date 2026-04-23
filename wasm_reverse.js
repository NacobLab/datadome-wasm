#!/usr/bin/env node
// @nacoblabs | github.com/NacobLab/datadome-wasm | Free version | Educational use only | DMCA: Telegram @nacoblabs

const fs = require("fs");
const path = require("path");

function ag(str, seed) {
  seed = Number(seed) >>> 0;
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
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

const M = 0x100000000;

function u32(x) { return x >>> 0; }
function i32mul(a, b) { return Math.imul(a, b) >>> 0; }
function i32add(a, b) { return (a + b) >>> 0; }
function i32sub(a, b) { return (a - b) >>> 0; }

function modInverse32(a) {
  a = u32(a);
  if ((a & 1) === 0) throw new Error(`modInverse: ${a} is even, no inverse mod 2^32`);
  let inv = 1;
  for (let i = 0; i < 31; i++) {
    inv = Math.imul(inv, (2 - Math.imul(a, inv))) >>> 0;
  }
  return inv;
}

let wasmInstance = null;
let capturedReadbacks = [];

function buildImports(userEnv, hw, tp, ow) {
  return {
    wbg: {
      __wbg_length_6ca527665d89694d: (ref) => ref.length,
      __wbindgen_memory: () => wasmInstance.exports.memory,
      __wbg_buffer_609cc3eee51ed158: (m) => m.buffer,
      __wbg_new_e3b321dcfef89fc7: (b) => new Uint32Array(b),
      __wbg_set_d23661d19148b229: (a, d, o) => a.set(d, o),
      __wbg_grow_43d369088a370694: (m, p) => m.grow(p),
      __wbg_HQbJl4IrbL0Q_6662f3bc15c2e335: (bufRef, offset, key) => {
        const dv = new DataView(bufRef.buffer || wasmInstance.exports.memory.buffer);
        const rOff = offset >>> 0;
        const rKey = key >>> 0;
        let seed;
        if ([56708, 56676, 3536, 56662, 56626].includes(rKey)) seed = hw;
        else if ([56672].includes(rKey)) seed = hw;
        else if (rKey === 56608) seed = ow;
        else seed = ow;
        const value = ag(userEnv, seed) >>> 0;
        dv.setUint32(rOff + rKey, value, false);
      },
      __wbg_byteLength_ea52ac3de882b483: (b) => b.byteLength,
      __wbg_new_7e079fa25e135eb1: (b, o, l) => new DataView(b, o, l),
      __wbg_getUint32_9c3cc8fde7919ed4: (dv, off) => {
        const val = dv.getUint32(off >>> 0);
        capturedReadbacks.push(val);
        return val;
      },
      __wbindgen_throw: (ptr, len) => {
        const msg = new TextDecoder().decode(new Uint8Array(wasmInstance.exports.memory.buffer, ptr, len));
        throw new Error(`WASM: ${msg}`);
      },
      __wbindgen_init_externref_table: () => {
        const tbl = wasmInstance.exports.__wbindgen_export_0;
        const base = tbl.grow(4);
        tbl.set(base + 0, undefined);
        tbl.set(base + 1, undefined);
        tbl.set(base + 2, null);
        tbl.set(base + 3, true);
        tbl.set(base + 4, false);
      },
    },
  };
}

async function probe(wasmModule, userEnv, hw, ow, inputArray) {
  const imp = buildImports(userEnv, hw, 0, ow);
  const inst = await WebAssembly.instantiate(wasmModule, imp);
  wasmInstance = inst;
  capturedReadbacks = [];
  const result = inst.exports.wasm_b(inputArray) >>> 0;
  return { result, readbacks: [...capturedReadbacks] };
}

async function main() {
  const wasmBytes = fs.readFileSync(path.join(__dirname, "datadome.wasm"));
  const wasmModule = await WebAssembly.compile(wasmBytes);

  const UE = "Mozilla/5.0 Chrome/120.0";
  const HW = 8;
  const OW = 1920;

  console.log("=== DataDome WASM Reverse Engineering ===\n");

  console.log("--- Phase 1: Baseline & Readback Analysis ---\n");

  const baseline = await probe(wasmModule, UE, HW, OW, new Uint32Array([0, 0, 0, 0]));
  console.log(`  Probe [0,0,0,0]:  result = 0x${baseline.result.toString(16)}`);
  console.log(`  Readbacks (${baseline.readbacks.length}): [${baseline.readbacks.map(r => "0x" + r.toString(16)).join(", ")}]`);

  const rb = baseline.readbacks;
  const H2 = i32mul(rb[0], rb[1]);
  const rbCancel = i32sub(rb[2], rb[3]);
  console.log(`  rb[0]*rb[1] (H^2) = 0x${H2.toString(16)}`);
  console.log(`  rb[2]-rb[3]       = 0x${rbCancel.toString(16)} (${rbCancel === 0 ? "cancels" : "NON-ZERO!"})`);

  console.log("\n--- Phase 2: Extract C6 ---\n");

  const invH2 = modInverse32(H2);
  const C6 = i32mul(baseline.result, invH2);
  console.log(`  C6 = result * invH^2 = 0x${C6.toString(16)} (${C6})`);

  const v1 = await probe(wasmModule, UE, HW, OW, new Uint32Array([0, 1, 0, 0]));
  const expectedV1 = i32mul(H2, i32add(C6, 1));
  console.log(`  Verify [0,1,0,0]: got=0x${v1.result.toString(16)}, expect=0x${expectedV1.toString(16)} ${v1.result === expectedV1 ? "PASS" : "FAIL"}`);

  console.log("\n--- Phase 3: Extract C7 ---\n");

  const t3 = await probe(wasmModule, UE, HW, OW, new Uint32Array([0, 0, 0, 0xFFFFFFFF]));
  const C6xorC7 = i32mul(t3.result, invH2);
  const C7 = (C6 ^ C6xorC7) >>> 0;
  console.log(`  C7 = 0x${C7.toString(16)} (${C7})`);

  const v3 = await probe(wasmModule, UE, HW, OW, new Uint32Array([0, 0, 0, 0x12345678]));
  const expectedV3 = i32mul(H2, ((C6 ^ (C7 & 0x12345678)) >>> 0));
  console.log(`  Verify [0,0,0,0x12345678]: got=0x${v3.result.toString(16)}, expect=0x${expectedV3.toString(16)} ${v3.result === expectedV3 ? "PASS" : "FAIL"}`);

  console.log("\n--- Phase 4: Extract K1 and P (bit-by-bit) ---\n");

  let K1 = 0;
  let P = 0;

  for (let bit = 0; bit < 32; bit++) {
    const z = (1 << bit) >>> 0;
    const t = await probe(wasmModule, UE, HW, OW, new Uint32Array([0, 0, z, 0]));
    const case00 = i32mul(H2, C6);
    const case10 = i32mul(i32add(H2, z), C6);
    const case01 = i32mul(H2, (C6 ^ z) >>> 0);
    const case11 = i32mul(i32add(H2, z), (C6 ^ z) >>> 0);

    if (t.result === case00)      { }
    else if (t.result === case10) { K1 |= z; }
    else if (t.result === case01) { P |= z; }
    else if (t.result === case11) { K1 |= z; P |= z; }
  }

  K1 = K1 >>> 0;
  P = P >>> 0;
  console.log(`  K1 = 0x${K1.toString(16).padStart(8, "0")} (${K1})`);
  console.log(`  P  = 0x${P.toString(16).padStart(8, "0")} (C9 & C5)`);

  const v4 = await probe(wasmModule, UE, HW, OW, new Uint32Array([0, 0, 0xFFFFFFFF, 0]));
  const expectedV4 = i32mul(i32add(H2, K1), (C6 ^ P) >>> 0);
  console.log(`  Verify [0,0,-1,0]: got=0x${v4.result.toString(16)}, expect=0x${expectedV4.toString(16)} ${v4.result === expectedV4 ? "PASS" : "FAIL"}`);

  console.log("\n--- Phase 5: Extract C5 and C9 ---\n");

  const invLeftFull = modInverse32(i32add(H2, K1));

  function getQ(result) {
    const rightVal = i32mul(result, invLeftFull);
    return (C6 ^ rightVal) >>> 0;
  }

  const Q0 = getQ(v4.result);
  const aValues = [];
  for (let i = 0; i < 32; i++) aValues.push((1 << i) >>> 0);
  for (let i = 0; i < 32; i++) aValues.push((~(1 << i)) >>> 0);
  for (let i = 1; i <= 255; i++) aValues.push(i);
  aValues.push(0xFFFFFFFF, 0x55555555, 0xAAAAAAAA, 0x12345678, 0xDEADBEEF,
               0xCAFEBABE, 0x7FFFFFFF, 0x80000000);

  const Qvals = new Map();
  Qvals.set(0, Q0);

  for (const a of aValues) {
    if (a === 0) continue;
    const t = await probe(wasmModule, UE, HW, OW, new Uint32Array([a >>> 0, 0, 0xFFFFFFFF, 0]));
    Qvals.set(a >>> 0, getQ(t.result));
  }

  let C5 = 0;
  for (const q of Qvals.values()) C5 |= q;
  C5 = C5 >>> 0;
  console.log(`  C5 = 0x${C5.toString(16).padStart(8, "0")}`);

  const unknownMask = (~C5) >>> 0;
  const knownBits = (Q0 & C5) >>> 0;
  const unknownPositions = [];
  for (let i = 0; i < 32; i++) {
    if ((unknownMask >>> i) & 1) unknownPositions.push(i);
  }
  console.log(`  Unknown bits: ${unknownPositions.length}`);

  const qEntries = [...Qvals.entries()];
  let C9 = 0;
  let found = false;
  const totalCandidates = 1 << unknownPositions.length;

  for (let mask = 0; mask < totalCandidates; mask++) {
    let candidate = knownBits;
    for (let j = 0; j < unknownPositions.length; j++) {
      if ((mask >>> j) & 1) candidate |= (1 << unknownPositions[j]);
    }
    candidate = candidate >>> 0;

    let ok = true;
    for (const [a, expected] of qEntries) {
      if ((i32add(candidate, a) & C5) >>> 0 !== expected) { ok = false; break; }
    }

    if (ok) { C9 = candidate; found = true; break; }
  }

  console.log(`  C9 = 0x${C9.toString(16).padStart(8, "0")} (${found ? "found" : "FAILED"})`);

  let allQMatch = true;
  for (const [a, expected] of Qvals.entries()) {
    if ((i32add(C9, a) & C5) >>> 0 !== expected) allQMatch = false;
  }
  console.log(`  C9 verified against ${Qvals.size} Q-values: ${allQMatch ? "ALL MATCH" : "FAILED"}`);

  console.log("\n--- Phase 6: Summary ---\n");
  console.log(`  K1 = 0x${K1.toString(16).padStart(8, "0")}`);
  console.log(`  C5 = 0x${C5.toString(16).padStart(8, "0")}`);
  console.log(`  C6 = 0x${C6.toString(16).padStart(8, "0")}`);
  console.log(`  C7 = 0x${C7.toString(16).padStart(8, "0")}`);
  console.log(`  C9 = 0x${C9.toString(16).padStart(8, "0")}`);
  console.log();
  console.log("  Formula: result = LEFT * RIGHT");
  console.log("    LEFT  = H^2 + (inp[2] & K1)");
  console.log("    RIGHT = (C6 + inp[1]) ^ ((C7 & inp[3]) ^ ((C9 + inp[0]) & inp[2] & C5))");
  console.log("    H     = ag(userEnv, hardwareConcurrency)");

  console.log("\n--- Phase 7: Mass Verification ---\n");

  function wasmB_js(inputArray, userEnv, hw, ow) {
    const inp = [inputArray[0] >>> 0, inputArray[1] >>> 0, inputArray[2] >>> 0, inputArray[3] >>> 0];
    const H = ag(userEnv, hw) >>> 0;
    const left = i32add(i32mul(H, H), (inp[2] & K1) >>> 0);
    const inner = ((C9 + inp[0] >>> 0) & inp[2] & C5) >>> 0;
    const mid = ((C7 & inp[3]) ^ inner) >>> 0;
    const right = (i32add(C6, inp[1]) ^ mid) >>> 0;
    return i32mul(left, right);
  }

  const testCases = [];
  for (let i = 0; i < 100; i++) {
    const rnd = () => (Math.random() * 0xFFFFFFFF) >>> 0;
    testCases.push({ inp: [rnd(), rnd(), rnd(), rnd()], ue: UE, hw: HW, ow: OW });
  }

  let passed = 0;
  for (const tc of testCases) {
    const inputArray = new Uint32Array(tc.inp);
    const wasmResult = await probe(wasmModule, tc.ue, tc.hw, tc.ow, inputArray);
    const jsResult = wasmB_js(inputArray, tc.ue, tc.hw, tc.ow);
    if (wasmResult.result === jsResult) passed++;
  }

  console.log(`  ${passed}/${testCases.length} random tests passed`);

  const cInst = await WebAssembly.instantiate(wasmModule, buildImports(UE, HW, 0, OW));
  wasmInstance = cInst;
  const wasmCResult = cInst.exports.wasm_c();
  console.log(`  wasm_c() = ${wasmCResult}`);
}

main().catch(e => { console.error("Fatal:", e); process.exit(1); });
