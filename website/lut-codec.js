/* ==========================================================================
   CUBE TO XMP — Pure Browser 3D LUT Codec (.CUBE <-> Adobe .XMP RGBTable)
   100% client-side, zero uploads, byte-compatible with Python lut_core.py
   ========================================================================== */

(() => {
  const ENCODE_TABLE =
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?`'|()[]{}@%$#";
  const DECODE_MAP = new Int16Array(128).fill(-1);
  for (let i = 0; i < ENCODE_TABLE.length; i++) {
    DECODE_MAP[ENCODE_TABLE.charCodeAt(i)] = i;
  }

  /* ------------------------------------------------------------------------
     Lightweight RFC 1321 MD5 (Uint8Array -> 32-char lowercase hex)
     ------------------------------------------------------------------------ */
  function md5Hex(bytes) {
    const len = bytes.length;
    const bitLen = len * 8;
    const paddedLen = (((len + 8) >> 6) + 1) << 6;
    const buf = new Uint8Array(paddedLen);
    buf.set(bytes);
    buf[len] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(paddedLen - 8, bitLen >>> 0, true);
    view.setUint32(paddedLen - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

    const s = [
      7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
      5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
      4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
      6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
    ];
    const K = new Uint32Array(64);
    for (let i = 0; i < 64; i++) {
      K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
    }

    let a0 = 0x67452301;
    let b0 = 0xefcdab89;
    let c0 = 0x98badcfe;
    let d0 = 0x10325476;
    const M = new Uint32Array(16);

    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i++) {
        M[i] = view.getUint32(offset + i * 4, true);
      }
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) {
          F = (B & C) | (~B & D);
          g = i;
        } else if (i < 32) {
          F = (D & B) | (~D & C);
          g = (5 * i + 1) & 15;
        } else if (i < 48) {
          F = B ^ C ^ D;
          g = (3 * i + 5) & 15;
        } else {
          F = C ^ (B | ~D);
          g = (7 * i) & 15;
        }
        const sum = (A + F + K[i] + M[g]) >>> 0;
        const rot = (sum << s[i]) | (sum >>> (32 - s[i]));
        A = D;
        D = C;
        C = B;
        B = (B + rot) >>> 0;
      }
      a0 = (a0 + A) >>> 0;
      b0 = (b0 + B) >>> 0;
      c0 = (c0 + C) >>> 0;
      d0 = (d0 + D) >>> 0;
    }

    const out = new Uint8Array(16);
    const outView = new DataView(out.buffer);
    outView.setUint32(0, a0, true);
    outView.setUint32(4, b0, true);
    outView.setUint32(8, c0, true);
    outView.setUint32(12, d0, true);
    return Array.from(out, (b) => b.toString(16).padStart(2, "0")).join("");
  }

  /* ------------------------------------------------------------------------
     Native Zlib Compress / Decompress via Web Streams API
     ------------------------------------------------------------------------ */
  async function zlibCompress(bytes) {
    if (typeof CompressionStream === "undefined") {
      throw new Error("BROWSER_UNSUPPORTED");
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function zlibDecompress(bytes) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("BROWSER_UNSUPPORTED");
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  /* ------------------------------------------------------------------------
     Adobe Zlib-Base85 Codec
     ------------------------------------------------------------------------ */
  function encodeZlibBase85(data) {
    const padded = new Uint8Array(data.length + 3);
    padded.set(data);
    const view = new DataView(padded.buffer);
    const chars = [];
    let remaining = data.length;
    for (let i = 0; i < data.length; i += 4) {
      let x = view.getUint32(i, true);
      for (let j = 0; j < 5; j++) {
        chars.push(ENCODE_TABLE[x % 85]);
        x = Math.floor(x / 85);
        if (j > 0) {
          remaining -= 1;
          if (remaining === 0) break;
        }
      }
    }
    return chars.join("");
  }

  function decodeZlibBase85(str) {
    const out = [];
    let val = 0;
    let phase = 0;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code <= 32) continue;
      if (code >= 128 || DECODE_MAP[code] < 0) {
        throw new Error("INVALID_XMP_DATA");
      }
      const d = DECODE_MAP[code];
      phase++;
      if (phase === 1) val = d;
      else if (phase === 2) val += d * 85;
      else if (phase === 3) val += d * 7225;
      else if (phase === 4) val += d * 614125;
      else if (phase === 5) {
        val += d * 52200625;
        if (val > 0xffffffff) throw new Error("INVALID_XMP_DATA");
        out.push(val & 0xff, (val >>> 8) & 0xff, (val >>> 16) & 0xff, (val >>> 24) & 0xff);
        phase = 0;
      }
    }
    if (phase === 1) throw new Error("INVALID_XMP_DATA");
    if (phase === 2) out.push(val & 0xff);
    else if (phase === 3) out.push(val & 0xff, (val >>> 8) & 0xff);
    else if (phase === 4) out.push(val & 0xff, (val >>> 8) & 0xff, (val >>> 16) & 0xff);
    return new Uint8Array(out);
  }

  /* ------------------------------------------------------------------------
     Tetrahedral 3D Resampling (matches lut_core.interpolate_3d 1:1)
     samples stored as Float32Array [r,g,b, ...] in R-fastest order
     ------------------------------------------------------------------------ */
  function interpolate3D(samples, size, newSize = 32) {
    const out = new Float32Array(newSize * newSize * newSize * 3);
    const ratio = (size - 1) / (newSize - 1);
    const idxOf = (r, g, b) => (r + g * size + b * size * size) * 3;
    let dst = 0;

    for (let bi = 0; bi < newSize; bi++) {
      const bPos = bi * ratio;
      const b0 = Math.floor(bPos);
      const b1 = Math.min(b0 + 1, size - 1);
      const fb = bPos - b0;
      for (let gi = 0; gi < newSize; gi++) {
        const gPos = gi * ratio;
        const g0 = Math.floor(gPos);
        const g1 = Math.min(g0 + 1, size - 1);
        const fg = gPos - g0;
        for (let ri = 0; ri < newSize; ri++) {
          const rPos = ri * ratio;
          const r0 = Math.floor(rPos);
          const r1 = Math.min(r0 + 1, size - 1);
          const fr = rPos - r0;

          let i0, i1, i2, i3, w0, w1, w2, w3;
          if (fg >= fb && fb >= fr) {
            i0 = idxOf(r0, g0, b0); i1 = idxOf(r0, g1, b0);
            i2 = idxOf(r0, g1, b1); i3 = idxOf(r1, g1, b1);
            w0 = 1 - fg; w1 = fg - fb; w2 = fb - fr; w3 = fr;
          } else if (fb > fr && fr > fg) {
            i0 = idxOf(r0, g0, b0); i1 = idxOf(r0, g0, b1);
            i2 = idxOf(r1, g0, b1); i3 = idxOf(r1, g1, b1);
            w0 = 1 - fb; w1 = fb - fr; w2 = fr - fg; w3 = fg;
          } else if (fb > fg && fg >= fr) {
            i0 = idxOf(r0, g0, b0); i1 = idxOf(r0, g0, b1);
            i2 = idxOf(r0, g1, b1); i3 = idxOf(r1, g1, b1);
            w0 = 1 - fb; w1 = fb - fg; w2 = fg - fr; w3 = fr;
          } else if (fr >= fg && fg > fb) {
            i0 = idxOf(r0, g0, b0); i1 = idxOf(r1, g0, b0);
            i2 = idxOf(r1, g1, b0); i3 = idxOf(r1, g1, b1);
            w0 = 1 - fr; w1 = fr - fg; w2 = fg - fb; w3 = fb;
          } else if (fg > fr && fr >= fb) {
            i0 = idxOf(r0, g0, b0); i1 = idxOf(r0, g1, b0);
            i2 = idxOf(r1, g1, b0); i3 = idxOf(r1, g1, b1);
            w0 = 1 - fg; w1 = fg - fr; w2 = fr - fb; w3 = fb;
          } else {
            i0 = idxOf(r0, g0, b0); i1 = idxOf(r1, g0, b0);
            i2 = idxOf(r1, g0, b1); i3 = idxOf(r1, g1, b1);
            w0 = 1 - fr; w1 = fr - fb; w2 = fb - fg; w3 = fg;
          }

          out[dst++] = samples[i0] * w0 + samples[i1] * w1 + samples[i2] * w2 + samples[i3] * w3;
          out[dst++] = samples[i0 + 1] * w0 + samples[i1 + 1] * w1 + samples[i2 + 1] * w2 + samples[i3 + 1] * w3;
          out[dst++] = samples[i0 + 2] * w0 + samples[i1 + 2] * w1 + samples[i2 + 2] * w2 + samples[i3 + 2] * w3;
        }
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------------
     Parse & Build .CUBE
     ------------------------------------------------------------------------ */
  function parseCubeText(text, fallbackTitle = "My LUT") {
    const clean = text.replace(/^\uFEFF/, "");
    const lines = clean.split(/\r?\n/);
    let size = null;
    let title = fallbackTitle;
    const raw = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].split("#", 1)[0].trim();
      if (!line) continue;
      if (line.startsWith("LUT_1D_SIZE")) {
        throw new Error("UNSUPPORTED_1D");
      }
      if (line.startsWith("TITLE")) {
        const m = line.match(/^TITLE\s+"([^"]+)"/);
        if (m) title = m[1].trim() || fallbackTitle;
        continue;
      }
      if (line.startsWith("LUT_3D_SIZE")) {
        size = parseInt(line.split(/\s+/)[1], 10);
        continue;
      }
      if (line.startsWith("DOMAIN_MIN") || line.startsWith("DOMAIN_MAX")) {
        const parts = line.split(/\s+/);
        const expected = line.startsWith("DOMAIN_MIN") ? 0 : 1;
        if (parts.length !== 4 || parts.slice(1).some((v) => parseFloat(v) !== expected)) {
          throw new Error("UNSUPPORTED_DOMAIN");
        }
        continue;
      }
      const parts = line.split(/\s+/);
      if (parts.length >= 3) {
        const r = parseFloat(parts[0]);
        const g = parseFloat(parts[1]);
        const b = parseFloat(parts[2]);
        if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
          raw.push(r, g, b);
        }
      }
    }

    if (!Number.isInteger(size) || size < 2 || size > 65) {
      throw new Error("INVALID_CUBE_SIZE");
    }
    if (raw.length !== size * size * size * 3) {
      throw new Error("INVALID_CUBE_COUNT");
    }
    return {
      source: "CUBE",
      target: "XMP",
      title,
      size,
      samples: new Float32Array(raw),
    };
  }

  function buildCubeText(title, size, samples) {
    const safeTitle = String(title || "Extracted_LUT").replace(/"/g, "'").replace(/[\r\n]+/g, " ");
    const lines = [
      `TITLE "${safeTitle}"`,
      `LUT_3D_SIZE ${size}`,
      "DOMAIN_MIN 0.0 0.0 0.0",
      "DOMAIN_MAX 1.0 1.0 1.0",
      "",
    ];
    for (let i = 0; i < samples.length; i += 3) {
      lines.push(`${samples[i].toFixed(6)} ${samples[i + 1].toFixed(6)} ${samples[i + 2].toFixed(6)}`);
    }
    return lines.join("\n");
  }

  /* ------------------------------------------------------------------------
     Parse & Build Adobe .XMP (RGBTable)
     ------------------------------------------------------------------------ */
  function escapeXml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  async function parseXmpText(text, fallbackTitle = "Extracted_LUT") {
    let title = fallbackTitle;
    const nameMatch = text.match(/<crs:Name[\s\S]*?<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/i);
    if (nameMatch && nameMatch[1].trim()) {
      title = nameMatch[1].trim().replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
    }

    let tableStr = null;
    const digestMatch = text.match(/crs:RGBTable\s*=\s*"([0-9a-fA-F]{32})"/);
    if (digestMatch) {
      const digest = digestMatch[1];
      const tblRe = new RegExp(`crs:Table_${digest}\\s*=\\s*"([\\s\\S]*?)"`);
      const m = text.match(tblRe);
      if (m) tableStr = m[1];
    }
    if (!tableStr) {
      const fallbackMatch = text.match(/crs:Table_[0-9a-fA-F]{32}\s*=\s*"([\s\S]*?)"/);
      if (fallbackMatch) tableStr = fallbackMatch[1];
    }
    if (!tableStr) {
      throw new Error("NO_RGB_TABLE");
    }

    const compressed = decodeZlibBase85(tableStr);
    if (compressed.length < 4) throw new Error("INVALID_XMP_DATA");
    const compView = new DataView(compressed.buffer, compressed.byteOffset, compressed.byteLength);
    const uncompressedSize = compView.getUint32(0, true);
    const maxSize = 16 + 65 * 65 * 65 * 6 + 64;
    if (uncompressedSize < 16 || uncompressedSize > maxSize) {
      throw new Error("INVALID_XMP_DATA");
    }

    const blockData = await zlibDecompress(compressed.subarray(4));
    if (blockData.length !== uncompressedSize || blockData.length < 16) {
      throw new Error("INVALID_XMP_DATA");
    }
    const view = new DataView(blockData.buffer, blockData.byteOffset, blockData.byteLength);
    const dims = view.getUint32(8, true);
    const size = view.getUint32(12, true);
    if (dims !== 3 || size < 2 || size > 65 || blockData.length < 16 + size * size * size * 6) {
      throw new Error("INVALID_XMP_DATA");
    }

    const samples = new Float32Array(size * size * size * 3);
    const nopValue = new Uint16Array(size);
    for (let i = 0; i < size; i++) {
      nopValue[i] = Math.floor((i * 0xffff + Math.floor(size / 2)) / (size - 1));
    }

    let offset = 16;
    for (let r = 0; r < size; r++) {
      for (let g = 0; g < size; g++) {
        for (let b = 0; b < size; b++) {
          const tr = view.getUint16(offset, true);
          const tg = view.getUint16(offset + 2, true);
          const tb = view.getUint16(offset + 4, true);
          offset += 6;
          const idx = (r + g * size + b * size * size) * 3;
          samples[idx] = ((tr + nopValue[r]) & 0xffff) / 65535.0;
          samples[idx + 1] = ((tg + nopValue[g]) & 0xffff) / 65535.0;
          samples[idx + 2] = ((tb + nopValue[b]) & 0xffff) / 65535.0;
        }
      }
    }

    return {
      source: "XMP",
      target: "CUBE",
      title,
      size,
      samples,
    };
  }

  async function buildXmpText(title, size, samples) {
    let outSize = size;
    let outSamples = samples;
    if (outSize > 32) {
      outSamples = interpolate3D(samples, outSize, 32);
      outSize = 32;
    }

    const nopValue = new Uint16Array(outSize);
    for (let i = 0; i < outSize; i++) {
      nopValue[i] = Math.floor((i * 0xffff + Math.floor(outSize / 2)) / (outSize - 1));
    }

    const sampleBytesLen = outSize * outSize * outSize * 6;
    const totalLen = 16 + sampleBytesLen + 12 + 16;
    const blockData = new Uint8Array(totalLen);
    const view = new DataView(blockData.buffer);

    view.setUint32(0, 1, true);
    view.setUint32(4, 1, true);
    view.setUint32(8, 3, true);
    view.setUint32(12, outSize, true);

    for (let b = 0; b < outSize; b++) {
      for (let g = 0; g < outSize; g++) {
        for (let r = 0; r < outSize; r++) {
          const cubeIdx = (r + g * outSize + b * outSize * outSize) * 3;
          const outOff = 16 + (r * outSize * outSize + g * outSize + b) * 6;
          const rv = Math.max(0, Math.min(1, outSamples[cubeIdx]));
          const gv = Math.max(0, Math.min(1, outSamples[cubeIdx + 1]));
          const bv = Math.max(0, Math.min(1, outSamples[cubeIdx + 2]));
          view.setUint16(outOff, (Math.round(rv * 65535) - nopValue[r]) & 0xffff, true);
          view.setUint16(outOff + 2, (Math.round(gv * 65535) - nopValue[g]) & 0xffff, true);
          view.setUint16(outOff + 4, (Math.round(bv * 65535) - nopValue[b]) & 0xffff, true);
        }
      }
    }

    const tail = 16 + sampleBytesLen;
    view.setUint32(tail, 0, true);
    view.setUint32(tail + 4, 1, true);
    view.setUint32(tail + 8, 0, true);
    view.setFloat64(tail + 12, 0.0, true);
    view.setFloat64(tail + 20, 2.0, true);

    const md5Hash = md5Hex(blockData);
    const uuidSeed = new TextEncoder().encode(md5Hash + String(Math.floor(Date.now() / 1000)));
    const uuidStr = md5Hex(uuidSeed).toUpperCase();

    const zData = await zlibCompress(blockData);
    const compressedBlock = new Uint8Array(4 + zData.length);
    new DataView(compressedBlock.buffer).setUint32(0, totalLen, true);
    compressedBlock.set(zData, 4);
    const encodedStr = encodeZlibBase85(compressedBlock);
    const safeTitle = escapeXml(title || "My LUT");

    return `<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Adobe XMP Core 7.0-c000 1.000000, 0000/00/00-00:00:00        ">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"
   crs:PresetType="Look"
   crs:Cluster=""
   crs:UUID="${uuidStr}"
   crs:SupportsAmount="True"
   crs:SupportsColor="True"
   crs:SupportsMonochrome="True"
   crs:SupportsHighDynamicRange="True"
   crs:SupportsNormalDynamicRange="True"
   crs:SupportsSceneReferred="True"
   crs:SupportsOutputReferred="True"
   crs:RequiresRGBTables="False"
   crs:CameraModelRestriction=""
   crs:Copyright=""
   crs:ContactInfo=""
   crs:Version="14.3"
   crs:ProcessVersion="11.0"
   crs:ConvertToGrayscale="False"
   crs:RGBTable="${md5Hash}"
   crs:Table_${md5Hash}="${encodedStr}"
   crs:HasSettings="True">
   <crs:Name>
    <rdf:Alt>
     <rdf:li xml:lang="x-default">${safeTitle}</rdf:li>
    </rdf:Alt>
   </crs:Name>
   <crs:ShortName>
    <rdf:Alt>
     <rdf:li xml:lang="x-default"/>
    </rdf:Alt>
   </crs:ShortName>
   <crs:SortName>
    <rdf:Alt>
     <rdf:li xml:lang="x-default"/>
    </rdf:Alt>
   </crs:SortName>
   <crs:Group>
    <rdf:Alt>
     <rdf:li xml:lang="x-default">Profiles</rdf:li>
    </rdf:Alt>
   </crs:Group>
   <crs:Description>
    <rdf:Alt>
     <rdf:li xml:lang="x-default"/>
    </rdf:Alt>
   </crs:Description>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
`;
  }

  /* ------------------------------------------------------------------------
     Sample a single RGB [0..1] color through a parsed LUT (for color swatch)
     ------------------------------------------------------------------------ */
  function sampleLutRgb(doc, r, g, b) {
    const size = doc.size;
    const s = doc.samples;
    const rp = Math.max(0, Math.min(1, r)) * (size - 1);
    const gp = Math.max(0, Math.min(1, g)) * (size - 1);
    const bp = Math.max(0, Math.min(1, b)) * (size - 1);
    const r0 = Math.floor(rp), g0 = Math.floor(gp), b0 = Math.floor(bp);
    const r1 = Math.min(r0 + 1, size - 1);
    const g1 = Math.min(g0 + 1, size - 1);
    const b1 = Math.min(b0 + 1, size - 1);
    const fr = rp - r0, fg = gp - g0, fb = bp - b0;
    const at = (ri, gi, bi) => (ri + gi * size + bi * size * size) * 3;
    const out = [0, 0, 0];
    const corners = [
      [at(r0, g0, b0), (1 - fr) * (1 - fg) * (1 - fb)],
      [at(r1, g0, b0), fr * (1 - fg) * (1 - fb)],
      [at(r0, g1, b0), (1 - fr) * fg * (1 - fb)],
      [at(r1, g1, b0), fr * fg * (1 - fb)],
      [at(r0, g0, b1), (1 - fr) * (1 - fg) * fb],
      [at(r1, g0, b1), fr * (1 - fg) * fb],
      [at(r0, g1, b1), (1 - fr) * fg * fb],
      [at(r1, g1, b1), fr * fg * fb],
    ];
    for (let k = 0; k < 8; k++) {
      const [idx, w] = corners[k];
      out[0] += s[idx] * w;
      out[1] += s[idx + 1] * w;
      out[2] += s[idx + 2] * w;
    }
    return out.map((v) => Math.max(0, Math.min(255, Math.round(v * 255))));
  }

  const api = {
    parseCubeText,
    buildCubeText,
    parseXmpText,
    buildXmpText,
    sampleLutRgb,
  };

  if (typeof window !== "undefined") {
    window.LutCodec = api;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})();
