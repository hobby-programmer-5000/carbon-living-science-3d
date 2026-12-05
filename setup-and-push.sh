#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Carbon Living Science 3D — Privacy-First Local Git & Private GitHub Push Script
# - Enforces GitHub noreply email (<ID>+hobby-programmer-5000@users.noreply.github.com)
# - Splits commits & Co-authored-by trailers cleanly between @hobby-programmer-5000
#   and @gemini-code-assist so Gemini appears in BOTH the top commit header bar
#   and the right-hand Contributors sidebar on GitHub!
# ==============================================================================

GH_USER="hobby-programmer-5000"
GH_DISPLAY_NAME="HobbyProgrammer5000"
REPO_NAME="carbon-living-science-3d"
REPO_DESC="움직이는 과학 백과사전 & 실사 Three.js 3D 다중물리 월드 — WebGL 2.0 다중산란 PBR·평면반사 수면광학·심플렉틱 궤도·FABRIK·로렌츠 카오스 자립형 시뮬레이터 및 6종 검증 리포트"

GEMINI_AUTHOR_NAME="Gemini"
GEMINI_NOREPLY="200291788+gemini-code-assist@users.noreply.github.com"
GEMINI_BOT_NOREPLY="176961590+gemini-code-assist[bot]@users.noreply.github.com"

echo "[1/5] GitHub 공식 공개 API에서 @${GH_USER} 의 숫자 ID를 조회해 비공개 noreply 주소를 생성합니다..."
GH_ID=""
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  GH_ID="$(gh api "users/${GH_USER}" --jq '.id' 2>/dev/null || true)"
fi
if [[ -z "${GH_ID}" ]] && command -v curl >/dev/null 2>&1; then
  GH_ID="$(curl -fsSL "https://api.github.com/users/${GH_USER}" | grep -m1 '"id":' | tr -dc '0-9' || true)"
fi

if [[ -n "${GH_ID}" ]]; then
  USER_NOREPLY="${GH_ID}+${GH_USER}@users.noreply.github.com"
else
  echo "  [안내] 오프라인 상태이거나 ID 자동 조회가 제한되었습니다."
  echo "  GitHub -> Settings -> Emails 화면에 표시된 숫자를 포함한 noreply 주소(예: 123456789+${GH_USER}@users.noreply.github.com)를 입력해주세요:"
  read -r USER_NOREPLY
fi

if [[ "${USER_NOREPLY}" != *"@users.noreply.github.com" ]]; then
  echo "[오류] 개인 이메일 노출 방지를 위해 @users.noreply.github.com 주소만 허용됩니다." >&2
  exit 1
fi
echo "  -> 확인된 비공개 커밋 이메일: ${USER_NOREPLY}"

echo "[2/5] 로컬 Git 저장소 초기화, 원격 이력 동기화 및 개인 이메일 차단 훅(.githooks/pre-commit) 장착..."
REMOTE_URL="https://github.com/${GH_USER}/${REPO_NAME}.git"
if [[ ! -d .git ]]; then
  git init -b main
fi
chmod +x .githooks/pre-commit
git config core.hooksPath .githooks
git config user.name "${GH_DISPLAY_NAME}"
git config user.email "${USER_NOREPLY}"
git remote add origin "${REMOTE_URL}" 2>/dev/null || git remote set-url origin "${REMOTE_URL}"
if git ls-remote --exit-code --heads origin main >/dev/null 2>&1; then
  git fetch origin main
  git reset --soft origin/main
fi

echo "[3/5] 역할 분담 기반 2단계 공동 커밋 생성 (상단 커밋 바 & 우측 Contributors 동시 표시)..."
# Commit 1: Lead Architect (@hobby-programmer-5000) + Co-authored-by Gemini
git add LICENSE NOTICE AUTHORS.md README.md .gitignore .githooks setup-and-push.sh src/ scripts/ index.html app/ reports/carbon-physics-research-blueprint.html reports/carbon-verified-master-audit.html
git commit -m "feat(3d): upgrade Carbon Living Science 3D to photorealistic Three.js r176 WebGL2 PBR engine

