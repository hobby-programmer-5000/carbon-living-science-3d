// ============================================================================
// Carbon Living Science 3D — Procedural PBR Texture & Heightfield Synthesis
// Synthesizes tileable 512x512 Albedo, Tangent-Space Sobel Normal, and
// Spatially-Varying Roughness maps (Granite Rock, Alpine Moss Turf, Aged Oak
// Timber, Brushed Anodized Metal, Submerged Riverbed Cobbles) with zero CDN!
// ============================================================================

import * as THREE from "three";

function hash2Periodic(ix, iy, period, seed) {
  const px = ((ix % period) + period) % period;
  const py = ((iy % period) + period) % period;
  let n = (px * 374761393 + py * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296.0;
}

function valueNoisePeriodic(u, v, freq, seed) {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3.0 - 2.0 * fx);
  const sy = fy * fy * (3.0 - 2.0 * fy);

  const n00 = hash2Periodic(ix, iy, freq, seed);
  const n10 = hash2Periodic(ix + 1, iy, freq, seed);
  const n01 = hash2Periodic(ix, iy + 1, freq, seed);
  const n11 = hash2Periodic(ix + 1, iy + 1, freq, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

export function fbmPeriodic(u, v, baseFreq, octaves, seed) {
  let sum = 0.0;
  let amp = 0.5;
  let norm = 0.0;
  let freq = baseFreq;
  for (let o = 0; o < octaves; o++) {
    sum += amp * valueNoisePeriodic(u, v, freq, seed + o * 31);
    norm += amp;
    freq *= 2;
    amp *= 0.5;
  }
  return sum / (norm || 1.0);
}

export function ridgedPeriodic(u, v, baseFreq, octaves, seed) {
  let sum = 0.0;
  let amp = 0.5;
  let norm = 0.0;
  let freq = baseFreq;
  let prev = 1.0;
  for (let o = 0; o < octaves; o++) {
    const n = valueNoisePeriodic(u, v, freq, seed + o * 53);
    let r = 1.0 - Math.abs(n * 2.0 - 1.0);
    r = r * r;
    sum += r * amp * prev;
    prev = Math.max(0.25, r);
    norm += amp;
    freq *= 2;
    amp *= 0.52;
  }
  return Math.min(1.0, sum / (norm || 1.0));
}

function worleyPeriodic(u, v, cells, seed) {
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let minD1 = 99.0;
  let minD2 = 99.0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx;
      const cy = iy + dy;
      const px = cx + hash2Periodic(cx, cy, cells, seed);
      const py = cy + hash2Periodic(cx, cy, cells, seed + 97);
      const d = Math.hypot(x - px, y - py);
      if (d < minD1) {
        minD2 = minD1;
        minD1 = d;
      } else if (d < minD2) {
        minD2 = d;
      }
    }
  }
  return { f1: minD1, edge: Math.min(1.0, minD2 - minD1) };
}

// Non-periodic 2D noise for continuous world-space terrain elevation
function hash2World(ix, iy) {
  let n = (ix * 374761393 + iy * 668265263 + 918273645) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296.0;
}

function valueNoiseWorld(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3.0 - 2.0 * fx);
  const sy = fy * fy * (3.0 - 2.0 * fy);
  const n00 = hash2World(ix, iy);
  const n10 = hash2World(ix + 1, iy);
  const n01 = hash2World(ix, iy + 1);
  const n11 = hash2World(ix + 1, iy + 1);
  return (n00 + (n10 - n00) * sx) * (1 - sy) + (n01 + (n11 - n01) * sx) * sy;
}

export function fbmWorld(x, y, octaves = 5) {
  let sum = 0.0, amp = 0.5, freq = 1.0, norm = 0.0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoiseWorld(x * freq + i * 19.3, y * freq - i * 13.7);
    norm += amp;
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}

export function ridgedWorld(x, y, octaves = 5) {
  let sum = 0.0, amp = 0.55, freq = 1.0, weight = 1.0;
  for (let i = 0; i < octaves; i++) {
    const n = valueNoiseWorld(x * freq - i * 23.1, y * freq + i * 17.9);
    let signal = 1.0 - Math.abs(n * 2.0 - 1.0);
    signal *= signal;
    signal *= weight;
    weight = Math.max(0.15, Math.min(1.0, signal * 1.9));
    sum += signal * amp;
    freq *= 2.12;
    amp *= 0.48;
  }
  return sum;
}

