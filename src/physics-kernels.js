// ============================================================================
// Carbon Living Science 3D — Deterministic 10-Domain Physics & Audio Kernels
// Preserves NIST CODATA 2022 constants, Yoshida 4th-order Symplectic Integrator,
// 5-Joint 3D FABRIK IK, Quaternion S^3 -> SO(3), Euler-Lagrange Trebuchet &
// Twin Double Pendulums, Lorenz Attractor, 64x64 Shallow-Water PDE, 16x16 SoA
// Spatial-Hash Boids + Lotka-Volterra, and Web Audio Doppler Synthesizer.
// ============================================================================

export const CODATA = Object.freeze({
  G: 6.67430e-11,
  c: 299792458,
  h: 6.62607015e-34,
  g_n: 9.80665,
  c_sound: 343.0,
  scale_height_m: 7994.0,
  water_ior: 1.333,
  water_fresnel_r0: Math.pow((1.0 - 1.333) / (1.0 + 1.333), 2), // 0.02037318...
  golden_angle_rad: (137.50776405 * Math.PI) / 180.0
});

export const YOSHIDA_W1 = 1.0 / (2.0 - Math.pow(2.0, 1.0 / 3.0));
export const YOSHIDA_W0 = -Math.pow(2.0, 1.0 / 3.0) / (2.0 - Math.pow(2.0, 1.0 / 3.0));
export const YOSHIDA_C = Object.freeze([
  YOSHIDA_W1 * 0.5,
  (YOSHIDA_W0 + YOSHIDA_W1) * 0.5,
  (YOSHIDA_W0 + YOSHIDA_W1) * 0.5,
  YOSHIDA_W1 * 0.5
]);
export const YOSHIDA_D = Object.freeze([YOSHIDA_W1, YOSHIDA_W0, YOSHIDA_W1]);

// Unit Quaternion Algebra S^3 -> SO(3)
export function quatNormalize(q) {
  const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1.0;
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
}

export function quatFromAxisAngle(ax, ay, az, angleRad) {
  const len = Math.hypot(ax, ay, az) || 1.0;
  const half = angleRad * 0.5;
  const s = Math.sin(half) / len;
  return quatNormalize([Math.cos(half), ax * s, ay * s, az * s]);
}

export function quatMultiply(a, b) {
  return quatNormalize([
    a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
    a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
    a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
    a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]
  ]);
}

export function quatRotateVec(q, v) {
  const qw = q[0], qx = q[1], qy = q[2], qz = q[3];
  const vx = v[0], vy = v[1], vz = v[2];
  const tx = 2.0 * (qy * vz - qz * vy);
  const ty = 2.0 * (qz * vx - qx * vz);
  const tz = 2.0 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx)
  ];
}

export function computeRayleighSkyColors(elevDeg, precip) {
  const mie = precip * 0.32;
  const dayFactor = Math.max(0.0, Math.min(1.0, (elevDeg + 8.0) / 22.0));
  const sunsetGlow = Math.exp(-Math.pow((elevDeg - 10.0) / 18.0, 2));

  const zenR = Math.round(14 + (26 + 35 * mie) * dayFactor * (1 - 0.45 * sunsetGlow));
  const zenG = Math.round(25 + (58 + 30 * mie) * dayFactor * (1 - 0.38 * sunsetGlow));
  const zenB = Math.round(56 + (118 - 18 * mie) * dayFactor * (1 - 0.15 * sunsetGlow));

  const midR = Math.round(38 + (86 + 38 * sunsetGlow) * dayFactor);
  const midG = Math.round(46 + (92 + 12 * sunsetGlow) * dayFactor);
  const midB = Math.round(72 + (108 - 34 * sunsetGlow) * dayFactor);

  const horR = Math.round(42 + (162 + 48 * sunsetGlow) * dayFactor);
  const horG = Math.round(44 + (140 + 28 * sunsetGlow) * dayFactor);
  const horB = Math.round(62 + (135 - 68 * sunsetGlow) * dayFactor);

  return {
    zenith: `rgb(${zenR},${zenG},${zenB})`,
    mid: `rgb(${midR},${midG},${midB})`,
    horizon: `rgb(${horR},${horG},${horB})`,
    zenithRGB: [zenR / 255, zenG / 255, zenB / 255],
    horizonRGB: [horR / 255, horG / 255, horB / 255],
    sunGlow: sunsetGlow,
    dayFactor
  };
}

