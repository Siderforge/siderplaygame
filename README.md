# MANJO 만조: 5v5 전술 슈팅

브라우저에서 하는 오리지널 1인칭 전술 슈팅 게임입니다. 이름, 인물, 무기, 맵, 소리를 모두 새로 만들었습니다.

## 다른 웹호스팅에 올리기
이 폴더를 통째로 GitHub Pages 같은 정적 호스팅에 올리면 됩니다. 그때는 PeerJS(WebRTC)로 친구와 연결합니다.
내 컴퓨터에서 보려면 폴더에서 `npx http-server`를 실행하고 나온 주소를 여세요. `index.html`을 더블클릭하면 열리지 않습니다.

## 파일
- `src/data.js` 무기, 인물, 돈, 시간 수치 (밸런스는 여기)
- `src/map.js` 맵 "소금나루", 충돌, 길찾기
- `src/sim.js` 라운드 규칙과 봇
- `src/view.js`, `src/models.js` 3D 화면과 모형
- `src/audio.js` 합성 소리
- `src/net.js` 친구 연결
- `src/main.js` 조작과 화면 표시
- `src/build.js`, `src/world.js` 건물과 소품 모형, 구운 조명 좌표
- `img/` 코드로 만든 벽, 바닥, 하늘 그림과 미리 계산한 조명
- `lib/` three.js r186 (MIT), PeerJS 1.5.5 (MIT)

휴대폰에서도 됩니다. 포인트와 스킨은 그 브라우저에만 저장됩니다.
방장의 브라우저가 경기를 계산하므로 방장이 나가면 경기가 끝납니다.
