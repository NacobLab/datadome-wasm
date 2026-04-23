# DataDome WASM Reverse — Pure JS Replacement

> **For educational and research purposes only.** This project exists to study DataDome's WebAssembly-based browser fingerprinting mechanism. Do not use it for any activity that violates any website's Terms of Service.
>
> **Verified working as of April 23, 2026.**

> **This is a free version** published on GitHub. Source: [github.com/NacobLab/datadome-wasm](https://github.com/NacobLab/datadome-wasm)

---

## Contact & DMCA

If you are a representative of **DataDome** (or any other rightsholder) and believe this repository infringes on your intellectual property, please contact me directly and I will take it down immediately — no legal process needed.

| | |
|---|---|
| **Telegram** | [@nacoblabs](https://t.me/nacoblabs) |
| **GitHub** | [NacobLab](https://github.com/NacobLab) |

I respect intellectual property rights and will comply with any legitimate takedown request promptly.

---

## What is This?

DataDome ships a WebAssembly binary (`datadome.wasm`) as part of its bot detection SDK. The WASM exports two functions — `wasm_b` and `wasm_c` — that compute fingerprint-derived challenge values sent back to DataDome's servers.

This project **reverse engineers the WASM binary into pure JavaScript**, eliminating the need for the `.wasm` file entirely. The JS replacement produces **bit-identical output** to the original WASM — verified across 100+ random inputs with 100% accuracy.

---

## How the WASM Works

### Exported Functions

| Function | Signature | Purpose |
|---|---|---|
| `wasm_b(input)` | `Uint32Array[4] → u32` | Main fingerprint challenge — computes a 32-bit hash from browser signals |
| `wasm_c()` | `void → i32` | Memory integrity check — returns `0` (intact) or `1` (tampered) |

### `wasm_b` — The Core Function

#### Inputs

`wasm_b` takes a `Uint32Array` of 4 elements. In production, DataDome builds this array from browser fingerprint hashes:

```
input[0] = ag(userEnv, hardwareConcurrency)   // hash of UA string seeded with CPU cores
input[1] = ag(userEnv, hardwareConcurrency)   // same hash (used in different formula position)
input[2] = ag(userEnv, hardwareConcurrency)   // same hash (used in different formula position)
input[3] = ag(userEnv, maxTouchPoints)        // hash of UA string seeded with touch points
```

Where:
- **`userEnv`** — a string from `ddm.userEnv`, provided by DataDome's server (session-specific)
- **`hardwareConcurrency`** — `navigator.hardwareConcurrency` (CPU core count, e.g. `8`)
- **`maxTouchPoints`** — `navigator.maxTouchPoints` (e.g. `0` for desktop, `10` for mobile)

#### Internal Flow

Inside the WASM, the function:

1. **Calls back into JavaScript** via imported function `HQbJl4IrbL0Q` to write `ag()` hash values into WASM memory at specific offsets
2. **Reads those values back** via `DataView.getUint32()` — producing 4 "readback" values `rb[0..3]`
3. **Computes the result** using the readback values, the 4 input values, and 5 hardcoded constants

#### The Extracted Formula

```
result = LEFT × RIGHT        (unsigned 32-bit multiply)

LEFT  = H² + (inp[2] & K1)
RIGHT = (C6 + inp[1]) ⊕ ((C7 & inp[3]) ⊕ ((C9 + inp[0]) & inp[2] & C5))

H = ag(userEnv, hardwareConcurrency)     (MurmurHash3-variant)
```

#### Extracted Constants

| Constant | Hex | Decimal | Role |
|---|---|---|---|
| **K1** | `0x11010048` | 285278280 | Mask for `inp[2]` contribution to LEFT side |
| **C5** | `0x4ebd1887` | 1320929415 | AND-mask in the inner RIGHT expression |
| **C6** | `0x4ef4faae` | 1324677806 | Added to `inp[1]` in RIGHT side |
| **C7** | `0x1ab87740` | 448296768 | AND-mask for `inp[3]` contribution |
| **C9** | `0x44ab293e` | 1152436542 | Added to `inp[0]` in inner RIGHT |

These constants are produced by the WASM's obfuscated state machine and are embedded in the binary.

### `wasm_c` — Memory Integrity Check

Checks if a `float32` value at a fixed WASM memory address (offset `1049140`) is `NaN`. In a clean WASM instance the value is never NaN, so it always returns `0`. If someone patches the WASM memory, the float could become NaN and it returns `1`.

**Pure JS equivalent:** always return `0` for untampered execution.

---

## The Hash Function — `ag()`

DataDome uses a **MurmurHash3-variant** to hash the `userEnv` string with different seeds:

```
function ag(str, seed):
    h1 = 0xDEADBEEF ⊕ seed
    h2 = 0x41C6CE57 ⊕ seed
    for each char c in str:
        h1 = imul(h1 ⊕ c, 2654435761)    // 0x9E3779B1 — xxHash prime
        h2 = imul(h2 ⊕ c, 1597334677)    // 0x5F36C653
    h1 = imul(h1 ⊕ (h1 >>> 16), 2246822507)
    h1 ⊕= imul(h2 ⊕ (h2 >>> 13), 3266489909)
    h2 = imul(h2 ⊕ (h2 >>> 16), 2246822507)
    h2 ⊕= imul(h1 ⊕ (h1 >>> 13), 3266489909)
    return (2^32) × (2097151 & h2) + (h1 >>> 0)
```

Returns a 53-bit integer (safe for JavaScript's number precision).

---

## How the Reverse Engineering Works

The `wasm_reverse.js` script extracts the 5 constants from the WASM binary **without static analysis** — using only black-box probing:

| Phase | Method | Extracts |
|---|---|---|
| 1 | Probe with `[0,0,0,0]` → capture readback values, compute `H²` | Baseline, `H²` |
| 2 | `result / H²` with modular inverse | **C6** |
| 3 | Probe with `inp[3]=0xFFFFFFFF` → XOR difference from baseline | **C7** |
| 4 | Probe each bit of `inp[2]` independently (32 probes) | **K1**, **P** (= C9 & C5) |
| 5 | Probe `inp[0]` with many values, OR all Q-values → C5; brute-force C9 over unknown bits | **C5**, **C9** |
| 6 | Verify with 100 random inputs against real WASM | 100% match |

Total: ~400 WASM instantiations, runs in ~200ms.

---

## Usage

### Node.js — Pure JS replacement

```javascript
const { wasm_b, wasm_c, ag } = require("./wasm_pure");

const userEnv = "Mozilla/5.0 Chrome/120.0";
const hc = 8;
const tp = 0;

const input = new Uint32Array([
  ag(userEnv, hc) >>> 0,
  ag(userEnv, hc) >>> 0,
  ag(userEnv, hc) >>> 0,
  ag(userEnv, tp) >>> 0,
]);

const result = wasm_b(input, userEnv, hc);
console.log("wasm_b:", result, "0x" + result.toString(16));
console.log("wasm_c:", wasm_c());
```

### Browser — Drop-in replacement

Include `wasm_browser.js` in your page. It exposes `window.__dd_wasm`:

```javascript
const result = window.__dd_wasm.computeWasmB(ddm.userEnv);
const integrity = window.__dd_wasm.computeWasmC();
```

`computeWasmB` automatically reads `navigator.hardwareConcurrency` and `navigator.maxTouchPoints` from the browser.

### Run the reverse engineering yourself

```bash
node wasm_reverse.js
```

Extracts all 5 constants from `datadome.wasm`, verifies the formula, and runs 100 random test cases.

---

## Project Structure

```
datadome-wasm/
├── wasm_pure.js       ← Pure JS replacement for wasm_b/wasm_c (Node.js module)
├── wasm_browser.js    ← Browser drop-in (IIFE, sets window.__dd_wasm)
├── wasm_reverse.js    ← Reverse engineering script (extracts constants from .wasm)
├── datadome.wasm      ← Original WASM binary (for verification/RE)
├── README.md          ← This file
└── LICENSE            ← MIT License
```

---

## Signal Field Reference

The `wasm_b` result is sent to DataDome servers as the **`rYSEm4`** signal field. The `wasm_c` result is sent as **`bt6PrU`**. These are part of DataDome's outer signal collection:

| Signal Key | Value |
|---|---|
| `rYSEm4` | `wasm_b` result (the challenge hash) |
| `bt6PrU` | `wasm_c` result (memory integrity: `0` or `1`) |
| `M9QmDB` | WASM error string (if execution failed) |
| `UwaLut` | WASM execution time in ms |
| `JicUQI` | WASM load failure flag |

---

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.

> **Educational use only.** This project is intended for learning about WebAssembly-based browser fingerprinting. The authors do not endorse or encourage any activity that violates any website's Terms of Service.

---

## Contact

For questions, issues, DMCA requests, or anything else:

- **Telegram:** [@nacoblabs](https://t.me/nacoblabs)
- **GitHub:** [NacobLab](https://github.com/NacobLab)

**Free version** — [github.com/NacobLab/datadome-wasm](https://github.com/NacobLab/datadome-wasm)
