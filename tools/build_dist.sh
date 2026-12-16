#!/bin/zsh
# 라온 게임 천국 배포 파일 만들기: 맥 zip + 윈도우 zip (기본 언어 한국어)
# 사용: zsh tools/build_dist.sh <게임 원본 폴더> <출력 폴더>
set -e
T="$(cd "$(dirname "$0")" && pwd)"
SRC="$1"; OUT="$2"
WORK="$(mktemp -d)"
mkdir -p "$OUT"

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

copy_core() {   # 게임 본체
  local D="$1"
  mkdir -p "$D/data"
  rsync -a --exclude '.DS_Store' "$SRC/public" "$SRC/quizzes" "$SRC/node_modules" "$D/"
  cp "$SRC/server.js" "$SRC/package.json" "$SRC/package-lock.json" "$D/"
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

ls -la "$OUT"/RaonGameHeaven-*.zip
echo "$WORK"
