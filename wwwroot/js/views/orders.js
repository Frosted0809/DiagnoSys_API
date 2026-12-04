import { api } from '../api.js';
import { store, getPatientById, getCatalogItem, getResultForOrder } from '../store.js';
import { escapeHtml, renderMarkdown, formatDate, formatCurrency, statusCell, openDrawer, closeModal, confirmAction, showToast, icons } from '../ui.js';

let activeStatusFilter = 'All';

export function openOrderDrawer({ preselectedPatientId = '', order = null, onSaved, onOpenResult } = {}) {
  const isEdit = Boolean(order);
  const title = isEdit ? `Update lab order #${order.orderId}` : 'Create lab order';

  const patientOptions = store.patients.map((p) => {
    const selected = (order?.patientId || preselectedPatientId) === p.patientId ? 'selected' : '';
    return `<option value="${escapeHtml(p.patientId)}" ${selected}>${escapeHtml(p.patientId)} - ${escapeHtml(p.firstName)} ${escapeHtml(p.lastName)}</option>`;
  }).join('');

  const testOptions = store.catalog.map((t) => {
    const selected = Number(order?.testId) === Number(t.testId) ? 'selected' : '';
    return `<option value="${t.testId}" ${selected}>${escapeHtml(t.testName)} (${escapeHtml(formatCurrency(t.price))})</option>`;
  }).join('');

  const todayStr = new Date().toLocaleDateString('en-CA');
  const statuses = ['Pending', 'In Progress', 'Completed', 'Cancelled'];

  const html = `
    <form id="order-drawer-form" class="space-y-4">
      ${isEdit ? `
        <div class="surface-subtle rounded-lg p-3.5 text-[13px] space-y-1">
          <div><span class="meta-text">Patient:</span> <strong>${escapeHtml(order.patient ? `${order.patient.firstName} ${order.patient.lastName}` : order.patientId)}</strong></div>
          <div><span class="meta-text">Test:</span> <strong>${escapeHtml(order.test?.testName || `Test #${order.testId}`)}</strong></div>
          <div><span class="meta-text">Order date:</span> <strong class="tabular-nums">${escapeHtml(formatDate(order.orderDate))}</strong></div>
        </div>
      ` : `
        <div>
          <label for="ord-patient" class="field-label">Patient *</label>
          <select id="ord-patient" name="patientId" required class="field-input">
            <option value="">Select patient...</option>
            ${patientOptions}
          </select>
        </div>

        <div>
          <label for="ord-test" class="field-label">Laboratory test *</label>
          <select id="ord-test" name="testId" required class="field-input">
            <option value="">Select catalog test...</option>
            ${testOptions}
          </select>
        </div>

        <div>
          <label for="ord-date" class="field-label">Order date</label>
          <input id="ord-date" name="orderDate" type="date" value="${todayStr}" class="field-input tabular-nums" />
        </div>
      `}

      <div>
        <label for="ord-status" class="field-label">Order status *</label>
        <select id="ord-status" name="status" required class="field-input">
          ${statuses.map((s) => `<option value="${s}" ${(order?.status || 'Pending') === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      </div>

      ${!isEdit ? `
        <label class="flex items-center gap-2.5 text-[13px] text-[#0F1F24] pt-1 cursor-pointer">
          <input id="ord-enter-result" type="checkbox" class="w-4 h-4 accent-[#0D6E6E]" />
          <span>Proceed directly to enter laboratory results after creating order</span>
        </label>
      ` : ''}

      <div class="pt-4 hairline-t flex items-center justify-end gap-2.5">
        <button type="button" id="ord-cancel-btn" class="btn-secondary">Cancel</button>
        <button type="submit" id="ord-submit-btn" class="btn-primary">
          ${isEdit ? 'Save status' : 'Create lab order'}
        </button>
      </div>
    </form>
  `;

  openDrawer(title, html, (body) => {
    body.querySelector('#ord-cancel-btn')?.addEventListener('click', closeModal);
    body.querySelector('#order-drawer-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = body.querySelector('#ord-submit-btn');
      const fd = new FormData(e.target);

      btn.disabled = true;
      btn.textContent = isEdit ? 'Saving...' : 'Creating...';

      try {
        if (isEdit) {
          await api.orders.update(order.orderId, { status: String(fd.get('status')) });
          showToast(`Order #${order.orderId} updated.`);
          closeModal();
          if (onSaved) await onSaved();
        } else {
          const payload = {
            patientId: String(fd.get('patientId')),
            testId: parseInt(fd.get('testId'), 10),
            orderDate: String(fd.get('orderDate') || '') || null,
            status: String(fd.get('status') || 'Pending')
          };
          const created = await api.orders.create(payload);
          const proceedResult = body.querySelector('#ord-enter-result')?.checked;
          showToast(`Lab order #${created.orderId} created.`);
          closeModal();
          if (onSaved) await onSaved();

          if (proceedResult && onOpenResult) {
            await onOpenResult(created.orderId);
          }
        }
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = isEdit ? 'Save status' : 'Create lab order';
      }
    });
  });
}

