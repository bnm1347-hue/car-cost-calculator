/* 뭐타 — 순수 계산 엔진(ENGINE) (index.html 인라인 <script>에서 분리 · DOM 미사용 · 클래식 스크립트라 전역 함수·상수가 그대로 노출됨) */
/* ==================== ENGINE:START ==================== */
/* 순수 계산 로직. DOM을 건드리지 않아 단독으로 테스트할 수 있습니다. */

var TRIP_PRESETS = {
  busan_seoul:    {name:'부산 ↔ 서울',    km:400, toll:18600, ktx:54400, srt:52900, bus:43300, air:70000,
                   from:{name:'부산', lat:35.1796, lng:129.0756}, to:{name:'서울', lat:37.5665, lng:126.9780}},
  busan_daejeon:  {name:'부산 ↔ 대전',    km:260, toll:14500, ktx:28800, srt:20100, bus:21000, air:0,
                   from:{name:'부산', lat:35.1796, lng:129.0756}, to:{name:'대전', lat:36.3504, lng:127.3845}},
  seoul_gangneung:{name:'서울 ↔ 강릉',    km:240, toll:10700, ktx:27600, srt:0, bus:26800, air:0,
                   from:{name:'서울', lat:37.5665, lng:126.9780}, to:{name:'강릉', lat:37.7519, lng:128.8761}},
  seoul_gwangju:  {name:'서울 ↔ 광주',    km:320, toll:15200, ktx:42000, srt:40900, bus:31000, air:0,
                   from:{name:'서울', lat:37.5665, lng:126.9780}, to:{name:'광주', lat:35.1595, lng:126.8526}},
  custom:         {name:'직접 입력',      km:200, toll:0,     ktx:0,     srt:0,     bus:0,     air:0}
};

/* 좌석 등급 — 배율은 평균 근사치 (기본 일반 등급 = 1) */
var GRADES = {
  ktx: [{k:'normal', n:'일반실', mul:1}, {k:'plus', n:'우등실', mul:1.4}, {k:'special', n:'특실', mul:1.6}],
  srt: [{k:'normal', n:'일반실', mul:1}, {k:'special', n:'특실', mul:1.45}],
  bus: [{k:'normal', n:'일반', mul:1}, {k:'plus', n:'우등', mul:1.5}, {k:'special', n:'프리미엄', mul:1.8}],
  air: [{k:'normal', n:'이코노미', mul:1}, {k:'plus', n:'비즈니스', mul:2.8}, {k:'special', n:'퍼스트', mul:4.5}]
};

/* 일반 등급 요금 → 등급별 요금 (100원 단위 반올림) */
function gradeFares(mode, base) {
  var list = GRADES[mode] || GRADES.ktx, b = Math.max(0, toNum(base, 0)), out = {};
  for (var i = 0; i < list.length; i++) {
    out[list[i].k] = Math.round(b * list[i].mul / 100) * 100;
  }
  return out;
}

/* 승객 구성 — 할인 배율 (코레일·고속버스·항공 근사) */
var PAX_ROWS = {
  ktx: [{k:'adult', n:'어른', mul:1}, {k:'youth', n:'청소년', mul:0.8}, {k:'senior', n:'경로', mul:0.7}, {k:'child', n:'어린이', mul:0.5}],
  bus: [{k:'adult', n:'어른', mul:1}, {k:'youth', n:'청소년', mul:0.8}, {k:'senior', n:'경로', mul:0.8}, {k:'child', n:'어린이', mul:0.5}],
  air: [{k:'adult', n:'어른', mul:1}, {k:'child', n:'어린이', mul:0.75}]
};

/* 승객 구성 합계·가중 인원 (설정이 없으면 기존처럼 인원 수 그대로) */
function paxSum(mode, pax, people, weekend) {
  var rows = PAX_ROWS[mode] || PAX_ROWS.ktx, n = 0, w = 0, used = false;
  var src = pax && pax[mode];
  if (src) {
    for (var i = 0; i < rows.length; i++) {
      var c = Math.max(0, Math.round(toNum(src[rows[i].k], 0)));
      var mul = rows[i].mul;
      if (weekend && (mode === 'ktx' || mode === 'srt') && rows[i].k === 'senior') { mul = 1; }
      if (c > 0) { used = true; n += c; w += c * mul; }
    }
  }
  if (!used) { return { n: people, w: people, mix: false }; }
  return { n: n, w: w, mix: true };
}

/* 직선거리 → 도로거리 보정계수 (한국 간선도로 평균) */
var ROAD_FACTOR = 1.28;
/* 1종 승용 톨비 평균 — 서울→부산 400km 18,600원 수준 (km당 46원) */
var TOLL_PER_KM = 46.5;
/* 전기차 기본값 (근사치) — 전비 5.0km/kWh, 충전 350원/kWh, 급속 1회 25분·300km */
var EV_RANGE_KM = 300;
var EV_CHARGE_MIN = 25;

function toNum(v, d) {
  if (typeof v === 'number') { return isFinite(v) ? v : d; }
  if (v === null || v === undefined || v === '') { return d; }
  var n = parseFloat(String(v).replace(/[,\s원만억%]/g, ''));
  return isFinite(n) ? n : d;
}