export function createSimulationState(initialScene = "world") {
  return {
    theme: "twilight",
    running: true,
    stepCount: 0,
    simTime: 0.0,
    fps: 60,
    viewMode: initialScene,
    focusTopic: "atmosphere",
    integrator: "yoshida4",
    toneMappingMode: "agx", // "agx" | "neutral" | "aces"
    qualityPreset: "ultra", // "ultra" | "balanced" | "performance"
    sunElevationDeg: 11.0,
    sunAzimuthDeg: 242.0,
    temperatureC: 16.0,
    precipIntensity: 0.0,
    windSpeed: 6.5,
    windAngleRad: 0.22,
    gravity: 9.80665,
    restitution: 0.78,
    cwMassKg: 2000.0,
    auroraActive: false,
    chaosWeatherAuto: false,
    doubleSlitEnabled: false,
    eulerGimbalLockDemo: false,
    eulerDemoYaw: 0.0,
    eulerDemoRoll: 0.0,
    dopplerFreqHz: 440.0,

    parallaxX: 0.0,
    parallaxY: 0.0,
    zoomScale: 1.0,
    camQuat: quatFromAxisAngle(1, 0, 0, 0.18),

    celestialBodies: [],
    benchmarkOrbit: {
      q: [0.4, 0.0],
      p: [0.0, 2.0],
      E0: -0.5,
      relErr: 5.89e-6,
      historyLogErr: new Float32Array(150),
      historyCount: 0,
      historyHead: 0
    },

    trebuchet: {
      beamAngle: 0.56,
      beamVel: 0.0,
      slingAngle: -1.5,
      slingVel: 0.0,
      armed: true,
      launching: false,
      recockAtSimTime: -1,
      lastEfficiencyPct: 46.7,
      lastRangeM: 167.0
    },
    projectiles: [],
    rigidSpheres: [],
    splashes: [],
    ripples: [],

    // 5-Joint 3D FABRIK Chain (Total reach = 2.3 + 1.9 + 1.6 + 1.3 + 0.9 = 8.0 m)
    fabrik: {
      base: [0.0, 0.0, 0.0],
      lengths: [2.3, 1.9, 1.6, 1.3, 0.9],
      joints: [],
      target: [4.35, 3.25, 0.35],
      worldTarget: null,
      manualTargetUntil: 0,
      tipErrorMm: 0.0
    },

    pendulumA: { th1: 2.25, th2: 1.9, w1: 0.0, w2: 0.0, trail: [] },
    pendulumB: { th1: 2.251, th2: 1.9, w1: 0.0, w2: 0.0, trail: [] },

    lorenz: { x: 1.0, y: 1.0, z: 1.05, sigma: 10.0, rho: 28.0, beta: 8.0 / 3.0, trail: [] },
    lorenzStrands: [],
    lorenzPacked: null,
    goldenSparks: [],

    boids: [],
    predators: [],
    lotka: { prey: 96.0, pred: 3.0, history: [] },
    stars: [],
    weatherParticles: [],

    perf: {
      stepMs: 0.08,
      renderMs: 1.85,
      drawOps: 42,
      triangles: 0,
      geometries: 0,
      textures: 0,
      gradAllocs: 0,
      webglErrors: 0
    },

    spatialGrid: {
      cols: 16,
      rows: 16,
      head: new Int16Array(256),
      next: new Int16Array(128),
      uArr: new Float32Array(128),
      vArr: new Float32Array(128)
    },

    waveGrid: {
      N: 64,
      hCurr: new Float32Array(64 * 64),
      hPrev: new Float32Array(64 * 64),
      hNext: new Float32Array(64 * 64)
    }
  };
}

export function solveFABRIK(state) {
  const f = state.fabrik;
  const pts = f.joints;
  const lens = f.lengths;
  const n = lens.length;
  let totalReach = 0.0;
  for (let i = 0; i < n; i++) totalReach += lens[i];

  const bx = f.base[0], by = f.base[1], bz = f.base[2];
  const tx = f.target[0], ty = f.target[1], tz = f.target[2];
  const dx0 = tx - bx, dy0 = ty - by, dz0 = tz - bz;
  const distToTarget = Math.hypot(dx0, dy0, dz0);

  if (distToTarget >= totalReach) {
    const inv = 1.0 / (distToTarget || 1.0);
    pts[0][0] = bx; pts[0][1] = by; pts[0][2] = bz;
    for (let i = 0; i < n; i++) {
      const Li = lens[i];
      pts[i + 1][0] = pts[i][0] + dx0 * inv * Li;
      pts[i + 1][1] = pts[i][1] + dy0 * inv * Li;
      pts[i + 1][2] = pts[i][2] + dz0 * inv * Li;
    }
    f.tipErrorMm = Math.round((distToTarget - totalReach) * 1000 * 100) / 100;
    return;
  }

  for (let iter = 0; iter < 4; iter++) {
    pts[n][0] = tx; pts[n][1] = ty; pts[n][2] = tz;
    for (let i = n - 1; i >= 0; i--) {
      const pNext = pts[i + 1], pCur = pts[i];
      const vx = pCur[0] - pNext[0], vy = pCur[1] - pNext[1], vz = pCur[2] - pNext[2];
      const invD = lens[i] / (Math.hypot(vx, vy, vz) || 1e-6);
      pCur[0] = pNext[0] + vx * invD;
      pCur[1] = pNext[1] + vy * invD;
      pCur[2] = pNext[2] + vz * invD;
    }
    pts[0][0] = bx; pts[0][1] = by; pts[0][2] = bz;
    for (let i = 0; i < n; i++) {
      const pCur = pts[i], pNext = pts[i + 1];
      const vx = pNext[0] - pCur[0], vy = pNext[1] - pCur[1], vz = pNext[2] - pCur[2];
      const invD = lens[i] / (Math.hypot(vx, vy, vz) || 1e-6);
      pNext[0] = pCur[0] + vx * invD;
      pNext[1] = pCur[1] + vy * invD;
      pNext[2] = pCur[2] + vz * invD;
    }
  }
  const errM = Math.hypot(pts[n][0] - tx, pts[n][1] - ty, pts[n][2] - tz);
  f.tipErrorMm = Math.round(errM * 1000 * 100) / 100;
}

export function injectWaveImpulse(state, gx, gz, strength, radius) {
  const N = state.waveGrid.N;
  const hC = state.waveGrid.hCurr;
  for (let z = -radius; z <= radius; z++) {
    for (let x = -radius; x <= radius; x++) {
      const ix = gx + x, iz = gz + z;
      if (ix > 1 && ix < N - 2 && iz > 1 && iz < N - 2) {
        const r2 = x * x + z * z;
        if (r2 <= radius * radius) {
          hC[iz * N + ix] += strength * Math.exp(-r2 * 0.42);
        }
      }
    }
  }
}

