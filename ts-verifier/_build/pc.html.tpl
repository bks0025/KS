<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#07223F">
<meta name="color-scheme" content="light">
<title>자격시험 결격사유 검증 데스크 — PC</title>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"></noscript>
<style>
{{CSS}}
</style>
</head>
<body class="layout-pc">

<header class="topbar tabs">
  <div class="topbar-in">
    <div class="brand">
      <div class="tsmark" aria-label="TS"><span class="t">T</span><span class="s">S</span></div>
      <div class="brand-txt">
        <span class="appname">자격시험 결격사유 검증 데스크</span>
        <span class="brand-sub">버스 · 택시 · 화물 운전자격시험</span>
      </div>
    </div>
    <nav class="topnav" aria-label="화면 이동">
      <a href="#reasonInput" class="is-on">검증 데스크</a>
      <a href="#reportSheet">최종 보고서</a>
      <a href="#refSection">법령 기준</a>
    </nav>
    <div class="topmeta">
      <span class="meta-pill"><span class="dot"></span>법령 확인 2026-12-01</span>
      <div class="vswitch" role="group" aria-label="화면 버전">
        <a href="pc.html" class="is-on" data-setview="pc">💻 PC</a>
        <a href="mobile.html" data-setview="mobile">📱 모바일</a>
      </div>
    </div>
  </div>
</header>

<main class="container">

  <section class="hero">
    <div>
      <span class="hero-eyebrow">TS · 자격시험 결격사유</span>
      <h1>사유 한 줄로, <em>결격 여부와 응시 가능일</em>까지</h1>
      <p>여객자동차 운수사업법 제24조 · 화물자동차 운수사업법 제9조 기준입니다. 입력하는 순간 4인 협업 판정과 근거 조문·기산일 계산이 오른쪽에 함께 펼쳐집니다.</p>
      <div class="hero-tags"><span>🚌 버스</span><span>🚕 택시</span><span>🚚 화물</span><span>⚖️ 3업종 비교</span><span>🖨 A4 인쇄</span></div>
    </div>
    <div class="hero-side">
      <div class="hstat"><b id="heroStatVerdict">—</b><span>현재 판정</span></div>
      <div class="hstat"><b>4인</b><span>협업 검증</span></div>
      <div class="hstat accent"><b>12.01</b><span>법령 확인</span></div>
    </div>
  </section>

  <div class="jumpbar">
    <span class="lb2">Quick</span>
    <button type="button" data-act="goStep" data-val="1">입력으로</button>
    <button type="button" data-act="goStep" data-val="3">4인 검토</button>
    <button type="button" data-act="goStep" data-val="4">최종 보고서</button>
    <button type="button" data-act="print">🖨 A4 인쇄</button>
    <button type="button" data-act="reset">↺ 초기화</button>
  </div>

  <div class="dash">
    <div class="col-left">
      <div class="panel-card">
        <div class="panel-body" id="inputBody"></div>
      </div>
      <details class="acc" id="accDetail">
        <summary>세부 조건 직접 조정 <span class="hint">면허 상태 · 사건 · 서류</span></summary>
        <div class="acc-b" id="detailPanel"></div>
      </details>
      <p class="note" style="text-align:center;font-size:10.8px;color:var(--ink4)">입력값은 이 브라우저에만 저장됩니다 · 외부 전송 없음</p>
    </div>

    <div class="col-right">
      <div class="result-head">
        <h2>실시간 판정</h2>
        <span class="meta" id="resultMeta"></span>
      </div>
      <div id="deskResult"></div>
    </div>
  </div>

  <section class="wide" id="refSection"></section>
</main>

<section id="reportSheet" class="report-wrap">
  <div class="container">
    <div class="sec-label">Final report · A4 인쇄</div>
    <div class="report-shell" id="reportBody"></div>
  </div>
</section>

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
