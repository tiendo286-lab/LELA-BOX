// Báo cáo (Chủ / Quản lý): doanh thu, bán theo món, giảm–huỷ, lượt khách / ngày, giờ cao điểm, giờ ngồi thêm.
import { html, str, $, on } from '../ui.js';
import { fmtMin, fmtDay, fromMs, addDays, fmtDur } from '../time.js';
import { dailyCounts, totals, peakGrid, extraList, revenueDaily, itemSales, extraMoney, discountSummary } from '../report.js';
import { fmtMoney } from '../money.js';
import { FEATURES } from '../features.js';

const KIND = { huy_mon: 'Huỷ món đã gửi', giam_tay: 'Giảm tay', thu_0d: 'Thu phiếu 0đ', huy_hoa_don: 'Huỷ hoá đơn' };

const vn = (x) => String(x).replace('.', ',');

export default async function render(root, ctx) {
  const { store } = ctx;
  const today = fromMs(ctx.now()).date;
  const s = await store.getSettings();
  const boxes = await store.listBoxes({ all: true });
  const boxName = (id) => (boxes.find((b) => b.id === id) || {}).name || id;
  const nBoxes = boxes.filter((b) => b.active).length || 1;
  let from = addDays(today, -6), to = today;

  root.innerHTML = str(html`<div class="rep-top"><h1>Báo cáo</h1>
    <div class="actions ranges">
      <button type="button" data-r="today">Hôm nay</button><button type="button" data-r="7" class="on">7 ngày</button><button type="button" data-r="month">Tháng này</button>
    </div></div>
    <div class="row"><label>Từ ngày<input type="date" id="r-from"></label><label>Đến ngày<input type="date" id="r-to"></label></div>
    <div id="rep"></div>`);

  async function draw() {
    $('#r-from', root).value = from; $('#r-to', root).value = to;
    const [vs, orders, approvals] = await Promise.all([store.visitsRange(from, to), store.ordersRange(from, to), store.approvalsRange(from, to)]);
    const rev = revenueDaily(orders, from, to);
    const revSum = rev.reduce((a, d) => ({ n: a.n + d.count, cash: a.cash + d.cash, tr: a.tr + d.transfer, voids: a.voids + d.voids, total: a.total + d.total }), { n: 0, cash: 0, tr: 0, voids: 0, total: 0 });
    const items = itemSales(orders, from, to);
    const em = extraMoney(orders, from, to);
    const disc = discountSummary(orders.filter((o) => o.status === 'da_thu'));
    const daily = dailyCounts(vs, from, to);
    const tt = totals(vs, from, to);
    const peak = peakGrid(vs, from, to, s);
    const ex = extraList(vs, from, to, s);
    const sum = daily.reduce((a, d) => ({ dat: a.dat + d.datTruoc, vl: a.vl + d.vangLai, kd: a.kd + d.khongDen }), { dat: 0, vl: 0, kd: 0 });
    const shade = (v) => `background:rgba(31,90,69,${Math.min(1, v / nBoxes).toFixed(2)});color:${v / nBoxes > 0.55 ? '#fff' : 'inherit'}`;
    const byOut = (v) => ((v.log || []).filter((l) => l.action === 'Khách về').pop() || {}).by || '';
    const when = (ms) => `${fmtDay(fromMs(ms).date)} ${fmtMin(fromMs(ms).min)}`;
    const pctDat = tt.luot ? Math.round((tt.datTruoc / tt.luot) * 100) : 0;
    $('#rep', root).innerHTML = str(html`
      <div class="kpis">
        <div class="kpi"><span>Lượt khách</span><b>${tt.luot}</b><small>${tt.datTruoc} đặt trước · ${tt.vangLai} vãng lai</small></div>
        <div class="kpi"><span>Đặt trước</span><b>${pctDat}%</b><small>trên tổng lượt khách</small></div>
        <div class="kpi"><span>Không đến</span><b>${tt.khongDen}</b><small>${tt.tuNha} lượt web tự nhả</small></div>
        <div class="kpi"><span>Giờ ngồi</span><b>${vn(Math.round(tt.phut / 6) / 10)}</b><small>trung bình ${fmtDur(tt.tbPhut)} mỗi lượt</small></div>
      </div>
      ${FEATURES.ban ? html`<section class="card"><h2>Doanh thu</h2>
        <p class="big">Tổng: ${fmtMoney(revSum.total)}</p>
        <p class="small muted">${revSum.n} hoá đơn · tiền mặt ${fmtMoney(revSum.cash)} · chuyển khoản ${fmtMoney(revSum.tr)}${revSum.voids ? ` · huỷ ${fmtMoney(revSum.voids)}` : ''}</p>
        <div class="scroll-x"><table class="tbl t-revenue"><thead><tr><th>Ngày</th><th>Hoá đơn</th><th>Tiền mặt</th><th>Chuyển khoản</th><th>Huỷ</th><th>Tổng</th></tr></thead>
        <tbody>${rev.slice().reverse().map((d) => html`<tr><td>${fmtDay(d.date)}</td><td>${d.count}</td><td>${fmtMoney(d.cash)}</td><td>${fmtMoney(d.transfer)}</td><td class="${d.voids ? 'neg' : ''}">${d.voids ? fmtMoney(d.voids) : ''}</td><td><b>${fmtMoney(d.total)}</b></td></tr>`)}</tbody></table></div>
        <p class="small">Tiền ngồi thêm: <b>${fmtMoney(em.amount)}</b> (${em.hours} giờ) · Giảm giá: khuyến mãi ${fmtMoney(disc.promo)}, voucher ${fmtMoney(disc.voucher)}, giảm tay ${fmtMoney(disc.manual)}</p>
      </section>
      <section class="card"><h2>Bán theo món</h2>
        ${items.length ? html`<div class="scroll-x"><table class="tbl t-items"><thead><tr><th>Món</th><th>SL</th><th>Tiền</th></tr></thead>
        <tbody>${items.map((x) => html`<tr><td>${x.name}</td><td>${x.qty}</td><td>${fmtMoney(x.amount)}</td></tr>`)}</tbody></table></div>` : html`<p class="muted">Chưa bán món nào.</p>`}
      </section>
      <section class="card"><h2>Giảm giá / huỷ cần quản lý duyệt</h2>
        ${approvals.length ? html`<div class="scroll-x"><table class="tbl t-voids"><thead><tr><th>Lúc</th><th>Việc</th><th>Số tiền</th><th>Lý do</th><th>Người làm</th><th>Người duyệt</th></tr></thead>
        <tbody>${approvals.slice().reverse().map((a) => html`<tr><td>${when(a.at)}</td><td>${KIND[a.kind] || a.kind}${a.item ? ` · ${a.item}` : ''}</td><td>${a.amount != null ? fmtMoney(a.amount) : a.pct ? `${a.pct}%` : ''}</td><td>${a.reason}</td><td>${a.askedBy}</td><td>${a.approvedBy}</td></tr>`)}</tbody></table></div>` : html`<p class="muted">Không có.</p>`}
      </section>` : ''}
      <section class="card"><h2>Lượt khách mỗi ngày</h2>
        <p class="small muted">Tổng: ${sum.dat} đặt trước · ${sum.vl} vãng lai · ${sum.kd} không đến</p>
        <div class="scroll-x"><table class="tbl t-daily"><thead><tr><th>Ngày</th><th>Đặt trước</th><th>Vãng lai</th><th>Không đến</th><th>Huỷ</th><th>Giờ ngồi</th></tr></thead>
        <tbody>${daily.slice().reverse().map((d) => html`<tr><td>${fmtDay(d.date)}</td><td>${d.datTruoc}</td><td>${d.vangLai}</td><td>${d.khongDen}</td><td>${d.huy}</td><td>${vn(d.gioNgoi)}</td></tr>`)}</tbody></table></div>
      </section>
      <section class="card"><h2>Giờ cao điểm</h2>
        <p class="small muted">Số box có khách trung bình theo thứ và giờ (ô càng đậm càng đông; tối đa ${nBoxes} box).</p>
        <div class="scroll-x"><table class="tbl t-peak"><thead><tr><th></th>${peak.cols.map((m) => html`<th>${m % 60 ? '' : fmtMin(m).slice(0, 2)}</th>`)}</tr></thead>
        <tbody>${peak.rows.map((r, i) => html`<tr><th>${r}</th>${peak.avg[i].map((v, c) => html`<td style="${shade(v)}" title="${`${r} ${fmtMin(peak.cols[c])}: ${vn(v)} box`}">${v ? vn(v) : ''}</td>`)}</tr>`)}</tbody></table></div>
      </section>
      <section class="card"><h2>Giờ ngồi thêm</h2>
        <p class="big">Tổng giờ thêm: ${ex.total} giờ</p>
        ${ex.items.length ? html`<div class="scroll-x"><table class="tbl t-extra"><thead><tr><th>Ngày</th><th>Box</th><th>Vào</th><th>Ra</th><th>Ngồi</th><th>Thêm</th><th>Người bấm về</th></tr></thead>
        <tbody>${ex.items.map((x) => html`<tr><td>${fmtDay(x.visit.date)}</td><td>${boxName(x.visit.boxId)}</td><td>${fmtMin(fromMs(x.visit.inAt).min)}</td><td>${fmtMin(fromMs(x.visit.outAt).min)}</td><td>${fmtDur(x.minutes)}</td><td>${x.extra} giờ</td><td>${byOut(x.visit)}</td></tr>`)}</tbody></table></div>`
          : html`<p class="muted">Không có lượt nào ngồi thêm.</p>`}
      </section>`);
    root.querySelectorAll('[data-r]').forEach((b) => b.classList.toggle('on', b.dataset.r === cur));
  }

  let cur = '7';
  on(root, 'click', '[data-r]', async (e, b) => {
    cur = b.dataset.r;
    if (cur === 'today') { from = today; to = today; }
    if (cur === '7') { from = addDays(today, -6); to = today; }
    if (cur === 'month') { from = today.slice(0, 8) + '01'; to = today; }
    await draw();
  });
  const custom = async () => {
    const a = $('#r-from', root).value, b = $('#r-to', root).value;
    if (a && b && a <= b) { from = a; to = b; cur = ''; await draw(); }
  };
  $('#r-from', root).addEventListener('change', custom);
  $('#r-to', root).addEventListener('change', custom);
  await draw();
}