// Alpine Valley Elevation Model:
// - Left foreground grassy/rocky bluff around x in [-26, -3], z in [-6, 18] (trebuchet & biomechanical arm)
// - Right/Center deep crystal alpine lake basin around x in [0, 24], z in [-14, 11] (bottom down to y = -3.8)
// - Majestic encircling jagged ridged-multifractal alpine peaks along z < -14 and outer rim!
export function evaluateAlpineTerrainHeight(x, z) {
  // Lake basin depression centered at (11.5, -1.5)
  const dxL = (x - 11.5) / 13.5;
  const dzL = (z + 1.5) / 12.2;
  const rLake2 = dxL * dxL + dzL * dzL;
  const lakeMask = Math.exp(-Math.pow(rLake2, 1.65) * 1.35);

  // Foreground observatory bluff on the left-front (-13, +5)
  const dxB = (x + 12.5) / 13.0;
  const dzB = (z - 4.8) / 12.5;
  const bluffPlateau = Math.exp(-(dxB * dxB + dzB * dzB) * 0.95);

  // Surrounding alpine mountain amphitheater with scenic central glacier col/pass for sky & aurora horizon!
  const backArc = Math.max(0.0, (-z - 10.5) / 27.0);
  const sideFlank = Math.max(0.0, (Math.abs(x) - 22.0) / 28.0);
  const colPassDip = 1.0 - 0.56 * Math.exp(-Math.pow((x - 3.5) / 13.5, 2)) * Math.min(1.0, Math.max(0.0, (-z - 12.0) / 14.0));
  const rimFactor = Math.pow(Math.min(1.75, backArc * 1.25 * colPassDip + sideFlank * 0.88), 1.36);

  const ridge = ridgedWorld(x * 0.058 + 3.1, z * 0.058 - 1.7, 6);
  const detail = fbmWorld(x * 0.24, z * 0.24, 4) - 0.5;
  const strataStep = Math.sin(ridge * 14.0) * 0.12;

  let h = 0.85 + detail * 0.85;
  // Add bluff height (flat enough at top for trebuchet at (-9.5, z=3.2))
  h += bluffPlateau * (3.35 + detail * 0.35);
  // Add towering jagged flanking alpine peaks & scenic pass
  h += rimFactor * (11.5 + ridge * 23.5 + strataStep * 2.2);
  // Carve deep alpine lake basin cleanly
  h = h * (1.0 - lakeMask * 0.88) - lakeMask * (3.65 + 0.55 * fbmWorld(x * 0.32, z * 0.32, 3));

  // Smooth flat pad for trebuchet base at (-9.5, 3.2)
  const dTreb = Math.hypot(x + 9.5, z - 3.2);
  if (dTreb < 5.2) {
    const padBlend = Math.pow(Math.max(0.0, 1.0 - dTreb / 5.2), 2.0);
    h = h * (1.0 - padBlend * 0.82) + 3.75 * (padBlend * 0.82);
  }
  return h;
}

function createDataTex(data, size, isColor, maxAnisotropy) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = maxAnisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildNormalAndRoughnessFromHeight(heightField, roughField, size, strength, maxAnisotropy) {
  const normData = new Uint8Array(size * size * 4);
  const roughData = new Uint8Array(size * size * 4);

  const sampleH = (x, y) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightField[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // 3x3 Sobel operator for crisp micro-surface normals
      const tl = sampleH(x - 1, y - 1), tc = sampleH(x, y - 1), tr = sampleH(x + 1, y - 1);
      const ml = sampleH(x - 1, y),                             mr = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1), bc = sampleH(x, y + 1), br = sampleH(x + 1, y + 1);

      const dX = (tr + 2.0 * mr + br - (tl + 2.0 * ml + bl)) * strength;
      const dY = (bl + 2.0 * bc + br - (tl + 2.0 * tc + tr)) * strength;
      let nx = -dX, ny = -dY, nz = 1.0;
      const invL = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invL; ny *= invL; nz *= invL;

      const idx4 = (y * size + x) * 4;
      normData[idx4]     = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      normData[idx4 + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      normData[idx4 + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      normData[idx4 + 3] = 255;

      const rByte = Math.max(8, Math.min(255, Math.round(roughField[y * size + x] * 255)));
      // glTF / Three.js standard: Green = roughness, Blue = metalness, Red = AO
      const aoByte = Math.max(90, Math.min(255, Math.round((0.68 + 0.32 * heightField[y * size + x]) * 255)));
      roughData[idx4]     = aoByte;
      roughData[idx4 + 1] = rByte;
      roughData[idx4 + 2] = 255;
      roughData[idx4 + 3] = 255;
    }
  }

  return {
    normalMap: createDataTex(normData, size, false, maxAnisotropy),
    roughnessMap: createDataTex(roughData, size, false, maxAnisotropy)
  };
}

