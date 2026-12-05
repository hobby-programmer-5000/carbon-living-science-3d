// ============================================================================
// Carbon Living Science 3D — Main Photorealistic Three.js r176 Entrypoint
// Wires WebGL2 Renderer, HalfFloat HDR EffectComposer (RenderPass -> GTAOPass
// -> UnrealBloomPass -> OutputPass), OrbitControls, Raycasted 3D Interaction,
// Live Oscilloscopes, and Genie Natural-Language World Director.
// ============================================================================

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import {
  CODATA,
  quatFromAxisAngle,
  quatMultiply,
  quatRotateVec,
  computeRayleighSkyColors,
  createSimulationState,
  initPhysicsWorld,
  stepPhysicsWorld,
  solveFABRIK,
  fireTrebuchet,
  injectWaveImpulse,
  createAudioSynthesizer
} from "./physics-kernels.js";
import { buildProceduralPBRSet } from "./procedural-pbr.js";
import { createPhotorealWorld3D } from "./scenes-3d.js";

(function bootCarbonPhotoreal3D() {
  "use strict";

  let initialScene = "world";
  let isSnapshotMode = false;
  try {
    if (window.location && window.location.search) {
      const m = window.location.search.match(/scene=(world|cosmos|waves|mechanics)/);
      if (m) initialScene = m[1];
      if (window.location.search.includes("snapshot=1")) isSnapshotMode = true;
    }
  } catch (_) {}

  const state = createSimulationState(initialScene);
  initPhysicsWorld(state);

  function showToast(msg) {
    const t = document.getElementById("toastBanner");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(showToast._tid);
    showToast._tid = setTimeout(() => t.classList.remove("show"), 2600);
  }

  function logDirector(msg) {
    const box = document.getElementById("directorLog");
    if (!box) return;
    const row = document.createElement("div");
    row.textContent = msg;
    box.insertBefore(row, box.firstChild);
    while (box.children.length > 16) box.removeChild(box.lastChild);
  }

  const audioSys = createAudioSynthesizer(showToast);

  // --------------------------------------------------------------------------
  // 1. INITIALIZE THREE.JS r176 WEBGL2 RENDERER & HDR POST-PROCESSING STACK
  // --------------------------------------------------------------------------
  const mainCanvas = document.getElementById("mainCanvas");
  const wrap = document.getElementById("canvasContainer");

  const renderer = new THREE.WebGLRenderer({
    canvas: mainCanvas,
    antialias: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: isSnapshotMode
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;

  const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.25, 600);
  const controls = new OrbitControls(camera, mainCanvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.065;
  controls.maxDistance = 85.0;
  controls.minDistance = 4.5;
  controls.maxPolarAngle = Math.PI * 0.492;

  const pbr = buildProceduralPBRSet(renderer);
  const world3D = createPhotorealWorld3D(renderer, pbr, state);

  // HDR HalfFloatType EffectComposer with Hardware MSAA (when supported)
  const rect0 = wrap.getBoundingClientRect();
  const initW = Math.max(640, Math.floor(rect0.width || 1280));
  const initH = Math.max(360, Math.floor(rect0.height || 720));
  const dpr0 = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr0);
  renderer.setSize(initW, initH, false);

  const canFloatMSAA = renderer.extensions.has("EXT_color_buffer_float");
  const msaaSamples = canFloatMSAA ? Math.min(4, renderer.capabilities.maxSamples || 0) : 0;
  const composerTarget = new THREE.WebGLRenderTarget(
    Math.floor(initW * dpr0),
    Math.floor(initH * dpr0),
    { type: THREE.HalfFloatType, samples: msaaSamples }
  );

  const composer = new EffectComposer(renderer, composerTarget);
  const renderPass = new RenderPass(world3D.scene, camera);
  composer.addPass(renderPass);

  // Jimenez et al. (SIGGRAPH 2016) Ground Truth Ambient Occlusion + Poisson Denoise
  const gtaoPass = new GTAOPass(world3D.scene, camera, initW, initH);
  gtaoPass.output = GTAOPass.OUTPUT.Default;
  gtaoPass.blendIntensity = 0.72;
  gtaoPass.updateGtaoMaterial({
    radius: 0.45,
    distanceExponent: 1.4,
    thickness: 1.0,
    scale: 1.0,
    samples: 12,
    distanceFallOff: 1.0,
    screenSpaceRadius: false
  });
  composer.addPass(gtaoPass);

  // 5-Mip HDR Optical Halation / Bloom
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(initW, initH), 0.34, 0.48, 0.86);
  composer.addPass(bloomPass);

  // Final Linear-to-sRGB + Tone Mapping Output Pass
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  function applyToneMappingPreset(mode) {
    state.toneMappingMode = mode;
    if (mode === "neutral") {
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 0.98;
    } else if (mode === "aces") {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.02;
    } else {
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.toneMappingExposure = 1.08;
    }
    const sel = document.getElementById("selToneMap");
    if (sel && sel.value !== mode) sel.value = mode;
    const lbl = document.getElementById("lblToneMap");
    if (lbl) {
      lbl.textContent = mode === "neutral" ? "PBR Neutral" : (mode === "aces" ? "ACES Filmic" : "AgX Rec.2020");
    }
  }

  function applyQualityPreset(preset) {
    state.qualityPreset = preset;
    if (preset === "ultra") {
      gtaoPass.enabled = true;
      bloomPass.enabled = true;
      renderer.shadowMap.enabled = true;
    } else if (preset === "balanced") {
      gtaoPass.enabled = false;
      bloomPass.enabled = true;
      renderer.shadowMap.enabled = true;
    } else {
      gtaoPass.enabled = false;
      bloomPass.enabled = false;
      renderer.shadowMap.enabled = false;
    }
    const sel = document.getElementById("selQuality");
    if (sel && sel.value !== preset) sel.value = preset;
    const lbl = document.getElementById("lblQuality");
    if (lbl) {
      lbl.textContent = preset === "ultra" ? "Ultra GTAO" : (preset === "balanced" ? "Balanced HDR" : "Direct 60fps");
    }
  }

  // Camera Framing Presets per Scene
  const cameraPresets = {
    world:     { pos: [-16.8, 8.2, 22.5], target: [2.2, 3.6, -2.5], maxPolar: Math.PI * 0.492 },
    cosmos:    { pos: [17.5, 11.2, 18.5], target: [0.0, 0.2, 0.0],  maxPolar: Math.PI * 0.85 },
    waves:     { pos: [0.0, 7.6, 23.5],   target: [0.0, 0.8, 0.0],  maxPolar: Math.PI * 0.495 },
    mechanics: { pos: [0.0, 3.6, 17.8],   target: [0.0, -0.8, 0.0], maxPolar: Math.PI * 0.72 }
  };

  function setViewMode(view) {
    state.viewMode = view;
    const p = cameraPresets[view] || cameraPresets.world;
    camera.position.set(p.pos[0], p.pos[1], p.pos[2]);
    controls.target.set(p.target[0], p.target[1], p.target[2]);
    controls.maxPolarAngle = p.maxPolar;
    controls.update();

    // Tune bloom subtly per scene so HDR filaments stay razor-sharp without blowout
    bloomPass.strength = view === "waves" ? 0.34 : (view === "mechanics" ? 0.26 : 0.24);
    bloomPass.threshold = view === "waves" ? 0.86 : 0.94;
    // Disable GTAO on transmissive diorama or dark line laboratory where bloom dominates
    gtaoPass.enabled = state.qualityPreset === "ultra" && (view === "world" || view === "mechanics");

    document.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === view);
    });
    const titles = {
      world: "SCENE 01 · 실사 PBR 알파인 관측소 (대기 산란 · 프레넬 호수 · 트레뷰셋 · FABRIK 팔)",
      cosmos: "SCENE 02 · 3층 크라운글래스 분산 프리즘 & 지질 단면 뮤지엄 디오라마",
      waves: "SCENE 03 · 3D 발광 로렌츠 나비 리본 & 현무암 천수 파동 간섭 수조",
      mechanics: "SCENE 04 · 브러시드 티타늄·황동 쌍둥이 이중진자 & 3축 짐벌 스튜디오"
    };
    const hudTitle = document.getElementById("hudModeTitle");
    if (hudTitle) hudTitle.textContent = titles[view] || titles.world;
  }

  function resizeViewport() {
    const r = wrap.getBoundingClientRect();
    const w = Math.max(640, Math.floor(r.width || 1280));
    const h = Math.max(360, Math.floor(r.height || 720));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    gtaoPass.setSize(Math.floor(w * 0.75), Math.floor(h * 0.75));
    bloomPass.resolution.set(w, h);
  }

  // --------------------------------------------------------------------------
  // 2. RAYCASTED 3D DOUBLE-CLICK INTERACTION (WATER SPLASH & 3D FABRIK TARGET)
  // --------------------------------------------------------------------------
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();

  mainCanvas.addEventListener("dblclick", (e) => {
    const rect = mainCanvas.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2.0 - 1.0;
    pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2.0 + 1.0;
    raycaster.setFromCamera(pointerNDC, camera);

    if (state.viewMode === "world") {
      const hitWater = raycaster.intersectObject(world3D.alpineLake.mesh, false);
      if (hitWater.length > 0) {
        const pt = hitWater[0].point;
        const uv = hitWater[0].uv || { x: 0.5, y: 0.5 };
        state.ripples.push({ u: uv.x, v: uv.y, wx: pt.x, wz: pt.z, age: 0.0, amp: 1.65 });
        const gx = Math.max(2, Math.min(61, Math.floor(uv.x * 63)));
        const gz = Math.max(2, Math.min(61, Math.floor(uv.y * 63)));
        injectWaveImpulse(state, gx, gz, -3.0, 4);
        audioSys.playPing(280, 0.25, 0.16, "sine");
        showToast("산악호수 3D 입수 지점에 Beer-Lambert 동심원 수면파를 생성했습니다.");
        return;
      }

      // Otherwise project onto a 3D plane near the Biomechanical Arm root and reach with FABRIK!
      const armWorldOrigin = world3D.bioArmRoot.position;
      const targetPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -armWorldOrigin.z);
      const hitPt = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(targetPlane, hitPt)) {
        const lx = hitPt.x - armWorldOrigin.x;
        const ly = Math.max(-1.8, Math.min(6.8, hitPt.y - armWorldOrigin.y));
        const lz = Math.max(-3.5, Math.min(3.5, hitPt.z - armWorldOrigin.z));
        state.fabrik.target = [lx, ly, lz];
        state.fabrik.manualTargetUntil = performance.now() + 5000;
        solveFABRIK(state);
        audioSys.playPing(440, 0.15, 0.12, "sine");
        showToast("3D 생체기계 팔(5관절 FABRIK)이 클릭한 공간 좌표로 즉시 수렴했습니다.");
      }
    } else if (state.viewMode === "waves") {
      const hitTank = raycaster.intersectObject(world3D.lorenzWaterTank.mesh, false);
      if (hitTank.length > 0 && hitTank[0].uv) {
        const uv = hitTank[0].uv;
        state.ripples.push({ u: uv.x, v: uv.y, age: 0.0, amp: 1.7 });
        injectWaveImpulse(state, Math.floor(uv.x * 60) + 2, Math.floor(uv.y * 60) + 2, -3.2, 4);
        audioSys.playPing(260, 0.24, 0.16, "sine");
        showToast("현무암 파동 수조 클릭 좌표에 간섭 충격파를 주입했습니다.");
      }
    }
  });

  // Also allow pointer drag in Scene 3/4 to rotate S^3 Quaternion attitude subtly alongside OrbitControls
  let ptrDown = false;
  let prevX = 0, prevY = 0;
  mainCanvas.addEventListener("pointerdown", (e) => {
    ptrDown = true;
    prevX = e.clientX;
    prevY = e.clientY;
  });
  window.addEventListener("pointerup", () => {
    ptrDown = false;
  });
  mainCanvas.addEventListener("pointermove", (e) => {
    if (!ptrDown) return;
    const dx = e.clientX - prevX;
    const dy = e.clientY - prevY;
    prevX = e.clientX;
    prevY = e.clientY;
    const qYaw = quatFromAxisAngle(0, 1, 0, dx * 0.0045);
    const qPitch = quatFromAxisAngle(1, 0, 0, dy * 0.0045);
    state.camQuat = quatMultiply(qPitch, quatMultiply(state.camQuat, qYaw));
  });

  // --------------------------------------------------------------------------
  // 3. REAL-TIME OSCILLOSCOPES & TELEMETRY HUD
  // --------------------------------------------------------------------------
  const elScopeEnergy = document.getElementById("scopeEnergy");
  const elScopeChaos  = document.getElementById("scopeChaos");
  const elScopeEco    = document.getElementById("scopeEco");
  const scopeEnergyCtx = elScopeEnergy.getContext("2d", { alpha: false }) || elScopeEnergy.getContext("2d");
  const scopeChaosCtx  = elScopeChaos.getContext("2d", { alpha: false })  || elScopeChaos.getContext("2d");
  const scopeEcoCtx    = elScopeEco.getContext("2d", { alpha: false })    || elScopeEco.getContext("2d");

  const domRefs = {
    fps: document.getElementById("hudFps"),
    dt: document.getElementById("hudDt"),
    integ: document.getElementById("hudIntegrator"),
    eErr: document.getElementById("hudEnergyErr"),
    sEVal: document.getElementById("scopeEnergyVal"),
    ikErr: document.getElementById("hudIkErr"),
    weather: document.getElementById("hudWeather"),
    eco: document.getElementById("hudEco"),
    doppler: document.getElementById("hudDoppler"),
    rot: document.getElementById("hudRotState"),
    perfOpt: document.getElementById("hudPerfOpt"),
    step: document.getElementById("simStepBadge"),
    sCVal: document.getElementById("scopeChaosVal"),
    sEcoVal: document.getElementById("scopeEcoVal")
  };

  function renderScopesAndHUD() {
    const ew = 420, eh = 54;
    const bgCol = state.theme === "vellum" ? "#f1f5f9" : "#080e1a";

    scopeEnergyCtx.fillStyle = bgCol;
    scopeEnergyCtx.fillRect(0, 0, ew, eh);
    const bm = state.benchmarkOrbit;
    if (bm.historyCount > 1) {
      scopeEnergyCtx.strokeStyle = state.integrator === "euler" ? "#fb7185" : "#38bdf8";
      scopeEnergyCtx.lineWidth = 2.0;
      scopeEnergyCtx.beginPath();
      const startIdx = bm.historyCount < 150 ? 0 : bm.historyHead;
      for (let i = 0; i < bm.historyCount; i++) {
        const val = bm.historyLogErr[(startIdx + i) % 150];
        const x = (i / 150) * ew;
        const clamped = Math.max(-7.0, Math.min(0.5, val));
        const y = eh - 6 - ((clamped + 7.0) / 7.5) * (eh - 12);
        if (i === 0) scopeEnergyCtx.moveTo(x, y);
        else scopeEnergyCtx.lineTo(x, y);
      }
      scopeEnergyCtx.stroke();
    }

    scopeChaosCtx.fillStyle = bgCol;
    scopeChaosCtx.fillRect(0, 0, ew, eh);
    const lt = state.lorenz.trail;
    if (lt.length > 1) {
      scopeChaosCtx.strokeStyle = "#34d399";
      scopeChaosCtx.lineWidth = 1.6;
      scopeChaosCtx.beginPath();
      for (let i = 0; i < lt.length; i++) {
        const x = ew * 0.5 + lt[i][0] * 6.2;
        const y = eh - 4 - lt[i][2] * 0.98;
        if (i === 0) scopeChaosCtx.moveTo(x, y);
        else scopeChaosCtx.lineTo(x, y);
      }
      scopeChaosCtx.stroke();
    }

    scopeEcoCtx.fillStyle = bgCol;
    scopeEcoCtx.fillRect(0, 0, ew, eh);
    const lvh = state.lotka.history;
    if (lvh.length > 1) {
      scopeEcoCtx.strokeStyle = "#f59e0b";
      scopeEcoCtx.lineWidth = 1.8;
      scopeEcoCtx.beginPath();
      for (let i = 0; i < lvh.length; i++) {
        const x = 12 + (lvh[i][0] / 160.0) * (ew - 24);
        const y = eh - 6 - (lvh[i][1] / 16.0) * (eh - 12);
        if (i === 0) scopeEcoCtx.moveTo(x, y);
        else scopeEcoCtx.lineTo(x, y);
      }
      scopeEcoCtx.stroke();
    }

    domRefs.fps.textContent = String(state.fps);
    const intLabels = { yoshida4: "Yoshida 4차", verlet: "Verlet 2차", rk4: "고전 RK4", euler: "명시적 Euler" };
    domRefs.integ.textContent = intLabels[state.integrator] || state.integrator;
    domRefs.eErr.textContent = bm.relErr.toExponential(2);
    domRefs.sEVal.textContent = Math.log10(bm.relErr).toFixed(2);
    domRefs.ikErr.textContent = state.fabrik.tipErrorMm.toFixed(2) + " mm";

    const wType = state.precipIntensity < 0.08 ? "맑음" : (state.temperatureC <= 0.5 ? "적설(눈)" : "강우(비)");
    domRefs.weather.textContent = `${state.temperatureC.toFixed(1)}°C · ${wType}`;
    domRefs.eco.textContent = `${Math.round(state.lotka.prey)} / ${state.predators.length}`;
    domRefs.doppler.textContent = `${state.dopplerFreqHz.toFixed(1)} Hz`;
    domRefs.rot.textContent = state.eulerGimbalLockDemo ? "오일러 90° 잠금" : "사원수 S³";
    if (domRefs.perfOpt) {
      domRefs.perfOpt.textContent = `WebGL2 ${state.perf.drawOps}콜 · ${(state.perf.triangles / 1000).toFixed(1)}k△ · ${state.perf.renderMs.toFixed(2)}ms`;
    }
    domRefs.step.textContent = "STEP " + state.stepCount;
    domRefs.sCVal.textContent = `x=${state.lorenz.x.toFixed(1)}, z=${state.lorenz.z.toFixed(1)}`;
    domRefs.sEcoVal.textContent = `${Math.round(state.lotka.prey)} : ${state.lotka.pred.toFixed(1)}`;
  }

  // --------------------------------------------------------------------------
  // 4. NATURAL-LANGUAGE GENIE WORLD DIRECTOR & UI WIRING
  // --------------------------------------------------------------------------
  function syncSlidersFromState() {
    document.getElementById("rngSun").value = String(Math.round(state.sunElevationDeg));
    document.getElementById("valSun").textContent = Math.round(state.sunElevationDeg) + "°";
    document.getElementById("rngTemp").value = String(Math.round(state.temperatureC));
    document.getElementById("valTemp").textContent = Math.round(state.temperatureC) + "°C";
    document.getElementById("rngPrecip").value = String(Math.round(state.precipIntensity * 100));
    document.getElementById("valPrecip").textContent = Math.round(state.precipIntensity * 100) + "%";
    document.getElementById("rngWind").value = String(state.windSpeed);
    document.getElementById("valWind").textContent = state.windSpeed.toFixed(1) + " m/s";
    document.getElementById("rngGravity").value = String(state.gravity);
    document.getElementById("valGravity").textContent = state.gravity.toFixed(2) + " m/s²";
    document.getElementById("rngCwMass").value = String(state.cwMassKg);
    document.getElementById("valCwMass").textContent = Math.round(state.cwMassKg) + " kg";
    document.getElementById("rngRestitution").value = String(state.restitution);
    document.getElementById("valRestitution").textContent = state.restitution.toFixed(2);
  }

  function applyDirectorCommand(rawText) {
    const cmd = (rawText || "").trim().toLowerCase();
    if (!cmd) return;
    const actions = [];

    if (cmd.includes("폭우") || cmd.includes("비") || cmd.includes("rain") || cmd.includes("storm")) {
      state.temperatureC = Math.max(12, state.temperatureC);
      state.precipIntensity = 0.85;
      state.windSpeed = 16.5;
      actions.push("단열 응결 폭우(85%) · 풍속 16.5 m/s");
    }
    if (cmd.includes("눈") || cmd.includes("설원") || cmd.includes("빙하") || cmd.includes("snow")) {
      state.temperatureC = -6.0;
      state.precipIntensity = 0.78;
      state.windSpeed = 11.0;
      actions.push("기온 -6°C 알파인 설원 상전이");
    }
    if (cmd.includes("일몰") || cmd.includes("황혼") || cmd.includes("노을") || cmd.includes("sunset")) {
      state.sunElevationDeg = 7.5;
      actions.push("태양 고도 7.5° 골든아워 레일리·미 산란");
    }
    if (cmd.includes("정오") || cmd.includes("맑") || cmd.includes("낮") || cmd.includes("clear")) {
      state.sunElevationDeg = 56.0;
      state.temperatureC = 19.0;
      state.precipIntensity = 0.0;
      state.windSpeed = 4.5;
      state.chaosWeatherAuto = false;
      state.auroraActive = false;
      actions.push("태양 고도 56° 청명 알파인 정오");
    }
    if (cmd.includes("오로라") || cmd.includes("밤") || cmd.includes("aurora") || cmd.includes("night")) {
      state.sunElevationDeg = -4.5;
      state.auroraActive = true;
      actions.push("야간 557.7nm 극지방 오로라 커튼 점등");
    }
    if (cmd.includes("태풍") || cmd.includes("카오스") || cmd.includes("로렌츠") || cmd.includes("chaos")) {
      state.chaosWeatherAuto = !state.chaosWeatherAuto;
      actions.push(state.chaosWeatherAuto ? "로렌츠 어트랙터 자율 기상 ON" : "로렌츠 자율 기상 OFF");
    }
    if (cmd.includes("무중력") || cmd.includes("우주") || cmd.includes("zero")) {
      state.gravity = 0.0;
      actions.push("중력가속도 g = 0.00 m/s²");
    } else if (cmd.includes("달") || cmd.includes("moon")) {
      state.gravity = 1.62;
      actions.push("달 중력 g = 1.62 m/s²");
    }
    if (cmd.includes("트레뷰셋") || cmd.includes("발사") || cmd.includes("투석") || cmd.includes("fire")) {
      setViewMode("world");
      fireTrebuchet(state, audioSys, logDirector);
      actions.push("3D 평형추 트레뷰셋 탄도 발사");
    }
    if (cmd.includes("파문") || cmd.includes("파동") || cmd.includes("호수") || cmd.includes("wave")) {
      state.ripples.push({ u: 0.50, v: 0.50, age: 0.0, amp: 1.6 });
      injectWaveImpulse(state, 32, 32, -3.0, 4);
      actions.push("산악호수 천수 파동 충격파 증폭");
    }
    if (cmd.includes("슬릿") || cmd.includes("간섭") || cmd.includes("slit")) {
      state.doubleSlitEnabled = true;
      const bSlit = document.getElementById("btnToggleSlit");
      if (bSlit) bSlit.textContent = "이중슬릿 격벽 끄기";
      actions.push("영(Young)의 이중슬릿 파동 간섭 격벽 활성화");
    }
    if (cmd.includes("포식") || cmd.includes("매") || cmd.includes("생태") || cmd.includes("predator")) {
      state.predators.push({ u: 0.74, v: 0.30, vu: 0.03, vv: 0.018, phase: 1.3 });
      if (state.predators.length > 9) state.predators.shift();
      state.lotka.pred = Math.min(15.0, state.lotka.pred + 1.5);
      actions.push("포식자(매) 추가 투입");
    }
    if (cmd.includes("짐벌") || cmd.includes("오일러") || cmd.includes("사원수") || cmd.includes("gimbal")) {
      state.eulerGimbalLockDemo = true;
      const bGim = document.getElementById("btnToggleGimbal");
      if (bGim) bGim.textContent = "오일러 짐벌락 끄기";
      setViewMode("mechanics");
      actions.push("3축 황동 짐벌 Pitch=90° 축 잠금 시연");
    }
    if (cmd.includes("neutral") || cmd.includes("뉴트럴")) {
      applyToneMappingPreset("neutral");
      actions.push("Khronos PBR Neutral 톤매핑 적용");
    } else if (cmd.includes("agx")) {
      applyToneMappingPreset("agx");
      actions.push("AgX Rec.2020 톤매핑 적용");
    }
    if (cmd.includes("초기화") || cmd.includes("리셋") || cmd.includes("reset")) {
      state.gravity = CODATA.g_n;
      state.sunElevationDeg = 11.0;
      state.temperatureC = 16.0;
      state.precipIntensity = 0.0;
      state.windSpeed = 6.5;
      state.auroraActive = false;
      state.chaosWeatherAuto = false;
      state.eulerGimbalLockDemo = false;
      state.doubleSlitEnabled = false;
      initPhysicsWorld(state);
      setViewMode("world");
      actions.push("실사 3D 알파인 관측소 초기 상태 복원");
    }

    if (actions.length === 0) {
      state.ripples.push({ u: 0.52, v: 0.48, age: 0.0, amp: 1.45 });
      state.sunElevationDeg = (state.sunElevationDeg + 14) % 72;
      actions.push(`태양 고도(${Math.round(state.sunElevationDeg)}°) 및 수면 파문 반영`);
    }

    syncSlidersFromState();
    const summary = actions.join(" · ");
    logDirector(`[세계 연출] "${rawText}" → ${summary}`);
    showToast(summary);
  }

  function toggleTheme() {
    state.theme = state.theme === "twilight" ? "vellum" : "twilight";
    document.documentElement.setAttribute("data-theme", state.theme);
    const btn = document.getElementById("btnThemeToggle");
    if (btn) btn.textContent = state.theme === "twilight" ? "라이트 에디토리얼 전환" : "다크 천문대 전환";
  }

  // Bind UI Controls
  document.getElementById("btnThemeToggle").addEventListener("click", toggleTheme);
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => setViewMode(btn.dataset.view));
  });
  document.getElementById("btnPlayPause").addEventListener("click", () => {
    state.running = !state.running;
    document.getElementById("btnPlayPause").textContent = state.running ? "일시정지" : "재생 계속";
  });
  document.getElementById("btnStep").addEventListener("click", () => {
    state.running = false;
    document.getElementById("btnPlayPause").textContent = "재생 계속";
    stepPhysicsWorld(state, 1.0 / 60.0, audioSys, syncSlidersFromState);
    renderFrame();
    renderScopesAndHUD();
  });
  document.getElementById("btnAudio").addEventListener("click", () => audioSys.initOrToggle());
  document.getElementById("btnReset").addEventListener("click", () => applyDirectorCommand("초기화"));

  document.getElementById("btnDirectorApply").addEventListener("click", () => {
    applyDirectorCommand(document.getElementById("directorInput").value);
  });
  document.getElementById("directorInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") applyDirectorCommand(e.target.value);
  });
  document.querySelectorAll(".prompt-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const cmd = chip.dataset.cmd;
      document.getElementById("directorInput").value = cmd;
      applyDirectorCommand(cmd);
    });
  });

  document.getElementById("selIntegrator").addEventListener("change", (e) => {
    state.integrator = e.target.value;
    document.getElementById("lblIntegrator").textContent = e.target.value;
    state.benchmarkOrbit.q = [0.4, 0.0];
    state.benchmarkOrbit.p = [0.0, 2.0];
    state.benchmarkOrbit.historyCount = 0;
    state.benchmarkOrbit.historyHead = 0;
    logDirector("[수치해석] 케플러 궤도 적분기 전환: " + e.target.value);
  });

  const selTone = document.getElementById("selToneMap");
  if (selTone) {
    selTone.addEventListener("change", (e) => {
      applyToneMappingPreset(e.target.value);
      showToast("광학 톤매퍼 전환: " + e.target.options[e.target.selectedIndex].text);
    });
  }
  const selQual = document.getElementById("selQuality");
  if (selQual) {
    selQual.addEventListener("change", (e) => {
      applyQualityPreset(e.target.value);
      setViewMode(state.viewMode);
      showToast("실사 렌더링 파이프라인 전환: " + e.target.options[e.target.selectedIndex].text);
    });
  }

  document.getElementById("rngSun").addEventListener("input", (e) => { state.sunElevationDeg = parseFloat(e.target.value); syncSlidersFromState(); });
  document.getElementById("rngTemp").addEventListener("input", (e) => { state.temperatureC = parseFloat(e.target.value); syncSlidersFromState(); });
  document.getElementById("rngPrecip").addEventListener("input", (e) => { state.precipIntensity = parseFloat(e.target.value) / 100.0; syncSlidersFromState(); });
  document.getElementById("rngWind").addEventListener("input", (e) => { state.windSpeed = parseFloat(e.target.value); syncSlidersFromState(); });
  document.getElementById("rngGravity").addEventListener("input", (e) => { state.gravity = parseFloat(e.target.value); syncSlidersFromState(); });
  document.getElementById("rngCwMass").addEventListener("input", (e) => { state.cwMassKg = parseFloat(e.target.value); syncSlidersFromState(); });
  document.getElementById("rngRestitution").addEventListener("input", (e) => { state.restitution = parseFloat(e.target.value); syncSlidersFromState(); });

  document.getElementById("btnFireTrebuchet").addEventListener("click", () => {
    setViewMode("world");
    fireTrebuchet(state, audioSys, logDirector);
  });
  document.getElementById("btnDropSphere").addEventListener("click", () => {
    setViewMode("world");
    state.rigidSpheres.push({
      x: -7.5 + Math.random() * 5.0,
      y: 12.5,
      z: 1.5 + (Math.random() - 0.5) * 4.0,
      vx: 3.6 + Math.random() * 2.2,
      vy: 0.0,
      vz: -0.8
    });
    showToast("PBR 금속 구체를 절벽 상공에 투하했습니다 (탄성 반발 충돌 및 호수 입수).");
  });
  document.getElementById("btnWavePulse").addEventListener("click", () => {
    state.ripples.push({ u: 0.50, v: 0.50, age: 0.0, amp: 1.65 });
    injectWaveImpulse(state, 32, 32, -3.0, 4);
    audioSys.playPing(240, 0.28, 0.16, "sine");
    showToast("수면 중심에 2D 천수 파동 방정식 충격파를 주입했습니다.");
  });
  document.getElementById("btnToggleSlit").addEventListener("click", (e) => {
    state.doubleSlitEnabled = !state.doubleSlitEnabled;
    e.currentTarget.textContent = state.doubleSlitEnabled ? "이중슬릿 격벽 끄기" : "이중슬릿 격벽 켜기";
    showToast(state.doubleSlitEnabled ? "영(Young)의 이중슬릿 3D 티타늄 격벽이 활성화되었습니다." : "자유 동심원 파동 모드로 복귀했습니다.");
  });
  document.getElementById("btnAddPredator").addEventListener("click", () => {
    state.predators.push({ u: 0.76, v: 0.30, vu: 0.032, vv: 0.016, phase: Math.random() * 6 });
    if (state.predators.length > 9) state.predators.shift();
    state.lotka.pred = Math.min(15.0, state.lotka.pred + 1.4);
    showToast("포식자(매)가 3D 군집 생태계에 추가되었습니다.");
  });
  document.getElementById("btnToggleGimbal").addEventListener("click", (e) => {
    state.eulerGimbalLockDemo = !state.eulerGimbalLockDemo;
    e.currentTarget.textContent = state.eulerGimbalLockDemo ? "오일러 짐벌락 끄기" : "오일러 짐벌락 켜기";
    if (state.eulerGimbalLockDemo) setViewMode("mechanics");
    showToast(state.eulerGimbalLockDemo ? "오일러 Pitch=90° 축 겹침(자유도 상실) 3D 시연 모드입니다." : "사원수 S³ 자유 회전 모드로 복귀했습니다.");
  });

  document.querySelectorAll(".encyc-item").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.target.tagName === "A") return;
      document.querySelectorAll(".encyc-item").forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      const topic = card.dataset.topic;
      state.focusTopic = topic;
      if (topic === "symplectic") setViewMode("cosmos");
      else if (topic === "eco_waves") setViewMode("waves");
      else if (topic === "lagrange" || topic === "kinematics") setViewMode("mechanics");
      else setViewMode("world");
    });
  });

  window.addEventListener("resize", resizeViewport);

  // --------------------------------------------------------------------------
  // 5. RENDER PIPELINE & GLENN FIEDLER FIXED-TIMESTEP ACCUMULATOR
  // --------------------------------------------------------------------------
  function renderFrame() {
    const t0 = performance.now();
    renderer.info.reset();
    controls.update();

    const useComposer = state.qualityPreset !== "performance";
    world3D.updateSceneGeometryFromState(camera, useComposer);

    // 1. Guarded Offscreen Planar Reflection Pass (Zero 0x0502 feedback loop!)
    world3D.renderPlanarReflectionsIfNeeded(camera);

    // 2. Main Scene + HDR Post-Processing Stack
    if (useComposer) {
      composer.render();
    } else {
      renderer.render(world3D.scene, camera);
    }

    state.perf.renderMs = state.perf.renderMs * 0.85 + (performance.now() - t0) * 0.15;
    state.perf.drawOps = renderer.info.render.calls;
    state.perf.triangles = renderer.info.render.triangles;
    state.perf.geometries = renderer.info.memory.geometries;
    state.perf.textures = renderer.info.memory.textures;
  }

  // Expose deterministic test & verification API on window.__CARBON_SIM__
  window.__CARBON_SIM__ = {
    threeRevision: THREE.REVISION,
    state,
    CODATA,
    renderer,
    scene: world3D.scene,
    camera,
    controls,
    stepWorld: (dt) => stepPhysicsWorld(state, dt, audioSys, syncSlidersFromState),
    applyDirectorCommand,
    fireTrebuchet: () => fireTrebuchet(state, audioSys, logDirector),
    solveFABRIK: () => solveFABRIK(state),
    quatRotateVec,
    quatFromAxisAngle,
    quatMultiply,
    computeRayleighSkyColors,
    toggleTheme,
    setViewMode,
    applyToneMappingPreset,
    applyQualityPreset,
    checkWebGLError: () => renderer.getContext().getError(),
    renderAll: () => {
      renderFrame();
      renderScopesAndHUD();
    }
  };

  applyToneMappingPreset("agx");
  applyQualityPreset("ultra");
  setViewMode(initialScene);
  resizeViewport();
  world3D.precompileAllScenes(camera);
  syncSlidersFromState();

  const FIXED_DT = 1.0 / 60.0;
  let lastFrameMs = performance.now();
  let fpsFrames = 0;
  let fpsTimer = lastFrameMs;
  let timeAccumulator = 0.0;

  function animate(nowMs) {
    const rawDt = Math.max(0.0, (nowMs - lastFrameMs) / 1000.0);
    lastFrameMs = nowMs;
    fpsFrames++;
    if (nowMs - fpsTimer >= 500) {
      state.fps = Math.min(144, Math.max(1, Math.round((fpsFrames * 1000) / (nowMs - fpsTimer))));
      fpsFrames = 0;
      fpsTimer = nowMs;
    }
    if (state.running) {
      timeAccumulator += Math.min(0.10, rawDt || FIXED_DT);
      let subSteps = 0;
      const tStep0 = performance.now();
      while (timeAccumulator >= FIXED_DT && subSteps < 4) {
        stepPhysicsWorld(state, FIXED_DT, audioSys, syncSlidersFromState);
        timeAccumulator -= FIXED_DT;
        subSteps++;
      }
      if (subSteps > 0) {
        state.perf.stepMs = state.perf.stepMs * 0.85 + ((performance.now() - tStep0) / subSteps) * 0.15;
      }
    }
    renderFrame();
    renderScopesAndHUD();
    requestAnimationFrame(animate);
  }

  if (isSnapshotMode) {
    for (let i = 0; i < 42; i++) {
      stepPhysicsWorld(state, FIXED_DT, null, null);
    }
    renderFrame();
    renderScopesAndHUD();
  } else {
    requestAnimationFrame(animate);
  }
})();
