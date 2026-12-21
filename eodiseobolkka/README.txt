# 어디서볼까 — 약속 노선도 · 공평한 중간 지점

출발역이나 동네만 적으면, 다 같이 공평한 중간 역(역이 없는 동네는 동네 중심)과 그 근처 맛집·카페를 찾아 주는 정적 웹앱입니다.

- 주소: https://bnm1347-hue.github.io/car-cost-calculator/eodiseobolkka/app.html
- 안드로이드 앱(Trusted Web Activity) 매니페스트: `manifest.webmanifest` (start_url `app.html`, theme_color `#007AFF`, 아이콘 `icon-192.png`·`icon-512.png`·`icon-512-maskable.png`)
- `app.html` 하나로 동작합니다. 역 사전(123곳)이 파일 안에 들어 있고, 그 밖의 동네·장소는 카카오맵 JavaScript SDK(지도·주소 검색·키워드 검색·SW8 역 검색)로 찾습니다.
- 카카오 SDK 는 `async` 로 따로 받습니다. **버튼을 누른 순간 SDK 가 아직 로딩 중이면 바로 「못 찾은 곳」으로 끝내지 않고 최대 4.5초 기다렸다가 검색**합니다(`waitForKakao`, 첫 자동 계산은 1.2초). SDK 가 늦게 와도 `load`·`onload`·400ms 폴링 셋으로 잡아 `maps.load()` 를 걸고, 「못 찾은 곳」이 남아 있으면 **실패 캐시(`OCACHE`)를 버리고 자동으로 다시 계산**합니다. 14초 넘게 못 붙으면 「지도 서버에 연결하지 못해 동네·장소 검색을 하지 못했어요 — 역 이름(예: 하단역)으로 입력하면 지도 없이도 찾아요」로 정확히 안내하고, 그 뒤 붙으면 저절로 풀립니다.
- 폴더 주소(`/eodiseobolkka/`)에는 index.html을 두지 않습니다.** 뭐타의 서비스 워커가 `/car-cost-calculator/` 아래에서 `/`로 끝나는 주소를 자기 앱 셸로 응답하고 그 응답을 뭐타 캐시(index.html)에 덮어쓰기 때문에, 폴더 진입 파일을 두면 뭐타 화면이 이 앱으로 바뀌어 버립니다. 그래서 공유 주소는 항상 `app.html`입니다.
- 카톡·슬랙 미리보기: `og-image.png`(1200×630) + og/twitter 메타태그.
- 이동 시간은 앱에 내장한 지하철 노선·환승(환승 5분) 그래프로 **기기 안에서 0원으로 계산**합니다. 외부 경로 조회(ODsay 등)를 부르지 않고, 실제 경로·시간 버튼도 없습니다. 정확한 시간은 화면의 네이버지도·카카오맵·티맵 길찾기로 확인합니다.
- 사람별 길찾기 칩(네이버·카카오·티맵)은 휴대폰에서 각 지도 앱 스킴(nmap://, kakaomap://, tmap://)을 먼저 열고, 900ms 안에 앱으로 넘어가지 않으면 웹 길찾기로 폴백합니다. PC에서는 네이버·카카오는 웹으로 열리고 티맵은 안내 토스트만 띄웁니다.
- 주변 장소 카드 하단 버튼은 **카카오맵 · 네이버지도 · 티맵** 3개 한 줄(`.plinks`, `repeat(3, minmax(0,1fr))`, 320px까지 잘림 없음)입니다. 티맵은 목적지만 넘기는 `tmap://route?goalname=…&goalx=…&goaly=…`로 열고, 휴대폰에서 900ms 안에 앱으로 안 넘어가면(미설치)·PC에서는 「티맵 앱이 설치되어 있어야 열려요」 토스트를 띄웁니다.
- 목록은 **기다리지 않고 먼저**: 카카오 장소 검색이 끝나면 이름·도보·주소·버튼·지도 마커까지 바로 그리고, 블로그 언급·가게 사진(인기순 보강)은 뒤에서 받아 썸네일만 페이드인으로 채웁니다. 사용자가 스크롤·터치하기 전에만 인기순으로 다시 그리고(오클릭 방지), 그 뒤에는 순서를 그대로 둡니다. 같은 역·카테고리는 10분 동안 기억해 칩을 오갈 때 지연이 없습니다.
- 장소 순서는 카카오 정확도 + 거리에, 뭐타의 `motta-blog` Worker(`/places-enrich`)가 주는 네이버 블로그 언급 수를 더해 정합니다. Worker가 막히면 정확도·거리 순으로만 보여 줍니다. (좌표는 넘기지 않고 역·가게 이름만 넘깁니다)
- 각 장소 줄 왼쪽 **56×56 썸네일**은 같은 Worker에 `includeImage:true`로 요청해 네이버 **이미지** 검색(같은 API HUB Application)에서 고른 가게 사진입니다. 네이버 플레이스·블로그 사진만 쓰고, 상호가 제목에 없는 사진·뉴스·쇼핑몰 사진·배너 비율은 버립니다. 사진을 못 고르거나 로드에 실패하면 카테고리 아이콘(🍽️·☕·🍺·🎯)으로 조용히 대체됩니다. (`motta-blog`의 다른 호출부는 `includeImage`를 안 보내므로 응답 모양이 그대로입니다)
- 개인정보 처리방침: `privacy.html` (앱 푸터에서 링크)
- 소스는 `apps/eodiseobolkka-web/`(템플릿 + `build.py`, 아이콘은 `make_icons.py`)에서 만들어 이 폴더로 복사합니다.
  - `python3 apps/eodiseobolkka-web/build.py && cp apps/eodiseobolkka-web/index.html repo-car-cost/eodiseobolkka/app.html`
  - `python3 apps/eodiseobolkka-web/make_icons.py`
- 전국 동네 사전: 출발지 칸에 시·군·구뿐 아니라 전국 동/읍/면 이름을 넣을 수 있게 **6,882곳** 좌표를 앱 안에 심었습니다(법정동 5,063 · 행정동 1,521 · 시군구 262 · 생활권 36). 카카오가 막히거나 느려도 `여좌동`·`성수동`·`광주 첨단지구`가 바로 잡힙니다. 입력칸에 글자를 치면 역·줄임말·동네 후보가 바로 아래 목록으로 뜨고, 같은 이름이 여럿이면(중앙동 34곳 등) 시·구를 함께 보여 주며 고른 값은 `부산 중구 중앙동`처럼 전체 이름으로 들어갑니다. 결과에는 「‘중앙동’은 전국 34곳 — 다른 출발지와 가까운 ‘…’으로 잡았어요」 안내가 붙습니다.
- 사전은 Pickle 작업 공간의 `tools/dong-dict/`(build_dongs.py → dongs.json → emit.py)가 만들고, 웹은 `apps/eodiseobolkka-web/dongs.packed.json` → `build.py`가 `__DONGS__`에 넣습니다. 출처: 통계청 SGIS(공공누리 제1유형)·브이월드(CC BY 4.0) 가공값.
- **자차 실측(2026-12-21)** — `자차`로 설정된 사람에 한해, 상위 3개 후보 역 각각을 「뭐타」의 `motta-navi` Worker(`https://motta-navi.bnm1347-hue.workers.dev/directions?origin=lng,lat&destination=lng,lat`)로 병렬 조회해 카카오모빌리티 도로 거리·실시간 교통 반영 주행시간(+주차 4분)으로 시간을 바꿔 보여 줍니다. 화면에는 작게 **`실측`** 배지(카카오모빌리티 도로 기준)가 붙고, 실패·한도 초과·지연(5.5초)이면 조용히 기존 평균속도 추정치로 폴백하며 **`추정`** 배지가 붙습니다. 같은 `(출발 좌표 → 후보 좌표)` 쌍은 메모리 + `sessionStorage['eodiseo.navi.v1']`(30분)에 캐시해 중복 호출이 0회입니다. Worker CORS는 `https://bnm1347-hue.github.io`(와 localhost)를 허용합니다.
- **친구 초대·양방향 동기화(2026-12-21)** — Cloudflare Worker `eodiseo-sync`(`https://eodiseo-sync.bnm1347-hue.workers.dev`) + KV 네임스페이스 `eodiseo-sync-friends`(바인딩 `EODISEO_KV`). 소스는 `workers/eodiseo-sync/`(워크스페이스 루트). 비밀번호·실명·이메일 없이 랜덤 기기 토큰(`localStorage['eodiseo.owner.v1']`, `ownerId`)과 닉네임·출발지·이동수단만 저장합니다. `POST /invite/create`(TTL 30일) → `?invite=<inviteId>` 링크 공유 → 친구가 `POST /invite/accept`로 수락하면 **양쪽 친구 목록(KV)에 동시 등록**되고, `GET /friends?ownerId=`, `DELETE /friends?ownerId=&friendId=`, 미리보기 `GET /invite?id=` 를 씁니다. `내 정보 > 내 친구`의 `새로고침`으로 다시 받거나 화면을 열 때 자동 동기화합니다. 서버 오류·오프라인이면 예전 0원 Base64 링크(`?invite=<base64>`, 연 기기에만 등록)로 조용히 폴백합니다.
- **내 위치(GPS) 버튼(2026-12-21)** — `찾기` 첫 번째 행(나)의 출발지 입력칸 옆 라인 GPS 아이콘 `내 위치` 버튼. 누르면 `navigator.geolocation.getCurrentPosition`으로 받은 좌표에서 가장 가까운 내장 역(1.5km 이내) 또는 전국 동네 사전(6km 이내)을 찾아 첫 번째 행 출발지를 채우고, 실제 GPS 좌표(`sessionStorage['eodiseo.gps.v1']`, 6시간)를 출발 좌표로 씁니다. 권한 거부(1)·위치 확인 불가(2)·시간 초과(3)·미지원 환경은 상단 토스트로 안내합니다.
