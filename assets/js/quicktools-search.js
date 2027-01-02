/*!
 * 퀵툴즈(QuickTools) 실시간 검색 + 속성 교차 필터 — 홈·카테고리 허브 공용 (2026-12-25 IA 개편)
 * 카탈로그·속성 데이터는 build_quicktools_hub_v2.py가 quicktools_hub_data.py에서 생성합니다.
 * 속성 필터 3종은 모두 페이지 근거로 분류된 속성(연도 표기·역산/시뮬 기능·저장/공유 기능)만 씁니다.
 */
(function () {
  'use strict';

  var DATA = {"cats":[{"key":"tax","slug":"tax","label":"세금·연말정산"},{"key":"realestate","slug":"realestate","label":"부동산·대출"},{"key":"salary","slug":"salary","label":"직장·급여·육아"},{"key":"asset-tax","slug":"asset-tax","label":"재산·증여·상속"},{"key":"image-pdf","slug":"image-pdf","label":"이미지·PDF"},{"key":"life-docs","slug":"life-docs","label":"문서·생활·판매"}],"tools":[{"no":"01","dir":"01-image-cleaner","cat":"image-pdf","name":"이미지 세탁기 · 압축기","desc":"사진의 EXIF(GPS 위치·기기·촬영일시)를 지우고 미세 노이즈·미세 크롭·재인코딩으로 파일을 새로 만들어 용량을 줄이며, 전·후 SHA-256 해시와 dHash 차이를 보여 줍니다.","keys":"사진 exif gps 위치정보 제거 삭제 메타데이터 청소 용량 줄이기 압축 리사이즈 jpg png webp 이미지 세탁 세탁기 해시 sha256 dhash 지각해시 노이즈 크롭 재인코딩","attrs":["fileout"]},{"no":"02","dir":"02-image-blur","cat":"image-pdf","name":"사진 모자이크 · 블러 처리기","desc":"얼굴·번호판·주소를 모자이크·블러·단색으로 가리고 원본 해상도 PNG·JPEG로 저장합니다.","keys":"사진 모자이크 블러 가리기 얼굴 번호판 주소 계좌번호 흐리기 픽셀화 가림","attrs":["fileout"]},{"no":"03","dir":"03-pdf-tools","cat":"image-pdf","name":"PDF 합치기 · 분할 · 이미지→PDF","desc":"여러 PDF를 순서대로 묶고, 필요한 페이지만 뽑거나 나누고, 사진을 A4 PDF로 만듭니다.","keys":"pdf 합치기 병합 분할 자르기 페이지 추출 이미지 사진 a4 변환 pdf-lib","attrs":["fileout"]},{"no":"04","dir":"04-qr-generator","cat":"life-docs","name":"무료 QR코드 생성기","desc":"링크·텍스트·와이파이를 QR로 만들고 크기·여백·색을 조절해 PNG·SVG로 저장합니다.","keys":"qr qr코드 큐알 코드 생성기 만들기 링크 와이파이 wifi 텍스트 png svg","attrs":["fileout"]},{"no":"05","dir":"05-salary-calculator","cat":"salary","name":"2026 연봉 실수령액 계산기","desc":"2026년 4대보험 요율과 근로소득세·지방소득세를 빼고 월 실수령액과 연봉별 비교표를 보여 줍니다.","keys":"연봉 실수령액 월급 세후 월급계산기 세전 4대보험 국민연금 건강보험 고용보험 근로소득세 식대 비과세 연봉계산기","attrs":["year2026"]},{"no":"06","dir":"06-freelance-vat","cat":"tax","name":"프리랜서 원천징수 3.3%·2.2% · 부가세 계산기","desc":"2026년 3.3%, 2027년부터 2.2% 원천징수를 세전↔세후로 역산하고 부가세 포함가를 분리합니다.","keys":"프리랜서 3.3% 2.2% 원천징수 부가세 vat 세전 세후 역산 사업소득 용역","attrs":["year2026","revsim"]},{"no":"07","dir":"07-severance-unemployment","cat":"salary","name":"퇴직금 · 실업급여 · 주휴수당 계산기","desc":"재직일수와 평균임금으로 퇴직금, 고용보험 가입기간으로 실업급여, 시급으로 주휴수당을 계산합니다.","keys":"퇴직금 실업급여 구직급여 주휴수당 퇴사 퇴직 정산 평균임금","attrs":["year2026"]},{"no":"08","dir":"08-realestate-calc","cat":"realestate","name":"전월세 전환율 · 중개수수료 계산기","desc":"법정 전환율 상한으로 전세↔월세를 환산하고 매매·전월세 중개보수 상한을 계산합니다.","keys":"전월세 전환율 전세 월세 환산 중개수수료 복비 중개보수 전세보증금","attrs":[]},{"no":"09","dir":"09-char-counter","cat":"life-docs","name":"자소서 · 블로그 글자수 · 바이트 세기","desc":"공백 포함·제외 글자수, UTF-8·EUC-KR 바이트, 200자 원고지 매수, 자소서 제한 대비를 셉니다.","keys":"글자수 세기 자소서 블로그 바이트 원고지 단어수 네이버 분량 글자수세기","attrs":[]},{"no":"10","dir":"10-korean-amount","cat":"life-docs","name":"숫자 → 한글 금액 변환기","desc":"1500000을 '금 일백오십만 원정'처럼 계약서·견적서 표기로 바꿔 복사합니다.","keys":"한글 금액 숫자 변환 계약서 견적서 일금 원정 돈 금액표기","attrs":[]},{"no":"11","dir":"11-stamp-maker","cat":"life-docs","name":"투명 전자도장 · 서명 PNG 생성기","desc":"이름으로 원형·사각 도장을 만들거나 화면에 서명을 그려 투명 PNG로 내려받습니다.","keys":"도장 전자도장 직인 서명 사인 png 투명 만들기 계약서","attrs":["fileout"]},{"no":"12","dir":"12-unit-date-calc","cat":"life-docs","name":"평수↔㎡ · 퍼센트 · 만 나이 계산기","desc":"평↔제곱미터, 할인율·증감률·비율, 2026년 공휴일 제외 영업일, 만 나이·D-day를 계산합니다.","keys":"평수 평 ㎡ 제곱미터 퍼센트 할인율 증감률 비율 만나이 영업일 디데이 d-day 날짜 계산기","attrs":["year2026"]},{"no":"13","dir":"13-loan-interest-calc","cat":"realestate","name":"대출 이자 · 상환 계산기","desc":"원리금균등·원금균등·만기일시를 비교하고 회차별 상환표와 중도상환수수료를 계산합니다.","keys":"대출 이자 상환 계산기 원리금균등 원금균등 만기일시 금리 중도상환수수료 대출상환","attrs":[]},{"no":"14","dir":"14-image-crop-convert","cat":"image-pdf","name":"이미지 포맷 변환 · 비율 크롭기","desc":"WebP·PNG·JPG를 서로 바꾸고 인스타·유튜브·증명사진 비율로 잘라 바로 저장합니다.","keys":"이미지 변환 포맷 webp png jpg 크롭 자르기 증명사진 인스타 비율 리사이즈","attrs":["fileout"]},{"no":"15","dir":"15-text-diff-cleaner","cat":"life-docs","name":"텍스트 비교 · 줄 정리기","desc":"두 글의 다른 줄을 표시하고 중복 줄·빈 줄 삭제, 정렬, 앞뒤 공백 정리를 합니다.","keys":"텍스트 비교 diff 줄 정리 중복 제거 빈줄 정렬 공백 제거 문장비교","attrs":[]},{"no":"16","dir":"16-savings-interest-calc","cat":"realestate","name":"예금 · 적금 이자 계산기","desc":"단리·월복리를 비교하고 15.4% 세금을 뺀 세후 만기 수령액과 목표 금액 역산을 보여 줍니다.","keys":"예금 적금 이자 계산기 단리 월복리 세후 이자율 금리 목돈 적립","attrs":["revsim"]},{"no":"17","dir":"17-margin-calculator","cat":"life-docs","name":"스마트스토어 · 쿠팡 마진율 계산기","desc":"수수료·부가세를 뺀 한 건 순이익과 실질 마진율, 손익분기·목표 마진 판매가를 계산합니다.","keys":"마진율 마진 계산기 스마트스토어 쿠팡 수수료 판매가 손익분기 부가세 셀러 온라인판매","attrs":["revsim"]},{"no":"18","dir":"18-overseas-stock-tax","cat":"tax","name":"해외주식 양도소득세 계산기","desc":"250만 원 공제와 22% 세율로 손익통산 후 양도소득세를 계산하고 연말 절세 시나리오를 보여 줍니다.","keys":"해외주식 양도소득세 양도세 미국주식 250만원 손익통산 22% 절세 연말","attrs":["year2026","revsim"]},{"no":"19","dir":"19-annual-leave-calc","cat":"salary","name":"연차 · 미사용 연차수당 계산기","desc":"입사일·회계연도 기준 연차 발생일수를 비교하고 남은 연차수당을 계산합니다.","keys":"연차 연차수당 미사용 연차 계산기 회계연도 입사일 퇴사 정산 월차","attrs":["year2026"]},{"no":"20","dir":"20-card-deduction-calc","cat":"tax","name":"2026 연말정산 카드 소득공제 계산기","desc":"총급여 25% 문턱과 자녀 수별 한도를 반영해 신용·체크카드 소득공제와 12월 결제 전략을 계산합니다.","keys":"연말정산 카드 소득공제 신용카드 체크카드 현금영수증 전통시장 대중교통 문화체육 자녀 한도 절세액","attrs":["year2026"]},{"no":"21","dir":"21-car-tax-calc","cat":"asset-tax","name":"자동차세 연납 · 자동차 취득세 계산기","desc":"배기량·차령으로 자동차세와 연납 공제액을, 차종·가격으로 자동차 취득세와 감면을 계산합니다.","keys":"자동차세 연납 자동차 취득세 자동차세 계산기 배기량 경차 전기차 감면 차령","attrs":["year2026"]},{"no":"22","dir":"22-rent-tax-credit","cat":"tax","name":"2026 월세 세액공제 계산기","desc":"월세 17%·15% 세액공제와 요건 진단, 월세 현금영수증 소득공제 비교를 계산합니다.","keys":"월세 세액공제 월세 공제 17% 15% 무주택 전입신고 현금영수증 연말정산","attrs":["year2026"]},{"no":"23","dir":"23-dual-income-tax","cat":"tax","name":"맞벌이 부부 절세 시뮬레이터","desc":"부양가족·의료비·카드 배분에 따른 부부 합산 세금을 비교해 몰아주기 최적안을 찾습니다.","keys":"맞벌이 부부 연말정산 절세 몰아주기 부양가족 의료비 자녀세액공제 부부","attrs":["year2026","revsim"]},{"no":"24","dir":"24-pension-irp-tax-credit","cat":"tax","name":"연금저축 · IRP 세액공제 계산기","desc":"900만 원 한도와 16.5%·13.2% 공제율로 세액공제를 계산하고 12월 추가납입 순서를 안내합니다.","keys":"연금저축 irp 세액공제 노후 연금 12월 추가납입 900만원 isa 전환 연말정산","attrs":["year2026","revsim"]},{"no":"25","dir":"25-house-acquisition-tax","cat":"asset-tax","name":"부동산 취득세 계산기","desc":"주택 매매 1~3%, 다주택 8%·12% 중과, 생애최초 감면을 반영해 취득세를 계산합니다.","keys":"부동산 취득세 집 살때 취득세 다주택 중과 생애최초 감면 조정대상지역 지방교육세 농어촌특별세","attrs":["year2026"]},{"no":"26","dir":"26-capital-gains-tax","cat":"asset-tax","name":"부동산 양도소득세 계산기","desc":"1세대 1주택 12억 안분, 장기보유특별공제 80%, 다주택 중과를 반영해 양도세를 계산합니다.","keys":"부동산 양도소득세 양도세 집 팔때 12억 안분 장기보유특별공제 장특공 다주택 중과","attrs":["year2026"]},{"no":"27","dir":"27-gift-tax-calc","cat":"asset-tax","name":"증여세 계산기","desc":"배우자 6억·자녀 5천만 공제, 혼인·출산 1억, 세대생략 30% 할증을 반영해 증여세를 계산합니다.","keys":"증여세 증여 재산 증여 부모 자녀 배우자 공제 혼인 출산 세대생략 할증","attrs":["year2026"]},{"no":"28","dir":"28-inheritance-tax-calc","cat":"asset-tax","name":"상속세 계산기","desc":"일괄 5억·배우자 5~30억·동거주택 6억 공제와 세대생략 할증을 반영해 상속세를 계산합니다.","keys":"상속세 상속 물려받기 일괄공제 배우자 공제 동거주택 금융재산 세대생략 할증 분납","attrs":["year2026"]},{"no":"29","dir":"29-health-insurance-calc","cat":"salary","name":"건강보험료 · 피부양자 계산기","desc":"직장·지역 건강보험료와 피부양자 자격 판정, 임의계속가입 비교를 계산합니다.","keys":"건강보험료 피부양자 자격 임의계속가입 지역가입자 소득월액 장기요양보험료 보험료","attrs":["year2026"]},{"no":"30","dir":"30-national-pension-calc","cat":"salary","name":"국민연금 예상 수령액 · 조기·연기 손익분기","desc":"출생연도·소득·가입기간으로 예상 연금액을 계산하고 조기·연기 수령의 손익분기를 비교합니다.","keys":"국민연금 예상 수령액 연금 조기연금 연기연금 손익분기 노령연금 소득대체율 가입기간","attrs":["year2026"]},{"no":"31","dir":"31-comprehensive-income-tax","cat":"tax","name":"종합소득세 계산기 · 환급·추가납부","desc":"프리랜서 3.3%·단순경비율과 8단계 세율로 5월 환급·추가납부액과 투잡 한계세율을 계산합니다.","keys":"종합소득세 5월 환급 추가납부 소득세 프리랜서 사업자 단순경비율 노란우산 투잡","attrs":["year2026","revsim"]},{"no":"32","dir":"32-subscription-score-calc","cat":"realestate","name":"청약가점 계산기 · 배우자 통장 합산","desc":"무주택기간·부양가족·청약통장 가입기간 점수와 배우자 통장 50% 합산을 계산합니다.","keys":"청약가점 청약 아파트 무주택 부양가족 청약통장 가입기간 배우자 통장 합산","attrs":["year2026","revsim"]},{"no":"33","dir":"33-parental-leave-calc","cat":"salary","name":"육아휴직급여 계산기 · 6+6 부모함께","desc":"일반·6+6·한부모 육아휴직 급여를 월별로 계산하고 부부 합산 혜택을 비교합니다.","keys":"육아휴직 육아휴직급여 6+6 부모함께육아휴직 한부모 출산 휴직 급여 계산기","attrs":["year2026","revsim"]},{"no":"34","dir":"34-dsr-limit-calc","cat":"realestate","name":"스트레스 DSR 계산기 · 주택담보대출 한도","desc":"스트레스 금리와 DSR 40%로 주택담보대출 한도와 월 상환액을 계산합니다.","keys":"스트레스 dsr 주택담보대출 주담대 한도 대출한도 대출 규제 신용대출 3단계","attrs":["year2026","revsim"]},{"no":"35","dir":"35-url-notepad","cat":"life-docs","name":"URL 임시 메모장 · 주소창 압축 저장","desc":"제목·본문을 압축해 주소창(#z=…)에 담아 링크로 복원하는 서버 없는 메모장입니다.","keys":"메모장 url 메모 임시 메모 주소창 링크 마크다운 서버없는 압축","attrs":["fileout"]},{"no":"36","dir":"36-split-bill-calc","cat":"life-docs","name":"모임 더치페이 · 영수증 정산기","desc":"차수별 차등 분담·술 분리·최소 송금을 정리해 카톡 정산표를 만들어 줍니다.","keys":"더치페이 회식비 정산 영수증 정산 n빵 나눠내기 모임 송금 카톡","attrs":["fileout"]},{"no":"37","dir":"37-focus-timer","cat":"life-docs","name":"포커스 타이머 · 백색소음 & 세션 로그","desc":"뽀모도로·딥워크·스톱워치와 Web Audio 백색소음을 제공하고 세션 기록을 남깁니다.","keys":"포커스 타이머 뽀모도로 딥워크 스톱워치 백색소음 화이트노이즈 빗소리 모닥불 카페 소음 공부 타이머","attrs":["fileout"]},{"no":"38","dir":"38-jeonse-vs-wolse","cat":"realestate","name":"월세 vs 전세 총주거비 비교 시뮬레이터","desc":"전세대출 이자·자기자본 기회비용·보증보험료·월세 세액공제까지 넣어 2·4·6년 총주거비와 손익분기 금리·월세를 계산합니다.","keys":"월세 전세 비교 시뮬레이터 월세 vs 전세 총주거비 전세대출 이자 자기자본 기회비용 보증보험료 중개보수 월세 세액공제 손익분기 금리 월세","attrs":["year2026","revsim","fileout"]},{"no":"39","dir":"39-timer-clock-suite","cat":"life-docs","name":"타이머 · 스톱워치 · 세계시계 · D-day","desc":"다중 타이머·0.01초 스톱워치·랩타임 CSV·도시별 세계시계·D-day를 한 화면에서.","keys":"타이머 다중 타이머 스톱워치 랩타임 세계시계 시차 시간대 서머타임 디데이 d-day 카운트다운 전체화면 시계 알림 타이머 소리 시간 계산기","attrs":["revsim","fileout"]},{"no":"40","dir":"40-3d-classroom-attendance","cat":"life-docs","name":"3D 교실 출석체크 · 자리배치","desc":"3D 교실에서 학생 명단을 끌어다 자리에 앉히고 출석 현황·랜덤 배치·배치표 복사까지 하는 교실 도구입니다.","keys":"3d 교실 교실 자리배치 출석체크 자리 배치 학생 명단 학급 랜덤 배치 책상 배치 좌석 교사 담임 배치표 복사 초등학교 유치원 학원","attrs":[]},{"no":"41","dir":"41-3d-ladder-game","cat":"life-docs","name":"3D 사다리타기 게임 · 추첨","desc":"참가자 2~16명을 3D 사다리로 내려보내 당첨·벌칙을 정하고, 카메라 추적·컨페티·#z= 공유까지 하는 사다리타기 게임입니다.","keys":"3d 사다리타기 사다리타기 게임 사다리 게임 온라인 사다리타기 사다리 뽑기 추첨 제비뽑기 벌칙 정하기 점심 내기 팀 회식 경품 추첨 당첨 꽝 랜덤 모임 게임 3d ladder amidakuji","attrs":["fileout"]},{"no":"42","dir":"42-medical-edu-donation-tax","cat":"tax","name":"2026 연말정산 의료비·교육비·기부금 세액공제 계산기","desc":"총급여 3% 문턱과 700만 원 한도로 의료비·교육비·기부금·보장성보험료 세액공제를 계산하고 소득세·지방소득세를 나눠 보여 줍니다.","keys":"연말정산 의료비 세액공제 교육비 세액공제 기부금 세액공제 고향사랑기부금 40% 정치자금기부금 특례기부금 일반기부금 종교단체 보장성보험료 장애인전용 3% 문턱 700만원 난임시술비 미숙아 20% 30% 초등 1~2학년 예체능 학원비 대학생 900만 300만 표준세액공제 13만원 10년 이월 특별세액공제","attrs":["year2026","fileout"]},{"no":"43","dir":"43-pdf-privacy-watermark","cat":"image-pdf","name":"PDF 개인정보 가리기 · 워터마크 · 쪽 번호","desc":"PDF의 주민등록번호·전화번호·계좌번호·이메일을 자동으로 찾아 가리고, 한글 워터마크와 쪽 번호를 한 번에 넣어 새 PDF로 저장합니다.","keys":"PDF 개인정보 가리기 PDF 주민등록번호 가리기 PDF 마스킹 PDF 블랙박스 PDF 워터마크 PDF 쪽번호 넣기 PDF 페이지 번호 PDF 개인정보 삭제 PDF 전화번호 가리기 PDF 계좌번호 가리기 PDF 이메일 가리기 제출용 워터마크 대외비 사본 워터마크 이미지로 굳히기 완전히 지우기","attrs":["fileout"]},{"no":"44","dir":"44-property-tax-jongbuse","cat":"asset-tax","name":"2026 재산세 & 종합부동산세(종부세) 계산기 — 단독·부부 공동명의 비교","desc":"공시가격으로 2026년 재산세와 종부세·농어촌특별세를 계산하고 1세대 1주택 단독명의와 부부 공동명의(지분율)를 같은 화면에서 비교합니다.","keys":"재산세 계산기 종부세 계산기 종합부동산세 2026 재산세 공동명의 단독명의 비교 부부 공동명의 1주택 특례 공제할 재산세액 세부담상한 농어촌특별세 1세대 1주택 재산세 특례 공정시장가액비율 45% 12억 9억 공제 세액공제 80% 도시지역분 지방교육세 다주택 3주택 세율 법인 보유세","attrs":["year2026","revsim","fileout"]},{"no":"45","dir":"45-overtime-holiday-pay","cat":"salary","name":"2027 연장·야간·휴일근로수당 계산기 — 5인 이상·미만 비교","desc":"2027년 최저시급 10,700원과 근로기준법 제56조 가산율로 연장·야간·휴일근로수당을 계산하고 5인 이상과 5인 미만을 나란히 비교합니다. 하루 시간대 자동 분할과 포괄임금(고정 OT) 역검증, 2027년 4대보험 요율까지.","keys":"연장수당 야간수당 휴일수당 연장근로수당 야간근로수당 휴일근로수당 2027 최저시급 10700 최저임금 5인 이상 5인 미만 차이 5인 미만 연장수당 포괄임금 고정 OT 통상시급 월급제 연장수당 시급제 야간수당 연장 야간 중첩 휴일 8시간 초과 4대보험 요율 국민연금 10% 고용보험 2.0% 야간 알바 알바 수당","attrs":["revsim","fileout"]},{"no":"46","dir":"46-id-photo-maker","cat":"image-pdf","name":"여권·증명사진 규격 맞추기 · 4×6 인화 배치","desc":"대한민국 여권(413×531px·300DPI·500KB 이하)·반명함·명함판·미국·일본·중국 비자·온라인 이력서 7종 규격에 맞춰 자르고, 머리 길이 가이드선으로 정렬해 4×6 인화지 배치판으로 저장합니다.","keys":"여권사진 규격 증명사진 만들기 반명함 사진 3.5x4.5 413 531 300dpi 500kb 이하 미국 비자 사진 2x2 600x600 일본 비자 중국 비자 여권 사진 가이드선 머리 길이 3.2 3.6 4x6 인화 배치 인화지 사진 인쇄 자르기 점선 증명사진 크기","attrs":["fileout"]},{"no":"47","dir":"47-electricity-bill-calc","cat":"life-docs","name":"2027 전기요금 계산기 — 주택용 누진제·가전 추가요금 시뮬레이터","desc":"2027년 1분기 한국전력 주택용 전기요금을 저압·고압 누진 3단계와 하계 구간, 슈퍼유저요금, 복지할인까지 계산합니다. 전기히터·건조기 등 가전 추가 요금과 다음 누진 구간 경고, 저압·고압 비교표까지.","keys":"전기요금 계산기 전기세 계산기 2027 전기요금 주택용 전기요금 누진제 계산기 누진세 계산 1구간 2구간 3구간 슈퍼유저요금 하계 전기요금 동계 전기요금 연료비조정단가 기후환경요금 전력산업기반기금 복지할인 대가족 할인 3자녀 할인 출산가구 할인 기초생활수급자 전기할인 차상위 전기할인 전기히터 전기요금 전기장판 요금 건조기 전기요금 에어컨 전기요금 제습기 전기요금 저압 고압 차이 아파트 전기요금 가전제품 전기요금","attrs":["revsim","fileout"]}],"attrs":[{"key":"year2026","label":"2026 기준 반영"},{"key":"revsim","label":"역산·시뮬레이션"},{"key":"fileout","label":"저장·공유 (#z=·CSV·파일)"}],"checklist":[{"id":"yearend","label":"연말정산 D-7","url":"/checklist/?tab=yearend","desc":"8항목 체크리스트 · 진행률 저장"},{"id":"housing","label":"부동산 전월세·매매 계약","url":"/checklist/?tab=housing","desc":"11항목 체크리스트 · 진행률 저장"},{"id":"career","label":"이직·퇴사 정산","url":"/checklist/?tab=career","desc":"9항목 체크리스트 · 진행률 저장"},{"id":"docs","label":"이미지·문서 제출 전","url":"/checklist/?tab=docs","desc":"11항목 체크리스트 · 진행률 저장"}],"catChecklist":{"tax":"yearend","realestate":"housing","salary":"career","asset-tax":"housing","image-pdf":"docs","life-docs":"docs"},"scopeNext":{"tax":"24","realestate":"38","salary":"33","asset-tax":"26","image-pdf":"14","life-docs":"17"},"attrTool":{"year2026":"24","revsim":"38","fileout":"35"}};
  var CATS = DATA.cats;
  var TOOLS = DATA.tools;
  var ATTRS = DATA.attrs || [];
  var ATTR_KEYS = ATTRS.map(function (a) { return a.key; });
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

  var SYN = {
    '월급': ['연봉', '실수령'], '실수령': ['연봉'], '연봉계산': ['연봉'],
    '사진': ['이미지'], '용량': ['압축'], '리사이즈': ['리사이즈', '크롭'],
    '복비': ['중개수수료'], '집': ['부동산'], '집값': ['부동산'], '전세': ['전월세'],
    '연말': ['연말정산'], '소득세': ['소득세'], '절세': ['절세'],
    '노후': ['연금저축', 'irp', '국민연금'], '적금': ['예금', '적금'],
    '이력서': ['자소서'], '사인': ['서명'], '도장': ['도장'],
    'n빵': ['더치페이'], '회식': ['더치페이'], '회식비': ['더치페이'], '술': ['더치페이'],
    '뽀모도로': ['타이머', '뽀모도로'], '공부': ['타이머', '포커스'], '집중': ['포커스', '집중'],
    '아기': ['육아', '육아휴직'], '출산': ['육아', '육아휴직'], '휴직': ['육아휴직'],
    '보험': ['건강보험', '국민연금'], '연금': ['국민연금', '연금저축'],
    '카드': ['카드', '소득공제'], '신용카드': ['카드'], '체크카드': ['카드'],
    '주담대': ['dsr', '주택담보대출'], '대출한도': ['dsr', '한도'],
    '취득': ['취득세'], '양도': ['양도소득세'], '상속': ['상속세'], '증여': ['증여세'],
    '복리': ['예금', '적금'], '이자': ['이자'], '금리': ['금리'],
    'qrcode': ['qr'], '큐알': ['qr'], '와이파이': ['와이파이'],
    '문서': ['글자수', '텍스트'], '메모': ['메모장']
  };

  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function chosung(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) out += CHO[Math.floor((c - 0xAC00) / 588)];
      else out += s.charAt(i);
    }
    return out;
  }

  var catMap = {};
  CATS.forEach(function (c) { catMap[c.key] = c; });

  var toolNoMap = {};
  TOOLS.forEach(function (t) {
    var c = catMap[t.cat] || { label: t.cat };
    t._name = norm(t.name);
    t._desc = norm(t.desc);
    t._keys = norm(t.keys);
    t._cat = norm(c.label);
    t._catLabel = c.label;
    t._attrs = t.attrs || [];
    t._ch = chosung((t._name + ' ' + t._keys).replace(/\s+/g, ''));
    toolNoMap[t.no] = t;
  });

  var checklistByTab = {};
  (DATA.checklist || []).forEach(function (x) { checklistByTab[x.id] = x; });

  function attrLabel(key) {
    for (var i = 0; i < ATTRS.length; i++) if (ATTRS[i].key === key) return ATTRS[i].label;
    return key;
  }

  function tokenScore(t, tok) {
    if (/^[ㄱ-ㅎ]+$/.test(tok)) {
      return t._ch.indexOf(tok.replace(/\s+/g, '')) >= 0 ? 55 : 0;
    }
    var s = 0;
    if (t._name.indexOf(tok) >= 0) s += 100;
    if (t._keys.indexOf(tok) >= 0) s += 60;
    if (t._desc.indexOf(tok) >= 0) s += 30;
    if (t._cat.indexOf(tok) >= 0) s += 45;
    if (s > 0) return s;
    var alts = SYN[tok];
    if (alts) {
      for (var i = 0; i < alts.length; i++) {
        var a = alts[i];
        if (t._name.indexOf(a) >= 0) return 80;
        if (t._keys.indexOf(a) >= 0) return 45;
        if (t._desc.indexOf(a) >= 0) return 20;
      }
    }
    return 0;
  }

  function search(query) {
    var q = norm(query);
    if (!q) return [];
    var tokens = q.split(' ');
    var out = [];
    for (var i = 0; i < TOOLS.length; i++) {
      var t = TOOLS[i];
      var total = 0;
      var ok = true;
      for (var j = 0; j < tokens.length; j++) {
        var sc = tokenScore(t, tokens[j]);
        if (!sc) { ok = false; break; }
        total += sc;
      }
      if (ok) out.push({ t: t, score: total });
    }
    out.sort(function (a, b) {
      return b.score - a.score || a.t._name.length - b.t._name.length || a.t.no.localeCompare(b.t.no);
    });
    return out.map(function (x) { return x.t; });
  }

  function init() {
    var form = document.getElementById('qsearch');
    var input = document.getElementById('qsearch-input');
    var clearBtn = document.getElementById('qsearch-clear');
    var countEl = document.getElementById('qsearch-count');
    var resultsEl = document.getElementById('qresults');
    var listEl = document.getElementById('qresults-list');
    var emptyEl = document.getElementById('qresults-empty');
    var emptyMsgEl = document.getElementById('qresults-empty-msg');
    var allBtn = document.getElementById('qresults-all');
    if (!form || !input || !resultsEl || !listEl || !countEl) return;

    var xfInputs = Array.prototype.slice.call(document.querySelectorAll('#xfilter input[data-xf]'));
    var xfReset = document.getElementById('xfilter-reset');
    var xnext = document.getElementById('xnext');
    var xnextGrid = document.getElementById('xnext-grid');
    var xnextNote = document.getElementById('xnext-note');

    var scope = (document.body.getAttribute('data-qt-scope') || 'all').trim();
    var scopeCat = catMap[scope] || null;
    var scopeTools = TOOLS.filter(function (t) { return scope === 'all' || t.cat === scope; });
    var hideEls = Array.prototype.slice.call(document.querySelectorAll('[data-qt-hide-when-search]'));
    var defaultMsg = scopeCat
      ? scopeCat.label + ' 도구 ' + scopeTools.length + '종에서 검색합니다.'
      : '도구 ' + TOOLS.length + '종 전체에서 검색합니다.';

    // 속성 칩 개수(현재 범위 기준) 반영 · 0개면 비활성
    xfInputs.forEach(function (cb) {
      var key = cb.value;
      var n = scopeTools.filter(function (t) { return t._attrs.indexOf(key) >= 0; }).length;
      var cnt = document.querySelector('[data-xf-count="' + key + '"]');
      if (cnt) cnt.textContent = String(n);
      var label = cb.closest ? cb.closest('label') : null;
      if (n === 0) {
        cb.disabled = true;
        cb.checked = false;
        if (label) label.classList.add('is-off');
      }
    });

    function activeAttrs() {
      return xfInputs.filter(function (cb) { return cb.checked && !cb.disabled; }).map(function (cb) { return cb.value; });
    }

    function clearFilters() {
      xfInputs.forEach(function (cb) { cb.checked = false; });
    }

    function matchesAttrs(t, attrs) {
      for (var i = 0; i < attrs.length; i++) {
        if (t._attrs.indexOf(attrs[i]) < 0) return false;
      }
      return true;
    }

    function makeRow(t) {
      var a = document.createElement('a');
      a.className = 'row qrow';
      a.href = '/' + t.dir + '/';

      var no = document.createElement('span');
      no.className = 'row__no';
      no.textContent = t.no;

      var name = document.createElement('span');
      name.className = 'row__name';
      name.appendChild(document.createTextNode(t.name));
      var cat = document.createElement('span');
      cat.className = 'qrow__cat';
      cat.textContent = t._catLabel;
      name.appendChild(cat);

      var desc = document.createElement('span');
      desc.className = 'row__desc';
      desc.textContent = t.desc;

      var state = document.createElement('span');
      state.className = 'row__state row__state--live';
      state.textContent = '열기 →';

      a.appendChild(no);
      a.appendChild(name);
      a.appendChild(desc);
      a.appendChild(state);
      return a;
    }

    function xcard(c) {
      var a = document.createElement('a');
      a.className = 'xcard';
      a.href = c.href;
      var k = document.createElement('span'); k.className = 'xcard__k'; k.textContent = c.k;
      var t = document.createElement('span'); t.className = 'xcard__t'; t.textContent = c.t;
      var d = document.createElement('span'); d.className = 'xcard__d'; d.textContent = c.d;
      var go = document.createElement('span'); go.className = 'xcard__go'; go.textContent = '열기 →';
      a.appendChild(k); a.appendChild(t); a.appendChild(d); a.appendChild(go);
      return a;
    }

    function renderNext(found, attrs) {
      if (!xnext || !xnextGrid) return;
      if (!attrs.length) {
        xnext.hidden = true;
        xnextGrid.textContent = '';
        return;
      }
      var firstAttr = null;
      for (var i = 0; i < ATTR_KEYS.length; i++) {
        if (attrs.indexOf(ATTR_KEYS[i]) >= 0) { firstAttr = ATTR_KEYS[i]; break; }
      }
      var relNo = (scope !== 'all' && DATA.scopeNext[scope])
        || DATA.attrTool[firstAttr]
        || (found[0] && found[0].no)
        || '05';
      var rel = toolNoMap[relNo] || found[0] || TOOLS[0];
      var hubCat = (scope !== 'all' && catMap[scope]) || catMap[rel.cat] || CATS[0];
      var hubCount = TOOLS.filter(function (t) { return t.cat === hubCat.key; }).length;
      var tabId = DATA.catChecklist[hubCat.key] || 'yearend';
      var cl = checklistByTab[tabId] || { label: '상황별', url: '/checklist/?tab=' + tabId, desc: '체크리스트로 빠진 항목 점검' };

      var cards = [
        { href: '/' + hubCat.slug + '/', k: '소속 허브', t: hubCat.label + ' 허브', d: hubCat.label + ' 도구 ' + hubCount + '종 전체 보기' },
        { href: '/' + rel.dir + '/', k: '관련 계산기', t: rel.no + ' ' + rel.name, d: rel.desc },
        { href: cl.url, k: '상황별 점검표', t: cl.label + ' 점검표', d: cl.desc },
        { href: '/#all-details', k: '전체 목록', t: TOOLS.length + '종 전체 목록 펼쳐 보기', d: '분류별 ' + TOOLS.length + '종을 한눈에' }
      ];
      xnextGrid.textContent = '';
      cards.forEach(function (c) { xnextGrid.appendChild(xcard(c)); });
      if (xnextNote) {
        xnextNote.textContent = '‘' + attrs.map(attrLabel).join(' + ') + '’ 조건 · 결과 ' + found.length + '종에 이어 볼 다음 단계';
      }
      xnext.hidden = false;
    }

    function render() {
      var raw = input.value || '';
      var q = norm(raw);
      var attrs = activeAttrs();
      var hasQuery = q.length > 0;
      var active = hasQuery || attrs.length > 0;

      clearBtn.hidden = !hasQuery;
      if (xfReset) xfReset.hidden = attrs.length === 0;
      hideEls.forEach(function (el) { el.hidden = active; });

      if (!active) {
        resultsEl.hidden = true;
        listEl.textContent = '';
        emptyEl.hidden = true;
        countEl.textContent = defaultMsg;
        if (xnext) xnext.hidden = true;
        return;
      }

      var found = (hasQuery ? search(q) : scopeTools.slice())
        .filter(function (t) { return scope === 'all' || t.cat === scope; })
        .filter(function (t) { return matchesAttrs(t, attrs); });

      resultsEl.hidden = false;
      listEl.textContent = '';
      found.forEach(function (t) { listEl.appendChild(makeRow(t)); });
      emptyEl.hidden = found.length > 0;

      countEl.textContent = '';
      countEl.appendChild(document.createTextNode(hasQuery ? '검색 결과 ' : '속성 필터 결과 '));
      var b = document.createElement('b');
      b.textContent = String(found.length);
      countEl.appendChild(b);
      countEl.appendChild(document.createTextNode('개' + (attrs.length && hasQuery ? ' · 필터 적용' : '')));

      if (!found.length && emptyMsgEl) {
        emptyMsgEl.textContent = hasQuery
          ? '‘' + raw.trim() + '’' + (attrs.length ? '와 선택한 속성' : '') + '에 맞는 도구가 없습니다.'
          : '선택한 속성에 맞는 도구가 없습니다.';
      }
      renderNext(found, attrs);
    }

    function reset(keepFocus) {
      input.value = '';
      clearFilters();
      render();
      if (keepFocus) input.focus();
    }

    input.addEventListener('input', render);
    clearBtn.addEventListener('click', function () { reset(true); });
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    xfInputs.forEach(function (cb) { cb.addEventListener('change', render); });
    if (xfReset) {
      xfReset.addEventListener('click', function () {
        clearFilters();
        render();
        input.focus();
      });
    }

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (input.value || activeAttrs().length) reset(true);
        else input.blur();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      var el = document.activeElement;
      var tag = el ? el.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el && el.isContentEditable)) return;
      e.preventDefault();
      input.focus();
      input.select();
    });

    if (allBtn) {
      allBtn.addEventListener('click', function () {
        reset(false);
        var target = document.getElementById('all-details') || document.getElementById('cat-tools');
        if (target) {
          if (target.tagName === 'DETAILS') target.open = true;
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    }

    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 디버그·검증용 읽기 전용 핸들
  window.QT_SEARCH = { search: search, tools: TOOLS, cats: CATS, attrs: ATTRS };
})();
