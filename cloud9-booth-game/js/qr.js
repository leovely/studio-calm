/* Skyline Draft Blitz — QR code for the share card.
 *
 * A small, self-contained QR encoder (byte mode, error correction level M,
 * versions 1-10). It draws a real, scannable code for the booth URL in
 * config.share.url, so the card on the screen can be scanned by a visitor's phone
 * with no library, no network call and no third-party script on the page.
 */
window.DraftBlitz = window.DraftBlitz || {};
(function (DB) {
  'use strict';

  /* [ec codewords per block, [[block count, data codewords per block], ...]] */
  var ECC_M = {
    1: [10, [[1, 16]]],
    2: [16, [[1, 28]]],
    3: [26, [[1, 44]]],
    4: [18, [[2, 32]]],
    5: [24, [[2, 43]]],
    6: [16, [[4, 27]]],
    7: [18, [[4, 31]]],
    8: [22, [[2, 38], [2, 39]]],
    9: [22, [[3, 36], [2, 37]]],
    10: [26, [[4, 43], [1, 44]]]
  };

  var ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50]
  };

  var MAX_VERSION = 10;
  var FORMAT_ECL_M = 0;          /* error correction indicator bits for level M */
  var G15 = 0x537;               /* BCH(15,5) generator */
  var G15_MASK = 0x5412;
  var G18 = 0x1f25;              /* BCH(18,6) generator, versions 7+ */

  /* ---------------------------------------------------------------- GF(256) */
  var EXP = new Uint8Array(512);
  var LOG = new Uint8Array(256);
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (var j = 255; j < 512; j++) EXP[j] = EXP[j - 255];
  })();

  function mul(a, b) {
    if (!a || !b) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(deg) {
    var g = [1];
    for (var i = 0; i < deg; i++) {
      var next = new Array(g.length + 1);
      for (var k = 0; k < next.length; k++) next[k] = 0;
      for (var j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= mul(g[j], EXP[i]);
      }
      g = next;
    }
    return g;
  }

  function rsRemainder(data, deg) {
    var gen = rsGenerator(deg);
    var res = new Array(deg);
    for (var k = 0; k < deg; k++) res[k] = 0;
    for (var i = 0; i < data.length; i++) {
      var factor = data[i] ^ res[0];
      res.shift();
      res.push(0);
      for (var j = 0; j < deg; j++) res[j] ^= mul(gen[j + 1], factor);
    }
    return res;
  }

  /* ------------------------------------------------------------ bit helpers */
  function bchDigit(data) {
    var digit = 0;
    while (data !== 0) { digit++; data >>>= 1; }
    return digit;
  }

  function bchTypeInfo(data) {
    var d = data << 10;
    while (bchDigit(d) - bchDigit(G15) >= 0) d ^= (G15 << (bchDigit(d) - bchDigit(G15)));
    return ((data << 10) | d) ^ G15_MASK;
  }

  function bchTypeNumber(data) {
    var d = data << 12;
    while (bchDigit(d) - bchDigit(G18) >= 0) d ^= (G18 << (bchDigit(d) - bchDigit(G18)));
    return (data << 12) | d;
  }

  /* --------------------------------------------------------------- encoding */
  function dataCodewordCount(version) {
    var groups = ECC_M[version][1];
    return groups.reduce(function (sum, g) { return sum + g[0] * g[1]; }, 0);
  }

  function utf8Bytes(text) {
    var out = [];
    var s = String(text);
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) { out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f)); }
      else if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
        var c2 = s.charCodeAt(++i);
        var cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else { out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f)); }
    }
    return out;
  }

  function pickVersion(byteLength) {
    for (var v = 1; v <= MAX_VERSION; v++) {
      var countBits = v <= 9 ? 8 : 16;
      var capacity = dataCodewordCount(v) * 8;
      if (4 + countBits + byteLength * 8 <= capacity) return v;
    }
    return null;
  }

  function encodeCodewords(bytes, version) {
    var bits = [];
    function push(value, len) {
      for (var i = len - 1; i >= 0; i--) bits.push((value >> i) & 1);
    }
    push(4, 4);                                     /* byte mode */
    push(bytes.length, version <= 9 ? 8 : 16);
    for (var i = 0; i < bytes.length; i++) push(bytes[i], 8);

    var capacityBits = dataCodewordCount(version) * 8;
    for (var t = 0; t < 4 && bits.length < capacityBits; t++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    var codewords = [];
    for (var b = 0; b < bits.length; b += 8) {
      var byte = 0;
      for (var k = 0; k < 8; k++) byte = (byte << 1) | bits[b + k];
      codewords.push(byte);
    }
    var pads = [0xec, 0x11];
    var p = 0;
    while (codewords.length < dataCodewordCount(version)) {
      codewords.push(pads[p % 2]);
      p += 1;
    }
    return codewords;
  }

  function interleave(codewords, version) {
    var spec = ECC_M[version];
    var ecLen = spec[0];
    var blocks = [];
    var index = 0;
    spec[1].forEach(function (group) {
      for (var i = 0; i < group[0]; i++) {
        blocks.push(codewords.slice(index, index + group[1]));
        index += group[1];
      }
    });
    var ecBlocks = blocks.map(function (block) { return rsRemainder(block, ecLen); });

    var out = [];
    var maxData = 0;
    blocks.forEach(function (block) { maxData = Math.max(maxData, block.length); });
    for (var i = 0; i < maxData; i++) {
      for (var b = 0; b < blocks.length; b++) if (i < blocks[b].length) out.push(blocks[b][i]);
    }
    for (var e = 0; e < ecLen; e++) {
      for (var c = 0; c < ecBlocks.length; c++) out.push(ecBlocks[c][e]);
    }
    return out;
  }

  /* ---------------------------------------------------------------- matrix */
  function maskBit(pattern, row, col) {
    switch (pattern) {
      case 0: return (row + col) % 2 === 0;
      case 1: return row % 2 === 0;
      case 2: return col % 3 === 0;
      case 3: return (row + col) % 3 === 0;
      case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
      case 5: return ((row * col) % 2) + ((row * col) % 3) === 0;
      case 6: return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
      default: return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
    }
  }

  function buildMatrix(version, codewords, maskPattern) {
    var size = version * 4 + 17;
    var modules = [];
    var fixed = [];
    for (var r = 0; r < size; r++) {
      modules.push(new Array(size));
      fixed.push(new Array(size));
      for (var c = 0; c < size; c++) { modules[r][c] = false; fixed[r][c] = false; }
    }

    function put(row, col, dark) {
      modules[row][col] = !!dark;
      fixed[row][col] = true;
    }

    /* finder patterns + separators */
    [[0, 0], [0, size - 7], [size - 7, 0]].forEach(function (pos) {
      for (var dr = -1; dr <= 7; dr++) {
        for (var dc = -1; dc <= 7; dc++) {
          var row = pos[0] + dr;
          var col = pos[1] + dc;
          if (row < 0 || col < 0 || row >= size || col >= size) continue;
          var dark = (dr >= 0 && dr <= 6 && (dc === 0 || dc === 6))
            || (dc >= 0 && dc <= 6 && (dr === 0 || dr === 6))
            || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
          put(row, col, dark);
        }
      }
    });

    /* alignment patterns (before the timing patterns: a centre on row or column 6
       still gets its own 5×5 pattern, and the timing line then fills around it) */
    var centers = ALIGN[version] || [];
    centers.forEach(function (row) {
      centers.forEach(function (col) {
        if (fixed[row][col]) return;
        for (var dr = -2; dr <= 2; dr++) {
          for (var dc = -2; dc <= 2; dc++) {
            put(row + dr, col + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      });
    });

    /* timing patterns */
    for (var i = 8; i < size - 8; i++) {
      if (!fixed[i][6]) put(i, 6, i % 2 === 0);
      if (!fixed[6][i]) put(6, i, i % 2 === 0);
    }

    /* format information (two copies) + the fixed dark module */
    var formatBits = bchTypeInfo((FORMAT_ECL_M << 3) | maskPattern);
    for (var f = 0; f < 15; f++) {
      var mod = ((formatBits >> f) & 1) === 1;
      if (f < 6) put(f, 8, mod);
      else if (f < 8) put(f + 1, 8, mod);
      else put(size - 15 + f, 8, mod);

      if (f < 8) put(8, size - f - 1, mod);
      else if (f < 9) put(8, 15 - f - 1 + 1, mod);
      else put(8, 15 - f - 1, mod);
    }
    put(size - 8, 8, true);

    /* version information, versions 7 and above */
    if (version >= 7) {
      var versionBits = bchTypeNumber(version);
      for (var v = 0; v < 18; v++) {
        var bit = ((versionBits >> v) & 1) === 1;
        put(Math.floor(v / 3), (v % 3) + size - 8 - 3, bit);
        put((v % 3) + size - 8 - 3, Math.floor(v / 3), bit);
      }
    }

    /* data modules, zigzag from the bottom right */
    var inc = -1;
    var row2 = size - 1;
    var bitIndex = 7;
    var byteIndex = 0;
    for (var col = size - 1; col > 0; col -= 2) {
      if (col === 6) col -= 1;
      for (;;) {
        for (var side = 0; side < 2; side++) {
          var target = col - side;
          if (target < 0) continue;
          if (fixed[row2][target]) continue;
          var dark2 = byteIndex < codewords.length
            ? ((codewords[byteIndex] >>> bitIndex) & 1) === 1
            : false;
          if (maskBit(maskPattern, row2, target)) dark2 = !dark2;
          modules[row2][target] = dark2;
          bitIndex -= 1;
          if (bitIndex === -1) { byteIndex += 1; bitIndex = 7; }
        }
        row2 += inc;
        if (row2 < 0 || row2 >= size) { row2 -= inc; inc = -inc; break; }
      }
    }
    return modules;
  }

  /* ----------------------------------------------------------------- penalty */
  function penalty(modules) {
    var size = modules.length;
    var score = 0;

    /* rule 1: runs of five or more of the same colour */
    for (var r = 0; r < size; r++) {
      var runColour = modules[r][0];
      var runLength = 1;
      for (var c = 1; c < size; c++) {
        if (modules[r][c] === runColour) runLength += 1;
        else {
          if (runLength >= 5) score += 3 + (runLength - 5);
          runColour = modules[r][c];
          runLength = 1;
        }
      }
      if (runLength >= 5) score += 3 + (runLength - 5);
    }
    for (var c2 = 0; c2 < size; c2++) {
      var colour = modules[0][c2];
      var len = 1;
      for (var r2 = 1; r2 < size; r2++) {
        if (modules[r2][c2] === colour) len += 1;
        else {
          if (len >= 5) score += 3 + (len - 5);
          colour = modules[r2][c2];
          len = 1;
        }
      }
      if (len >= 5) score += 3 + (len - 5);
    }

    /* rule 2: 2×2 blocks of one colour */
    for (var rb = 0; rb < size - 1; rb++) {
      for (var cb = 0; cb < size - 1; cb++) {
        var dark = 0;
        if (modules[rb][cb]) dark += 1;
        if (modules[rb + 1][cb]) dark += 1;
        if (modules[rb][cb + 1]) dark += 1;
        if (modules[rb + 1][cb + 1]) dark += 1;
        if (dark === 0 || dark === 4) score += 3;
      }
    }

    /* rule 3: finder-like 1:1:3:1:1 patterns */
    var pattern = [true, false, true, true, true, false, true];
    function matches(get, start) {
      for (var i = 0; i < 7; i++) if (get(start + i) !== pattern[i]) return false;
      return true;
    }
    for (var rr = 0; rr < size; rr++) {
      for (var cc = 0; cc <= size - 7; cc++) {
        if (matches(function (i) { return modules[rr][i]; }, cc)) score += 40;
      }
    }
    for (var cc2 = 0; cc2 < size; cc2++) {
      for (var rr2 = 0; rr2 <= size - 7; rr2++) {
        if (matches(function (i) { return modules[i][cc2]; }, rr2)) score += 40;
      }
    }

    /* rule 4: balance of dark and light */
    var darkCount = 0;
    for (var r4 = 0; r4 < size; r4++) {
      for (var c4 = 0; c4 < size; c4++) if (modules[r4][c4]) darkCount += 1;
    }
    var ratio = Math.abs((100 * darkCount) / (size * size) - 50) / 5;
    score += ratio * 10;
    return score;
  }

  /* -------------------------------------------------------------------- API */
  function encode(text) {
    var bytes = utf8Bytes(text);
    var version = pickVersion(bytes.length);
    if (!version) throw new Error('text too long for this QR encoder');
    var codewords = interleave(encodeCodewords(bytes, version), version);

    var best = null;
    for (var mask = 0; mask < 8; mask++) {
      var candidate = buildMatrix(version, codewords, mask);
      var score = penalty(candidate);
      if (!best || score < best.score) best = { modules: candidate, score: score, mask: mask };
    }
    return { size: version * 4 + 17, version: version, mask: best.mask, modules: best.modules };
  }

  /**
   * Draw a QR code on a canvas. The canvas is resized to a whole number of pixels
   * per module so no module gets a fuzzy edge; CSS decides how big it displays.
   */
  function draw(canvas, text) {
    if (!canvas || !canvas.getContext) return false;
    var code = encode(text);
    var base = Number(canvas.getAttribute('data-base-size') || canvas.width) || 132;
    if (!canvas.getAttribute('data-base-size')) canvas.setAttribute('data-base-size', String(base));

    var modulesAcross = code.size + 2;                 /* one module of quiet zone */
    var cell = Math.max(2, Math.floor(base / modulesAcross));
    var pixels = cell * modulesAcross;
    canvas.width = pixels;
    canvas.height = pixels;

    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pixels, pixels);
    ctx.fillStyle = '#0b1226';
    for (var y = 0; y < code.size; y++) {
      for (var x = 0; x < code.size; x++) {
        if (code.modules[y][x]) ctx.fillRect((x + 1) * cell, (y + 1) * cell, cell, cell);
      }
    }
    canvas.setAttribute('data-qr-version', String(code.version));
    canvas.setAttribute('aria-label', 'QR code linking to ' + text);
    return true;
  }

  DB.qr = { encode: encode, draw: draw };
})(window.DraftBlitz);
