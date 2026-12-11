# 롱스네이크 DAILY TOOLS

브라우저에서만 동작하는 무료 유틸리티 23종입니다. 서버·DB·API 키가 없고, 정적 파일만으로 돌아갑니다.

- 라이브: https://jackdinealkim.github.io/daily-tools/
- 저장소: https://github.com/JackDinealKIM/daily-tools

## 구성

```
index.html                         도구 허브 (분류·소개·기준·FAQ)
privacy.html                       개인정보 처리방침
01-image-cleaner/index.html        이미지 세탁기 (EXIF 삭제·리사이즈·압축)
01-image-cleaner/app.js
02-image-blur/index.html           사진 모자이크 · 블러 (영역 지정·덮기)
02-image-blur/app.js
03-pdf-tools/index.html            PDF 합치기·분할·이미지→PDF
03-pdf-tools/app.js
04-qr-generator/index.html         QR 생성 (링크·텍스트·와이파이)
04-qr-generator/app.js
05-salary-calculator/index.html    2026 연봉 실수령액
05-salary-calculator/app.js
06-freelance-vat/index.html        3.3% 원천징수 · 부가세
06-freelance-vat/app.js
07-severance-unemployment/index.html  퇴직금·실업급여·주휴수당
07-severance-unemployment/app.js
08-realestate-calc/index.html      전월세 전환율·중개수수료
08-realestate-calc/app.js
09-char-counter/index.html         글자수·바이트·원고지
09-char-counter/app.js
10-korean-amount/index.html        숫자 → 한글 금액
10-korean-amount/app.js
11-stamp-maker/index.html          전자도장·서명 PNG
11-stamp-maker/app.js
12-unit-date-calc/index.html       평수·퍼센트·만 나이·영업일
12-unit-date-calc/app.js
13-loan-interest-calc/index.html   대출 이자·상환 비교 (원리금균등·원금균등·만기일시)
13-loan-interest-calc/app.js
14-image-crop-convert/index.html   이미지 포맷 변환·비율 크롭
14-image-crop-convert/app.js
15-text-diff-cleaner/index.html    텍스트 비교(Diff)·줄 정리
15-text-diff-cleaner/app.js
16-savings-interest-calc/index.html 예금·적금 이자·복리
16-savings-interest-calc/app.js
17-margin-calculator/index.html    스마트스토어·쿠팡 마진율·손익분기
17-margin-calculator/app.js
18-overseas-stock-tax/index.html   해외주식 양도소득세·손익통산·연말 절세
18-overseas-stock-tax/app.js
19-annual-leave-calc/index.html    연차 발생일수(입사일·회계연도)·미사용 연차수당
19-annual-leave-calc/app.js
20-card-deduction-calc/index.html  2026 연말정산 카드 소득공제(문턱·한도·추가공제)
20-card-deduction-calc/app.js
21-car-tax-calc/index.html         2026 자동차세(차령 경감·연납 할인)·자동차 취득세
21-car-tax-calc/app.js
22-rent-tax-credit/index.html     2026 월세액 세액공제(17%·15%·1,000만 원 한도·요건 진단)
22-rent-tax-credit/app.js
23-dual-income-tax/index.html     2026 맞벌이 부부 절세 시뮬레이터(몰아주기 3종 비교·최적 분할)
23-dual-income-tax/app.js
assets/css/tools.css               공용 스타일 (화이트 + 딥 블루)
assets/fonts/*.woff2               Pretendard 가변 폰트 (한글 서브셋)
assets/vendor/pdf-lib.min.js       PDF 처리 (pdf-lib 1.17.1, MIT)
assets/vendor/qrcode-generator.js  QR 인코딩 (qrcode-generator 1.4.4, MIT)
sitemap.xml · robots.txt · llms.txt
```

## 도구별 핵심

