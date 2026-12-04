import { store, getPatientById, getResultForOrder } from '../store.js';
import { escapeHtml, formatCurrency, formatDate, statusCell, icons } from '../ui.js';

export function renderDashboard(container, { navigate, openOrderModal, openPatientModal }) {
  const totalPatients = store.patients.length;
  const activeOrders = store.orders.filter((o) => {
    const s = (o.status || '').toLowerCase();
    return s === 'pending' || s === 'in progress';
  });
  const completedOrders = store.orders.filter((o) => (o.status || '').toLowerCase() === 'completed').length;
  const totalCollected = store.payments
    .filter((p) => (p.status || '').toLowerCase() === 'paid')
    .reduce((sum, p) => sum + Number(p.amountPaid || 0), 0);

  const q = (store.globalSearch || '').trim().toLowerCase();
  const queueOrders = store.orders
    .filter((o) => {
      const s = (o.status || '').toLowerCase();
      return s === 'pending' || s === 'in progress';
    })
    .filter((o) => {
      if (!q) return true;
      const pName = o.patient ? `${o.patient.firstName} ${o.patient.lastName}` : '';
      const tName = o.test?.testName || '';
      return String(o.orderId).includes(q) || (o.patientId || '').toLowerCase().includes(q) || pName.toLowerCase().includes(q) || tName.toLowerCase().includes(q);
    })
    .slice(0, 8);

  const recentResults = [
    ...store.cbc.map((r) => ({ kind: 'CBC', tab: 'cbc', id: r.cbcId, orderId: r.orderId, order: r.order, updatedAt: r.updatedAt || r.createdAt })),
    ...store.urinalysis.map((r) => ({ kind: 'Urinalysis', tab: 'urinalysis', id: r.uaId, orderId: r.orderId, order: r.order, updatedAt: r.updatedAt || r.createdAt })),
    ...store.fecalysis.map((r) => ({ kind: 'Fecalysis', tab: 'fecalysis', id: r.faId, orderId: r.orderId, order: r.order, updatedAt: r.updatedAt || r.createdAt }))
  ]
    .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
    .slice(0, 6);

  container.innerHTML = `
    <div class="space-y-6 view-enter">
      <!-- Operational Metrics Strip -->
      <section class="surface-sheet grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#D7E2E5]">
        <div class="p-5">
          <div class="meta-text">Registered patients</div>
          <div class="text-[24px] font-bold text-[#0F1F24] tabular-nums mt-1">${totalPatients}</div>
          <a href="#/patients" class="meta-text text-[#0D6E6E] font-medium inline-flex items-center gap-1 mt-2 hover:underline">
            View directory ${icons.arrowRight}
          </a>
        </div>
        <div class="p-5">
          <div class="meta-text">Active lab queue</div>
          <div class="text-[24px] font-bold text-[#0F1F24] tabular-nums mt-1">${activeOrders.length}</div>
          <a href="#/orders" class="meta-text text-[#0D6E6E] font-medium inline-flex items-center gap-1 mt-2 hover:underline">
            Open order queue ${icons.arrowRight}
          </a>
        </div>
        <div class="p-5">
          <div class="meta-text">Completed orders</div>
          <div class="text-[24px] font-bold text-[#0F1F24] tabular-nums mt-1">${completedOrders}</div>
          <a href="#/results" class="meta-text text-[#0D6E6E] font-medium inline-flex items-center gap-1 mt-2 hover:underline">
            Review lab sheets ${icons.arrowRight}
          </a>
        </div>
        <div class="p-5">
          <div class="meta-text">Collected payments</div>
          <div class="text-[24px] font-bold text-[#0F1F24] tabular-nums mt-1">${escapeHtml(formatCurrency(totalCollected))}</div>
          <a href="#/billing" class="meta-text text-[#0D6E6E] font-medium inline-flex items-center gap-1 mt-2 hover:underline">
            Billing ledger ${icons.arrowRight}
          </a>
        </div>
      </section>

      <!-- Workspace Grid: Active Queue + Quick Modules -->
      <div class="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <!-- Active Lab Queue -->
        <section class="xl:col-span-2 surface-sheet overflow-hidden">
          <div class="px-5 py-4 hairline-b flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="section-title">Pending and in-progress lab orders</h2>
              <p class="meta-text mt-0.5">Orders awaiting specimen processing or result entry.</p>
            </div>
            <button type="button" id="dash-new-order-btn" class="btn-secondary text-[13px] py-1.5 px-3">
              ${icons.plus} New lab order
            </button>
          </div>
          <div class="overflow-x-auto">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Patient</th>
                  <th>Test requested</th>
                  <th>Order date</th>
                  <th>Status</th>
                  <th class="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                ${queueOrders.length ? queueOrders.map((o) => {
                  const patient = o.patient || getPatientById(o.patientId);
                  const patientName = patient ? `${patient.firstName} ${patient.lastName}` : o.patientId;
                  const testName = o.test?.testName || `Test #${o.testId}`;
                  const existingResult = getResultForOrder(o);
                  return `
                    <tr>
                      <td class="tabular-nums font-semibold whitespace-nowrap">#${escapeHtml(o.orderId)}</td>
                      <td class="whitespace-nowrap">
                        <div class="font-medium text-[#0F1F24]">${escapeHtml(patientName)}</div>
                        <div class="meta-text tabular-nums">${escapeHtml(o.patientId)}</div>
                      </td>
                      <td class="whitespace-nowrap">${escapeHtml(testName)}</td>
                      <td class="tabular-nums text-[#4A626A] whitespace-nowrap">${escapeHtml(formatDate(o.orderDate))}</td>
                      <td>${statusCell(o.status)}</td>
                      <td class="text-right whitespace-nowrap">
                        <button type="button" class="btn-inline" data-dash-order="${o.orderId}">
                          ${existingResult ? 'View result' : 'Process order'}
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('') : `
                  <tr>
                    <td colspan="6" class="py-10 text-center meta-text">No pending or in-progress orders in the queue.</td>
                  </tr>
                `}
              </tbody>
            </table>
          </div>
        </section>

        <!-- Right Column: Quick Clinical Actions & Recent Results -->
        <div class="space-y-6">
          <section class="surface-sheet p-5">
            <h2 class="section-title mb-3">Quick clinic intake</h2>
            <div class="divide-y divide-[#D7E2E5]">
              <button type="button" id="dash-add-patient-btn" class="w-full py-3 flex items-center justify-between text-left hover:text-[#0D6E6E]">
                <div>
                  <div class="font-medium text-[#0F1F24]">Register new patient</div>
                  <div class="meta-text">Auto-generates sequential PAT-### ID</div>
                </div>
                ${icons.arrowRight}
              </button>
              <a href="#/results?tab=cbc" class="py-3 flex items-center justify-between text-left no-underline text-inherit hover:text-[#0D6E6E]">
                <div>
                  <div class="font-medium text-[#0F1F24]">CBC, Urinalysis &amp; Fecalysis</div>
                  <div class="meta-text">Record sheets and printable reports</div>
                </div>
                ${icons.arrowRight}
              </a>
              <a href="#/billing" class="py-3 flex items-center justify-between text-left no-underline text-inherit hover:text-[#0D6E6E]">
                <div>
                  <div class="font-medium text-[#0F1F24]">Patient billing &amp; receipts</div>
                  <div class="meta-text">Settle charges and print statements</div>
                </div>
                ${icons.arrowRight}
              </a>
              <a href="#/copilot" class="pt-3 pb-1 flex items-center justify-between text-left no-underline text-inherit hover:text-[#0D6E6E]">
                <div>
                  <div class="font-medium text-[#0F1F24]">Clinic SOP copilot</div>
                  <div class="meta-text">Ask RAG assistant about prep &amp; ranges</div>
                </div>
                ${icons.arrowRight}
              </a>
            </div>
          </section>

          <section class="surface-sheet overflow-hidden">
            <div class="px-5 py-3.5 hairline-b flex items-center justify-between">
              <h2 class="section-title">Recent lab results</h2>
              <a href="#/results" class="meta-text text-[#0D6E6E] font-medium hover:underline">All records</a>
            </div>
            <div class="divide-y divide-[#D7E2E5]">
              ${recentResults.length ? recentResults.map((r) => {
                const order = r.order || store.orders.find((o) => Number(o.orderId) === Number(r.orderId));
                const patient = order?.patient || (order ? getPatientById(order.patientId) : null);
                const pName = patient ? `${patient.firstName} ${patient.lastName}` : (order?.patientId || `Order #${r.orderId}`);
                return `
                  <a href="#/results?tab=${r.tab}&order=${r.orderId}" class="px-5 py-3 flex items-center justify-between gap-3 no-underline text-inherit hover:bg-[#F9FBFC]">
                    <div class="min-w-0">
                      <div class="font-medium text-[#0F1F24] truncate">${escapeHtml(pName)}</div>
                      <div class="meta-text tabular-nums">${escapeHtml(r.kind)} on Order #${escapeHtml(r.orderId)}</div>
                    </div>
                    <span class="meta-text tabular-nums shrink-0">${escapeHtml(formatDate(r.updatedAt))}</span>
                  </a>
                `;
              }).join('') : `<div class="p-6 text-center meta-text">No specialized results recorded yet.</div>`}
            </div>
          </section>
        </div>
      </div>
    </div>
  `;

  document.getElementById('dash-new-order-btn')?.addEventListener('click', () => openOrderModal());
  document.getElementById('dash-add-patient-btn')?.addEventListener('click', () => openPatientModal());
  container.querySelectorAll('[data-dash-order]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const orderId = btn.getAttribute('data-dash-order');
      navigate(`#/orders?highlight=${orderId}`);
    });
  });
}

export function getDashboardMeta() {
  return {
    title: 'Clinic overview',
    ctaLabel: 'New lab order'
  };
}
