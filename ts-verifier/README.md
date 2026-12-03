# 자격시험 결격사유 검증 데스크

버스·택시·화물 운전자격시험의 결격사유를 사유 한 줄 입력으로 즉시 판정하는 단일 HTML 앱입니다.
PC와 모바일 화면을 분리했고, 두 화면은 같은 판정 엔진을 씁니다.

- 실행 주소: https://bks0025.github.io/KS/ts-verifier/
- PC: `pc.html` — 1280~1600 와이드 대시보드 (좌 입력 / 우 판정·4인 검토·법령 근거) + A4 인쇄
- 모바일: `mobile.html` — 360~430 앱형 UI (컴팩트 헤더 · 결과 카드 · 아코디언 · 하단 고정 바)
- 진입점: `index.html` — 화면 너비/기기에 따라 `pc.html` · `mobile.html` 로 자동 연결
  (`?v=pc`, `?v=mobile` 로 고정, `?choose=1` 은 선택 화면 유지)

세 파일 모두 외부 의존성 없이 오프라인에서 동작하고, 입력값은 브라우저에만 저장됩니다.
검색엔진 노출은 막아 두었습니다(`noindex, nofollow`, `robots.txt`).

## 수정 방법

판정 로직·파서를 고칠 때는 `_build/engine.js` · `_build/parser.js` 를 고칩니다.
(`index.html` 커밋 `8f3e1ef`의 스크립트를 그대로 떼어낸 파일이며, 두 파일은 모든 화면이 공유합니다.)

```bash
python3 ts-verifier/_build/build.py     # pc.html · mobile.html · index.html 생성
python3 outputs/tests/ts-verifier-test.py repos/KS/ts-verifier/pc.html      # 139건 로직 테스트 (연·월 날짜 13건, 면허 상태 12건, 한글 금액·절도 벌금형 16건 포함)
python3 outputs/tests/browser-check-v2.py                          # Chromium 실조작 검증
python3 outputs/tests/license-ui-check.py                          # 면허 미보유/정지 자동 인식 UI 검증
```

화면(레이아웃·디자인)은 `_build/ui-core.js`(공용 상태·판정·조각), `_build/pc.js`,
`_build/mobile.js`, `_build/css/*.css` 에서 고친 뒤 다시 빌드합니다.
`_build/` 는 GitHub Pages(Jekyll)가 밑줄로 시작하는 폴더를 게시하지 않아 배포되지 않습니다.
