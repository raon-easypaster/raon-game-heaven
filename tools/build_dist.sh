#!/bin/zsh
# 라온 게임 천국 배포 파일 만들기: 맥 zip + 윈도우 zip (기본 언어 한국어)
#        + 자동 업데이트 묶음(RaonGameHeaven-update.rgu) + SHA256SUMS.txt(+ 서명 .sig)
# 사용: zsh tools/build_dist.sh <게임 원본 폴더> <출력 폴더>
#   맨 먼저 자동 점검(tests/run.js)을 돌리고, 하나라도 실패하면 파일을 만들지 않음 (급할 때만 SKIP_TESTS=1)
set -e
T="$(cd "$(dirname "$0")" && pwd)"
SRC="$1"; OUT="$2"
[ -n "$SRC" ] && [ -n "$OUT" ] || { echo "사용: zsh tools/build_dist.sh <게임 원본 폴더> <출력 폴더>"; exit 1; }
SRC="$(cd "$SRC" && pwd)"
REPO="$(cd "$T/.." && pwd)"
node "$T/signing-key.js" check   # 서명 열쇠가 없거나 짝이 안 맞으면 여기서 멈춤
if [ "$SKIP_TESTS" != "1" ]; then
  echo "▶ 자동 점검 (tests/run.js)…"
  (cd "$SRC" && RAON_TOOLS_DIR="$T" node tests/run.js) || { echo "✗ 점검이 실패해서 배포 파일을 만들지 않았어요"; exit 1; }
fi
WORK="$(mktemp -d)"
mkdir -p "$OUT"; OUT="$(cd "$OUT" && pwd)"
VER="$(node -p "require('$SRC/package.json').version")"

guide() {   # 사용법.md → 배포용 (우리 교회 고정 주소·설명서 폴더 이야기 빼기)
  python3 - "$SRC/사용법.md" "$1" <<'EOF'
import re, sys
s = open(sys.argv[1], encoding="utf-8").read()
s = re.sub(r"\n### 📌 고정 주소.*?(?=\n## )", "\n", s, flags=re.S)
s = re.sub(r"\n> 그림이 들어간 자세한 설명서:[^\n]*\n", "\n", s)
s = s.replace("(아래는 임시 주소 기준. 고정 주소는 아래 ‘📌 고정 주소’ 참고) ", "")
s = s.replace("바탕화면의 **라온 게임 천국** 앱", "폴더 안의 **라온 게임 천국** 앱")
assert "fixed_tunnel" not in s, "고정 주소 이야기가 남았어요"
open(sys.argv[2], "w", encoding="utf-8").write(s)
EOF
}

program() {   # 프로그램 부분 (자동 업데이트 묶음에 드는 것과 같음). 퀴즈는 기본 퀴즈(이름에 - 가 든 것)만
  local D="$1"
  mkdir -p "$D/quizzes"
  rsync -a --exclude '.DS_Store' "$SRC/public" "$SRC/lib" "$SRC/node_modules" "$D/"
  find "$SRC/quizzes" -maxdepth 1 -name '*-*.json' -exec cp {} "$D/quizzes/" \;
  cp "$SRC/server.js" "$SRC/package.json" "$SRC/package-lock.json" "$D/"
}
copy_core() {   # 게임 본체
  local D="$1"
  mkdir -p "$D/data"
  program "$D"
}

# ── 맥 ──
M="$WORK/mac/라온게임천국"; mkdir -p "$M"
copy_core "$M"
guide "$M/사용법.md"
cp "$T/README-mac.txt" "$M/처음_읽어주세요.txt"
cp "$T/start.command" "$M/시작.command"; chmod +x "$M/시작.command"
cp "$T/app.applescript" "$M/앱_원본.applescript"
osacompile -o "$M/라온 게임 천국.app" "$T/app.applescript"
IC="$WORK/icon.iconset"; mkdir -p "$IC"
for s in 16 32 128 256 512; do
  sips -z $s $s "$T/icon.png" --out "$IC/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) "$T/icon.png" --out "$IC/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$IC" -o "$M/라온 게임 천국.app/Contents/Resources/applet.icns"
codesign --force --deep -s - "$M/라온 게임 천국.app"
rm -f "$OUT/RaonGameHeaven-mac.zip"
(cd "$WORK/mac" && ditto -c -k --sequesterRsrc --keepParent "라온게임천국" "$OUT/RaonGameHeaven-mac.zip")

# ── 윈도우 (파일 이름은 영어만: 윈도우 압축 풀기에서 한글 이름이 깨질 수 있음) ──
W="$WORK/win/RaonGameHeaven"; mkdir -p "$W"
copy_core "$W"
guide "$W/Guide-Korean.md"
python3 - "$T/README-win.txt" "$W/README.txt" <<'EOF'
import sys
s = open(sys.argv[1], encoding="utf-8").read().replace("\r\n", "\n").replace("\n", "\r\n")
open(sys.argv[2], "w", encoding="utf-8-sig", newline="").write(s)
EOF
python3 - "$T/Start.bat" "$W/Start.bat" <<'EOF'
import sys
s = open(sys.argv[1], encoding="utf-8").read().replace("\r\n", "\n").replace("\n", "\r\n")
open(sys.argv[2], "w", encoding="utf-8", newline="").write(s)
EOF
cp "$T/icon.png" "$W/icon.png"
rm -f "$OUT/RaonGameHeaven-windows.zip"
(cd "$WORK/win" && zip -qr -X "$OUT/RaonGameHeaven-windows.zip" RaonGameHeaven -x '*.DS_Store')

# ── 자동 업데이트 묶음 + 확인값 + 서명 ──
U="$WORK/update"; mkdir -p "$U"
program "$U"
rm -f "$OUT/RaonGameHeaven-update.rgu" "$OUT/SHA256SUMS.txt" "$OUT/SHA256SUMS.txt.sig"
node -e "require('fs').writeFileSync(process.argv[2], require(process.argv[1]).pack(process.argv[3]))" "$REPO/lib/updater.js" "$OUT/RaonGameHeaven-update.rgu" "$U"
(cd "$OUT" && shasum -a 256 RaonGameHeaven-mac.zip RaonGameHeaven-windows.zip RaonGameHeaven-update.rgu > SHA256SUMS.txt)
node "$T/signing-key.js" sign "$OUT/SHA256SUMS.txt"
node "$T/signing-key.js" verify "$OUT/SHA256SUMS.txt"

ls -la "$OUT"/RaonGameHeaven-* "$OUT"/SHA256SUMS*
echo "버전 v$VER · 작업 폴더 $WORK"