export async function openAiOrderDrawer(orderId) {
  openDrawer(`AI clinical summary for Order #${orderId}`, `
    <div id="ai-order-content" class="space-y-4">
      <div id="ai-order-meta" class="flex items-center justify-between text-[13px] text-[#4A626A] pb-3 hairline-b">
        <span>Model: <strong class="text-[#0F1F24]">Connecting...</strong></span>
        <span>Streaming clinical summary</span>
      </div>
      <div id="ai-order-prose" class="ai-prose">
        <p class="meta-text">Retrieving clinic SOP references and analyzing order details...</p>
      </div>
      <div id="ai-order-sources" class="hidden pt-3 hairline-t"></div>
    </div>
  `);

  let accumulated = '';
  try {
    await api.ai.explainOrderStream(orderId, {
      onMeta: (meta) => {
        const metaEl = document.getElementById('ai-order-meta');
        if (metaEl) {
          metaEl.innerHTML = `
            <span>Model: <strong class="text-[#0F1F24]">${escapeHtml(meta.modelUsed || 'gemini')}</strong></span>
            <span>${meta.usedFallbackMode ? 'Local SOP fallback active' : 'Live RAG stream'}</span>
          `;
        }
        const sources = Array.isArray(meta.citedSources) ? meta.citedSources : [];
        const srcEl = document.getElementById('ai-order-sources');
        if (srcEl && sources.length) {
          srcEl.classList.remove('hidden');
          srcEl.innerHTML = `
            <div class="meta-text font-semibold mb-2">Cited clinic SOP sources</div>
            <ul class="space-y-1 text-[13px] text-[#0D6E6E]">
              ${sources.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}
            </ul>
          `;
        }
      },
      onDelta: (chunk) => {
        accumulated += chunk;
        const proseEl = document.getElementById('ai-order-prose');
        if (proseEl) {
          proseEl.innerHTML = renderMarkdown(accumulated);
        }
      }
    });

    if (!accumulated) {
      const proseEl = document.getElementById('ai-order-prose');
      if (proseEl) proseEl.innerHTML = '<p class="meta-text">No summary returned.</p>';
    }
  } catch (err) {
    const body = document.getElementById('ai-order-content');
    if (body) {
      body.innerHTML = `<div class="p-4 rounded-lg bg-[#FEF2F2] text-[#B91C1C] text-[13px]">Unable to generate summary: ${escapeHtml(err.message)}</div>`;
    }
  }
}

