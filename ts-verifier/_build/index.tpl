<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#07223F">
<meta name="color-scheme" content="light">
<title>자격시험 결격사유 검증 데스크</title>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" media="print" onload="this.media='all'">
<noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"></noscript>
<script>
/* 기기에 맞는 버전으로 자동 연결 — ?v=pc / ?v=mobile 로 고정, ?choose=1 이면 선택 화면 유지 */
(function () {
  try {
    var p = new URLSearchParams(location.search);
    if (p.get('choose') === '1') return;
    var v = p.get('v');
    if (v !== 'pc' && v !== 'mobile') {
      try { v = localStorage.getItem('tsv.view'); } catch (e) { v = null; }
    }
    if (v !== 'pc' && v !== 'mobile') {
      var isMobile = window.matchMedia('(max-width: 820px)').matches ||
        (navigator.maxTouchPoints > 0 && window.innerWidth < 1024);
      v = isMobile ? 'mobile' : 'pc';
    }
    location.replace(v + '.html' + (location.hash || ''));
  } catch (e) {}
})();
</script>
<style>
:root{
  --ink:#0F1B2D;--ink2:#42536A;--ink3:#8194AA;
  --font:"Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;
}
*{box-sizing:border-box}
html,body{margin:0;min-height:100%}
body{
  font-family:var(--font);color:#EAF2FA;
  font-size:15px;line-height:1.6;letter-spacing:-.012em;
  background:#061B33;
  display:flex;align-items:center;justify-content:center;
  padding:32px 20px calc(32px + env(safe-area-inset-bottom));
  min-height:100vh;min-height:100dvh;
  -webkit-font-smoothing:antialiased;
}
body::before{
  content:"";position:fixed;inset:0;z-index:-2;
  background:
    radial-gradient(900px 620px at 82% -8%,rgba(31,195,232,.34),transparent 62%),
    radial-gradient(760px 560px at 4% 104%,rgba(238,109,7,.26),transparent 64%),
    linear-gradient(140deg,#05203C 0%,#0A3D6E 52%,#0A6FB0 100%);
}
body::after{
  content:"";position:fixed;right:-140px;top:-160px;width:560px;height:560px;border-radius:50%;z-index:-1;
  border:1px solid rgba(255,255,255,.10);
  box-shadow:0 0 0 70px rgba(255,255,255,.045),0 0 0 140px rgba(255,255,255,.03);
}
.wrap{width:100%;max-width:840px}
.eyebrow{
  display:inline-flex;align-items:center;gap:9px;
  font-size:10.6px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:rgba(255,255,255,.68);
}
.eyebrow::before{content:"";width:18px;height:2px;border-radius:2px;background:#FFDD60}
h1{
  margin:14px 0 0;font-size:clamp(26px,4.4vw,38px);font-weight:850;letter-spacing:-.05em;line-height:1.22;color:#fff;
}
h1 em{font-style:normal;color:#9FE3F8}
.lead{font-size:13.4px;line-height:1.75;color:rgba(255,255,255,.72);margin:12px 0 0;max-width:52ch;word-break:keep-all}
.tsrow{display:flex;align-items:center;gap:12px;margin-bottom:6px}
.tsmark{
  display:flex;align-items:baseline;gap:1px;font-weight:900;font-size:21px;letter-spacing:-.06em;line-height:1;
  padding:7px 10px 5px;border-radius:11px;background:#fff;
}
.tsmark .t{color:#EE6D07}
.tsmark .s{color:#007AC3}
.tsmark-txt{font-size:11px;font-weight:700;color:rgba(255,255,255,.62);letter-spacing:.02em}
.cards{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:26px}
.card{
  display:block;text-decoration:none;color:inherit;position:relative;overflow:hidden;
  padding:20px 20px 18px;border-radius:24px;
  background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.18);
  -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);
  transition:transform .18s ease,background .18s,border-color .18s;
}
.card:hover{transform:translateY(-3px);background:rgba(255,255,255,.16);border-color:rgba(255,255,255,.32);text-decoration:none}
.card .ic{
  width:40px;height:40px;border-radius:13px;display:flex;align-items:center;justify-content:center;
  background:rgba(255,255,255,.16);margin-bottom:12px;font-size:19px;
}
.card .nm{font-size:15.5px;font-weight:800;letter-spacing:-.03em;color:#fff}
.card .dc{font-size:11.8px;line-height:1.6;color:rgba(255,255,255,.68);margin-top:5px}
.card .go{margin-top:14px;display:inline-flex;align-items:center;gap:5px;font-size:11.6px;font-weight:800;color:#9FE3F8}
.card .go::after{content:"→"}
.foot{margin-top:20px;font-size:11px;color:rgba(255,255,255,.45);line-height:1.7}
.foot a{color:rgba(255,255,255,.62)}
@media (max-width:640px){
  .cards{grid-template-columns:1fr}
  h1{font-size:26px}
}
</style>
</head>
<body>
<div class="wrap">
  <div class="tsrow">
    <div class="tsmark" aria-label="TS"><span class="t">T</span><span class="s">S</span></div>
    <span class="tsmark-txt">한국교통안전공단 · 국가자격시험</span>
  </div>
  <span class="eyebrow">Bus · Taxi · Freight</span>
  <h1>기기에 맞는 화면으로<br><em>자동 연결</em>하고 있습니다</h1>
  <p class="lead">잠시 후 자동으로 이동하지 않으면 아래에서 원하는 화면을 골라 주세요. 두 화면은 같은 판정 엔진을 쓰며 상단에서 언제든 오갈 수 있습니다.</p>

  <div class="cards">
    <a class="card" href="pc.html" data-v="pc">
      <div class="ic">💻</div>
      <div class="nm">PC 버전</div>
      <div class="dc">좌우 2단 대시보드 — 입력과 판정·4인 검토·법령 근거가 한눈에. 넓은 화면(1280px 이상)에 맞춘 A4 인쇄용 보고서.</div>
      <span class="go">PC 대시보드 열기</span>
    </a>
    <a class="card" href="mobile.html" data-v="mobile">
      <div class="ic">📱</div>
      <div class="nm">모바일 버전</div>
      <div class="dc">엄지 한 손 동선 — 큰 입력창과 결과 카드, 접어 보는 상세 근거, 하단 고정 빠른 버튼. 360~430px 스마트폰 최적화.</div>
      <span class="go">모바일로 열기</span>
    </a>
  </div>

  <p class="foot">입력값은 브라우저에만 저장되며 외부로 전송되지 않습니다 · 법령 확인 2026-12-01</p>
</div>
<script>
Array.prototype.forEach.call(document.querySelectorAll('.card'), function (a) {
  a.addEventListener('click', function () {
    try { localStorage.setItem('tsv.view', a.getAttribute('data-v')); } catch (e) {}
  });
});
</script>
</body>
</html>