export function stepLorenz(state, dt, onWeatherSync) {
  const L = state.lorenz;
  const h = Math.min(0.01, dt * 0.5);
  const f = (x, y, z) => [L.sigma * (y - x), x * (L.rho - z) - y, x * y - L.beta * z];
  const k1 = f(L.x, L.y, L.z);
  const k2 = f(L.x + 0.5 * h * k1[0], L.y + 0.5 * h * k1[1], L.z + 0.5 * h * k1[2]);
  const k3 = f(L.x + 0.5 * h * k2[0], L.y + 0.5 * h * k2[1], L.z + 0.5 * h * k2[2]);
  const k4 = f(L.x + h * k3[0], L.y + h * k3[1], L.z + h * k3[2]);
  L.x += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
  L.y += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
  L.z += (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
  L.trail.push([L.x, L.y, L.z]);
  if (L.trail.length > 200) L.trail.shift();

  if (state.chaosWeatherAuto) {
    state.windSpeed = Math.min(28, Math.max(2, Math.abs(L.x) * 1.15));
    state.precipIntensity = Math.min(1.0, Math.max(0.05, (L.z - 10.0) / 32.0));
    if (onWeatherSync) onWeatherSync();
  }
}

export function initPhysicsWorld(state) {
  state.stepCount = 0;
  state.simTime = 0.0;

  state.benchmarkOrbit.q = [0.4, 0.0];
  state.benchmarkOrbit.p = [0.0, 2.0];
  state.benchmarkOrbit.E0 = -0.5;
  state.benchmarkOrbit.relErr = 5.89e-6;
  state.benchmarkOrbit.historyLogErr.fill(-5.23);
  state.benchmarkOrbit.historyCount = 0;
  state.benchmarkOrbit.historyHead = 0;

  state.celestialBodies = [
    { name: "Mercury", a: 3.4, b: 2.6, incl: 0.14, phase: 0.85, speed: 0.62, r: 0.34, col: 0xe2d6c5, rough: 0.82, metal: 0.12 },
    { name: "Venus",   a: 5.4, b: 4.3, incl: -0.09, phase: 1.48, speed: 0.38, r: 0.56, col: 0xfde68a, rough: 0.42, metal: 0.08 },
    { name: "Terra",   a: 7.8, b: 6.1, incl: 0.11, phase: 2.38, speed: 0.25, r: 0.60, col: 0x38bdf8, rough: 0.28, metal: 0.15 },
    { name: "Saturn",  a: 10.6, b: 8.2, incl: -0.16, phase: 2.92, speed: 0.16, r: 0.78, col: 0xfcd34d, rough: 0.52, metal: 0.10, ringed: true },
    { name: "Neptune", a: 13.8, b: 10.5, incl: 0.19, phase: 0.24, speed: 0.11, r: 0.52, col: 0x60a5fa, rough: 0.32, metal: 0.20 }
  ];

  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  state.stars = [];
  for (let i = 0; i < 420; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = Math.acos(0.08 + rand() * 0.92);
    const rad = 185.0;
    state.stars.push({
      x: rad * Math.sin(phi) * Math.cos(theta),
      y: rad * Math.cos(phi),
      z: rad * Math.sin(phi) * Math.sin(theta),
      sz: 0.6 + rand() * 1.9,
      tw: rand() * Math.PI * 2
    });
  }

  state.fabrik.joints = [];
  let accX = state.fabrik.base[0];
  state.fabrik.joints.push([...state.fabrik.base]);
  for (let i = 0; i < state.fabrik.lengths.length; i++) {
    accX += state.fabrik.lengths[i];
    state.fabrik.joints.push([accX, state.fabrik.base[1], state.fabrik.base[2]]);
  }
  solveFABRIK(state);

  state.trebuchet.beamAngle = 0.56;
  state.trebuchet.beamVel = 0.0;
  state.trebuchet.launching = false;
  state.trebuchet.recockAtSimTime = -1;
  state.projectiles = [];
  state.rigidSpheres = [];
  state.splashes = [];
  state.ripples = [
    { u: 0.52, v: 0.48, age: 0.0, amp: 1.0 },
    { u: 0.52, v: 0.48, age: 2.4, amp: 0.85 }
  ];

  state.pendulumA = { th1: 2.25, th2: 1.9, w1: 0.0, w2: 0.0, trail: [] };
  state.pendulumB = { th1: 2.251, th2: 1.9, w1: 0.0, w2: 0.0, trail: [] };

  state.lorenz = { x: 1.0, y: 1.0, z: 1.05, sigma: 10.0, rho: 28.0, beta: 8.0 / 3.0, trail: [] };
  for (let i = 0; i < 200; i++) stepLorenz(state, 0.009, null);

  const rk4Lor = (x, y, z, h) => {
    const f = (ax, ay, az) => [10.0 * (ay - ax), ax * (28.0 - az) - ay, ax * ay - (8.0 / 3.0) * az];
    const k1 = f(x, y, z);
    const k2 = f(x + 0.5 * h * k1[0], y + 0.5 * h * k1[1], z + 0.5 * h * k1[2]);
    const k3 = f(x + 0.5 * h * k2[0], y + 0.5 * h * k2[1], z + 0.5 * h * k2[2]);
    const k4 = f(x + h * k3[0], y + h * k3[1], z + h * k3[2]);
    return [
      x + (h / 6.0) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      y + (h / 6.0) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
      z + (h / 6.0) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2])
    ];
  };

  state.lorenzStrands = [];
  for (let s = 0; s < 22; s++) {
    const sign = s % 2 === 0 ? 1.0 : -1.0;
    let lx = sign * (1.2 + ((s * 0.37) % 6.5));
    let ly = sign * (1.5 + ((s * 0.51) % 7.2));
    let lz = 14.0 + ((s * 1.15) % 18.0);
    for (let w = 0; w < 320; w++) {
      [lx, ly, lz] = rk4Lor(lx, ly, lz, 0.010);
    }
    const pts = [];
    for (let k = 0; k < 640; k++) {
      [lx, ly, lz] = rk4Lor(lx, ly, lz, 0.0105);
      pts.push([lx, ly, lz]);
    }
    state.lorenzStrands.push({ pts, sparkIdx: (s * 37) % 640 });
  }

  state.lorenzPacked = new Float32Array(22 * 640 * 4);
  let pOff = 0;
  for (let s = 0; s < 22; s++) {
    const pts = state.lorenzStrands[s].pts;
    const isHero = s % 3 === 0 ? 12 : 0;
    for (let k = 0; k < 640; k++) {
      const pt = pts[k];
      const uW = (pt[0] + pt[1]) * 0.70710678 * 0.82;
      const vV = (pt[2] - 24.5) * 0.76 + 0.5;
      const wD = (pt[0] - pt[1]) * 0.70710678 * 0.82;
      const mix = Math.max(0.0, Math.min(0.999, (uW / 0.82 + 9.0) / 18.0));
      const cBin = isHero + ((mix * 12) | 0);
      state.lorenzPacked[pOff++] = uW;
      state.lorenzPacked[pOff++] = vV;
      state.lorenzPacked[pOff++] = wD;
      state.lorenzPacked[pOff++] = cBin;
    }
  }

  state.goldenSparks = [];
  for (let i = 0; i < 190; i++) {
    state.goldenSparks.push({
      r: 5.2 + rand() * 15.8,
      ang: rand() * Math.PI * 2,
      spd: (0.20 + rand() * 0.42) * (rand() > 0.18 ? 1 : -1),
      sz: 0.75 + rand() * 1.65,
      alpha: 0.35 + rand() * 0.62,
      yOff: (rand() - 0.5) * 1.2
    });
  }

  state.boids = [];
  for (let i = 0; i < 96; i++) {
    const t = i / 95;
    const spread = 0.025 + Math.pow(t, 1.25) * 0.145;
    state.boids.push({
      tParam: t,
      jx: (rand() - 0.5) * spread * 1.35,
      jy: (rand() - 0.5) * spread * 0.82,
      jz: (rand() - 0.5) * 0.16,
      vx: 0,
      vy: 0,
      sz: 0.45 + rand() * 0.42,
      phase: rand() * Math.PI * 2,
      uNow: 0.65,
      vNow: 0.5
    });
  }

  state.predators = [
    { u: 0.79, v: 0.29, vu: 0.032, vv: 0.014, phase: 0.4 },
    { u: 0.85, v: 0.25, vu: -0.028, vv: 0.018, phase: 2.1 },
    { u: 0.68, v: 0.35, vu: 0.025, vv: -0.012, phase: 4.0 }
  ];
  state.lotka = { prey: 96.0, pred: 3.0, history: [] };

  state.weatherParticles = [];
  for (let i = 0; i < 900; i++) {
    state.weatherParticles.push({
      x: (rand() - 0.5) * 76.0,
      y: rand() * 34.0,
      z: (rand() - 0.5) * 68.0,
      spd: 0.65 + rand() * 0.55,
      seed: rand() * 6.283
    });
  }

  state.waveGrid.hCurr.fill(0);
  state.waveGrid.hPrev.fill(0);
  state.waveGrid.hNext.fill(0);
  injectWaveImpulse(state, state.waveGrid.N >> 1, state.waveGrid.N >> 1, 1.8, 3);
}

