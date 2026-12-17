#!/bin/zsh
# 라온 게임 천국 — 두 번 누르면 게임 서버를 켜고 진행 화면을 엽니다. 끌 때는 이 창을 닫으세요.
cd "$(dirname "$0")"
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "  ❗ 이 맥에 Node.js(무료)가 없어요."
  echo "  1) 열리는 웹페이지에서 'macOS 설치 프로그램(.pkg)'을 받아 설치하세요."
  echo "  2) 그다음 이 파일을 다시 두 번 누르세요."
  echo ""
  open "https://nodejs.org/ko/download"
  read "?  Enter 를 누르면 창이 닫혀요…"
  exit 1
fi

if [ ! -d node_modules ]; then
  echo "처음 켜는 중: 부품 설치…"
  npm install --no-audit --no-fund || { echo "설치하지 못했어요. 인터넷을 확인하세요."; read; exit 1; }
fi

if lsof -iTCP:4800 -sTCP:LISTEN -t >/dev/null 2>&1; then
  echo "이미 켜져 있어요. 진행 화면을 엽니다."
  open "http://localhost:4800/"
  exit 0
fi

mkdir -p data
echo ""
echo "  ✅ 라온 게임 천국이 켜졌어요. 게임하는 동안 이 창을 닫지 마세요."
echo "     끌 때는 이 창을 닫으면 됩니다."
echo ""
(sleep 1.5; open "http://localhost:4800/") &
# 끝 코드 75 = 자동 업데이트 뒤 다시 켜 달라는 뜻 → 이 창에서 곧바로 다시 켬
export RAON_LAUNCHER_LOOP=1
while :; do
  node server.js
  c=$?
  [ $c -eq 75 ] || exit $c
  echo "  🔄 새 버전으로 다시 켜는 중…"
done
