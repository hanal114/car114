# 반값차수리 CAR114

증상을 고르면 고장 부위를 알려 주고, 반값 수리 견적으로 연결하는 사이트입니다.

- `public/index.html` : 사이트 화면 (Claude 아티팩트에서 만든 화면을 그대로 사용)
- `lib/bridge.js` : 화면의 저장 기능을 이 서버(/api)로 연결
- `lib/gate.js` : 관리자 페이지 비밀번호 잠금
- `content/carinfo.json` : '자동차 관련 정보' 글 (여기에 글을 추가하면 배포 때 반영)
- 데이터는 `DATA_DIR`(Render 디스크 /var/data)의 `car114.json` 에 저장되고, 매일 백업이 `backup/` 에 남습니다.

관리자: 사이트 주소 뒤에 `/#admin` 을 붙여 접속 → 비밀번호 입력.
