/* =====================================================================
   TS 결격사유 검증 로직 (순수 함수 / DOM 의존 없음)
   버스 · 택시 · 화물 운전자격시험 — 여객법 제24조 / 화물법 제9조
   ===================================================================== */
(function (root) {
  'use strict';

  var VERSION = '1.1.0';
  var LAW_CHECKED = '2026-12-01';

  /* ------------------------------------------------------------------
     1. 날짜 유틸
     ------------------------------------------------------------------ */
  function parseISO(s) {
    if (!s) return null;
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s).trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var t = new Date(y, mo - 1, d);
    if (t.getFullYear() !== y || t.getMonth() !== mo - 1 || t.getDate() !== d) return null;
    return t;
  }
  function iso(t) {
    if (!t) return '';
    var y = t.getFullYear();
    var m = ('0' + (t.getMonth() + 1)).slice(-2);
    var d = ('0' + t.getDate()).slice(-2);
    return y + '-' + m + '-' + d;
  }
  function addYears(t, n) {
    var y = t.getFullYear() + n, m = t.getMonth(), d = t.getDate();
    var last = new Date(y, m + 1, 0).getDate();
    if (d > last) d = last;
    return new Date(y, m, d);
  }
  function addDays(t, n) {
    var c = new Date(t.getTime());
    c.setDate(c.getDate() + n);
    return c;
  }
  function addMonths(t, n) {
    if (!t) return null;
    var y = t.getFullYear(), m = t.getMonth() + n, d = t.getDate();
    var last = new Date(y, m + 1, 0).getDate();
    if (d > last) d = last;
    return new Date(y, m, d);
  }
  function todayISO() { return iso(new Date()); }

  /* 월 단위(YYYY-MM) 기산일 — 연·월만 적힌 날짜는 그 달 1일~말일 구간으로 다룬다.
     말일 기준 만료일을 release, 1일 기준 만료일을 releaseLo 로 둔다.
     releaseLo ≥ 시험일 → 어느 날 취소였어도 결격, release < 시험일 → 어느 날이어도 경과,
     그 사이에 걸치면 일자를 확인해야 한다. */
  function ymRange(v) {
    var m = /^(\d{4})-(\d{1,2})$/.exec(String(v == null ? '' : v).trim());
    if (!m) return null;
    var y = +m[1], mo = +m[2];
    if (!(y >= 1950 && y <= 2100) || !(mo >= 1 && mo <= 12)) return null;
    return { y: y, mo: mo, lo: iso(new Date(y, mo - 1, 1)), hi: iso(new Date(y, mo, 0)) };
  }
  /* 기산일 한 점 또는 월 단위 구간 */
  function startInfo(v) {
    var r = ymRange(v);
    if (r) return { lo: r.lo, hi: r.hi, ym: true, label: dotISO(v) };
    var t = parseISO(v);
    if (t) return { lo: iso(t), hi: iso(t), ym: false, label: dotISO(v) };
    return null;
  }
  function hasStart(v) { return !!startInfo(v); }
  function krDate(s) {
    var t = parseISO(s);
    if (!t) return '—';
    return t.getFullYear() + '년 ' + (t.getMonth() + 1) + '월 ' + t.getDate() + '일';
  }

  /* ------------------------------------------------------------------
     2. 기본 자료
     ------------------------------------------------------------------ */
  var INDUSTRY = {
    bus:   { key: 'bus',   label: '버스', sub: '노선 · 전세 · 특수여객', icon: '🚌', family: 'passenger' },
    taxi:  { key: 'taxi',  label: '택시', sub: '일반 · 개인택시',       icon: '🚕', family: 'passenger' },
    truck: { key: 'truck', label: '화물', sub: '화물운송 종사자격',     icon: '🚚', family: 'truck' }
  };

  var LINKS = [
    { name: '여객자동차 운수사업법 제24조', url: 'https://www.law.go.kr/법령/여객자동차운수사업법/제24조' },
    { name: '여객자동차 운수사업법 시행령 제16조', url: 'https://www.law.go.kr/법령/여객자동차운수사업법시행령/제16조' },
    { name: '여객자동차 운수사업법 시행규칙 제49조·제53조', url: 'https://www.law.go.kr/법령/여객자동차운수사업법시행규칙' },
    { name: '화물자동차 운수사업법 제9조·제9조의2', url: 'https://www.law.go.kr/법령/화물자동차운수사업법/제9조' },
    { name: '도로교통법 제93조', url: 'https://www.law.go.kr/법령/도로교통법/제93조' },
    { name: '특정강력범죄의 처벌에 관한 특례법 제2조', url: 'https://www.law.go.kr/법령/특정강력범죄의처벌에관한특례법/제2조' },
    { name: '특정범죄 가중처벌 등에 관한 법률 제5조의9', url: 'https://www.law.go.kr/법령/특정범죄가중처벌등에관한법률/제5조의9' },
    { name: '아동·청소년의 성보호에 관한 법률 제2조·제56조', url: 'https://www.law.go.kr/법령/아동청소년의성보호에관한법률' },
    { name: '성폭력범죄의 처벌 등에 관한 특례법 제2조', url: 'https://www.law.go.kr/법령/성폭력범죄의처벌등에관한특례법/제2조' }
  ];

  var DOCS = [
    { id: 'license',  label: '운전면허증',                       need: 'always' },
    { id: 'record',   label: '운전경력증명서(경찰서·면허시험장 발급)', need: 'always' },
    { id: 'aptitude', label: '운전적성 정밀검사 결과(3년 유효)',   need: 'always' },
    { id: 'judgment', label: '판결문(법령의 적용·형 확정일 확인)',  need: 'criminal' },
    { id: 'release',  label: '출소증명원·형집행종료확인서',        need: 'prison' },
    { id: 'probation',label: '집행유예 판결문(유예기간 확인)',      need: 'probation' },
    { id: 'cancel',   label: '자격취소 처분서',                   need: 'qualcancel' }
  ];

  /* ------------------------------------------------------------------
     3. 처분·전과 유형 정의
     ------------------------------------------------------------------ */
  var CASE_TYPES = [
    {
      id: 'strong_felony', group: '형사 전력',
      label: '특정강력범죄·특가법·상습범 — 금고 이상',
      short: '특강법 등 금고 이상',
      sentence: true,
      dateHint: '특강법 제2조 제1항(살인·약취유인·강도·강간상해·폭력행위처벌법 제4조 단체 구성 등), 특가법 제5조의2~5의5·5의8·5조의9·제11조, 형법 제332조·제341조·제363조',
      taxiYears: 20,
      taxiBasis: '시행령 제16조 제2항 제1호 가목·나목·타목·파목'
    },
    {
      id: 'drug', group: '형사 전력',
      label: '마약류 관리법 위반 — 금고 이상',
      short: '마약류 금고 이상',
      sentence: true,
      dateHint: '마약류 관리에 관한 법률에 따른 죄(투약·매매·소지·운반 등)',
      taxiYears: 20,
      taxiBasis: '시행령 제16조 제2항 제1호 라목~카목(죄명별 2~20년)'
    },
    {
      id: 'sexual_offense', group: '형사 전력',
      label: '성폭력·아청법 위반 — 금고 이상',
      short: '성폭력·아청법',
      sentence: true,
      scope: true,
      dateHint: '성폭력처벌법·형법 제32장의 죄, 아동·청소년의 성보호에 관한 법률 위반',
      taxiYears: 20,
      taxiBasis: '시행령 제16조 제2항 제2호·제3호'
    },
    {
      id: 'other_felony', group: '형사 전력',
      label: '그 밖의 범죄 — 금고 이상(법조 미확인)',
      short: '기타 금고 이상',
      sentence: true,
      dateHint: '살인·강도·성범죄·마약·상습범 목록에 없는 죄(사기·횡령·폭행·교통사고 등)'
    },
    {
      id: 'crime_org_114', group: '형사 전력',
      label: '범죄단체가입·활동(형법 제114조) · 보이스피싱·사기',
      short: '범죄단체(114조)',
      sentence: true,
      dateHint: '형법 제114조(범죄단체 구성·가입·활동), 제347조(사기), 제30조(공범), 범죄수익은닉법 — 특강법 제2조 제1항 열거죄가 아니어서 응시 결격 아님',
      noDisqual: true
    },
    {
      id: 'crime_org_violent_4', group: '형사 전력',
      label: '폭력행위처벌법 제4조 범죄단체 구성·활동',
      short: '폭처법 제4조',
      sentence: true,
      dateHint: '폭력행위 등 처벌에 관한 법률 제4조(단체 등의 구성·활동) — 특정강력범죄법 제2조 제1항 제6호',
      taxiBasis: '시행령 제16조 제2항 — 특정강력범죄 전력'
    },
    {
      id: 'drunken_cancel', group: '운전면허 처분',
      label: '음주운전으로 운전면허 취소',
      short: '음주 취소',
      dateLabel: '면허취소일',
      conv: true,
      dateHint: '도로교통법 제93조 제1항 제1호~제3호의2(음주·재범·측정거부)'
    },
    {
      id: 'drug_drive_cancel', group: '운전면허 처분',
      label: '약물운전으로 운전면허 취소',
      short: '약물 취소',
      dateLabel: '면허취소일',
      conv: true,
      dateHint: '도로교통법 제93조 제1항 제4호·제4호의2(약물·측정거부)'
    },
    {
      id: 'drunken_suspend', group: '운전면허 처분',
      label: '음주운전으로 운전면허 정지',
      short: '음주 정지',
      dateLabel: '정지처분일(정지 시작일)',
      dateHint: '도로교통법 제93조 제1항 제1호에 해당하여 행하여진 정지처분'
    },
    {
      id: 'unlicensed_drive', group: '운전면허 처분',
      label: '무면허·정지 중 운전(벌금형 이상)',
      short: '무면허 운전',
      dateLabel: '형 확정일',
      dateHint: '도로교통법 제43조 위반 — 벌금형 이상 선고 또는 제93조 제1항 제19호 취소'
    },
    {
      id: 'mass_casualty', group: '운전면허 처분',
      label: '대형 사고로 면허 취소',
      short: '대형사고 취소',
      dateLabel: '면허취소일',
      dateHint: '3명 이상 사망(30일 내 포함) 또는 20명 이상 사상 사고 + 제93조 제1항 제10호 취소'
    },
    {
      id: 'accident_cancel', group: '운전면허 처분',
      label: '교통사고로 면허 취소(대형 아님)',
      short: '사고 취소',
      dateLabel: '면허취소일',
      dateHint: '도로교통법 제93조 제1항 제10호 — 사상자가 있어도 대형 사고 기준 미만인 경우'
    },
    {
      id: 'reckless_cancel', group: '운전면허 처분',
      label: '난폭운전·공동위험행위로 면허 취소',
      short: '난폭·공동위험 취소',
      dateLabel: '면허취소일',
      dateHint: '도로교통법 제93조 제1항 제5호(공동위험행위)·제5호의2(난폭운전)'
    },
    {
      id: 'retaliatory_suspend', group: '운전면허 처분',
      label: '보복운전으로 면허 정지',
      short: '보복운전 정지',
      dateLabel: '정지처분일(정지 시작일)',
      endLabel: '정지 종료일(선택)',
      dateHint: '도로교통법 제93조 제1항 제10호의2 — 형법 제258조의2·제261조·제284조·제369조'
    },
    {
      id: 'hit_and_run', group: '운전면허 처분',
      label: '사고 후 미조치(뺑소니)로 면허 취소',
      short: '사고미조치 취소',
      dateLabel: '면허취소일',
      dateHint: '도로교통법 제93조 제1항 제6호(제54조 제1항·제2항 위반)'
    },
    {
      id: 'qual_cancel', group: '자격·기타',
      label: '운전자격(버스·택시·화물) 취소',
      short: '자격취소',
      dateLabel: '자격취소일',
      qualType: true,
      dateHint: '여객법 제87조 / 화물법 제23조에 따른 운전자격 취소'
    },
    {
      id: 'traffic_fine', group: '자격·기타',
      label: '교통·운수법규 위반 벌금(형 확정)',
      short: '벌금형',
      dateLabel: '형 확정일',
      dateHint: '도로교통법·여객법·화물법 위반으로 벌금형이 확정된 경우(실형·집행유예 아님)'
    },
    {
      id: 'fine_only', group: '자격·기타',
      label: '벌금형 단독 — 금고 이상 아님',
      short: '벌금형',
      dateLabel: '형 확정일',
      dateHint: '금고 이상의 형이 아닌 벌금형만 확정된 경우 — 결격사유 아님'
    }
  ];
  var TYPE = {};
  CASE_TYPES.forEach(function (t) { TYPE[t.id] = t; });

  var QUAL_TYPES = [
    { key: 'bus', label: '버스운전자격' },
    { key: 'taxi', label: '택시운전자격' },
    { key: 'truck', label: '화물운송 종사자격' }
  ];

  /* ------------------------------------------------------------------
     4. 판정 항목 생성
     ------------------------------------------------------------------ */
  function item(o) {
    var it = {
      m: o.m || 2,
      level: o.level,
      tag: o.tag || '',
      label: o.label || '',
      basis: o.basis || '',
      start: o.start || '',
      years: (typeof o.years === 'number' ? o.years : null),
      release: o.release || null,
      text: o.text || '',
      note: o.note || '',
      convOnly: !!o.convOnly,
      ym: !!o.ym,
      startYM: o.startYM || '',
      releaseLo: o.releaseLo || null,
      hlBasis: o.hlBasis || '',
      license: o.license || ''
    };
    return it;
  }

  function block(tag, label, startISO, years, text, note) {
    var si = startInfo(startISO);
    var rel = si ? iso(addYears(parseISO(si.hi), years)) : null;
    var relLo = si ? iso(addYears(parseISO(si.lo), years)) : null;
    return item({
      level: 'block', tag: tag, label: label,
      basis: (si ? '기산 ' + (si.ym ? si.label + '(월 단위)' : si.label) : '기산일 미확인') + ' + ' + years + '년',
      start: si ? si.lo : '', years: years, release: rel, releaseLo: relLo,
      ym: !!(si && si.ym), startYM: (si && si.ym) ? si.label : '',
      text: text,
      note: (note ? note + ' ' : '') + (si && si.ym
        ? '취소·처분 일자를 월까지만 적어 주셔서 그 달 말일(' + dotISO(si.hi) + ') 기준으로 만료일을 계산했습니다. 일자를 알면 더 정확해집니다.'
        : '')
    });
  }

  function dotISO(s) { return s ? String(s).replace(/-/g, '.') : ''; }

  /* 음주·약물 운전면허 취소는 «면허취소일» 기준 5년 결격입니다.
     그런데 면허취소일이 입력되지 않고 형 확정일만 있는 경우,
     형 확정일 자체가 시험일 기준 5년을 넘겼다면 — 면허취소일은 보통 그보다 앞서므로 —
     이미 결격기간이 지난 것으로 봅니다(행정심판·집행정지로 취소일이 뒤로 밀린 예외만 단서로 남김).
     확정일이 아직 5년에 못 미치면 면허취소일이 앞설 수 있으므로 종전처럼 확인 필요로 둡니다. */
  var CONV_ONLY_YEARS = { drunken_cancel: 5, drug_drive_cancel: 5 };

  function convOnlyInfo(c, examDate) {
    if (!c || !CONV_ONLY_YEARS[c.type]) return null;
    if (hasStart(c.date)) return null;                 // 면허취소일이 있으면 정상 계산
    if (!parseISO(c.convDate)) return null;            // 기산점 자체가 없으면 판정 불가
    if (!parseISO(examDate)) return null;
    var need = CONV_ONLY_YEARS[c.type];
    var threshold = iso(addYears(parseISO(examDate), -need));   // 이 날(含) 이전 확정일이면 5년 경과
    if (c.convDate > threshold) return null;
    return {
      type: c.type,
      years: need,
      convDate: c.convDate,
      threshold: threshold,
      deadline: iso(addDays(parseISO(threshold), 1)),  // 이 날 이후로 취소일이 밀린 예외만 확인
      release: iso(addYears(parseISO(c.convDate), need))
    };
  }

  function convOnlyItem(t, co, fam) {
    var conv = dotISO(co.convDate);
    var dl = dotISO(co.deadline);
    var line = '형 확정일(' + conv + ') 기준 이미 ' + co.years + '년이 지났습니다. ' +
      '(단, 행정심판·집행정지 등으로 면허취소일이 ' + dl + ' 이후로 늦춰진 예외만 운전경력증명서로 확인하세요)';
    return item({
      m: 3, level: 'block',
      tag: art(fam, '제24조 제3항 제3호 가목', '제9조 제3호 가목'),
      label: t.short,
      basis: '기산 형 확정일 ' + co.convDate + ' + ' + co.years + '년',
      start: co.convDate, years: co.years, release: co.release,
      convOnly: true, hlBasis: line,
      text: line,
      note: '면허취소일이 ' + dl + ' 이후로 늦춰진 경우에만 결격이 남습니다. 통상은 확정일보다 앞서므로 이미 결격기간이 지났습니다.'
    });
  }

  /* ------------------------------------------------------------------
     5. 업종별 공통 조문 이름
     ------------------------------------------------------------------ */
  function art(family, passengerNo, truckNo) {
    return family === 'truck' ? '화물법 ' + truckNo : '여객법 ' + passengerNo;
  }

  /* ------------------------------------------------------------------
     5-1. 실형의 기산점 — 출소일 미입력 시 「형 확정일 + 형기」로 추정
     ------------------------------------------------------------------ */
  function termMonths(c) {
    if (!c) return 0;
    if (typeof c.termMonths === 'number' && c.termMonths > 0) return c.termMonths;
    var y = parseInt(c.prisonY, 10) || 0, m = parseInt(c.prisonM, 10) || 0;
    return y * 12 + m;
  }
  function monthsLabel(mo) {
    var y = Math.floor(mo / 12), m = mo % 12;
    if (y && m) return y + '년 ' + m + '개월';
    if (y) return y + '년';
    return m + '개월';
  }
  /* 추정 출소일(hi = 형 확정일 + 형기)은 실제 출소일의 상한이다
     (미결구금일수는 형기에 산입되므로 실제 출소일이 이보다 늦을 수는 없다).
     그러므로 ① hi + N 이 시험일 이전이면 결격기간 경과가 확정이고,
     ② 형 확정일 + N 이 시험일 이후면 결격이 확정이며,
     ③ 그 사이에 걸리면 실제 출소일을 확인해야 한다. */
  function prisonAnchor(c) {
    if (hasStart(c.endDate)) return { start: c.endDate, est: false };
    var mo = termMonths(c);
    if (!parseISO(c.confDate) || !mo) return null;
    var hi = iso(addMonths(parseISO(c.confDate), mo));
    return { start: hi, lo: c.confDate, hi: hi, months: mo, est: true };
  }
  function estNote(a) {
    return '출소일 미입력 — 형 확정일 ' + dotISO(a.lo) + ' + 형기 ' + monthsLabel(a.months) +
      '로 출소일을 ' + dotISO(a.hi) + '(으)로 추정했습니다. 실제 출소일은 이보다 빠를 수 있습니다.';
  }

  /* 「N년 결격」 항목 하나를 만든다. 추정 출소일이면 위 ①②③에 따라 확정·확인을 가른다. */
  function yearBlock(anchor, years, opts, ctx) {
    if (!anchor) {
      return [item({
        m: 2, level: 'check', tag: '기산일 미확인', label: opts.label,
        text: (opts.missingLabel || '출소일') + '이 입력되지 않았습니다. 판결문·출소증명원으로 확인해 주십시오.'
      })];
    }
    if (!anchor.est) {
      return [block(opts.tag, opts.label, anchor.start, years, opts.text, opts.note || '')];
    }
    var exam = (ctx && ctx.examDate) || todayISO();
    var hiEnd = iso(addYears(parseISO(anchor.hi), years));
    var loEnd = iso(addYears(parseISO(anchor.lo), years));
    var note = estNote(anchor);
    if (hiEnd <= exam) {
      var b = block(opts.tag, opts.label, anchor.hi, years, opts.text, note);
      b.est = true;
      b.basis = '기산 추정 출소일 ' + dotISO(anchor.hi) + ' + ' + years + '년';
      return [b];
    }
    if (loEnd > exam) {
      var b2 = block(opts.tag, opts.label, anchor.hi, years, opts.text, note);
      b2.est = true;
      b2.basis = '기산 추정 출소일 ' + dotISO(anchor.hi) + ' + ' + years + '년';
      return [b2];
    }
    return [item({
      m: 2, level: 'check', tag: '출소일 확인', label: opts.label + ' — 출소일 확인',
      text: '형 확정일 ' + dotISO(anchor.lo) + ' + 형기 ' + monthsLabel(anchor.months) + '로 보면 출소일은 ' +
        dotISO(anchor.hi) + ' 무렵이고 ' + years + '년 결격은 ' + dotISO(hiEnd) + '에 끝납니다. ' +
        '실제 출소일이 그보다 빠르면 이미 응시할 수 있으므로 출소증명원으로 확인해 주십시오.',
      note: note
    })];
  }

  /* 이 사건이 해당 업종에서 갖는 결격기간(년) — 날짜 미확인을「필수」로 볼지「선택」으로 볼지 가르는 데 쓴다 */
  function yearsForCase(c, industry) {
    var ind = INDUSTRY[industry] ? industry : 'bus';
    var fam = INDUSTRY[ind].family;
    var tp = TYPE[c && c.type];
    if (!tp) return 0;
    var taxi = ind === 'taxi';
    if (tp.id === 'sexual_offense') {
      if (fam === 'truck') return c.parcel ? 20 : 0;
      if (taxi) return tp.taxiYears;
      return c.strongFlag ? 2 : 0;
    }
    if (tp.id === 'strong_felony' || tp.id === 'drug') {
      if (fam === 'truck') return 0;
      return taxi ? tp.taxiYears : 2;
    }
    /* 형법 제114조 범죄단체가입·활동(보이스피싱·사기·범죄수익은닉)은 어느 업종에서도 결격 아님 */
    if (tp.id === 'crime_org_114') return 0;
    /* 폭력행위처벌법 제4조는 특강법 제2조 제1항 제6호 — 여객(버스·택시)만 2년, 화물은 결격 아님 */
    if (tp.id === 'crime_org_violent_4') return fam === 'truck' ? 0 : 2;
    return 0;
  }

  /* ------------------------------------------------------------------
     6. 사건 1건 평가
     ------------------------------------------------------------------ */
  function evalCase(c, ctx) {
    var out = [];
    var fam = ctx.family;
    var taxi = ctx.industry === 'taxi';
    var t = TYPE[c.type];
    if (!t) return out;

    var sentence = c.sentence || 'prison';
    var probYears = clampInt(c.probYears, 1, 10, 2);
    var strongFlag = !!c.strongFlag;     // 특강법 제2조 제1항 제3호·제4호 해당(사용자 확인)
    var scope = c.scope === 'child' ? 'child' : 'adult';

    /* ---- (가) 형사 전력 계열 ---- */
    if (t.sentence) {
      var isPrison = sentence === 'prison';
      var startISO = isPrison ? c.endDate : c.confDate;
      var yearsForSentence = isPrison ? 2 : probYears;
      var startLabel = isPrison ? '집행종료일' : '형 확정일';

      /* 형법 제114조 범죄단체가입·활동 — 보이스피싱·사기·범죄수익은닉법
         특강법 제2조 제1항 열거죄가 아니어서 버스·택시·화물 모두 응시 결격이 아니다.
         (특가법 제5조의8은 2016.1.6. 개정으로 특강법 제2조 제1항 제6호에서 빠졌고,
          지금 제6호는 폭력행위처벌법 제4조만 가리킨다.) */
      if (t.id === 'crime_org_114') {
        out.push(item({
          m: 3, level: 'clear', tag: '결격 아님', label: t.short,
          start: hasStart(startISO) ? startISO : '',
          text: '형법 제114조(범죄단체가입·활동)·사기(제347조)·범죄수익은닉법은 여객법 제24조 제3항·특정강력범죄법 제2조 열거 죄명에 해당하지 않아 시험응시 결격자가 아닙니다. (단, 폭력행위 등 처벌에 관한 법률 제4조가 적용된 경우만 특강법 제2조 제1항 제6호 결격)'
        }));
        if (fam === 'truck') {
          out.push(item({
            m: 3, level: 'info', tag: '화물법 제9조의2', label: '택배·물류 종사 제한 참고',
            text: '일반 화물운송 종사자격시험 응시 결격은 아니지만, 택배서비스사업의 운전업무는 화물법 제9조의2에 따라 사기 등 재산범죄 전력이 있으면 종사가 제한될 수 있습니다(최대 20년, 시행령 위임).'
          }));
        }
        return out;
      }

      /* 폭력행위처벌법 제4조(단체 등의 구성·활동) — 특강법 제2조 제1항 제6호
         실형은 집행종료일부터 2년, 집행유예는 유예기간 중 결격. 화물은 결격 아님. */
      if (t.id === 'crime_org_violent_4') {
        if (fam === 'truck') {
          out.push(item({
            m: 3, level: 'clear', tag: '화물 자격 결격 아님', label: t.short,
            text: '화물법 제9조 제1호는 화물자동차 운수사업법을 위반한 징역 이상의 형만 결격으로 규정합니다. 폭력행위처벌법 제4조(특강법 제2조 제1항 제6호) 전력은 화물운송 종사자격 결격이 아니고, 택배서비스 운전업무만 법 제9조의2로 제한됩니다.'
          }));
          if (ctx.parcel) {
            out.push(block('화물법 제9조의2 제1항 제1호', '택배 운전업무 제한', startISO, isPrison ? 20 : probYears,
              '택배서비스사업의 운전업무는 자격 취득과 별개로 제한됩니다(최대 20년).', '시행령상 기간 확인'));
          }
          return out;
        }
        var vAnchor = isPrison
          ? prisonAnchor(c)
          : (parseISO(c.confDate) ? { start: c.confDate, est: false } : null);
        yearBlock(vAnchor, isPrison ? 2 : probYears, {
          tag: '특강법 제2조 제1항 제6호 · ' + art(fam, '제24조 제3항 제1호 가목'),
          label: t.short,
          text: isPrison
            ? '폭력행위 등 처벌에 관한 법률 제4조(단체 등의 구성·활동)는 특정강력범죄법 제2조 제1항 제6호의 특정강력범죄입니다. 금고 이상의 실형을 선고받고 그 집행이 끝나거나 면제된 날부터 2년간 여객법 제24조 제3항 제1호에 따라 결격입니다.'
            : '같은 죄로 금고 이상의 집행유예를 선고받아 유예기간 중이면 결격입니다. 유예기간이 끝나면 형 선고의 효력이 상실되어(형법 제65조) 해제됩니다.',
          note: isPrison ? '' : '유예기간 만료일까지 결격'
        }, ctx).forEach(function (x) { out.push(x); });
        if (taxi) {
          out.push(item({
            m: 3, level: 'info', tag: '여객법 제24조 제4항·시행령 제16조', label: '택시 가중 규정',
            text: '일반·개인택시는 제4항에 따라 특정강력범죄 전력 시 위 2년과 별도로 최대 20년 범위의 가중 기간이 적용될 수 있습니다. 접수기관에서 확인해 주십시오.'
          }));
        }
        return out;
      }
      /* 성범죄는 출소일이 입력되지 않아도 형 확정일 + 형기로 추정해 판정한다
         (버스·화물은 애초에 그 죄로 결격이 아니다). */
      var anch = (isPrison && t.id === 'sexual_offense')
        ? prisonAnchor(c)
        : (hasStart(startISO) ? { start: startISO, est: false } : null);

      if (!anch && t.id !== 'sexual_offense') {
        out.push(item({
          m: 2, level: 'check', tag: '기산일 미확인', label: t.short,
          text: (isPrison ? '실형 집행종료일(출소일·형기만료일)' : '형 확정일') + '이 입력되지 않았습니다. 판결문·출소증명원으로 확인해 주십시오.'
        }));
        return out;
      }

      if (t.id === 'other_felony') {
        // 적용 법조가 확인되지 않은 죄 — 목록 해당 여부에 따라 결론이 갈림
        out.push(item({
          m: 3, level: 'check', tag: '판결문 확인 필요', label: '기타 금고 이상',
          start: startISO, basis: startLabel + ' ' + startISO,
          text: '판결문의 「법령의 적용」에서 적용 법조를 확인해야 합니다. 특강법·특가법·마약류법·형법 제332조·제341조·제363조에 해당하면 결격이고, 그 밖의 죄(사기·횡령·폭행·교통사고 등)는 결격이 아닙니다.' + (fam === 'truck' ? ' 화물운송 종사자격은 화물법 위반일 때만 결격입니다(법 제9조 제1호).' : ''),
          note: fam === 'truck' ? '화물법 위반 실형이면 법 제9조 제1호(2년)가 적용됩니다.' : ''
        }));
        if (fam === 'truck' && isPrison) {
          out.push(block('화물법 제9조 제1호', '화물법 위반 실형', startISO, 2,
            '화물자동차 운수사업법을 위반하여 징역 이상의 실형을 선고받은 경우 집행종료일부터 2년간 결격입니다(판결문상 죄명이 화물법 위반일 때).'));
        }
        return out;
      }

      if (t.id === 'sexual_offense') {
        if (fam === 'truck') {
          out.push(item({
            m: 3, level: 'clear', tag: '화물 자격 결격 아님', label: t.short,
            text: '화물운송 종사자격의 결격사유(화물법 제9조)에는 성범죄 규정이 없습니다. 다만 택배서비스사업 운전업무는 법 제9조의2로 별도 제한됩니다(최대 20년).'
          }));
          if (ctx.parcel) {
            yearBlock(anch, isPrison ? 20 : probYears, {
              tag: '화물법 제9조의2 제1항 제1호 마목', label: '택배 운전업무 제한',
              text: '택배서비스사업의 운전업무는 자격을 취득해도 종사할 수 없습니다(집행종료일부터 최대 20년).',
              note: '시행령 위임 기간 확인'
            }, ctx).forEach(function (x) { out.push(x); });
          }
        } else {
          if (strongFlag) {
            yearBlock(anch, yearsForSentence, {
              tag: art(fam, '제24조 제3항 제1호 가목'), label: t.short,
              text: (isPrison ? '특정강력범죄(흉기 휴대·2인 이상 합동 강간, 강간 등 상해·치상, 성범죄 2회 이상 실형 재범)에 해당하여 ' + startLabel + '부터 2년간 결격입니다.'
                             : '특정강력범죄에 해당하는 죄로 집행유예를 선고받아 유예기간 중에는 결격입니다.')
            }, ctx).forEach(function (x) { out.push(x); });
          } else {
            out.push(item({
              m: 3, level: 'clear', tag: '특강법 미해당', label: t.short,
              text: (taxi
                ? '특정강력범죄법 제2조 제1항에 열거되지 않아 제24조 제3항 제1호(2년)에는 해당하지 않습니다. 다만 택시는 제4항 가중규정이 따로 적용됩니다(위 [결격 중] 항목 참조).'
                : '단순 아청법 강간(제7조 제1항)이나 성인 대상 기본 성폭력죄는 특정강력범죄법 제2조 제1항에 열거되지 않아 버스 결격사유(여객법 제24조 제3항 제1호)에 해당하지 않습니다.')
            }));
            if (!taxi) {
              /* 버스 — 아청법 20년 결격은 택시만. 확정일+형기로 2년이 지났으면 그것까지 짚어 준다. */
              var line = '아청법 20년 결격은 택시만 해당하며, 단순 아청법 성범죄는 버스·화물 결격 사유가 아닙니다. (단, 흉기·합동·치상·재범 등으로 특강법 제2조에 해당하고 출소일로부터 2년이 지나지 않은 예외만 확인하세요)';
              var relBase = null, relEst = false;
              if (anch && !anch.est) { relBase = anch.start; }
              else if (anch && anch.est) { relBase = anch.hi; relEst = true; }
              if (relBase && iso(addYears(parseISO(relBase), 2)) <= ctx.examDate) {
                var rel2 = iso(addYears(parseISO(relBase), 2));
                line += ' ' + (relEst ? '예상 형기 종료일(' + dotISO(relBase) + ') 기준' : '출소일(' + dotISO(relBase) + ') 기준') +
                  ' 2년도 이미 경과했습니다(' + dotISO(rel2) + ' 만료)' + (relEst ? ' — 실제 출소일은 추정보다 빠를 수 있습니다.' : '.');
              }
              out.push(item({
                m: 3, level: 'info', tag: relEst ? '특강법 미해당 · 형기 추정' : '특강법 미해당',
                label: t.short + ' 참고', text: line
              }));
            }
          }
          if (taxi) {
            yearBlock(anch, isPrison ? t.taxiYears : probYears, {
              tag: '여객법 제24조 제4항 제1호 ' + (scope === 'child' ? '다목' : '나목'),
              label: t.short + ' (택시 가중)',
              text: isPrison
                ? '일반·개인택시는 법 제24조 제4항에 따라 ' + (scope === 'child' ? '아동·청소년대상 성범죄' : '성폭력범죄') +
                  '로 금고 이상의 형을 받으면 ' + startLabel + '부터 최대 20년(시행령상 ' + t.taxiYears + '년)간 결격입니다.'
                : '일반·개인택시는 법 제24조 제4항에 따라 같은 죄로 집행유예를 선고받아 유예기간 중에는 결격입니다.',
              note: '시행령 제16조 제1항: 일반·개인택시에만 적용'
            }, ctx).forEach(function (x) { out.push(x); });
            if (scope === 'adult' && isPrison) {
              out.push(item({
                m: 3, level: 'info', tag: '나목 범위', label: '성폭력처벌법 조문 확인',
                text: '나목은 성폭력처벌법 제2조 제1항 제2호~제4호, 제3조~제9조, 제14조, 제14조의2, 제14조의3, 제15조의 죄만 대상입니다. 형법 제297조 단독 강간 등 기본범죄만이면 판결문의 적용 법조를 확인해야 합니다.'
              }));
            }
          }
        }
        if (scope === 'child') {
          var ban = parseInt(c.employmentBanYears, 10) || 0;
          out.push(item({
            m: 3, level: 'info', tag: '아청법 제56조',
            label: ban ? '취업제한명령 ' + ban + '년' : '취업제한 별도 확인',
            text: ban
              ? '아청법 제56조 취업제한명령 ' + ban + '년 — 학교·학원 통학버스 등 아동·청소년 관련기관 취업 제한(자격시험 응시와는 별개)'
              : '아동·청소년대상 성범죄 전력이 있으면 아청법 제56조에 따른 취업제한(어린이 통학버스 운전, 아동·청소년 관련 기관 등)이 따로 적용될 수 있습니다. 자격시험 응시와는 별개로 확인해 주십시오.'
          }));
        }
        return out;
      }

      /* 특강법·특가법·마약류·상습범 */
      if (fam === 'passenger') {
        out.push(block(art(fam, '제24조 제3항 제1호 가목'), t.short, startISO, yearsForSentence,
          (isPrison ? '금고 이상의 실형을 선고받고 그 집행이 끝나거나 면제된 날부터 2년간 결격입니다.'
                    : '같은 죄로 금고 이상의 집행유예를 선고받아 유예기간 중이면 결격입니다. 유예기간이 끝나면 형 선고의 효력이 상실되어(형법 제65조) 해제됩니다.'),
          isPrison ? '' : '유예기간 만료일까지 결격'));
        if (taxi) {
          out.push(block('여객법 제24조 제4항 제1호 가목', t.short + ' (택시 가중)', startISO, t.taxiYears,
            '일반·개인택시는 법 제24조 제4항에 따라 집행종료일부터 최대 20년 범위에서 정한 기간(시행령상 ' + t.taxiYears + '년)이 지나야 합니다.',
            t.taxiBasis));
        }
      } else {
        if (t.id === 'drug') {
          out.push(item({
            m: 3, level: 'clear', tag: '화물 자격 결격 아님', label: t.short,
            text: '화물법 제9조에는 마약류 범죄 결격 규정이 없습니다. 택배서비스 운전업무만 법 제9조의2로 제한됩니다.'
          }));
        } else {
          out.push(item({
            m: 3, level: 'clear', tag: '화물 자격 결격 아님', label: t.short,
            text: '화물법 제9조 제1호는 「화물자동차 운수사업법을 위반한」 징역 이상의 형만 결격으로 규정합니다. 특강법·특가법 전력은 자격 결격이 아니고, 택배서비스 운전업무만 법 제9조의2로 제한됩니다.'
          }));
        }
        if (ctx.parcel) {
          out.push(block('화물법 제9조의2 제1항 제1호', '택배 운전업무 제한', startISO, isPrison ? 20 : probYears,
            '택배서비스사업의 운전업무는 자격 취득과 별개로 제한됩니다(최대 20년).', '시행령상 기간 확인'));
        }
      }
      return out;
    }

    /* ---- (나) 운전면허 처분 계열 ---- */
    var d1 = c.date;

    switch (t.id) {
      case 'drunken_cancel':
      case 'drug_drive_cancel': {
        if (!hasStart(d1)) {
          var co = convOnlyInfo(c, ctx.examDate);
          if (co) { out.push(convOnlyItem(t, co, fam)); return out; }
          out.push(missingDate(t, '면허취소일')); return out;
        }
        var anchorLabel = '면허취소일';
        var anchor = d1;
        if (fam === 'truck' && parseISO(c.convDate) && !startInfo(anchor).ym) {
          // 화물법 제9조 제3호는 '면허취소일 또는 형 확정일'을 함께 규정 → 늦은 날 기준(보수적)
          if (c.convDate > anchor) { anchor = c.convDate; anchorLabel = '형 확정일'; }
        }
        if (fam === 'passenger') {
          out.push(block(art(fam, '제24조 제3항 제3호 가목'), t.short, d1, 5,
            '도로교통법 제93조 제1항 제1호부터 제4호까지에 해당하여 운전면허가 취소된 사람은 자격시험일 전 5년간 결격입니다. 형량·벌금액과 관계없이 운전경력증명서상 면허취소일이 기산점입니다.',
            '기산점: 면허취소일(형 확정일 아님)'));
        } else {
          out.push(block('화물법 제9조 제3호 가목', t.short, anchor, 5,
            '운전면허가 취소된 날 또는 벌금형 이상을 선고받고 그 형이 확정된 날부터 5년간 결격입니다. 두 날짜가 다르면 늦은 날을 기준으로 계산했습니다.',
            '기산: ' + anchorLabel + ' ' + anchor));
        }
        return out;
      }

      case 'drunken_suspend': {
        if (!hasStart(d1)) { out.push(missingDate(t, '정지처분일')); return out; }
        if (fam === 'passenger') {
          out.push(block(art(fam, '제24조 제3항 제4호 가목'), t.short, d1, 3,
            '「도로교통법」 제93조 제1항 제1호(음주운전)에 해당하여 행하여진 운전면허효력 정지처분을 받은 사람은 자격시험일 전 3년간 결격입니다.',
            '제4호 가목은 제1호(음주) 정지처분만 해당'));
        } else {
          out.push(item({
            m: 3, level: 'clear', tag: '화물법 정지 결격 없음', label: t.short,
            text: '화물법 제9조에는 운전면허 정지처분에 대한 결격 규정이 없습니다(제9조 제4호는 제93조 제1항 제5호·제5호의2 취소만 규정). 정지가 끝나 유효한 면허를 보유하고 있으면 응시할 수 있습니다.'
          }));
        }
        return out;
      }

      case 'unlicensed_drive': {
        if (!hasStart(d1)) { out.push(missingDate(t, '형 확정일')); return out; }
        out.push(block(art(fam, '제24조 제3항 제3호 나목', '제9조 제3호 나목'), t.short, d1, 5,
          '운전면허 없이 또는 효력정지 중에 운전하여 벌금형 이상의 형을 선고받은 사람은 형 확정일부터 5년간 결격입니다.',
          '조문에 기산점 명시가 없어 1심 선고일과 형 확정일 사이 해석 여지가 있습니다. 실무는 형 확정일 기준입니다.'));
        return out;
      }

      case 'mass_casualty': {
        if (!hasStart(d1)) { out.push(missingDate(t, '면허취소일')); return out; }
        out.push(block(art(fam, '제24조 제3항 제3호 다목', '제9조 제3호 다목'), t.short, d1, 5,
          '3명 이상이 사망(사고발생일부터 30일 이내 사망 포함)하거나 20명 이상의 사상자가 발생한 사고를 일으켜 면허가 취소된 경우 취소일부터 5년간 결격입니다.'));
        return out;
      }

      case 'accident_cancel': {
        if (!hasStart(d1)) { out.push(missingDate(t, '면허취소일', true)); return out; }
        out.push(item({
          m: 3, level: 'clear', tag: '결격 아님', label: t.short, start: d1,
          text: '운전 중 고의·과실로 교통사고를 일으켜 면허가 취소된 경우(도로교통법 제93조 제1항 제10호)라도, 3명 이상 사망(30일 내 포함)이나 20명 이상 사상의 대형 사고가 아니면 여객법 제24조 제3항 제3호 다목·화물법 제9조 제3호 다목의 결격사유에 해당하지 않습니다. 사고 후 미조치로 함께 취소되었다면 제6호 해당 여부를 따로 확인하십시오.'
        }));
        return out;
      }

      case 'reckless_cancel': {
        if (!hasStart(d1)) { out.push(missingDate(t, '면허취소일')); return out; }
        out.push(block(art(fam, '제24조 제3항 제4호 나목', '제9조 제4호'), t.short, d1, 3,
          '공동위험행위(제93조 제1항 제5호)·난폭운전(제5호의2)으로 운전면허가 취소된 사람은 취소일부터 3년간 결격입니다(화물은 법 제9조 제4호).'));
        return out;
      }

      case 'retaliatory_suspend': {
        out.push(item({
          m: 3, level: 'clear', tag: '결격 아님', label: t.short, start: d1,
          text: '자동차를 이용한 특수상해·특수폭행 등(도로교통법 제93조 제1항 제10호의2)으로 인한 정지는 ' +
                (fam === 'passenger'
                  ? '여객법 제24조 제3항 제4호 가목이 정한 「제93조 제1항 제1호에 해당하여 행하여진 정지처분」에 해당하지 않아 3년 결격이 적용되지 않습니다.'
                  : '화물법 제9조에 정지처분 결격 규정이 없어 적용되지 않습니다.') +
                ' 정지가 이미 끝나 유효한 면허를 보유하고 있으면 응시할 수 있습니다.'
        }));
        if (!hasStart(d1)) { out.push(missingDate(t, '정지처분일', true)); return out; }
        if (parseISO(c.endDate)) {
          if (c.endDate >= ctx.examDate) {
            out.push(item({
              m: 3, level: 'block', tag: '면허 정지', label: '정지 중 응시 불가',
              start: c.endDate, release: c.endDate, basis: '정지 종료일 ' + c.endDate,
              text: '정지 종료일이 시험일 이후이므로 정지가 끝난 뒤 응시하실 수 있습니다.'
            }));
          }
        } else {
          out.push(item({
            m: 3, level: 'info', tag: '정지기간 확인', label: '정지 종료일 확인',
            text: '정지 집행 중에는 운전면허가 정지 상태이므로 응시·자격 취득이 불가합니다. 정지 종료일을 확인해 주십시오.'
          }));
        }
        return out;
      }

      case 'hit_and_run': {
        out.push(item({
          m: 3, level: 'clear', tag: '결격 아님', label: t.short, start: d1,
          text: '사고 후 미조치(제93조 제1항 제6호)로 인한 취소는 여객법 제24조 제3항 제3호 가목(제1호~제4호)·다목(제10호), 제4호 나목(제5호·제5호의2) 어디에도 해당하지 않아 결격사유가 아닙니다. 5년 내 다른 처분·전력이 없는지 확인하십시오.'
        }));
        if (!hasStart(d1)) { out.push(missingDate(t, '면허취소일', true)); return out; }
        return out;
      }

      case 'qual_cancel': {
        if (!hasStart(d1)) { out.push(missingDate(t, '자격취소일')); return out; }
        var qt = c.qualType || ctx.industry;
        var sameSector = (fam === 'truck') ? (qt === 'truck') : (qt === 'bus' || qt === 'taxi');
        if (!sameSector) {
          out.push(item({
            m: 3, level: 'clear', tag: '다른 분야 자격', label: t.short,
            text: '취소된 자격이 응시하려는 분야와 다르면 해당 법률의 응시제한이 적용되지 않습니다(여객법 제87조 / 화물법 제23조는 각각의 자격에만 적용).'
          }));
          return out;
        }
        if (fam === 'truck') {
          out.push(block('화물법 제9조 제2호', t.short, d1, 2,
            '화물운송 종사자격이 취소된 날부터 2년간 자격을 다시 취득할 수 없습니다.'));
        } else {
          out.push(block('여객법 시행규칙 제53조 제2항', t.short, d1, 1,
            '여객법 제87조에 따라 운전자격이 취소된 날부터 1년간 운전자격시험에 응시할 수 없습니다.',
            '정기적성검사 미필로 면허가 취소되어 자격이 취소된 경우는 제외'));
        }
        return out;
      }

      case 'traffic_fine': {
        if (!hasStart(d1)) { out.push(missingDate(t, '형 확정일', true)); return out; }
        out.push(item({
          m: 3, level: 'clear', tag: '결격 아님', label: t.short, start: d1,
          text: '벌금형만으로는 결격사유가 아닙니다(실형·집행유예 아님). 다만 같은 사안으로 기존 운전자격이 취소되었거나, 5년 내 음주·무면허 등 운전면허 처분이 있으면 별도로 판단해야 합니다.'
        }));
        return out;
      }

      case 'fine_only': {
        if (!hasStart(d1)) { out.push(missingDate(t, '형 확정일', true)); return out; }
        out.push(item({
          m: 3, level: 'clear', tag: '결격 아님', label: t.short, start: d1,
          text: '금고 이상의 형이 아닌 벌금형만으로는 결격사유가 아닙니다. 다만 같은 사안으로 운전면허 취소·정지 처분이 있었으면 그 처분은 따로 판단합니다(음주취소 5년·음주정지 3년 등).'
        }));
        return out;
      }
    }
    return out;
  }

  function missingDate(t, label, soft) {
    return item({
      m: soft ? 3 : 2, level: soft ? 'info' : 'check',
      tag: soft ? '날짜 미확인 · 판정 영향 없음' : '날짜 미입력', label: t.short,
      text: label + '이 입력되지 않았습니다.' +
        (soft ? ' 이 사유는 결격사유가 아니므로 응시 여부 판정에는 영향이 없습니다. 안내문에 처분 내용을 적기 위해 확인해 두면 좋습니다.'
              : ' 해당 날짜를 확인해 주십시오.')
    });
  }

  function clampInt(v, min, max, dflt) {
    var n = parseInt(v, 10);
    if (isNaN(n)) return dflt;
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  /* ------------------------------------------------------------------
     7. 전체 평가
     ------------------------------------------------------------------ */
  function evaluateAll(input) {
    input = input || {};
    var ind = INDUSTRY[input.industry] ? input.industry : 'bus';
    var ctx = {
      industry: ind,
      family: INDUSTRY[ind].family,
      examDate: parseISO(input.examDate) ? input.examDate : todayISO(),
      parcel: !!input.parcel
    };
    var exam = ctx.examDate;
    var items = [];

    /* ① 기초자료·면허 확인관 */
    var lic = input.license || {};
    var licStatus = lic.status || 'valid';
    if (licStatus === 'none') {
      items.push(item({
        m: 1, level: 'block', license: 'none',
        tag: ctx.family === 'truck' ? '화물법 제8조 제1항 제1호' : '여객법 시행규칙 제49조 제1항 제1호',
        label: '운전면허 없음 (응시 불가)',
        text: '현재 유효한 운전면허가 없어 자격시험 응시 요건(면허 보유 및 운전경력)을 충족하지 못합니다. 운전면허를 취득하고 ' +
          (ctx.family === 'truck' ? '운전경력 2년 이상(사업용 자동차 운전경력이 있으면 1년 이상)' : '운전경력 1년 이상') +
          '을 채운 뒤 응시하십시오.',
        release: null, noDate: true
      }));
    } else if (licStatus === 'revoked') {
      items.push(item({
        m: 1, level: 'block', tag: ctx.family === 'truck' ? '화물법 제8조 제1항 제1호' : '여객법 시행규칙 제49조 제1항 제1호',
        label: '면허 취소 상태',
        text: '운전면허가 취소된 상태에서는 「사업용 자동차를 운전하기에 적합한 운전면허를 보유」해야 하는 응시 요건을 갖출 수 없어 응시할 수 없습니다. 운전면허를 다시 취득한 뒤(운전경력 요건 충족 후) 응시하십시오.',
        release: null, noDate: true
      }));
    } else if (licStatus === 'suspended') {
      if (parseISO(lic.suspendEnd)) {
        items.push(item({
          m: 1, level: 'block', tag: ctx.family === 'truck' ? '화물법 제8조 제1항 제1호' : '여객법 시행규칙 제49조 제1항 제1호',
          label: '면허 정지 중', start: lic.suspendEnd, release: lic.suspendEnd,
          basis: '정지 종료일 ' + lic.suspendEnd,
          text: '운전면허 효력이 정지된 기간에는 응시·자격 취득이 불가합니다. 정지가 끝난 뒤 응시하십시오.'
        }));
      } else {
        items.push(item({
          m: 1, level: 'check', tag: '정지 종료일 미확인', label: '면허 정지 중',
          text: '면허 정지 기간이 끝나야 응시할 수 있습니다. 정지 종료일을 확인해 주십시오.'
        }));
      }
    } else {
      items.push(item({
        m: 1, level: 'clear', tag: '면허 유효', label: '운전면허 유효',
        text: '운전면허가 유효하여 응시 요건(면허 보유·운전경력)을 갖추었습니다.'
      }));
    }

    /* 서류 체크 */
    var docs = input.docs || {};
    var needDoc = function (kind) {
      if (kind === 'always') return true;
      if (kind === 'criminal') return hasSentenceCase(input.cases);
      if (kind === 'prison') return hasPrison(input.cases);
      if (kind === 'probation') return hasProbation(input.cases);
      if (kind === 'qualcancel') return hasType(input.cases, 'qual_cancel');
      return false;
    };
    var missingDocs = [];
    DOCS.forEach(function (d) {
      if (needDoc(d.need) && !docs[d.id]) missingDocs.push(d.label);
    });

    /* ② 사건별 */
    var cases = (input.cases || []).filter(function (c) { return c && c.type; });
    cases.forEach(function (c) {
      var r = evalCase(c, ctx);
      r.forEach(function (x) { items.push(x); });
    });

    /* ②-2 파서가 넘긴 확인 항목·참고 사항 */
    (input.extraChecks || []).forEach(function (c) {
      items.push(item({ m: c.m || 3, level: 'check', tag: c.tag || '확인 필요', label: c.label || '', text: c.text || '' }));
    });
    (input.extraNotes || []).forEach(function (c) {
      items.push(item({ m: c.m || 3, level: 'info', tag: c.tag || '참고', label: c.label || '', text: c.text || '' }));
    });

    /* ③ 예외·경합 */
    var blocks = [], checks = [], clears = [], infos = [];
    items.forEach(function (it) {
      if (it.level === 'block') blocks.push(it);
      else if (it.level === 'check') checks.push(it);
      else if (it.level === 'clear') clears.push(it);
      else infos.push(it);
    });

    // 실형·집유 동시 존재 등 경합 안내
    var prisonCnt = (input.cases || []).filter(function (c) { return c.type && TYPE[c.type] && TYPE[c.type].sentence && c.sentence !== 'probation'; }).length;
    var listedCnt = (input.cases || []).filter(function (c) { return c.type && ['strong_felony', 'drug', 'sexual_offense'].indexOf(c.type) >= 0; }).length;
    if (prisonCnt > 1) {
      infos.push(item({
        m: 3, level: 'info', tag: '경합 처리', label: '사건 여러 건',
        text: '형사 전력이 2건 이상이면 가장 늦게 끝나는 결격기간을 기준으로 판정합니다. 각 사건의 기산일이 다르므로 계산표의 만료일 중 가장 늦은 날을 보십시오.'
      }));
    }
    if (listedCnt > 0 && ctx.industry === 'truck') {
      infos.push(item({
        m: 3, level: 'info', tag: '업종 차이', label: '화물은 결격 범위가 좁음',
        text: '화물운송 종사자격은 여객(버스·택시)과 달리 특강법·마약류·성범죄 전력을 자격 결격으로 규정하지 않습니다. 택배서비스 운전업무 종사 계획이 있으면 법 제9조의2 제한을 함께 확인하십시오.'
      }));
    }
    if (missingDocs.length) {
      infos.push(item({
        m: 1, level: 'info', tag: '서류 확인', label: '준비 서류',
        text: '아직 확인되지 않은 서류: ' + missingDocs.join(', ') + '. 접수 전에 준비해 주십시오. (서류 미비는 결격판정과 별개입니다.)'
      }));
    }

    /* 최종 판정 */
    /* 월 단위(YYYY.MM) 기산일 — 만료 구간(1일~말일)이 시험일을 걸치면 일자 확인으로 넘긴다.
       1일 기준 만료일도 시험일 이후면 어느 날이었어도 결격이고(보수적 확정),
       말일 기준 만료일도 시험일 이전이면 어느 날이었어도 경과다. */
    var amb = [];
    blocks = blocks.filter(function (b) {
      if (!b.ym || !b.releaseLo || !b.release) return true;
      if (b.releaseLo >= exam || b.release < exam) return true;
      amb.push(item({
        m: 2, level: 'check', tag: '일자 확인', label: b.label + ' — 취소·처분 일자 확인',
        text: b.startYM + '까지만 적혀 있어 만료일이 ' + dotISO(b.releaseLo) + ' ~ ' + dotISO(b.release) + ' 사이입니다. ' +
          '그 달 1일이면 ' + dotISO(iso(addDays(parseISO(b.releaseLo), 1))) + '부터, 말일이면 ' +
          dotISO(iso(addDays(parseISO(b.release), 1))) + '부터 응시할 수 있습니다. 일자를 확인해 주십시오.'
      }));
      return false;
    });
    checks = checks.concat(amb);

    var dated = blocks.filter(function (b) { return b.release && !b.convOnly; });
    var worst = null;
    dated.forEach(function (b) { if (!worst || b.release > worst.release) worst = b; });
    var noDateBlock = blocks.some(function (b) { return !b.release; });

    var possibleFrom = worst ? iso(addDays(parseISO(worst.release), 1)) : null;
    var possibleFromLo = (worst && worst.ym && worst.releaseLo) ? iso(addDays(parseISO(worst.releaseLo), 1)) : null;
    if (possibleFromLo && possibleFromLo === possibleFrom) possibleFromLo = null;
    blocks.forEach(function (b) {
      b.active = b.convOnly ? false
        : (b.release ? (iso(addDays(parseISO(b.release), 1)) > exam) : true);
    });
    var verdict;
    if (noDateBlock) verdict = 'unavailable';
    else if (possibleFrom && possibleFrom > exam) verdict = 'unavailable';
    else if (checks.length) verdict = 'check';
    else verdict = 'available';

    var res = {
      version: VERSION,
      lawChecked: LAW_CHECKED,
      ctx: ctx,
      industryLabel: INDUSTRY[ind].label,
      examDate: exam,
      verdict: verdict,
      possibleFrom: possibleFrom,
      possibleFromLo: possibleFromLo,
      worst: worst,
      blocks: blocks.sort(function (a, b) { return (b.release || '9') < (a.release || '9') ? -1 : 1; }),
      activeBlocks: blocks.filter(function (b) { return b.active; }),
      expiredBlocks: blocks.filter(function (b) { return !b.active; }),
      checks: checks,
      clears: clears,
      infos: infos,
      items: items,
      missingDocs: missingDocs,
      caseCount: cases.length
    };
    res.notice = buildNotice(res, input);
    return res;
  }

  function hasType(cases, t) {
    return (cases || []).some(function (c) { return c && c.type === t; });
  }
  function hasSentenceCase(cases) {
    return (cases || []).some(function (c) { return c && TYPE[c.type] && TYPE[c.type].sentence; });
  }
  function hasPrison(cases) {
    return (cases || []).some(function (c) { return c && TYPE[c.type] && TYPE[c.type].sentence && c.sentence !== 'probation'; });
  }
  function hasProbation(cases) {
    return (cases || []).some(function (c) { return c && TYPE[c.type] && TYPE[c.type].sentence && c.sentence === 'probation'; });
  }

  /* ------------------------------------------------------------------
     8. 안내문 생성
     ------------------------------------------------------------------ */
  var VERDICT_LABEL = {
    available: '시험응시 가능',
    unavailable: '시험응시 결격',
    check: '확인 필요'
  };

  function buildNotice(res, input) {
    var L = [];
    var indName = res.industryLabel;
    var examName = indName === '버스' ? '버스운전 자격시험' : (indName === '택시' ? '택시운전 자격시험' : '화물운송 종사자격시험');
    var expNeed = (res.ctx && res.ctx.family === 'truck') ? '운전경력 2년 이상(사업용 운전경력이 있으면 1년 이상)' : '운전경력 1년 이상';

    L.push('[ ' + examName + ' 결격사유 검토 결과 ]');
    L.push('');
    L.push('○ 응시 예정일: ' + krDate(res.examDate));
    L.push('○ 응시 업종: ' + indName + (indName === '택시' ? '(일반·개인택시)' : ''));
    L.push('○ 판정: ' + VERDICT_LABEL[res.verdict]);
    var licNo = (res.items || []).filter(function (i) { return i.license === 'none'; })[0];
    if (licNo) L.push('○ 운전면허: 현재 미보유 (면허 취득 후 ' + expNeed + ' 필요)');
    if (res.verdict === 'unavailable') {
      if (res.possibleFrom) L.push('○ 응시 가능 시점: ' + (res.possibleFromLo
        ? krDate(res.possibleFromLo) + ' ~ ' + krDate(res.possibleFrom) + ' 이후 (취소·처분 일자 미상, 말일 기준 보수적 계산)'
        : krDate(res.possibleFrom) + ' 이후') + (licNo ? ' — 운전면허 취득 후 ' + expNeed + ' 충족 시' : ''));
      else L.push('○ 응시 가능 시점: ' + (licNo ? '운전면허 취득·운전경력 요건 충족 후' : '운전면허 재취득 후'));
    } else if (res.verdict === 'check') {
      L.push('○ 잠정 가능 시점: ' + (res.possibleFrom ? krDate(res.possibleFrom) + ' 이후' : '추가 확인 후 결정'));
    }
    L.push('');
    L.push('○ 검토 근거');

    if (res.activeBlocks.length) {
      L.push(' [결격 중]');
      res.activeBlocks.forEach(function (b) {
        if (b.license === 'none') {
          L.push('  - ' + b.label + ': 현재 유효한 운전면허 미보유 — 면허 취득 후 ' + expNeed + ' 필요' +
          '\n    근거: ' + b.tag);
          return;
        }
        L.push('  - ' + b.label + ': ' + (b.release ? '결격기간 만료 ' + krDate(b.release) + ' (' + b.basis + ')' : '기산일 확인 필요')
          + '\n    근거: ' + b.tag + (b.note ? ' / ' + b.note : ''));
      });
    }
    if (res.expiredBlocks.length) {
      L.push(' [기간이 지난 사유 — 응시에 지장 없음]');
      res.expiredBlocks.forEach(function (b) {
        L.push('  - ' + b.label + ': ' + krDate(b.release) + ' 만료 (' + b.basis + ') · ' + b.tag);
      });
    }
    if (res.checks.length) {
      L.push(' [확인 필요]');
      res.checks.forEach(function (c) {
        L.push('  - ' + (c.label ? c.label + ': ' : '') + c.text);
      });
    }
    if (res.clears.length) {
      L.push(' [결격 아님으로 확인]');
      res.clears.forEach(function (c) {
        L.push('  - ' + (c.label ? c.label : '해당 사항') + ' — ' + c.text);
      });
    }
    L.push('');
    L.push('○ 안내 말씀');
    if (res.verdict === 'available') {
      L.push('  제출·확인된 내용 기준으로 결격사유에 해당하지 않아 응시하실 수 있습니다.');
      if (res.expiredBlocks.length) L.push('  [기간이 지난 사유]는 결격기간이 지나 응시에 영향을 주지 않습니다.');
      L.push('  접수 시 운전면허증과 운전경력증명서를 지참해 주시고, 운전적성 정밀검사 적합 판정(3년 유효)을 함께 확인해 주시기 바랍니다.');
    } else if (res.verdict === 'unavailable') {
      L.push('  현재는 결격사유에 해당하여 응시하실 수 없습니다.');
      if (res.possibleFrom) L.push('  ' + krDate(res.possibleFrom) + ' 이후에 응시하실 수 있으니, 그 이후 접수해 주시기 바랍니다.');
      else if (!licNo) L.push('  운전면허를 다시 취득하신 뒤 응시하실 수 있습니다.');
      if (licNo) L.push('  현재 운전면허가 없으므로, 결격기간이 끝난 뒤 운전면허를 취득하고 ' + expNeed + '을 충족해야 실제 응시가 가능합니다.');
      L.push('  결격기간은 시험일(접수일이 아닌 시험 실시일)을 기준으로 계산합니다.');
    } else {
      L.push('  제출된 자료만으로는 판정이 어려워 추가 확인이 필요합니다.');
      L.push('  위 [확인 필요] 항목의 서류를 준비해 주시면 최종 판정을 도와드리겠습니다.');
    }
    if (res.infos.length) {
      L.push('');
      L.push('○ 참고');
      res.infos.forEach(function (i) { L.push('  - ' + i.tag + ': ' + i.text); });
    }
    L.push('');
    L.push('※ 본 검토는 제출된 자료를 기준으로 한 사전 검토입니다. 접수 시 운전경력증명서·범죄경력 조회 결과에 따라 달라질 수 있으며, 최종 판정은 접수 기관의 확인을 따릅니다.');
    return L.join('\n');
  }

  /* ------------------------------------------------------------------
     9. 내보내기
     ------------------------------------------------------------------ */
  root.TSV = {
    VERSION: VERSION,
    LAW_CHECKED: LAW_CHECKED,
    INDUSTRY: INDUSTRY,
    CASE_TYPES: CASE_TYPES,
    TYPE: TYPE,
    QUAL_TYPES: QUAL_TYPES,
    DOCS: DOCS,
    LINKS: LINKS,
    VERDICT_LABEL: VERDICT_LABEL,
    evaluateAll: evaluateAll,
    buildNotice: buildNotice,
    convOnlyInfo: convOnlyInfo,
    prisonAnchor: prisonAnchor,
    yearsForCase: yearsForCase,
    termMonths: termMonths,
    util: {
      parseISO: parseISO, iso: iso, addYears: addYears, addDays: addDays, addMonths: addMonths,
      todayISO: todayISO, krDate: krDate
    }
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