export function buildProceduralPBRSet(renderer) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
  const SZ = 256;

  // 1. Alpine Granite & Fractured Cliff Rock PBR
  const rockCol = new Uint8Array(SZ * SZ * 4);
  const rockH = new Float32Array(SZ * SZ);
  const rockR = new Float32Array(SZ * SZ);
  for (let y = 0; y < SZ; y++) {
    const v = y / SZ;
    for (let x = 0; x < SZ; x++) {
      const u = x / SZ;
      const rid = ridgedPeriodic(u, v, 6, 4, 11);
      const cell = worleyPeriodic(u, v, 8, 29);
      const grain = fbmPeriodic(u, v, 24, 3, 71);
      const crack = Math.pow(cell.edge, 0.45);
      const h = Math.min(1.0, rid * 0.58 + crack * 0.30 + grain * 0.18);
      const idx = y * SZ + x;
      rockH[idx] = h;
      rockR[idx] = 0.62 + 0.30 * (1.0 - rid * 0.5) - (grain > 0.68 ? 0.18 : 0.0);

      const base = 76 + h * 74 + (grain - 0.5) * 28;
      const warm = rid * 16;
      const i4 = idx * 4;
      rockCol[i4]     = Math.max(24, Math.min(235, Math.round(base + warm * 0.7)));
      rockCol[i4 + 1] = Math.max(24, Math.min(235, Math.round(base + warm * 0.25)));
      rockCol[i4 + 2] = Math.max(26, Math.min(240, Math.round(base + 4)));
      rockCol[i4 + 3] = 255;
    }
  }
  const rockNR = buildNormalAndRoughnessFromHeight(rockH, rockR, SZ, 3.4, maxAniso);

  // 2. Alpine Moss & Meadow Turf PBR
  const turfCol = new Uint8Array(SZ * SZ * 4);
  const turfH = new Float32Array(SZ * SZ);
  const turfR = new Float32Array(SZ * SZ);
  for (let y = 0; y < SZ; y++) {
    const v = y / SZ;
    for (let x = 0; x < SZ; x++) {
      const u = x / SZ;
      const tuft = worleyPeriodic(u, v, 14, 103);
      const fbm = fbmPeriodic(u, v, 10, 4, 151);
      const micro = fbmPeriodic(u, v, 32, 2, 199);
      const mossMound = Math.max(0.0, 1.0 - tuft.f1 * 0.85);
      const h = mossMound * 0.52 + fbm * 0.33 + micro * 0.15;
      const idx = y * SZ + x;
      turfH[idx] = h;
      turfR[idx] = 0.76 + 0.18 * (1.0 - mossMound);

      const dryMix = Math.max(0.0, Math.min(1.0, (fbm - 0.36) * 2.1));
      const r = 56 + mossMound * 48 + dryMix * 54 + (micro - 0.5) * 18;
      const g = 82 + mossMound * 58 + dryMix * 36 + (micro - 0.5) * 20;
      const b = 32 + mossMound * 22 + dryMix * 14;
      const i4 = idx * 4;
      turfCol[i4]     = Math.max(18, Math.min(220, Math.round(r)));
      turfCol[i4 + 1] = Math.max(28, Math.min(230, Math.round(g)));
      turfCol[i4 + 2] = Math.max(12, Math.min(160, Math.round(b)));
      turfCol[i4 + 3] = 255;
    }
  }
  const turfNR = buildNormalAndRoughnessFromHeight(turfH, turfR, SZ, 2.6, maxAniso);

  // 3. Weathered Medieval Oak Timber PBR
  const woodCol = new Uint8Array(SZ * SZ * 4);
  const woodH = new Float32Array(SZ * SZ);
  const woodR = new Float32Array(SZ * SZ);
  for (let y = 0; y < SZ; y++) {
    const v = y / SZ;
    for (let x = 0; x < SZ; x++) {
      const u = x / SZ;
      const warp = fbmPeriodic(u, v, 4, 3, 311) * 0.22;
      const rings = 0.5 + 0.5 * Math.sin((v * 14.0 + warp * 8.0) * Math.PI * 2.0);
      const fibers = valueNoisePeriodic(u, v * 0.15, 48, 353);
      const plankSeam = Math.abs(((v * 4.0) % 1.0) - 0.5) > 0.485 ? 0.25 : 1.0;
      const h = (rings * 0.42 + fibers * 0.58) * plankSeam;
      const idx = y * SZ + x;
      woodH[idx] = h;
      woodR[idx] = 0.52 + (1.0 - rings) * 0.28;

      const tone = (0.58 + 0.42 * rings) * (0.84 + 0.24 * fibers) * plankSeam;
      const i4 = idx * 4;
      woodCol[i4]     = Math.max(24, Math.min(225, Math.round(146 * tone)));
      woodCol[i4 + 1] = Math.max(18, Math.min(195, Math.round(102 * tone)));
      woodCol[i4 + 2] = Math.max(12, Math.min(155, Math.round(64 * tone)));
      woodCol[i4 + 3] = 255;
    }
  }
  const woodNR = buildNormalAndRoughnessFromHeight(woodH, woodR, SZ, 2.4, maxAniso);

  // 4. Bead-Blasted Anodized Titanium & Machined Metal Isotropic Micro-Grain PBR
  const metalH = new Float32Array(SZ * SZ);
  const metalR = new Float32Array(SZ * SZ);
  for (let y = 0; y < SZ; y++) {
    const v = y / SZ;
    for (let x = 0; x < SZ; x++) {
      const u = x / SZ;
      const grain = fbmPeriodic(u, v, 32, 3, 419) * 0.65 + valueNoisePeriodic(u, v, 64, 443) * 0.35;
      const idx = y * SZ + x;
      metalH[idx] = grain;
      metalR[idx] = 0.20 + grain * 0.14;
    }
  }
  const metalNR = buildNormalAndRoughnessFromHeight(metalH, metalR, SZ, 0.55, maxAniso);

  // 4B. CNC-Machined Matte-Black Anodized M6 Optical Breadboard PBR (8x8 Tapped Grid)
  const bbCol = new Uint8Array(SZ * SZ * 4);
  const bbH = new Float32Array(SZ * SZ);
  const bbR = new Float32Array(SZ * SZ);
  for (let y = 0; y < SZ; y++) {
    const v = y / SZ;
    for (let x = 0; x < SZ; x++) {
      const u = x / SZ;
      const gx = (u * 8.0) % 1.0 - 0.5;
      const gy = (v * 8.0) % 1.0 - 0.5;
      const rHole = Math.hypot(gx, gy);
      const micro = fbmPeriodic(u, v, 48, 2, 613);
      let h = 0.72 + (micro - 0.5) * 0.06;
      let rough = 0.34 + (micro - 0.5) * 0.06;
      let cr = 26, cg = 31, cb = 40;

      if (rHole < 0.115) {
        // Dark threaded M6 bore interior
        h = 0.05;
        rough = 0.78;
        cr = 8; cg = 10; cb = 14;
      } else if (rHole < 0.165) {
        // Machined stainless chamfered countersink bevel
        const bevel = (rHole - 0.115) / 0.05;
        h = 0.25 + bevel * 0.47;
        rough = 0.16;
        cr = 142; cg = 152; cb = 166;
      } else if (Math.abs(gx) > 0.488 || Math.abs(gy) > 0.488) {
        // Subtle laser-etched 25mm metric coordinate ruling
        cr = 44; cg = 54; cb = 68;
      }

      const idx = y * SZ + x;
      bbH[idx] = h;
      bbR[idx] = rough;
      const i4 = idx * 4;
      bbCol[i4] = cr;
      bbCol[i4 + 1] = cg;
      bbCol[i4 + 2] = cb;
      bbCol[i4 + 3] = 255;
    }
  }
  const bbNR = buildNormalAndRoughnessFromHeight(bbH, bbR, SZ, 1.85, maxAniso);

  // 5. Submerged Riverbed Cobble & Quartz Sand PBR
  const bedCol = new Uint8Array(SZ * SZ * 4);
  const bedH = new Float32Array(SZ * SZ);
  const bedR = new Float32Array(SZ * SZ);
  for (let y = 0; y < SZ; y++) {
    const v = y / SZ;
    for (let x = 0; x < SZ; x++) {
      const u = x / SZ;
      const cob = worleyPeriodic(u, v, 10, 509);
      const sand = fbmPeriodic(u, v, 20, 3, 547);
      const pebble = Math.max(0.0, 1.0 - Math.pow(cob.f1 * 1.15, 1.6));
      const h = pebble * 0.72 + sand * 0.28;
      const idx = y * SZ + x;
      bedH[idx] = h;
      bedR[idx] = 0.35 + (1.0 - pebble) * 0.42;

      const tint = hash2Periodic(Math.floor(u * 10), Math.floor(v * 10), 10, 577);
      const base = 92 + pebble * 68 + sand * 26 + (tint - 0.5) * 32;
      const i4 = idx * 4;
      bedCol[i4]     = Math.max(28, Math.min(230, Math.round(base * 1.04)));
      bedCol[i4 + 1] = Math.max(28, Math.min(225, Math.round(base * 0.98)));
      bedCol[i4 + 2] = Math.max(26, Math.min(215, Math.round(base * 0.86)));
      bedCol[i4 + 3] = 255;
    }
  }
  const bedNR = buildNormalAndRoughnessFromHeight(bedH, bedR, SZ, 3.0, maxAniso);

  // 6. Soft Radial Glow Sprite Texture for Stars, Solar Corona & Sparks
  const gSz = 64;
  const glowData = new Uint8Array(gSz * gSz * 4);
  for (let y = 0; y < gSz; y++) {
    for (let x = 0; x < gSz; x++) {
      const dx = (x + 0.5) / gSz * 2.0 - 1.0;
      const dy = (y + 0.5) / gSz * 2.0 - 1.0;
      const r = Math.min(1.0, Math.hypot(dx, dy));
      const falloff = Math.pow(1.0 - r, 2.4);
      const i4 = (y * gSz + x) * 4;
      glowData[i4] = 255;
      glowData[i4 + 1] = 255;
      glowData[i4 + 2] = 255;
      glowData[i4 + 3] = Math.round(falloff * 255);
    }
  }
  const glowTex = new THREE.DataTexture(glowData, gSz, gSz, THREE.RGBAFormat, THREE.UnsignedByteType);
  glowTex.magFilter = THREE.LinearFilter;
  glowTex.minFilter = THREE.LinearFilter;
  glowTex.needsUpdate = true;

  return {
    rock: {
      map: createDataTex(rockCol, SZ, true, maxAniso),
      normalMap: rockNR.normalMap,
      roughnessMap: rockNR.roughnessMap
    },
    turf: {
      map: createDataTex(turfCol, SZ, true, maxAniso),
      normalMap: turfNR.normalMap,
      roughnessMap: turfNR.roughnessMap
    },
    wood: {
      map: createDataTex(woodCol, SZ, true, maxAniso),
      normalMap: woodNR.normalMap,
      roughnessMap: woodNR.roughnessMap
    },
    metal: {
      normalMap: metalNR.normalMap,
      roughnessMap: metalNR.roughnessMap
    },
    breadboard: {
      map: createDataTex(bbCol, SZ, true, maxAniso),
      normalMap: bbNR.normalMap,
      roughnessMap: bbNR.roughnessMap
    },
    riverbed: {
      map: createDataTex(bedCol, SZ, true, maxAniso),
      normalMap: bedNR.normalMap,
      roughnessMap: bedNR.roughnessMap
    },
    glowTex
  };
}
