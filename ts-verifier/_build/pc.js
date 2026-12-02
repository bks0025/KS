/* =====================================================================
   PC 대시보드 레이아웃 (1280–1600)
   좌: 입력·예시·옵션 / 우: 실시간 판정·4인 팀·법령 근거
   ===================================================================== */
(function () {
  'use strict';
  var A = window.TSUI;
  var S = A.S, F = A.fragments, esc = A.esc;

  function $(s) { return document.querySelector(s); }

  var IND = [
    { key: 'bus', label: '버스', icon: '🚌' },
    { key: 'taxi', label: '택시', icon: '🚕' },
    { key: 'truck', label: '화물', icon: '🚚' },
    { key: 'all', label: '전체 비교', icon: '⚖️' }
  ];

  function inputHTML() {
    var h = '';
    h += '<div class="card-top" style="display:flex;align-items:center;gap:9px;margin-bottom:13px">' +
      '<span class="stepn">1</span><span style="font-size:14.4px;font-weight:800;letter-spacing:-.03em">검증 입력</span>' +
      '<span style="margin-left:auto;font-size:11px;font-weight:650;color:var(--ink3)">3초 판정</span></div>';

    h += '<label class="lb">응시 업종 <span class="opt">사유에 업종이 있으면 자동 변경</span></label>';
    h += '<div class="opts4">';
    IND.forEach(function (o) {
      h += '<button type="button" class="opt' + (S.industry === o.key ? ' is-on' : '') + '" data-act="industry" data-val="' + o.key + '">' +
        '<span class="ic">' + o.icon + '</span><span class="nm">' + o.label + '</span></button>';
    });
    h += '</div>';

    h += '<label class="lb" style="margin-top:15px">시험 예정일 <span class="opt">결격기간은 시험일 기준</span></label>';
    h += '<input type="date" data-bind="examDate" value="' + esc(S.examDate) + '">';
    h += '<p class="note" id="examEcho" style="margin-top:6px">' + esc(A.examEcho()) + '</p>';

    h += '<label class="lb" style="margin-top:15px">발생 사유 <span class="opt">메모하듯 적으면 바로 판정</span></label>';
    h += '<div class="reason-wrap"><textarea id="reasonInput" rows="3" placeholder="예) 2021.12.15 확정 음주운전 징역 1년 집행유예 2년&#10;보복운전으로 3개월 면허정지 2026.10.1"></textarea></div>';
    h += '<div class="arow"><button type="button" class="btn primary" data-act="analyze">즉시 분석 ↵</button>' +
      '<button type="button" class="btn line" data-act="clearReason">지우기</button></div>';
    h += '<p class="note" style="margin-top:7px">Enter로 분석 · Shift+Enter는 줄바꿈. 입력을 멈추면 잠시 뒤 자동 판정합니다.</p>';

    h += '<p class="note" style="margin:13px 0 6px">빠른 예시 — 누르면 그대로 분석</p>';
    h += '<div class="ex" id="exChips"></div>';
    h += '<div id="parsePreview"></div>';
    return h;
  }

  function renderInput() {
    var box = $('#inputBody');
    if (!box) return;
    box.innerHTML = inputHTML();
    var ta = $('#reasonInput');
    if (ta) ta.value = S.reason || '';
    var ex = $('#exChips');
    if (ex) {
      ex.innerHTML = TSVP.EXAMPLES.map(function (x) {
        return '<button type="button" data-act="example" data-val="' + esc(x.text) + '">' + esc(x.label) + '</button>';
      }).join('');
    }
  }

  function patchInput() {
    var ta = $('#reasonInput');
    if (ta && ta.value !== (S.reason || '')) ta.value = S.reason || '';
    var d = $('input[data-bind="examDate"]');
    if (d && d.value !== S.examDate) d.value = S.examDate;
    var echo = $('#examEcho');
    if (echo) echo.textContent = A.examEcho();
    Array.prototype.forEach.call(document.querySelectorAll('.opts4 .opt'), function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-val') === S.industry);
    });
  }

  function renderDetail() {
    var dp = $('#detailPanel');
    if (!dp) return;
    dp.innerHTML = F.detail();
    var acc = $('#accDetail');
    if (acc && A.OPEN.detail) acc.open = true;
  }

  function emptyHTML() {
    return '<div class="card"><div class="card-b" style="padding:22px 22px 20px">' +
      '<div style="display:flex;align-items:center;gap:13px">' +
      '<span style="display:inline-flex;width:44px;height:44px;border-radius:14px;background:linear-gradient(145deg,#EAF5FC,#DCEEFB);align-items:center;justify-content:center;font-size:21px;flex:none">📝</span>' +
      '<div><b style="font-size:17.5px;letter-spacing:-.035em">발생 사유를 한 줄 적어 주세요</b>' +
      '<p class="note" style="margin-top:3px;font-size:12.6px">사유·처분·날짜를 함께 적으면 결격 여부와 응시 가능일을 바로 계산합니다.</p></div></div>' +
      '<div class="empty-steps">' +
      '<div class="es"><span>1</span><b>사유 한 줄</b><p>「음주운전 면허취소 2021.9.10」</p></div>' +
      '<div class="es"><span>2</span><b>자동 인식</b><p>처분·형량·날짜·업종을 읽습니다</p></div>' +
      '<div class="es"><span>3</span><b>즉시 판정</b><p>4인 검토와 근거 조문까지</p></div>' +
      '</div>' +
      '<p class="note" style="margin-top:12px;padding-top:10px;border-top:1px solid var(--line2)">읽어 내는 것 — 사유(음주·무면허·보복운전·뺑소니·성범죄·마약·범죄단체(형법 제114조)·폭처법 제4조·특강법 등), 처분(면허정지·취소), 형량(징역·집행유예·벌금·추징), 날짜(확정·출소·취소), 업종(버스·택시·화물).</p>' +
      '</div></div>';
  }

  function renderResults(m) {
    var box = $('#deskResult');
    if (!box) return;
    var h = '';
    if (m.empty) {
      h = emptyHTML();
    } else if (m.all) {
      h += F.cmpAll(m.r0);
      h += F.fill(m.r0);
    } else {
      h += F.headline(m.hd, m.ind);
      h += F.fill(m.r0);
      h += F.team(m.res, m.r0, m.ind);
      h += F.cmpStrip(m.r0, m.ind);
      h += F.law(m.res);
      h += F.notice(m.res);
    }
    box.innerHTML = h;
    var meta = $('#resultMeta');
    if (meta) {
      meta.textContent = TSVP.util.indLabel(m.ind) + ' · ' + (S.examDate || '').replace(/-/g, '.') + ' 기준' + (m.all ? ' · 3업종 비교' : '');
    }
    var bb = $('#heroStatVerdict');
    if (bb) {
      bb.textContent = m.empty ? '—' : (m.hd.state === 'ok' ? '가능' : m.hd.state === 'out' ? '결격' : '확인');
    }
  }

  function renderReport(m) {
    var box = $('#reportBody');
    if (!box) return;
    if (m.empty) {
      box.innerHTML = '<div class="card" style="padding:26px;text-align:center"><p class="note">사유를 입력하면 A4 인쇄용 최종 보고서가 여기에 생성됩니다.</p></div>';
      return;
    }
    box.innerHTML = F.report(m);
  }

  function paint(kind, m) {
    if (kind === 'all') {
      renderInput();
    } else {
      patchInput();
      if (kind === 'detail') renderDetail();
    }
    if (kind === 'all') renderDetail();
    renderResults(m);
    renderReport(m);
  }

  function jump(sel) {
    var el = document.querySelector(sel);
    if (!el) return;
    var y = el.getBoundingClientRect().top + window.scrollY - 84;
    window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    if (sel === '#reasonInput') {
      var ta = document.querySelector('#reasonInput');
      if (ta) setTimeout(function () { ta.focus({ preventScroll: true }); }, 320);
    }
  }

  A.mount({
    boot: function () {
      renderInput();
      renderDetail();
      var ref = document.querySelector('#refSection');
      if (ref) ref.innerHTML = F.ref() + '<p class="foot">본 도구는 실무 판정을 돕는 참고 자료입니다. 최종 판정은 접수 기관의 확인과 판결문·운전경력증명서 원본에 따릅니다.</p>';
    },
    paint: paint,
    jump: jump,
    focusResult: function () { jump('#deskResult'); }
  });
})();
