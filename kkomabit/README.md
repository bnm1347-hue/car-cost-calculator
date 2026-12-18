# 꼬마빛 · 1~3세 오감 놀이 (PWA)

아이폰 홈 화면에 추가해서 앱처럼 쓰는 웹앱입니다.
https://bnm1347-hue.github.io/car-cost-calculator/kkomabit/

- 화면·소리 원본: 워크스페이스 `mini-apps/baby-sense/` (index.html + sounds 25개)
- 배포본 생성: `work-tmp/kkomabit-web/build.py` → `work-tmp/kkomabit-web/site/` → 이 폴더로 복사
- 오프라인: `sw.js`가 앱 셸(HTML·아이콘·소리 25개, 약 0.5MB)을 설치 때 모두 캐시. 한 번 열면 인터넷 없이도 열리고 소리가 납니다.
- 아이콘: `work-tmp/kkomabit-web/make_web_icons.py` (안드로이드 앱 아이콘과 같은 달·별·물방울 아트를 PIL로 다시 그림)
- 아이폰: Safari 공유 → '홈 화면에 추가'. 상태바는 부모 화면에서 크림색 `#FFF3E4`, 놀이 화면에서 밤색 `#0a101d`(낮 테마는 `#eaf4ff`)로 바뀝니다.

업데이트할 때는 `sw.js`의 `VERSION`을 올려야 기기에 남은 옛 캐시가 지워집니다.
