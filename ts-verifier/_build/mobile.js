/* =====================================================================
   모바일 레이아웃 (360–430) — 엄지 동선 앱형 UI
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
    { key: 'all', label: '비교', icon: '⚖️' }
  ];

  function inputHTML() {
    var h = '';
    h += '<div class="card-top"><span class="ttl">검증 입력</span><span class="sub">사유 한 줄이면 됩니다</span></div>';
    h += '<label class="lb">응시 업종 <span class="opt">사유에서 자동 인식</span></label>';
    h += '<div class="opts4">';
    IND.forEach(function (o) {
      h += '<button type="button" class="opt' + (S.industry === o.key ? ' is-on' : '') + '" data-act="industry" data-val="' + o.key + '">' +
        '<span class="ic">' + o.icon + '</span><span class="nm">' + o.label + '</span></button>';
    });
    h += '</div>';
    h += '<label class="lb">시험 예정일</label>';
    h += '<input type="date" data-bind="examDate" value="' + esc(S.examDate) + '">';
    h += '<p class="note" id="examEcho" style="margin-top:6px">' + esc(A.examEcho()) + '</p>';
    h += '<label class="lb">발생 사유 <span class="opt">메모하듯이</span></label>';
    h += '<textarea id="reasonInput" rows="3" placeholder="예) 음주운전 면허취소 2021.9.10&#10;아청법 강간 징역 2년 6월 2022.2.19 확정"></textarea>';
    h += '<div class="arow"><button type="button" class="btn primary" data-act="analyze">판정하기</button>' +
      '<button type="button" class="btn line" data-act="clearReason" aria-label="지우기">지우기</button></div>';
    h += '<p class="note" style="margin-top:8px">입력을 멈추면 자동으로 판정합니다.</p>';
    h += '<p class="note" style="margin:13px 0 2px">빠른 예시</p>';
    h += '<div class="ex" id="exChips"></div>';
    h += '<div id="parsePreview"></div>';
    return h;
  }

  function renderInput() {
    var box = $('#inputCard');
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

  function accHTML(key, title, badge, body, dflt) {
    var open = A.OPEN.hasOwnProperty(key) ? A.OPEN[key] : !!dflt;
    return '<details class="m-acc" data-acc="' + key + '"' + (open ? ' open' : '') + '>' +
      '<summary>' + esc(title) + (badge ? '<span class="badge2 ' + (badge.cls || '') + '">' + esc(badge.text) + '</span>' : '') + '</summary>' +
      '<div class="m-acc-b">' + body + '</div></details>';
  }

  var OPEN = A.OPEN;
  if (!OPEN.hasOwnProperty('team')) OPEN.team = true;
  if (!OPEN.hasOwnProperty('notice')) OPEN.notice = true;

  function emptyHTML() {
    return '<div class="m-card" style="text-align:center;padding:22px 18px">' +
      '<div style="font-size:26px;line-height:1;margin-bottom:8px">🧾</div>' +
      '<b style="display:block;font-size:13.6px;letter-spacing:-.03em">사유를 적으면 바로 판정합니다</b>' +
      '<p class="note" style="margin-top:6px">「음주운전 면허취소 2021.9.10」처럼<br>사유·처분·날짜를 함께 적어 주세요.</p></div>';
  }

  function renderResults(m) {
    var box = $('#resultZone');
    if (!box) return;
    var h = '';
    if (m.empty) {
      h = emptyHTML();
      box.innerHTML = h;
      paintBar(null);
      return;
    }
    if (m.all) {
      h += F.cmpAll(m.r0);
      h += F.fill(m.r0);
      box.innerHTML = h;
      paintBar(m);
      return;
    }
    h += F.headline(m.hd, m.ind);
    h += F.fill(m.r0);
    h += accHTML('team', '4인 팀 검토', { text: m.res.verdict === 'available' ? '가능' : m.res.verdict === 'unavailable' ? '결격' : '확인', cls: m.res.verdict === 'available' ? '' : m.res.verdict === 'unavailable' ? 'stop' : 'warn' }, F.team(m.res, m.r0, m.ind, { compact: true }), true);
    h += accHTML('law', '법령 근거 · 기산일 계산', { text: (m.res.blocks || []).length + '건' }, F.law(m.res), false);
    h += accHTML('notice', '응시자 안내문', { text: '복사·인쇄' }, F.notice(m.res), true);
    box.innerHTML = h;
    paintBar(m);
  }

  function paintBar(m) {
    var bar = $('#bbState');
    if (!bar) return;
    bar.className = 'bb-state' + (m ? ' ' + (m.hd.state === 'ok' ? 'ok' : m.hd.state === 'out' ? 'out' : 'chk') : '');
    var v = $('#bbVerdict');
    if (v) v.textContent = m ? (m.hd.state === 'ok' ? '시험응시 가능' : m.hd.state === 'out' ? '시험응시 결격' : '확인 필요') : '판정 대기';
  }

  function renderReport(m) {
    var box = $('#reportBody');
    if (!box) return;
    if (m.empty) {
      box.innerHTML = '<div class="m-card" style="text-align:center"><p class="note">사유를 입력하면 A4 인쇄용 최종 보고서가 여기에 생성됩니다.</p></div>';
      return;
    }
    box.innerHTML = F.report(m);
  }

  function renderDetail() {
    var dp = $('#detailPanel');
    if (!dp) return;
    dp.innerHTML = F.detail();
    var acc = $('#accDetail');
    if (acc && A.OPEN.detail) acc.open = true;
  }

  function paint(kind, m) {
    if (kind === 'all') renderInput(); else patchInput();
    if (kind === 'all' || kind === 'detail') renderDetail();
    renderResults(m);
    renderReport(m);
  }

  function jump(sel) {
    var el = document.querySelector(sel);
    if (!el) return;
    var y = el.getBoundingClientRect().top + window.scrollY - 68;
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
      if (ref) {
        ref.innerHTML = '<details class="m-acc" data-acc="ref">' +
          '<summary>법령 비교표 · 프로세스</summary>' +
          '<div class="m-acc-b" style="padding:2px 14px 16px">' + F.ref() + '</div></details>' +
          '<p class="foot">본 도구는 실무 판정을 돕는 참고 자료입니다.<br>최종 판정은 접수 기관의 확인과 판결문·운전경력증명서 원본에 따릅니다.</p>';
      }
    },
    paint: paint,
    jump: jump,
    focusResult: function () { jump('#resultZone'); }
  });

  var bs = document.querySelector('#bbState');
  if (bs) bs.addEventListener('click', function () { jump('#resultZone'); });
})();