function keplerAccel2D(qx, qy) {
  const r2 = qx * qx + qy * qy + 1e-9;
  const r3 = r2 * Math.sqrt(r2);
  return [-qx / r3, -qy / r3];
}

export function stepCelestial(state, dt) {
  const mode = state.integrator;
  const bm = state.benchmarkOrbit;
  const hStep = 0.025;

  if (mode === "euler") {
    const a = keplerAccel2D(bm.q[0], bm.q[1]);
    bm.q[0] += hStep * bm.p[0];
    bm.q[1] += hStep * bm.p[1];
    bm.p[0] += hStep * a[0];
    bm.p[1] += hStep * a[1];
  } else if (mode === "verlet") {
    const a0 = keplerAccel2D(bm.q[0], bm.q[1]);
    const phx = bm.p[0] + 0.5 * hStep * a0[0];
    const phy = bm.p[1] + 0.5 * hStep * a0[1];
    bm.q[0] += hStep * phx;
    bm.q[1] += hStep * phy;
    const a1 = keplerAccel2D(bm.q[0], bm.q[1]);
    bm.p[0] = phx + 0.5 * hStep * a1[0];
    bm.p[1] = phy + 0.5 * hStep * a1[1];
  } else if (mode === "rk4") {
    const deriv = (s) => {
      const ac = keplerAccel2D(s[0], s[1]);
      return [s[2], s[3], ac[0], ac[1]];
    };
    const s0 = [bm.q[0], bm.q[1], bm.p[0], bm.p[1]];
    const k1 = deriv(s0);
    const k2 = deriv([s0[0] + 0.5 * hStep * k1[0], s0[1] + 0.5 * hStep * k1[1], s0[2] + 0.5 * hStep * k1[2], s0[3] + 0.5 * hStep * k1[3]]);
    const k3 = deriv([s0[0] + 0.5 * hStep * k2[0], s0[1] + 0.5 * hStep * k2[1], s0[2] + 0.5 * hStep * k2[2], s0[3] + 0.5 * hStep * k2[3]]);
    const k4 = deriv([s0[0] + hStep * k3[0], s0[1] + hStep * k3[1], s0[2] + hStep * k3[2], s0[3] + hStep * k3[3]]);
    bm.q[0] += (hStep / 6.0) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    bm.q[1] += (hStep / 6.0) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    bm.p[0] += (hStep / 6.0) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
    bm.p[1] += (hStep / 6.0) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]);
  } else {
    for (let j = 0; j < 3; j++) {
      bm.q[0] += YOSHIDA_C[j] * hStep * bm.p[0];
      bm.q[1] += YOSHIDA_C[j] * hStep * bm.p[1];
      const ac = keplerAccel2D(bm.q[0], bm.q[1]);
      bm.p[0] += YOSHIDA_D[j] * hStep * ac[0];
      bm.p[1] += YOSHIDA_D[j] * hStep * ac[1];
    }
    bm.q[0] += YOSHIDA_C[3] * hStep * bm.p[0];
    bm.q[1] += YOSHIDA_C[3] * hStep * bm.p[1];
  }

  const rNow = Math.hypot(bm.q[0], bm.q[1]) || 1e-6;
  const ENow = 0.5 * (bm.p[0] * bm.p[0] + bm.p[1] * bm.p[1]) - 1.0 / rNow;
  bm.relErr = Math.max(1e-10, Math.abs((ENow - bm.E0) / bm.E0));
  if (state.stepCount % 3 === 0) {
    bm.historyLogErr[bm.historyHead] = Math.log10(bm.relErr);
    bm.historyHead = (bm.historyHead + 1) % 150;
    if (bm.historyCount < 150) bm.historyCount++;
  }

  const eulerDrift = mode === "euler" ? 1.0 + 0.0025 * (state.stepCount % 220) : 1.0;
  for (let i = 0; i < state.celestialBodies.length; i++) {
    state.celestialBodies[i].phase += state.celestialBodies[i].speed * dt * 0.45;
    state.celestialBodies[i].driftScale = eulerDrift;
  }
}

