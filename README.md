# 오늘의 뉴스 10

많이 본 경제, 증시·금리, 반도체, AI·IT, 제약·바이오, F&B, 전기전자 뉴스를 10개씩 보여주는 웹앱입니다.

https://ylyh5091-commits.github.io/econ-news-10/

## 이 PC에서 보기

`start.cmd`를 두 번 누르면 브라우저가 열립니다. 목록이 10분 이상 지났으면 새로 모읍니다. 설치할 프로그램은 없습니다.

## 구성

- `sources.json`: 순위를 가져오는 신문과 페이지에서 순위를 찾는 규칙, 반도체 기사를 고르는 낱말(`match`)
- `collect.ps1`: 순위를 모아 `web/data/`에 `news.json`(경제), `market.json`(증시·금리), `chips.json`(반도체), `ai.json`(AI·IT), `pharma.json`(제약·바이오), `graphic.json`(그래픽), `food.json`(F&B), `electronics.json`(전기전자), `infographic.json`(인포그래픽)을 만듭니다. 화학(`chem.json`)은 보류 중이라 `sources.json`에 `"paused": true`로 규칙만 남아 있습니다
- `web/`: 화면(홈 화면에 추가할 수 있는 웹앱)
- `serve.ps1`: 이 PC 전용 미리보기 서버
- `.github/workflows/publish.yml`: 30분마다 모아 GitHub Pages에 올립니다

## 휴대폰에서 쓰도록 올리기

1. GitHub에 저장소를 만들고 이 폴더를 `main` 브랜치로 올립니다.
2. 저장소의 Settings > Pages에서 Source를 **GitHub Actions**로 바꿉니다.
3. Actions > publish > Run workflow를 누르면 주소가 나옵니다.
4. 휴대폰에서 그 주소를 열고 홈 화면에 추가합니다.

## 알아둘 점

- 신문사가 접속을 거부하거나 페이지 모양을 바꾸면 그 신문의 마지막 순위(`web/data/lists.json`)를 24시간까지 대신 쓰고, 그 뒤에는 그 신문만 빠집니다. 앱 아래 ‘순위는 이렇게 정합니다’에서 빠진 신문을 볼 수 있고, `sources.json`의 규칙을 고치면 됩니다.
- 그래픽·인포그래픽 탭과 ‘이 앱 공유하기’ 버튼은 평소에 숨겨져 있고, 앱 제목을 빠르게 다섯 번 누른 기기에서만 나옵니다. 눈에 띄지 않게 할 뿐 잠금은 아닙니다.
- 날씨(`web/weather.js`)는 이용자의 브라우저가 Open-Meteo에서 바로 받습니다. 무료 이용은 비영리만 허용되므로, 광고나 유료화를 하기 전에 유료 요금제나 다른 자료로 바꿔야 합니다.
- 10위 아래 피스타치오에서 나오는 좋은 말(`CHEERS`)과 잊지 말아야 할 날(`DAYS`, 음력은 `LUNAR_DAYS`)은 `web/app.js` 위쪽에서 고칩니다. 명세서 문구는 `web/index.html`, 그림은 `web/friends.svg`에 있습니다.
- 증시·금리 탭 위쪽 수치는 `sources.json`의 `figures`에 적힌 대로 한국은행 ECOS(주가지수, 환율, 금리, 물가, 성장률, 실업률), 뉴욕 연방준비은행(미국 금리), 공개 시세 자료 currency-api(금)에서 받아 `web/data/figures.json`에 담습니다. 하루 한 번 나오는 값이며 실시간이 아닙니다. 지금은 한국은행의 시험용 키(`sample`)를 쓰므로, ECOS에서 무료 인증키를 받아 저장소 Secrets에 `ECOS_KEY`로 넣는 것이 안전합니다.
- 네이버, 네이트, 아시아경제는 robots.txt로 자동 수집을 막아 두어 쓰지 않습니다.
- 기사 본문과 사진은 저장하거나 보여주지 않습니다. 광고나 유료화 등 영리 목적으로 출시하기 전에는 각 신문사의 이용 조건을 확인하고 제휴나 허락을 받아야 합니다.
