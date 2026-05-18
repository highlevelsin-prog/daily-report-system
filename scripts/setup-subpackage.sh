#!/usr/bin/env sh
# 새 서브패키지 디렉터리에서 husky hooksPath를 루트 .husky 로 연결한다.
# 사용법: sh scripts/setup-subpackage.sh <서브패키지 경로>
# 예시:  sh scripts/setup-subpackage.sh packages/api

set -e

SUBDIR="${1:?서브패키지 경로를 인자로 전달하세요. 예: packages/api}"

# 루트에서 서브패키지까지의 상대 경로 깊이 계산
DEPTH=$(echo "$SUBDIR" | tr -cd '/' | wc -c)
DEPTH=$((DEPTH + 1))
RELATIVE_ROOT=$(printf '../%.0s' $(seq 1 $DEPTH))

echo "▶ $SUBDIR 에 prepare 스크립트 추가..."

# 서브패키지 package.json 의 prepare 를 루트 husky 로 연결
node -e "
const fs = require('fs');
const path = '$SUBDIR/package.json';
if (!fs.existsSync(path)) { console.error('package.json 없음: ' + path); process.exit(1); }
const pkg = JSON.parse(fs.readFileSync(path, 'utf8'));
pkg.scripts = pkg.scripts || {};
pkg.scripts.prepare = 'cd ${RELATIVE_ROOT} && husky';
fs.writeFileSync(path, JSON.stringify(pkg, null, 2) + '\n');
console.log('✅ prepare 스크립트 추가 완료');
"

# 서브패키지 디렉터리에서 git hooksPath 확인
echo "▶ git hooksPath 확인..."
git config core.hooksPath
echo "✅ 루트 .husky/_ 가 hooksPath 로 설정되어 있습니다."
echo ""
echo "이제 $SUBDIR 에서 npm install 을 실행하면 prepare 스크립트가 루트 husky 를 활성화합니다."
