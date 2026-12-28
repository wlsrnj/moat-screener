/* 스크리너의 계산. 화면(index.html)과 시험(test.js)이 함께 쓴다. */
(function (root) {
  const CEILING = 40;                                   // 요구 햇수를 재는 상한(년)
  const TOUGH = { dw: 0.01, dg: -0.02, de: -0.10 };     // 나쁜 가정: 자본비용 +1%p, 성장 −2%p, 이익 −10%
  const RANK = { none: 0, near: 0.5, narrow: 1, 'narrow+': 2, wide: 3 }, NEAR = 50;
  /* 화면의 등급. near(경계)는 10년 갈 가능성이 50% 이상이지만 narrow 문턱 60%에 못 미친 '없음'이다 */
  const tier = c => c.moat === 'none' && c.p10 >= NEAR ? 'near' : c.moat;
  const YEARS = { none: 3, narrow: 10, 'narrow+': 15, wide: 20 };
  const DROP = -0.30;

  /* 자본비용을 넘는 수익이 n년 이어질 때의 사업 가치 */
  function value(e, g, r, w, n) {
    const q = (1 + g) / (1 + w);
    let sum = 0, p = 1;
    for (let t = 1; t <= n; t++) { p *= q; sum += p; }
    return sum * e * (1 - g / r) + e * (1 + g) * p / w;
  }
  /* 지금 기업가치를 설명하는 데 필요한 햇수. 상한을 넘으면 Infinity, 잴 수 없으면 null */
  function yearsAsked(ev, e, g, r, w) {
    if (ev <= 0) return 0;
    if (e <= 0 || r <= w || w <= 0) return null;
    let a = value(e, g, r, w, 0);
    if (ev <= a) return 0;
    for (let n = 1; n <= CEILING; n++) {
      const b = value(e, g, r, w, n);
      if (ev <= b) return n - 1 + (ev - a) / (b - a);
      a = b;
    }
    return Infinity;
  }
  const THIN = 0.2;                                     // 기업가치가 시가총액의 20%에 못 미치면 비율이 부풀므로 시가총액과 바로 견준다
  /* 회사 하나를 지금 시가총액과 고른 가정으로 잰다 */
  function measure(c, price, o) {
    const ev = price.cap + c.net, g = c.g + o.dg, w = c.w + o.dw, years = c.moat ? c.y ?? YEARS[c.moat] : null;
    const one = (e, x) => {
      const E = e * (1 + o.de) * (1 + x.de), G = g + x.dg, W = w + x.dw;
      const asked = yearsAsked(ev, E, G, c.r, W);
      const val = years == null || asked == null ? null : value(E, G, c.r, W, years);
      return { asked, val, use: E, ratio: val == null ? null : ev < THIN * price.cap ? (val - c.net) / price.cap : val / ev };
    };
    const flat = { dw: 0, dg: 0, de: 0 };
    let got = one(c.e, flat), use = c.e, recent = false;
    if (c.er && !(got.ratio >= 1)) {                    // 이익이 급증한 회사: 최근 이익이 이어질 때도 잰다
      const x = one(c.er, flat);
      if (x.ratio >= 1) { got = x; use = c.er; recent = true; }
    }
    const flags = price.chg != null && price.chg < DROP ? c.f.concat('주가 급락') : c.f;
    return Object.assign({}, c, got, { ev, byCap: ev < THIN * price.cap, cap: price.cap, years, recent, flags, firm: one(use, TOUGH).ratio >= 1,
      ey: ev > 0 ? c.op / ev : Infinity, roc: c.base == null ? Infinity : c.op / c.base });
  }
  /* 매직 포뮬러식 순위: 이익 수익률 순위와 자본수익률 순위를 더한다(같은 값은 같은 순위) */
  function magic(rows) {
    const rank = key => {
      const s = rows.slice().sort((a, b) => a[key] === b[key] ? 0 : b[key] - a[key]);
      let at = 0;
      s.forEach((x, i) => { if (i && s[i - 1][key] !== x[key]) at = i; x['rank_' + key] = at + 1; });
    };
    rank('ey'); rank('roc');
    for (const x of rows) x.magic = x.rank_ey + x.rank_roc;
  }
  /* 조건에서 벗어난 까닭. 비어 있으면 통과 */
  function misses(x, o) {
    const out = [];
    if (o.market && x.m !== o.market) out.push('다른 시장');
    if (x.cap < (x.m === 'US' ? o.capUS : o.capKR)) out.push('시가총액이 작음');
    if (o.moat !== 'any' && !(RANK[tier(x)] >= RANK[o.moat])) out.push(x.moat ? '해자 ' + ({ none: '없음', near: '경계' }[tier(x)] || x.moat) : '해자를 아직 읽지 않음');
    if (o.price && !(x.ratio >= o.price)) out.push(x.years == null ? '해자 햇수를 모름' : '주가가 비쌈');
    if (o.long && !x.long) out.push('초과수익이 오래 이어지지 않음');
    if (o.firm && !x.firm) out.push('가정을 나쁘게 잡으면 빠짐');
    if (o.industry && x.ind !== o.industry) out.push('다른 업종');
    for (const f of o.skip) if (x.flags.includes(f)) out.push(f);
    return out;
  }
  const desc = (a, b) => a === b ? 0 : (b ?? -1) - (a ?? -1);
  function screen(companies, prices, o) {
    const all = companies.filter(c => prices.rows[c.k]).map(c => measure(c, { cap: prices.rows[c.k][0], chg: prices.rows[c.k][1] }, o));
    magic(all.filter(x => x.op > 0 && (!o.market || x.m === o.market) && x.cap >= (x.m === 'US' ? o.capUS : o.capKR)));
    const usd = x => x.cap / (x.m === 'KR' ? prices.krw : 1);
    const by = { moat: (a, b) => desc(a.ratio, b.ratio), magic: (a, b) => (a.magic ?? 1e9) - (b.magic ?? 1e9), p20: (a, b) => desc(a.p20, b.p20) || desc(a.ratio, b.ratio), cap: (a, b) => usd(b) - usd(a) }[o.order];
    const hit = all.filter(x => !misses(x, o).length && (o.order !== 'magic' || x.magic != null)).sort((a, b) => by(a, b) || usd(b) - usd(a));
    return { all, hit };
  }
  root.Calc = { value, yearsAsked, measure, misses, screen, tier, CEILING, YEARS, RANK };
  if (typeof module !== 'undefined') module.exports = root.Calc;
})(typeof window === 'undefined' ? globalThis : window);