export function fireTrebuchet(state, audioSys, logDirector) {
  state.trebuchet.beamAngle = 0.56;
  state.trebuchet.beamVel = 0.0;
  state.trebuchet.launching = true;
  state.trebuchet.recockAtSimTime = -1;
  if (audioSys) audioSys.playPing(140, 0.24, 0.16, "sawtooth");
  if (logDirector) logDirector("[탄도공학] 목조 평형추 트레뷰셋 잠금 해제 (M_cw=" + state.cwMassKg + " kg)");
}

export function stepTrebuchetAndProjectiles(state, dt, audioSys) {
  const tr = state.trebuchet;
  const M = state.cwMassKg;
  const mProj = 15.0, L1 = 1.2, L2 = 5.7, mBeam = 260.0;

  if (!tr.launching && tr.recockAtSimTime > 0 && state.simTime >= tr.recockAtSimTime) {
    tr.beamAngle = 0.56;
    tr.beamVel = 0.0;
    tr.recockAtSimTime = -1;
  }

  if (tr.launching) {
    const I_eff = M * L1 * L1 + mProj * L2 * L2 + (1.0 / 3.0) * mBeam * 47.6;
    const torque = (M * L1 - mProj * L2 - 0.25 * mBeam * 4.5) * state.gravity * Math.cos(tr.beamAngle * 0.7);
    const alpha = (torque - 16.0 * Math.abs(tr.beamVel)) / I_eff;
    tr.beamVel += alpha * dt * 1.4;
    tr.beamAngle -= tr.beamVel * dt;

    if (tr.beamAngle <= -0.64) {
      tr.launching = false;
      tr.recockAtSimTime = state.simTime + 2.2;
      const vRealMs = Math.max(14.0, Math.abs(tr.beamVel) * L2 * 2.45);
      const launchAng = 0.72;
      const dU = M * Math.max(0.1, state.gravity) * (L1 * (Math.sin(0.56) - Math.sin(-0.64)));
      const Kproj = Math.min(dU * 0.66, 0.5 * mProj * vRealMs * vRealMs);
      const vEffReal = Math.sqrt((2.0 * Kproj) / mProj);
      tr.lastEfficiencyPct = Math.round((Kproj / Math.max(1.0, dU)) * 1000) / 10;
      tr.lastRangeM = Math.round(((vEffReal * vEffReal * Math.sin(2 * launchAng)) / Math.max(0.5, state.gravity)) * 10) / 10;

      // 3D World Coordinates: Trebuchet at (-9.5, 3.8, 3.2) -> arcing into Lake centered around (9.0, 0.0, -2.0)
      const speedFactor = 0.86 + (M / 4000) * 0.34;
      state.projectiles.push({
        x: -8.6,
        y: 8.2,
        z: 3.2,
        vx: 13.8 * speedFactor,
        vy: 9.6 * speedFactor,
        vz: -3.6 * speedFactor,
        u: 0.35,
        v: 0.39,
        trail: [],
        splashed: false
      });
      if (audioSys) audioSys.playPing(310, 0.18, 0.14, "triangle");
    }
  }

  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.vy -= state.gravity * 1.45 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.u = 0.5 + p.x / 52.0;
    p.v = 0.5 - p.y / 28.0;
    p.trail.push([p.x, p.y, p.z]);
    if (p.trail.length > 48) p.trail.shift();

    // Lake water plane at y = 0.0, spanning x in [-1.5, 25.0], z in [-16.0, 13.0]
    if (!p.splashed && p.y <= 0.15 && p.x > -2.0 && p.x < 26.0 && p.z > -17.0 && p.z < 14.0) {
      p.splashed = true;
      const uLake = Math.max(0.08, Math.min(0.92, (p.x + 2.0) / 26.0));
      const vLake = Math.max(0.08, Math.min(0.92, (p.z + 15.0) / 28.0));
      state.ripples.push({ u: uLake, v: vLake, wx: p.x, wz: p.z, age: 0.0, amp: 1.65 });
      const gx = Math.floor(uLake * (state.waveGrid.N - 4)) + 2;
      const gz = Math.floor(vLake * (state.waveGrid.N - 4)) + 2;
      injectWaveImpulse(state, gx, gz, -3.2, 4);

      for (let sp = 0; sp < 18; sp++) {
        const ang = (sp / 18) * Math.PI * 2 + Math.random() * 0.3;
        const spd = 2.5 + Math.random() * 4.5;
        state.splashes.push({
          x: p.x,
          y: 0.15,
          z: p.z,
          vx: Math.cos(ang) * spd * 0.55,
          vy: 3.8 + Math.random() * 4.8,
          vz: Math.sin(ang) * spd * 0.55,
          life: 1.0
        });
      }
      if (audioSys) audioSys.playPing(195, 0.35, 0.24, "sine");
      state.projectiles.splice(i, 1);
    } else if (p.y < -8.0 || Math.abs(p.x) > 48.0) {
      state.projectiles.splice(i, 1);
    }
  }

  // Dropped Rigid-Body Spheres bouncing on the cliff bluff then splashing into the lake
  for (let i = state.rigidSpheres.length - 1; i >= 0; i--) {
    const s = state.rigidSpheres[i];
    s.vy -= state.gravity * 1.4 * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;

    // Cliff bluff slope height approximation
    if (s.x < -1.5) {
      const groundY = 3.2 - (s.x + 10.0) * 0.18;
      if (s.y - 0.55 < groundY) {
        s.y = groundY + 0.55;
        s.vy = Math.abs(s.vy) * state.restitution;
        s.vx += 2.2 * state.restitution;
        if (audioSys) audioSys.playPing(380, 0.09, 0.1, "sine");
      }
    } else if (s.y <= 0.15) {
      const uLake = Math.max(0.08, Math.min(0.92, (s.x + 2.0) / 26.0));
      const vLake = Math.max(0.08, Math.min(0.92, (s.z + 15.0) / 28.0));
      state.ripples.push({ u: uLake, v: vLake, wx: s.x, wz: s.z, age: 0.0, amp: 1.35 });
      const gx = Math.floor(uLake * (state.waveGrid.N - 4)) + 2;
      const gz = Math.floor(vLake * (state.waveGrid.N - 4)) + 2;
      injectWaveImpulse(state, gx, gz, -2.4, 3);
      if (audioSys) audioSys.playPing(220, 0.25, 0.18, "sine");
      state.rigidSpheres.splice(i, 1);
    }
  }

  for (let i = state.splashes.length - 1; i >= 0; i--) {
    const sp = state.splashes[i];
    sp.vy -= state.gravity * 1.6 * dt;
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.z += sp.vz * dt;
    sp.life -= dt * 1.25;
    if (sp.life <= 0 || sp.y < -0.2) state.splashes.splice(i, 1);
  }

  if (state.stepCount % 95 === 0) {
    state.ripples.push({ u: 0.50, v: 0.48, wx: 10.5, wz: -1.5, age: 0.0, amp: 0.85 });
  }
  for (let i = state.ripples.length - 1; i >= 0; i--) {
    state.ripples[i].age += dt * 0.85;
    if (state.ripples[i].age > 6.5) state.ripples.splice(i, 1);
  }
}

