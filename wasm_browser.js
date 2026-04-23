// @nacoblabs | github.com/NacobLab/datadome-wasm | Free version | Educational use only | DMCA: Telegram @nacoblabs

(function() {
  'use strict';

  function ag(str, seed) {
    seed = Number(seed) >>> 0;
    var h1 = 0xDEADBEEF ^ seed;
    var h2 = 0x41C6CE57 ^ seed;
    for (var i = 0; i < str.length; i++) {
      var ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
    h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
    h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 4294967296 * (2097151 & h2) + (h1 >>> 0);
  }

  var K1 = 0x11010048;
  var C5 = 0x4ebd1887;
  var C6 = 0x4ef4faae;
  var C7 = 0x1ab87740;
  var C9 = 0x44ab293e;

  function wasmB(inputU32, userEnv, hc) {
    var i0 = inputU32[0] >>> 0;
    var i1 = inputU32[1] >>> 0;
    var i2 = inputU32[2] >>> 0;
    var i3 = inputU32[3] >>> 0;

    var H = ag(userEnv, hc) >>> 0;

    var left  = ((Math.imul(H, H) >>> 0) + (i2 & K1)) >>> 0;
    var inner = (((C9 + i0) >>> 0) & i2 & C5) >>> 0;
    var mid   = ((C7 & i3) ^ inner) >>> 0;
    var right = (((C6 + i1) >>> 0) ^ mid) >>> 0;

    return Math.imul(left, right) >>> 0;
  }

  function computeWasmB(userEnv) {
    var hc = navigator.hardwareConcurrency || 0;
    var tp = navigator.maxTouchPoints || 0;

    var input = new Uint32Array([
      ag(userEnv, hc) >>> 0,
      ag(userEnv, hc) >>> 0,
      ag(userEnv, hc) >>> 0,
      ag(userEnv, tp) >>> 0,
    ]);

    return wasmB(input, userEnv, hc);
  }

  function computeWasmC() {
    return 0;
  }

  window.__dd_wasm = {
    ag: ag,
    computeWasmB: computeWasmB,
    computeWasmC: computeWasmC,
    wasmB: wasmB,
  };

})();
