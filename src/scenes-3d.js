// ============================================================================
// Carbon Living Science 3D — 4 Photorealistic Three.js r176 3D Worlds
// Scene 1 (world):     Alpine Valley Observatory, Lake, Trebuchet, FABRIK Arm
// Scene 2 (cosmos):    3-Tier Crown-Glass Prism & Geological Cutaway Diorama
// Scene 3 (waves):     22-Strand 3D Lorenz Butterfly Tubes & Basalt Wave Tank
// Scene 4 (mechanics): Precision Twin Double Pendulums & 3-Axis Gimbal Studio
// ============================================================================

import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { evaluateAlpineTerrainHeight, fbmWorld } from "./procedural-pbr.js";
import { createPhotorealWater } from "./water-optics.js";

export function createPhotorealWorld3D(renderer, pbr, state) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xc9a384, 0.0065);

  // --------------------------------------------------------------------------
  // 1. DYNAMIC SKY, AURORA, STARFIELD, LIGHTS & GUARDED PMREM IBL GENERATOR
  // --------------------------------------------------------------------------
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  pmremGenerator.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const envSky = new Sky();
  envSky.scale.setScalar(120);
  envScene.add(envSky);

  const envGroundBounce = new THREE.Mesh(
    new THREE.SphereGeometry(55, 24, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
    new THREE.MeshBasicMaterial({ color: 0x3f4a38, side: THREE.BackSide })
  );
  envScene.add(envGroundBounce);

  // Studio environment for indoor/museum scenes (Scene 2, 3, 4)
  const roomEnv = new RoomEnvironment();
  const studioEnvRT = pmremGenerator.fromScene(roomEnv, 0.04);
  roomEnv.dispose();

  let skyEnvRT = null;
  let lastEnvKey = "";

  const sky = new Sky();
  sky.scale.setScalar(420);
  scene.add(sky);

  // Glowing Solar Disk & Corona Mesh in Sky
  const sunDiskMat = new THREE.MeshBasicMaterial({
    color: 0xfff6d6,
    transparent: true,
    opacity: 0.95,
    fog: false,
    depthWrite: false
  });
  const sunDisk = new THREE.Mesh(new THREE.SphereGeometry(4.2, 24, 24), sunDiskMat);
  const sunHaloMat = new THREE.SpriteMaterial({
    map: pbr.glowTex,
    color: 0xffcf75,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false
  });
  const sunHalo = new THREE.Sprite(sunHaloMat);
  sunHalo.scale.set(42, 42, 1);
  sunDisk.add(sunHalo);
  scene.add(sunDisk);

  // Twilight Starfield
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(state.stars.length * 3);
  for (let i = 0; i < state.stars.length; i++) {
    starPos[i * 3]     = state.stars[i].x;
    starPos[i * 3 + 1] = state.stars[i].y;
    starPos[i * 3 + 2] = state.stars[i].z;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    size: 1.6,
    map: pbr.glowTex,
    color: 0xfffbeb,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  scene.add(starPoints);

  // Volumetric Polar Aurora Curtain Shader (557.7nm oxygen green + 427.8nm violet)
  const auroraGeo = new THREE.CylinderGeometry(54, 62, 28, 96, 16, true, Math.PI * 0.58, Math.PI * 0.92);
  const auroraMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.0 }
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        float wave = sin(uv.x * 18.0 + uTime * 0.55) * 3.2 + cos(uv.x * 9.0 - uTime * 0.35) * 2.2;
        p.x += wave;
        p.z += wave * 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        if (uIntensity <= 0.005) discard;
        float rays = 0.5 + 0.5 * sin(vUv.x * 78.0 + sin(vUv.y * 6.0 - uTime * 0.9) * 3.2 + uTime * 0.6);
        float rays2 = 0.5 + 0.5 * cos(vUv.x * 124.0 - uTime * 1.15);
        float curtain = pow(rays * 0.62 + rays2 * 0.38, 1.65);
        float vFade = smoothstep(0.0, 0.20, vUv.y) * smoothstep(1.0, 0.16, vUv.y);
        float hFade = smoothstep(0.0, 0.10, vUv.x) * smoothstep(1.0, 0.90, vUv.x);
        vec3 greenOxy = vec3(0.12, 1.0, 0.62);
        vec3 violetNit = vec3(0.58, 0.28, 1.0);
        vec3 col = mix(greenOxy, violetNit, smoothstep(0.35, 0.85, vUv.y));
        float alpha = curtain * vFade * hFade * uIntensity * 0.92;
        gl_FragColor = vec4(col * alpha * 2.4, alpha);
      }
    `
  });
  const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
  auroraMesh.position.set(3, 27, 14);
  scene.add(auroraMesh);

  // Primary Physical Sun Directional Light with 2048x2048 PCFSoftShadowMap
  const sunLight = new THREE.DirectionalLight(0xffdfb0, 3.2);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2.0;
  sunLight.shadow.camera.far = 135.0;
  sunLight.shadow.camera.left = -36;
  sunLight.shadow.camera.right = 36;
  sunLight.shadow.camera.top = 32;
  sunLight.shadow.camera.bottom = -28;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.028;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0x8ab4f8, 0x3b4432, 0.65);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.55);
  rimLight.position.set(18, 16, 22);
  scene.add(rimLight);

  // Root Scene Groups for Clean Instantaneous Scene Switching
  const groupWorld     = new THREE.Group();
  const groupCosmos    = new THREE.Group();
  const groupWaves     = new THREE.Group();
  const groupMechanics = new THREE.Group();
  scene.add(groupWorld, groupCosmos, groupWaves, groupMechanics);

  // ==========================================================================
  // SCENE 1: PHOTOREALISTIC ALPINE VALLEY OBSERVATORY (groupWorld)
  // ==========================================================================
  const terrainUniforms = {
    uSnowBlend: { value: 0.0 },
    uWetLevel: { value: 0.25 },
    uRockColorMap: { value: pbr.rock.map },
    uRockNormalMap: { value: pbr.rock.normalMap },
    uRockRoughMap: { value: pbr.rock.roughnessMap },
    uBedColorMap: { value: pbr.riverbed.map }
  };

  const terrainSegs = 168;
  const terrainGeo = new THREE.PlaneGeometry(96, 88, terrainSegs, terrainSegs);
  terrainGeo.rotateX(-Math.PI * 0.5);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, evaluateAlpineTerrainHeight(x, z));
  }
  terrainGeo.computeVertexNormals();

  // Multi-biome PBR Terrain Material (Mossy Turf + Cliff Granite + Shore Cobbles + Dynamic Snow Line)
  const terrainMat = new THREE.MeshStandardMaterial({
    map: pbr.turf.map,
    normalMap: pbr.turf.normalMap,
    roughnessMap: pbr.turf.roughnessMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.88,
    metalness: 0.02
  });
  pbr.turf.map.repeat.set(14, 14);
  pbr.turf.normalMap.repeat.set(14, 14);
  pbr.turf.roughnessMap.repeat.set(14, 14);

  terrainMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, terrainUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         varying vec3 vTerrainWorldPos;
         varying vec3 vTerrainWorldNormal;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         vTerrainWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vTerrainWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform float uSnowBlend;
         uniform float uWetLevel;
         uniform sampler2D uRockColorMap;
         uniform sampler2D uRockRoughMap;
         uniform sampler2D uBedColorMap;
         varying vec3 vTerrainWorldPos;
         varying vec3 vTerrainWorldNormal;`
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
         vec2 wUvRock = vTerrainWorldPos.xz * 0.16 + vec2(vTerrainWorldPos.y * 0.08);
         vec3 rockTex = texture2D(uRockColorMap, wUvRock).rgb;
         vec3 bedTex  = texture2D(uBedColorMap, vTerrainWorldPos.xz * 0.22).rgb;

         float slope = clamp(1.0 - vTerrainWorldNormal.y, 0.0, 1.0);
         float cliffMask = smoothstep(0.16, 0.42, slope) + smoothstep(7.2, 13.5, vTerrainWorldPos.y) * 0.75;
         cliffMask = clamp(cliffMask, 0.0, 1.0);

         float shoreMask = smoothstep(0.68, -0.35, vTerrainWorldPos.y);
         vec3 landCol = mix(diffuseColor.rgb, rockTex, cliffMask);
         landCol = mix(landCol, bedTex * 0.72, shoreMask);

         // Altitude + temperature snow line
         float snowLine = mix(14.2, -0.15, uSnowBlend);
         float snowNoise = sin(vTerrainWorldPos.x * 0.45) * cos(vTerrainWorldPos.z * 0.45) * 1.2;
         float snowMask = smoothstep(snowLine - 1.8, snowLine + 2.2, vTerrainWorldPos.y + snowNoise) * smoothstep(0.68, 0.22, slope);
         snowMask *= smoothstep(-0.08, 0.35, vTerrainWorldPos.y);
         vec3 snowCol = vec3(0.91, 0.94, 0.98);
         diffuseColor.rgb = mix(landCol, snowCol, clamp(snowMask, 0.0, 0.96));`
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
         float wetBand = smoothstep(0.48, -0.15, vTerrainWorldPos.y);
         roughnessFactor = mix(roughnessFactor, 0.22, wetBand * 0.85);`
      );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  groupWorld.add(terrainMesh);

  // Photorealistic Refractive & Planar-Reflective Alpine Lake
  const alpineLake = createPhotorealWater({
    width: 34,
    depth: 30,
    segments: 128,
    waterLevel: 0.0,
    riverbedTex: pbr.riverbed.map,
    rockNormalTex: pbr.rock.normalMap,
    reflResolution: 768,
    deepAbsorptionScale: 1.0,
    isDarkTank: false
  });
  alpineLake.mesh.position.set(11.2, 0.0, -1.5);
  groupWorld.add(alpineLake.mesh);

  // GPU-Instanced Multi-Tiered Alpine Conifer Forest (320 pines = 2 draw calls!)
  const pineCount = 320;
  const trunkGeo = new THREE.CylinderGeometry(0.09, 0.24, 1.55, 8);
  trunkGeo.translate(0, 0.75, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    map: pbr.wood.map,
    normalMap: pbr.wood.normalMap,
    color: 0x5c4028,
    roughness: 0.88
  });

  // Merge 5 branch-scalloped alpine spruce tiers with vertex AO into 1 rich BufferGeometry
  function buildConiferFoliageGeometry() {
    const tiers = [
      { r: 1.28, h: 1.45, y: 1.45 },
      { r: 1.08, h: 1.38, y: 2.25 },
      { r: 0.88, h: 1.28, y: 3.00 },
      { r: 0.66, h: 1.18, y: 3.72 },
      { r: 0.42, h: 1.08, y: 4.38 }
    ];
    const positions = [];
    const normals = [];
    const uvs = [];
    const colors = [];
    tiers.forEach((t, tIdx) => {
      const c = new THREE.ConeGeometry(t.r, t.h, 14, 2);
      const cp = c.attributes.position;
      for (let k = 0; k < cp.count; k++) {
        let vx = cp.getX(k), vy = cp.getY(k), vz = cp.getZ(k);
        const rad = Math.hypot(vx, vz);
        if (rad > 0.02) {
          const ang = Math.atan2(vz, vx);
          // Scalloped bough tips + natural branch droop
          const bough = 0.84 + 0.24 * Math.cos(ang * 7.0 + tIdx * 1.3);
          vx *= bough;
          vz *= bough;
          vy -= (rad / t.r) * 0.16 * bough;
        }
        cp.setXYZ(k, vx, vy, vz);
      }
      c.translate(0, t.y, 0);
      c.computeVertexNormals();
      const nonIdx = c.toNonIndexed();
      const p = nonIdx.attributes.position.array;
      const n = nonIdx.attributes.normal.array;
      const u = nonIdx.attributes.uv.array;
      for (let i = 0; i < p.length; i += 3) {
        const px = p[i], py = p[i + 1], pz = p[i + 2];
        positions.push(px, py, pz);
        const radialOut = Math.min(1.0, Math.hypot(px, pz) / t.r);
        const heightLift = Math.min(1.0, py / 4.8);
        const ao = 0.46 + 0.42 * radialOut + 0.22 * heightLift;
        colors.push(ao * 0.92, ao * 1.06, ao * 0.88);
      }
      for (let i = 0; i < n.length; i++) normals.push(n[i]);
      for (let i = 0; i < u.length; i++) uvs.push(u[i]);
      c.dispose();
      nonIdx.dispose();
    });
    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    merged.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    merged.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return merged;
  }

  const pineFoliageGeo = buildConiferFoliageGeometry();
  const pineWindUniforms = {
    uTime: { value: 0 },
    uWindSpeed: { value: 6.5 },
    uSnowFrost: { value: 0.0 }
  };
  const pineFoliageMat = new THREE.MeshStandardMaterial({
    color: 0x2a5034,
    vertexColors: true,
    normalMap: pbr.turf.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.78,
    metalness: 0.02
  });
  pineFoliageMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, pineWindUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform float uTime;
         uniform float uWindSpeed;
         varying float vLocalTreeY;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         vLocalTreeY = transformed.y;
         #ifdef USE_INSTANCING
           vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
           float swayFactor = max(0.0, (transformed.y - 0.8) * 0.22);
           float gust = sin(uTime * 2.1 + instPos.x * 0.35 + instPos.z * 0.25) * (0.04 + uWindSpeed * 0.012);
           transformed.x += gust * swayFactor * swayFactor;
           transformed.z += gust * 0.45 * swayFactor * swayFactor;
         #endif`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform float uSnowFrost;
         varying float vLocalTreeY;`
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
         float crownSnow = smoothstep(1.6, 3.8, vLocalTreeY) * uSnowFrost;
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.92, 0.96), clamp(crownSnow * 0.85, 0.0, 0.88));`
      );
  };

  const instTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pineCount);
  const instFoliage = new THREE.InstancedMesh(pineFoliageGeo, pineFoliageMat, pineCount);
  instTrunks.castShadow = true;
  instTrunks.receiveShadow = true;
  instFoliage.castShadow = true;
  instFoliage.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  let placedPines = 0;
  let tSeed = 777;
  const tRand = () => {
    tSeed = (tSeed * 1664525 + 1013904223) >>> 0;
    return tSeed / 4294967296;
  };
  for (let attempt = 0; attempt < 1800 && placedPines < pineCount; attempt++) {
    const tx = (tRand() - 0.46) * 84.0;
    const tz = (tRand() - 0.54) * 76.0;
    const ty = evaluateAlpineTerrainHeight(tx, tz);
    // Keep clear of underwater lake, foreground arm/trebuchet clearing, and extreme sheer high cliffs
    const distTreb = Math.hypot(tx + 9.5, tz - 3.2);
    const distArm  = Math.hypot(tx + 12.5, tz - 8.5);
    if (ty > 0.38 && ty < 12.5 && distTreb > 6.4 && distArm > 6.8 && !(tx < 4.0 && tz > 5.0)) {
      const sc = 0.65 + tRand() * 0.78;
      dummy.position.set(tx, ty - 0.12, tz);
      dummy.rotation.set((tRand() - 0.5) * 0.08, tRand() * Math.PI * 2, (tRand() - 0.5) * 0.08);
      dummy.scale.set(sc, sc * (0.9 + tRand() * 0.35), sc);
      dummy.updateMatrix();
      instTrunks.setMatrixAt(placedPines, dummy.matrix);
      instFoliage.setMatrixAt(placedPines, dummy.matrix);
      tmpColor.setHSL(0.36 + (tRand() - 0.5) * 0.04, 0.42 + tRand() * 0.16, 0.16 + tRand() * 0.09);
      instFoliage.setColorAt(placedPines, tmpColor);
      placedPines++;
    }
  }
  instTrunks.count = placedPines;
  instFoliage.count = placedPines;
  instTrunks.instanceMatrix.needsUpdate = true;
  instFoliage.instanceMatrix.needsUpdate = true;
  if (instFoliage.instanceColor) instFoliage.instanceColor.needsUpdate = true;
  groupWorld.add(instTrunks, instFoliage);

  // Foreground Alpine Boulders & Wind-Swaying Meadow Grass Blades (InstancedMesh)
  const rockGeo = new THREE.DodecahedronGeometry(0.65, 2);
  const rpAttr = rockGeo.attributes.position;
  for (let i = 0; i < rpAttr.count; i++) {
    const vx = rpAttr.getX(i), vy = rpAttr.getY(i), vz = rpAttr.getZ(i);
    const n = 0.78 + 0.34 * fbmWorld(vx * 2.4 + 4.0, vz * 2.4 - 2.0, 3);
    rpAttr.setXYZ(i, vx * n * 1.25, vy * n * 0.72, vz * n * 1.1);
  }
  rockGeo.computeVertexNormals();
  const boulderMat = new THREE.MeshStandardMaterial({
    map: pbr.rock.map,
    normalMap: pbr.rock.normalMap,
    roughnessMap: pbr.rock.roughnessMap,
    roughness: 0.82
  });
  const instBoulders = new THREE.InstancedMesh(rockGeo, boulderMat, 48);
  instBoulders.castShadow = true;
  instBoulders.receiveShadow = true;
  for (let i = 0; i < 48; i++) {
    const bx = -22.0 + tRand() * 46.0;
    const bz = -14.0 + tRand() * 28.0;
    const by = evaluateAlpineTerrainHeight(bx, bz);
    const s = 0.45 + tRand() * 1.35;
    dummy.position.set(bx, by - 0.15 * s, bz);
    dummy.rotation.set(tRand() * 3, tRand() * 6, tRand() * 3);
    dummy.scale.set(s * 1.2, s * 0.75, s);
    dummy.updateMatrix();
    instBoulders.setMatrixAt(i, dummy.matrix);
  }
  instBoulders.instanceMatrix.needsUpdate = true;
  groupWorld.add(instBoulders);

  // Grass Blades on Bluff
  const grassBladeGeo = new THREE.ConeGeometry(0.045, 0.52, 4);
  grassBladeGeo.translate(0, 0.26, 0);
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x617c2b,
    roughness: 0.75
  });
  grassMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, pineWindUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
         uniform float uTime;
         uniform float uWindSpeed;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           vec3 gPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
           float bend = transformed.y * transformed.y * (0.25 + uWindSpeed * 0.045);
           transformed.x += bend * (0.65 + 0.45 * sin(uTime * 3.4 + gPos.x * 0.9 + gPos.z * 0.7));
         #endif`
      );
  };
  const instGrass = new THREE.InstancedMesh(grassBladeGeo, grassMat, 750);
  let gPlaced = 0;
  for (let i = 0; i < 1600 && gPlaced < 750; i++) {
    const gx = -22.0 + tRand() * 21.0;
    const gz = -4.0 + tRand() * 18.0;
    const gy = evaluateAlpineTerrainHeight(gx, gz);
    if (gy > 0.8 && gy < 6.5) {
      const sc = 0.65 + tRand() * 0.85;
      dummy.position.set(gx, gy - 0.03, gz);
      dummy.rotation.set(0, tRand() * Math.PI * 2, (tRand() - 0.5) * 0.25);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      instGrass.setMatrixAt(gPlaced, dummy.matrix);
      tmpColor.setHSL(0.22 + (tRand() - 0.5) * 0.05, 0.48, 0.24 + tRand() * 0.14);
      instGrass.setColorAt(gPlaced, tmpColor);
      gPlaced++;
    }
  }
  instGrass.count = gPlaced;
  instGrass.instanceMatrix.needsUpdate = true;
  if (instGrass.instanceColor) instGrass.instanceColor.needsUpdate = true;
  groupWorld.add(instGrass);

  // --------------------------------------------------------------------------
  // DETAILED 3D COUNTERWEIGHT TREBUCHET (Medieval Timber & Forged Iron PBR)
  // --------------------------------------------------------------------------
  const trebuchetRoot = new THREE.Group();
  const trebGroundY = evaluateAlpineTerrainHeight(-9.5, 3.2);
  trebuchetRoot.position.set(-9.5, trebGroundY, 3.2);
  trebuchetRoot.rotation.y = -0.22; // Aimed squarely across the alpine lake!
  groupWorld.add(trebuchetRoot);

  const oakPBR = new THREE.MeshPhysicalMaterial({
    map: pbr.wood.map,
    normalMap: pbr.wood.normalMap,
    roughnessMap: pbr.wood.roughnessMap,
    roughness: 0.72,
    metalness: 0.02,
    clearcoat: 0.16,
    clearcoatRoughness: 0.55
  });
  const ironPBR = new THREE.MeshStandardMaterial({
    color: 0x2a2f37,
    normalMap: pbr.metal.normalMap,
    roughnessMap: pbr.metal.roughnessMap,
    metalness: 0.88,
    roughness: 0.38
  });

  function addTimberBeam(parent, x0, y0, z0, x1, y1, z1, thickX, thickZ, mat = oakPBR) {
    const start = new THREE.Vector3(x0, y0, z0);
    const end = new THREE.Vector3(x1, y1, z1);
    const len = start.distanceTo(end);
    const geo = new THREE.BoxGeometry(thickX, len, thickZ);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(start).add(end).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  // Base longitudinal & cross sills + A-frame towers on Z = -0.85 and Z = +0.85
  [-0.85, 0.85].forEach((zSide) => {
    addTimberBeam(trebuchetRoot, -2.8, 0.14, zSide, 2.4, 0.14, zSide, 0.24, 0.24);
    addTimberBeam(trebuchetRoot, -1.65, 0.14, zSide, 0.0, 3.35, zSide * 0.82, 0.22, 0.22);
    addTimberBeam(trebuchetRoot, 1.55, 0.14, zSide, 0.0, 3.35, zSide * 0.82, 0.22, 0.22);
    addTimberBeam(trebuchetRoot, 0.0, 0.14, zSide, 0.0, 3.45, zSide * 0.82, 0.20, 0.20);
    addTimberBeam(trebuchetRoot, -1.0, 1.35, zSide * 0.92, 0.95, 1.35, zSide * 0.92, 0.16, 0.16);
  });
  [-2.4, -0.8, 0.8, 2.1].forEach((xTie) => {
    addTimberBeam(trebuchetRoot, xTie, 0.12, -0.95, xTie, 0.12, 0.95, 0.18, 0.18);
  });
  // Main Iron Axle at (0, 3.32, 0)
  const axleMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.95, 16), ironPBR);
  axleMesh.rotation.x = Math.PI * 0.5;
  axleMesh.position.set(0, 3.32, 0);
  axleMesh.castShadow = true;
  trebuchetRoot.add(axleMesh);

  // Rotating Throwing Arm + Hinged Plumb Counterweight Basket
  const trebBeamPivot = new THREE.Group();
  trebBeamPivot.position.set(0, 3.32, 0);
  trebuchetRoot.add(trebBeamPivot);

  // Tapered main beam from x = -4.2 (throwing tip) to x = +1.35 (short counterweight end)
  const mainArmGeo = new THREE.CylinderGeometry(0.09, 0.19, 5.65, 12);
  mainArmGeo.rotateZ(-Math.PI * 0.5);
  mainArmGeo.translate(-1.42, 0, 0);
  const mainArmMesh = new THREE.Mesh(mainArmGeo, oakPBR);
  mainArmMesh.castShadow = true;
  mainArmMesh.receiveShadow = true;
  trebBeamPivot.add(mainArmMesh);

  const cwHingeGroup = new THREE.Group();
  cwHingeGroup.position.set(1.32, 0, 0);
  trebBeamPivot.add(cwHingeGroup);

  addTimberBeam(cwHingeGroup, 0, 0, -0.35, 0, -1.05, -0.35, 0.09, 0.09, ironPBR);
  addTimberBeam(cwHingeGroup, 0, 0, 0.35, 0, -1.05, 0.35, 0.09, 0.09, ironPBR);
  const cwBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.92), oakPBR);
  cwBox.position.set(0, -1.35, 0);
  cwBox.castShadow = true;
  cwBox.receiveShadow = true;
  cwHingeGroup.add(cwBox);
  [-1.02, -1.65].forEach((by) => {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(1.01, 0.09, 0.98), ironPBR);
    strap.position.set(0, by, 0);
    strap.castShadow = true;
    cwHingeGroup.add(strap);
  });

  // Dynamic Projectiles, Trajectory Ribbon & Water Splash Droplets Pool
  const projPool = Array.from({ length: 8 }, () => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 1), boulderMat);
    m.castShadow = true;
    m.visible = false;
    groupWorld.add(m);
    return m;
  });

  const sphereMatGold = new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    metalness: 0.92,
    roughness: 0.14,
    clearcoat: 0.8
  });
  const sphereMatCyan = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    metalness: 0.75,
    roughness: 0.16,
    clearcoat: 0.9
  });
  const rigidSpherePool = Array.from({ length: 12 }, (_, idx) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.48, 24, 24), idx % 2 === 0 ? sphereMatGold : sphereMatCyan);
    m.castShadow = true;
    m.visible = false;
    groupWorld.add(m);
    return m;
  });

  const splashMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.08,
    transmission: 0.75,
    ior: 1.333
  });
  const splashPool = Array.from({ length: 36 }, () => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), splashMat);
    m.visible = false;
    groupWorld.add(m);
    return m;
  });

  const projTrailGeo = new THREE.BufferGeometry();
  const projTrailPositions = new Float32Array(48 * 3);
  projTrailGeo.setAttribute("position", new THREE.BufferAttribute(projTrailPositions, 3));
  const projTrailLine = new THREE.Line(
    projTrailGeo,
    new THREE.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.85 })
  );
  projTrailLine.frustumCulled = false;
  groupWorld.add(projTrailLine);

  // --------------------------------------------------------------------------
  // HERO FOREGROUND MOSSY BIOMECHANICAL ARM & 5-FINGER HAND (3D FABRIK)
  // --------------------------------------------------------------------------
  pbr.metal.normalMap.repeat.set(5, 5);
  pbr.metal.roughnessMap.repeat.set(5, 5);

  const bioArmRoot = new THREE.Group();
  const armBaseTerrainY = evaluateAlpineTerrainHeight(-13.2, 9.4);
  const armAnchorY = armBaseTerrainY + 1.05;
  bioArmRoot.position.set(-13.2, armAnchorY, 9.4);
  groupWorld.add(bioArmRoot);

  // Sculpted Basalt & Brushed-Titanium Observation Plinth anchoring the FABRIK Shoulder
  const armPlinthBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 1.35, 16), boulderMat);
  armPlinthBase.position.set(0, -0.55, 0);
  armPlinthBase.castShadow = true;
  armPlinthBase.receiveShadow = true;
  bioArmRoot.add(armPlinthBase);

  const armPlinthCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.78, 0.26, 24),
    new THREE.MeshPhysicalMaterial({ color: 0x94a3b8, metalness: 0.88, roughness: 0.22, clearcoat: 0.6 })
  );
  armPlinthCollar.position.set(0, 0.02, 0);
  armPlinthCollar.castShadow = true;
  bioArmRoot.add(armPlinthCollar);

  const titaniumArmorMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbd5e1,
    normalMap: pbr.metal.normalMap,
    roughnessMap: pbr.metal.roughnessMap,
    metalness: 0.86,
    roughness: 0.24,
    clearcoat: 0.68,
    clearcoatRoughness: 0.16,
    anisotropy: 0.65
  });
  const darkChassisMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    normalMap: pbr.metal.normalMap,
    metalness: 0.78,
    roughness: 0.44
  });
  const crimsonTendonMat = new THREE.MeshPhysicalMaterial({
    color: 0x992626,
    roughness: 0.42,
    metalness: 0.08,
    sheen: 0.85,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color(0xfca5a5)
  });
  const velvetMossMat = new THREE.MeshPhysicalMaterial({
    map: pbr.turf.map,
    normalMap: pbr.turf.normalMap,
    color: 0x5d8726,
    roughness: 0.92,
    sheen: 0.65,
    sheenRoughness: 0.75,
    sheenColor: new THREE.Color(0xbef264)
  });

  function createBiomechanicalSegmentMesh(radiusStart, radiusEnd, hasMoss) {
    const seg = new THREE.Group();
    // Core dark actuator shaft (unit length along +Y, scaled dynamically to link length!)
    const core = new THREE.Mesh(new THREE.CylinderGeometry(radiusEnd * 0.52, radiusStart * 0.52, 1.0, 12), darkChassisMat);
    core.position.y = 0.5;
    core.castShadow = true;
    seg.add(core);

    // Dorsal & Ventral Sculpted Titanium Armor Shells
    const dorsal = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusEnd, radiusStart, 0.82, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      titaniumArmorMat
    );
    dorsal.position.y = 0.5;
    dorsal.castShadow = true;
    dorsal.receiveShadow = true;
    seg.add(dorsal);

    const ventral = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusEnd * 0.88, radiusStart * 0.88, 0.76, 14, 1, false, Math.PI * 0.64, Math.PI * 0.72),
      titaniumArmorMat
    );
    ventral.position.y = 0.5;
    ventral.castShadow = true;
    seg.add(ventral);

    // 4 Synthetic Crimson Muscle Tendon Bundles
    [
      [radiusStart * 0.65, 0.22],
      [-radiusStart * 0.65, 0.22],
      [radiusStart * 0.58, -0.25],
      [-radiusStart * 0.58, -0.25]
    ].forEach(([ox, oz]) => {
      const tMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.92, 8), crimsonTendonMat);
      tMesh.position.set(ox, 0.5, oz);
      tMesh.castShadow = true;
      seg.add(tMesh);
    });

    if (hasMoss) {
      for (let m = 0; m < 5; m++) {
        const patch = new THREE.Mesh(new THREE.SphereGeometry(radiusStart * (0.48 + (m % 2) * 0.16), 10, 8), velvetMossMat);
        patch.scale.set(1.15, 0.55, 0.85);
        patch.position.set((m - 2) * 0.04, 0.24 + m * 0.13, radiusStart * 0.76);
        patch.castShadow = true;
        seg.add(patch);
      }
    }
    return seg;
  }

  const armRadii = [
    [0.44, 0.35, true],
    [0.34, 0.27, false],
    [0.27, 0.21, true],
    [0.20, 0.15, true],
    [0.15, 0.12, false]
  ];
  const bioSegments = armRadii.map(([r0, r1, moss]) => {
    const s = createBiomechanicalSegmentMesh(r0, r1, moss);
    bioArmRoot.add(s);
    return s;
  });
  const bioJointHubs = Array.from({ length: 6 }, (_, i) => {
    const r = Math.max(0.13, 0.42 - i * 0.058);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 1.15, 18), ironPBR);
    hub.rotation.x = Math.PI * 0.5;
    hub.castShadow = true;
    bioArmRoot.add(hub);
    return hub;
  });

  // Articulated 5-Finger Hand attached to tip joint
  const handGroup = new THREE.Group();
  bioArmRoot.add(handGroup);
  const fingerPivots = [];
  for (let f = 0; f < 5; f++) {
    const fp = new THREE.Group();
    const isThumb = f === 0;
    fp.position.set(0, 0, (f - 2) * 0.085);
    if (isThumb) fp.position.set(-0.06, -0.08, 0.22);
    const ph1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.18, 4, 8), titaniumArmorMat);
    ph1.rotation.z = -Math.PI * 0.5;
    ph1.position.x = 0.11;
    ph1.castShadow = true;
    const ph2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.15, 4, 8), titaniumArmorMat);
    ph2.rotation.z = -Math.PI * 0.5;
    ph2.position.x = 0.30;
    ph2.castShadow = true;
    fp.add(ph1, ph2);
    handGroup.add(fp);
    fingerPivots.push(fp);
  }

  // Glowing Crystal IK Target Orb
  const ikOrbMat = new THREE.MeshPhysicalMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.08,
    transmission: 0.82,
    ior: 1.58
  });
  const ikTargetOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 2), ikOrbMat);
  const ikLight = new THREE.PointLight(0xfbbf24, 3.5, 9.0);
  ikTargetOrb.add(ikLight);
  bioArmRoot.add(ikTargetOrb);

  // --------------------------------------------------------------------------
  // 3D FLOCKING BIRDS MURMURATION (96 Boids + Hawks) & CELESTIAL ORRERY IN SKY
  // --------------------------------------------------------------------------
  function buildBirdGeometry(wingspan = 0.65) {
    const geo = new THREE.BufferGeometry();
    const s = wingspan * 0.5;
    const verts = new Float32Array([
      // Left wing
      0, 0, 0.16,   -s, 0.06, -0.04,   0, 0, -0.14,
      // Right wing
      0, 0, 0.16,    0, 0, -0.14,       s, 0.06, -0.04,
      // Tail
      0, 0, -0.12,  -0.08, 0.02, -0.28, 0.08, 0.02, -0.28
    ]);
    geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
  }

  const birdGeo = buildBirdGeometry(0.75);
  const birdMat = new THREE.MeshStandardMaterial({
    color: 0x1e242d,
    roughness: 0.55,
    side: THREE.DoubleSide
  });
  const instBirds = new THREE.InstancedMesh(birdGeo, birdMat, 96);
  instBirds.castShadow = true;
  groupWorld.add(instBirds);

  const hawkGeo = buildBirdGeometry(1.45);
  const hawkMat = new THREE.MeshStandardMaterial({
    color: 0x3b2318,
    roughness: 0.5,
    side: THREE.DoubleSide
  });
  const instHawks = new THREE.InstancedMesh(hawkGeo, hawkMat, 10);
  instHawks.castShadow = true;
  groupWorld.add(instHawks);

  // Celestial Symplectic Armillary Rings & 5 Planets suspended high in Scene 1 Sky
  const skyOrreryGroup = new THREE.Group();
  skyOrreryGroup.position.set(-8.0, 25.5, -28.0);
  skyOrreryGroup.rotation.set(0.32, 0.18, -0.26);
  groupWorld.add(skyOrreryGroup);

  const brassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9a043,
    normalMap: pbr.metal.normalMap,
    metalness: 0.92,
    roughness: 0.22,
    clearcoat: 0.45
  });

  const skyOrrerySun = new THREE.Mesh(
    new THREE.SphereGeometry(0.85, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff5c0 })
  );
  skyOrreryGroup.add(skyOrrerySun);

  const skyOrbitRings = [];
  const skyPlanetMeshes = [];
  state.celestialBodies.forEach((b) => {
    const curve = new THREE.EllipseCurve(0, 0, b.a, b.b, 0, Math.PI * 2, false, 0);
    const pts3 = curve.getPoints(96).map((p) => new THREE.Vector3(p.x, 0, p.y));
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts3, true), 96, 0.038, 6, true);
    const ringMesh = new THREE.Mesh(
      tube,
      new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.42 })
    );
    ringMesh.rotation.x = b.incl;
    skyOrreryGroup.add(ringMesh);
    skyOrbitRings.push(ringMesh);

    const pMat = new THREE.MeshStandardMaterial({
      color: b.col,
      roughness: b.rough,
      metalness: b.metal,
      emissive: b.col,
      emissiveIntensity: 0.35
    });
    const pMesh = new THREE.Mesh(new THREE.SphereGeometry(b.r, 20, 20), pMat);
    if (b.ringed) {
      const sRing = new THREE.Mesh(
        new THREE.RingGeometry(b.r * 1.35, b.r * 2.15, 32),
        new THREE.MeshStandardMaterial({ color: 0xfde68a, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
      );
      sRing.rotation.x = Math.PI * 0.42;
      pMesh.add(sRing);
    }
    skyOrreryGroup.add(pMesh);
    skyPlanetMeshes.push(pMesh);
  });

  // 3D Precipitation (Rain Streaks & Snowflakes)
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(900 * 2 * 3);
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: 0xcbeafe, transparent: true, opacity: 0.52 });
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.visible = false;
  rainLines.frustumCulled = false;
  groupWorld.add(rainLines);

  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(900 * 3);
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({
    size: 0.38,
    map: pbr.glowTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
    depthWrite: false
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.visible = false;
  snowPoints.frustumCulled = false;
  groupWorld.add(snowPoints);

  // ==========================================================================
  // SCENE 2: 3-TIER CROWN-GLASS PRISM & GEOLOGICAL CUTAWAY DIORAMA (groupCosmos)
  // ==========================================================================
  const dioramaSlabW = 13.5;
  const galleryFloorMat = new THREE.MeshStandardMaterial({
    color: 0x0d1524,
    normalMap: pbr.rock.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.62,
    metalness: 0.16
  });
  const cosmosGalleryFloor = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 0.3, 64), galleryFloorMat);
  cosmosGalleryFloor.position.set(0, -5.65, 0);
  cosmosGalleryFloor.receiveShadow = true;
  groupCosmos.add(cosmosGalleryFloor);

  const cosmosPedestal = new THREE.Mesh(new THREE.BoxGeometry(dioramaSlabW + 0.9, 0.45, dioramaSlabW + 0.9), brassMat);
  cosmosPedestal.position.set(0, -5.32, 0);
  cosmosPedestal.receiveShadow = true;
  groupCosmos.add(cosmosPedestal);

  const obsidianMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    normalMap: pbr.metal.normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    metalness: 0.38,
    roughness: 0.16,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08
  });

  // Tier 3 (Top, y = +5.4): Celestial Symplectic Orrery Slab
  const tierTop = new THREE.Group();
  tierTop.position.set(0, 5.4, 0);
  groupCosmos.add(tierTop);

  const topSlab = new THREE.Mesh(new THREE.BoxGeometry(dioramaSlabW, 0.48, dioramaSlabW), obsidianMat);
  topSlab.castShadow = true;
  topSlab.receiveShadow = true;
  tierTop.add(topSlab);

  const topBrassRim = new THREE.Mesh(new THREE.BoxGeometry(dioramaSlabW + 0.18, 0.14, dioramaSlabW + 0.18), brassMat);
  topBrassRim.position.y = 0.12;
  tierTop.add(topBrassRim);

  const dioramaSun = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
  );
  dioramaSun.position.y = 0.72;
  const dioramaSunLight = new THREE.PointLight(0xffd578, 5.0, 18.0);
  dioramaSun.add(dioramaSunLight);
  tierTop.add(dioramaSun);

  const dioramaPlanets = [];
  [1.6, 2.7, 3.85, 5.05, 6.1].forEach((rad, idx) => {
    const torus = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.032, 12, 84), brassMat);
    torus.rotation.x = Math.PI * 0.5;
    torus.position.y = 0.32;
    tierTop.add(torus);

    const b = state.celestialBodies[idx];
    const pMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.24 + idx * 0.04, 24, 24),
      new THREE.MeshPhysicalMaterial({
        color: b.col,
        roughness: b.rough * 0.7,
        metalness: 0.18,
        clearcoat: 0.5
      })
    );
    pMesh.castShadow = true;
    tierTop.add(pMesh);
    dioramaPlanets.push({ mesh: pMesh, rad, speed: 0.85 - idx * 0.13, offset: idx * 1.45 });
  });

  // Tier 2 (Middle, y = +0.2): Transmissive Crown-Glass Slab & Optical Flint-Glass Prism
  const tierMid = new THREE.Group();
  tierMid.position.set(0, 0.2, 0);
  groupCosmos.add(tierMid);

  const crownGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    transmission: 0.92,
    ior: 1.52,
    thickness: 0.95,
    roughness: 0.05,
    metalness: 0.0,
    attenuationColor: new THREE.Color(0xbae6fd),
    attenuationDistance: 6.5,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04
  });
  const midGlassSlab = new THREE.Mesh(new THREE.BoxGeometry(dioramaSlabW, 0.42, dioramaSlabW), crownGlassMat);
  midGlassSlab.receiveShadow = true;
  tierMid.add(midGlassSlab);

  // Optical Flint-Glass Dispersion Prism (Equilateral CylinderGeometry with 3 radial segments)
  const prismMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transmission: 0.97,
    ior: 1.64,
    dispersion: 0.08,
    thickness: 1.8,
    roughness: 0.02,
    clearcoat: 1.0
  });
  const prismGeo = new THREE.CylinderGeometry(1.15, 1.15, 2.6, 3);
  prismGeo.rotateZ(Math.PI * 0.5);
  const opticalPrism = new THREE.Mesh(prismGeo, prismMat);
  opticalPrism.position.set(-2.6, 1.05, 1.2);
  opticalPrism.rotation.y = 0.35;
  opticalPrism.castShadow = true;
  tierMid.add(opticalPrism);

  // Incident White Collimated Ray + 7 Volumetric Spectral Rainbow Beams
  const incidentBeam = addTimberBeam(
    tierMid,
    -6.4, 3.4, 2.2,
    -2.7, 1.1, 1.2,
    0.09, 0.09,
    new THREE.MeshBasicMaterial({ color: 0xfffbeb, transparent: true, opacity: 0.85 })
  );
  void incidentBeam;

  const spectralColors = [0xef4444, 0xf97316, 0xeab308, 0x22c55e, 0x06b6d4, 0x3b82f6, 0x8b5cf6];
  spectralColors.forEach((hex, idx) => {
    const sp = (idx - 3) * 0.38;
    addTimberBeam(
      tierMid,
      -2.4, 1.0, 1.2,
      3.8, -4.6, 1.2 + sp * 1.45,
      0.075, 0.075,
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.68 })
    );
  });

  // 5 Dynamic 3D Wind Streamline Ribbons across Middle Tier
  const windStreamMeshes = [];
  for (let s = -2; s <= 2; s++) {
    const pts = [];
    for (let k = 0; k <= 24; k++) {
      const x = -6.2 + (k / 24) * 12.4;
      pts.push(new THREE.Vector3(x, 0.65 + Math.abs(s) * 0.08, s * 1.35));
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.036, 6, false);
    const m = new THREE.Mesh(
      g,
      new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.2 })
    );
    tierMid.add(m);
    windStreamMeshes.push({ mesh: m, sIdx: s });
  }

  // Tier 1 (Bottom, y = -5.2): 4-Strata Geological Cutaway + Cove Water + Bipedal Robotic Strider
  const tierBot = new THREE.Group();
  tierBot.position.set(0, -5.2, 0);
  groupCosmos.add(tierBot);

  const strataSpecs = [
    { h: 0.55, y: -0.28, col: 0xd7a354 },
    { h: 0.62, y: -0.86, col: 0xc47d48 },
    { h: 0.68, y: -1.51, col: 0x9a5940 },
    { h: 0.78, y: -2.24, col: 0x475569 }
  ];
  strataSpecs.forEach((st) => {
    const sm = new THREE.Mesh(
      new THREE.BoxGeometry(dioramaSlabW, st.h, dioramaSlabW),
      new THREE.MeshStandardMaterial({
        color: st.col,
        normalMap: pbr.rock.normalMap,
        roughnessMap: pbr.rock.roughnessMap,
        roughness: 0.84
      })
    );
    sm.position.y = st.y;
    sm.castShadow = true;
    sm.receiveShadow = true;
    tierBot.add(sm);
  });

  // Recessed Turquoise Cove Water Slab on Right Half of Geological Block
  const coveWater = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.42, 8.8),
    new THREE.MeshPhysicalMaterial({
      color: 0x2dd4bf,
      transmission: 0.88,
      ior: 1.333,
      thickness: 1.4,
      roughness: 0.08,
      normalMap: pbr.rock.normalMap,
      normalScale: new THREE.Vector2(0.18, 0.18),
      attenuationColor: new THREE.Color(0x0d9488),
      attenuationDistance: 2.2
    })
  );
  coveWater.position.set(3.6, 0.05, 0.0);
  tierBot.add(coveWater);

  // Articulated 3D Bipedal Robotic Strider on Tier 1
  const bipedGroup = new THREE.Group();
  bipedGroup.position.set(-2.4, 0.0, 1.8);
  tierBot.add(bipedGroup);

  const bipedPelvis = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.46, 0.92), titaniumArmorMat);
  bipedPelvis.position.y = 2.05;
  bipedPelvis.castShadow = true;
  bipedGroup.add(bipedPelvis);

  function createBipedLegAssembly(zOffset) {
    const hip = new THREE.Group();
    hip.position.set(0, 2.0, zOffset);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.72, 6, 12), titaniumArmorMat);
    thigh.position.y = -0.45;
    thigh.castShadow = true;
    const knee = new THREE.Group();
    knee.position.y = -0.92;
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.72, 6, 12), titaniumArmorMat);
    shin.position.y = -0.45;
    shin.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.28), ironPBR);
    foot.position.set(0.14, -0.92, 0);
    foot.castShadow = true;
    knee.add(shin, foot);
    hip.add(thigh, knee);
    bipedGroup.add(hip);
    return { hip, knee };
  }
  const bipedLegL = createBipedLegAssembly(0.36);
  const bipedLegR = createBipedLegAssembly(-0.36);

  // 4 Brushed-Brass Corner Pillars Connecting All 3 Diorama Tiers
  [
    [-6.6, -6.6],
    [6.6, -6.6],
    [6.6, 6.6],
    [-6.6, 6.6]
  ].forEach(([px, pz]) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 13.2, 12), brassMat);
    rod.position.set(px, -0.8, pz);
    groupCosmos.add(rod);
  });

  // ==========================================================================
  // SCENE 3: 3D VOLUMETRIC LORENZ BUTTERFLY & BASALT INTERFERENCE TANK (groupWaves)
  // ==========================================================================
  const darkBasinRim = new THREE.Mesh(
    new THREE.TorusGeometry(19.2, 0.55, 16, 96),
    brassMat
  );
  darkBasinRim.rotation.x = Math.PI * 0.5;
  darkBasinRim.position.y = -4.15;
  darkBasinRim.receiveShadow = true;
  groupWaves.add(darkBasinRim);

  const lorenzWaterTank = createPhotorealWater({
    width: 38,
    depth: 38,
    segments: 128,
    waterLevel: -4.2,
    riverbedTex: pbr.riverbed.map,
    rockNormalTex: pbr.rock.normalMap,
    reflResolution: 768,
    deepAbsorptionScale: 1.5,
    isDarkTank: true
  });
  lorenzWaterTank.uniforms.uBasinCenter.value.set(0, 0);
  lorenzWaterTank.uniforms.uBasinRadii.value.set(19, 19);
  groupWaves.add(lorenzWaterTank.mesh);

  // Physical Retractable Brushed-Titanium Double-Slit Barrier Plates in Scene 3 Tank
  const doubleSlitGroup = new THREE.Group();
  doubleSlitGroup.position.set(0, -4.2, 0);
  [-11.8, 0.0, 11.8].forEach((bx, idx) => {
    const wBar = idx === 1 ? 4.8 : 9.4;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(wBar, 1.4, 0.28), titaniumArmorMat);
    bar.position.set(bx, 0.35, 0);
    bar.castShadow = true;
    doubleSlitGroup.add(bar);
  });
  doubleSlitGroup.visible = false;
  groupWaves.add(doubleSlitGroup);

  // Lorenz Rotor Group rotated by Quaternion S^3 (state.camQuat)
  const lorenzRotor = new THREE.Group();
  lorenzRotor.position.set(0, 3.2, 0);
  groupWaves.add(lorenzRotor);

  const lorenzPhotonMeshes = [];
  const lorenzScale = 0.26;
  const strandPalette = [0x0284c7, 0x14b8a6, 0xf59e0b, 0xa855f7];
  for (let s = 0; s < state.lorenzStrands.length; s++) {
    const rawPts = state.lorenzStrands[s].pts;
    const curvePts = [];
    // Subsample every 4th RK4 point -> 160 smooth CatmullRom control points per strand
    for (let k = 0; k < rawPts.length; k += 4) {
      const pt = rawPts[k];
      const ux = (pt[0] + pt[1]) * 0.7071 * lorenzScale;
      const uy = (pt[2] - 24.5) * 0.92 * lorenzScale;
      const uz = (pt[0] - pt[1]) * 0.7071 * lorenzScale;
      curvePts.push(new THREE.Vector3(ux, uy, uz));
    }
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const isHero = s % 4 === 0;
    const tubeGeo = new THREE.TubeGeometry(curve, 180, isHero ? 0.034 : 0.018, 5, false);

    // Multi-spectral scientific gradient from Sapphire-Cyan (-X wing) through Teal to Amber-Gold (+X wing)
    const tp = tubeGeo.attributes.position;
    const cols = new Float32Array(tp.count * 3);
    for (let i = 0; i < tp.count; i++) {
      const mix = Math.max(0.0, Math.min(1.0, (tp.getX(i) + 4.8) / 9.6));
      const hMix = Math.max(0.0, Math.min(1.0, (tp.getY(i) + 3.5) / 7.0));
      cols[i * 3]     = 0.06 * (1 - mix) + 0.96 * mix;
      cols[i * 3 + 1] = 0.68 * (1 - mix) + 0.64 * mix * (0.65 + 0.35 * hMix);
      cols[i * 3 + 2] = 0.98 * (1 - mix) + 0.18 * mix + 0.22 * hMix;
    }
    tubeGeo.setAttribute("color", new THREE.BufferAttribute(cols, 3));

    const emissiveHex = strandPalette[s % strandPalette.length];
    const tubeMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      emissive: new THREE.Color(emissiveHex),
      emissiveIntensity: isHero ? 0.66 : 0.34,
      roughness: 0.22,
      metalness: 0.18
    });
    const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    lorenzRotor.add(tubeMesh);

    const photMat = new THREE.MeshBasicMaterial({
      color: s % 3 === 0 ? 0xfde047 : (s % 2 === 0 ? 0x7dd3fc : 0x6ee7b7)
    });
    const phot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), photMat);
    lorenzRotor.add(phot);
    lorenzPhotonMeshes.push({ mesh: phot, rawPts, sparkIdx: state.lorenzStrands[s].sparkIdx });
  }

  // Golden Harmonic Wave Rings & Inclined Cyan Halos around Lorenz Attractor
  for (let r = 0; r < 10; r++) {
    const rad = 4.2 + r * 0.95;
    const gRing = new THREE.Mesh(
      new THREE.TorusGeometry(rad, r % 3 === 0 ? 0.028 : 0.015, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.36 - r * 0.022 })
    );
    gRing.rotation.x = Math.PI * 0.5 - 0.18;
    gRing.position.y = -3.2;
    lorenzRotor.add(gRing);
  }

  // ==========================================================================
  // SCENE 4: PRECISION TWIN DOUBLE PENDULUMS & 3-AXIS GIMBAL STUDIO (groupMechanics)
  // ==========================================================================
  pbr.breadboard.map.repeat.set(7, 4);
  pbr.breadboard.normalMap.repeat.set(7, 4);
  pbr.breadboard.roughnessMap.repeat.set(7, 4);

  const mechStudioFloor = new THREE.Mesh(new THREE.CylinderGeometry(32, 32, 0.3, 64), galleryFloorMat);
  mechStudioFloor.position.set(0, -6.45, 0);
  mechStudioFloor.receiveShadow = true;
  groupMechanics.add(mechStudioFloor);

  const breadboardMat = new THREE.MeshPhysicalMaterial({
    map: pbr.breadboard.map,
    normalMap: pbr.breadboard.normalMap,
    roughnessMap: pbr.breadboard.roughnessMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    metalness: 0.82,
    roughness: 0.32,
    clearcoat: 0.35,
    clearcoatRoughness: 0.24
  });
  const opticalTable = new THREE.Mesh(new THREE.BoxGeometry(28, 0.82, 16), breadboardMat);
  opticalTable.position.set(0, -4.6, 0);
  opticalTable.castShadow = true;
  opticalTable.receiveShadow = true;
  groupMechanics.add(opticalTable);

  const tableRim = new THREE.Mesh(new THREE.BoxGeometry(28.24, 0.18, 16.24), brassMat);
  tableRim.position.set(0, -4.34, 0);
  groupMechanics.add(tableRim);

  [[-12.2, -6.5], [12.2, -6.5], [-12.2, 6.5], [12.2, 6.5]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.5, 20), titaniumArmorMat);
    leg.position.set(lx, -5.65, lz);
    leg.castShadow = true;
    groupMechanics.add(leg);
  });

  // Left Station (x = -5.6): Twin Chaotic Double Pendulums + Etched Degree Protractor Ring
  const dpStation = new THREE.Group();
  dpStation.position.set(-5.6, 0.8, 0);
  groupMechanics.add(dpStation);

  const dpDialRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.45, 0.035, 12, 96),
    new THREE.MeshPhysicalMaterial({ color: 0x64748b, metalness: 0.85, roughness: 0.25 })
  );
  dpDialRing.position.z = -0.55;
  dpStation.add(dpDialRing);

  addTimberBeam(dpStation, -2.2, -5.0, -0.9, 0, 0.4, -0.7, 0.22, 0.22, darkChassisMat);
  addTimberBeam(dpStation, 2.2, -5.0, -0.9, 0, 0.4, -0.7, 0.22, 0.22, darkChassisMat);
  const dpAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 1.4, 16), brassMat);
  dpAxle.rotation.x = Math.PI * 0.5;
  dpAxle.position.z = -0.2;
  dpStation.add(dpAxle);

  function createDoublePendulumRig(colorHex, zPlane) {
    const mat = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      normalMap: pbr.metal.normalMap,
      metalness: 0.82,
      roughness: 0.18,
      clearcoat: 0.75
    });
    const rodLen = 2.25;
    const arm1 = new THREE.Group();
    arm1.position.z = zPlane;
    const link1 = new THREE.Mesh(new THREE.BoxGeometry(0.13, rodLen, 0.08), mat);
    link1.position.y = -rodLen * 0.5;
    link1.castShadow = true;
    const bob1 = new THREE.Mesh(new THREE.SphereGeometry(0.20, 20, 20), brassMat);
    bob1.position.y = -rodLen;
    bob1.castShadow = true;

    const arm2 = new THREE.Group();
    arm2.position.y = -rodLen;
    const link2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, rodLen, 0.07), mat);
    link2.position.y = -rodLen * 0.5;
    link2.castShadow = true;
    const bob2 = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 24, 24),
      new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.85, metalness: 0.5, roughness: 0.2 })
    );
    bob2.position.y = -rodLen;
    bob2.castShadow = true;
    arm2.add(link2, bob2);
    arm1.add(link1, bob1, arm2);
    dpStation.add(arm1);

    const trailGeo = new THREE.BufferGeometry();
    const trailBuf = new Float32Array(140 * 3);
    trailGeo.setAttribute("position", new THREE.BufferAttribute(trailBuf, 3));
    const trailLine = new THREE.Line(
      trailGeo,
      new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.88 })
    );
    trailLine.frustumCulled = false;
    dpStation.add(trailLine);

    return { arm1, arm2, rodLen, trailGeo, trailBuf, zPlane };
  }

  const dpRigA = createDoublePendulumRig(0x38bdf8, 0.22);
  const dpRigB = createDoublePendulumRig(0xfb7185, -0.22);

  // Right Station (x = +5.6): Precision 3-Axis Concentric Gimbal & S^3 Quaternion Rotor
  const gimbalStation = new THREE.Group();
  gimbalStation.position.set(5.6, -0.2, 0);
  groupMechanics.add(gimbalStation);

  const gimbalBase = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.2, 0.45, 32), brassMat);
  gimbalBase.position.y = -3.8;
  gimbalBase.castShadow = true;
  gimbalBase.receiveShadow = true;
  gimbalStation.add(gimbalBase);
  addTimberBeam(gimbalStation, 0, -3.7, 0, 0, -3.1, 0, 0.28, 0.28, brassMat);

  const makeGimbalRingMat = (hex) =>
    new THREE.MeshPhysicalMaterial({
      color: hex,
      normalMap: pbr.metal.normalMap,
      metalness: 0.88,
      roughness: 0.20,
      clearcoat: 0.65
    });

  const gimbalYawGroup = new THREE.Group();
  const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.11, 20, 96), makeGimbalRingMat(0x38bdf8));
  ringOuter.castShadow = true;
  gimbalYawGroup.add(ringOuter);

  const gimbalPitchGroup = new THREE.Group();
  const ringMid = new THREE.Mesh(new THREE.TorusGeometry(2.50, 0.10, 20, 96), makeGimbalRingMat(0xfb7185));
  ringMid.rotation.y = Math.PI * 0.5;
  ringMid.castShadow = true;
  gimbalPitchGroup.add(ringMid);

  const gimbalRollGroup = new THREE.Group();
  const ringInner = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.095, 20, 96), makeGimbalRingMat(0xfbbf24));
  ringInner.castShadow = true;
  gimbalRollGroup.add(ringInner);

  gimbalYawGroup.add(gimbalPitchGroup);
  gimbalPitchGroup.add(gimbalRollGroup);
  gimbalStation.add(gimbalYawGroup);

  // Inner Singularity-Free S^3 Quaternion Attitude Core
  const quatCoreGroup = new THREE.Group();
  const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 24), brassMat);
  quatCoreGroup.add(coreSphere);
  [
    [1, 0, 0, 0xfb7185],
    [0, 1, 0, 0x34d399],
    [0, 0, 1, 0x38bdf8]
  ].forEach(([ax, ay, az, hex]) => {
    addTimberBeam(
      quatCoreGroup,
      0, 0, 0,
      ax * 1.45, ay * 1.45, az * 1.45,
      0.075, 0.075,
      new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 0.65 })
    );
  });
  gimbalStation.add(quatCoreGroup);

  // ==========================================================================
  // DYNAMIC UPDATE & SYNCHRONIZATION PER FRAME
  // ==========================================================================
  const sunVec = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const segStart = new THREE.Vector3();
  const segEnd = new THREE.Vector3();
  const segDir = new THREE.Vector3();

  function updateAtmosphereAndIBL() {
    const mode = state.viewMode;
    groupWorld.visible     = mode === "world";
    groupCosmos.visible    = mode === "cosmos";
    groupWaves.visible     = mode === "waves";
    groupMechanics.visible = mode === "mechanics";

    if (mode !== "world") {
      sky.visible = false;
      sunDisk.visible = false;
      starPoints.visible = false;
      auroraMesh.visible = false;
      scene.environment = studioEnvRT.texture;

      if (mode === "cosmos") {
        const isVellum = state.theme === "vellum";
        scene.background = new THREE.Color(isVellum ? 0xeef3f8 : 0x111927);
        scene.fog.color.setHex(isVellum ? 0xeef3f8 : 0x111927);
        scene.fog.density = 0.004;
        sunLight.position.set(14, 24, 16);
        sunLight.color.setHex(0xfff7ed);
        sunLight.intensity = 2.8;
        hemiLight.intensity = 0.95;
      } else {
        scene.background = new THREE.Color(0x070b13);
        scene.fog.color.setHex(0x070b13);
        scene.fog.density = 0.006;
        sunLight.position.set(10, 22, 14);
        sunLight.color.setHex(0xf8fafc);
        sunLight.intensity = 2.2;
        hemiLight.intensity = 0.55;
      }
      return;
    }

    // Scene 1 (world): Full Preetham Atmospheric Sky (Day/Sunset) or Deep Indigo Starry Night + Dynamic PMREM IBL
    const isDeepNight = state.sunElevationDeg < -3.0;
    sky.visible = !isDeepNight;
    scene.background = isDeepNight ? new THREE.Color(0x060d1d) : null;

    const elevRad = THREE.MathUtils.degToRad(state.sunElevationDeg);
    const azimRad = THREE.MathUtils.degToRad(state.sunAzimuthDeg);
    const phi = Math.PI * 0.5 - elevRad;
    sunVec.setFromSphericalCoords(1.0, phi, azimRad);

    const turbidity = 2.2 + state.precipIntensity * 7.5;
    const rayleigh = state.sunElevationDeg < 14 ? 2.35 : 1.35;
    const mieCoeff = 0.0045 + state.precipIntensity * 0.022;

    const su = sky.material.uniforms;
    su.turbidity.value = turbidity;
    su.rayleigh.value = rayleigh;
    su.mieCoefficient.value = mieCoeff;
    su.mieDirectionalG.value = 0.82;
    su.sunPosition.value.copy(sunVec);

    sunDisk.visible = state.sunElevationDeg > -3.5;
    sunDisk.position.copy(sunVec).multiplyScalar(175.0);

    const dayNorm = Math.max(0.0, Math.min(1.0, (state.sunElevationDeg + 4.0) / 26.0));
    const goldenHour = Math.exp(-Math.pow((state.sunElevationDeg - 9.0) / 14.0, 2));

    sunLight.position.copy(sunVec).multiplyScalar(68.0);
    if (sunLight.position.y < 3.5) sunLight.position.y = 3.5;
    sunLight.color.setHSL(0.078 + 0.042 * dayNorm, 0.88 - 0.52 * dayNorm, 0.58 + 0.34 * dayNorm);
    sunLight.intensity = Math.max(0.35, (0.75 + 4.1 * dayNorm) * (1.0 - state.precipIntensity * 0.38));

    hemiLight.color.setHSL(0.60, 0.55, 0.38 + 0.40 * dayNorm);
    hemiLight.groundColor.setHex(state.temperatureC <= 0.5 ? 0x64748b : 0x3f4c2f);
    hemiLight.intensity = 0.52 + 0.58 * dayNorm;

    const fogCol = new THREE.Color().setHSL(
      0.08 * goldenHour + 0.58 * (1.0 - goldenHour),
      0.42 * goldenHour + 0.24 * (1.0 - goldenHour),
      0.16 + 0.58 * dayNorm
    );
    scene.fog.color.copy(fogCol);
    scene.fog.density = 0.0029 + state.precipIntensity * 0.0068;

    starPoints.visible = state.sunElevationDeg < 18.0;
    starMat.opacity = Math.max(0.0, Math.min(0.88, (16.0 - state.sunElevationDeg) / 18.0));

    const auroraStrength = state.auroraActive ? 1.0 : Math.max(0.0, (-state.sunElevationDeg) / 8.0);
    auroraMesh.visible = auroraStrength > 0.01;
    auroraMat.uniforms.uIntensity.value = auroraStrength;
    auroraMat.uniforms.uTime.value = state.simTime;

    // Rebuild PMREM IBL only when solar elevation / turbidity shifts noticeably (Zero per-frame lag & zero 0x0502!)
    const envKey = `${Math.round(state.sunElevationDeg * 2)}_${Math.round(state.precipIntensity * 10)}_${state.temperatureC <= 0.5 ? 1 : 0}`;
    if (envKey !== lastEnvKey) {
      lastEnvKey = envKey;
      const esu = envSky.material.uniforms;
      esu.turbidity.value = turbidity;
      esu.rayleigh.value = rayleigh;
      esu.mieCoefficient.value = mieCoeff;
      esu.mieDirectionalG.value = 0.82;
      esu.sunPosition.value.copy(sunVec);
      envGroundBounce.material.color.setHex(state.temperatureC <= 0.5 ? 0x94a3b8 : 0x3b482c);

      const prevTone = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      const nextRT = pmremGenerator.fromScene(envScene, 0.04);
      renderer.toneMapping = prevTone;
      if (skyEnvRT) skyEnvRT.dispose();
      skyEnvRT = nextRT;
    }
    scene.environment = skyEnvRT ? skyEnvRT.texture : studioEnvRT.texture;
  }

  function updateSceneGeometryFromState(camera, useComposer) {
    updateAtmosphereAndIBL();

    const isSnow = state.temperatureC <= 0.5;
    const snowTarget = isSnow ? 1.0 : Math.max(0.0, (4.0 - state.temperatureC) / 8.0);
    terrainUniforms.uSnowBlend.value += (snowTarget - terrainUniforms.uSnowBlend.value) * 0.12;
    pineWindUniforms.uTime.value = state.simTime;
    pineWindUniforms.uWindSpeed.value = state.windSpeed;
    pineWindUniforms.uSnowFrost.value = terrainUniforms.uSnowBlend.value;

    if (state.viewMode === "world") {
      // Update Alpine Lake Uniforms & PDE Texture
      const wu = alpineLake.uniforms;
      wu.uTime.value = state.simTime;
      wu.uGravity.value = Math.max(0.25, state.gravity);
      wu.uWindSpeed.value = state.windSpeed;
      wu.uSunDirection.value.copy(sunVec).normalize();
      wu.uSunColor.value.copy(sunLight.color).multiplyScalar(Math.max(0.4, sunLight.intensity * 0.55));
      wu.uFogColor.value.copy(scene.fog.color);
      wu.uFogDensity.value = scene.fog.density;
      wu.uEye.value.copy(camera.position);
      wu.uHasPlanarReflection.value = state.qualityPreset === "performance" ? 0.0 : 1.0;
      wu.uDirectOutputToneMap.value = useComposer ? 0.0 : 1.0;
      wu.uExposure.value = renderer.toneMappingExposure;
      alpineLake.syncWavePDEAndRipples(state);

      // Update Trebuchet Rotation & Plumb Counterweight
      trebBeamPivot.rotation.z = -state.trebuchet.beamAngle;
      cwHingeGroup.rotation.z = state.trebuchet.beamAngle;

      // Projectiles & Trail
      for (let i = 0; i < projPool.length; i++) {
        if (i < state.projectiles.length) {
          const p = state.projectiles[i];
          projPool[i].visible = true;
          projPool[i].position.set(p.x, p.y, p.z);
          projPool[i].rotation.x += 0.12;
          projPool[i].rotation.z -= 0.09;
        } else {
          projPool[i].visible = false;
        }
      }
      if (state.projectiles.length > 0) {
        const tr = state.projectiles[state.projectiles.length - 1].trail;
        projTrailLine.visible = tr.length > 1;
        for (let k = 0; k < 48; k++) {
          const pt = tr[Math.min(k, tr.length - 1)] || [0, -99, 0];
          projTrailPositions[k * 3]     = pt[0];
          projTrailPositions[k * 3 + 1] = pt[1];
          projTrailPositions[k * 3 + 2] = pt[2];
        }
        projTrailGeo.attributes.position.needsUpdate = true;
        projTrailGeo.setDrawRange(0, tr.length);
      } else {
        projTrailLine.visible = false;
      }

      for (let i = 0; i < rigidSpherePool.length; i++) {
        if (i < state.rigidSpheres.length) {
          const s = state.rigidSpheres[i];
          rigidSpherePool[i].visible = true;
          rigidSpherePool[i].position.set(s.x, s.y, s.z);
        } else {
          rigidSpherePool[i].visible = false;
        }
      }

      for (let i = 0; i < splashPool.length; i++) {
        if (i < state.splashes.length) {
          const sp = state.splashes[i];
          splashPool[i].visible = true;
          splashPool[i].position.set(sp.x, sp.y, sp.z);
          const sc = Math.max(0.2, sp.life);
          splashPool[i].scale.setScalar(sc);
        } else {
          splashPool[i].visible = false;
        }
      }

      // Update 5-Joint 3D FABRIK Biomechanical Arm & Articulated Hand
      const jPts = state.fabrik.joints;
      for (let i = 0; i < 5; i++) {
        segStart.set(jPts[i][0], jPts[i][1], jPts[i][2]);
        segEnd.set(jPts[i + 1][0], jPts[i + 1][1], jPts[i + 1][2]);
        const len = segStart.distanceTo(segEnd) || 0.001;
        segDir.copy(segEnd).sub(segStart).divideScalar(len);

        bioSegments[i].position.copy(segStart);
        bioSegments[i].quaternion.setFromUnitVectors(upVec, segDir);
        bioSegments[i].scale.set(1, len, 1);
        bioJointHubs[i].position.copy(segStart);
      }
      const tipPt = jPts[5];
      bioJointHubs[5].position.set(tipPt[0], tipPt[1], tipPt[2]);
      handGroup.position.set(tipPt[0], tipPt[1], tipPt[2]);
      handGroup.quaternion.copy(bioSegments[4].quaternion);
      handGroup.rotateZ(-Math.PI * 0.5);
      for (let f = 0; f < 5; f++) {
        const curl = 0.22 + 0.16 * Math.sin(state.simTime * 2.1 + f * 0.55);
        fingerPivots[f].rotation.z = -curl;
      }
      ikTargetOrb.position.set(state.fabrik.target[0], state.fabrik.target[1], state.fabrik.target[2]);
      ikTargetOrb.rotation.y = state.simTime * 1.4;

      // Update 96 Boids & Hawks in 3D Space above the Lake
      for (let i = 0; i < state.boids.length; i++) {
        const b = state.boids[i];
        const bx = (b.uNow - 0.52) * 58.0 + 4.0;
        const by = (0.72 - b.vNow) * 32.0 + 2.2;
        const bz = -4.0 + Math.sin(b.tParam * Math.PI * 2.0 + i * 0.15) * 9.5 + b.jz * 18.0;
        const flap = 1.0 + 0.32 * Math.sin(state.simTime * 11.0 + b.phase);
        dummy.position.set(bx, Math.max(1.2, by), bz);
        dummy.rotation.set(0.08 * Math.sin(state.simTime * 5 + b.phase), 0.85, Math.sin(state.simTime * 11.0 + b.phase) * 0.35);
        dummy.scale.set(b.sz, b.sz * flap, b.sz);
        dummy.updateMatrix();
        instBirds.setMatrixAt(i, dummy.matrix);
      }
      instBirds.instanceMatrix.needsUpdate = true;

      const nP = Math.min(10, state.predators.length);
      instHawks.count = nP;
      for (let i = 0; i < nP; i++) {
        const pr = state.predators[i];
        const hx = (pr.u - 0.52) * 58.0 + 4.0;
        const hy = (0.72 - pr.v) * 32.0 + 4.0;
        const hz = -2.0 + Math.cos(state.simTime * 0.9 + i * 1.8) * 7.5;
        dummy.position.set(hx, hy, hz);
        dummy.rotation.set(0, Math.atan2(pr.vu, pr.vv), Math.sin(state.simTime * 7.5 + pr.phase) * 0.28);
        dummy.scale.setScalar(1.0);
        dummy.updateMatrix();
        instHawks.setMatrixAt(i, dummy.matrix);
      }
      instHawks.instanceMatrix.needsUpdate = true;

      // Update Sky Celestial Planets & Drift Scale
      for (let i = 0; i < state.celestialBodies.length; i++) {
        const b = state.celestialBodies[i];
        const ds = b.driftScale || 1.0;
        skyOrbitRings[i].scale.setScalar(ds);
        const lx = Math.cos(b.phase) * b.a * ds;
        const lz = Math.sin(b.phase) * b.b * ds;
        const ly = -lz * Math.sin(b.incl);
        skyPlanetMeshes[i].position.set(lx, ly, lz * Math.cos(b.incl));
      }

      // Update 3D Weather Particles
      const activeP = Math.floor(state.precipIntensity * state.weatherParticles.length);
      rainLines.visible = activeP > 0 && !isSnow;
      snowPoints.visible = activeP > 0 && isSnow;
      if (activeP > 0) {
        if (isSnow) {
          for (let i = 0; i < activeP; i++) {
            const pt = state.weatherParticles[i];
            snowPos[i * 3]     = pt.x;
            snowPos[i * 3 + 1] = pt.y;
            snowPos[i * 3 + 2] = pt.z;
          }
          snowGeo.attributes.position.needsUpdate = true;
          snowGeo.setDrawRange(0, activeP);
        } else {
          const windDX = state.windSpeed * 0.045;
          for (let i = 0; i < activeP; i++) {
            const pt = state.weatherParticles[i];
            const i6 = i * 6;
            rainPos[i6]     = pt.x;
            rainPos[i6 + 1] = pt.y;
            rainPos[i6 + 2] = pt.z;
            rainPos[i6 + 3] = pt.x + windDX;
            rainPos[i6 + 4] = pt.y - 1.15;
            rainPos[i6 + 5] = pt.z;
          }
          rainGeo.attributes.position.needsUpdate = true;
          rainGeo.setDrawRange(0, activeP * 2);
        }
      }
    } else if (state.viewMode === "cosmos") {
      // Scene 2: Animate Top Planets, Middle Wind Ribbons & Bottom Bipedal Robot Gait
      dioramaPlanets.forEach((dp, idx) => {
        const ds = state.celestialBodies[idx] ? state.celestialBodies[idx].driftScale || 1.0 : 1.0;
        const ang = state.simTime * dp.speed + dp.offset;
        dp.mesh.position.set(Math.cos(ang) * dp.rad * ds, 0.42, Math.sin(ang) * dp.rad * ds);
      });
      windStreamMeshes.forEach((ws) => {
        ws.mesh.position.z = ws.sIdx * 1.35 + Math.sin(state.simTime * 2.2 + ws.sIdx) * 0.28;
      });
      const gait = state.simTime * 3.0;
      bipedGroup.position.y = Math.abs(Math.sin(gait)) * 0.12;
      bipedLegL.hip.rotation.z = Math.sin(gait) * 0.48;
      bipedLegL.knee.rotation.z = -Math.max(0, Math.cos(gait)) * 0.62;
      bipedLegR.hip.rotation.z = Math.sin(gait + Math.PI) * 0.48;
      bipedLegR.knee.rotation.z = -Math.max(0, Math.cos(gait + Math.PI)) * 0.62;
    } else if (state.viewMode === "waves") {
      // Scene 3: Lorenz Attractor Rotor + Double-Slit Basalt Tank
      doubleSlitGroup.visible = state.doubleSlitEnabled;
      const lw = lorenzWaterTank.uniforms;
      lw.uTime.value = state.simTime;
      lw.uGravity.value = Math.max(0.25, state.gravity);
      lw.uWindSpeed.value = state.windSpeed;
      lw.uSunDirection.value.set(0.35, 0.85, 0.4).normalize();
      lw.uSunColor.value.setHex(0x7dd3fc);
      lw.uSkyZenith.value.setHex(0x050811);
      lw.uSkyHorizon.value.setHex(0x0c192c);
      lw.uFogColor.value.setHex(0x070b13);
      lw.uEye.value.copy(camera.position);
      lw.uHasPlanarReflection.value = state.qualityPreset === "performance" ? 0.0 : 1.0;
      lw.uDirectOutputToneMap.value = useComposer ? 0.0 : 1.0;
      lw.uExposure.value = renderer.toneMappingExposure;
      lorenzWaterTank.syncWavePDEAndRipples(state);

      // Apply Quaternion S^3 attitude + gentle breathing rotation to Lorenz 3D ribbons
      lorenzRotor.quaternion.set(state.camQuat[1], state.camQuat[2], state.camQuat[3], state.camQuat[0]);
      lorenzRotor.rotateY(state.simTime * 0.16);

      for (let s = 0; s < lorenzPhotonMeshes.length; s++) {
        const pm = lorenzPhotonMeshes[s];
        const idx = ((pm.sparkIdx + state.simTime * 42) | 0) % pm.rawPts.length;
        const pt = pm.rawPts[idx];
        pm.mesh.position.set(
          (pt[0] + pt[1]) * 0.7071 * lorenzScale,
          (pt[2] - 24.5) * 0.92 * lorenzScale,
          (pt[0] - pt[1]) * 0.7071 * lorenzScale
        );
      }
    } else if (state.viewMode === "mechanics") {
      // Scene 4: Twin Double Pendulums + 3-Axis Gimbal Lock vs S^3 Quaternion Core
      const updateRig = (rig, pState) => {
        rig.arm1.rotation.z = pState.th1;
        rig.arm2.rotation.z = pState.th2 - pState.th1;
        const tr = pState.trail;
        for (let k = 0; k < 140; k++) {
          const pt = tr[Math.min(k, tr.length - 1)] || [0, -2];
          rig.trailBuf[k * 3]     = pt[0] * rig.rodLen;
          rig.trailBuf[k * 3 + 1] = pt[1] * rig.rodLen;
          rig.trailBuf[k * 3 + 2] = rig.zPlane;
        }
        rig.trailGeo.attributes.position.needsUpdate = true;
        rig.trailGeo.setDrawRange(0, tr.length);
      };
      updateRig(dpRigA, state.pendulumA);
      updateRig(dpRigB, state.pendulumB);

      if (state.eulerGimbalLockDemo) {
        // Pitch = 90 deg locks Outer Yaw and Inner Roll onto the same rotation axis!
        gimbalYawGroup.rotation.set(0, state.eulerDemoYaw, 0);
        gimbalPitchGroup.rotation.set(Math.PI * 0.5, 0, 0);
        gimbalRollGroup.rotation.set(0, 0, state.eulerDemoRoll);
      } else {
        gimbalYawGroup.rotation.set(0, state.simTime * 0.65, 0);
        gimbalPitchGroup.rotation.set(Math.sin(state.simTime * 0.52) * 0.95, 0, 0);
        gimbalRollGroup.rotation.set(0, 0, state.simTime * 0.92);
      }
      quatCoreGroup.quaternion.set(state.camQuat[1], state.camQuat[2], state.camQuat[3], state.camQuat[0]);
      quatCoreGroup.rotateY(state.simTime * 0.45);
    }
  }

  function renderPlanarReflectionsIfNeeded(camera) {
    if (state.qualityPreset === "performance") return;
    if (state.viewMode === "world") {
      alpineLake.renderPlanarReflection(renderer, scene, camera);
    } else if (state.viewMode === "waves") {
      lorenzWaterTank.renderPlanarReflection(renderer, scene, camera);
    }
  }

  function precompileAllScenes(camera) {
    groupWorld.visible = true;
    groupCosmos.visible = true;
    groupWaves.visible = true;
    groupMechanics.visible = true;
    renderer.compile(scene, camera);
    updateAtmosphereAndIBL();
  }

  return {
    scene,
    sunLight,
    alpineLake,
    lorenzWaterTank,
    bioArmRoot,
    terrainMesh,
    precompileAllScenes,
    updateSceneGeometryFromState,
    renderPlanarReflectionsIfNeeded
  };
}
