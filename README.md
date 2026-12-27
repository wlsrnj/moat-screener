# 해자 스크리너

미국과 한국 상장사를 경제적 해자와 주가로 거르는 페이지입니다: https://wlsrnj.github.io/moat-screener/

- `index.html`, `calc.js`: 화면과 계산. 조건을 바꾸면 브라우저가 바로 다시 계산합니다.
- `companies.json`, `d/`, `out.json`: 공시로 만든 회사 자료. 분기마다 새로 만듭니다.
- `prices.json`: 시가총액과 1년 등락. `.github/workflows/daily.yml`이 거래일마다 갱신합니다.
- `node test.js`: 계산과 자료 시험.

투자 권유가 아닙니다.