export function renderOrders(container, { reloadAndRender, openResultForOrder, query }) {
  if (query?.status) activeStatusFilter = query.status;

  const statuses = ['All', 'Pending', 'In Progress', 'Completed', 'Cancelled'];
  const q = (store.globalSearch || '').trim().toLowerCase();

  const filtered = store.orders
    .filter((o) => activeStatusFilter === 'All' || (o.status || '') === activeStatusFilter)
    .filter((o) => {
      if (!q) return true;
      const patient = o.patient || getPatientById(o.patientId);
      const pName = patient ? `${patient.firstName} ${patient.lastName}` : '';
      const tName = o.test?.testName || getCatalogItem(o.testId)?.testName || '';
      return String(o.orderId).includes(q) || (o.patientId || '').toLowerCase().includes(q) || pName.toLowerCase().includes(q) || tName.toLowerCase().includes(q);
    })
    .sort((a, b) => b.orderId - a.orderId);

  container.innerHTML = `
    <div class="space-y-4 view-enter">
      <div class="surface-sheet overflow-hidden">
        <div class="px-5 py-4 hairline-b flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="section-title">Laboratory orders</h2>
            <p class="meta-text mt-0.5 tabular-nums">${filtered.length} of ${store.orders.length} orders shown</p>
          </div>
          <div class="segmented-control overflow-x-auto max-w-full" role="tablist" aria-label="Filter orders by status">
            ${statuses.map((s) => `
              <button type="button" class="segmented-option ${activeStatusFilter === s ? 'is-selected' : ''}" data-order-filter="${s}">
                ${s}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Patient</th>
                <th>Test</th>
                <th>Price</th>
                <th>Order date</th>
                <th>Status</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map((o) => {
                const patient = o.patient || getPatientById(o.patientId);
                const patientName = patient ? `${patient.firstName} ${patient.lastName}` : o.patientId;
                const cat = o.test || getCatalogItem(o.testId);
                const testName = cat?.testName || `Test #${o.testId}`;
                const price = cat?.price != null ? formatCurrency(cat.price) : 'N/A';
                const existingResult = getResultForOrder(o);
                const highlight = query?.highlight && Number(query.highlight) === Number(o.orderId);

                return `
                  <tr class="${highlight ? 'bg-[#E6F4F4]' : ''}">
                    <td class="tabular-nums font-semibold">#${escapeHtml(o.orderId)}</td>
                    <td>
                      <div class="font-medium text-[#0F1F24]">${escapeHtml(patientName)}</div>
                      <div class="meta-text tabular-nums">${escapeHtml(o.patientId)}</div>
                    </td>
                    <td>${escapeHtml(testName)}</td>
                    <td class="tabular-nums text-[#4A626A]">${escapeHtml(price)}</td>
                    <td class="tabular-nums text-[#4A626A] whitespace-nowrap">${escapeHtml(formatDate(o.orderDate))}</td>
                    <td>${statusCell(o.status || 'Pending')}</td>
                    <td class="text-right whitespace-nowrap">
                      <div class="inline-flex items-center gap-1">
                        <button type="button" class="btn-inline" data-ord-result="${o.orderId}">
                          ${icons.file} ${existingResult ? 'View result' : 'Enter result'}
                        </button>
                        <button type="button" class="btn-inline" data-ord-ai="${o.orderId}">
                          ${icons.sparkles} AI summary
                        </button>
                        <button type="button" class="btn-inline" data-ord-edit="${o.orderId}">
                          ${icons.edit} Status
                        </button>
                        <button type="button" class="btn-inline btn-inline-danger" data-ord-delete="${o.orderId}" title="Delete order">
                          ${icons.trash}
                        </button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('') : `
                <tr>
                  <td colspan="7" class="py-12 text-center meta-text">No lab orders match the current filter.</td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-order-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeStatusFilter = btn.getAttribute('data-order-filter');
      renderOrders(container, { reloadAndRender, openResultForOrder, query: {} });
    });
  });

  container.querySelectorAll('[data-ord-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-ord-edit'));
      const order = store.orders.find((o) => Number(o.orderId) === id);
      if (order) openOrderDrawer({ order, onSaved: reloadAndRender });
    });
  });

  container.querySelectorAll('[data-ord-result]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-ord-result'));
      openResultForOrder(id);
    });
  });

  container.querySelectorAll('[data-ord-ai]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-ord-ai'));
      openAiOrderDrawer(id);
    });
  });

  container.querySelectorAll('[data-ord-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-ord-delete'));
      confirmAction(
        `Delete lab order #${id}`,
        'Orders with recorded test results or payments cannot be deleted.',
        'Delete order',
        async () => {
          await api.orders.remove(id);
          showToast(`Lab order #${id} deleted.`);
          await reloadAndRender();
        }
      );
    });
  });
}

export function getOrdersMeta() {
  return {
    title: 'Lab orders',
    ctaLabel: 'New lab order'
  };
}
