# 롱스네이크 DAILY TOOLS

브라우저에서만 동작하는 무료 유틸리티 도구 모음입니다. 서버·DB·API 키가 없고, 정적 파일만으로 돌아갑니다.

- 라이브: https://jackdinealkim.github.io/daily-tools/
- 저장소: https://github.com/JackDinealKIM/daily-tools

## 구성

```
index.html                    도구 허브 (분류·소개·기준·FAQ)
privacy.html                  개인정보 처리방침
01-image-cleaner/index.html   이미지 세탁기 (EXIF 삭제·리사이즈·압축)
01-image-cleaner/app.js       변환·메타데이터 파싱·ZIP 생성
assets/css/tools.css          공용 스타일
assets/fonts/*.woff2          Pretendard 가변 폰트 (한글 2,350자 서브셋)
assets/favicon-32.png
sitemap.xml · robots.txt · llms.txt
```

## 1호 도구 — 이미지 세탁기

- JPG · PNG · WebP 다중 업로드(끌어다 놓기, 최대 30장)
- Canvas 재인코딩으로 EXIF·GPS·XMP·PNG tEXt 등 메타데이터 제거
- 결과 파일의 바이트를 다시 파싱해 메타데이터 0건인지 검사 후 표시
- 가로 최대 폭(원본 / 1920 / 1200 / 800 / 직접) · 출력 포맷(WebP/JPEG/PNG) · 품질 10~100%
- 장당·전체 절감률, ZIP 일괄 다운로드(무압축 store 방식, CRC32)
- 파일은 서버로 전송되지 않습니다.

## 배포

정적 파일이므로 `main` 브랜치 루트를 GitHub Pages 소스로 두면 그대로 서빙됩니다. 빌드 단계는 없습니다.

## 검증

Playwright(Chromium)로 데스크톱 1440×900 · 모바일 390×844에서 확인합니다.

- 실제 EXIF/GPS가 든 JPEG·회전 정보가 있는 JPEG·PNG(tEXt)·WebP 업로드
- 원본 메타데이터 표시 → 변환 → 결과 0건 재검사
- 리사이즈(800px)·포맷 변경(JPEG) 후 재변환, 장당 다운로드·ZIP 다운로드 파일의 EXIF 부재 확인
- 콘솔 에러 0건, 가로 스크롤 0px, Pretendard 로드 확인

## 브랜드

LONGSNAKE(롱스네이크) · longsnake.kr@gmail.com · https://open.kakao.com/o/sjAtvLKh