| # | 도구 | 처리 방식 |
| --- | --- | --- |
| 01 | 이미지 세탁기 | Canvas 재인코딩으로 EXIF·GPS·XMP 제거, 결과 바이트 재검사, ZIP |
| 02 | 사진 모자이크 | 영역 지정 → 픽셀화·가우시안 블러·단색, 원본 해상도 저장 |
| 03 | PDF 도구 | pdf-lib로 병합·페이지 추출·페이지별 ZIP·이미지→A4 |
| 04 | QR 생성기 | qrcode-generator(UTF-8) → Canvas PNG / SVG path |
| 05 | 연봉 실수령액 | 2026 4대보험 요율 + 근로소득공제·기본공제·세액공제 |
| 06 | 3.3%·부가세 | 0.967 나눗셈 역산, 공급가액↔합계(1.1) |
| 07 | 퇴직금·실업급여 | 평균임금·소정급여일수·2026 상하한(68,100/66,048) |
| 08 | 전월세·복비 | 법정 전환율(기준금리+2%), 2021 중개보수 상한요율표 |
| 09 | 글자수 | 공백 포함/제외, UTF-8 정확·EUC-KR 추정, 200자 원고지 |
| 10 | 한글 금액 | 만·억·조 4자리 그룹, '금 … 원정' 표기 |
| 11 | 도장·서명 | Canvas 도장(원형·사각), 서명 여백 자동 크롭 |
| 12 | 평수·날짜 | 1평=3.305785㎡, 2026 공휴일 22일 영업일 |
| 13 | 대출 상환 | 원리금균등·원금균등·만기일시 3종 비교, 거치기간, 회차별 스케줄, 중도상환수수료 |
| 14 | 이미지 변환·크롭 | Canvas 재인코딩으로 WebP·PNG·JPG, 비율 프리셋 + 드래그 크롭 |
| 15 | 텍스트 Diff | LCS 줄 비교 + 삭제·추가 짝지어 변경 표시, 중복·빈 줄 정리·정렬 |
| 16 | 예금·적금 이자 | 단리·월복리 비교, 15.4% 원천징수, 세후 만기액, 목표 역산 |
| 17 | 마진율·손익분기 | Npay 등급·판매수수료 + 쿠팡 카테고리 요율(+부가세), 채널 3종 비교, 손익분기·목표 마진 역산 |
| 18 | 해외주식 양도세 | 손익통산 → 250만 원 공제 → 22%(소득 20%+지방 2%), 연말 손실 확정·공제 한도 채우기 시뮬 |
| 19 | 연차·연차수당 | 1년 미만 월차 11일 + 1년 15일 + 2년마다 가산(25일 상한), 회계연도 첫해 15×재직일/365, 퇴사 정산 유리 기준, 통상임금 209시간 |
| 20 | 카드 소득공제 | 총급여 25% 문턱을 낮은 공제율부터 차감(신용 15%·체크 30%·문화 30%·전통시장 40%·대중교통 40%), 자녀 수별 기본한도(300·350·400만/250·275·300만) + 추가한도(300만/200만), 4구간 진단·100만 원 비교 |
| 21 | 자동차세·취득세 | 지방세법 제127·128조 세율·차령 경감·연납 공제(1월 334/365, 3월 275/365, 6월 2기분 5%, 9월 92/184), 지방교육세 30%(비영업용만), 취득세 7/4/5/4% + 경차 75만·전기 140만·다자녀 감면 |
| 22 | 월세 세액공제 | 조특법 제95조의2, 총급여 8,000만 이하 17%/15%·1,000만 원 한도, 2026 주말부부 배우자 별도 공제 합산 1,000만, 다자녀 100㎡, 무주택·전입·면적/기준시가 요건 진단, 현금영수증 30% 비교 |
| 23 | 맞벌이 절세 | 인적공제·자녀세액공제·의료비·카드 소득공제를 부부에 배분하는 조합 전수 비교(고소득 몰아주기·저소득 몰아주기·최적), 결정세액 0원으로 버려지는 세액공제 계산, 12월 카드·병원비·연금계좌 액션 |

## 배포

정적 파일이므로 `main` 브랜치 루트를 GitHub Pages 소스로 두면 그대로 서빙됩니다. 빌드 단계는 없습니다.

## 검증

Playwright(Chromium)로 데스크톱 1440×900 · 모바일 390×844에서 확인합니다.