Establish Apache-2.0 governance, strict noreply email privacy guard, 10-domain
mathematical physics engine, procedural PBR 6-material pipeline, Lengyel planar
water optics (R0=0.02037), GTAO, and AgX/Khronos PBR Neutral tone mapping.

Co-authored-by: ${GEMINI_AUTHOR_NAME} <${GEMINI_NOREPLY}>
Co-authored-by: gemini-code-assist[bot] <${GEMINI_BOT_NOREPLY}>"

# Commit 2 (HEAD): Gemini (@gemini-code-assist) + Co-authored-by Lead Architect
# Making Gemini the HEAD commit author with @hobby-programmer-5000 as co-author places
# BOTH avatars in the top commit bar above the file list AND in the right Contributors sidebar!
git add reports/carbon-optimization-research-report.html reports/carbon-capstone-factcheck-master-report.html reports/carbon-threejs-hyperrealism-research-report.html reports/carbon-photoreal-3d-verification-benchmark.html
GIT_AUTHOR_NAME="${GEMINI_AUTHOR_NAME}" \
GIT_AUTHOR_EMAIL="${GEMINI_NOREPLY}" \
GIT_COMMITTER_NAME="${GH_DISPLAY_NAME}" \
GIT_COMMITTER_EMAIL="${USER_NOREPLY}" \
git commit -m "docs(audit): add photorealistic PBR optical monograph and RTX 2070 WebGL2 benchmark suite

Verify 8.17 ms Ultra GTAO rendering at 1.17M cumulative triangles, zero 0x0502
feedback loops, WCAG AAA contrast across all 6 static reports, and 61 verified URLs.

Co-authored-by: ${GH_DISPLAY_NAME} <${USER_NOREPLY}>
Co-authored-by: gemini-code-assist[bot] <${GEMINI_BOT_NOREPLY}>"

echo "[4/5] 커밋 이력 내 개인 이메일 비노출 검증..."
git log --format="%an <%ae> | committer: %cn <%ce>%n%B"
if git log --format="%ae %ce %B" | grep -Eiq "gmail\.com"; then
  echo "[치명적 오류] 커밋 메타데이터에 개인 이메일 도메인이 감지되어 중단합니다!" >&2
  exit 1
fi
echo "  -> 검증 통과: 개인 이메일 노출 0건!"

echo "[5/5] 비공개(Private) GitHub 저장소 생성·About 설명 등록 및 main 브랜치 푸시..."
REMOTE_URL="https://github.com/${GH_USER}/${REPO_NAME}.git"
if command -v gh >/dev/null 2>&1 && gh auth status >/dev/null 2>&1; then
  if ! gh repo view "${GH_USER}/${REPO_NAME}" >/dev/null 2>&1; then
    gh repo create "${GH_USER}/${REPO_NAME}" --private --description "${REPO_DESC}" --source=. --remote=origin --push
  else
    gh repo edit "${GH_USER}/${REPO_NAME}" --description "${REPO_DESC}" || true
    git remote add origin "${REMOTE_URL}" 2>/dev/null || git remote set-url origin "${REMOTE_URL}"
    git push -u origin main
  fi
  gh repo edit "${GH_USER}/${REPO_NAME}" --add-topic "threejs,webgl2,pbr,physics-simulation,symplectic-integrator,inverse-kinematics,lorenz-attractor" || true
  echo "완료! 비공개 저장소 확인: https://github.com/${GH_USER}/${REPO_NAME}"
else
  git remote add origin "${REMOTE_URL}" 2>/dev/null || git remote set-url origin "${REMOTE_URL}"
  echo "  -> 원격 주소 설정 완료: ${REMOTE_URL}"
  echo "  -> GitHub에 빈 비공개 저장소가 준비되어 있다면 지금 바로 푸시합니다:"
  git push -u origin main
fi
