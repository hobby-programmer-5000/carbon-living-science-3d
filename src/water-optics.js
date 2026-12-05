// ============================================================================
// Carbon Living Science 3D — Physically-Based Water Optics & Hydrodynamics
// Combines:
// 1) Guarded Linear-HDR Planar Mirror Reflection (Lengyel Oblique Clip Plane)
// 2) Live 64x64 2D Shallow-Water PDE DataTexture + Impact Wave Packets
// 3) 4-Layer Tessendorf Gerstner Dispersion (omega = sqrt(g * k))
// 4) Schlick Dielectric Fresnel (IOR = 1.333 -> R0 = 0.02037)
// 5) Pope & Fry (1997) Beer-Lambert Pure-Water Spectral Absorption
//    sigma_a = [0.28, 0.045, 0.015] m^-1 + Refracted Riverbed & Caustics
// ============================================================================

import * as THREE from "three";

export function createPhotorealWater({
  width = 28,
  depth = 28,
  segments = 128,
  waterLevel = 0.0,
  riverbedTex,
  rockNormalTex,
  reflResolution = 512,
  deepAbsorptionScale = 1.0,
  isDarkTank = false
}) {
  // Full 128x128 PlaneGeometry grid for rich vertex wave displacement (clipped cleanly to disc in fragment shader when isDarkTank)
  const geometry = new THREE.PlaneGeometry(width, depth, segments, segments);

  // 64x64 RGBA DataTexture packing: R = normalized PDE height, G = dH/dx, B = dH/dz, A = Laplacian (for caustics!)
  const N = 64;
  const pdeBytes = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N * 4; i += 4) {
    pdeBytes[i] = 128;
    pdeBytes[i + 1] = 128;
    pdeBytes[i + 2] = 128;
    pdeBytes[i + 3] = 128;
  }
  const pdeTexture = new THREE.DataTexture(pdeBytes, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  pdeTexture.wrapS = THREE.ClampToEdgeWrapping;
  pdeTexture.wrapT = THREE.ClampToEdgeWrapping;
  pdeTexture.minFilter = THREE.LinearFilter;
  pdeTexture.magFilter = THREE.LinearFilter;
  pdeTexture.needsUpdate = true;

  const reflectionRT = new THREE.WebGLRenderTarget(reflResolution, reflResolution, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true
  });

  const mirrorCamera = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();
  const mirrorPlane = new THREE.Plane();
  const normal = new THREE.Vector3();
  const mirrorWorldPosition = new THREE.Vector3();
  const cameraWorldPosition = new THREE.Vector3();
  const rotationMatrix = new THREE.Matrix4();
  const lookAtPosition = new THREE.Vector3();
  const clipPlane = new THREE.Vector4();
  const view = new THREE.Vector3();
  const target = new THREE.Vector3();
  const qVec = new THREE.Vector4();

  // Pack up to 6 active expanding impact ripples: vec4(u, v, age, amp)
  const rippleArray = Array.from({ length: 6 }, () => new THREE.Vector4(0.5, 0.5, 99.0, 0.0));

  const uniforms = {
    uTime: { value: 0.0 },
    uGravity: { value: 9.80665 },
    uWindSpeed: { value: 6.5 },
    uSunDirection: { value: new THREE.Vector3(-0.65, 0.22, -0.72).normalize() },
    uSunColor: { value: new THREE.Color(0xffe4b5) },
    uSkyZenith: { value: new THREE.Color(0x1b2d52) },
    uSkyHorizon: { value: new THREE.Color(0xf4b678) },
    uFogColor: { value: new THREE.Color(0xc8a488) },
    uFogDensity: { value: isDarkTank ? 0.002 : 0.0085 },
    uEye: { value: new THREE.Vector3(0, 8, 22) },
    uTextureMatrix: { value: textureMatrix },
    uMirrorSampler: { value: reflectionRT.texture },
    uHasPlanarReflection: { value: 1.0 },
    uPdeTex: { value: pdeTexture },
    uRiverbedMap: { value: riverbedTex },
    uMicroNormalMap: { value: rockNormalTex },
    uWaterLevel: { value: waterLevel },
    uBasinCenter: { value: new THREE.Vector2(11.5, -1.5) },
    uBasinRadii: { value: new THREE.Vector2(13.5, 12.2) },
    uAbsorptionScale: { value: deepAbsorptionScale },
    uIsDarkTank: { value: isDarkTank ? 1.0 : 0.0 },
    uDirectOutputToneMap: { value: 0.0 },
    uExposure: { value: 1.0 },
    uRipples: { value: rippleArray }
  };

  const material = new THREE.ShaderMaterial({
    name: "PhotorealHydroOpticsShader",
    uniforms,
    transparent: !isDarkTank,
    depthWrite: true,
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uGravity;
      uniform float uWindSpeed;
      uniform mat4 uTextureMatrix;
      uniform sampler2D uPdeTex;
      uniform vec4 uRipples[6];
      uniform float uIsDarkTank;

      varying vec3 vWorldPos;
      varying vec4 vMirrorCoord;
      varying vec2 vUv;
      varying vec3 vWaveNormal;
      varying float vWaveHeight;

      // Gerstner dispersion relation: omega = sqrt(g * k)
      vec3 evalGerstner(vec2 pos, vec2 dir, float wavelength, float steepness, inout vec3 tangent, inout vec3 binormal) {
        float k = 6.2831853 / wavelength;
        float c = sqrt(max(0.2, uGravity) / k);
        vec2 d = normalize(dir);
        float f = k * (dot(d, pos) - c * uTime);
        float a = steepness / k;

        tangent += vec3(
          -d.x * d.x * (steepness * sin(f)),
          d.x * (steepness * cos(f)),
          -d.x * d.y * (steepness * sin(f))
        );
        binormal += vec3(
          -d.x * d.y * (steepness * sin(f)),
          d.y * (steepness * cos(f)),
          -d.y * d.y * (steepness * sin(f))
        );
        return vec3(d.x * (a * cos(f)), a * sin(f), d.y * (a * cos(f)));
      }

      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);

        float windAmp = clamp(uWindSpeed / 14.0, 0.08, 1.65) * (uIsDarkTank > 0.5 ? 0.22 : 1.0);
        vec3 tangent = vec3(1.0, 0.0, 0.0);
        vec3 binormal = vec3(0.0, 0.0, 1.0);
        vec3 disp = vec3(0.0);

        disp += evalGerstner(worldPos.xz, vec2(0.92, 0.38), 4.6, 0.055 * windAmp, tangent, binormal);
        disp += evalGerstner(worldPos.xz, vec2(0.76, -0.64), 2.7, 0.045 * windAmp, tangent, binormal);
        disp += evalGerstner(worldPos.xz, vec2(-0.35, 0.93), 1.55, 0.032 * windAmp, tangent, binormal);
        disp += evalGerstner(worldPos.xz, vec2(0.45, 0.89), 0.85, 0.022 * windAmp, tangent, binormal);

        // Couple live 64x64 2D Shallow-Water PDE grid
        vec4 pde = texture2D(uPdeTex, uv);
        float pdeH = (pde.r * 2.0 - 1.0) * (uIsDarkTank > 0.5 ? 0.34 : 0.16);
        float slopeGain = uIsDarkTank > 0.5 ? 1.85 : 0.65;
        float pdeDx = (pde.g * 2.0 - 1.0) * slopeGain;
        float pdeDz = (pde.b * 2.0 - 1.0) * slopeGain;

        // Add analytic expanding concentric impact ripples
        float ripH = 0.0;
        vec2 ripSlope = vec2(0.0);
        for (int i = 0; i < 6; i++) {
          vec4 rp = uRipples[i];
          if (rp.w > 0.001 && rp.z < 6.4) {
            vec2 diff = uv - rp.xy;
            float dist = length(diff) + 1e-4;
            float front = rp.z * 0.115;
            float env = exp(-abs(dist - front) * 18.0) * exp(-rp.z * 0.48) * rp.w;
            float phase = (dist - front) * 95.0;
            ripH += sin(phase) * env * 0.075;
            vec2 dir = diff / dist;
            ripSlope += dir * cos(phase) * env * 0.38;
          }
        }

        worldPos.xyz += disp;
        worldPos.y += pdeH + ripH;
        vWaveHeight = disp.y + pdeH + ripH;

        vec3 nGerstner = normalize(cross(binormal, tangent));
        vWaveNormal = normalize(vec3(
          nGerstner.x - pdeDx - ripSlope.x,
          nGerstner.y,
          nGerstner.z - pdeDz - ripSlope.y
        ));

        vWorldPos = worldPos.xyz;
        vMirrorCoord = uTextureMatrix * worldPos;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWindSpeed;
      uniform vec3 uSunDirection;
      uniform vec3 uSunColor;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform vec3 uEye;
      uniform sampler2D uMirrorSampler;
      uniform float uHasPlanarReflection;
      uniform sampler2D uPdeTex;
      uniform sampler2D uRiverbedMap;
      uniform sampler2D uMicroNormalMap;
      uniform float uWaterLevel;
      uniform vec2 uBasinCenter;
      uniform vec2 uBasinRadii;
      uniform float uAbsorptionScale;
      uniform float uIsDarkTank;
      uniform float uDirectOutputToneMap;
      uniform float uExposure;

      varying vec3 vWorldPos;
      varying vec4 vMirrorCoord;
      varying vec2 vUv;
      varying vec3 vWaveNormal;
      varying float vWaveHeight;

      // Cook-Torrance GGX Normal Distribution Function for crisp solar glints
      float D_GGX(float NoH, float roughness) {
        float a = roughness * roughness;
        float a2 = a * a;
        float denom = NoH * NoH * (a2 - 1.0) + 1.0;
        return a2 / max(1e-5, 3.14159265 * denom * denom);
      }

      void main() {
        if (uIsDarkTank > 0.5 && length(vUv - vec2(0.5)) > 0.495) discard;
        vec3 V = normalize(uEye - vWorldPos);
        float distToEye = length(uEye - vWorldPos);

        // High-frequency capillary micro-ripples from dual-scrolling normal map
        vec2 mUv1 = vWorldPos.xz * 0.28 + vec2(uTime * 0.035, -uTime * 0.024);
        vec2 mUv2 = vWorldPos.xz * 0.53 + vec2(-uTime * 0.028, uTime * 0.041);
        vec3 mn1 = texture2D(uMicroNormalMap, mUv1).xyz * 2.0 - 1.0;
        vec3 mn2 = texture2D(uMicroNormalMap, mUv2).xyz * 2.0 - 1.0;
        float microScale = (uIsDarkTank > 0.5 ? 0.08 : 0.22) * clamp(uWindSpeed / 8.0, 0.25, 1.5);
        vec3 N = normalize(vWaveNormal + vec3(mn1.x + mn2.x, 0.0, mn1.y + mn2.y) * microScale);

        // Exact Schlick Dielectric Fresnel for pure water (IOR = 1.333 -> R0 = 0.02037)
        const float R0 = 0.02037;
        float NoV = clamp(dot(N, V), 0.001, 1.0);
        float fresnel = R0 + (1.0 - R0) * pow(1.0 - NoV, 5.0);

        // Sample Planar Mirror Reflection with wave-normal screen-space perturbation
        vec2 projUv = vMirrorCoord.xy / max(0.001, vMirrorCoord.w);
        float distPerturb = uIsDarkTank > 0.5 ? 0.028 : (0.042 + 0.10 / (1.0 + distToEye * 0.08));
        vec2 reflUv = clamp(projUv + N.xz * distPerturb, 0.002, 0.998);

        vec3 R = reflect(-V, N);
        float skyGrad = clamp(R.y * 1.6, 0.0, 1.0);
        vec3 analyticSkyRefl = uIsDarkTank > 0.5
          ? mix(vec3(0.016, 0.028, 0.048), vec3(0.006, 0.010, 0.022), skyGrad)
          : mix(uSkyHorizon, uSkyZenith, pow(skyGrad, 0.65));

        vec3 reflectionCol = analyticSkyRefl;
        if (uHasPlanarReflection > 0.5) {
          vec3 mirrorCol = texture2D(uMirrorSampler, reflUv).rgb;
          reflectionCol = mix(analyticSkyRefl, mirrorCol, uIsDarkTank > 0.5 ? 0.92 : 0.88);
        }

        // Estimate physical water column depth across the basin
        vec2 bNorm = (vWorldPos.xz - uBasinCenter) / uBasinRadii;
        float basinProfile = clamp(1.0 - dot(bNorm, bNorm), 0.0, 1.0);
        float waterDepth = uIsDarkTank > 0.5 ? 1.85 : (0.18 + 3.65 * pow(basinProfile, 0.85));

        // Snell refraction ray offset onto submerged cobblestone lakebed
        vec3 T = refract(-V, N, 1.0 / 1.333);
        float opticalPath = waterDepth / max(0.24, abs(T.y));
        vec2 bedUv = (vWorldPos.xz + T.xz * waterDepth * 0.55) * 0.19;
        vec3 bedAlbedo = texture2D(uRiverbedMap, bedUv).rgb;
        if (uIsDarkTank > 0.5) {
          bedAlbedo = vec3(0.022, 0.032, 0.048);
        }

        // Underwater negative-Laplacian sunlight caustics from PDE + capillary convergence
        vec4 pdeSample = texture2D(uPdeTex, vUv + T.xz * 0.02);
        float negLap = clamp((0.5 - pdeSample.a) * 3.4, 0.0, 1.5);
        float capCaustic = pow(clamp(1.0 - length(mn1.xy + mn2.xy) * 0.65, 0.0, 1.0), 3.0);
        float sunElev = max(0.05, uSunDirection.y);
        vec3 causticLight = uSunColor * (0.35 + 1.35 * capCaustic + 1.15 * negLap) * sunElev;

        // Pope & Fry (1997) Pure-Water Beer-Lambert Spectral Absorption:
        // Red (650nm) absorbs fast (0.28 m^-1), Green (530nm) medium (0.045 m^-1), Blue (450nm) slow (0.015 m^-1)
        // Scaled for alpine glacial mineral scattering so meter-scale basin displays true turquoise-indigo depth!
        vec3 sigmaA = vec3(0.28, 0.045, 0.015) * (2.35 * uAbsorptionScale);
        vec3 transmittance = exp(-sigmaA * opticalPath);
        vec3 inScatterTint = uIsDarkTank > 0.5
          ? vec3(0.012, 0.045, 0.068)
          : vec3(0.018, 0.105, 0.135) * (0.35 + 0.95 * sunElev);

        vec3 refractedBody = bedAlbedo * (0.28 + causticLight) * transmittance + inScatterTint * (1.0 - transmittance);

        // Microfacet GGX Solar Glint Path
        vec3 L = normalize(uSunDirection);
        vec3 H = normalize(L + V);
        float NoH = max(0.0, dot(N, H));
        float NoL = max(0.0, dot(N, L));
        float D = D_GGX(NoH, uIsDarkTank > 0.5 ? 0.055 : 0.042);
        vec3 sunGlint = uSunColor * (D * fresnel * NoL * 0.42);

        // Combine underwater transmitted radiance + surface Fresnel reflection + solar glint
        vec3 color = mix(refractedBody, reflectionCol, fresnel) + sunGlint;

        // Subtle crest / shoreline foam highlight on steep wave peaks
        if (uIsDarkTank < 0.5) {
          float shoreFoam = smoothstep(0.26, 0.04, waterDepth) * (0.28 + 0.35 * sin(vWorldPos.x * 3.5 + uTime * 2.2));
          float crestFoam = smoothstep(0.11, 0.22, abs(vWaveHeight)) * 0.32;
          color = mix(color, vec3(0.88, 0.91, 0.94) * (0.4 + 0.6 * sunElev), clamp(shoreFoam * 0.25 + crestFoam, 0.0, 0.45));
        } else {
          // Crisp cyan-gold Huygens wave-slope interference highlight on crests in Scene 3 dark tank
          float slopeMag = pow(clamp(length(N.xz) * 1.35, 0.0, 1.0), 2.2);
          float crestLine = smoothstep(0.12, 0.28, vWaveHeight);
          color += (vec3(0.08, 0.68, 0.96) * slopeMag * 0.48) + (vec3(0.96, 0.74, 0.28) * crestLine * 0.22);
        }

        // Aerial perspective exponential distance fog
        float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * distToEye * distToEye);
        color = mix(color, uFogColor, clamp(fogFactor, 0.0, 0.82));

        float alpha = uIsDarkTank > 0.5 ? 1.0 : clamp(0.78 + 0.22 * smoothstep(0.02, 0.45, waterDepth) + fresnel * 0.3, 0.0, 1.0);

        if (uDirectOutputToneMap > 0.5) {
          // Fallback AgX-like filmic compression only when EffectComposer OutputPass is bypassed
          vec3 x = color * uExposure;
          color = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
          color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
        }

        gl_FragColor = vec4(color, alpha);
      }
    `
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.y = waterLevel;
  mesh.receiveShadow = true;

  function syncWavePDEAndRipples(state) {
    const hC = state.waveGrid.hCurr;
    for (let z = 0; z < N; z++) {
      const z0 = Math.max(0, z - 1), z1 = Math.min(N - 1, z + 1);
      for (let x = 0; x < N; x++) {
        const x0 = Math.max(0, x - 1), x1 = Math.min(N - 1, x + 1);
        const idx = z * N + x;
        const hc = hC[idx];
        const dx = (hC[z * N + x1] - hC[z * N + x0]) * 0.5;
        const dz = (hC[z1 * N + x] - hC[z0 * N + x]) * 0.5;
        const lap = hC[z * N + x0] + hC[z * N + x1] + hC[z0 * N + x] + hC[z1 * N + x] - 4.0 * hc;

        const i4 = idx * 4;
        pdeBytes[i4]     = Math.max(0, Math.min(255, Math.round((hc * 0.28 + 0.5) * 255)));
        pdeBytes[i4 + 1] = Math.max(0, Math.min(255, Math.round((dx * 0.5 + 0.5) * 255)));
        pdeBytes[i4 + 2] = Math.max(0, Math.min(255, Math.round((dz * 0.5 + 0.5) * 255)));
        pdeBytes[i4 + 3] = Math.max(0, Math.min(255, Math.round((lap * 0.25 + 0.5) * 255)));
      }
    }
    pdeTexture.needsUpdate = true;

    for (let i = 0; i < 6; i++) {
      if (i < state.ripples.length) {
        const rp = state.ripples[i];
        rippleArray[i].set(rp.u, rp.v, rp.age, rp.amp);
      } else {
        rippleArray[i].set(0.5, 0.5, 99.0, 0.0);
      }
    }
  }

  // Guarded explicit planar mirror pass — NEVER binds reflectionRT while mesh is visible -> 0x0502 impossible!
  function renderPlanarReflection(renderer, scene, camera) {
    if (!mesh.visible) return;
    mesh.updateMatrixWorld();
    camera.updateMatrixWorld();

    mirrorWorldPosition.setFromMatrixPosition(mesh.matrixWorld);
    cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
    rotationMatrix.extractRotation(mesh.matrixWorld);

    // Local +Z of PlaneGeometry rotated -PI/2 around X points along World +Y
    normal.set(0, 0, 1).applyMatrix4(rotationMatrix);

    view.subVectors(mirrorWorldPosition, cameraWorldPosition);
    if (view.dot(normal) > 0) return; // Camera is underwater; skip planar mirror

    view.reflect(normal).negate().add(mirrorWorldPosition);
    rotationMatrix.extractRotation(camera.matrixWorld);
    lookAtPosition.set(0, 0, -1).applyMatrix4(rotationMatrix).add(cameraWorldPosition);

    target.subVectors(mirrorWorldPosition, lookAtPosition).reflect(normal).negate().add(mirrorWorldPosition);

    mirrorCamera.position.copy(view);
    mirrorCamera.up.set(0, 1, 0).applyMatrix4(rotationMatrix).reflect(normal);
    mirrorCamera.lookAt(target);
    mirrorCamera.far = camera.far;
    mirrorCamera.near = camera.near;
    mirrorCamera.updateMatrixWorld();
    mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);

    textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    textureMatrix.multiply(mirrorCamera.projectionMatrix);
    textureMatrix.multiply(mirrorCamera.matrixWorldInverse);

    // Lengyel Oblique Near-Plane Clipping
    mirrorPlane.setFromNormalAndCoplanarPoint(normal, mirrorWorldPosition);
    mirrorPlane.applyMatrix4(mirrorCamera.matrixWorldInverse);
    clipPlane.set(mirrorPlane.normal.x, mirrorPlane.normal.y, mirrorPlane.normal.z, mirrorPlane.constant);

    const proj = mirrorCamera.projectionMatrix;
    qVec.x = (Math.sign(clipPlane.x) + proj.elements[8]) / proj.elements[0];
    qVec.y = (Math.sign(clipPlane.y) + proj.elements[9]) / proj.elements[5];
    qVec.z = -1.0;
    qVec.w = (1.0 + proj.elements[10]) / proj.elements[14];
    clipPlane.multiplyScalar(2.0 / clipPlane.dot(qVec));

    proj.elements[2] = clipPlane.x;
    proj.elements[6] = clipPlane.y;
    proj.elements[10] = clipPlane.z + 1.0 - 0.0005;
    proj.elements[14] = clipPlane.w;

    const prevTarget = renderer.getRenderTarget();
    const prevToneMapping = renderer.toneMapping;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;

    mesh.visible = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NoToneMapping; // Store linear HDR radiance in HalfFloatType RT!
    renderer.setRenderTarget(reflectionRT);
    renderer.state.buffers.depth.setMask(true);
    if (renderer.autoClear === false) renderer.clear();
    renderer.render(scene, mirrorCamera);

    mesh.visible = true;
    renderer.toneMapping = prevToneMapping;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    renderer.setRenderTarget(prevTarget);
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
    pdeTexture.dispose();
    reflectionRT.dispose();
  }

  return {
    mesh,
    material,
    uniforms,
    reflectionRT,
    syncWavePDEAndRipples,
    renderPlanarReflection,
    dispose
  };
}