function clampNum(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

function comma(n) {
  var s = String(Math.round(Math.abs(toNum(n, 0))));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/* 원 → "189만원" / "1,999만원" / "1.2억원" */
function manText(n) {
  var v = toNum(n, 0), a = Math.abs(v), sign = v < 0 ? '-' : '';
  if (a >= 100000000) {
    var eok = a / 100000000;
    return sign + (eok >= 10 ? Math.round(eok) : Math.round(eok * 10) / 10) + '억원';
  }
  if (a >= 10000) { return sign + comma(a / 10000) + '만원'; }
  return sign + comma(a) + '원';
}

/* 원 → 소수 한 자리 "55.5만원" */
function manText1(n) {
  var v = toNum(n, 0), a = Math.abs(v), sign = v < 0 ? '-' : '';
  if (a >= 100000000) { return manText(v); }
  if (a >= 10000) {
    var m = a / 10000;
    if (m >= 100) { return sign + comma(m) + '만원'; }
    var r = Math.round(m * 10) / 10;
    return sign + (Math.abs(r - Math.round(r)) < 0.05 ? String(Math.round(r)) : r.toFixed(1)) + '만원';
  }
  return sign + comma(a) + '원';
}

function timeText(min) {
  var m = Math.max(0, Math.round(toNum(min, 0)));
  var h = Math.floor(m / 60), r = m % 60;
  if (h <= 0) { return r + '분'; }
  return h + '시간' + (r > 0 ? ' ' + r + '분' : '');
}

/* 두 좌표 사이 대권(직선)거리 (km) */
function haversineKm(a, b) {
  if (!a || !b) { return 0; }
  var R = 6371, d = Math.PI / 180;
  var la1 = toNum(a.lat, 0) * d, la2 = toNum(b.lat, 0) * d;
  var dLat = la2 - la1, dLng = (toNum(b.lng, 0) - toNum(a.lng, 0)) * d;
  var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
          Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

/* 직선거리 → 예상 도로거리 (km, 5~1200) */
function roadKmFromStraight(km) {
  return clampNum(Math.round(toNum(km, 0) * ROAD_FACTOR), 5, 1200);
}

/* 거리로 요금 근사치 (지도 구간 · 직접 입력 공통) */
function tripFareEstimate(km) {
  var k = clampNum(toNum(km, 200), 5, 1200);
  return {
    toll: Math.round(k * TOLL_PER_KM / 100) * 100,
    ktx: Math.round((1000 + k * 140) / 100) * 100,
    srt: Math.round((1000 + k * 140) / 100) * 100,
    bus: Math.round((6000 + k * 75) / 100) * 100,
    air: k >= 300 ? Math.round((45000 + k * 60) / 1000) * 1000 : 0
  };
}

/* ==================== 근거리 / 장거리 판단 ==================== */
/* 편도 40km 이내이거나 차로 1시간 안에 닿으면 '근거리'(near), 그보다 멀면 '장거리'(far) */
var NEAR_KM = 40;
var NEAR_MIN = 60;
/* 시내 평균 속도 km/h — 택시·시내버스·지하철(표정속도) 근사 */
var LOCAL_SPEED = { taxi: 28, taxiOut: 45, taxiFar: 80, bus: 19, subway: 34 };
/* 택시 한 대 정원 */
var TAXI_SEATS = 4;

/* 거리만 있을 때 쓰는 내 차 기준 예상 주행 시간(분·편도) */
function driveMinOf(km) {
  return Math.round(Math.max(0, toNum(km, 0)) / 90 * 60 + 20);
}

/* 구간 판단 — 실측 주행시간(분)이 들어오면 그 값을 쓴다 */
function tripRange(km, driveMin) {
  var k = Math.max(0, toNum(km, 0));
  var m = toNum(driveMin, 0) > 0 ? toNum(driveMin, 0) : driveMinOf(k);
  return (k <= NEAR_KM || m <= NEAR_MIN) ? 'near' : 'far';
}

/* ==================== 목록 묶음 (단거리 / 중거리 / 장거리) ==================== */
/* 편도 거리로 나눈다 — 15km 이하는 시내 단거리, 100km 이상은 장거리, 그 사이는 중거리.
   단거리에서는 KTX·SRT·고속버스·항공을, 장거리에서는 시내버스·지하철을
   비교 목록 맨 아래에 접어 두고, 추천(최저가·최단)은 펼쳐 보이는 수단으로만 고른다. */
var BAND_SHORT_KM = 15;
var BAND_LONG_KM = 100;
var BAND_FOLD = {
  short: { ktx: 1, srt: 1, bus: 1, air: 1 },
  mid: {},
  long: { cbus: 1, sub: 1 }
};
var BAND_NAME = { short: '시내', mid: '중거리', long: '장거리' };
function tripBand(km) {
  var k = Math.max(0, toNum(km, 0));
  if (k <= BAND_SHORT_KM) { return 'short'; }
  if (k >= BAND_LONG_KM) { return 'long'; }
  return 'mid';
}

/* ==================== 택시 (중형) ==================== */
/* 2023년 조정 요금이 2026-12-01 현재 그대로 유지되고 있다.
   부산: 4,800원/2km · 132m당 100원 · 33초당 100원 · 심야 23~04시 20%(00~02시 30%)
   서울: 4,800원/1.6km · 131m당 100원 · 30초당 100원 · 심야 22~04시 20%(23~02시 40%) */
var TAXI_REGIONS = {
  busan: {name:'부산', base:4800, baseKm:2, unitM:132, unitWon:100, timeSec:33, timeWon:100,
          nightLow:0.2, nightHigh:0.3, nightFrom:'23~04시', nightPeak:'00~02시 30%'},
  seoul: {name:'서울', base:4800, baseKm:1.6, unitM:131, unitWon:100, timeSec:30, timeWon:100,
          nightLow:0.2, nightHigh:0.4, nightFrom:'22~04시', nightPeak:'23~02시 40%'}
};

/* 거리로 미터 요금 근사 — 기본요금 + 기본거리 초과분을 거리 단위로 올림한 뒤
   심야 할증(낮은 쪽 +20%)과 시외(시계외) 할증을 각각 얹는다. */
function taxiFare(km, regionKey, opts) {
  var r = TAXI_REGIONS[regionKey] || TAXI_REGIONS.busan;
  var k = Math.max(0, toNum(km, 0));
  var extra = Math.max(0, k - r.baseKm);
  var units = Math.ceil(extra * 1000 / r.unitM - 1e-9);
  var night = !!(opts && opts.night);
  var rate = night ? r.nightLow : 0;
  var outRate = Math.max(0, toNum(opts && opts.outRate, 0)) / 100;
  var meter = r.base + units * r.unitWon;
  var nightAdd = Math.round(meter * rate / 100) * 100;
  var outAdd = Math.round(meter * outRate / 100) * 100;
  return {
    fare: meter + nightAdd + outAdd,
    meter: meter, nightAdd: nightAdd, outAdd: outAdd,
    base: r.base, baseKm: r.baseKm, units: units, unitWon: r.unitWon,
    distCost: units * r.unitWon, rate: rate, night: night,
    outRate: outRate, name: r.name
  };
}

/* ==================== 택시 시계외(시외) 할증 ====================
   택시 사업구역은 시·군 단위다(여객자동차 운수사업법 시행규칙 제10조). 그래서 출발지와
   도착지의 시·군이 다르면 '시외 구간'으로 보고 미터기 요금에 시계외 할증을 얹는다.
   비율은 각 시·도 공고 기준 — 서울·경기 20%, 인천·부산·대전·울산·세종 30%, 대구·광주 35%.
   (서울시 안내: 서울 밖 모든 구간 +20% / 부산시 안내: 사업구역 밖 +30%) */
var TAXI_OUT_RATES = {서울:20, 경기:20, 인천:30, 부산:30, 대전:30, 울산:30, 세종:30, 대구:35, 광주:35};
var TAXI_OUT_RATE_DEFAULT = 30;
/* 시·도 이름 (긴 이름부터 맞춰 본다) */
var TAXI_SIDO_LIST = [
  ['서울', ['서울특별시', '서울시', '서울']],
  ['부산', ['부산광역시', '부산시', '부산']],
  ['대구', ['대구광역시', '대구시', '대구']],
  ['인천', ['인천광역시', '인천시', '인천']],
  ['광주', ['광주광역시', '광주시', '광주']],
  ['대전', ['대전광역시', '대전시', '대전']],
  ['울산', ['울산광역시', '울산시', '울산']],
  ['세종', ['세종특별자치시', '세종시', '세종']],
  ['경기', ['경기도', '경기']],
  ['강원', ['강원특별자치도', '강원도', '강원']],
  ['충북', ['충청북도', '충북']],
  ['충남', ['충청남도', '충남']],
  ['전북', ['전북특별자치도', '전라북도', '전북']],
  ['전남', ['전라남도', '전남']],
  ['경북', ['경상북도', '경북']],
  ['경남', ['경상남도', '경남']],
  ['제주', ['제주특별자치도', '제주도', '제주']]
];
/* 시·도 이름이 글자에 없어도 시·군만으로 알 수 있는 곳 — 수도권이라 할증률이 다르다 */
var TAXI_SIGUN_SIDO = {수원:'경기', 성남:'경기', 고양:'경기', 용인:'경기', 부천:'경기', 안산:'경기',
  안양:'경기', 남양주:'경기', 화성:'경기', 평택:'경기', 의정부:'경기', 시흥:'경기', 파주:'경기',
  광명:'경기', 김포:'경기', 군포:'경기', 이천:'경기', 양주:'경기', 오산:'경기', 구리:'경기',
  안성:'경기', 포천:'경기', 하남:'경기', 의왕:'경기', 여주:'경기', 동두천:'경기', 과천:'경기'};
/* 시·도 이름 뒤에 붙어도 그 시·도로 보는 말 — '부산광역시'·'경기도'·'부산역'·'김해공항' */
var TAXI_SIDO_TAIL = {'':1, '광역시':1, '특별시':1, '특별자치시':1, '특별자치도':1, '도':1,
                      '역':1, '공항':1, '국제공항':1, '터미널':1, '항':1};
/* 광역시·특별시는 구가 아니라 시 하나가 사업구역이다 (부산 사하구 ↔ 부산 해운대구 = 시내) */
var TAXI_SIDO_TAIL_END = ['역', '공항', '국제공항', '터미널', '항'];
var TAXI_METRO = {서울:1, 부산:1, 대구:1, 인천:1, 광주:1, 대전:1, 울산:1, 세종:1};

/* 장소 이름·주소에서 시·도와 시·군을 뽑는다 — {sido:'경남', sigun:'창원', label:'창원'} */
function taxiAreaOf(text) {
  var words = String(text || '').replace(/[,()\[\]{}·・\/\\|<>→~:;'"“”‘’]/g, ' ').split(/\s+/);
  var sido = '', sigun = '', i, j, n, w, nm, rest, hit;
  for (i = 0; i < words.length && !sido; i++) {
    w = words[i];
    if (!w) { continue; }
    for (j = 0; j < TAXI_SIDO_LIST.length && !sido; j++) {
      var names = TAXI_SIDO_LIST[j][1];
      for (n = 0; n < names.length; n++) {
        nm = names[n];
        if (w.indexOf(nm) !== 0) { continue; }
        rest = w.slice(nm.length);
        if (TAXI_SIDO_TAIL.hasOwnProperty(rest)) { sido = TAXI_SIDO_LIST[j][0]; }
        break;
      }
    }
    /* '동대구역'처럼 앞에 말이 붙은 역·공항 이름 — '해운대구'의 '대구'는 여기서 걸러진다 */
    if (!sido) {
      for (j = 0; j < TAXI_SIDO_LIST.length && !sido; j++) {
        var ns2 = TAXI_SIDO_LIST[j][1];
        for (n = 0; n < ns2.length; n++) {
          for (var z = 0; z < TAXI_SIDO_TAIL_END.length; z++) {
            if (w.length > (ns2[n].length + TAXI_SIDO_TAIL_END[z].length) &&
                w.slice(-(ns2[n].length + TAXI_SIDO_TAIL_END[z].length)) === (ns2[n] + TAXI_SIDO_TAIL_END[z])) {
              sido = TAXI_SIDO_LIST[j][0];
              break;
            }
          }
          if (sido) { break; }
        }
      }
    }
  }
  /* 도 지역은 시·군 이름까지 봐야 사업구역이 갈린다 (창원시 ↔ 김해시 = 시외) */
  if (!TAXI_METRO[sido]) {
    for (i = 0; i < words.length && !sigun; i++) {
      w = words[i];
      if (!w) { continue; }
      /* 이미 시·도로 읽은 낱말('부산광역시'·'경기도')은 시·군으로 다시 읽지 않는다 */
      hit = 0;
      for (j = 0; j < TAXI_SIDO_LIST.length && !hit; j++) {
        var ns = TAXI_SIDO_LIST[j][1];
        for (n = 0; n < ns.length; n++) {
          if (w.indexOf(ns[n]) === 0 && TAXI_SIDO_TAIL.hasOwnProperty(w.slice(ns[n].length))) { hit = 1; break; }
        }
      }
      if (hit) { continue; }
      var mm = w.match(/^([가-힣]{1,8})(시|군)$/);
      if (mm) { sigun = mm[1]; }
    }
  } else if (sido) {
    sigun = sido;
  }
  if (!sido && sigun && TAXI_SIGUN_SIDO[sigun]) { sido = TAXI_SIGUN_SIDO[sigun]; }
  if (!sido && !sigun) { return null; }
  return {sido: sido, sigun: sigun, label: sigun || sido};
}

/* 두 곳이 같은 사업구역(시·군)인가 */
function taxiSameCity(a, b) {
  if (!a || !b) { return false; }
  var ka = a.sigun || a.sido, kb = b.sigun || b.sido;
  if (!ka || !kb || ka !== kb) { return false; }
  if (a.sido && b.sido && a.sido !== b.sido) { return false; }
  return true;
}

/* 시계외 할증을 받지 않는 곳 — 서울↔광명(통합사업구역), 공항(공동사업구역) */
var TAXI_AIRPORT_WORDS = ['인천국제공항', '김포국제공항', '김포공항'];
var TAXI_AIRPORT_FREE = {서울:1, 인천:1, 광명:1, 부천:1, 김포:1, 고양:1};
function taxiOutExempt(ta, tb, a, b) {
  var nm = function (o) { return o ? (o.sigun || o.sido || '') : ''; };
  if ((a && a.sido === '서울' && nm(b) === '광명') || (b && b.sido === '서울' && nm(a) === '광명')) { return true; }
  for (var i = 0; i < TAXI_AIRPORT_WORDS.length; i++) {
    if (String(ta || '').indexOf(TAXI_AIRPORT_WORDS[i]) >= 0 && TAXI_AIRPORT_FREE[nm(b)]) { return true; }
    if (String(tb || '').indexOf(TAXI_AIRPORT_WORDS[i]) >= 0 && TAXI_AIRPORT_FREE[nm(a)]) { return true; }
  }
  return false;
}

/* 출발·도착 글자로 시외 구간인지 — {known, out, rate, basis, fromLabel, toLabel} */
function taxiOutOf(fromText, toText) {
  var a = taxiAreaOf(fromText), b = taxiAreaOf(toText);
  var res = {known: !!(a && b), out: false, rate: 0, basis: '',
             fromLabel: a ? a.label : '', toLabel: b ? b.label : ''};
  if (!a || !b) { return res; }
  if (taxiSameCity(a, b) || taxiOutExempt(fromText, toText, a, b)) { return res; }
  var basis = a.sido || b.sido || '';
  res.out = true;
  res.basis = basis;
  res.rate = TAXI_OUT_RATES[basis] || TAXI_OUT_RATE_DEFAULT;
  return res;
}

/* 장소 객체 → 이름·주소·도로명을 한 줄로 */
function taxiPlaceText(p) {
  if (!p) { return ''; }
  return [p.name, p.addr, p.road].filter(function (v) { return !!v; }).join(' ');
}

/* ==================== 시내버스 ==================== */
/* 교통카드 기준 (2026-12-01 확인) */
var BUS_REGIONS = {
  busan:   {name:'부산', adult:1550, youth:800, child:0,   kind:'일반버스'},
  seoul:   {name:'서울', adult:1500, youth:900, child:550, kind:'간선·지선'},
  daegu:   {name:'대구', adult:1500, youth:850, child:400, kind:'일반버스'},
  daejeon: {name:'대전', adult:1500, youth:750, child:350, kind:'일반버스'},
  gwangju: {name:'광주', adult:1250, youth:800, child:400, kind:'일반버스'}
};

/* 직접 넣은 값(fix)이 있으면 그 값, 없으면 지역 기본요금 */
function busUnitFare(regionKey, fix) {
  var r = BUS_REGIONS[regionKey] || BUS_REGIONS.busan;
  var f = toNum(fix, 0);
  return f > 0 ? f : r.adult;
}

/* ==================== 지하철 (도시철도) ==================== */
/* 교통카드 · 성인 기준. metro는 거리비례, 나머지는 구간제/균일제 */
var SUBWAY_REGIONS = {
  metro:   {name:'수도권', base:1550, baseKm:10, stepKm:5, stepWon:100, farFrom:50, farStepKm:8,
            youth:900, child:550, senior:0, exYouth:80, exChild:50, kind:'10km까지 기본 · 이후 5km마다 100원'},
  busan:   {name:'부산', base:1600, baseKm:10, second:1800, youth:1050, youthSecond:1200, child:0, senior:0,
            kind:'10km까지 1,600원 · 10km 초과 1,800원'},
  daegu:   {name:'대구', base:1500, baseKm:0, flat:true, youth:850, child:400, senior:0, kind:'전 구간 1,500원'},
  daejeon: {name:'대전', base:1550, baseKm:10, second:1650, youth:880, youthSecond:960, child:550, senior:0,
            kind:'1구간 1,550원 · 2구간 1,650원'},
  gwangju: {name:'광주', base:1250, baseKm:0, flat:true, youth:900, child:500, senior:0, kind:'전 구간 1,250원'}
};

/* 두 지점이 모두 속한 도시철도 권역 (없으면 '') */
/* 좌표가 있으면 좌표로, 없으면 이름(keyword)으로 권역을 찾는다 */
var SUBWAY_ZONES = [
  {key:'metro', name:'수도권', lat:[37.00, 37.78], lng:[126.40, 127.60],
   words:['서울','인천','경기','수원','성남','부천','안양','안산','고양','용인','의정부','광명','하남','남양주','구리','김포','과천','군포','시흥','오산','평택','동탄','분당','일산','부평','송도','천안','아산','춘천','여주','이천']},
  {key:'busan', name:'부산', lat:[34.95, 35.42], lng:[128.70, 129.40], words:['부산','김해','양산']},
  {key:'daegu', name:'대구', lat:[35.72, 36.10], lng:[128.35, 128.80], words:['대구','경산']},
  {key:'daejeon', name:'대전', lat:[36.20, 36.50], lng:[127.25, 127.55], words:['대전']},
  {key:'gwangju', name:'광주', lat:[35.05, 35.30], lng:[126.65, 127.00], words:['광주']}
];

function subwayZoneOf(place) {
  if (!place) { return ''; }
  var lat = (typeof place.lat === 'number' && isFinite(place.lat)) ? place.lat : null;
  var lng = (typeof place.lng === 'number' && isFinite(place.lng)) ? place.lng : null;
  var i, z;
  if (lat !== null && lng !== null) {
    for (i = 0; i < SUBWAY_ZONES.length; i++) {
      z = SUBWAY_ZONES[i];
      if (lat >= z.lat[0] && lat <= z.lat[1] && lng >= z.lng[0] && lng <= z.lng[1]) { return z.key; }
    }
  }
  var nm = String(place.name || place.addr || '');
  if (!nm) { return ''; }
  for (i = 0; i < SUBWAY_ZONES.length; i++) {
    z = SUBWAY_ZONES[i];
    for (var j = 0; j < z.words.length; j++) {
      if (nm.indexOf(z.words[j]) >= 0) { return z.key; }
    }
  }
  return '';
}

/* 출발·도착이 같은 권역일 때만 그 권역 (아니면 '') */
function subwayZoneBoth(a, b) {
  var za = subwayZoneOf(a), zb = subwayZoneOf(b);
  if (za && zb && za === zb) { return za; }
  return '';
}

/* 거리로 도시철도 운임 (성인 기준) */
function subwayFare(km, zoneKey, fix) {
  var z = SUBWAY_REGIONS[zoneKey];
  var k = Math.max(0, toNum(km, 0));
  if (!z) { return {fare:0, base:0, extra:0, zone:'', name:'', kind:''}; }
  var base = z.base, extra = 0;
  if (!z.flat) {
    if (k > z.baseKm) {
      if (z.second) {
        extra = z.second - z.base;
      } else {
        var over = k - z.baseKm;
        var midKm = z.farFrom - z.baseKm;
        if (over <= midKm) {
          extra = Math.ceil(over / z.stepKm - 1e-9) * z.stepWon;
        } else {
          extra = Math.ceil(midKm / z.stepKm) * z.stepWon +
                  Math.ceil((k - z.farFrom) / z.farStepKm - 1e-9) * z.stepWon;
        }
      }
    }
  }
  var computed = base + extra;
  var f = toNum(fix, 0);
  return {
    fare: f > 0 ? f : computed, computed: computed, base: base, extra: extra,
    zone: zoneKey, name: z.name, kind: z.kind,
    youth: z.youth, child: z.child, senior: z.senior
  };
}

/* 장거리 이동 비교 */
/* 문 앞에서 문 앞까지 — 수단별 접근·대기 시간 (편도 1회 기준, 분) */
var DOOR_MIN = { ktx: 40, srt: 40, bus: 35, air: 90, cbus: 15, sub: 15, car: 5, ev: 5, taxi: 0 };
function doorMinOf(key) { return DOOR_MIN[key] || 0; }

function calcTrip(input) {
  var i = input || {};
  var km = clampNum(toNum(i.km, 400), 5, 1200);
  var people = clampNum(Math.round(toNum(i.people, 2)), 1, 9);
  var round = i.round === false ? false : (i.round === 0 ? false : true);
  var trips = round ? 2 : 1;
  /* 근거리 / 장거리 — 화면에서 계산한 값이 있으면 그대로, 없으면 거리·주행시간으로 판단 */
  var range = (i.range === 'near' || i.range === 'far') ? i.range : tripRange(km, i.driveMin);
  /* 화면 목록 묶음 — 15km 이하 / 그 사이 / 100km 이상 */
  var band = tripBand(km);
  var eff = Math.max(1, toNum(i.eff, 13.5));
  var unit = Math.max(0, toNum(i.unit, 1700));
  var dist = km * trips;
  var fuel = dist / eff * unit;
  var toll = Math.max(0, toNum(i.toll, 0)) * trips;
  /* 주차비는 이동비 비교에 넣지 않는다 — 기름값(전기충전비) + 톨비만 */
  var carCost = fuel + toll;

  var weekend = (i.dayType === 'weekend');
  var ktxFare = Math.max(0, toNum(i.ktx, 0));
  var srtFare = Math.max(0, toNum(i.srt, 0));
  var busFare = Math.max(0, toNum(i.bus, 0));
  var airFare = Math.max(0, toNum(i.air, 0));
  if (weekend) {
    if (busFare > 0) { busFare = Math.round(busFare * 1.1); }
    if (airFare > 0) { airFare = Math.round(airFare * 1.25); }
  }
  var pK = paxSum('ktx', i.pax, people, weekend);
  var pS = paxSum('srt', i.pax, people, weekend);
  var pB = paxSum('bus', i.pax, people, weekend);
  var pA = paxSum('air', i.pax, people, weekend);

  /* 전기차: 충전 요금 = 거리 ÷ 전비(km/kWh) × 충전 단가(원/kWh), 톨비는 내 차와 같은 규칙 */
  var evEff = Math.max(0.1, toNum(i.evEff, 5));
  var evUnit = Math.max(0, toNum(i.evUnit, 350));
  var evKwh = dist / evEff;
  var evCharge = evKwh * evUnit;
  var evToll = Math.max(0, toNum(i.evToll, toNum(i.toll, 0))) * trips;
  var evCost = evCharge + evToll;
  /* 집에서 만충 출발 — 1회 충전으로 약 300km, 넘는 거리만큼 급속 충전 25분씩 */
  var evStops = dist > EV_RANGE_KM ? Math.ceil(dist / EV_RANGE_KM) - 1 : 0;
  var evChargeMin = evStops * EV_CHARGE_MIN;

  var depMul = i.depTime === 'rush' ? 1.2 : (i.depTime === 'night' ? 0.88 : 1);
  var carOneMin = Math.round(((toNum(i.driveMin, 0) > 0) ? toNum(i.driveMin, 0) : (km / 90 * 60 + 20)) * depMul);
  var options = [{
    key: 'car', name: '내 차', good: '기름값+톨비',
    cost: carCost, perPerson: carCost / people, time: carOneMin * trips,
    parts: {fuel: fuel, toll: toll}
  }];
  options.push({
    key: 'ev', name: '전기차', good: '충전 요금+톨비',
    cost: evCost, perPerson: evCost / people,
    time: carOneMin * trips + evChargeMin,
    parts: {charge: evCharge, toll: evToll},
    kwh: evKwh, stops: evStops, chargeMin: evChargeMin
  });
  /* ---------- 택시 — 근거리·장거리 모두 비교 (장거리는 시외 구간이라 시간을 고속 기준으로) ---------- */
  var txIn = i.taxi || {};
  var tKey = TAXI_REGIONS[txIn.region] ? txIn.region : 'busan';
  var taxis = Math.ceil(people / TAXI_SEATS);
  /* 시외(시계외) 할증 — 출발·도착이 다른 시·군이면 자동으로 붙고, 사용자가 켜고 끌 수 있다 */
  var tOut = txIn.out || null;
  var tOutOn = !!(tOut && tOut.on);
  var tOutRate = tOutOn ? Math.max(0, toNum(tOut.rate, 0)) : 0;
  var tNight = !!(txIn.night || i.depTime === 'night');
  var tReg = TAXI_REGIONS[tKey] || TAXI_REGIONS.busan;
  var tq = taxiFare(km, tKey, {night: tNight, outRate: tOutRate});
  var tFix = toNum(txIn.fix, 0);
  /* 카카오내비 예상 택시요금 — 시외 할증이 이미 반영돼 온다. 사용자가 시외 할증을 '꺼짐'으로
     두면 그 선택을 존중해 미터 근사로 계산하고, 심야 할증은 켜져 있을 때만 위에 더한다. */
  var tLiveIn = (i.live && toNum(i.live.taxi, 0) > 0) ? toNum(i.live.taxi, 0) : 0;
  var tLiveOk = tLiveIn > 0 && !(tOut && tOut.mode === 'off');
  var tLiveNight = (tLiveOk && tNight) ? Math.round(tLiveIn * tReg.nightLow / 100) * 100 : 0;
  var tLiveFare = tLiveOk ? (tLiveIn + tLiveNight) : 0;
  /* 톨비를 직접 고쳤으면 택시 통행료도 그 값을 존중하고, 아니면 카카오 실측 통행료를 쓴다
     (시외 할증을 꺼도 실제 유료도로를 지나면 통행료는 따로 붙는다) */
  var tLiveToll = (tLiveIn > 0 && i.tollAuto !== false) ? Math.max(0, toNum(i.live.toll, 0)) : null;
  /* 통행료: 카카오 실측이 있으면 실제 유료도로 기준, 없으면 시외로 나갈 때만 1대 몫 (무료도로는 0원) */
  var tTollOne = tFix > 0 ? 0 : (i.tollFree ? 0 : (tLiveToll !== null ? tLiveToll : (tOutOn ? Math.max(0, toNum(i.toll, 0)) : 0)));
  var tOne = tFix > 0 ? tFix : ((tLiveOk ? tLiveFare : tq.fare) + tTollOne);
  var tCost = tOne * taxis * trips;
  /* 시외로 나가면 일부를 고속도로로 달리므로 시내 평균과 고속 평균 사이(45km/h)로 잡는다 */
  var tSpeed = (range === 'near') ? (tOutOn ? LOCAL_SPEED.taxiOut : LOCAL_SPEED.taxi) : LOCAL_SPEED.taxiFar;
  options.push({
    key: 'taxi', name: '택시', good: '중형택시',
    cost: tCost, perPerson: tCost / people,
    time: (km / tSpeed * 60 + 5) * trips,
    parts: {fare: tCost}, taxiOne: tOne, taxis: taxis, taxisAuto: tFix <= 0,
    region: tKey, regionName: tq.name, night: !!txIn.night, nightRate: tq.rate,
    units: tq.units, base: tq.base, baseKm: tq.baseKm, distCost: tq.distCost, unitWon: tq.unitWon,
    meter: tq.meter, nightAdd: tq.nightAdd, outAdd: tq.outAdd, outToll: tTollOne,
    liveOn: tLiveOk, liveBase: tLiveIn, liveNightAdd: tLiveNight, liveFare: tLiveFare,
    liveToll: (tLiveToll !== null ? tLiveToll : 0), tollLive: tLiveToll !== null,
    outOn: tOutOn, outRate: tOutRate, outMode: (tOut && tOut.mode) || 'auto',
    outAuto: !!(tOut && tOut.auto), outKnown: !!(tOut && tOut.known),
    outFrom: (tOut && tOut.fromLabel) || '', outTo: (tOut && tOut.toLabel) || '',
    unitM: (TAXI_REGIONS[tKey] || TAXI_REGIONS.busan).unitM, speed: tSpeed
  });

  /* 장거리 수단은 거리와 상관없이 다 계산해 둔다 — 단거리에서는 목록 아래에 접어 두고,
     추천(최저가·최단)은 그 구간에서 실제로 타는 수단으로만 고른다 (아래 folded 표시) */
  if (ktxFare > 0) {
    options.push({key:'ktx', name:'KTX', good:'일반실',
      cost: ktxFare * pK.w * trips, perPerson: ktxFare * pK.w * trips / pK.n, fare: ktxFare,
      paxN: pK.n, paxMix: pK.mix,
      time: (km / 175 * 60 + 50) * trips, parts: {fare: ktxFare * pK.w * trips}});
  }
  if (srtFare > 0) {
    options.push({key:'srt', name:'SRT', good:'일반실',
      cost: srtFare * pS.w * trips, perPerson: srtFare * pS.w * trips / pS.n, fare: srtFare,
      paxN: pS.n, paxMix: pS.mix,
      time: (km / 175 * 60 + 50) * trips, parts: {fare: srtFare * pS.w * trips}});
  }
  if (busFare > 0) {
    var busOneMin = Math.max(km / 95 * 60 + 10, carOneMin + 12);
    options.push({key:'bus', name:'고속버스', good:'우등',
      cost: busFare * pB.w * trips, perPerson: busFare * pB.w * trips / pB.n, fare: busFare,
      paxN: pB.n, paxMix: pB.mix,
      time: busOneMin * trips, parts: {fare: busFare * pB.w * trips}});
  }
  if (airFare > 0) {
    var airExtra = (i.airAccess ? 15000 : 0) + (i.airBag ? 10000 : 0);
    var airUnit = airFare + airExtra;
    var airTotal = airFare * pA.w * trips + airExtra * pA.n * trips;
    options.push({key:'air', name:'국내선 항공', good:'이코노미',
      cost: airTotal, perPerson: airTotal / pA.n, fare: airUnit,
      paxN: pA.n, paxMix: pA.mix,
      time: (200 + km / 800 * 60) * trips, parts: {fare: airTotal}});
  }

  /* ---------- 시내 수단: 시내버스 · 지하철 ----------
     가까운 구간(40km 이하·1시간 이내)에서는 그대로 비교하고,
     100km 이상 장거리에서는 맨 아래에 접어 둘 수 있도록 계산해 둔다.
     그 사이 40~100km는 예전처럼 뺀다 — 시내버스 1회 요금으로 80km를 가는 건 비교로 무의미하다. */
  /* 지하철 카드를 대신할 안내 — ODsay 실제 노선에 지하철이 닿는 경로가 하나도 없을 때 */
  var subNone = null;
  if (range === 'near' || band === 'long') {
    /* ODsay 실제 노선 캐시 — 사용자가 '실제 노선·환승 보기'를 눌러 받아 둔 구간만 넘어온다.
       자동으로 부르지 않으므로(하루 30건 한도) 여기서는 주어진 값만 쓴다. */
    var trIn = (range === 'near' && i.transit && (i.transit.bus || i.transit.sub)) ? i.transit : null;
    var trBus = (trIn && trIn.bus) ? trIn.bus : null;
    var trSub = (trIn && trIn.sub) ? trIn.sub : null;
    var cbIn = i.cbus || {};
    var bKey = BUS_REGIONS[cbIn.region] ? cbIn.region : 'busan';
    var bOne = busUnitFare(bKey, cbIn.fix);
    var bFix = toNum(cbIn.fix, 0) > 0;
    var bLive = (trBus && trBus.min > 0) ? trBus : null;
    var bFare = (bLive && !bFix && trBus.fare > 0) ? trBus.fare : bOne;
    var bCost = bFare * people * trips;
    var bInfo = BUS_REGIONS[bKey] || BUS_REGIONS.busan;
    options.push({
      key: 'cbus', name: '시내버스', good: '교통카드',
      cost: bCost, perPerson: bCost / people, fare: bFare,
      time: (bLive ? bLive.min : (km / LOCAL_SPEED.bus * 60)) * trips,
      parts: {fare: bCost}, region: bKey, regionName: bInfo.name, regionKind: bInfo.kind,
      youth: bInfo.youth, child: bInfo.child,
      transfer: bLive ? (bLive.transfers > 0) : (km >= 8),
      live: !!bLive, liveMin: bLive ? bLive.min : 0,
      liveTransfers: bLive ? bLive.transfers : 0, liveMixed: !!(bLive && bLive.mixed)
    });

    /* 지하철 — 두 지점이 같은 도시철도 권역일 때만 */
    var sbIn = i.sub || {};
    var sZone = sbIn.zone || (SUBWAY_REGIONS[sbIn.region] ? sbIn.region : '');
    if (sZone) {
      var sq = subwayFare(km, sZone, sbIn.fix);
      if (trIn && !trSub) {
        /* 실제 노선에 지하철이 닿는 경로가 0개 — 41분 같은 거리 추정 대신 안내한다 */
        subNone = { busMin: trIn.bus ? trIn.bus.min : 0, busTransfers: trIn.bus ? trIn.bus.transfers : 0 };
      } else {
        var sFix = toNum(sbIn.fix, 0) > 0;
        var sLive = (trSub && trSub.min > 0) ? trSub : null;
        var sFare = (sLive && !sFix && trSub.fare > 0) ? trSub.fare : sq.fare;
        var sCost = sFare * people * trips;
        options.push({
          key: 'sub', name: '지하철', good: '교통카드',
          cost: sCost, perPerson: sCost / people, fare: sFare,
          time: (sLive ? sLive.min : (km / LOCAL_SPEED.subway * 60 + 4)) * trips,
          parts: {fare: sCost}, zone: sq.zone, zoneName: sq.name, zoneKind: sq.kind,
          sBase: sq.base, sExtra: sq.extra, sComputed: sq.computed,
          sYouth: sq.youth, sChild: sq.child,
          live: !!sLive, liveMin: sLive ? sLive.min : 0,
          liveTransfers: sLive ? sLive.transfers : 0, liveMixed: !!(sLive && sLive.mixed)
        });
      }
    }
  }

  /* ---------- 접힘 표시 + 추천 후보 ---------- */
  var foldMap = BAND_FOLD[band] || {};
  var core = [];
  for (var f = 0; f < options.length; f++) {
    options[f].band = band;
    options[f].folded = !!foldMap[options[f].key];
    if (!options[f].folded) { core.push(options[f]); }
  }
  var cheapest = core[0] || options[0], fastest = core[0] || options[0], maxCost = 0;
  /* 문 앞까지(대기·접근) — 켜면 수단별 접근·대기 시간을 소요 시간에 더한다 */
  var doorOn = !!i.door;
  for (var d = 0; d < options.length; d++) {
    var dm = doorMinOf(options[d].key);
    options[d].doorOne = doorOn ? dm : 0;
    options[d].doorMin = doorOn ? dm * trips : 0;
    if (doorOn && dm > 0) { options[d].time += dm * trips; }
  }
  /* 최저가·최단은 접히지 않은(그 구간에서 실제로 타는) 수단에서만 고른다 */
  for (var k = 0; k < core.length; k++) {
    var o = core[k];
    o.time = Math.round(o.time);
    if (o.cost < cheapest.cost) { cheapest = o; }
    if (o.time < fastest.time) { fastest = o; }
    if (o.cost > maxCost) { maxCost = o.cost; }
  }
  for (var q2 = 0; q2 < options.length; q2++) {
    options[q2].time = Math.round(options[q2].time);
    if (options[q2].cost > maxCost) { maxCost = options[q2].cost; }
  }
  for (var m = 0; m < options.length; m++) {
    options[m].isCheapest = options[m].key === cheapest.key;
    options[m].isFastest = options[m].key === fastest.key;
    options[m].barPct = maxCost > 0 ? (options[m].cost / maxCost * 100) : 0;
    options[m].deltaCost = options[m].cost - cheapest.cost;
  }

  return {
    km: km,
    people: people,
    round: round,
    trips: trips,
    dist: dist,
    range: range,
    band: band,
    folded: foldMap,
    options: options,
    core: core,
    cheapestKey: cheapest.key,
    cheapestName: cheapest.name,
    cheapestCost: cheapest.cost,
    fastestKey: fastest.key,
    fastestName: fastest.name,
    fastestTime: fastest.time,
    maxCost: maxCost,
    door: doorOn,
    airAvailable: airFare > 0,
    subNone: subNone
  };
}
/* ==================== ENGINE:END ==================== */
