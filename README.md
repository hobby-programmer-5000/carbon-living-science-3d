# Carbon — 움직이는 과학 백과사전 & 실사 Three.js 3D 다중물리 월드

> **움직이는 과학 백과사전 & 실사 Three.js 3D 다중물리 월드** — Three.js `r176` WebGL 2.0 다중산란 PBR·평면반사 수면광학·심플렉틱 천체궤도·3D FABRIK 역기구학·로렌츠 카오스·WebAudio 도플러 자립형 시뮬레이터 및 6종 교차 검증 리서치 스위트

[![License](https://img.shields.io/badge/License-Apache_2.0-0D9488.svg)](./LICENSE)
[![Three.js r176 WebGL2](https://img.shields.io/badge/Engine-Three.js_r176_WebGL2_PBR-0284C7.svg)](./index.html)
[![Offline Self-Contained](https://img.shields.io/badge/Runtime-100%25_Offline_Zero_CDN-3730A3.svg)](./app/carbon-science-3d-world.html)
[![Email Privacy](https://img.shields.io/badge/Privacy-noreply.github.com_Enforced-0F172A.svg)](./.githooks/pre-commit)

## 1. 프로젝트 개요 (Overview)

외부 CDN이나 클라우드 API 의존 없이 단일 브라우저 파일(`711.0 KB`)만으로 즉시 구동되는 **실사 수준 Three.js `0.176.0 (r176)` WebGL 2.0 다중물리·수학·운동학 3D 시뮬레이터**와, 1차 학술·기술 원문(고유 검증 URL 61건)을 교차 검증한 **6종의 정적 에디토리얼 리서치·벤치마크 리포트**로 구성된 통합 저장소입니다.

- **실사 PBR 광학·대기·수면·후처리 파이프라인:** Fdez-Agüera(2019) 다중산란 미세면 PBR(`MeshPhysicalMaterial`: `clearcoat`, `sheen`, `anisotropy`, `transmission`, `dispersion`), 타일형 절차적 PBR 텍스처 6종(화강암·초지·참나무·등방성 티타늄·하상 자갈·CNC M6 탭홀 광학 정반), Lengyel 사선 근평면 클리핑 평면반사(`768×768 HalfFloatType`) + Schlick 유전체 프레넬(`IOR 1.333`, `R₀ = 0.02037`) + Pope & Fry(1997) Beer-Lambert 수중 분광 흡수, Jimenez(2016) `GTAOPass` + `UnrealBloomPass` + 실시간 전환형 `AgX` / `Khronos PBR Neutral` / `ACES Filmic` 톤매핑
- **천체·해석역학:** Yoshida(1990) 4차 심플렉틱 케플러 궤도 적분기(`|ΔE/E₀| = 1.58×10⁻⁵` @ 1,200스텝, 오일러 대비 `32,125×` 보존 우위), 평형추 트레뷰셋 라그랑주 탄도학(에너지 전환율 `46.7%`), 쌍둥이 카오스 이중진자
- **다관절 3D 역기구학 & 강체 자세:** 5관절 3D `FABRIK` 전·후방 반복 역기구학(`4회` 반복 `0.00 mm` 수렴, 더블클릭 레이캐스팅 공간 타깃 추적), 단위 사원수 `S³ → SO(3)` 회전 합성 vs 오일러 피치 90° 짐벌락 3축 비교
- **대기 광학·비선형 카오스·생태·파동:** Preetham/Nishita 레일리·미 대기 산란 & `557.7 nm / 427.8 nm` 극광 셰이더, 22스트랜드 3D 발광 로렌츠 나비 어트랙터(`σ=10, ρ=28, β=8/3`), `16×16` 공간 해싱 `Boids` 3D 군집 & 로트카-볼테라 생태계, `64×64` 2D 천수 파동 방정식(영의 이중슬릿 간섭) & `Web Audio API` 도플러 실시간 음향 합성
- **WebGL 2.0 GPU 성능 & 무결성 검증:** `NVIDIA GeForce RTX 2070 Max-Q` 헤드리스 Chrome 실측 기준 통합 알파인 월드(`Ultra GTAO`, 누적 `1,170,502` 삼각형) 평균 `8.17 ms`(`~122 FPS`), 정밀 역학 스튜디오 `2.09 ms`, 물리 스텝 `0.08 ms`, 전 씬 `glError = 0` (`0x0502` 피드백 루프·콘솔 에러 0건)

## 2. 디렉터리 구조 (Repository Layout)

| 경로 | 설명 | 형식 및 검증 상태 |
| :--- | :--- | :--- |
| [`index.html`](./index.html) / [`app/carbon-science-3d-world.html`](./app/carbon-science-3d-world.html) | 실사 Three.js `r176` WebGL 2.0 4씬 다중물리 3D 시뮬레이터 & 자연어 디렉터 | 단일 HTML5 번들 (`711.0 KB`, 오프라인 100%, `glError 0`) |
| [`src/`](./src/) & [`scripts/build-world.mjs`](./scripts/build-world.mjs) | 물리 커널, 절차적 PBR 6종, 수면 유체광학 GLSL, 4대 3D 씬, `esbuild` 번들러 | 모듈형 ES2020 소스 (구문 에러 0건) |
| [`reports/carbon-threejs-hyperrealism-research-report.html`](./reports/carbon-threejs-hyperrealism-research-report.html) | **[신규]** 실사 Three.js 다중산란 PBR·프레넬·비어-람베르트·톤매핑 수리 연구 보고서 | 정적 HTML 리포트 (WCAG AAA `8.75:1`, 무스크립트) |
| [`reports/carbon-photoreal-3d-verification-benchmark.html`](./reports/carbon-photoreal-3d-verification-benchmark.html) | **[신규]** RTX 2070 WebGL 2.0 실사 4대 월드 캡처 및 E2E 벤치마크 검수 보고서 | 정적 HTML 리포트 (WCAG AAA `10.85:1`, 실측 렌더 내장) |
| [`reports/carbon-capstone-factcheck-master-report.html`](./reports/carbon-capstone-factcheck-master-report.html) | 전 과정 팩트체크 총정리(Phase 1–7 버전 정합성) 및 GitHub 비공개 거버넌스 보고서 | 정적 HTML 리포트 (WCAG AAA `7.62:1`, 35건 원문 대조) |
| [`reports/carbon-optimization-research-report.html`](./reports/carbon-optimization-research-report.html) | 실시간 웹 물리·렌더링 엔진 배칭·TypedArray·`InstancedMesh` 최적화 리포트 | 정적 HTML 리포트 (WCAG AAA `7.09:1`, SVG 경계 통과) |
| [`reports/carbon-physics-research-blueprint.html`](./reports/carbon-physics-research-blueprint.html) | 10대 물리·수학·운동학·실사 PBR 광학 아키텍처 마스터 설계서 | 정적 HTML 리포트 (WCAG AAA `8.41:1`, CODATA 2022 준거) |
| [`reports/carbon-verified-master-audit.html`](./reports/carbon-verified-master-audit.html) | 자율 검증 루프 수치 보존성 성적표 및 실행 인계 리포트 | 정적 HTML 리포트 (WCAG AAA `11.26:1`, E2E 검산) |
| [`setup-and-push.sh`](./setup-and-push.sh) | 개인 이메일 비공개 자동 설정, 공동 기여자 커밋 및 GitHub 원격 푸시 스크립트 | Bash 자동화 스크립트 |

## 3. Contributors & Role Division

| 역할 구분 | 기여자 | 담당 영역 |
| :--- | :--- | :--- |
| **Lead Architect & Creative Director** | **HobbyProgrammer5000** ([@hobby-programmer-5000](https://github.com/hobby-programmer-5000)) | 프로젝트 비전·범위 총괄, 다중 검증 워크플로 오케스트레이션, 4대 3D 월드 조형·시각 품질 디렉팅, 비공개 저장소 거버넌스 |
| **Physics, Photoreal 3D & Verification Co-Author** | **Gemini** ([@gemini-code-assist](https://github.com/gemini-code-assist)) | 10대 수리물리·역기구학 커널 및 Three.js `r176` WebGL 2.0 실사 PBR·수면광학·`GTAO` 엔진 구현, `InstancedMesh`·`Float32Array` 최적화, 6종 리포트 팩트체크 및 헤드리스 GPU E2E 검증 |

## 4. 이메일 비공개 원칙 및 로컬 빌드·푸시 실행 (Privacy-First Workflow)

본 저장소는 개인 이메일 노출을 원천 방지하기 위해 `.githooks/pre-commit` 보안 훅과 GitHub 공식 `ID+USERNAME@users.noreply.github.com` 프록시 이메일만 사용합니다.

```bash
# 모듈형 src/ 수정 후 단일 오프라인 HTML 재번들링 시:
node scripts/build-world.mjs

# 비공개 이메일 가드 장착 및 공동 기여자 커밋·푸시 시:
chmod +x setup-and-push.sh
./setup-and-push.sh
```

## 5. 라이선스 (License)

본 프로젝트는 특허권 허여와 기여자 귀속(`NOTICE`)을 명시적으로 보호하는 **[Apache License 2.0](./LICENSE)** 하에 배포됩니다.
