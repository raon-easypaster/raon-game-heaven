-- 라온 게임 천국 — 터미널 없이 켜고 끄는 앱 (이 앱이 들어 있는 폴더를 게임 폴더로 씀)
property appTitle : "라온 게임 천국"

on portPid()
	return do shell script "lsof -iTCP:4800 -sTCP:LISTEN -t 2>/dev/null | head -1; true"
end portPid

on run
	set gameDir to do shell script "dirname " & quoted form of (POSIX path of (path to me))
	set envPath to "export PATH=\"$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH\"; "
	if gameDir contains "AppTranslocation" or (do shell script "test -f " & quoted form of (gameDir & "/server.js") & " && echo y || echo n") is "n" then
		display dialog "게임 폴더를 찾지 못했어요." & return & return & "'라온게임천국' 폴더를 통째로 [문서] 폴더로 옮긴 뒤 다시 눌러 주세요." & return & "(또는 폴더 안의 '시작.command' 를 두 번 누르세요)" buttons {"확인"} default button 1 with title appTitle with icon caution
		return
	end if
	set pid to portPid()
	if pid is not "" then
		set r to button returned of (display dialog "라온 게임 천국이 켜져 있어요." & return & return & "참가 QR은 진행 화면에 나와요." buttons {"게임 끄기", "진행 화면 열기"} default button "진행 화면 열기" with title appTitle with icon note)
		if r is "게임 끄기" then
			do shell script "kill " & pid & " 2>/dev/null; sleep 1; true"
			display notification "게임을 껐어요. 다시 켜려면 아이콘을 두 번 누르세요." with title appTitle
		else
			open location "http://localhost:4800/"
		end if
		return
	end if
	if (do shell script envPath & "command -v node >/dev/null 2>&1 && echo y || echo n") is "n" then
		display dialog "이 맥에 Node.js(무료)가 없어요." & return & return & "열리는 웹페이지에서 'macOS 설치 프로그램(.pkg)'을 받아 설치한 뒤 다시 눌러 주세요." buttons {"확인"} default button 1 with title appTitle with icon caution
		open location "https://nodejs.org/ko/download"
		return
	end if
	try
		do shell script envPath & "cd " & quoted form of gameDir & " && mkdir -p data && (test -d node_modules || npm install --no-audit --no-fund > data/install.log 2>&1)"
	on error
		display dialog "필요한 부품을 설치하지 못했어요. 인터넷 연결을 확인한 뒤 다시 눌러 주세요." buttons {"확인"} default button 1 with title appTitle with icon stop
		return
	end try
	-- 끝 코드 75 = 자동 업데이트 뒤 다시 켜 달라는 뜻 → 곧바로 다시 켬 (같은 기록 파일에 이어 씀)
	do shell script envPath & "cd " & quoted form of gameDir & " && RAON_LAUNCHER_LOOP=1 nohup /bin/sh -c 'while :; do node server.js; c=$?; [ $c -eq 75 ] || exit $c; done' > data/server.log 2>&1 < /dev/null &"
	display notification "게임 서버를 켜는 중이에요…" with title appTitle
	repeat 40 times
		if portPid() is not "" then exit repeat
		delay 0.5
	end repeat
	if portPid() is "" then
		display dialog "게임 서버가 켜지지 않았어요." & return & "라온게임천국/data/server.log 를 확인해 주세요." buttons {"확인"} default button 1 with title appTitle with icon stop
		return
	end if
	open location "http://localhost:4800/"
	display notification "켜졌어요! 끌 때는 아이콘을 다시 누르세요." with title appTitle
end run
