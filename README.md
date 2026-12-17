# 라온 게임 천국

큰 화면(TV·빔프로젝터)에 진행 화면을 띄우고, 참가자는 폰 카메라로 QR을 찍어 팀 대항 게임을 하는 무료 프로그램입니다.
교회 수련회·주일학교·청년부·소그룹에서 쓰도록 만들었습니다. 로그인·결제·앱 설치가 없습니다.

- 미니게임 64종 · 3D 올림픽 8종 · 성경 퀴즈 4가지(직접 만들기 가능)
- 3D 대기실·결과·전체 순위·시상식, 경품 돌림판
- 화면 언어: 한국어 · English · ພາສາລາວ (폰마다 따로 고르기 가능)

**영상:** [① 소개와 설치](https://youtu.be/_gcuCf7jFN4) · [② 사용법](https://youtu.be/Fgo2GEAf4a0)

**소개 페이지·내려받기:** https://raon-easypaster.github.io/raon-game-heaven/

## 내려받기
- 맥: [RaonGameHeaven-mac.zip](https://github.com/raon-easypaster/raon-game-heaven/releases/latest/download/RaonGameHeaven-mac.zip)
- 윈도우: [RaonGameHeaven-windows.zip](https://github.com/raon-easypaster/raon-game-heaven/releases/latest/download/RaonGameHeaven-windows.zip)

처음 한 번 [Node.js](https://nodejs.org/ko/download)(무료)가 필요합니다. 설치 방법은 소개 페이지와 zip 안의 안내문에 있습니다.

## 자동 업데이트 (v1.1.0 부터)

새 게임이 나오면 진행 화면에 **「새 버전이 있습니다」** 창이 뜹니다. **[지금 업데이트]** 를 누르면 받아서 설치하고, 1초쯤 꺼졌다가 새 버전으로 다시 켜집니다.

- 팀 점수·만든 퀴즈 같은 자료는 그대로 남고, 업데이트 전 자료를 한 벌 더 남겨 둡니다 (`data/state-before-v버전.json`).
- 만든 사람의 서명과 확인값(SHA256)이 맞는 파일만 설치합니다.
- 알림은 ⚙️ 설정 → 업데이트 에서 끌 수 있습니다.
- v1.0.0 을 쓰고 계시면 위에서 새 zip 을 한 번 받아 폴더를 바꿔 넣어 주세요. 그다음부터는 자동으로 됩니다.

## 직접 실행 (개발용)
```bash
npm install
node server.js        # http://localhost:4800/
```

## 문의 · 후원
- 💬 궁금한 점은 카카오 오픈채팅으로: https://open.kakao.com/o/ghZQNlXi
- 🤝 라온 게임 천국은 자율 후원으로 운영됩니다. 후원은 부담 갖지 않으셔도 됩니다. 무료로 쓰셔도 괜찮습니다.
  카카오뱅크 3333-01-9034483 (이광복)

주변에 많은 분들이 사용하시고, 필요한 교회에 소개해 주세요 🙏

만든 사람: 쉬운목사 이광복
