#!/bin/zsh
# 라온 게임 천국 새 버전 내기 — 게임을 더하거나 고친 뒤 이것 하나로 배포하면,
# 교회들의 게임 진행 화면에 「새 버전이 있습니다」 창이 뜨고 [지금 업데이트]로 받아 설치됩니다.
#
# 사용: zsh tools/release.sh <새 버전> <바뀐 점.md>
#   예) zsh tools/release.sh 1.2.0 ~/Desktop/바뀐점.md
#   바뀐 점.md 예:
#     ### 새로 생긴 것
#     - **새 게임: 풍선 터뜨리기**
#     ### 고친 것
#     - 퀴즈 글자가 잘리던 것
#
# 하는 일: 버전 적기 → 게임 원본(RAON_SRC, 기본 ~/Desktop/cysjavis/라온게임천국)의 프로그램을 저장소로 맞추기
#          → 자동 점검 + 배포 파일 만들기(build_dist.sh) → 커밋·푸시 → 깃허브 릴리스(파일 4개 + 서명) 올리기
set -e
VER="$1"; NOTES="$2"
[[ "$VER" =~ '^[0-9]+\.[0-9]+\.[0-9]+$' ]] || { echo "사용: zsh tools/release.sh <새 버전 예: 1.2.0> <바뀐 점.md>"; exit 1; }
[ -f "$NOTES" ] || { echo "바뀐 점 파일이 없어요: $NOTES"; exit 1; }
SRC="${RAON_SRC:-$HOME/Desktop/cysjavis/라온게임천국}"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO"
OLD="$(gh release view --json tagName -q .tagName 2>/dev/null | sed 's/^v//')"   # 지금 깃허브에 나와 있는 버전
[ -n "$OLD" ] || OLD=0.0.0
node -e "const [a,b]=process.argv.slice(1).map(v=>v.split('.').map(Number));process.exit((a[0]-b[0]||a[1]-b[1]||a[2]-b[2])>0?0:1)" "$VER" "$OLD" \
  || { echo "새 버전($VER)이 지금 배포된 버전($OLD)보다 커야 해요"; exit 1; }

# 1) 버전 적기
for f in "$SRC/package.json" "$SRC/package-lock.json"; do
  node -e "const fs=require('fs');const f=process.argv[1];const j=JSON.parse(fs.readFileSync(f,'utf8'));j.version=process.argv[2];if(j.packages&&j.packages['']) j.packages[''].version=process.argv[2];fs.writeFileSync(f,JSON.stringify(j,null,2)+'\n')" "$f" "$VER"
done

# 2) 원본 → 저장소 (프로그램·점검만. 교회 자료 data·고정 주소 파일은 넣지 않음)
for d in public lib tests; do rsync -a --delete --exclude '.DS_Store' "$SRC/$d/" "$REPO/$d/"; done
cp "$SRC/server.js" "$SRC/package.json" "$SRC/package-lock.json" "$REPO/"
rsync -a --delete --include '*-*.json' --exclude '*' "$SRC/quizzes/" "$REPO/quizzes/"

# 3) 점검 + 배포 파일
zsh tools/build_dist.sh "$SRC" "$REPO/release"

# 4) 커밋·푸시·릴리스
BODY="$(mktemp)"
{
  echo "## 라온 게임 천국 v$VER"; echo
  cat "$NOTES"; echo
  echo "### 받기"
  echo "| 컴퓨터 | 파일 |"
  echo "|---|---|"
  echo "| 맥 | [RaonGameHeaven-mac.zip](https://github.com/raon-easypaster/raon-game-heaven/releases/download/v$VER/RaonGameHeaven-mac.zip) |"
  echo "| 윈도우 | [RaonGameHeaven-windows.zip](https://github.com/raon-easypaster/raon-game-heaven/releases/download/v$VER/RaonGameHeaven-windows.zip) |"
  echo
  echo "이미 쓰고 계시면 진행 화면에 뜨는 **[지금 업데이트]** 를 누르면 됩니다 (v1.1.0 부터). 자료는 그대로 남습니다."
} > "$BODY"
git add -A
git commit -m "v$VER" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push
gh release create "v$VER" release/RaonGameHeaven-mac.zip release/RaonGameHeaven-windows.zip release/RaonGameHeaven-update.rgu release/SHA256SUMS.txt release/SHA256SUMS.txt.sig \
  --title "라온 게임 천국 v$VER" --notes-file "$BODY"
echo "✓ v$VER 배포 완료: https://github.com/raon-easypaster/raon-game-heaven/releases/tag/v$VER"
