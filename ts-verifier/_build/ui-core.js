/* =====================================================================
   TS 결격사유 검증 데스크 — 공용 UI 코어 (상태·판정·조각)
   PC(pc.html)와 모바일(mobile.html)이 같은 코어와 같은 판정 엔진을 씁니다.
   DOM 조립은 각 레이아웃(pc.js / mobile.js)이 맡습니다.
   ===================================================================== */
(function (root) {
  'use strict';

  var U = TSV.util;
  var P = TSVP;
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  var KEY = 'tsv.state.v1';
  var S = {
    industry: 'bus',
    examDate: U.todayISO(),
    examTouched: false,
    license: { status: 'valid', suspendEnd: '' },
    licTouched: false,
    licSeen: '',
    parcel: false,
    docs: {},
    cases: [],
    seq: 1,
    reason: '',
    ov: {},
    removed: {},
    indTouched: false,
    optOpen: false
  };

  var LAY = null;
  var MODEL = null;
  var LAST = null;
  var licDirty = false;   /* 파싱으로 면허 상태가 바뀌면 세부 조건 버튼도 다시 그린다 */
  var OPEN = { team: true, law: false, ref: false, notice: true, detail: false, report: false };

  /* 사유 문장이 바뀌면 위치로만 매기는 보정(ov)·삭제(removed) 키는 의미를 잃는다.
     저장할 때 문장의 사건 구성(서명)을 함께 적어 두고, 복원할 때 달라졌으면 버린다. */
  function editsSig() {
    if (!S.reason || !S.reason.trim()) return '';
    var p = P.parse(S.reason, { today: S.examDate });
    return (p.cases || []).map(function (c) { return c._k + ':' + c.type; }).join(',');
  }

  /* ---------------- 저장 / 복원 ---------------- */
  function save() {
    try {
      var o = {};
      for (var k in S) if (S.hasOwnProperty(k)) o[k] = S[k];
      o.cases = realCases((S.cases || []).filter(function (c) { return c && c.manual; }));
      o.editsSig = editsSig();
      localStorage.setItem(KEY, JSON.stringify(o));
    } catch (e) {}
  }
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return;
      if (o.industry && (TSV.INDUSTRY[o.industry] || o.industry === 'all')) S.industry = o.industry;
      S.examDate = U.todayISO();
      S.examTouched = false;
      if (o.license && o.license.status) S.license = { status: o.license.status, suspendEnd: o.license.suspendEnd || '' };
      S.licTouched = !!o.licTouched;
      S.licSeen = o.licSeen || '';
      if (o.docs && typeof o.docs === 'object') S.docs = o.docs;
      if (Array.isArray(o.cases)) {
        S.cases = o.cases.filter(function (c) {
          if (!c || !c.manual || !c.type || !TSV.TYPE[c.type]) return false;
          return !!(U.parseISO(c.date) || /^\d{4}-\d{1,2}$/.test(String(c.date || '')) || U.parseISO(c.confDate) || U.parseISO(c.endDate) || c.convDate);
        });
      }
      if (typeof o.reason === 'string') S.reason = o.reason;
      if (o.ov && typeof o.ov === 'object') S.ov = o.ov;
      if (o.removed && typeof o.removed === 'object') S.removed = o.removed;
      if (o.editsSig !== editsSig()) { S.ov = {}; S.removed = {}; }
      S.parcel = !!o.parcel;
      S.seq = Math.max(1, (o.seq | 0));
    } catch (e) {}
    S.examDate = U.todayISO();
    S.examTouched = false;
  }

  /* ---------------- 상태 경로 ---------------- */
  function setPath(path, val) {
    var p = path.split('.'), o = S;
    for (var i = 0; i < p.length - 1; i++) { if (!o[p[i]]) o[p[i]] = {}; o = o[p[i]]; }
    o[p[p.length - 1]] = val;
  }
  function getCase(id) {
    for (var i = 0; i < S.cases.length; i++) if (String(S.cases[i].id) === String(id)) return S.cases[i];
    return null;
  }
  function newCase(type) {
    S.seq++;
    var c = { id: S.seq, type: type || '', manual: true };
    if (!c.type) c.pending = true;
    applyDefaults(c);
    return c;
  }
  function realCases(list) {
    return (list || []).filter(function (c) { return c && c.type && TSV.TYPE[c.type]; });
  }
  function applyDefaults(c) {
    var t = TSV.TYPE[c.type];
    if (!t) return;
    if (t.sentence) { c.sentence = c.sentence || 'prison'; c.probYears = c.probYears || 2; }
    if (t.scope) { c.scope = c.scope || 'child'; }
    if (t.qualType) { c.qualType = c.qualType || S.industry; }
  }

  /* ---------------- 판정 ---------------- */
  function pruneEdits(p) {
    var keys = {};
    ((p && p.cases) || []).forEach(function (c) { if (c && c._k) keys[c._k] = 1; });
    var changed = false;
    Object.keys(S.ov || {}).forEach(function (k) {
      if (!keys[String(k).split(':')[0]]) { delete S.ov[k]; changed = true; }
    });
    Object.keys(S.removed || {}).forEach(function (k) {
      if (!keys[k]) { delete S.removed[k]; changed = true; }
    });
    if (changed) save();
  }

  function parsedCtx() {
    if (!S.reason || !S.reason.trim()) {
      return { cases: S.cases, missing: [], facts: [], checks: [], notes: [], conditionals: [], keywords: [], empty: true };
    }
    var p = P.parse(S.reason, { today: S.examDate });
    if (!S.examTouched && p.examDate && U.parseISO(p.examDate) && p.examDate !== S.examDate) {
      S.examDate = p.examDate;
      save();
      p = P.parse(S.reason, { today: S.examDate });
    }
    pruneEdits(p);
    var r0 = P.resolve(p, { ov: S.ov, removed: S.removed, industry: S.industry, today: S.examDate });
    r0._parsed = p;
    return r0;
  }

  function evaluateWith(r0, ind) {
    var manual = realCases((S.cases || []).filter(function (c) { return c && c.manual; }));
    return TSV.evaluateAll({
      industry: ind === 'all' ? 'bus' : ind,
      examDate: S.examDate,
      license: S.license,
      parcel: S.parcel,
      docs: S.docs,
      cases: (r0.cases || []).concat(manual),
      extraChecks: r0.checks,
      extraNotes: r0.notes
    });
  }

  function syncCases(r0) {
    var manual = (S.cases || []).filter(function (c) { return c && c.manual; });
    var list = (r0.cases || []).map(function (c) {
      var o = {};
      for (var k in c) if (c.hasOwnProperty(k) && k.charAt(0) !== '_') o[k] = c[k];
      o._k = c._k; o._parsed = true;
      return o;
    });
    list = list.concat(manual);
    list.forEach(function (c) { if (!c.id) c.id = ++S.seq; });
    S.cases = list;
  }

  function model() {
    var q = (S.reason || '').trim();
    if (!q) {
      var e0 = { cases: [], missing: [], facts: [], checks: [], notes: [], conditionals: [], keywords: [], empty: true };
      var emptyRes = evaluateWith(e0, S.industry === 'all' ? 'bus' : S.industry);
      return { q: '', r0: e0, ind: S.industry === 'all' ? 'bus' : S.industry, res: emptyRes, hd: P.headline(emptyRes, e0), all: S.industry === 'all', empty: true };
    }
    var r0 = parsedCtx();
    if (!S.indTouched && r0.industry && r0.industry !== S.industry) S.industry = r0.industry;
    /* 문장이 현재 면허 상태를 말하면 그대로 반영한다(「운전면허 없는 상태」 등).
       사용자가 세부 조건에서 직접 고른 경우(licTouched)에는 그 선택을 유지하되,
       문장이 말하는 상태 자체가 바뀌면 파싱 결과를 다시 적용한다. */
    var ls = r0.licenseStatus || null;
    if (ls) {
      if (ls !== S.licSeen) { S.licTouched = false; S.licSeen = ls; }
      if (!S.licTouched) {
        if (S.license.status !== ls) licDirty = true;
        S.license.status = ls;
        if (ls !== 'suspended') S.license.suspendEnd = '';
      }
    } else if (S.licSeen) {
      S.licSeen = '';
      if (!S.licTouched) {
        if (S.license.status !== 'valid') licDirty = true;
        S.license = { status: 'valid', suspendEnd: '' };
      }
    }
    if (r0.parcel && !S.parcel) S.parcel = true;
    syncCases(r0);
    LAST = r0;
    var ind = (S.industry === 'all') ? 'bus' : S.industry;
    var res = evaluateWith(r0, ind);
    return { q: q, r0: r0, ind: ind, res: res, hd: P.headline(res, r0), all: S.industry === 'all', empty: false };
  }

  /* ---------------- 공통 조각 ---------------- */
  function ico(level) {
    if (level === 'block') return '<span style="color:var(--rose);font-weight:800">✕</span>';
    if (level === 'check') return '<span style="color:var(--amber);font-weight:800">!</span>';
    if (level === 'clear') return '<span style="color:var(--mint);font-weight:800">✓</span>';
    return '<span style="color:var(--ink3);font-weight:800">·</span>';
  }
  function dateField(label, bind, val, hint) {
    /* 「2025년 1월」처럼 일자 없이 인식된 날짜는 date 입력칸에 넣을 수 없으므로
       칸은 비우고, 무엇으로 읽었는지 아래에 적어 준다. */
    var ym = /^\d{4}-\d{1,2}$/.test(String(val || ''));
    var note = ym
      ? dotDate(val) + ' (월 단위)로 인식해 그 달 1일~말일 구간으로 계산했습니다. 일자를 넣으면 더 정확해집니다.' + (hint ? ' ' + hint : '')
      : hint;
    return '<div class="field"><span>' + esc(label) + '</span>' +
      '<input type="date" data-bind="' + bind + '" value="' + esc(ym ? '' : (val || '')) + '">' +
      (note ? '<span class="note" style="display:block;margin-top:4px">' + esc(note) + '</span>' : '') +
      '</div>';
  }
  function selectField(label, bind, opts, val) {
    var h = '<div class="field"><span>' + esc(label) + '</span><select data-bind="' + bind + '">';
    opts.forEach(function (o) {
      h += '<option value="' + esc(o[0]) + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
    });
    return h + '</select></div>';
  }
  function docNeeded(d) {
    if (d.need === 'always') return true;
    if (d.need === 'criminal') return S.cases.some(function (c) { var t = TSV.TYPE[c.type]; return t && t.sentence; });
    if (d.need === 'prison') return S.cases.some(function (c) { var t = TSV.TYPE[c.type]; return t && t.sentence && c.sentence !== 'probation'; });
    if (d.need === 'probation') return S.cases.some(function (c) { var t = TSV.TYPE[c.type]; return t && t.sentence && c.sentence === 'probation'; });
    if (d.need === 'qualcancel') return S.cases.some(function (c) { return c.type === 'qual_cancel'; });
    return false;
  }
  var ROLE_LABEL = { exam: '시험일', end: '출소·종료일', conf: '확정·선고일', cancel: '취소일', suspend: '정지일', event: '사건일' };
  function dotDate(s) { return s ? String(s).replace(/-/g, '.') : ''; }
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  function examEcho() {
    var t = U.parseISO(S.examDate);
    if (!t) return '시험 예정일을 확인해 주세요.';
    return dotDate(S.examDate) + ' (' + WEEK[t.getDay()] + ') 기준으로 결격기간을 계산합니다.';
  }
  function openAttr(key, dflt) {
    var v = OPEN.hasOwnProperty(key) ? OPEN[key] : dflt;
    return v ? ' open' : '';
  }

  /* ---------------- 판정 히어로 ---------------- */
  function headlineHTML(hd, ind) {
    var h = '<div class="desk-hl ' + hd.state + '">';
    h += '<div class="hrow"><span class="badge ' + hd.state + '">' + esc(hd.badge) + '</span>' +
      '<span class="kicker">' + esc(P.util.indLabel(ind === 'all' ? 'bus' : ind)) + ' · ' + esc(dotDate(S.examDate)) + ' 시험 기준</span></div>';
    h += '<div class="hmain">' + esc(hd.main) + '</div>';
    h += '<span class="hglyph" aria-hidden="true">' + (hd.state === 'ok' ? '✓' : hd.state === 'out' ? '✕' : '!') + '</span>';
    if (hd.basis) h += '<div class="hsub">' + esc(hd.basis) + '</div>';
    if (hd.fromLabel) h += '<div class="hfrom">' + hd.fromLabel + '</div>';
    h += '</div>';
    return h;
  }

  /* ---------------- 4인 팀 ---------------- */
  function memberCard(cls, av, name, role, chip, body) {
    return '<div class="member ' + cls + '" data-state="done">' +
      '<div class="mh"><span class="av">' + av + '</span>' +
      '<div><div class="mn">' + esc(name) + '</div><div class="mr">' + esc(role) + '</div></div>' + chip + '</div>' +
      '<div class="mb">' + body + '</div></div>';
  }
  function teamHTML(res, r0, ind, opts) {
    opts = opts || {};
    var n = (r0.cases || []).length;
    var c1 = '<span class="st ' + (r0.unmatched && r0.unmatched.length ? 'warn' : 'done') + '">' + (n ? '사실관계 ' + n + '건' : '확인 필요') + '</span>';
    var c2 = res.activeBlocks.length ? '<span class="st stop">결격 ' + res.activeBlocks.length + '</span>' : '<span class="st done">조문 대조 완료</span>';
    var c3 = res.checks.length ? '<span class="st warn">확인 ' + res.checks.length + '</span>' : '<span class="st done">예외 확인</span>';
    var c4 = res.verdict === 'available' ? '<span class="st done">시험응시 가능</span>'
      : res.verdict === 'unavailable' ? '<span class="st stop">시험응시 결격</span>'
      : '<span class="st warn">확인 필요</span>';

    var h = '<div class="teamh">4인 팀 판정 — 한 번에 도출된 결과</div><div class="members" id="memberList">';
    h += memberCard('m1', '①', '접수요원', '입력 파싱 · 사실관계 추출', c1, m1Body(r0, ind));
    h += memberCard('m2', '②', '법령판정관', '여객법 · 화물법 · 도로교통법 조문 대조', c2, m2Body(res));
    h += memberCard('m3', '③', '예외검증관', '면허정지 vs 취소 · 특강법 · 업종 차이', c3, m3Body(res, r0));
    h += memberCard('m4', '④', '안내문작성관', '응시자 안내문 · A4 인쇄', c4, m4Body(res, opts.compact));
    h += '</div>';
    return h;
  }
  function m1Body(r0, ind) {
    var h = '';
    if (!(r0.facts || []).length) {
      h += '<p class="note">사실관계를 읽지 못했습니다. 사유를 더 적어 주세요.</p>';
    } else {
      h += '<ul class="facts">';
      r0.facts.forEach(function (f) {
        h += '<li' + (f.miss ? ' class="miss"' : '') + '><span>' + esc(f.k) + '</span><b>' + esc(f.v) + '</b></li>';
      });
      h += '</ul>';
    }
    if ((r0.keywords || []).length) {
      h += '<div class="chips" style="margin-top:9px">' + r0.keywords.map(function (k) {
        return '<span class="chip">' + esc(k) + '</span>';
      }).join('') + '</div>';
    }
    if (r0.industry && r0.industry !== ind && ind !== 'all') {
      h += '<p class="note" style="margin-top:8px">입력의 「' + esc(r0.industryWord) + '」를 읽어 업종을 ' + esc(P.util.indLabel(r0.industry)) + '으로 보았습니다. 위 업종 버튼으로 바꿀 수 있습니다.</p>';
    }
    if (r0.unmatched && r0.unmatched.length) {
      h += '<p class="note" style="margin-top:8px;color:var(--amber)">' + esc(r0.unmatched.join(' ')) + '</p>';
    }
    return h;
  }
  function m2Body(res) {
    var rows = [];
    (res.blocks || []).forEach(function (b) {
      var lvl = b.active ? 'block' : 'clear';
      rows.push('<li>' + ico(lvl) + ' <b>' + esc(b.label) + '</b>' + (b.active ? '' : ' <span class="pill green" style="font-size:10px">기간 경과</span>') +
        '<br><span class="note">' + esc(b.tag) + (b.basis ? ' · ' + esc(b.basis) : '') +
        (b.release ? ' → ' + (b.active ? '<b style="color:var(--rose)">' + esc(dotDate(b.release)) + ' 만료</b>' : '<b style="color:var(--mint)">' + esc(dotDate(b.release)) + ' 만료</b>') : '') + '</span></li>');
    });
    (res.clears || []).forEach(function (c) {
      rows.push('<li>' + ico('clear') + ' <b>' + esc(c.label || c.tag) + '</b><br><span style="font-size:11.6px">' + esc(c.text) + '</span></li>');
    });
    if (!rows.length) return '<p class="note">대조할 처분·전과가 없습니다.</p>';
    return '<ul>' + rows.join('') + '</ul>';
  }
  function m3Body(res) {
    var rows = [];
    (res.checks || []).forEach(function (i) {
      rows.push('<li>' + ico('check') + ' <b>' + esc(i.label || i.tag) + '</b><br><span style="font-size:11.6px">' + esc(i.text) + '</span></li>');
    });
    (res.infos || []).forEach(function (i) {
      if (i.tag === '서류 확인') return;
      rows.push('<li>' + ico('info') + ' <b>' + esc(i.tag) + '</b>' + (i.label ? ' — ' + esc(i.label) : '') + '<br><span style="font-size:11.6px">' + esc(i.text) + '</span></li>');
    });
    if (!rows.length) return '<p class="note">적용할 예외·경합 사유가 없습니다.</p>';
    return '<ul>' + rows.join('') + '</ul>';
  }
  function m4Body(res, compact) {
    if (compact) {
      var hd = P.headline(res, {});
      return '<p class="note" style="margin-bottom:2px"><b style="color:var(--ink)">' + esc(hd.main) + '</b></p>' +
        '<p class="note">' + (hd.fromLabel ? hd.fromLabel.replace(/<[^>]+>/g, '') : '안내문은 아래 「응시자 안내문」에서 확인하세요.') + '</p>' +
        '<div class="btnrow no-print"><button type="button" class="btn sm" data-act="copy">안내문 복사</button>' +
        '<button type="button" class="btn ghost sm" data-act="print">A4 인쇄</button></div>';
    }
    var h = '<div class="notice">' + esc(res.notice) + '</div>';
    h += '<div class="btnrow no-print">';
    h += '<button type="button" class="btn sm" data-act="copy">안내문 복사</button>';
    h += '<button type="button" class="btn ghost sm" data-act="print">A4 인쇄 · PDF</button>';
    h += '</div>';
    return h;
  }

  /* ---------------- 보완 입력 ---------------- */
  function fillFieldHTML(m) {
    var h = '<div class="fill">';
    h += '<b>' + esc(m.caseLabel) + ' — ' + esc(m.fieldLabel) + '</b>';
    h += '<p class="note">' + esc(m.why) + '</p>';
    if (m.thresholdLabel) h += '<p class="note th">' + esc(m.thresholdLabel) + '</p>';
    if (m.type === 'date') {
      h += '<div class="frow"><input type="date" data-fill="' + esc(m.key) + '" aria-label="' + esc(m.fieldLabel) + '">';
      if (m.suggest) {
        h += '<button type="button" class="btn ghost sm" data-act="useSuggest" data-key="' + esc(m.key) + '" data-val="' + esc(m.suggest) + '">추정 ' + esc(dotDate(m.suggest)) + ' 넣기</button>';
      }
      h += '</div>';
    } else if (m.type === 'select') {
      h += '<div class="frow"><select data-fill="' + esc(m.key) + '" aria-label="' + esc(m.fieldLabel) + '">';
      h += '<option value="">선택</option>';
      (m.options || []).forEach(function (o) {
        h += '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>';
      });
      h += '</select></div>';
    }
    h += '</div>';
    return h;
  }
  function fillHTML(r0) {
    var ms = (r0.missing || []).filter(function (m) { return m.type !== 'toggle' && (m.type === 'select' || m.years > 0); });
    var tg = (r0.missing || []).filter(function (m) { return m.type === 'toggle'; });
    var op = (r0.optional || []).filter(function (m) { return m.type === 'date' || m.type === 'select' || m.type === 'toggle'; });
    if (!ms.length && !tg.length && !op.length) return '';
    var h = '';
    if (ms.length || tg.length) {
      var onlyToggles = !ms.length;
      h += '<div class="card"><div class="card-h"><h2>' + (onlyToggles ? '예외 확인' : '보완 입력') + '</h2><span class="who">' +
        (onlyToggles ? '해당되면 판정이 달라집니다' : '이 항목만 채우면 확정됩니다') + '</span></div><div class="card-b">';
      h += '<p class="note" style="margin-bottom:11px">' + (onlyToggles
        ? '입력한 내용으로 판정은 끝났습니다. 아래 예외에 해당하면 스위치를 켜 주세요.'
        : '입력에 없던 핵심 사실입니다. 채우는 즉시 판정이 다시 계산됩니다.') + '</p>';
      ms.forEach(function (m) { h += fillFieldHTML(m); });
      tg.forEach(function (m) {
        h += '<div class="fill">';
        h += '<label class="toggle" style="margin:0;background:#fff"><input type="checkbox" data-fill="' + esc(m.key) + '"' + (m.checked ? ' checked' : '') + '>' +
          '<span><b>' + esc(m.fieldLabel) + '</b>' + esc(m.why) + '</span></label>';
        h += '</div>';
      });
      h += '</div></div>';
    }
    if (op.length) {
      var opNames = [];
      op.forEach(function (m) { if (m.fieldLabel && opNames.indexOf(m.fieldLabel) < 0) opNames.push(m.fieldLabel); });
      h += '<div class="card"><div class="card-b" style="padding-top:6px;padding-bottom:6px">';
      h += '<details class="acc" id="optFill" data-acc="opt"' + (S.optOpen ? ' open' : '') + '><summary>선택 입력 — ' + esc(opNames.join('·')) + ' 입력 (비워 두어도 위 판정은 그대로입니다)</summary>';
      h += '<div style="padding:10px 2px 4px">';
      op.forEach(function (m) { h += fillFieldHTML(m); });
      h += '</div></details></div></div>';
    }
    return h;
  }

  /* ---------------- 법령 근거 ---------------- */
  function lawHTML(res) {
    var tags = [];
    (res.blocks || []).concat(res.checks || []).forEach(function (i) {
      if (i.tag && /여객법|화물법|도로교통법|특강법|아청법|시행령|시행규칙|특가법/.test(i.tag) && tags.indexOf(i.tag) < 0) tags.push(i.tag);
    });
    var rows = (res.items || []).filter(function (i) { return i.level !== 'clear' && (i.start || i.release); });
    var h = '<div class="card"><div class="card-h"><h2>법령 근거 · 기산일 계산</h2><span class="who">시험일 기준 역산</span></div><div class="card-b">';
    if (tags.length) {
      h += '<div class="chips" style="margin-bottom:10px">' + tags.map(function (t) {
        return '<span class="chip a">' + esc(t) + '</span>';
      }).join('') + '</div>';
    }
    if (rows.length) {
      rows.slice(0, 6).forEach(function (i) {
        var cls = i.level === 'block' ? 'red' : (i.level === 'check' ? 'amber' : 'green');
        h += '<div class="lawrow"><span class="tag ' + cls + '">' + (i.level === 'block' ? '결격' : (i.level === 'check' ? '확인' : '경과')) + '</span>' +
          '<div style="min-width:0"><b>' + esc(i.label || i.tag) + '</b> — ' + esc(i.tag || '') +
          '<br><span class="note">' + (i.start ? '기산 ' + esc(dotDate(i.startYM || i.start)) + (i.startYM ? ' (월 단위)' : '') : '기산일 미확인') + (i.years ? ' + ' + i.years + '년' : '') +
          (i.release ? ' → <b>' + esc(dotDate(i.release)) + '</b> 만료' : '') + '</span></div></div>';
      });
    } else {
      h += '<p class="note">계산할 처분·전과가 없습니다.</p>';
    }
    h += '<div class="note" style="margin-top:10px;padding-top:9px;border-top:1px solid var(--line2)">가장 늦은 만료일이 최종 결격기간입니다. 만료일 <b>다음 날</b>부터 접수하세요.</div>';
    h += '</div></div>';
    return h;
  }

  /* ---------------- 업종 비교 ---------------- */
  function cmpAllHTML(r0) {
    var h = '<div class="card"><div class="card-h"><h2>업종 3종 비교</h2><span class="who">같은 사유 · 업종만 다르게</span></div><div class="card-b"><div class="cmp3">';
    var manual = realCases((S.cases || []).filter(function (c) { return c && c.manual; }));
    ['bus', 'taxi', 'truck'].forEach(function (k) {
      var res = evaluateWith(r0, k);
      var hd = P.headline(res, r0);
      var badge = hd.badge;
      var line2 = '', line3 = '';
      var yrs = 0;
      if (res.verdict === 'available') { line2 = '지금 응시 가능'; line3 = '결격사유 없음'; }
      else if (res.verdict === 'unavailable') {
        line2 = hd.from ? dotDate(hd.from) + '부터 응시 가능' : '면허 재취득 후 응시 가능';
        line3 = (res.blocks[0] && res.blocks[0].tag) || '';
      } else {
        yrs = P.probeYears((r0.cases || []).concat(manual), k, S.examDate);
        badge = '확인 필요 · ' + (yrs ? '결격 ' + yrs + '년' : '결격 아님');
        line2 = (r0.missing && r0.missing[0]) ? r0.missing[0].fieldLabel + ' 확인 필요' : '서류 확인 필요';
        line3 = yrs ? '' : '이 사유로는 결격 아님';
      }
      h += '<div class="c">';
      h += '<div class="nm">' + TSV.INDUSTRY[k].icon + ' ' + esc(TSV.INDUSTRY[k].label) + '</div>';
      h += '<div><span class="badge sm ' + hd.state + '">' + esc(badge) + '</span></div>';
      h += '<div class="dt">' + esc(line2) + '</div>';
      if (line3) h += '<div class="dt">' + esc(line3) + '</div>';
      h += '<button type="button" class="btn line sm" data-act="pickInd" data-val="' + k + '">4인 판정</button>';
      h += '</div>';
    });
    h += '</div></div></div>';
    return h;
  }
  function cmpStripHTML(r0, cur) {
    var h = '<div class="card"><div class="card-h"><h2>다른 업종이면</h2><span class="who">업종 차이 한눈에</span></div><div class="card-b"><div class="cmpstrip">';
    ['bus', 'taxi', 'truck'].forEach(function (k) {
      if (k === cur) return;
      var res = evaluateWith(r0, k);
      var hd = P.headline(res, r0);
      h += '<button type="button" class="chip" data-act="pickInd" data-val="' + k + '" style="font-size:11.5px;cursor:pointer">' +
        TSV.INDUSTRY[k].icon + ' ' + esc(TSV.INDUSTRY[k].label) + ' — <b style="color:' + (hd.state === 'ok' ? 'var(--mint-2)' : hd.state === 'out' ? 'var(--rose)' : 'var(--amber)') + '">' + esc(hd.badge) + '</b></button>';
    });
    h += '</div></div></div>';
    return h;
  }

  /* ---------------- 사건 카드 ---------------- */
  function caseCard(c, idx) {
    var t = TSV.TYPE[c.type] || {};
    var groups = {};
    TSV.CASE_TYPES.forEach(function (x) { (groups[x.group] = groups[x.group] || []).push(x); });

    var h = '<div class="case" data-id="' + c.id + '">';
    h += '<div class="case-h"><span class="num">' + (idx + 1) + '</span>';
    h += '<select data-bind="case:' + c.id + '.type">';
    if (!c.type) h += '<option value="" selected>— 사유 선택 —</option>';
    Object.keys(groups).forEach(function (g) {
      h += '<optgroup label="' + esc(g) + '">';
      groups[g].forEach(function (x) {
        h += '<option value="' + x.id + '"' + (x.id === c.type ? ' selected' : '') + '>' + esc(x.label) + '</option>';
      });
      h += '</optgroup>';
    });
    h += '</select>';
    h += '<button type="button" class="del" data-act="delCase" data-id="' + c.id + '" aria-label="삭제">✕</button>';
    h += '</div>';

    h += '<div class="case-b">';
    if (!c.type) {
      h += '<p class="case-hint">사유를 고르면 날짜·형량 입력란이 나타납니다. 사유를 고르지 않은 항목은 판정에 쓰이지 않습니다.</p>';
      h += '</div></div>';
      return h;
    }
    if (t.dateHint) h += '<p class="case-hint">' + esc(t.dateHint) + '</p>';

    if (t.sentence) {
      h += '<div class="grid2">';
      h += '<div class="field"><span>형의 종류</span><select data-bind="case:' + c.id + '.sentence">' +
        '<option value="prison"' + (c.sentence !== 'probation' ? ' selected' : '') + '>실형(징역·금고)</option>' +
        '<option value="probation"' + (c.sentence === 'probation' ? ' selected' : '') + '>집행유예</option>' +
        '</select></div>';
      if (c.sentence === 'probation') {
        h += dateField('형 확정일', 'case:' + c.id + '.confDate', c.confDate);
        h += selectField('집행유예 기간', 'case:' + c.id + '.probYears',
          [[1, '1년'], [2, '2년'], [3, '3년'], [4, '4년'], [5, '5년']], c.probYears || 2);
      } else {
        h += dateField(t.endLabel || '실형 집행종료일(출소·형기만료·면제)', 'case:' + c.id + '.endDate', c.endDate,
          '출소증명원·형집행종료확인서로 확인');
      }
      h += '</div>';
      if (t.scope) {
        h += '<div class="grid2" style="margin-top:10px">';
        h += '<div class="field"><span>피해자 대상</span><select data-bind="case:' + c.id + '.scope">' +
          '<option value="child"' + (c.scope !== 'adult' ? ' selected' : '') + '>아동·청소년(아청법)</option>' +
          '<option value="adult"' + (c.scope === 'adult' ? ' selected' : '') + '>성인 대상</option>' +
          '</select></div><div></div></div>';
        h += '<label class="toggle" style="margin-top:10px"><input type="checkbox" data-bind="case:' + c.id + '.strongFlag"' +
          (c.strongFlag ? ' checked' : '') + '><span><b>특정강력범죄(특강법 제2조 제1항 제3호·제4호)에 해당</b>' +
          '흉기 휴대·2명 이상 합동, 강간 등 상해·치상, 또는 성범죄 2회 이상 실형 후 재범</span></label>';
      }
    } else {
      h += '<div class="grid2">';
      h += dateField(t.dateLabel || '날짜', 'case:' + c.id + '.date', c.date);
      if (t.conv) h += dateField('형 확정일(있으면)', 'case:' + c.id + '.convDate', c.convDate, '화물은 취소일·형 확정일 중 늦은 날 기준');
      if (t.endLabel) h += dateField(t.endLabel, 'case:' + c.id + '.endDate', c.endDate);
      if (t.qualType) {
        h += selectField('취소된 자격', 'case:' + c.id + '.qualType',
          TSV.QUAL_TYPES.map(function (q) { return [q.key, q.label]; }), c.qualType || S.industry);
      }
      h += '</div>';
    }
    h += '</div></div>';
    return h;
  }

  /* ---------------- 세부 조건 (좌측 옵션) ---------------- */
  function detailFormHTML() {
    var expNeedText = function () {
      return S.industry === 'truck' ? '운전경력 2년 이상(사업용 운전경력이 있으면 1년 이상)' : '운전경력 1년 이상';
    };
    var h = '';
    h += '<label class="lb" style="margin-top:0">현재 운전면허 상태</label>';
    h += '<div class="seg">';
    h += '<button type="button" class="' + (S.license.status === 'valid' ? 'is-on' : '') + '" data-act="lic" data-val="valid">유효</button>';
    h += '<button type="button" class="' + (S.license.status === 'suspended' ? 'is-on' : '') + '" data-act="lic" data-val="suspended">정지 중</button>';
    h += '<button type="button" class="' + (S.license.status === 'revoked' ? 'is-on warn' : '') + '" data-act="lic" data-val="revoked">취소</button>';
    h += '<button type="button" class="' + (S.license.status === 'none' ? 'is-on warn' : '') + '" data-act="lic" data-val="none">미보유</button>';
    h += '</div>';
    if (S.license.status === 'none') {
      h += '<p class="note" style="margin-top:8px;color:var(--rose)">현재 운전면허가 없어 응시할 수 없습니다. 운전면허를 취득하고 ' + expNeedText() + '을 채운 뒤 응시하세요.</p>';
    }
    if (S.license.status === 'suspended') {
      h += '<div style="margin-top:10px">' + dateField('정지 종료일', 'license.suspendEnd', S.license.suspendEnd, '정지 기간이 끝나야 응시할 수 있습니다.') + '</div>';
    }
    if (S.license.status === 'revoked') {
      h += '<p class="note" style="margin-top:8px;color:var(--rose)">면허를 다시 취득한 뒤 응시할 수 있습니다. 재취득 후 ' + expNeedText() + '도 확인하세요.</p>';
    }
    if (S.industry === 'truck') {
      h += '<label class="toggle" style="margin-top:12px"><input type="checkbox" data-bind="parcel"' + (S.parcel ? ' checked' : '') +
        '><span><b>택배서비스 운전업무 종사 예정</b>화물법 제9조의2에 따라 자격과 별개로 최대 20년 종사 제한이 적용됩니다.</span></label>';
    }

    h += '<label class="lb">사건·처분 <span class="opt">자동 인식된 내용을 고칠 수 있습니다</span></label>';
    if (!S.cases.length) {
      h += '<div class="empty"><b>인식된 사건이 없습니다</b>사유를 입력하면 자동으로 채워집니다.</div>';
    } else {
      S.cases.forEach(function (c, i) { h += caseCard(c, i); });
    }
    h += '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">';
    h += '<button type="button" class="btn tint sm" data-act="addCase">＋ 처분·전과 직접 추가</button>';
    h += '<button type="button" class="btn line sm" data-act="addSample">예시 3건</button>';
    h += '</div>';

    h += '<label class="lb" style="margin-top:16px">확인 서류 <span class="opt">접수 전 준비</span></label><div class="docs">';
    TSV.DOCS.forEach(function (d) {
      var need = docNeeded(d);
      var on = !!S.docs[d.id];
      h += '<label class="doc' + (need ? ' is-need' : '') + '"><input type="checkbox" data-bind="doc:' + d.id + '"' + (on ? ' checked' : '') + '>' +
        '<span class="t">' + esc(d.label) + '</span>' +
        '<span class="need' + (need ? ' on' : '') + '">' + (need ? '필요' : '해당 시') + '</span></label>';
    });
    h += '</div>';
    h += '<p class="note no-print" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line2)">입력한 내용은 이 기기의 브라우저에만 저장됩니다. 외부로 전송되지 않습니다.</p>';
    return h;
  }

  function docsCardHTML() {
    var h = '<div class="card"><div class="card-h"><h2>준비 서류</h2><span class="who">접수 전 확인</span></div><div class="card-b"><div class="docs">';
    TSV.DOCS.forEach(function (d) {
      var need = docNeeded(d);
      if (!need) return;
      var on = !!S.docs[d.id];
      h += '<div class="doc' + (on ? '' : ' is-need') + '"><span class="t">' + esc(d.label) + '</span>' +
        '<span class="need' + (on ? '' : ' on') + '">' + (on ? '확인' : '미확인') + '</span></div>';
    });
    h += '</div></div></div>';
    return h;
  }

  /* ---------------- 보고서 ---------------- */
  function reportHeadHTML() {
    return '<div class="print-head">' +
      '<div><div class="ph-t">자격시험 결격사유 검증 결과</div>' +
      '<div class="ph-s">' + esc(P.util.indLabel(S.industry === 'all' ? 'bus' : S.industry)) + ' · 시험 예정일 ' + esc(dotDate(S.examDate)) + ' · 여객자동차 운수사업법 제24조 / 화물자동차 운수사업법 제9조</div></div>' +
      '<div class="ph-mark"><span class="t">T</span>S</div></div>';
  }
  function reportHTML(m) {
    var res = m.res, hd = m.hd;
    var cls = hd.state === 'ok' ? 'v-available' : hd.state === 'out' ? 'v-unavailable' : 'v-check';
    var h = reportHeadHTML();
    h += '<div class="verdict ' + cls + '">';
    h += '<div class="vk">' + esc(res.industryLabel) + ' · ' + esc(dotDate(m.r0.examDate || S.examDate)) + ' 시험 기준' + (S.industry === 'all' ? ' · 전체 비교 중(보고서는 버스 기준)' : '') + '</div>';
    h += '<div class="vv">' + esc(hd.main) + '</div>';
    h += '<div class="vd">' + esc(hd.basis) + '</div>';
    if (hd.fromLabel) h += '<div class="vfrom">' + hd.fromLabel.replace(/<b>/g, '<b style="font-size:18px">') + '</div>';
    h += '</div>';

    h += '<div class="card"><div class="card-h"><h2>판정 요약</h2><span class="who">④ 최종 검수·보고관</span></div><div class="card-b">';
    h += '<div class="chips" style="margin-bottom:12px">';
    h += '<span class="chip a">결격 중 ' + res.activeBlocks.length + '</span>';
    if (res.expiredBlocks.length) h += '<span class="chip c">기간 경과 ' + res.expiredBlocks.length + '</span>';
    h += '<span class="chip b">확인 필요 ' + res.checks.length + '</span>';
    h += '<span class="chip c">결격 아님 ' + res.clears.length + '</span>';
    h += '</div>';
    if (res.blocks.length) {
      res.blocks.forEach(function (b) {
        var lvl = b.active ? 'block' : 'clear';
        h += '<div style="display:flex;gap:9px;padding:9px 0;border-bottom:1px solid var(--line2)">' + ico(lvl) +
          '<div style="min-width:0"><b>' + esc(b.label) + '</b>' +
          (b.active ? '' : ' <span class="pill green" style="font-size:10px">기간 경과</span>') + '<br>' +
          '<span class="note">' + esc(b.tag) + (b.basis ? ' · ' + esc(b.basis) : '') +
          (b.release ? ' → ' + (b.active ? '<b style="color:var(--rose)">' + esc(b.release) + ' 만료</b>' : '<b style="color:var(--mint)">' + esc(b.release) + ' 만료</b>') : '') + '</span>' +
          (b.note ? '<br><span class="note">' + esc(b.note) + '</span>' : '') + '</div></div>';
      });
    } else {
      h += '<p class="note">' + (res.checks.length ? '결격으로 확정된 항목은 아직 없습니다. 확인 항목을 채우면 판정이 확정됩니다.' : '결격사유에 해당하는 항목이 없습니다.') + '</p>';
    }
    h += '</div></div>';

    h += reportExtraHTML(res);

    var tags = {};
    res.blocks.concat(res.checks).forEach(function (i) { if (i.tag && /여객법|화물법|도로교통법|특강법|아청법|시행령|시행규칙/.test(i.tag)) tags[i.tag] = 1; });
    var tagList = Object.keys(tags);
    if (tagList.length) {
      h += '<div class="card"><div class="card-h"><h2>근거 조문</h2><span class="who">국가법령정보센터</span></div><div class="card-b">';
      h += '<div class="chips">' + tagList.map(function (t) { return '<span class="chip">' + esc(t) + '</span>'; }).join('') + '</div>';
      h += '<div class="chips" style="margin-top:10px">' + TSV.LINKS.slice(0, 6).map(function (l) {
        return '<a class="chip" href="' + l.url + '" target="_blank" rel="noopener">🔗 ' + esc(l.name) + '</a>';
      }).join('') + '</div>';
      h += '</div></div>';
    }

    h += docsCardHTML();

    h += '<div class="card"><div class="card-h"><h2>응시자 안내문</h2><span class="who">복사해서 그대로 전달</span></div><div class="card-b">';
    h += '<div class="notice" id="noticeText">' + esc(res.notice) + '</div>';
    h += '<div class="btnrow no-print">';
    h += '<button type="button" class="btn" data-act="copy">안내문 복사</button>';
    h += '<button type="button" class="btn ghost" data-act="print">인쇄 · PDF 저장</button>';
    h += '</div>';
    h += '</div></div>';

    h += '<p class="foot">본 검토는 제출된 자료 기준의 사전 검토입니다. 최종 판정은 접수 기관의 확인과 판결문·운전경력증명서 원본에 따릅니다.</p>';
    return h;
  }
  function reportExtraHTML(res) {
    var h = '';
    var checks = res.checks.filter(function (i) { return i.m !== 1; });
    if (checks.length) {
      h += '<div class="card"><div class="card-h"><h2>확인 필요 항목</h2><span class="who">③ 예외·경합 판정관</span></div><div class="card-b">';
      checks.forEach(function (i) {
        h += '<div class="trap" style="margin-bottom:8px"><span class="x">!</span><div><b>' + esc(i.label || i.tag) + '</b> ' + esc(i.text) + '</div></div>';
      });
      h += '</div></div>';
    }
    if (res.clears.length) {
      h += '<div class="card"><div class="card-h"><h2>결격 아님으로 확인</h2><span class="who">근거까지 확인</span></div><div class="card-b">';
      res.clears.forEach(function (i) {
        h += '<div style="display:flex;gap:8px;margin-bottom:9px;font-size:12.6px;color:var(--ink2)">' + ico('clear') +
          '<div><b style="color:var(--ink)">' + esc(i.label || i.tag) + '</b> — ' + esc(i.text) + '</div></div>';
      });
      h += '</div></div>';
    }
    var infos = res.infos.filter(function (i) { return i.m !== 1; });
    if (infos.length) {
      h += '<div class="card"><div class="card-h"><h2>참고 사항</h2><span class="who">업종 차이 · 경합</span></div><div class="card-b">';
      infos.forEach(function (i) {
        h += '<div style="display:flex;gap:8px;margin-bottom:9px;font-size:12.6px;color:var(--ink2)">' + ico('info') +
          '<div><b style="color:var(--ink)">' + esc(i.tag) + '</b> — ' + esc(i.text) + '</div></div>';
      });
      h += '</div></div>';
    }
    return h;
  }

  /* ---------------- 법령 비교표 (참고) ---------------- */
  function refHTML() {
    var h = '';
    h += '<div class="sec-title"><span class="n">1</span>업종별 결격사유 비교 <span class="note" style="font-weight:600">2026-12-01 기준</span></div>';
    h += '<div class="card"><div class="card-h"><h2>버스 ↔ 택시 ↔ 화물</h2><span class="who">표를 좌우로 넘겨 보세요</span></div><div class="card-b" style="padding-top:12px">';
    h += '<div class="tablewrap"><table class="cmp"><thead><tr><th>결격사유</th><th>🚌 버스</th><th>🚕 택시 (일반·개인)</th><th>🚚 화물</th></tr></thead><tbody>';
    var rows = [
      ['적용 조문', '여객법 <b>제24조 제3항</b>', '여객법 <b>제24조 제3항</b> + <b>제4항</b>·시행령 제16조', '화물법 <b>제9조</b>'],
      ['특강법·특가법·마약·상습범<br><span class="note">금고 이상 실형</span>', '<span class="pill red">2년</span><br>집행종료·면제일부터', '<span class="pill red">20년</span><br>제3항 2년 + 제4항 가중', '<span class="pill green">결격 아님</span><br>택배 운전업무만 20년'],
      ['위 죄<br><span class="note">금고 이상 집행유예</span>', '<span class="pill red">유예기간 중</span>', '<span class="pill red">유예기간 중</span>', '<span class="pill green">결격 아님</span>'],
      ['성폭력·아청법<br><span class="note">금고 이상</span>', '<span class="pill green">결격 아님</span><br>특강법 해당 시 2년', '<span class="pill red">20년</span><br>제4항 제1호 나목·다목', '<span class="pill green">결격 아님</span><br>택배 20년 + 아청법 제56조'],
      ['음주·약물운전<br><span class="note">면허 취소</span>', '<span class="pill red">5년</span><br>면허취소일', '<span class="pill red">5년</span><br>면허취소일', '<span class="pill red">5년</span><br>취소일·형 확정일 중 늦은 날'],
      ['무면허·정지 중 운전', '<span class="pill red">5년</span><br>형 확정일', '<span class="pill red">5년</span><br>형 확정일', '<span class="pill red">5년</span><br>형 확정일'],
      ['대형 사고로 취소<br><span class="note">3명 이상 사망 등</span>', '<span class="pill red">5년</span>', '<span class="pill red">5년</span>', '<span class="pill red">5년</span>'],
      ['음주운전<br><span class="note">면허 정지</span>', '<span class="pill red">3년</span>', '<span class="pill red">3년</span>', '<span class="pill green">결격 아님</span><br>정지 결격 규정 없음'],
      ['난폭운전·공동위험행위로 취소', '<span class="pill red">3년</span>', '<span class="pill red">3년</span>', '<span class="pill red">3년</span>'],
      ['보복운전(특수상해 등)으로 정지', '<span class="pill green">결격 아님</span>', '<span class="pill green">결격 아님</span>', '<span class="pill green">결격 아님</span>'],
      ['사고 후 미조치(뺑소니)로 취소', '<span class="pill green">결격 아님</span>', '<span class="pill green">결격 아님</span>', '<span class="pill green">결격 아님</span>'],
      ['운전자격 취소 후', '<span class="pill red">1년</span><br>시행규칙 제53조 제2항', '<span class="pill red">1년</span><br>시행규칙 제53조 제2항', '<span class="pill red">2년</span><br>법 제9조 제2호'],
      ['벌금형 단독', '<span class="pill green">결격 아님</span>', '<span class="pill green">결격 아님</span>', '<span class="pill green">결격 아님</span>'],
      ['면허 정지·취소 중 응시', '<span class="pill amber">불가</span>', '<span class="pill amber">불가</span>', '<span class="pill amber">불가</span>']
    ];
    rows.forEach(function (r) {
      h += '<tr><th>' + r[0] + '</th><td>' + r[1] + '</td><td>' + r[2] + '</td><td>' + r[3] + '</td></tr>';
    });
    h += '</tbody></table></div><p class="tbl-note">※ 결격기간은 시험일(접수일 아님)을 기준으로 계산합니다.</p></div></div>';

    h += '<div class="sec-title"><span class="n">2</span>기산일 4종 — 여기서 판정이 갈립니다</div>';
    h += '<div class="card"><div class="card-b" style="padding-top:12px"><div class="tablewrap"><table class="calc"><thead><tr><th>기산일</th><th>적용 사유</th><th>계산</th></tr></thead><tbody>';
    [['면허취소일', '음주·약물 취소, 대형사고 취소, 난폭·공동위험 취소', '취소일 + 5년 / 3년'],
     ['형 확정일', '무면허·정지 중 운전(벌금 이상), 화물의 음주취소(형 확정일이 늦을 때)', '확정일 + 5년'],
     ['실형 집행종료·면제일', '특강법·특가법·마약·상습범 실형', '종료일 + 2년 / 택시 최대 20년'],
     ['집행유예 만료일', '특강법 등 집행유예', '만료일까지 결격 → 만료 시 해제'],
     ['자격취소일', '버스·택시 자격취소 / 화물 자격취소', '취소일 + 1년 / 2년'],
     ['정지처분일', '음주운전으로 인한 면허 정지', '처분일 + 3년']].forEach(function (r) {
      h += '<tr><td><b>' + r[0] + '</b></td><td>' + r[1] + '</td><td class="mono">' + r[2] + '</td></tr>';
    });
    h += '</tbody></table></div></div></div>';

    h += '<div class="sec-title"><span class="n">3</span>4인 팀 프로세스 체크리스트</div>';
    h += '<div class="proc">';
    h += '<div class="pcard"><div class="ph"><span class="pn">1</span><h3>① 접수요원 — 입력 파싱·사실관계</h3></div><ul>' +
      '<li>응시 업종 확정 — 버스 / 일반·개인택시 / 화물</li><li>현재 운전면허 유효 여부 — 정지·취소 중이면 즉시 부적격</li>' +
      '<li>시험 예정일 확정(결격기간은 시험일 기준)</li><li>서류: 운전면허증 · 운전경력증명서 · 운전적성 정밀검사(3년 유효)</li>' +
      '<li>형사 전력이 있으면 판결문, 실형이면 출소증명원·형집행종료확인서</li></ul></div>';
    h += '<div class="pcard"><div class="ph"><span class="pn">2</span><h3>② 법령판정관 — 조문·기산일 대조</h3></div><ul>' +
      '<li>업종별 적용 법조 분리 — 여객법 제24조 제3항 / 택시는 제4항·시행령 제16조 추가 / 화물법 제9조</li>' +
      '<li>판결문 「법령의 적용」에서 적용 법조 확인(죄명만으로 판단 금지)</li><li>기산일 4종 구분 — 형 확정일 ≠ 면허취소일 ≠ 집행종료일 ≠ 유예만료일</li>' +
      '<li>운전경력증명서로 실제 면허취소일·정지 이력 대조</li></ul></div>';
    h += '<div class="pcard"><div class="ph"><span class="pn">3</span><h3>③ 예외검증관 — 정지/취소·특강법·업종 차이</h3></div><ul>' +
      '<li>특정강력범죄법 제2조 해당 여부(흉기·2인 합동, 상해·치상, 성범죄 2회 이상 실형 재범)</li>' +
      '<li>특가법 제5조의9(보복범죄)·마약류·음주·무면허 병합 여부</li><li>택시 가중(최대 20년) 적용 대상인지 — 일반·개인택시만</li>' +
      '<li>업종 간 차이 확인 — 아청법·성폭력은 택시만, 화물은 택배만 제한</li><li>여러 건이면 가장 늦게 끝나는 결격기간 채택</li></ul></div>';
    h += '<div class="pcard"><div class="ph"><span class="pn">4</span><h3>④ 안내문작성관 — 판정·안내문</h3></div><ul>' +
      '<li>시험응시 가능 / 시험응시 결격(해제 가능일) / 확인 필요로 판정</li><li>근거 조문을 국가법령정보센터 링크와 함께 제시</li>' +
      '<li>응시자에게 전달할 안내 문구 작성 — 가능 시점·준비 서류 포함</li><li>접수 시 재확인 사항(운전경력·범죄경력 조회) 명시</li></ul></div>';
    h += '</div>';

    h += '<div class="sec-title"><span class="n">4</span>자주 틀리는 5가지</div><div class="traps">';
    h += '<div class="trap"><span class="x">✗</span><div><b>음주취소 5년을 형 확정일로 계산</b> — 여객법 제24조 제3항 제3호 가목은 면허취소일 기준입니다. 형량·벌금액과 무관합니다.</div></div>';
    h += '<div class="trap"><span class="x">✗</span><div><b>버스에 택시 20년 규정 적용</b> — 제24조 제4항은 일반·개인택시에만 적용됩니다(시행령 제16조 제1항).</div></div>';
    h += '<div class="trap"><span class="x">✗</span><div><b>화물에 음주 정지 3년 적용</b> — 화물법 제9조에는 정지처분 결격 규정이 없습니다. 제9조 제4호는 난폭·공동위험 <u>취소</u>만입니다.</div></div>';
    h += '<div class="trap"><span class="x">✗</span><div><b>아청법 단순 강간을 특강법으로 오인</b> — 아청법 제7조 제1항 단독은 특강법 제2조 제1항에 열거되지 않아 버스·화물 결격이 아닙니다(택시는 20년).</div></div>';
    h += '<div class="trap"><span class="x">✗</span><div><b>집행유예 만료 후에도 결격으로 오인</b> — 유예기간이 끝나면 형 선고의 효력이 상실되어(형법 제65조) 해제됩니다.</div></div>';
    h += '</div>';

    h += '<div class="sec-title"><span class="n">5</span>근거 조문 바로가기</div>';
    h += '<div class="card"><div class="card-b"><div class="chips" id="linkChips"></div>' +
      '<p class="note" style="margin-top:10px">국가법령정보센터(law.go.kr) 원문으로 연결됩니다. 법령은 개정될 수 있으므로 판정 시점의 시행본을 확인하세요.</p></div></div>';
    return h;
  }

  /* ---------------- 인식 미리보기 ---------------- */
  function updatePreview() {
    var box = root.document.getElementById('parsePreview');
    if (!box) return;
    var q = (S.reason || '').trim();
    if (!q) { box.innerHTML = ''; return; }
    var p = P.parse(S.reason, { today: S.examDate });
    var chips = [];
    if (p.industryWord) chips.push('<span class="chip c">업종 · ' + esc(p.industryWord) + '</span>');
    (p.keywords || []).forEach(function (k) { chips.push('<span class="chip a">' + esc(k) + '</span>'); });
    if (p.disp && p.disp.kind) {
      chips.push('<span class="chip b">' + (p.disp.kind === 'cancel' ? '면허취소' : '면허정지' + (p.disp.months ? ' ' + p.disp.months + '개월' : '')) + '</span>');
    }
    if (p.sentence && p.sentence.text) chips.push('<span class="chip b">' + esc(p.sentence.text) + '</span>');
    (p.dates || []).forEach(function (d) {
      chips.push('<span class="chip">📅 ' + esc(dotDate(d.iso)) + (d.ym ? ' (월 단위)' : '') +
        (d.role ? ' · ' + esc(ROLE_LABEL[d.role] || '') : '') + '</span>');
    });
    if (!chips.length) {
      box.innerHTML = '<div class="pv"><span class="k">인식</span><span class="note">사유·처분·날짜를 읽는 중입니다.</span></div>';
      return;
    }
    box.innerHTML = '<div class="pv"><span class="k">인식</span>' + chips.join('') + '</div>';
  }

  /* ---------------- 갱신 ---------------- */
  function refresh(kind) {
    kind = kind || 'res';
    var m = model();
    MODEL = m;
    save();
    if (licDirty) {
      licDirty = false;
      var dp = root.document.getElementById('detailPanel');
      if (dp) {
        dp.innerHTML = detailFormHTML();
        var acc = root.document.getElementById('accDetail');
        if (acc && OPEN.detail) acc.open = true;
      }
    }
    if (LAY && LAY.paint) LAY.paint(kind, m);
    updatePreview();
  }

  /* ---------------- 동작 ---------------- */
  function copyNotice(btn) {
    var el = root.document.getElementById('noticeText');
    var txt = (MODEL && MODEL.res && MODEL.res.notice) || (el ? el.innerText : '');
    if (!txt) return;
    function done(ok) {
      var old = btn.textContent;
      btn.textContent = ok ? '복사되었습니다 ✓' : '복사 실패 — 길게 눌러 선택';
      setTimeout(function () { btn.textContent = old; }, 1800);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { done(true); }, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = root.document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
      root.document.body.appendChild(ta);
      ta.focus(); ta.select();
      var ok = false;
      try { ok = root.document.execCommand('copy'); } catch (e) { ok = false; }
      root.document.body.removeChild(ta);
      done(ok);
    }
  }

  function onAct(act, el) {
    if (act === 'industry' || act === 'pickInd') {
      S.industry = el.getAttribute('data-val');
      S.indTouched = true;
      refresh('all');
    } else if (act === 'lic') {
      S.license.status = el.getAttribute('data-val');
      S.licTouched = true;
      S.licSeen = S.licSeen || S.license.status;
      if (S.license.status !== 'suspended') S.license.suspendEnd = '';
      refresh('detail');
    } else if (act === 'analyze') {
      S.indTouched = false;
      refresh('all');
      if (LAY && LAY.focusResult) LAY.focusResult();
    } else if (act === 'example') {
      S.reason = el.getAttribute('data-val') || '';
      S.indTouched = false;
      S.licTouched = false;
      dropStaleEdits();
      var ta = root.document.getElementById('reasonInput');
      if (ta) ta.value = S.reason;
      refresh('all');
      if (LAY && LAY.focusResult) LAY.focusResult();
    } else if (act === 'clearReason') {
      S.reason = ''; S.ov = {}; S.removed = {};
      refresh('all');
      var ta2 = root.document.getElementById('reasonInput');
      if (ta2) { ta2.value = ''; ta2.focus(); }
    } else if (act === 'useSuggest') {
      S.ov[el.getAttribute('data-key')] = el.getAttribute('data-val');
      refresh('res');
    } else if (act === 'goStep') {
      var n = parseInt(el.getAttribute('data-val'), 10);
      if (n === 2) { OPEN.detail = true; refresh('detail'); if (LAY && LAY.jump) LAY.jump('#accDetail'); }
      else if (n === 3) { if (LAY && LAY.jump) LAY.jump('#memberList'); }
      else if (n === 4) { if (LAY && LAY.jump) LAY.jump('#reportSection'); }
      else { if (LAY && LAY.jump) LAY.jump('#reasonInput'); }
    } else if (act === 'toStep2') {
      OPEN.detail = true; refresh('detail');
      if (LAY && LAY.jump) LAY.jump('#accDetail');
    } else if (act === 'addCase') {
      S.cases.push(newCase());
      refresh('detail');
    } else if (act === 'delCase') {
      var id = el.getAttribute('data-id');
      var del = getCase(id);
      if (del && del._k) {
        S.removed[del._k] = true;
        Object.keys(S.ov).forEach(function (k) { if (k.indexOf(del._k + ':') === 0) delete S.ov[k]; });
      }
      S.cases = S.cases.filter(function (c) { return String(c.id) !== String(id); });
      refresh('detail');
    } else if (act === 'addSample') {
      S.cases = []; S.seq = 1;
      var a = newCase('drunken_cancel'); a.date = '2021-10-01'; a.convDate = '2022-03-01';
      var b = newCase('unlicensed_drive'); b.date = '2022-03-01';
      var c2 = newCase('retaliatory_suspend'); c2.date = '2025-06-01'; c2.endDate = '2025-09-01';
      S.cases = [a, b, c2];
      refresh('detail');
    } else if (act === 'reset') {
      if (!root.confirm('입력한 내용을 모두 지울까요?')) return;
      try { localStorage.removeItem(KEY); } catch (e) {}
      S.industry = 'bus'; S.examDate = U.todayISO(); S.examTouched = false;
      S.license = { status: 'valid', suspendEnd: '' };
      S.licTouched = false; S.licSeen = '';
      S.parcel = false; S.docs = {}; S.cases = []; S.seq = 1;
      S.reason = ''; S.ov = {}; S.removed = {}; S.indTouched = false;
      OPEN.opt = false; S.optOpen = false;
      var ta3 = root.document.getElementById('reasonInput');
      if (ta3) ta3.value = '';
      refresh('all');
      if (LAY && LAY.jump) LAY.jump('#reasonInput');
    } else if (act === 'copy') {
      copyNotice(el);
    } else if (act === 'print') {
      root.print();
    } else if (act === 'acc') {
      var key = el.getAttribute('data-key');
      OPEN[key] = !OPEN[key];
      refresh('res');
    }
  }

  /* ---------------- 이벤트 ---------------- */
  function onChange(e) {
    var el = e.target;
    var fill = el.getAttribute && el.getAttribute('data-fill');
    if (fill) {
      S.ov[fill] = el.type === 'checkbox' ? el.checked : el.value;
      refresh('res');
      return;
    }
    var bind = el.getAttribute && el.getAttribute('data-bind');
    if (!bind) return;
    if (bind === 'examDate') S.examTouched = true;

    if (bind.indexOf('doc:') === 0) {
      S.docs[bind.slice(4)] = el.checked;
      refresh('res');
      return;
    }
    if (bind.indexOf('case:') === 0) {
      var rest = bind.slice(5);
      var p = rest.indexOf('.');
      var id = rest.slice(0, p), field = rest.slice(p + 1);
      var c = getCase(id);
      if (!c) return;
      var val = el.type === 'checkbox' ? el.checked : el.value;

      if (c._k) {
        if (field === 'type') {
          ['sentence', 'probYears', 'scope', 'strongFlag', 'date', 'confDate', 'endDate', 'convDate'].forEach(function (k) { delete S.ov[c._k + ':' + k]; });
        }
        S.ov[c._k + ':' + field] = val;
        refresh(field === 'type' || field === 'sentence' ? 'detail' : 'res');
        return;
      }

      if (field === 'type') {
        c.type = val;
        c.sentence = ''; c.scope = ''; c.qualType = '';
        delete c.pending;
        ['endDate', 'confDate', 'date', 'convDate'].forEach(function (k) { c[k] = ''; });
        c.strongFlag = false;
        applyDefaults(c);
        refresh('detail');
        return;
      }
      c[field] = val;
      refresh(field === 'sentence' ? 'detail' : 'res');
      return;
    }
    if (bind === 'parcel') { S.parcel = el.checked; refresh('res'); return; }
    setPath(bind, el.value);
    refresh(bind === 'examDate' ? 'all' : 'res');
  }

  function dropStaleEdits() {
    if (S.ov && Object.keys(S.ov).length) S.ov = {};
    if (S.removed && Object.keys(S.removed).length) S.removed = {};
  }

  var liveTimer = null;
  function onReasonInput(el) {
    var next = el.value;
    if (next !== S.reason) {
      dropStaleEdits();
      S.licTouched = false;   /* 문장을 고쳤으니 면허 상태도 다시 파싱해 반영한다 */
    }
    S.reason = next;
    save();
    updatePreview();
    clearTimeout(liveTimer);
    liveTimer = setTimeout(function () {
      if ((S.reason || '').trim().length >= 4) refresh('res');
      else refresh('res');
    }, 750);
  }

  function bindEvents() {
    var doc = root.document;
    doc.addEventListener('click', function (e) {
      var el = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!el) return;
      e.preventDefault();
      onAct(el.getAttribute('data-act'), el);
    });
    doc.addEventListener('change', onChange);
    doc.addEventListener('input', function (e) {
      var el = e.target;
      if (el && el.id === 'reasonInput') { onReasonInput(el); return; }
      if (el && el.getAttribute && el.getAttribute('data-fill')) return;
      if (el.tagName === 'INPUT' && el.type === 'date') onChange(e);
    });
    doc.addEventListener('keydown', function (e) {
      var el = e.target;
      if (!el || el.id !== 'reasonInput') return;
      if (e.isComposing) return;
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        onAct('analyze', el);
      }
    });
    doc.addEventListener('toggle', function (e) {
      var el = e.target;
      if (!el || !el.getAttribute) return;
      if (el.id === 'optFill') S.optOpen = !!el.open;
      var k = el.getAttribute('data-acc');
      if (k) OPEN[k] = !!el.open;
    }, true);
  }

  function initLinks() {
    var box = root.document.getElementById('linkChips');
    if (!box) return;
    box.innerHTML = TSV.LINKS.map(function (l) {
      return '<a class="chip" href="' + l.url + '" target="_blank" rel="noopener">🔗 ' + esc(l.name) + '</a>';
    }).join('');
  }

  root.TSUI = {
    S: S, KEY: KEY, U: U, P: P, OPEN: OPEN,
    esc: esc, dotDate: dotDate, ico: ico, openAttr: openAttr, examEcho: examEcho,
    model: function () { return MODEL || model(); },
    refresh: refresh,
    save: save,
    fragments: {
      headline: headlineHTML, team: teamHTML, fill: fillHTML, law: lawHTML,
      cmpAll: cmpAllHTML, cmpStrip: cmpStripHTML, detail: detailFormHTML, caseCard: caseCard,
      report: reportHTML, ref: refHTML, docs: docsCardHTML, notice: function (res) {
        return '<div class="card"><div class="card-h"><h2>응시자 안내문</h2><span class="who">복사해서 그대로 전달</span></div><div class="card-b">' +
          '<div class="notice">' + esc(res.notice) + '</div>' +
          '<div class="btnrow no-print"><button type="button" class="btn" data-act="copy">안내문 복사</button>' +
          '<button type="button" class="btn ghost" data-act="print">인쇄 · PDF 저장</button></div></div></div>';
      }
    },
    mount: function (layout) {
      LAY = layout;
      load();
      bindEvents();
      layout.boot();
      refresh('all');
      initLinks();
    }
  };
})(window);