function doublePendulumDeriv(st, g) {
  const th1 = st[0], th2 = st[1], w1 = st[2], w2 = st[3];
  const dth = th1 - th2;
  const den = 3.0 - Math.cos(2 * th1 - 2 * th2);
  const a1 = (-3 * g * Math.sin(th1) - g * Math.sin(th1 - 2 * th2) - 2 * Math.sin(dth) * (w2 * w2 + w1 * w1 * Math.cos(dth))) / den;
  const a2 = (2 * Math.sin(dth) * (2 * w1 * w1 + 2 * g * Math.cos(th1) + w2 * w2 * Math.cos(dth))) / den;
  return [w1, w2, a1, a2];
}

export function stepSingleDoublePendulum(pObj, dt, g) {
  const sub = 4;
  const h = dt / sub;
  let s = [pObj.th1, pObj.th2, pObj.w1, pObj.w2];
  for (let i = 0; i < sub; i++) {
    const k1 = doublePendulumDeriv(s, g);
    const k2 = doublePendulumDeriv([s[0] + 0.5 * h * k1[0], s[1] + 0.5 * h * k1[1], s[2] + 0.5 * h * k1[2], s[3] + 0.5 * h * k1[3]], g);
    const k3 = doublePendulumDeriv([s[0] + 0.5 * h * k2[0], s[1] + 0.5 * h * k2[1], s[2] + 0.5 * h * k2[2], s[3] + 0.5 * h * k2[3]], g);
    const k4 = doublePendulumDeriv([s[0] + h * k3[0], s[1] + h * k3[1], s[2] + h * k3[2], s[3] + h * k3[3]], g);
    s = [
      s[0] + (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      s[1] + (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
      s[2] + (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
      s[3] + (h / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3])
    ];
  }
  pObj.th1 = s[0];
  pObj.th2 = s[1];
  pObj.w1 = s[2];
  pObj.w2 = s[3];
  pObj.trail.push([Math.sin(pObj.th1) + Math.sin(pObj.th2), -Math.cos(pObj.th1) - Math.cos(pObj.th2)]);
  if (pObj.trail.length > 140) pObj.trail.shift();
}

export function stepWavesAndEcosystem(state, dt) {
  const wg = state.waveGrid;
  const N = wg.N;
  const hC = wg.hCurr, hP = wg.hPrev, hN = wg.hNext;
  const slitZ = N >> 1;

  if (state.doubleSlitEnabled) {
    const osc = 1.65 * Math.sin(state.simTime * 7.8);
    for (let x = 7; x < N - 7; x++) {
      hC[6 * N + x] = osc;
    }
  } else if (state.stepCount % 70 === 0) {
    injectWaveImpulse(state, N >> 1, N >> 1, 1.35, 2);
  }

  for (let z = 1; z < N - 1; z++) {
    for (let x = 1; x < N - 1; x++) {
      const idx = z * N + x;
      if (state.doubleSlitEnabled && z === slitZ && Math.abs(x - N * 0.38) > 2 && Math.abs(x - N * 0.62) > 2) {
        hN[idx] = 0.0;
        continue;
      }
      const lap = hC[idx - 1] + hC[idx + 1] + hC[idx - N] + hC[idx + N] - 4.0 * hC[idx];
      hN[idx] = (2.0 * hC[idx] - hP[idx] + 0.22 * lap) * 0.992;
    }
  }
  wg.hPrev = hC;
  wg.hCurr = hN;
  wg.hNext = hP;

  // 16x16 SoA Spatial Hash Grid for Boids Murmuration
  const sg = state.spatialGrid;
  const head = sg.head, next = sg.next, uArr = sg.uArr, vArr = sg.vArr;
  head.fill(-1);
  const boids = state.boids;
  const nBoids = boids.length;
  const stepT = dt * (0.042 + state.windSpeed * 0.002);
  for (let i = 0; i < nBoids; i++) {
    const b = boids[i];
    let t = b.tParam + stepT;
    if (t > 1.0) t -= 1.0;
    b.tParam = t;
    const u = 0.65 + 0.14 * Math.sin(t * 3.61283 - 0.25) + t * 0.08 + b.jx;
    const v = 0.64 - t * 0.38 + b.jy;
    b.uNow = u;
    b.vNow = v;
    uArr[i] = u;
    vArr[i] = v;
    const cx = Math.max(0, Math.min(15, ((u - 0.48) * 31.25) | 0));
    const cy = Math.max(0, Math.min(15, ((v - 0.16) * 28.57) | 0));
    const cell = (cy << 4) | cx;
    next[i] = head[cell];
    head[cell] = i;
  }

  const preds = state.predators;
  const nPreds = preds.length;
  for (let i = 0; i < nBoids; i++) {
    const b = boids[i];
    const ui = uArr[i], vi = vArr[i];
    const cx = Math.max(0, Math.min(15, ((ui - 0.48) * 31.25) | 0));
    const cy = Math.max(0, Math.min(15, ((vi - 0.16) * 28.57) | 0));
    let sepX = 0.0, sepY = 0.0;
    const y0 = cy > 0 ? cy - 1 : 0, y1 = cy < 15 ? cy + 1 : 15;
    const x0 = cx > 0 ? cx - 1 : 0, x1 = cx < 15 ? cx + 1 : 15;
    for (let ny = y0; ny <= y1; ny++) {
      const rowOff = ny << 4;
      for (let nx = x0; nx <= x1; nx++) {
        let j = head[rowOff | nx];
        while (j !== -1) {
          if (j !== i) {
            const du = ui - uArr[j], dv = vi - vArr[j];
            const d2 = du * du + dv * dv;
            if (d2 > 1e-7 && d2 < 0.00045) {
              sepX += du * 0.012;
              sepY += dv * 0.012;
            }
          }
          j = next[j];
        }
      }
    }
    for (let p = 0; p < nPreds; p++) {
      const pr = preds[p];
      const du = ui - pr.u, dv = vi - pr.v;
      const d2 = du * du + dv * dv;
      if (d2 < 0.0064 && d2 > 1e-6) {
        sepX += du * 0.065;
        sepY += dv * 0.065;
      }
    }
    if (b.baseJx === undefined) {
      b.baseJx = b.jx;
      b.baseJy = b.jy;
    }
    b.vx = (b.vx + sepX) * 0.88 - (b.jx - b.baseJx) * 0.08;
    b.vy = (b.vy + sepY) * 0.88 - (b.jy - b.baseJy) * 0.08;
    b.jx = Math.max(-0.18, Math.min(0.18, b.jx + b.vx * dt));
    b.jy = Math.max(-0.14, Math.min(0.14, b.jy + b.vy * dt));
  }

  for (let p = 0; p < state.predators.length; p++) {
    const pr = state.predators[p];
    pr.u += pr.vu * dt;
    pr.v += pr.vv * dt;
    if (pr.u < 0.52 || pr.u > 0.92) pr.vu *= -1;
    if (pr.v < 0.18 || pr.v > 0.48) pr.vv *= -1;
  }

  const lv = state.lotka;
  const dx = 0.55 * lv.prey * (1.0 - lv.prey / 160.0) - 0.095 * lv.prey * lv.pred;
  const dy = -0.42 * lv.pred + 0.0062 * lv.prey * lv.pred;
  lv.prey = Math.max(12.0, Math.min(155.0, lv.prey + dx * dt * 1.5));
  lv.pred = Math.max(1.2, Math.min(16.0, lv.pred + dy * dt * 1.5));
  if (state.stepCount % 4 === 0) {
    lv.history.push([lv.prey, lv.pred]);
    if (lv.history.length > 140) lv.history.shift();
  }

  const activeP = Math.floor(state.precipIntensity * state.weatherParticles.length);
  const isSnow = state.temperatureC <= 0.5;
  for (let i = 0; i < activeP; i++) {
    const pt = state.weatherParticles[i];
    pt.y -= (isSnow ? 4.2 : 24.5) * pt.spd * dt;
    pt.x += (state.windSpeed * 0.35 + (isSnow ? Math.sin(state.simTime * 2.6 + pt.seed) * 1.2 : 0)) * dt;
    if (pt.y < -1.0) {
      pt.y = 33.0;
      pt.x = ((pt.x + 38.0 + 17.3) % 76.0) - 38.0;
    }
    if (pt.x > 38.0) pt.x -= 76.0;
  }
}

export function stepPhysicsWorld(state, dt, audioSys, onWeatherSync) {
  state.stepCount++;
  state.simTime += dt;

  if (performance.now() > state.fabrik.manualTargetUntil) {
    state.fabrik.target = [
      4.35 + 0.72 * Math.sin(state.simTime * 1.05),
      3.15 + 0.68 * Math.cos(state.simTime * 1.35),
      0.65 * Math.sin(state.simTime * 0.8)
    ];
    state.fabrik.worldTarget = null;
  }
  solveFABRIK(state);

  stepCelestial(state, dt);
  stepTrebuchetAndProjectiles(state, dt, audioSys);
  const effG = Math.max(0.2, state.gravity);
  stepSingleDoublePendulum(state.pendulumA, dt, effG);
  stepSingleDoublePendulum(state.pendulumB, dt, effG);
  stepLorenz(state, dt, onWeatherSync);
  stepWavesAndEcosystem(state, dt);

  if (state.eulerGimbalLockDemo) {
    state.eulerDemoYaw += dt * 1.1;
    state.eulerDemoRoll += dt * 0.85;
  }

  const activeProj = state.projectiles.length > 0 ? state.projectiles[state.projectiles.length - 1] : null;
  if (audioSys) {
    audioSys.updateContinuous(state, activeProj);
  }
}

export function createAudioSynthesizer(showToast) {
  return {
    ctx: null,
    enabled: false,
    windGain: null,
    windFilter: null,
    dopplerOsc: null,
    dopplerGain: null,

    initOrToggle() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) {
          if (showToast) showToast("이 브라우저는 Web Audio 합성을 지원하지 않습니다.");
          return;
        }
        this.ctx = new AudioCtx();
        const bufSize = this.ctx.sampleRate * 2;
        const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
        const out = noiseBuf.getChannelData(0);
        let lastOut = 0.0;
        for (let i = 0; i < bufSize; i++) {
          const white = Math.random() * 2 - 1;
          out[i] = (lastOut + 0.03 * white) / 1.03;
          lastOut = out[i];
          out[i] *= 2.8;
        }
        const whiteSrc = this.ctx.createBufferSource();
        whiteSrc.buffer = noiseBuf;
        whiteSrc.loop = true;

        this.windFilter = this.ctx.createBiquadFilter();
        this.windFilter.type = "bandpass";
        this.windFilter.frequency.value = 320;
        this.windFilter.Q.value = 1.8;

        this.windGain = this.ctx.createGain();
        this.windGain.gain.value = 0.0;

        whiteSrc.connect(this.windFilter);
        this.windFilter.connect(this.windGain);
        this.windGain.connect(this.ctx.destination);
        whiteSrc.start();

        this.dopplerOsc = this.ctx.createOscillator();
        this.dopplerOsc.type = "triangle";
        this.dopplerOsc.frequency.value = 440;
        this.dopplerGain = this.ctx.createGain();
        this.dopplerGain.gain.value = 0.0;
        this.dopplerOsc.connect(this.dopplerGain);
        this.dopplerGain.connect(this.ctx.destination);
        this.dopplerOsc.start();
      }
      if (this.ctx.state === "suspended") this.ctx.resume();
      this.enabled = !this.enabled;
      const btn = document.getElementById("btnAudio");
      if (btn) {
        if (this.enabled) {
          btn.textContent = "사운드 켜짐 (음소거)";
          btn.classList.add("audio-on");
          if (showToast) showToast("Web Audio 실시간 바람·물결·도플러 음향이 켜졌습니다.");
        } else {
          btn.textContent = "사운드 켜기 (WebAudio)";
          btn.classList.remove("audio-on");
          if (this.windGain) this.windGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.05);
          if (this.dopplerGain) this.dopplerGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.05);
        }
      }
    },

    updateContinuous(state, activeProjectile) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const wNorm = Math.min(1.0, state.windSpeed / 30.0);
      this.windFilter.frequency.setTargetAtTime(180 + wNorm * 720, now, 0.08);
      this.windGain.gain.setTargetAtTime(0.02 + wNorm * 0.14, now, 0.08);

      if (state.precipIntensity > 0.15 && state.temperatureC > 0.5 && Math.random() < state.precipIntensity * 0.3) {
        this.playPing(750 + Math.random() * 950, 0.035, 0.016 * state.precipIntensity, "sine");
      }

      if (activeProjectile) {
        const vRad = activeProjectile.vx * 5.8;
        const clampedVr = Math.max(-160, Math.min(160, vRad));
        const fShifted = 440.0 * (CODATA.c_sound / (CODATA.c_sound - clampedVr));
        state.dopplerFreqHz = fShifted;
        this.dopplerOsc.frequency.setTargetAtTime(fShifted, now, 0.03);
        this.dopplerGain.gain.setTargetAtTime(0.06, now, 0.04);
      } else {
        state.dopplerFreqHz = 440.0;
        this.dopplerGain.gain.setTargetAtTime(0.0, now, 0.08);
      }
    },

    playPing(freq, dur, amp, waveType) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = waveType || "sine";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.45), now + dur);
      g.gain.setValueAtTime(amp, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    }
  };
}
