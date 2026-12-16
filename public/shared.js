// 서버와 화면이 함께 쓰는 설정 (팀·게임·배점)
(function (root) {
  // 팀 = 성경 인물. 얼굴 그림 대신 인물을 떠올리게 하는 상징을 쓴다.
  const TEAMS = [
    { name: '다윗',     icon: '🪨', color: '#ef4444', hint: '물맷돌 하나로 골리앗을' },
    { name: '모세',     icon: '🌊', color: '#3b82f6', hint: '홍해를 가른 지팡이' },
    { name: '노아',     icon: '🚢', color: '#10b981', hint: '방주를 지은 순종' },
    { name: '다니엘',   icon: '🦁', color: '#f59e0b', hint: '사자굴에서도 기도' },
    { name: '에스더',   icon: '👑', color: '#ec4899', hint: '죽으면 죽으리이다' },
    { name: '요셉',     icon: '🧥', color: '#a855f7', hint: '채색옷과 꿈' },
    { name: '엘리야',   icon: '🔥', color: '#f97316', hint: '하늘에서 내린 불' },
    { name: '베드로',   icon: '🐟', color: '#06b6d4', hint: '사람 낚는 어부' },
    { name: '룻',       icon: '🌾', color: '#84cc16', hint: '보아스의 밭 이삭' },
    { name: '바울',     icon: '✉️', color: '#6366f1', hint: '교회에 보낸 편지' },
    { name: '아브라함', icon: '⭐', color: '#eab308', hint: '하늘의 별처럼' },
    { name: '요나',     icon: '🐋', color: '#14b8a6', hint: '큰 물고기 뱃속 사흘' },
  ];

  // perSec: 초당 올릴 수 있는 최대 점수 (부정 방지) · max: 한 판 최대 점수
  // oneShot: 모두 끝내면 바로 결과로 · kind 'quiz': 큰 화면 문제 + 폰 보기 고르기
  const GAMES = {
    tap: {
      title: '연타 경주', icon: '👆', duration: 15, unit: '회', dec: 1, perSec: 20, scene3d: 'tower', cat: 'quick',
      how: '화면의 큰 버튼을 최대한 빨리 두드리세요!<br>여러 손가락을 써도 좋아요.',
    },
    numbers: {
      title: '숫자 사냥', icon: '🔢', duration: 30, unit: '개', dec: 1, perSec: 8, scene3d: 'tower', cat: 'brain',
      how: '1부터 16까지 순서대로 누르세요.<br>다 누르면 새 판이 나와요. 틀리면 잠깐 멈춰요!',
    },
    reaction: {
      title: '번개 반응', icon: '⚡', duration: 40, unit: '점', dec: 0, max: 5000, oneShot: true, scene3d: 'balloon', cat: 'quick',
      how: '빨간 화면이 <b>초록색</b>으로 바뀌는 순간 누르세요!<br>미리 누르면 0점 · 모두 5번 도전',
    },
    stop10: {
      title: '딱 10초', icon: '⏱️', duration: 25, unit: '점', dec: 0, max: 1000, oneShot: true, scene3d: 'balloon', cat: 'timing',
      how: '시작을 누르고 마음속으로 10초를 센 뒤 멈춤!<br>3초가 지나면 시계가 사라져요.',
    },
    math: {
      title: '빠른 셈', icon: '🧮', duration: 30, unit: '문제', dec: 1, perSec: 2, scene3d: 'tower', cat: 'brain',
      how: '나오는 셈의 답을 4개 중에서 고르세요.<br>틀리면 1초 동안 멈춰요!',
    },
    stroop: {
      title: '색깔 함정', icon: '🎨', duration: 30, unit: '개', dec: 1, perSec: 3, scene3d: 'tower', cat: 'eye',
      how: '글자가 <b>칠해진 색</b>을 누르세요.<br>글자 뜻에 속지 마세요!',
    },
    oddcolor: {
      title: '다른 색 찾기', icon: '🔍', duration: 30, unit: '판', dec: 1, perSec: 3, scene3d: 'treasure', cat: 'eye',
      how: '하나만 살짝 다른 색 칸을 찾아 누르세요.<br>갈수록 칸이 많아지고 어려워져요.',
    },
    memory: {
      title: '반짝 기억', icon: '💡', duration: 45, unit: '점', dec: 1, perSec: 3, scene3d: 'treasure', cat: 'brain',
      how: '반짝인 칸을 순서대로 기억했다가 똑같이 누르세요.<br>맞힐수록 길어져요.',
    },
    updown: {
      title: '금고 열기', icon: '🔐', duration: 45, unit: '점', dec: 1, perSec: 4, scene3d: 'tower', cat: 'brain',
      how: '1~99 중 비밀 숫자를 맞히세요. 업·다운 힌트가 나와요.<br>적게 물어볼수록 점수가 높아요.',
    },
    balloon: {
      title: '풍선 터뜨리기', icon: '🎈', duration: 30, unit: '개', dec: 1, perSec: 6, scene3d: 'balloon', cat: 'quick',
      how: '올라오는 🎈 풍선을 눌러 터뜨리세요!<br>💣 폭탄을 누르면 1.5초 동안 멈춰요.',
    },
    arrow: {
      title: '화살표 따라가기', icon: '🧭', duration: 30, unit: '개', dec: 1, perSec: 3, scene3d: 'tower', cat: 'eye',
      how: '<b>파란</b> 화살표는 같은 쪽, <b style="color:#f87171">빨간</b> 화살표는 <b>반대쪽</b>을 누르세요.<br>틀리면 잠깐 멈춰요!',
    },
    bibleorder: {
      title: '성경 순서', icon: '📖', duration: 30, unit: '개', dec: 1, perSec: 2, scene3d: 'tower', cat: 'bible',
      how: '두 성경 중 <b>앞에 나오는 책</b>을 누르세요.<br>예) 룻기 vs 사무엘상 → 룻기',
    },
    timing: {
      title: '과녁 맞히기', icon: '📍', duration: 40, unit: '점', dec: 0, max: 5000, oneShot: true, scene3d: 'balloon', cat: 'timing',
      how: '왔다 갔다 하는 화살이 <b>가운데</b>에 올 때 누르세요!<br>모두 5발 · 갈수록 빨라져요',
    },
    pair: {
      title: '짝 찾기', icon: '🃏', duration: 30, unit: '판', dec: 1, perSec: 2, scene3d: 'treasure', cat: 'eye',
      how: '그림들 중 <b>똑같은 두 개</b>를 찾아 차례로 누르세요.<br>판이 갈수록 그림이 많아져요.',
    },
    count: {
      title: '양 세기', icon: '🐑', duration: 40, unit: '개', dec: 1, perSec: 1, scene3d: 'treasure', cat: 'brain',
      how: '잠깐 나타난 🐑 양이 몇 마리였는지 고르세요.<br>사이에 다른 동물도 섞여 있어요!',
    },
    mole: {
      title: '두더지 잡기', icon: '🐹', duration: 30, unit: '마리', dec: 1, perSec: 4, scene3d: 'treasure', cat: 'quick',
      how: '구멍에서 올라온 🐹 두더지를 누르세요!<br>🐰 토끼를 누르면 잠깐 멈춰요.',
    },
    rps: {
      title: '가위바위보', icon: '✊', duration: 30, unit: '개', dec: 1, perSec: 3, scene3d: 'treasure', cat: 'quick',
      how: '화면의 손을 보고 <b>지시대로</b> 내세요.<br>이기세요 · 지세요 · 비기세요!',
    },
    piano: {
      title: '건반 따라치기', icon: '🎹', duration: 30, unit: '음', dec: 1, perSec: 6, scene3d: 'treasure', cat: 'timing',
      how: '위에 나온 음을 <b>왼쪽부터 차례로</b> 누르세요.<br>틀리면 잠깐 멈춰요. 소리도 나요!',
    },
    lamp: {
      title: '등불 지키기', icon: '🪔', duration: 30, unit: '점', dec: 0, perSec: 10, scene3d: 'balloon', cat: 'timing',
      how: '버튼을 <b>꾹 누르면</b> 기름이 차고, 떼면 줄어요.<br>움직이는 <b>초록 칸</b> 안에 오래 맞출수록 점수!',
    },
    stack: {
      title: '성벽 쌓기', icon: '🧱', duration: 40, unit: '개', dec: 1, perSec: 2, scene3d: 'tower', cat: 'timing',
      how: '움직이는 돌을 아래 돌 위에 <b>딱 맞춰</b> 내려놓으세요.<br>삐져나온 만큼 돌이 작아져요!',
    },
    wire: {
      title: '전선 끊기', icon: '✂️', duration: 40, unit: '개', dec: 1, perSec: 2, scene3d: 'tower', cat: 'eye',
      how: '지시대로 전선을 끊어 시한폭탄을 멈추세요.<br>글자 <b>색깔</b>에 속지 마세요!',
    },
    dodge: {
      title: '운석 피하기', icon: '☄️', duration: 30, unit: '개', dec: 1, perSec: 4, scene3d: 'balloon', cat: 'quick',
      how: '◀ ▶ 를 눌러 로켓을 움직이세요.<br>떨어지는 ☄️ 운석에 맞으면 잠깐 멈춰요!',
    },
    otnt: {
      title: '구약 신약', icon: '📜', duration: 30, unit: '개', dec: 1, perSec: 3, scene3d: 'tower', cat: 'bible',
      how: '나온 성경이 <b>구약</b>인지 <b>신약</b>인지 고르세요.<br>틀리면 잠깐 멈춰요.',
    },
    gugudan: {
      title: '구구단', icon: '✖️', duration: 30, unit: '문제', dec: 1, perSec: 2, scene3d: 'tower', cat: 'brain',
      how: '구구단 답을 숫자판으로 <b>직접</b> 누르세요.<br>자리 수를 다 누르면 바로 채점!',
    },
    rub: {
      title: '창문 닦기', icon: '🧽', duration: 20, unit: '번', dec: 1, perSec: 10, scene3d: 'balloon', cat: 'quick',
      how: '화면을 손가락으로 <b>좌우로</b> 힘껏 문지르세요!<br>20번 문지르면 창문 하나가 반짝!',
    },
    slice: {
      title: '과일 썰기', icon: '🍉', duration: 30, unit: '개', dec: 1, perSec: 5, scene3d: 'treasure', cat: 'quick',
      how: '튀어 오르는 과일을 손가락으로 <b>쓱</b> 그어 썰어요!<br>💣 폭탄을 건드리면 잠깐 멈춰요.',
    },
    harvest: {
      title: '과일 받기', icon: '🧺', duration: 30, unit: '개', dec: 1, perSec: 3, scene3d: 'treasure', cat: 'quick',
      how: '손가락으로 바구니를 좌우로 움직여 떨어지는 과일을 받으세요.<br>🪨 돌을 받으면 잠깐 멈춰요.',
    },
    rhythm: {
      title: '리듬 따라치기', icon: '🥁', duration: 45, unit: '박', dec: 1, perSec: 2, scene3d: 'tower', cat: 'timing',
      how: '[들려줘]를 누르고 박자를 잘 들은 뒤<br><b>똑같은 박자</b>로 북을 두드려요. 맞힐수록 길어져요!',
    },
    fish: {
      title: '낚시', icon: '🎣', duration: 40, unit: '점', dec: 1, perSec: 2, scene3d: 'treasure', cat: 'timing',
      how: '낚싯대를 던지고 찌가 <b>쑥</b> 들어가는 순간 낚아채요!<br>너무 일찍 당기면 도망가요. 🐠 2점 · 🐋 5점',
    },
    jump: {
      title: '줄넘기', icon: '🪢', duration: 30, unit: '번', dec: 1, perSec: 3, scene3d: 'balloon', cat: 'timing',
      how: '빙글빙글 도는 줄이 <b>발밑 초록 칸</b>에 올 때 점프!<br>걸리면 잠깐 멈추고, 넘을수록 빨라져요.',
    },
    hoop: {
      title: '농구 슛', icon: '🏀', duration: 30, unit: '골', dec: 1, perSec: 2, scene3d: 'balloon', cat: 'timing',
      how: '공을 손가락으로 <b>위로 쓱</b> 튕겨서<br>왔다 갔다 하는 골대에 넣어요!',
    },
    bigger: {
      title: '크기 비교', icon: '⚖️', duration: 30, unit: '개', dec: 1, perSec: 3, scene3d: 'tower', cat: 'eye',
      how: '두 도형 중 <b>넓이가 더 큰</b> 쪽을 누르세요.<br>갈수록 차이가 작아져요!',
    },
    spot: {
      title: '같은 그림 찾기', icon: '🔎', duration: 40, unit: '개', dec: 1, perSec: 2, scene3d: 'treasure', cat: 'eye',
      how: '두 카드에 <b>똑같이 들어 있는 그림</b>은 딱 하나!<br>찾아서 누르세요.',
    },
    hilo: {
      title: '높을까 낮을까', icon: '🃏', duration: 30, unit: '점', dec: 1, perSec: 4, scene3d: 'tower', cat: 'brain',
      how: '다음 카드가 지금보다 <b>높을지 낮을지</b> 맞혀요.<br>3번 넘게 연속으로 맞히면 2점씩!',
    },
    slide: {
      title: '숫자 퍼즐', icon: '🧩', duration: 45, unit: '판', dec: 1, perSec: 1, scene3d: 'tower', cat: 'brain',
      how: '빈칸 옆 조각을 눌러 밀어서<br><b>1~8 차례대로</b> 맞추세요. 갈수록 섞여 나와요!',
    },
    who: {
      title: '성경 인물', icon: '👤', duration: 30, unit: '명', dec: 1, perSec: 2, scene3d: 'tower', cat: 'bible',
      how: '설명을 읽고 <b>어떤 성경 인물</b>인지 4명 중에서 고르세요.<br>틀리면 정답을 보여 주고 잠깐 멈춰요.',
    },
    ox: {
      title: '성경 OX', icon: '⭕', duration: 30, unit: '개', dec: 1, perSec: 2, scene3d: 'tower', cat: 'bible',
      how: '성경 이야기 문장이 <b>맞으면 ⭕ 틀리면 ❌</b>!<br>틀리면 잠깐 멈춰요.',
    },
    cups: {
      title: '컵 속 구슬', icon: '🥤', duration: 45, unit: '개', dec: 1, perSec: 1, scene3d: 'treasure', cat: 'eye',
      how: '🔴 구슬이 든 컵을 잘 보고 [섞기]!<br>섞이는 컵을 눈으로 따라가 <b>구슬이 든 컵</b>을 누르세요.',
    },
    snake: {
      title: '꼬리 뱀', icon: '🐍', duration: 40, unit: '개', dec: 1, perSec: 2, scene3d: 'treasure', cat: 'quick',
      how: '화면을 밀거나 ▲▼◀▶로 방향을 바꿔 🍎를 먹어요.<br>벽이나 내 꼬리에 부딪히면 잠깐 멈춰요!',
    },
    trace: {
      title: '선 따라 그리기', icon: '✏️', duration: 40, unit: '개', dec: 1, perSec: 3, scene3d: 'balloon', cat: 'timing',
      how: '<b>초록 ●</b>에 손가락을 대고 길을 따라 그려요.<br>길 밖으로 나가거나 손을 떼면 처음부터! 🚩 하나에 1점',
    },
    mines: {
      title: '지뢰 피하기', icon: '💣', duration: 45, unit: '칸', dec: 1, perSec: 4, scene3d: 'treasure', cat: 'brain',
      how: '칸을 눌러 여세요. 숫자는 <b>둘레에 숨은 💣 수</b>예요.<br>연 칸마다 1점, 다 찾으면 +3점! 💣를 누르면 새 판',
    },
    merge: {
      title: '숫자 합치기', icon: '🔢', duration: 60, unit: '점', dec: 1, perSec: 3, scene3d: 'tower', cat: 'brain',
      how: '밀거나 ▲▼◀▶로 숫자 칸을 한쪽으로 몰아요.<br><b>같은 숫자</b>가 만나면 합쳐지고, 클수록 점수가 커요!',
    },
    chosung: {
      title: '성경 초성', icon: '🔤', duration: 30, unit: '개', dec: 1, perSec: 0.6, scene3d: 'tower', cat: 'bible',
      how: '<b>초성</b>만 보고 어떤 성경 인물·성경책인지 4개 중에서 고르세요.<br>예) ㄷㅇ → 다윗',
    },
    verse: {
      title: '말씀 퍼즐', icon: '📜', duration: 45, unit: '낱말', dec: 1, perSec: 1, scene3d: 'tower', cat: 'bible',
      how: '섞인 낱말을 <b>성경 구절 순서대로</b> 눌러 말씀을 완성하세요.<br>낱말 하나에 1점!',
    },
    clock: {
      title: '시계 읽기', icon: '🕐', duration: 30, unit: '개', dec: 1, perSec: 0.6, scene3d: 'tower', cat: 'brain',
      how: '바늘 시계를 보고 <b>몇 시 몇 분</b>인지 고르세요.<br>짧은 바늘 = 시, 긴 빨간 바늘 = 분',
    },
    ten: {
      title: '10 만들기', icon: '🔟', duration: 30, unit: '번', dec: 1, perSec: 1, scene3d: 'tower', cat: 'brain',
      how: '숫자 두 개를 차례로 눌러 <b>더해서 10</b>을 만드세요.<br>예) 3 + 7, 4 + 6',
    },
    flip: {
      title: '카드 뒤집기', icon: '🎴', duration: 45, unit: '쌍', dec: 1, perSec: 0.4, scene3d: 'treasure', cat: 'brain',
      how: '카드를 두 장씩 뒤집어 <b>같은 그림 짝</b>을 찾아요.<br>어디 있었는지 잘 기억하세요! 다 찾으면 +2',
    },
    grid: {
      title: '칸 기억하기', icon: '🟦', duration: 45, unit: '칸', dec: 1, perSec: 3, scene3d: 'treasure', cat: 'eye',
      how: '잠깐 <b>노랗게 켜진 칸</b>들을 기억했다가 똑같이 누르세요.<br>다 맞히면 한 칸 늘고 판도 커져요(4×4→5×5→6×6) · 틀리면 두 칸 줄어요',
    },
    slot: {
      title: '슬롯 멈추기', icon: '🎰', duration: 40, unit: '점', dec: 1, perSec: 0.5, scene3d: 'balloon', cat: 'timing',
      how: '돌아가는 세 칸을 [멈춤!]으로 하나씩 세워요.<br><b>⭐에서 멈추면 1점</b> · 세 칸 다 ⭐면 +2',
    },
    blow: {
      title: '풍선 불기', icon: '🎈', duration: 30, unit: '점', dec: 1, perSec: 0.6, scene3d: 'balloon', cat: 'timing',
      how: '버튼을 꾹 누르면 풍선이 커져요.<br><b>점선 두 개 사이</b>에서 손을 떼세요! 너무 크면 펑 💥',
    },
    pong: {
      title: '탁구', icon: '🏓', duration: 40, unit: '번', dec: 1, perSec: 0.6, scene3d: 'balloon', cat: 'quick',
      how: '화면을 좌우로 끌어 노란 판으로 <b>공을 받아치세요</b>.<br>칠수록 공이 빨라져요!',
    },
    bowl: {
      title: '볼링', icon: '🎳', duration: 45, unit: '핀', dec: 1, perSec: 1.5, scene3d: 'treasure', cat: 'timing',
      how: '공을 손가락으로 <b>위로 쓱 밀어</b> 굴려요.<br>던질 때마다 <b>바람</b>이 바뀌어요 · 빠르게 밀면 곧게, 느리면 휘어요<br>한 판에 두 번 · 스트라이크 +3',
    },
    // olympic: 큰 화면에 경기 그림(scene)이 나오는 종목 · race: 결승선 거리(m), 완주하면 남은 초를 더한다
    run: {
      title: '100m 달리기', icon: '🏃', duration: 30, unit: 'm', dec: 1, perSec: 12, race: 100, oneShot: true, olympic: true, scene: 'run', scene3d: 'track', cat: 'olympic',
      how: '<b>왼발 👣 오른발</b>을 번갈아 누르세요!<br>같은 발을 두 번 누르면 비틀거려요.<br>큰 화면에서 우리 팀 선수가 달려요!',
    },
    swim: {
      title: '50m 수영', icon: '🏊', duration: 35, unit: 'm', dec: 1, perSec: 10, race: 50, oneShot: true, olympic: true, scene: 'swim', scene3d: 'pool', cat: 'olympic',
      how: '[젓기]를 누를 때마다 힘 막대가 다시 차요.<br><b>초록</b>까지 찼을 때 저으면 쭉쭉! 너무 기다리면 힘이 사라져요.',
    },
    archery: {
      title: '양궁', icon: '🏹', duration: 45, unit: '점', dec: 1, max: 50, oneShot: true, olympic: true, scene: 'archery', scene3d: 'range', cat: 'olympic',
      how: '흔들리는 조준점이 <b>과녁 가운데</b>에 올 때 쏘세요!<br>모두 5발 · 한 발 10점 만점',
    },
    longjump: {
      title: '멀리뛰기', icon: '🦘', duration: 75, unit: 'm', dec: 2, max: 10, oneShot: true, olympic: true, scene3d: 'field', cat: 'olympic',
      how: '<b>왼발 👣 오른발</b>을 번갈아 눌러 속도를 올리고,<br>흰 구름판 바로 앞에서 <b>[점프!]</b> → 각도가 45° 근처(초록)일 때 한 번 더!<br>구름판을 넘으면 파울 · 5번 뛰어 최고 기록',
    },
    javelin: {
      title: '창던지기', icon: '🎯', duration: 75, unit: 'm', dec: 1, max: 100, oneShot: true, olympic: true, scene3d: 'field', cat: 'olympic',
      how: '3초 동안 <b>[달려!]</b>를 마구 눌러 힘을 모으고,<br>각도가 <b>35°</b> 근처일 때 <b>[던져!]</b> · 바람이 매번 달라요<br>5번 던져 최고 기록',
    },
    hammer: {
      title: '해머던지기', icon: '🔨', duration: 75, unit: 'm', dec: 1, max: 90, oneShot: true, olympic: true, scene3d: 'field', cat: 'olympic',
      how: '<b>[돌려!]</b>를 연타해 빙글빙글 빨라지게 하고,<br>공이 위쪽 <b>초록 부채꼴</b>에 올 때 <b>[놓아!]</b><br>빠를수록 멀리 가지만 맞추기 어려워요 · 5번 던져 최고 기록',
    },
    lift: {
      title: '역도', icon: '🏋️', duration: 70, unit: 'kg', max: 200, oneShot: true, olympic: true, scene3d: 'lift', cat: 'olympic',
      how: '<b>[들어!]</b>를 마구 눌러 5초 안에 바벨을 끝까지 들고,<br>흔들리는 바늘을 <b>◀ ▶</b>로 <b>초록 안</b>에서 2.5초 버티면 성공!<br>60kg부터 20kg씩 무거워지고, 무거울수록 초록이 좁아져요 · 두 번 실패하면 끝',
    },
    highjump: {
      title: '높이뛰기', icon: '🤸', duration: 70, unit: 'cm', max: 260, oneShot: true, olympic: true, scene3d: 'highbar', cat: 'olympic',
      how: '움직이는 표시가 <b>초록 칸</b>에 올 때 <b>[뛰어!]</b><br>150cm부터 10cm씩 올라가고, 높을수록 초록 칸이 확 좁아지고 빨라져요<br>같은 높이에서 두 번 실패하면 끝',
    },
    // ----- 새 게임 10종 (2026-12-11) -----
    anagram: {
      title: '성경 낱말 잇기', icon: '📜', duration: 45, unit: '개', dec: 1, perSec: 0.8, scene3d: 'treasure', cat: 'bible',
      how: '섞인 글자를 <b>차례대로</b> 눌러 성경 낱말을 완성하세요.<br>인물·장소·성경 이름·성경 말이 나와요',
    },
    arrowseq: {
      title: '화살표 기억', icon: '🧭', duration: 45, unit: '점', dec: 1, perSec: 2, scene3d: 'treasure', cat: 'brain',
      how: '하나씩 나오는 <b>화살표 순서</b>를 기억했다가 똑같이 누르세요.<br>맞히면 길어지고(길이만큼 점수), 틀리면 짧아져요',
    },
    scale: {
      title: '숫자 저울', icon: '⚖️', duration: 30, unit: '개', dec: 1, perSec: 3, scene3d: 'treasure', cat: 'brain',
      how: '양쪽 덧셈 중 <b>합이 더 큰 쪽</b>을 누르세요.<br>잘할수록 더하는 숫자가 많아져요',
    },
    coins: {
      title: '동전 세기', icon: '🪙', duration: 40, unit: '개', dec: 1, perSec: 1.5, scene3d: 'treasure', cat: 'brain',
      how: '10원·50원·100원·500원 동전을 <b>모두 더한 금액</b>을 고르세요.<br>맞힐수록 동전이 많아져요',
    },
    shadow: {
      title: '그림자 맞히기', icon: '👤', duration: 30, unit: '개', dec: 1, perSec: 3, scene3d: 'treasure', cat: 'eye',
      how: '검은 <b>그림자</b>를 보고 어떤 그림인지 고르세요.<br>갈수록 그림자가 돌아가고 크기도 바뀌어요',
    },
    flanker: {
      title: '가운데 물고기', icon: '🐟', duration: 30, unit: '개', dec: 1, perSec: 4, scene3d: 'treasure', cat: 'eye',
      how: '물고기 떼 중 <b>가운데 물고기</b>가 보는 쪽을 누르세요.<br>옆 물고기에 속지 마세요!',
    },
    longer: {
      title: '더 긴 막대', icon: '📏', duration: 30, unit: '개', dec: 1, perSec: 4, scene3d: 'treasure', cat: 'eye',
      how: '두 막대 중 <b>더 긴 것</b>을 누르세요.<br>맞힐수록 길이 차이가 점점 작아져요',
    },
    oddeven: {
      title: '홀짝 빠르게', icon: '🔢', duration: 25, unit: '개', dec: 1, perSec: 5, scene3d: 'tower', cat: 'quick',
      how: '나온 숫자가 <b>홀수</b>인지 <b>짝수</b>인지 빨리 누르세요.<br>틀리면 잠깐 멈춰요',
    },
    gonogo: {
      title: '초록불만 눌러', icon: '🚦', duration: 30, unit: '개', dec: 1, perSec: 2, scene3d: 'tower', cat: 'quick',
      how: '<b style="color:#22c55e">초록불</b>이 켜지면 빨리 누르고,<br><b style="color:#ef4444">빨간불</b>엔 참으세요! (누르면 2초 쉬기)',
    },
    holdtime: {
      title: '딱 그만큼 누르기', icon: '⏳', duration: 40, unit: '점', dec: 1, perSec: 2, scene3d: 'balloon', cat: 'timing',
      how: '목표 시간(1~4초)만큼 버튼을 <b>꾹 눌렀다 떼세요</b>.<br>0.1초 안 +3 · 0.25초 안 +2 · 0.5초 안 +1 (시계는 안 보여요)',
    },
    // sensor: 폰 센서를 쓰는 게임 — https 주소(인터넷 터널)일 때만 열린다
    shake: {
      title: '흔들흔들', icon: '🫨', duration: 20, unit: '회', dec: 1, perSec: 10, sensor: true, scene3d: 'orchard', cat: 'sensor',
      how: '폰을 <b>꽉 잡고</b> 위아래로 힘껏 흔드세요!<br>흔든 만큼 점수가 올라가요. 폰 놓치지 않게 조심!',
    },
    tilt: {
      title: '기울여 담기', icon: '🎯', duration: 30, unit: '개', dec: 1, perSec: 2, sensor: true, scene3d: 'balloon', cat: 'sensor',
      how: '폰을 평평하게 들고, 기울여서 공을 굴리세요.<br>⭐을 많이 모을수록 점수가 올라가요!',
    },
    // 퀴즈는 quizzes 폴더의 퀴즈 세트로 진행한다 (제목·아이콘은 세트에서)
    quiz: {
      title: '퀴즈', icon: '📝', kind: 'quiz', unit: '점', dec: 0,
      how: '큰 화면의 문제를 보고 폰에서 답하세요.<br><b>빨리 맞힐수록</b> 점수가 높아요!',
    },
  };
  const isQuiz = (id) => !!(GAMES[id] && GAMES[id].kind === 'quiz');

  // 한 경기에서 등수별로 받는 점수 (공동 등수는 같은 점수)
  const POINTS = [10, 8, 6, 5, 4, 3, 2, 1, 1, 1, 1, 1];

  function fmt(id, v) {
    const g = GAMES[id];
    const n = Number(v) || 0;
    if (g.race && n >= g.race) return `🏁 완주 +${(n - g.race).toFixed(g.dec ? 1 : 0)}초`;
    return (g.dec ? n.toFixed(g.dec) : Math.round(n)) + g.unit;
  }

  // 게임 종류 (대기실 분류 탭 순서)
  const CATS = [
    { id: 'quick', name: '순발력', icon: '⚡', desc: '빨리 누르고 피하기' },
    { id: 'brain', name: '두뇌·퍼즐', icon: '🧠', desc: '셈·기억·퍼즐' },
    { id: 'eye', name: '눈썰미', icon: '👀', desc: '찾고 구별하기' },
    { id: 'timing', name: '타이밍·감각', icon: '🎯', desc: '딱 맞춰 누르기' },
    { id: 'bible', name: '성경', icon: '📖', desc: '성경 지식' },
    { id: 'sensor', name: '폰 센서', icon: '📱', desc: '흔들고 기울이기' },
  ];

  // 팀 캐릭터로 고를 수 있는 그림 (처음 팀 그림 12개 + 동물·사물)
  const CHARS = [
    ...TEAMS.map((t) => t.icon),
    '🐯', '🐻', '🐼', '🐨', '🐰', '🦊', '🐶', '🐱', '🐸', '🐧', '🦉', '🦅',
    '🐬', '🐢', '🦄', '🐝', '🦋', '🐞', '🐘', '🦒', '🐿️', '🦔', '🐳', '🦖',
    '⚡', '🌈', '☀️', '🌙', '🍀', '🌻', '🍎', '🍉', '⚽', '🏀', '🎸', '🚀',
    '🕊️', '✝️', '💎', '🛡️', '⚔️', '🎺',
  ];

  // 3D 캐릭터 생김새 (머리 꾸미기) — scene3d.js headgear() 와 id 가 같아야 함 · 그림: /looks/<id>-<팀번호>.png
  const LOOKS = [
    { id: 'cap', name: '운동 모자' }, { id: 'band', name: '머리띠' }, { id: 'crown', name: '왕관' },
    { id: 'bunny', name: '토끼' }, { id: 'bear', name: '곰' }, { id: 'cat', name: '고양이' },
    { id: 'viking', name: '바이킹' }, { id: 'wizard', name: '마법사' }, { id: 'chef', name: '요리사' }, { id: 'pirate', name: '해적' },
  ];

  const api = { TEAMS, GAMES, POINTS, CATS, CHARS, LOOKS, fmt, isQuiz };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SHARED = api;
})(this);
