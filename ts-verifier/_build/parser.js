/* =====================================================================
   TSV 사유 파서 — 자연어 메모 → 판정 입력 (DOM 의존 없음)
   "보복운전으로 3개월 면허정지" 같은 실무 메모를 읽어 사건으로 바꿉니다.
   ===================================================================== */
(function (root) {
  'use strict';

  var TSV = root.TSV;
  var U = TSV.util;

  var EXAMPLES = [
    { label: '보복운전 3개월 정지', text: '보복운전으로 3개월 면허정지' },
    { label: '음주 집행유예 2년', text: '2021.12.15 확정 음주운전 징역 1년 집행유예 2년' },
    { label: '아청법 강간 2년 6개월', text: '2022.2.19 확정 아청법 강간 2년 6개월' },
    { label: '무면허 벌금형', text: '무면허 운전 벌금형 2024.3.10' },
    { label: '특가법 뺑소니 취소', text: '특가법 뺑소니 면허취소 2023.1.5' },
    { label: '음주취소 5년 경과', text: '음주운전 면허취소 2021.9.10' },
    { label: '난폭운전 취소', text: '난폭운전 면허취소 2024.5.2' },
    { label: '마약 실형', text: '마약 투약 징역 1년 6개월 2023.6.30 확정' },
    { label: '보이스피싱 범죄단체(114조)', text: '2023.12.22 확정 범죄단체가입·활동 징역 4년(형법 제114조·제347조·범죄수익은닉법)' },
    { label: '폭처법 제4조 범죄단체', text: '폭처법 제4조 단체 구성·가입 2023.12.22 확정 징역 4년, 2025.6.30 출소' }
  ];

  /* 죄명·사유 키워드 (들어오는 순서가 판정 사건 생성 순서) */
  var CRIME_RULES = [
    { key: 'hit_run',     re: /(뺑소니|도주\s*차량|도주행위|사고\s*후\s*미조치|사고미조치|사고\s*미조치|미조치|도망)/ },
    { key: 'retaliatory', re: /(보복\s*운전|보복운전)/ },
    { key: 'reckless',    re: /(난폭\s*운전|난폭운전|공동\s*위험\s*행위|공동위험행위|공동위험)/ },
    { key: 'unlicensed',  re: /(무면허|면허\s*없이|정지\s*중\s*운전|무자격\s*운전)/ },
    { key: 'drug_drive',  re: /(약물\s*운전|약물운전|약물\s*측정\s*거부)/ },
    { key: 'drunk',       re: /(음주\s*운전|음주운전|음주\s*측정\s*거부|음주측정거부|술\s*(?:을\s*)?(?:먹고|마시고)\s*운전|음주)/ },
    { key: 'crime_org',   re: /(범죄\s*단체|보이스\s*피싱|형법\s*제?\s*114\s*조|제\s*114\s*조|114\s*조)/ },
    { key: 'crim_proceeds', re: /(범죄수익\s*은닉|범죄수익은닉)/ },
    { key: 'fraud347',    re: /(제\s*347\s*조|347\s*제|347\s*조)/ },
    { key: 'forfeit',     re: /(추징금|추징)/ },
    { key: 'sexual',      re: /(아청법|아동\s*[·ㆍ\s]?\s*청소년[^.]{0,12}성(?:범죄|폭력)|성폭력|성폭행|성폭력처벌법|강간|강제추행|성추행|성착취|준강간|유사강간|몰카)/ },
    { key: 'strong',      re: /(특정강력|특강법|특가법|살인|강도|흉기|합동|상습|약취|유인|방화|조직폭력|폭력행위|치상)/ },
    { key: 'drug',        re: /(마약|향정|대마|필로폰|코카인|메스암페타민|엑스터시|야바)/ },
    { key: 'property',    re: /(절도|사기|횡령|배임|장물|공갈)/ },
    { key: 'qual_cancel', re: /(자격\s*취소|자격취소|종사자격\s*취소|운전자격\s*취소)/ },
    { key: 'mass',        re: /(대형\s*사고|대형사고|3명\s*이상\s*사망|20명\s*이상\s*사상)/ }
  ];

  var ROLES = [
    { role: 'exam',    re: /(시험\s*(?:응시일|예정일|예정\s*일|일자|날짜|일)|응시\s*일|오늘\s*날짜|시험\s*(?:기준|보는\s*날))/, pri: -1 },
    { role: 'end',     re: /(출소|형기\s*만료|집행\s*종료|집행종료|면제|석방|만료|종료)/, pri: 0 },
    { role: 'conf',    re: /(확정|선고)/, pri: 1 },
    /* 「결격」은 처분이 아니라 사용자의 질문("결격자니?")이므로 날짜 낱말로 쓰지 않는다 */
    { role: 'cancel',  re: /(취소)/, pri: 2 },
    { role: 'suspend', re: /(정지)/, pri: 3 },
    { role: 'event',   re: /(사고|적발|단속|위반|음주|처분)/, pri: 4 }
  ];

  var YEARS_BY_TYPE = {
    drunken_cancel: 5, drug_drive_cancel: 5, drunken_suspend: 3,
    unlicensed_drive: 5, mass_casualty: 5, reckless_cancel: 3,
    hit_and_run: 0, retaliatory_suspend: 0, accident_cancel: 0,
    traffic_fine: 0, fine_only: 0, qual_cancel: 1
  };

  /* ----------------------------------------------------------------
     유틸
     ---------------------------------------------------------------- */
  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u200b-\u200d\ufeff]/g, '')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function dot(s) { return s ? String(s).replace(/-/g, '.') : ''; }
  function pad2(n) { return ('0' + n).slice(-2); }
  /* 날짜가 있는가 — 일 단위(YYYY-MM-DD) 또는 월 단위(YYYY-MM) */
  function hasDate(v) { return !!U.parseISO(v) || /^\d{4}-\d{1,2}$/.test(String(v == null ? '' : v).trim()); }
  /* 화면에 쓰는 날짜 — 월 단위는 「2025.01 (일자 미상)」 */
  function dateText(v) {
    if (!v) return '';
    return /^\d{4}-\d{1,2}$/.test(String(v)) ? dot(v) + ' (일자 미상)' : dot(v);
  }
  function addMonths(t, n) {
    if (!t) return null;
    var y = t.getFullYear(), m = t.getMonth() + n, d = t.getDate();
    var last = new Date(y, m + 1, 0).getDate();
    if (d > last) d = last;
    return new Date(y, m, d);
  }
  function indLabel(k) {
    if (k === 'all') return '전체 비교';
    return (TSV.INDUSTRY[k] || TSV.INDUSTRY.bus).label;
  }

  /* ----------------------------------------------------------------
     날짜
     ---------------------------------------------------------------- */
  /* ----------------------------------------------------------------
     날짜로 읽지 말아야 하는 두 자리 연도 — 「징역 12년 6월」 같은 형기·기간
     ---------------------------------------------------------------- */
  /* 바로 앞에 형기·기간 낱말이 붙어 있으면 그 숫자는 기간이지 날짜가 아니다.
     「징역 25년 1월」은 2025년 1월이 아니라 징역 25년 1개월이다. */
  var PERIOD_CTX = /(징역|금고|집행\s*유예|유예|취업\s*제한|보호\s*관찰|사회\s*봉사|수강\s*명령|정지|결격|벌금|선고|가석방|형기|복역)\s*$/;
  function periodCtx(t, idx) { return PERIOD_CTX.test(t.slice(Math.max(0, idx - 12), idx)); }
  /* 두 자리 연도 → 네 자리 (00~49 = 2000~2049, 50~99 = 1950~1999) */
  function yearNum(tok) {
    var s = String(tok), n = +s;
    return s.length === 4 ? n : (n < 50 ? 2000 + n : 1900 + n);
  }
  var REL_YEAR = { '재작년': -2, '작년': -1, '올해': 0, '금년': 0, '금년도': 0, '당해': 0, '당년': 0 };
  /* 「25.01」 뒤에 붙으면 날짜가 아닌 단위 (15.5톤·0.05%·12.5개월) */
  var NOT_DATE_AFTER = /^(톤|년|개월|개|월|일|명|원|초|분|시간|%|km|kg|cc|L|ℓ|리터|미터|배|점|조|항|호)/i;

  function findDates(t, baseYear) {
    var out = [], m, spans = [];
    baseYear = +baseYear || +(String(U.todayISO()).slice(0, 4));
    function overlaps(a, b) {
      for (var i = 0; i < spans.length; i++) if (a < spans[i][1] && b > spans[i][0]) return true;
      return false;
    }
    /* 앞에 다른 숫자가 붙은 숫자는 날짜가 아니다 (「2025년」의 「25년」 금지) */
    function boundOK(idx) { return idx === 0 || !/\d/.test(t.charAt(idx - 1)); }
    function mark(idx, len) { spans.push([idx, idx + len]); }
    /* 네 자리 연도는 그대로, 두 자리 연도는 형기 앞낱말이 없을 때만 날짜로 본다 */
    function yearOK(idx, tok) { return String(tok).length === 4 || !periodCtx(t, idx); }

    /* ① 일까지 있는 날짜 — 2021.11.04 · 21.11.04 · 2021-11-04 · 2021/11/4 */
    var re1 = /(\d{2,4})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{1,2})\.?(?!\d)/g;
    while ((m = re1.exec(t))) {
      if (!boundOK(m.index)) continue;
      var y = yearNum(m[1]);
      if (pushDate(out, m.index, m[0], y, +m[2], +m[3])) mark(m.index, m[0].length);
    }
    /* ② 「2025년 1월 5일」·「25년 1월 5일」·「'25년 1월 15일」 */
    var re2 = /(\d{4}|\d{2})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일?/g;
    while ((m = re2.exec(t))) {
      if (!boundOK(m.index) || overlaps(m.index, m.index + m[0].length)) continue;
      if (!yearOK(m.index, m[1])) continue;
      if (pushDate(out, m.index, m[0], yearNum(m[1]), +m[2], +m[3])) mark(m.index, m[0].length);
    }
    /* ③ 「2025년 1월」·「25년 1월」 — 연·월만 적힌 날짜(일자 미상) */
    var re3 = /(\d{4}|\d{2})\s*년\s*(\d{1,2})\s*월/g;
    while ((m = re3.exec(t))) {
      if (!boundOK(m.index) || overlaps(m.index, m.index + m[0].length)) continue;
      if (!yearOK(m.index, m[1])) continue;
      if (pushYM(out, m.index, m[0], yearNum(m[1]), +m[2])) mark(m.index, m[0].length);
    }
    /* ③-b 상대 연도 — 「작년 5월」·「올해 1월 15일」은 시험 예정일 연도 기준 */
    var re5 = /(재작년|작년|올해|금년도|금년|당해|당년)\s*(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?/g;
    while ((m = re5.exec(t))) {
      if (overlaps(m.index, m.index + m[0].length)) continue;
      var ry = baseYear + REL_YEAR[m[1]];
      if (m[3]) { if (!pushDate(out, m.index, m[0], ry, +m[2], +m[3])) continue; }
      else if (!pushYM(out, m.index, m[0], ry, +m[2])) continue;
      mark(m.index, m[0].length);
    }
    /* ④ 「2025.1」·「2025-1」 — 연·월만 */
    var re4 = /(\d{4})\s*[.\-\/]\s*(\d{1,2})(?![.\-\/]\s*\d)/g;
    while ((m = re4.exec(t))) {
      if (!boundOK(m.index) || overlaps(m.index, m.index + m[0].length)) continue;
      if (pushYM(out, m.index, m[0], +m[1], +m[2])) mark(m.index, m[0].length);
    }
    /* ④-b 「25.01」·「25.1」 — 두 자리 연도 연·월
       「0.05」(혈중알코올농도)·「3.5톤」 같은 소수는 날짜가 아니다. */
    var re4b = /(\d{2})\s*([.])\s*(\d{1,2})(?![.\-\/\d])/g;
    while ((m = re4b.exec(t))) {
      if (!boundOK(m.index) || overlaps(m.index, m.index + m[0].length)) continue;
      if (+m[1] < 10) continue;
      if (NOT_DATE_AFTER.test(t.slice(m.index + m[0].length, m.index + m[0].length + 3))) continue;
      if (periodCtx(t, m.index)) continue;
      if (pushYM(out, m.index, m[0], yearNum(m[1]), +m[3])) mark(m.index, m[0].length);
    }
    out.sort(function (a, b) { return a.idx - b.idx; });
    var seen = {}, uniq = [];
    out.forEach(function (d) {
      if (seen[d.idx]) return;
      seen[d.idx] = 1; uniq.push(d);
    });
    return uniq;
  }
  function pushDate(arr, idx, raw, y, mo, d) {
    if (!(y >= 1950 && y <= 2100) || !(mo >= 1 && mo <= 12) || !(d >= 1 && d <= 31)) return false;
    var dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return false;
    arr.push({ idx: idx, raw: raw, iso: U.iso(dt), y: y, mo: mo, d: d, ym: false });
    return true;
  }
  /* 연·월만 있는 날짜 — iso 는 「YYYY-MM」, 판정은 그 달 1일~말일 구간으로 계산한다 */
  function pushYM(arr, idx, raw, y, mo) {
    if (!(y >= 1950 && y <= 2100) || !(mo >= 1 && mo <= 12)) return false;
    arr.push({ idx: idx, raw: raw, iso: y + '-' + pad2(mo), y: y, mo: mo, d: 0, ym: true });
    return true;
  }
  function dateRole(t, idx, len) {
    var preStart = Math.max(0, idx - 16);
    var pre = t.slice(preStart, idx);
    var post = t.slice(idx + len, idx + len + 16);
    var cands = [];
    function scan(str, base) {
      ROLES.forEach(function (r) {
        var m = r.re.exec(str);
        if (!m) return;
        var at = base + m.index;
        /* 낱말과 날짜 사이의 「건너뛴 글자 수」로 가른다.
           앞낱말은 끝나는 지점부터, 뒷낱말은 시작하는 지점부터 재야
           「… 위반 징역 2년 2022.5.10 확정」에서 뒤의 「확정」이 이긴다. */
        var gap;
        if (at + m[0].length <= idx) gap = idx - (at + m[0].length);
        else if (at >= idx + len) gap = at - (idx + len);
        else gap = 0;
        cands.push({ role: r.role, dist: gap, pri: r.pri });
      });
    }
    scan(pre, preStart);
    scan(post, idx + len);
    if (!cands.length) return null;
    cands.sort(function (a, b) { return (a.dist - b.dist) || (a.pri - b.pri); });
    return cands[0].role;
  }

  /* ----------------------------------------------------------------
     형량·처분
     ---------------------------------------------------------------- */
  /* 한글 결합 금액 — "5백만원"(500만원)·"1천만원"(1000만원)·"300만원"·"2억5천만원"을 원 단위로 읽는다 */
  var WON_UNIT = { 억: 1e8, 천만: 1e7, 백만: 1e6, 십만: 1e5, 만: 1e4, 천: 1e3, 백: 1e2 };
  function parseWon(src) {
    var s = String(src == null ? '' : src).replace(/\s+/g, '');
    s = s.replace(/^(?:은|는|이|가|을|를|의|액|으로|과|와|:|·)/, '');
    var NUM = '([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+(?:[.][0-9]+)?)';
    var UNIT = '(억|천만|백만|십만|만|천|백)?';
    var m = new RegExp('^' + NUM + UNIT + '(?:' + NUM + UNIT + ')?(원)?').exec(s);
    if (!m) return 0;
    var n1 = parseFloat(String(m[1]).replace(/,/g, ''));
    var n2 = m[3] ? parseFloat(String(m[3]).replace(/,/g, '')) : 0;
    if (isNaN(n1)) return 0;
    if (m[2]) {
      var total = n1 * WON_UNIT[m[2]];
      if (m[4]) total += n2 * WON_UNIT[m[4]];
      else if (n2) total += n2;
      return total;
    }
    /* 단위 없이 숫자만 — "500"은 만원 관행, "5,000,000원"은 원 단위 */
    if (m[5] || n1 >= 10000) return n1;
    return n1 * 10000;
  }
  /* 한글 수사 — "오십"(50)·"삼백"(300)·"이천"(2000) */
  var KO_D = { '영': 0, '공': 0, '일': 1, '이': 2, '삼': 3, '사': 4, '오': 5, '육': 6, '칠': 7, '팔': 8, '구': 9 };
  var KO_U = { '십': 10, '백': 100, '천': 1000 };
  function koNum(s) {
    var total = 0, cur = 0, seen = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (KO_D.hasOwnProperty(ch)) { cur = KO_D[ch]; seen = true; }
      else if (KO_U.hasOwnProperty(ch)) { total += (cur || 1) * KO_U[ch]; cur = 0; seen = true; }
      else return -1;
    }
    return seen ? total + cur : -1;
  }
  /* "오십만"(500000)·"이억오천만"(250000000) — 만·억 단위로 끊어 읽는다 */
  function koWon(s) {
    var total = 0, buf = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === '억' || ch === '만') {
        var v = koNum(buf);
        if (v < 1) v = 1;
        total += v * (ch === '억' ? 1e8 : 1e4);
        buf = '';
      } else buf += ch;
    }
    var rest = koNum(buf);
    if (rest > 0) total += rest;
    return total;
  }
  /* 글 안의 금액 표현을 찾는다 — 아라비아 숫자·한글 수사 모두.
     「벌금」 낱말이 없어도 금액이 적혀 있으면 벌금형으로 읽기 위한 것이다.
     추징금·과태료·범칙금처럼 형벌이 아닌 돈은 벌금이 아니므로 건너뛴다. */
  var MONEY_SKIP = /(추징금?|과태료|범칙금|위약금|합의금|보상금|치료비|수리비|월급|연봉|소득|매출|보증금|월세)\s*$/;
  function findMoney(s) {
    var m;
    var reA = /([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+(?:\.[0-9]+)?)\s*(억|천만|백만|십만|만|천|백)?\s*원/g;
    while ((m = reA.exec(s))) {
      if (MONEY_SKIP.test(s.slice(Math.max(0, m.index - 6), m.index))) continue;
      var won = parseWon(m[0]);
      if (won > 0) return { won: won, idx: m.index, raw: m[0] };
    }
    var reK = /([일이삼사오육칠팔구십백천만억]+)\s*원/g;
    while ((m = reK.exec(s))) {
      if (MONEY_SKIP.test(s.slice(Math.max(0, m.index - 6), m.index))) continue;
      /* 「3억원」의 「억원」처럼 숫자 뒤에 남은 단위는 금액이 아니다(이미 앞에서 읽었다) */
      if (/\d/.test(s.charAt(m.index - 1))) continue;
      var tok = m[1];
      /* 「구원」·「사원」처럼 수사 한 글자 + 원인 낱말은 금액이 아니다 */
      if (tok.length < 2 && !/[만억]/.test(tok)) continue;
      var kw = koWon(tok);
      if (kw > 0) return { won: kw, idx: m.index, raw: m[0] };
    }
    return null;
  }

  function fineLabel(fine) {
    if (!fine) return '벌금형';
    if (fine >= 10000) {
      var eok = Math.floor(fine / 10000);
      var rest = Math.round(fine - eok * 10000);
      return '벌금 ' + eok + '억' + (rest ? ' ' + rest.toLocaleString() + '만' : '') + '원';
    }
    return '벌금 ' + (+fine.toFixed(2)).toLocaleString() + '만원';
  }

  /* 날짜(2025년 1월 · 2021.11.04)는 형기가 아니다 — 숫자를 읽기 전에 지운다.
     지우지 않으면 「2025년 1월」의 「25년 1월」을 「징역 25년 1개월」로 읽는다. */
  function maskDateText(s, baseYear) {
    s = String(s == null ? '' : s);
    /* findDates 가 날짜로 본 구간을 지운다 — 「25년 1월」을 「징역 25년 1개월」로
       읽지 않게 하는 것이 목 적이다. 형기 앞낱말이 붙은 「징역 25년 1월」은
       findDates 가 날짜로 보지 않으므로 지워지지 않는다. */
    var ds = findDates(s, baseYear), out = s.split('');
    ds.forEach(function (d) {
      for (var i = d.idx; i < d.idx + d.raw.length && i < out.length; i++) out[i] = ' ';
    });
    s = out.join('');
    /* findDates 가 걸러 낸 잘못된 표기(2025년 13월 등)도 형기로 새지 않게 지운다 */
    return s
      .replace(/\d{4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일?/g, ' ')
      .replace(/\d{4}\s*년\s*\d{1,2}\s*월/g, ' ')
      .replace(/\d{4}\s*[.\-\/]\s*\d{1,2}\s*[.\-\/]\s*\d{1,2}\.?(?!\d)/g, ' ')
      .replace(/\d{4}\s*[.\-\/]\s*\d{1,2}(?![.\-\/]\s*\d)/g, ' ');
  }

  function parseSentence(t, baseYear, crimeWide) {
    t = maskDateText(t, baseYear);
    var s = { type: null, prisonY: 0, prisonM: 0, probYears: 0, fine: 0, text: '', banYears: 0, banMonths: 0 };
    var m;

    /* 「취업제한명령 3년」은 징역·집행유예 기간이 아니다 — 먼저 떼어내고 따로 보관한다 */
    if ((m = /취업\s*제한(?:\s*명령)?\s*(?<!\d)(\d{1,2})\s*년(?:\s*(\d{1,2})\s*(?:개월|월))?/.exec(t))) {
      s.banYears = +m[1];
      s.banMonths = m[2] ? +m[2] : 0;
    }
    var ts = t.replace(/취업\s*제한(?:\s*명령)?\s*\d{1,2}\s*년(?:\s*\d{1,2}\s*(?:개월|월))?/g, ' ');

    if ((m = /집행\s*유예\s*(?<!\d)(\d{1,2})\s*년/.exec(ts))) { s.type = 'probation'; s.probYears = +m[1]; }
    else if (/집행\s*유예/.test(ts)) { s.type = 'probation'; s.probYears = 2; }

    /* 징역·금고의 형기 — 「2년 6월」처럼 「개월」을 생략한 표기도 읽는다 */
    if ((m = /(?:징역|금고)\s*(?<!\d)(\d{1,2})\s*년(?:\s*(\d{1,2})\s*(?:개월|월))?/.exec(ts))) {
      s.prisonY = +m[1]; s.prisonM = m[2] ? +m[2] : 0;
      if (s.type !== 'probation') s.type = 'prison';
    } else if ((m = /(?:징역|금고)\s*(?<!\d)(\d{1,2})\s*(?:개월|월)/.exec(ts))) {
      s.prisonM = +m[1];
      if (s.type !== 'probation') s.type = 'prison';
    } else if (/징역|금고|실형/.test(ts)) {
      if (s.type !== 'probation') s.type = 'prison';
    }

    if (!s.type && /벌금\s*형|벌금형/.test(ts)) s.type = 'fine';

    /* 형기 낱말(징역·금고) 없이 숫자만 있는 「N년 M월」은 함부로 형기로 읽지 않는다.
       「25년 1월」은 2025년 1월(달력)이지 징역 25년 1개월이 아니다.
       형기로 인정하는 경우는 ① 「개월」을 생략하지 않은 표기 ② 12를 넘는 월
       ③ 한 자리 연도(「2년 6월」 — 연도가 될 수 없는 숫자)뿐이다. */
    if (!s.type) {
      if ((m = /(?<!\d)(\d{1,2})\s*년\s*(\d{1,2})\s*(개월|월)/.exec(ts))) {
        var yyTok = m[1], moTok = +m[2], unitTok = m[3];
        var looksLikeYearMonth = (yyTok.length === 2 && moTok >= 1 && moTok <= 12 && unitTok === '월');
        if (!looksLikeYearMonth) { s.prisonY = +yyTok; s.prisonM = moTok; s.type = 'prison'; }
      }
    }

    /* 금액 — 「벌금」 낱말이 없어도 금액이 적혀 있으면 벌금형으로 본다.
       단, 징역·금고·실형·집행유예가 하나도 없을 때만이다(위에서 형기를 먼저 읽는다).
       한글 금액("오십만원"·"삼백만원")과 숫자 금액("50만원")을 모두 읽는다. */
    var fm = /벌금/.exec(ts);
    var amt = 0;
    if (fm) {
      var won = parseWon(ts.slice(fm.index + 2, fm.index + 40));
      if (won > 0) amt = won;
    }
    if (!amt && (fm || crimeWide)) {
      var hit = findMoney(ts);
      if (hit) amt = hit.won;
    }
    if (amt > 0) {
      s.fine = amt / 10000;              /* 만원 단위로 보관 */
      if (!s.type) s.type = 'fine';
    }

    if (/(기소\s*유예|혐의\s*없음|무죄|불기소|선고\s*유예)/.test(ts)) { s.type = 'none'; s.probYears = 0; }

    var parts = [];
    if (s.type === 'prison' || s.prisonY || s.prisonM) {
      var term = '징역 ';
      if (s.prisonY) term += s.prisonY + '년 ';
      if (s.prisonM) term += s.prisonM + '개월';
      if (s.prisonY || s.prisonM) parts.push(term.trim());
    }
    if (s.type === 'probation') parts.push('집행유예 ' + (s.probYears || 2) + '년');
    if (s.type === 'fine') parts.push(fineLabel(s.fine));
    if (s.type === 'none') parts.push('기소유예·불기소');
    s.text = parts.join(' · ');
    return s;
  }

  function parseDisp(t) {
    var d = { kind: null, months: 0 };
    var cancel = /(면허\s*취소|면허취소|운전면허\s*취소|취소\s*처분|취소됨|취소)/.test(t);
    var suspend = /(면허\s*정지|면허정지|운전면허\s*정지|정지\s*처분|정지)/.test(t);
    if (cancel) d.kind = 'cancel';
    else if (suspend) d.kind = 'suspend';
    var m = /(?:면허\s*)?정지[^0-9]{0,12}(\d{1,2})\s*(?:개월|달)/.exec(t) ||
            /(\d{1,2})\s*(?:개월|달)[^0-9]{0,12}(?:면허\s*)?정지/.exec(t);
    if (m) d.months = +m[1];
    return d;
  }

  function detectIndustry(t) {
    if (/(전체\s*(?:비교|업종)|비교\s*(?:판정|해)|3\s*개\s*업종|모든\s*업종|셋\s*다|세\s*업종)/.test(t)) return { key: 'all', word: '전체 비교' };
    if (/(버스|노선\s*버스|전세\s*버스|특수\s*여객)/.test(t)) return { key: 'bus', word: '버스' };
    if (/(택시|개인\s*택시|법인\s*택시)/.test(t)) return { key: 'taxi', word: '택시' };
    if (/(화물|트럭|택배|용달|화물차)/.test(t)) return { key: 'truck', word: '화물' };
    return { key: null, word: '' };
  }

  /* 현재 운전면허 상태 — 과거 처분·죄명(「면허취소 2021.9.10」, 「무면허운전」)이 아니라
     지금의 상태를 말하는 표현만 읽는다. 「면허 없이 운전」은 과거 무면허 운전죄이므로 제외. */
  function detectLicense(t) {
    var none = /(?:운전\s*)?면허(?:가|는|도|를)?\s*없(?!이)|(?:운전\s*)?면허\s*(?:없음|미보유|미취득)/.test(t)
      || /(?:운전\s*)?면허(?:가|는)?\s*(?:실효|효력\s*상실)/.test(t)
      || /(?:현재|지금)[^.]{0,8}무면허/.test(t)
      || /무면허\s*상태/.test(t);
    if (none) return 'none';
    var revoked = /(?:운전\s*)?면허[^.]{0,4}취소(?:된)?\s*(?:상태|중)/.test(t)
      || /(?:현재|지금)[^.]{0,10}면허[^.]{0,6}취소/.test(t);
    if (revoked) return 'revoked';
    var suspended = /(?:운전\s*)?면허[^.]{0,4}정지\s*(?:중|상태)/.test(t)
      || /(?:현재|지금)[^.]{0,10}면허[^.]{0,6}정지/.test(t);
    if (suspended) return 'suspended';
    return null;
  }

  /* ----------------------------------------------------------------
     파싱 본체
     ---------------------------------------------------------------- */
  function parse(text, opts) {
    opts = opts || {};
    var today = opts.today || U.todayISO();
    var out = {
      text: '', today: today, empty: true,
      industry: null, industryWord: '', parcel: false, licenseStatus: null,
      sentence: null, disp: null, hits: {},
      cases: [], keywords: [], dates: [], notes: [], checks: [],
      conditionals: [], unmatched: []
    };
    var t = norm(text);
    out.text = t;
    if (!t) return out;
    out.empty = false;
    out.forfeit = /(추징금|추징)/.test(t);

    var ind = detectIndustry(t);
    out.industry = ind.key;
    out.industryWord = ind.word;
    out.parcel = /택배/.test(t);

    out.licenseStatus = detectLicense(t);

    /* 죄명을 먼저 읽는다 — 금액만 적힌 문장("절도 오십만원")을 벌금형으로 볼지
       가르는 데 쓰기 위해 형량 파싱보다 앞에 둔다. */
    var hits = {};
    CRIME_RULES.forEach(function (r) {
      var m = r.re.exec(t);
      if (m) hits[r.key] = { pos: m.index, word: m[0] };
    });
    out.hits = hits;
    var kws = [];
    CRIME_RULES.forEach(function (r) { if (hits[r.key]) kws.push(hits[r.key].word); });
    out.keywords = kws;

    var sent = parseSentence(t, +String(today).slice(0, 4), kws.length > 0);
    var disp = parseDisp(t);
    out.sentence = sent;
    out.employmentBanYears = sent.banYears || 0;
    out.employmentBanMonths = sent.banMonths || 0;
    out.disp = disp;

    var cases = out.cases;
    var hasSentence = sent.type === 'prison' || sent.type === 'probation';

    function mk(type, pos, label, extra) {
      var tp = TSV.TYPE[type];
      if (tp && tp.sentence) {
        if (sent.type === 'none') return null;
        if (sent.type === 'fine') { type = 'fine_only'; tp = TSV.TYPE[type]; }
      }
      var c = { _k: 'c' + cases.length, _pos: pos == null ? 0 : pos, _label: label, type: type };
      if (extra) { for (var k in extra) if (extra.hasOwnProperty(k)) c[k] = extra[k]; }
      var t2 = TSV.TYPE[type];
      if (t2 && t2.sentence) {
        c.sentence = c.sentence || 'prison';
        c.probYears = c.probYears || 2;
        if (sent.type === 'probation') { c.sentence = 'probation'; c.probYears = sent.probYears || 2; }
        if (sent.type === 'prison') { c.sentence = 'prison'; }
      }
      if (t2 && t2.scope && !c.scope) c.scope = 'child';
      if (t2 && t2.sentence) {
        var mo = (sent.prisonY || 0) * 12 + (sent.prisonM || 0);
        if (mo && (c.sentence || 'prison') === 'prison') c.termMonths = mo;
        if (sent.banYears) c.employmentBanYears = sent.banYears;
      }
      cases.push(c);
      return c;
    }

    /* --- ① 뺑소니·도주 --- */
    if (hits.hit_run) {
      mk('hit_and_run', hits.hit_run.pos, '사고 후 미조치(도주)');
      if (disp.kind === 'suspend') {
        out.checks.push({ tag: '처분 확인', label: '도주·미조치 정지', text: '사고 후 미조치·도주는 면허 취소(도로교통법 제93조 제1항 제6호) 사유입니다. 정지로 처리되었다면 처분 내용을 운전경력증명서로 확인해 주십시오.' });
      }
      if (hasSentence || /(특가법|도주\s*차량)/.test(t)) {
        out.notes.push({ tag: '특가법 도주차량', label: '금고 이상 형', text: '도주차량(특가법 제5조의3)은 특정강력범죄법 제2조 제1항에 열거된 죄가 아니어서 여객법 제24조 제3항 제1호의 2년 결격은 적용되지 않습니다. 다만 판결문에 위험운전치사상 등 다른 죄가 병합되었는지 확인하십시오.' });
      }
    }

    /* --- ② 보복운전 --- */
    if (hits.retaliatory) {
      if (hasSentence) {
        mk('other_felony', hits.retaliatory.pos, '보복운전 금고 이상(법조 확인)');
        out.notes.push({ tag: '보복운전 처벌법조', label: '판결문 확인', text: '보복운전은 특가법 제5조의9(보복범죄) 또는 형법 제258조의2·제261조로 처벌됩니다. 특가법 제5조의9 위반이면 여객법 제24조 제3항 제1호의 2년 결격 대상이고, 형법 제258조의2·제261조 단독이면 특강법 제2조 열거죄가 아니어서 2년 결격이 아닙니다. 판결문 「법령의 적용」으로 확인해 주십시오.' });
      } else {
        mk('retaliatory_suspend', hits.retaliatory.pos, '보복운전 면허정지', { _months: disp.months || 0 });
        if (disp.kind === 'cancel') {
          out.checks.push({ tag: '취소 사유', label: '보복운전 취소', text: '보복운전은 도로교통법 제93조 제1항 제10호의2에 따른 정지 처분 사유입니다. 취소 처분이 있었다면 음주·무면허 등 다른 사유가 함께 있었는지 운전경력증명서로 확인하십시오.' });
        }
      }
    }

    /* --- ③ 난폭운전·공동위험 --- */
    if (hits.reckless) {
      if (hasSentence) {
        mk('other_felony', hits.reckless.pos, '난폭운전 금고 이상(법조 확인)');
      } else if (disp.kind === 'suspend') {
        out.notes.push({ tag: '난폭운전', label: '정지 처분', text: '난폭운전·공동위험행위는 취소 처분(도로교통법 제93조 제1항 제5호·제5호의2) 사유입니다. 정지 처분만 받았다면 여객법 제24조 제3항 제4호 나목(취소 3년)에는 해당하지 않습니다. 취소 여부를 운전경력증명서로 확인하십시오.' });
      } else {
        mk('reckless_cancel', hits.reckless.pos, '난폭운전·공동위험 면허취소');
      }
    }

    /* --- ④ 무면허·정지 중 운전 --- */
    if (hits.unlicensed) {
      mk('unlicensed_drive', hits.unlicensed.pos, '무면허·정지 중 운전');
      if (!hasSentence && sent.type !== 'fine') {
        out.checks.push({ tag: '형 확정 확인', label: '무면허 운전 형', text: '무면허·정지 중 운전은 벌금형 이상이 확정되어야 5년 결격입니다(여객법 제24조 제3항 제3호 나목). 형의 종류와 확정일을 확인해 주십시오.' });
      }
    }

    /* --- ⑤ 음주운전 --- */
    if (hits.drunk) {
      var forceCancel = /측정\s*거부/.test(t);
      if (disp.kind === 'suspend') {
        mk('drunken_suspend', hits.drunk.pos, '음주운전 면허정지', { _months: disp.months || 0 });
        if (forceCancel) {
          out.checks.push({ tag: '처분 확인', label: '음주측정거부', text: '음주측정 요구 불응은 원칙적으로 면허 취소(도로교통법 제93조 제1항 제3호의2) 사유입니다. 실제 처분이 정지였다면 처분서·운전경력증명서로 확인해 주십시오. 정지로 판정한 경우 결격은 처분일부터 3년입니다.' });
        }
      } else {
        mk('drunken_cancel', hits.drunk.pos, '음주운전 면허취소');
        if (forceCancel && !disp.kind) {
          out.notes.push({ tag: '음주측정거부', label: '취소 사유', text: '음주측정 요구 불응은 도로교통법 제93조 제1항 제3호의2에 따른 면허 취소 사유입니다. 정지가 아니라 취소 처분인지 확인해 주십시오.' });
        }
        if (hasSentence) {
          out.notes.push({ tag: '음주운전 형', label: '특강법 아님', text: '음주운전으로 금고 이상의 형이 확정되어도 음주운전죄는 특정강력범죄법 제2조·특가법 열거죄가 아니어서 2년 결격은 적용되지 않습니다. 실제 결격은 면허취소일 기준 5년(음주정지라면 처분일 기준 3년)입니다.' });
        }
        if (!disp.kind && hasSentence) {
          out.checks.push({ tag: '면허취소일 확인', label: '음주운전 처분', text: '형 확정만으로는 결격기간이 정해지지 않습니다. 운전경력증명서로 음주운전 면허취소일을 확인해 주십시오.' });
        }
      }
    }

    /* --- ⑥ 약물운전 --- */
    if (hits.drug_drive) {
      mk('drug_drive_cancel', hits.drug_drive.pos, '약물운전 면허취소');
    }

    /* --- ⑦ 성범죄 --- */
    if (hits.sexual) {
      var scope = /(아청법|아동|청소년|미성년)/.test(t) ? 'child' : 'adult';
      var strongFlag = /(흉기|합동|치상|치사|상해|2\s*회|두\s*번|재범|살인)/.test(t);
      var sexWord = /(강간|강제추행|성추행|성폭행|준강간|유사강간|성착취|몰카)/.exec(t);
      var sc = mk('sexual_offense', hits.sexual.pos, (scope === 'child' ? '아청법 ' : '성폭력 ') + (sexWord ? sexWord[1] : '성범죄'), { scope: scope, strongFlag: strongFlag });
      if (sc) {
        out.conditionals.push({ key: sc._k, text: '특강법 제2조 해당 시 결격 2년 필요' });
        if (strongFlag) out.notes.push({ tag: '특강법 제2조', label: '가중요건 감지', text: '흉기 휴대·2인 이상 합동, 강간 등 상해·치상, 성범죄 2회 이상 실형 후 재범은 특정강력범죄(특강법 제2조 제1항 제3호·제4호)에 해당하여 버스·화물도 2년 결격입니다. 이 요건이 아니면 버스·화물은 결격이 아니고 택시만 20년입니다.' });
      }
    }

    /* --- ⑧ 마약류 --- */
    if (hits.drug && !hits.drug_drive) {
      mk('drug', hits.drug.pos, '마약류 범죄');
    }

    /* --- ⑧-2 범죄단체 가입·활동 — 형법 제114조 vs 폭력행위처벌법 제4조 --- */
    /* 폭력행위처벌법(=폭처법) 제4조만 특강법 제2조 제1항 제6호의 특정강력범죄다.
       형법 제114조·사기·범죄수익은닉법은 열거죄가 아니므로 결격이 아니다.
       「폭력행위등처벌에관한법률위반(범죄단체가입등)」처럼 조문 없이 죄명만 적힌 판결문도 제4조로 읽는다. */
    var vioLaw = /(폭력\s*행위\s*등\s*처벌|폭력행위등처벌|폭력행위처벌법|폭처법)/.test(t);
    var vio4 = vioLaw && (/제?\s*4\s*조/.test(t) || /범죄\s*단체|단체\s*등?의?\s*(?:구성|가입|활동)/.test(t));
    var careOrg = !!(hits.crime_org || vio4);
    if (careOrg) {
      var arts = [];
      if (vio4) arts.push('폭력행위처벌법 제4조');
      if (/114\s*조/.test(t)) arts.push('형법 제114조(범죄단체가입·활동)');
      if (/제\s*347\s*조|347\s*제|347\s*조/.test(t) || /사기/.test(t)) arts.push('형법 제347조(사기)');
      if (/제\s*30\s*조|형법\s*제?\s*30\s*조/.test(t)) arts.push('형법 제30조(공범)');
      if (/범죄수익\s*은닉/.test(t)) arts.push('범죄수익은닉법');
      mk(vio4 ? 'crime_org_violent_4' : 'crime_org_114',
        hits.crime_org ? hits.crime_org.pos : 0,
        vio4 ? '폭처법 제4조 범죄단체 구성·활동' : '범죄단체가입·활동(형법 제114조)',
        { articles: arts.join(' · ') });
      if (vio4 && !hits.crime_org) {
        out.notes.push({ tag: '폭처법 제4조', label: '특강법 제2조 제1항 제6호', text: '폭력행위 등 처벌에 관한 법률 제4조(단체 등의 구성·활동)는 특정강력범죄법 제2조 제1항 제6호의 특정강력범죄입니다. 이 경우만 여객법 제24조 제3항 제1호의 2년 결격이 적용됩니다.' });
      }
    }
    if (out.forfeit && !sent.fine) {
      out.notes.push({ tag: '추징', label: '벌금 아님', text: '추징(추징금)은 벌금형이 아니므로 결격사유 판단(형량·벌금)에는 영향이 없습니다.' });
    }

    /* --- ⑨ 특정강력·특가법 --- */
    if (hits.strong) {
      var otherViolent = /(살인|강도|약취|유인|방화|조직폭력|상습)/.test(t) || (!careOrg && /폭력행위/.test(t));
      var generic = /(특가법|특강법|특정강력)/.test(t);
      if (otherViolent || (generic && !hits.sexual && !hits.hit_run && !hits.retaliatory && !hits.reckless)) {
        mk('strong_felony', hits.strong.pos, '특정강력·특가법 범죄');
      }
    }

    /* --- ⑩ 재산범죄 (범죄단체 단일죄명의 사기는 그 사건에 병합해 표시한다) --- */
    if (hits.property && sent.type === 'fine') {
      var habitual = /상습/.test(t);
      out.notes.push({
        tag: habitual ? '상습절도 벌금형' : '재산범죄 벌금형',
        label: habitual ? '금고 미만 — 결격 아님' : '단순 절도·사기 벌금형',
        text: habitual
          ? '상습절도(형법 제332조 — 제329조부터 제331조까지의 상습범)는 여객법 제24조 제3항 제1호 라목에 열거되어 있지만, 「금고 이상의 실형」이나 「집행유예」일 때만 결격입니다. 벌금형이면 버스·택시 모두 결격이 아니고, 화물법 제9조에도 해당하지 않습니다.'
          : '단순 절도(형법 제329조)·사기 등 재산범죄의 벌금형은 금고 이상의 형이 아니어서 여객법 제24조 제3항 제1호 라목(형법 제332조 상습절도·제341조·제363조의 금고 이상)과 화물법 제9조 어디에도 해당하지 않습니다. 버스·택시·화물 모두 응시할 수 있습니다. 다만 택배서비스사업 운전업무는 화물법 제9조의2로 따로 제한될 수 있습니다.'
      });
    }

    if (hits.property && !hits.strong && !(careOrg && /사기|347/.test(hits.property.word))) {
      mk('other_felony', hits.property.pos, '재산범죄(절도·사기 등)');
      if (out.parcel || /택배/.test(t)) {
        out.notes.push({ tag: '택배 운전업무', label: '화물법 제9조의2', text: '택배서비스사업의 운전업무는 자격과 별개로 제한됩니다. 절도·사기 등 재산범죄 전력이 있으면 화물법 제9조의2에 따라 최대 20년 종사할 수 없습니다.' });
      }
    }

    /* --- ⑪ 자격취소 --- */
    if (hits.qual_cancel) {
      mk('qual_cancel', hits.qual_cancel.pos, '운전자격 취소');
    }

    /* --- ⑫ 대형사고 --- */
    if (hits.mass) {
      mk('mass_casualty', hits.mass.pos, '대형 사고 면허취소');
    }

    if (!cases.length && !out.licenseStatus && (disp.kind || hasSentence || sent.type === 'fine')) {
      out.checks.push({ tag: '사유 불명', label: '사유 확인', text: '처분·형량은 읽었지만 사유(죄명)를 확인하지 못했습니다. 음주운전·무면허·뺑소니·성범죄 등 사유를 함께 적어 주십시오.' });
    }
    if (!cases.length && !out.licenseStatus && !disp.kind && !sent.type) {
      out.unmatched.push('사유를 인식하지 못했습니다.');
      out.checks.push({ tag: '입력 확인', label: '사유 미인식', text: '입력한 문장에서 사유·처분·날짜를 찾지 못했습니다. 예: 「음주운전 면허취소 2021.9.10」처럼 사유와 처분, 날짜를 함께 적어 주십시오.' });
    }

    /* --- 날짜 배치 --- */
    var dates = findDates(t, +String(today).slice(0, 4));
    /* 두 자리 연도 「25년 1월」은 날짜로 읽었다는 것을 알려 준다 */
    var twoDigit = dates.filter(function (d) { return /^\d{2}\s*년\s*\d{1,2}\s*월/.test(d.raw); })[0];
    if (twoDigit) {
      out.notes.push({
        tag: '날짜 해석', label: '두 자리 연도',
        text: '「' + twoDigit.raw + '」을(를) ' + dot(twoDigit.iso) + ' 날짜로 읽었습니다. 형기(예: 징역 ' + twoDigit.raw.replace(/\s*년\s*/, '년 ').replace(/\s*월$/, '개월') + ')를 뜻했다면 「징역」처럼 형기 낱말을 함께 적어 주십시오.'
      });
    }
    dates.forEach(function (d) { d.role = dateRole(t, d.idx, d.raw.length); });
    out.dates = dates.map(function (d) { return { iso: d.iso, raw: d.raw, role: d.role, ym: !!d.ym }; });
    /* 「시험일·응시일·오늘 날짜」로 읽힌 날짜는 시험 예정일이다 — 범죄·처분 날짜로 쓰지 않는다
       (月까지만 적힌 날짜는 시험일로 쓰지 않는다 — 결격기간 계산은 하루 단위로 해야 한다) */
    out.examDate = '';
    dates.forEach(function (d) { if (d.role === 'exam' && !d.ym && !out.examDate) out.examDate = d.iso; });

    dates.forEach(function (d) {
      if (!cases.length) return;
      if (d.role === 'exam') return;
      var best = null, bd = Infinity;
      cases.forEach(function (c) {
        var dist = Math.abs((c._pos || 0) - d.idx);
        if (dist < bd) { bd = dist; best = c; }
      });
      if (best) placeDate(best, d);
    });

    function placeDate(c, d) {
      var tp = TSV.TYPE[c.type] || {};
      if (d.role === 'exam') return;
      var ym = !!d.ym;
      if (tp.sentence) {
        if (d.role === 'end') { if (!c.endDate) c.endDate = d.iso; return; }
        if (d.role === 'conf') { if (!c.confDate) c.confDate = d.iso; return; }
        /* 월까지만 적힌 날짜는 확정일·출소일로 단정하지 않는다
           (「아청법 강간 12년 6월」의 「12년 6월」을 2012년 6월로 잘못 잡는 것 방지) */
        if (ym) return;
        /* 형사 사건에는 «면허취소일»이 없다 — 취소·정지·사건·무표시 날짜는
           형 확정일로 본다. (「2021.6.17 절도 오십만원」을 취소일·집행종료일로
           잡아 실형처럼 보이던 오판의 원인) */
        if (!c.confDate) c.confDate = d.iso; else if (!c.endDate) c.endDate = d.iso;
        return;
      }
      if (tp.conv && d.role === 'conf') {
        /* 월까지만 적힌 확정일이면 면허취소일 구간으로 보아 보수적으로 계산한다 */
        if (ym) { if (!c.date) c.date = d.iso; return; }
        if (!c.convDate) c.convDate = d.iso; else if (!c.date) c.date = d.iso;
        return;
      }
      if (!c.date) c.date = d.iso;
    }

    return out;
  }

  /* ----------------------------------------------------------------
     사건 확정 — 덮어쓰기(override)·삭제 반영
     ---------------------------------------------------------------- */
  function resolve(parsed, opt) {
    opt = opt || {};
    var ov = opt.ov || {}, removed = opt.removed || {};
    var industry = (opt.industry && opt.industry !== 'all') ? opt.industry : (parsed.industry || 'bus');
    var today = opt.today || parsed.today || U.todayISO();
    var cases = [];

    (parsed.cases || []).forEach(function (c) {
      if (removed[c._k]) return;
      var o = {};
      for (var k in c) if (k !== '_pos' && c.hasOwnProperty(k)) o[k] = c[k];
      if (o.type === 'qual_cancel') o.qualType = o.qualType || industry;

      Object.keys(ov).forEach(function (key) {
        var i = key.indexOf(':');
        if (i < 0) return;
        if (key.slice(0, i) !== c._k) return;
        var f = key.slice(i + 1), v = ov[key];
        if (v === '' || v === null || v === undefined) return;
        if (f === 'type') {
          o.type = v;
          var tp = TSV.TYPE[v];
          if (tp && tp.sentence) { o.sentence = o.sentence || 'prison'; o.probYears = o.probYears || 2; }
        } else if (f === 'sentence') {
          o.sentence = v;
          if (v === 'probation') o.probYears = o.probYears || 2;
        } else if (f === 'strongFlag') {
          o.strongFlag = (v === true || v === 'true');
        } else if (f === 'scope') {
          o.scope = v;
        } else {
          o[f] = v;
        }
      });

      if (o.type === 'retaliatory_suspend' && U.parseISO(o.date) && o._months) {
        o.endDate = U.iso(addMonths(U.parseISO(o.date), o._months));
      }
      if (o.type === 'qual_cancel' && o.qualType === 'bus' && industry === 'truck') o.qualType = 'truck';
      cases.push(o);
    });

    /* 누락된 핵심 사실 */
    var missing = [];
    var optionalConv = [];
    cases.forEach(function (c) {
      var tp = TSV.TYPE[c.type];
      if (!tp) return;
      if (tp.sentence) {
        var isProb = c.sentence === 'probation';
        var field = isProb ? 'confDate' : 'endDate';
        /* 형기는 파서가 읽은 값을 사건에 옮겨 둔다 — 출소일 추정에 쓴다 */
        if (!isProb && !TSV.termMonths(c) && parsed.sentence && parsed.sentence.type === 'prison') {
          var mo0 = (parsed.sentence.prisonY || 0) * 12 + (parsed.sentence.prisonM || 0);
          if (mo0) c.termMonths = mo0;
        }
        if (!hasDate(c[field])) {
          var anchor = isProb ? null : TSV.prisonAnchor(c);
          var N = isProb ? 0 : TSV.yearsForCase(c, industry);
          var settled = false;
          if (!isProb) {
            if (!N) settled = true;                        // 이 업종·사유로는 결격이 아님 → 날짜가 판정을 바꾸지 않는다
            else if (anchor && anchor.est) {
              var hiEnd = U.iso(U.addYears(U.parseISO(anchor.hi), N));
              var loEnd = U.iso(U.addYears(U.parseISO(anchor.lo), N));
              settled = (hiEnd <= today) || (loEnd > today);
            }
          }
          if (settled) {
            optionalConv.push({
              key: c._k + ':' + field, field: field, caseKey: c._k,
              caseLabel: c._label || tp.short, fieldLabel: '출소일',
              years: N, type: 'date', value: '', optional: true,
              suggest: (anchor && anchor.est) ? anchor.hi : '',
              why: (anchor && anchor.est)
                ? '형 확정일 ' + U.iso(U.parseISO(anchor.lo)) + ' + 형기로 출소일을 ' + U.iso(U.parseISO(anchor.hi)) + '(으)로 추정했습니다. 출소일을 넣으면 계산이 더 정확해지고, 비워 두어도 위 판정은 그대로입니다.'
                : '이 사유는 해당 업종의 자격 결격사유가 아니어서 출소일을 몰라도 판정이 바뀌지 않습니다. 안내문에 형기를 적기 위해 확인해 두면 좋습니다.'
            });
            return;
          }
          var m = {
            key: c._k + ':' + field, field: field, caseKey: c._k,
            caseLabel: c._label || tp.short,
            fieldLabel: isProb ? '형 확정일' : '출소일',
            years: isProb ? (c.probYears || 2) : 2,
            why: isProb
              ? '집행유예는 형이 확정된 날부터 유예기간이 흐릅니다. 판결문의 형 확정일을 입력해 주십시오.'
              : '실형은 집행이 끝나거나 면제된 날부터 결격기간이 흐릅니다. 출소증명원·형집행종료확인서의 날짜를 입력해 주십시오.',
            type: 'date', value: ''
          };
          if (!isProb && anchor && anchor.est) {
            m.suggest = anchor.hi;
            m.suggestLabel = '형 확정일 + 형기 추정';
          }
          missing.push(m);
        }
      } else if (!hasDate(c.date)) {
        /* 형 확정일만 있고 확정일 자체가 이미 시험일 기준 5년을 넘겼으면
           결격기간이 지난 것으로 판정하고, 면허취소일 입력은 선택 사항으로 내린다. */
        var co = TSV.convOnlyInfo(c, today);
        if (co) {
          optionalConv.push({
            key: c._k + ':date', field: 'date', caseKey: c._k,
            caseLabel: c._label || tp.short,
            fieldLabel: '면허취소일',
            years: co.years, type: 'date', value: '', optional: true,
            threshold: co.threshold,
            thresholdLabel: '면허취소일이 ' + dot(co.threshold) + ' 이전이면 ' + co.years + '년이 지나 응시할 수 있습니다.',
            why: '운전경력증명서에 면허취소일이 적혀 있으면 넣어 주세요. 보통 형 확정일보다 앞서므로 판정은 이미 「시험응시 가능」입니다.'
          });
          return;
        }
        var yrs = YEARS_BY_TYPE[c.type];
        if (c.type === 'qual_cancel') yrs = (industry === 'truck' ? 2 : 1);
        if (typeof yrs !== 'number') yrs = 0;
        var mm = {
          key: c._k + ':date', field: 'date', caseKey: c._k,
          caseLabel: c._label || tp.short,
          fieldLabel: tp.dateLabel || '처분일',
          years: yrs, type: 'date', value: '',
          why: whyForDate(c.type, tp)
        };
        if (c.type === 'drunken_cancel' && c.convDate && yrs) {
          var stype = parsed.sentence && parsed.sentence.type;
          if (stype === 'probation' || stype === 'prison') {
            var probEnd = U.iso(U.addYears(U.parseISO(c.convDate), stype === 'probation' ? (c.probYears || 2) : 2));
            mm.why = '형 확정일 ' + dot(c.convDate) + ' 기준 집행유예 기간은 ' + dot(probEnd) + '에 끝났습니다. 다만 음주운전 결격은 형 확정일이 아니라 면허취소일 기준 5년이므로, 운전경력증명서상 면허취소일을 확인해야 최종 판정됩니다.';
          } else {
            mm.why = '형 확정일 ' + dot(c.convDate) + '만 확인되고 면허취소일은 입력되지 않았습니다. 음주운전 결격은 형 확정일이 아니라 운전경력증명서상 면허취소일 기준 5년입니다.';
          }
        }
        missing.push(mm);
      }
    });

    missing.forEach(function (m) {
      if (!m.years) return;
      var th = U.iso(U.addYears(U.parseISO(today), -m.years));
      m.threshold = th;
      m.thresholdLabel = m.fieldLabel + '이 ' + dot(th) + ' 이전이면 결격 ' + m.years + '년이 지나 응시할 수 있습니다.';
    });

    /* 형 확정일만 있고 면허취소일이 없는데, 확정일 자체가 이미 시험일 기준 5년을 넘긴 경우
       → 결격기간 경과로 판정하고, 늦춰진 예외만 단서로 남긴다. */
    var extraNotes = [];
    cases.forEach(function (c) {
      if (c.type !== 'drunken_cancel' && c.type !== 'drug_drive_cancel') return;
      if (hasDate(c.date) || !U.parseISO(c.convDate)) return;
      var co2 = TSV.convOnlyInfo(c, today);
      if (!co2) return;
      extraNotes.push({
        tag: '면허취소일 확인', label: '형 확정일 기준 ' + co2.years + '년 경과',
        text: '형 확정일(' + dot(co2.convDate) + ') 기준 이미 ' + co2.years + '년이 지났습니다. ' +
          '(단, 행정심판·집행정지 등으로 면허취소일이 ' + dot(co2.deadline) + ' 이후로 늦춰진 예외만 운전경력증명서로 확인하세요)'
      });
    });

    /* 처분 종류가 불명확한 음주 사건 — 선택 보완 */
    cases.forEach(function (c) {
      if (c.type === 'drunken_cancel' && c._unknownDisp) {
        missing.push({
          key: c._k + ':type', field: 'type', caseType: 'select', caseKey: c._k,
          caseLabel: c._label, fieldLabel: '처분 종류', years: 0, type: 'select',
          options: [['drunken_cancel', '면허취소(5년)'], ['drunken_suspend', '면허정지(3년)']],
          why: '음주운전은 취소면 5년, 정지면 3년입니다. 처분 종류에 따라 결격기간이 달라집니다.'
        });
      }
      if (TSV.TYPE[c.type] && TSV.TYPE[c.type].scope && c.strongFlag === undefined) {
        c.strongFlag = false;
      }
    });

    /* 특강법 해당 여부 — 성범죄는 직접 켜고 끌 수 있게 */
    cases.forEach(function (c) {
      if (c.type === 'sexual_offense') {
        var on = !!c.strongFlag;
        missing.push({
          key: c._k + ':strongFlag', field: 'strongFlag', caseType: 'toggle', caseKey: c._k,
          caseLabel: c._label, fieldLabel: '특정강력범죄 해당', type: 'toggle', years: 0,
          checked: on,
          why: on
            ? '특강법 제2조 제1항 제3호·제4호(흉기·2인 이상 합동, 강간 등 상해·치상, 성범죄 2회 이상 실형 후 재범)에 해당한다고 보고 판정했습니다. 해당하지 않으면 스위치를 끄면 버스·화물은 결격이 아닙니다.'
            : '아청법 강간·강제추행 단독은 특강법 제2조 제1항 열거죄가 아니어서 버스·화물은 결격이 아니고 택시만 20년입니다. 흉기·합동·상해·치상·재범이면 켜 주십시오(버스·화물도 2년).'
        });
      }
    });

    /* 사실관계 요약 */
    var facts = [];
    facts.push({ k: '업종', v: indLabel(industry) });
    cases.forEach(function (c) {
      var tp = TSV.TYPE[c.type] || {};
      facts.push({ k: '사유', v: (c._label || tp.short || '처분') });
      if (tp.sentence) {
        /* 형 종류를 읽지 못했으면 「실형」이라고 단정하지 않는다
           (죄명만 적힌 입력에서 형사 전력이 모두 실형처럼 보이던 문제) */
        var sentType = parsed.sentence && parsed.sentence.type;
        var sentVal;
        if (c.sentence === 'probation') sentVal = '집행유예 ' + (c.probYears || 2) + '년';
        else if (sentType === 'prison') sentVal = '실형' + (parsed.sentence.prisonY ? ' (징역 ' + parsed.sentence.prisonY + '년' + (parsed.sentence.prisonM ? ' ' + parsed.sentence.prisonM + '개월' : '') + ')' : '');
        else if (sentType === 'fine') sentVal = '벌금형(금고 미만)';
        else sentVal = '형량 미확인';
        facts.push({ k: '형', v: sentVal });
        if (c.articles) facts.push({ k: '적용 법조', v: c.articles });
        facts.push({ k: '형 확정일', v: c.confDate ? dateText(c.confDate) : '미확인', miss: !c.confDate });
        if (c.sentence !== 'probation' && !tp.noDisqual && sentType === 'prison') {
          var an = TSV.prisonAnchor(c);
          facts.push({
            k: '집행종료일',
            v: c.endDate ? dot(c.endDate) : (an && an.est ? '추정 ' + dot(an.hi) : '미확인'),
            miss: !c.endDate && !(an && an.est)
          });
        }
        if (c.employmentBanYears) facts.push({ k: '취업제한명령', v: c.employmentBanYears + '년 (아청법 제56조)' });
      } else {
        var cv = TSV.convOnlyInfo(c, today);
        facts.push({
          k: tp.dateLabel || '처분일',
          v: c.date ? dateText(c.date) : (cv ? '미확인 · 형 확정일 기준 ' + cv.years + '년 경과' : '미확인'),
          miss: !c.date && !cv
        });
        if (c.convDate) facts.push({ k: '형 확정일', v: dot(c.convDate) });
      }
    });
    if (parsed.licenseStatus) {
      facts.push({
        k: '현재 면허',
        v: parsed.licenseStatus === 'none' ? '없음(미보유)'
          : (parsed.licenseStatus === 'suspended' ? '정지 중' : '취소 상태')
      });
    }
    if (parsed.disp && parsed.disp.months) facts.push({ k: '정지기간', v: parsed.disp.months + '개월' });
    if (parsed.sentence && parsed.sentence.fine) facts.push({ k: '벌금', v: fineLabel(parsed.sentence.fine).replace(/^벌금\s*/, '') });
    if (parsed.forfeit) facts.push({ k: '추징', v: '있음 — 벌금 아님(결격 영향 없음)' });

    /* 보완 입력으로 해소된 확인 항목은 내린다 */
    var checks = (parsed.checks || []).filter(function (c) {
      if (c.tag === '사유 불명') return cases.length === 0;
      if (c.tag === '면허취소일 확인') {
        return cases.some(function (x) {
          return (x.type === 'drunken_cancel' || x.type === 'drug_drive_cancel')
            && !hasDate(x.date) && !TSV.convOnlyInfo(x, today);
        });
      }
      if (c.tag === '형 확정 확인') {
        return cases.some(function (x) { return x.type === 'unlicensed_drive' && !hasDate(x.date); });
      }
      return true;
    });

    return {
      cases: cases, missing: missing, optional: optionalConv, facts: facts,
      keywords: parsed.keywords || [], notes: (parsed.notes || []).concat(extraNotes),
      checks: checks, conditionals: parsed.conditionals || [],
      unmatched: parsed.unmatched || [], dates: parsed.dates || [],
      industry: parsed.industry, industryWord: parsed.industryWord,
      parcel: parsed.parcel, licenseStatus: parsed.licenseStatus,
      sentence: parsed.sentence, disp: parsed.disp, empty: parsed.empty
    };
  }

  function whyForDate(type, tp) {
    switch (type) {
      case 'drunken_cancel':
        return '음주운전 결격은 형 확정일이 아니라 운전경력증명서상 면허취소일부터 5년입니다.';
      case 'drug_drive_cancel':
        return '약물운전 결격은 면허취소일부터 5년입니다.';
      case 'drunken_suspend':
        return '음주로 인한 정지처분은 정지 시작일(처분일)부터 3년 결격입니다.';
      case 'unlicensed_drive':
        return '무면허·정지 중 운전은 벌금형 이상이 확정된 날부터 5년입니다.';
      case 'reckless_cancel':
        return '난폭운전·공동위험행위로 인한 취소는 취소일부터 3년입니다.';
      case 'hit_and_run':
        return '사고 후 미조치로 인한 취소는 결격사유가 아니지만, 취소 여부와 날짜를 확인해야 다른 사유가 드러납니다.';
      case 'retaliatory_suspend':
        return '보복운전 정지처분은 결격사유가 아닙니다. 정지처분일과 종료일을 확인해 두면 안내문에 정확히 쓸 수 있습니다.';
      default:
        return (tp && tp.dateLabel ? tp.dateLabel : '처분일') + '을 입력하면 결격기간을 계산합니다.';
    }
  }

  /* ----------------------------------------------------------------
     판정 머리글 — "시험응시 결격 · 결격 5년 필요"
     ---------------------------------------------------------------- */
  function headline(res, r0) {
    r0 = r0 || {};
    var o = { state: 'chk', badge: '', main: '', basis: '', from: '', fromLabel: '' };

    if (res.verdict === 'available') {
      o.state = 'ok';
      o.badge = '시험응시 가능';
      o.main = '시험응시 가능';
      var exs = res.expiredBlocks || [];
      var ex = exs.filter(function (x) { return !!x.hlBasis; })[0] || exs[0];
      var cl = (res.clears || []).filter(function (x) { return x.m === 3; })[0];
      o.basis = ex
        ? (ex.hlBasis || ('결격 ' + (ex.years ? ex.years + '년' : '기간') + ' 경과 — ' + (ex.label || '') + ' ' + dot(ex.release) + ' 만료'))
        : (cl ? ((cl.label || '해당 사유') + ' — ' + (cl.tag || '결격 아님')) : '결격사유에 해당하는 항목이 없습니다.');
      return o;
    }

    if (res.verdict === 'unavailable') {
      o.state = 'out';
      var act = (res.activeBlocks || []).slice();
      var dated = act.filter(function (x) { return !!x.release; });
      dated.sort(function (a, b) { return a.release < b.release ? 1 : -1; });
      var undated = act.filter(function (x) { return !x.release; })[0];
      var licNo = act.filter(function (x) { return x.license === 'none'; })[0];
      var b = dated[0] || null;
      var suspCheck = (res.checks || []).filter(function (c) { return /정지 종료일|면허 정지/.test((c.tag || '') + (c.label || '')); })[0];
      var need = '';
      if (licNo) {
        need = '운전면허 없음' + (b ? ' · 결격기간 중' : '');
      } else if (suspCheck && (!b || b.release > res.examDate)) {
        need = '면허정지 기간 중';
      } else if (undated) {
        need = /정지/.test(undated.label || '') ? '면허정지 기간 중' : '면허 재취득 필요';
      } else if (b && b.years) {
        need = '결격 ' + b.years + '년 필요';
      } else if (b) {
        need = /정지/.test(b.label || '') ? '면허정지 기간 중' : '결격기간 중';
      }
      o.main = '시험응시 결격' + (need ? ' · ' + need : '');
      o.badge = o.main;
      if (licNo) {
        if (b && res.possibleFrom) {
          o.from = res.possibleFrom;
          o.fromLabel = '<b>' + dot(res.possibleFrom) + '</b>부터 응시 가능 (운전면허 취득·운전경력 충족 후)';
        } else {
          o.fromLabel = '운전면허 취득·운전경력 요건 충족 후 응시 가능';
        }
      } else if (suspCheck && need === '면허정지 기간 중') {
        o.fromLabel = '정지가 끝난 뒤 응시 가능 (정지 종료일 확인 필요)';
      } else if (undated) {
        o.fromLabel = '면허 정지·취소가 끝난 뒤 응시 가능';
      } else if (res.possibleFrom) {
        o.from = res.possibleFrom;
        o.fromLabel = res.possibleFromLo
          ? '<b>' + dot(res.possibleFromLo) + ' ~ ' + dot(res.possibleFrom) + '</b> 이후 응시 가능 (취소·처분 일자 미상)'
          : '<b>' + dot(res.possibleFrom) + '</b>부터 응시 가능';
      }
      o.basis = b ? ('근거 ' + (b.tag || '') + (b.basis ? ' · ' + b.basis : '')) : (undated ? undated.tag : '');
      if (licNo && !b) o.basis = '근거 ' + ((undated && undated.tag) || '') + ' · 현재 운전면허 미보유';
      return o;
    }

    var miss = (r0.missing || []).filter(function (m) { return m.years; })[0];
    var cond = (r0.conditionals || [])[0];
    if (miss) o.main = '확인 필요 (' + miss.fieldLabel + ' 기준 ' + miss.years + '년)';
    else if (cond) o.main = '조건부 (' + cond.text + ')';
    else {
      var c0 = (res.checks || [])[0];
      o.main = '확인 필요' + (c0 && c0.tag ? ' (' + c0.tag + ')' : '');
    }
    o.badge = o.main;
    if (miss) {
      o.basis = miss.caseLabel + '의 ' + miss.fieldLabel + '이 입력되지 않았습니다.' + (cond ? ' — ' + cond.text : '');
      if (miss.suggest && miss.years) {
        var rel = U.iso(U.addYears(U.parseISO(miss.suggest), miss.years));
        o.from = rel;
        o.fromLabel = rel > res.examDate
          ? '<b>' + dot(rel) + '</b>부터 응시 가능 (추정 출소일 ' + dot(miss.suggest) + ' 기준)'
          : '추정 출소일 기준 결격기간은 지났습니다 (' + dot(rel) + ' 만료) — 출소일 확인 시 확정';
      } else if (miss.threshold) {
        o.from = miss.threshold;
        o.fromLabel = '<b>' + dot(miss.threshold) + '</b> 이전이면 응시 가능';
      } else if (res.possibleFrom) {
        o.from = res.possibleFrom;
        o.fromLabel = '<b>' + dot(res.possibleFrom) + '</b> 이후 응시 가능 (추정)';
      }
    } else {
      o.basis = ((res.checks || [])[0] || {}).text || '';
      if (res.possibleFrom) {
        o.from = res.possibleFrom;
        o.fromLabel = '<b>' + dot(res.possibleFrom) + '</b> 이후 응시 가능 (추정)';
      }
    }
    return o;
  }

  /* ----------------------------------------------------------------
     업종별 결격기간 이름 — 날짜 미확인 상태에서도 기간을 보여 준다
     ---------------------------------------------------------------- */
  function probeYears(cases, industry, examDate) {
    var ind = (industry === 'all' || !industry) ? 'bus' : industry;
    var probe = (cases || []).map(function (c) {
      var o = {};
      for (var k in c) if (c.hasOwnProperty(k)) o[k] = c[k];
      var tp = TSV.TYPE[o.type] || {};
      if (tp.sentence) {
        if (!o.confDate) o.confDate = examDate;
        if (o.sentence !== 'probation' && !o.endDate) o.endDate = examDate;
      } else if (!o.date) {
        o.date = examDate;
      }
      return o;
    });
    var res = TSV.evaluateAll({ industry: ind, examDate: examDate, cases: probe, license: { status: 'valid' } });
    var yrs = 0;
    (res.blocks || []).forEach(function (b) { if (b.years && b.years > yrs) yrs = b.years; });
    return yrs || 0;
  }

  root.TSVP = {
    EXAMPLES: EXAMPLES,
    parse: parse,
    resolve: resolve,
    headline: headline,
    probeYears: probeYears,
    util: { norm: norm, dot: dot, dateText: dateText, hasDate: hasDate, pad2: pad2, addMonths: addMonths, findDates: findDates, dateRole: dateRole, parseSentence: parseSentence, parseDisp: parseDisp, parseWon: parseWon, fineLabel: fineLabel, detectIndustry: detectIndustry, indLabel: indLabel }
  };

})(typeof globalThis !== 'undefined' ? globalThis : this);
