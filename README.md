# Carbon — 움직이는 과학 백과사전 & 실시간 3D 다중물리 월드

> **움직이는 과학 백과사전 & 실시간 3D 다중물리 월드** — 심플렉틱 천체궤도·역기구학·로렌츠 카오스·WebAudio 도플러 자립형 시뮬레이터 및 교차 검증 리서치 스위트

[![License](https://img.shields.io/badge/License-Apache_2.0-0D9488.svg)](./LICENSE)
[![Offline Self-Contained](https://img.shields.io/badge/Runtime-100%25_Offline_Zero_CDN-3730A3.svg)](./index.html)
[![Email Privacy](https://img.shields.io/badge/Privacy-noreply.github.com_Enforced-0F172A.svg)](./.githooks/pre-commit)

## 1. 프로젝트 개요 (Overview)

외부 CDN이나 클라우드 API 의존 없이 단일 브라우저 파일만으로 구동되는 **결정론적 다중물리·수학·운동학 시뮬레이터**와, 1차 학술·기술 문헌 23건을 교차 검증한 **4종의 정적 에디토리얼 리서치 리포트**로 구성된 통합 저장소입니다.

- **천체·해석역학:** Yoshida(1990) 4차 심플렉틱 케플러 궤도 적분기(`|ΔE/E₀| = 5.89×10⁻⁶`), 평형추 트레뷰셋 라그랑주 탄도학(에너지 전환율 `46.7%`), 쌍둥이 카오스 이중진자
- **다관절 역기구학 & 강체 자세:** 5관절 `FABRIK` 전·후방 반복 역기구학(`4회` 반복 `0.00 mm` 수렴), 단위 사원수 `S³ → SO(3)` 회전 합성 vs 오일러 피치 90° 짐벌락 비교
- **대기 광학·비선형 카오스·생태·파동:** 레일리 대기 산란(`I ∝ λ⁻⁴`), 22스트랜드 로렌츠 나비 어트랙터(`σ=10, ρ=28, β=8/3`), `16×16` 공간 해싱 `Boids` 군집 & 로트카-볼테라 생태계, 2D 천수 파동 방정식 & `Web Audio API` 도플러 실시간 음향 합성
- **6계층 렌더링·메모리 최적화:** `{ alpha: false }` 불투명 컨텍스트, 더티 플래그 오프스크린 레이어 캐싱, 광원 스프라이트 아틀라스(`프레임당 그라디언트 할당 0건`), 24버킷 폴리라인 배칭(`드로우 콜 1,984 → 35회, −98.2%`), 연속형 `Float32Array(16384)` 패킹, Glenn Fiedler 고정 `Δt` 시간 누적기

## 2. 디렉터리 구조 (Repository Layout)

| 경로 | 설명 | 형식 및 검증 상태 |
| :--- | :--- | :--- |
| [`index.html`](./index.html) / [`app/carbon-science-3d-world.html`](./app/carbon-science-3d-world.html) | 실시간 일러스트 4씬 다중물리 시뮬레이터 & 자연어 월드 디렉터 | 자립형 HTML5 앱 (오프라인 100%, 에러 0건) |
| [`reports/carbon-capstone-factcheck-master-report.html`](./reports/carbon-capstone-factcheck-master-report.html) | 전 과정 팩트체크 총정리 및 GitHub 비공개 거버넌스 보고서 | 정적 HTML 리포트 (WCAG AAA, 무스크립트) |
| [`reports/carbon-optimization-research-report.html`](./reports/carbon-optimization-research-report.html) | 실시간 웹 물리·일러스트 엔진 6대 최적화 교차 검증 리포트 | 정적 HTML 리포트 (렌더 최대 6.44× 가속 실증) |
| [`reports/carbon-physics-research-blueprint.html`](./reports/carbon-physics-research-blueprint.html) | 60개 후보 선별 및 10대 물리·수학·운동학 아키텍처 설계서 | 정적 HTML 리포트 (NIST CODATA 2022 준거) |
| [`reports/carbon-verified-master-audit.html`](./reports/carbon-verified-master-audit.html) | 초기 6단계 자율 루프 수치·시각 재판독 감사 성적표 | 정적 HTML 리포트 (E2E 보존성 검산) |
| [`setup-and-push.sh`](./setup-and-push.sh) | 개인 이메일 비공개 자동 설정, 공동 기여자 커밋 및 GitHub 원격 푸시 스크립트 | Bash 자동화 스크립트 |

## 3. Contributors & Role Division

| 역할 구분 | 기여자 | 담당 영역 |
| :--- | :--- | :--- |
| **Lead Architect & Creative Director** | **HobbyProgrammer5000** ([@hobby-programmer-5000](https://github.com/hobby-programmer-5000)) | 프로젝트 비전·범위 총괄, 다중 검증 워크플로 오케스트레이션, 3대 일러스트 아트워크 큐레이션 및 시각 품질 디렉팅, 비공개 저장소 거버넌스 |
| **Physics, Optimization & Verification Co-Author** | **Gemini** ([@gemini-code-assist](https://github.com/gemini-code-assist)) | 10대 수리물리·역기구학 커널 및 일러스트 렌더러 구현, 6계층 오프스크린·배칭 최적화, 정량 팩트체크 및 자동 검증 테스트 스위트 구축 |

## 4. 이메일 비공개 원칙 및 로컬 푸시 실행 (Privacy-First Git Workflow)

본 저장소는 개인 이메일 노출을 원천 방지하기 위해 `.githooks/pre-commit` 보안 훅과 GitHub 공식 `ID+USERNAME@users.noreply.github.com` 프록시 이메일만 사용합니다.

```bash
chmod +x setup-and-push.sh
./setup-and-push.sh
```

## 5. 라이선스 (License)

본 프로젝트는 특허권 허여와 기여자 귀속(`NOTICE`)을 명시적으로 보호하는 **[Apache License 2.0](./LICENSE)** 하에 배포됩니다.
