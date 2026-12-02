<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#0A4E86">
<meta name="color-scheme" content="light">
<meta name="apple-mobile-web-app-capable" content="yes">
<title>자격시험 결격사유 검증 — 모바일</title>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"></noscript>
<style>
{{CSS}}
</style>
</head>
<body class="layout-mobile">

<header class="m-header tabs">
  <div class="m-header-in">
    <div class="brand">
      <div class="tsmark" aria-label="TS"><span class="t">T</span><span class="s">S</span></div>
      <div class="brand-txt">
        <span class="appname">자격시험 결격 검증</span>
        <span class="brand-sub">버스 · 택시 · 화물</span>
      </div>
    </div>
    <div class="m-actions">
      <button type="button" class="iconbtn" data-act="reset" aria-label="초기화" title="초기화">
        <svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>
      </button>
      <button type="button" class="iconbtn" data-act="print" aria-label="인쇄" title="A4 인쇄">
        <svg viewBox="0 0 24 24"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 17h12v4H6z"/></svg>
      </button>
      <a class="iconbtn" href="pc.html" data-setview="pc" aria-label="PC 버전" title="PC 버전">
        <svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/></svg>
      </a>
    </div>
  </div>
</header>

<main class="container">

  <section class="m-intro">
    <span class="eyebrow">TS 자격시험</span>
    <h1>결격사유, <em>한 줄로 확인</em>하세요</h1>
    <p>여객법 제24조 · 화물법 제9조 기준 · 시험일 기준으로 계산합니다</p>
  </section>

  <div class="m-card" id="inputCard"></div>

  <div id="resultZone"></div>

  <details class="m-acc" id="accDetail" style="margin-top:11px">
    <summary>세부 조건 직접 조정</summary>
    <div class="m-acc-b" id="detailPanel"></div>
  </details>

  <section id="refSection" style="margin-top:11px"></section>
</main>

<section id="reportSheet" class="m-report">
  <div class="container">
    <div class="m-sec-title">최종 리포트 · A4 인쇄</div>
    <div id="reportBody"></div>
  </div>
</section>

<div class="bottom-bar">
  <div class="bottom-bar-in">
    <button type="button" class="bb-state" id="bbState" aria-label="판정 결과로 이동">
      <span class="dot"></span>
      <span class="txt"><span class="k">현재 판정</span><span class="v" id="bbVerdict">판정 대기</span></span>
    </button>
    <button type="button" class="bb-act" data-act="copy" aria-label="안내문 복사" title="안내문 복사">
      <svg viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>
    </button>
    <button type="button" class="bb-act" data-act="print" aria-label="A4 인쇄" title="A4 인쇄">
      <svg viewBox="0 0 24 24"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 17h12v4H6z"/></svg>
    </button>
    <button type="button" class="bb-act primary" data-act="goStep" data-val="4" aria-label="최종 리포트" title="최종 리포트">
      <svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>
    </button>
  </div>
</div>

<script>
{{ENGINE}}
</script>
<script>
{{PARSER}}
</script>
<script>
{{UICORE}}
</script>
<script>
{{LAYOUT}}
</script>
<script>
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('[data-setview]');
  if (a) { try { localStorage.setItem('tsv.view', a.getAttribute('data-setview')); } catch (err) {} }
});
</script>
</body>
</html>