- 23개 URL HTTP 200, 콘솔 에러 0건, 4xx 자산 0건, 가로 스크롤 0px, Pretendard 로드
- 페이지별 canonical·OG·WebApplication/FAQPage/BreadcrumbList JSON-LD, H1 1개, FAQ 6문항 이상
- 01: 실제 EXIF/GPS JPEG·회전 JPEG·PNG·WebP 변환, 결과 0건 재검사, ZIP
- 02: 영역 지정 → 모자이크·블러·단색 적용, 되돌리기, PNG 저장 해상도 일치
- 03: 4쪽+3쪽 PDF 병합(7쪽), 짝수 페이지만 추출(2쪽), 페이지별 ZIP(4개), 이미지 2장→A4 2쪽
- 04: 링크 https 자동 보정, 와이파이 문자열 형식, PNG·SVG 산출
- 05: 연봉 5,000만·식대 20만·부양가족 2 → 월 3,568,465원 (국민연금 188,416 등 항목 일치)
- 06: 100만→967,000 / 967,000→100만 역산, 부가세 100만→110만
- 07: 하한 66,048원, 가입 3년 180일, 50세 이상 210일, 주휴 41,280원
- 08: 2억 전환 875,000원, 매매 5억 200만·전세 5억 150만·월세 복비 48만
- 09: 공백 포함 11자·제외 10자·UTF-8 31B, 제한 초과 표시
- 10: 1,500,000 → 금 일백오십만 원정, 123,456,789 표기
- 11: 도장 PNG RGBA·투명 배경, 서명 크롭 저장
- 12: 84㎡ → 25.41평, 할인 19,900×30% → 13,930원, 영업일 계산
- 13: 1억·5%·30년 → 원리금균등 536,822원·총이자 93,255,588 / 원금균등 694,445원·75,208,275 / 만기일시 150,000,120, 거치 12개월 544,860원
- 14: 1200×900 PNG → WebP·PNG·JPG 저장, 1:1·4:5·16:9·3.5:4.5 크롭 좌표, 저장 파일 포맷·해상도 일치
- 15: 예시 약관 비교(추가 2·변경 4·동일 4), 중복·빈 줄·공백 정리, 가나다 정렬, 클립보드 복사
- 19: 2024-03-01 입사·2026-12-07 기준 → 입사일 41일 vs 회계연도 38.6일(2.4일 차), 월 350만·잔여 7일 → 937,797원, 1년 미만 10개월 10일, 21년 근속 426일·25일 상한, 퇴사 모드·5인 미만 경고·복사 확인
- 20: 5,000만·자녀 1명(신용 1,800/체크 600/전통 180/대중 120/문화 80만) → 문턱 1,250만, 한도 전 406만 5,000원, 최종 4,065,000원·절세 670,725원 / 7,200만 원 문화체육 30% 제외 확인(3,750,000원) / 8,000만 문턱 근접(600,000원) / 6,000만·자녀 2명 한도 도달(5,700,000원) / 100만 원 추가 시 15만·30만·30만·40만 비교, 4구간 진단·복사 확인
- 21: 1,999cc·2022년 상반기 → 연 441,780원(본세 339,830+교육세 101,950), 1월 연납 421,577원(절감 20,203) / 하반기 등록 시 1기분 233,883·2기분 220,890 / 전기차 130,000원·경차 998cc 2020년 77,844원 / 취득세 3,500만 7% 2,450,000원, 경차 4% 1,600만 전액 감면 0원, 전기차 140만 감면 1,750,000원, 다자녀 3자녀 1,050,000원 / 파이썬 교차검증 451/451
- 23: 7,000만·4,000만·자녀 3·부모님 2·의료비 500만 → 시나리오1 4,042,804 / 시나리오2 5,012,739(아내 0원·세액공제 936,560 소멸) / 최적 3,907,804(남편 3,037,739 + 아내 870,065), 소득 2배 차이 5,981,779·7,101,714·5,801,779, 육아휴직 배우자 경고, FAQ 15문 화면·JSON-LD 일치, 파이썬 독립 모델·경계값 교차검증 3,057/3,057

## 브랜드

LONGSNAKE(롱스네이크) · longsnake.kr@gmail.com · https://open.kakao.com/o/sjAtvLKh
