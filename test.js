/* node test.js — 답을 아는 사례와 자료의 온전함 */
const assert = require('assert'), fs = require('fs'), C = require('./calc.js');
const near = (a, b, e = 1e-9) => assert(Math.abs(a - b) < e, `${a} != ${b}`);
// 성장이 없으면 초과수익 햇수와 상관없이 이익/자본비용이다
near(C.value(10, 0, 0.2, 0.1, 0), 100); near(C.value(10, 0, 0.2, 0.1, 15), 100);
// 한 해만 이어질 때: 10×1.05×(1−0.25)/1.1 + 10×1.05×1.05/1.1/0.1
near(C.value(10, 0.05, 0.2, 0.1, 1), 10.5 * 0.75 / 1.1 + 10 * 1.05 * (1.05 / 1.1) / 0.1);
near(C.yearsAsked(C.value(10, 0.05, 0.2, 0.1, 12), 10, 0.05, 0.2, 0.1), 12, 1e-6);
assert.strictEqual(C.yearsAsked(-5, 10, 0.05, 0.2, 0.1), 0);
assert.strictEqual(C.yearsAsked(50, 10, 0.05, 0.1, 0.1), null);
// 현금이 시가총액의 대부분이면 시가총액과 견준다. 기업가치가 음수여도 무한대가 아니다
{ const o = { dw: 0, dg: 0, de: 0 }, m = n => C.measure({ e: 10, g: 0, r: 0.2, w: 0.1, moat: 'narrow', f: [], net: n, op: 13, base: 50 }, { cap: 100, chg: 0 }, o);
  near(m(-90).ratio, 1.9); near(m(-150).ratio, 2.5); near(m(-50).ratio, 2); assert(m(-90).byCap && !m(-50).byCap); }
assert.strictEqual(C.yearsAsked(1e6, 10, 0.05, 0.2, 0.1), Infinity);

const base = { market: '', capUS: 0, capKR: 0, moat: 'narrow', order: 'moat', price: 1, skip: [], firm: false, long: false, industry: '', dw: 0, dg: 0, de: 0 };
const co = (k, over) => Object.assign({ k, m: 'US', f: [], net: 0, e: 10, op: 13, base: 50, g: 0.05, r: 0.2, w: 0.1, long: true, moat: 'narrow', p20: 30, ind: 'x' }, over);
const px = rows => ({ krw: 1000, rows });
let r = C.screen([co('A', {}), co('B', { moat: 'none' }), co('C', { moat: 'wide' }), co('D', { f: ['지주·중복상장'] })], px({ A: [120, 0], B: [120, 0], C: [120, -0.5], D: [120, 0] }), base);
assert.deepStrictEqual(r.hit.map(x => x.k), ['C', 'A', 'D']);                          // 해자가 길수록 값이 크다
assert(r.all.find(x => x.k === 'C').flags.includes('주가 급락'));
r = C.screen([co('A', {}), co('D', { f: ['지주·중복상장'] })], px({ A: [120, 0], D: [120, 0] }), Object.assign({}, base, { skip: ['지주·중복상장'] }));
assert.deepStrictEqual(r.hit.map(x => x.k), ['A']);
// 경계: '없음' 가운데 10년 갈 가능성이 50% 이상. narrow 조건에는 들지 않는다. 햇수는 회사마다 받은 값을 쓴다
{ const rows = [co('A', { moat: 'none', p10: 54, y: 9 }), co('B', { moat: 'none', p10: 49, y: 7 }), co('C', { p10: 62, y: 10 })], q = px({ A: [120, 0], B: [120, 0], C: [120, 0] });
  assert.deepStrictEqual(C.screen(rows, q, Object.assign({}, base, { moat: 'near' })).hit.map(x => x.k), ['C', 'A']);
  assert.deepStrictEqual(C.screen(rows, q, base).hit.map(x => x.k), ['C']);
  const all = C.screen(rows, q, base).all; assert.strictEqual(all[0].years, 9); assert(all[0].ratio > all[1].ratio); }
// 자본비용을 올리면 값이 줄고, 비싸진 회사는 빠진다
const a = C.screen([co('A', {})], px({ A: [120, 0] }), base).all[0], b = C.screen([co('A', {})], px({ A: [120, 0] }), Object.assign({}, base, { dw: 0.02 })).all[0];
assert(b.ratio < a.ratio && b.asked > a.asked);
// 최근 이익이 이어질 때만 싼 회사
assert.strictEqual(C.screen([co('A', { er: 30 })], px({ A: [200, 0] }), base).hit[0].recent, true);
// 매직 포뮬러: 두 순위의 합이 작은 순. 적자 회사는 뺀다
const mf = Object.assign({}, base, { moat: 'any', price: 0, order: 'magic' });
r = C.screen([co('A', { op: 20 }), co('B', { op: 10 }), co('C', { op: -1 }), co('D', { op: 15, base: 20 })], px({ A: [100, 0], B: [100, 0], C: [100, 0], D: [100, 0] }), mf);
assert.deepStrictEqual(r.hit.map(x => x.k + x.magic), ['A3', 'D3', 'B6']);

// 자료: 모든 회사에 펼친 화면 자료가 있고, 거의 모든 회사에 시가총액이 있다
const data = JSON.parse(fs.readFileSync('companies.json')), prices = JSON.parse(fs.readFileSync('prices.json'));
for (const c of data.rows) {
  assert(fs.existsSync(`d/${c.k}.json`), c.k);
  assert(c.moat == null || c.y >= 3 && c.y <= 20 && (c.moat === 'none') === (c.y < 10), c.k + ' 해자 햇수');
  for (const f of ['net', 'e', 'op', 'g', 'r', 'w', 'sh']) assert(Number.isFinite(c[f]), c.k + f);
}
assert(data.rows.filter(c => prices.rows[c.k]).length > 0.95 * data.rows.length);
assert(C.screen(data.rows, prices, Object.assign({}, base, { capUS: 1e9, capKR: 1e11 })).hit.length >= 5);
console.log('통과', data.rows.length);
