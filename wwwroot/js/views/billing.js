import { api } from '../api.js';
import { store, getPatientById, getCatalogItem, getPatientBillingSummary } from '../store.js';
import {
  escapeHtml,
  formatCurrency,
  formatDate,
  statusCell,
  openDrawer,
  closeModal,
  confirmAction,
  showToast,
  icons
} from '../ui.js';
import { buildBillingReceiptHtml, triggerPrint } from '../print.js';

let activeMode = 'ledger';
let selectedPatientId = '';

export function openPaymentDrawer({ payment = null, preselectedOrderId = '', onSaved } = {}) {
  const isEdit = Boolean(payment);
  const title = isEdit ? `Edit payment #${payment.paymentId}` : 'Record payment';

  const orderOptions = store.orders
    .filter((o) => (o.status || '').toLowerCase() !== 'cancelled')
    .sort((a, b) => b.orderId - a.orderId)
    .map((o) => {
      const pt = o.patient || getPatientById(o.patientId);
      const pName = pt ? `${pt.firstName} ${pt.lastName}` : o.patientId;
      const cat = o.test || getCatalogItem(o.testId);
      const price = cat?.price != null ? formatCurrency(cat.price) : '';
      const selected = Number(payment?.orderId || preselectedOrderId) === Number(o.orderId) ? 'selected' : '';
      return `<option value="${o.orderId}" data-price="${cat?.price ?? ''}" ${selected}>#${o.orderId} - ${escapeHtml(pName)} (${escapeHtml(cat?.testName || `Test #${o.testId}`)} ${price})</option>`;
    }).join('');

  const methods = ['Cash', 'Card', 'GCash', 'Bank Transfer', 'Insurance'];
  const statuses = ['Paid', 'Pending', 'Refunded'];

  const html = `
    <form id="payment-drawer-form" class="space-y-4">
      ${isEdit ? `
        <div class="surface-subtle rounded-lg p-3.5 text-[13px]">
          <span class="meta-text">Order:</span> <strong class="tabular-nums">#${escapeHtml(payment.orderId)}</strong>
        </div>
      ` : `
        <div>
          <label for="pay-order" class="field-label">Lab order *</label>
          <select id="pay-order" name="orderId" required class="field-input">
            <option value="">Select lab order...</option>
            ${orderOptions}
          </select>
        </div>
      `}

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label for="pay-amount" class="field-label">Amount paid (₱) *</label>
          <input id="pay-amount" name="amountPaid" type="number" step="0.01" min="0.01" required class="field-input tabular-nums" value="${payment?.amountPaid ?? ''}" placeholder="250.00" />
        </div>
        <div>
          <label for="pay-method" class="field-label">Payment method *</label>
          <select id="pay-method" name="paymentMethod" required class="field-input">
            ${methods.map((m) => `<option value="${m}" ${(payment?.paymentMethod || 'Cash') === m ? 'selected' : ''}>${m}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label for="pay-status" class="field-label">Status *</label>
          <select id="pay-status" name="status" required class="field-input">
            ${statuses.map((s) => `<option value="${s}" ${(payment?.status || 'Paid') === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="pay-receipt" class="field-label">Receipt number</label>
          <input id="pay-receipt" name="receiptNumber" type="text" class="field-input tabular-nums" value="${escapeHtml(payment?.receiptNumber || '')}" placeholder="OR-2026-0001" />
        </div>
      </div>

      <div class="pt-4 hairline-t flex items-center justify-end gap-2.5">
        <button type="button" id="pay-cancel-btn" class="btn-secondary">Cancel</button>
        <button type="submit" id="pay-submit-btn" class="btn-primary">
          ${isEdit ? 'Save changes' : 'Record payment'}
        </button>
      </div>
    </form>
  `;

  openDrawer(title, html, (body) => {
    body.querySelector('#pay-cancel-btn')?.addEventListener('click', closeModal);

    if (!isEdit) {
      const orderSelect = body.querySelector('#pay-order');
      const amountInput = body.querySelector('#pay-amount');
      const fillPrice = () => {
        const opt = orderSelect?.selectedOptions?.[0];
        const p = opt?.getAttribute('data-price');
        if (p && (!amountInput.value || amountInput.dataset.autofilled === 'true')) {
          amountInput.value = Number(p).toFixed(2);
          amountInput.dataset.autofilled = 'true';
        }
      };
      orderSelect?.addEventListener('change', fillPrice);
      amountInput?.addEventListener('input', () => {
        amountInput.dataset.autofilled = 'false';
      });
      if (preselectedOrderId) fillPrice();
    }

    body.querySelector('#payment-drawer-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = body.querySelector('#pay-submit-btn');
      const fd = new FormData(e.target);

      const payload = {
        amountPaid: parseFloat(fd.get('amountPaid')),
        paymentMethod: String(fd.get('paymentMethod')),
        status: String(fd.get('status')),
        receiptNumber: String(fd.get('receiptNumber') || '').trim() || null
      };
      if (!isEdit) {
        payload.orderId = parseInt(fd.get('orderId'), 10);
      }

      btn.disabled = true;
      btn.textContent = 'Saving...';
      try {
        if (isEdit) {
          await api.payments.update(payment.paymentId, payload);
          showToast(`Payment #${payment.paymentId} updated.`);
        } else {
          await api.payments.create(payload);
          showToast('Payment recorded.');
        }
        closeModal();
        if (onSaved) await onSaved();
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = isEdit ? 'Save changes' : 'Record payment';
      }
    });
  });
}

export function renderBilling(container, { reloadAndRender, query }) {
  if (query?.mode === 'statements' || query?.mode === 'ledger') {
    activeMode = query.mode;
  }
  if (query?.patient) {
    selectedPatientId = query.patient;
    activeMode = 'statements';
  }
  if (!selectedPatientId && store.patients.length) {
    selectedPatientId = store.patients[0].patientId;
  }

  const q = (store.globalSearch || '').trim().toLowerCase();

  let bodyContent = '';

  if (activeMode === 'ledger') {
    const filtered = store.payments
      .filter((p) => {
        if (!q) return true;
        const pt = p.order?.patient || (p.order ? getPatientById(p.order.patientId) : null);
        const pName = pt ? `${pt.firstName} ${pt.lastName}` : '';
        return (
          String(p.paymentId).includes(q) ||
          String(p.orderId).includes(q) ||
          (p.receiptNumber || '').toLowerCase().includes(q) ||
          pName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.paymentId - a.paymentId);

    bodyContent = `
      <div class="overflow-x-auto">
        <table class="data-table">
          <thead>
            <tr>
              <th>Payment</th>
              <th>Order / Patient</th>
              <th>Test</th>
              <th>Method</th>
              <th>Receipt #</th>
              <th>Date</th>
              <th>Status</th>
              <th class="text-right">Amount</th>
              <th class="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.length ? filtered.map((p) => {
              const order = p.order || store.orders.find((o) => Number(o.orderId) === Number(p.orderId));
              const patient = order?.patient || (order ? getPatientById(order.patientId) : null);
              const pName = patient ? `${patient.firstName} ${patient.lastName}` : (order?.patientId || 'Unknown');
              const cat = order?.test || (order ? getCatalogItem(order.testId) : null);
              return `
                <tr>
                  <td class="tabular-nums font-semibold">#${escapeHtml(p.paymentId)}</td>
                  <td>
                    <div class="font-medium text-[#0F1F24]">${escapeHtml(pName)}</div>
                    <div class="meta-text tabular-nums">Order #${escapeHtml(p.orderId)}</div>
                  </td>
                  <td>${escapeHtml(cat?.testName || `Test #${order?.testId || '?'}`)}</td>
                  <td>${escapeHtml(p.paymentMethod)}</td>
                  <td class="tabular-nums text-[#4A626A]">${escapeHtml(p.receiptNumber || 'N/A')}</td>
                  <td class="tabular-nums text-[#4A626A] whitespace-nowrap">${escapeHtml(formatDate(p.paymentDate))}</td>
                  <td>${statusCell(p.status)}</td>
                  <td class="tabular-nums text-right font-semibold">${escapeHtml(formatCurrency(p.amountPaid))}</td>
                  <td class="text-right whitespace-nowrap">
                    <div class="inline-flex items-center gap-1">
                      <button type="button" class="btn-inline" data-pay-edit="${p.paymentId}">${icons.edit} Edit</button>
                      <button type="button" class="btn-inline btn-inline-danger" data-pay-del="${p.paymentId}">${icons.trash}</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('') : `<tr><td colspan="9" class="py-12 text-center meta-text">No payment records found.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  } else {
    const patient = getPatientById(selectedPatientId);
    const summary = selectedPatientId ? getPatientBillingSummary(selectedPatientId) : null;

    bodyContent = `
      <div class="p-5 space-y-6">
        <div class="flex flex-wrap items-end justify-between gap-4 pb-5 hairline-b">
          <div class="w-full sm:w-80">
            <label for="stmt-patient-select" class="field-label">Select patient for statement</label>
            <select id="stmt-patient-select" class="field-input">
              ${store.patients.map((p) => `
                <option value="${escapeHtml(p.patientId)}" ${p.patientId === selectedPatientId ? 'selected' : ''}>
                  ${escapeHtml(p.patientId)} - ${escapeHtml(p.firstName)} ${escapeHtml(p.lastName)}
                </option>
              `).join('')}
            </select>
          </div>
          ${patient ? `
            <div class="flex items-center gap-2.5">
              <button type="button" id="stmt-print-btn" class="btn-secondary">${icons.printer} Print receipt</button>
            </div>
          ` : ''}
        </div>

        ${patient && summary ? `
          <div class="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#D7E2E5] border border-[#D7E2E5] rounded-lg">
            <div class="p-4">
              <div class="meta-text">Total billed</div>
              <div class="text-[20px] font-bold tabular-nums mt-0.5">${escapeHtml(formatCurrency(summary.totalBilled))}</div>
            </div>
            <div class="p-4">
              <div class="meta-text">Settled payments</div>
              <div class="text-[20px] font-bold tabular-nums text-[#15803D] mt-0.5">${escapeHtml(formatCurrency(summary.totalPaid))}</div>
            </div>
            <div class="p-4">
              <div class="meta-text">Outstanding balance</div>
              <div class="text-[20px] font-bold tabular-nums ${summary.balance > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'} mt-0.5">
                ${escapeHtml(formatCurrency(summary.balance))}
              </div>
            </div>
          </div>

          <div class="border border-[#D7E2E5] rounded-lg overflow-hidden">
            <div class="px-4 py-3 surface-subtle hairline-b font-semibold text-[14px]">Itemized test charges</div>
            <div class="overflow-x-auto">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Laboratory test</th>
                    <th>Order date</th>
                    <th>Order status</th>
                    <th class="text-right">Price</th>
                    <th class="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  ${summary.items.length ? summary.items.map((item) => `
                    <tr>
                      <td class="tabular-nums font-semibold">#${escapeHtml(item.orderId)}</td>
                      <td>${escapeHtml(item.testName)}</td>
                      <td class="tabular-nums text-[#4A626A]">${escapeHtml(formatDate(item.orderDate))}</td>
                      <td>${statusCell(item.status)}</td>
                      <td class="tabular-nums text-right font-medium">${escapeHtml(formatCurrency(item.price))}</td>
                      <td class="text-right">
                        <button type="button" class="btn-inline" data-stmt-pay="${item.orderId}">${icons.plus} Pay order</button>
                      </td>
                    </tr>
                  `).join('') : `<tr><td colspan="6" class="py-8 text-center meta-text">No active lab orders for this patient.</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>
        ` : `<div class="py-12 text-center meta-text">Register a patient to view billing statements.</div>`}
      </div>
    `;
  }

  container.innerHTML = `
    <div class="space-y-4 view-enter">
      <div class="surface-sheet overflow-hidden">
        <div class="px-5 py-4 hairline-b flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="section-title">${activeMode === 'ledger' ? 'Payments ledger' : 'Patient billing statement'}</h2>
            <p class="meta-text mt-0.5">Track clinic receipts, payment methods, and patient balances in PHP.</p>
          </div>
          <div class="segmented-control" role="tablist" aria-label="Billing mode">
            <button type="button" class="segmented-option ${activeMode === 'ledger' ? 'is-selected' : ''}" data-bill-mode="ledger">Payments ledger</button>
            <button type="button" class="segmented-option ${activeMode === 'statements' ? 'is-selected' : ''}" data-bill-mode="statements">Patient statements</button>
          </div>
        </div>
        ${bodyContent}
      </div>
    </div>
  `;

  container.querySelectorAll('[data-bill-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMode = btn.getAttribute('data-bill-mode');
      renderBilling(container, { reloadAndRender, query: {} });
    });
  });

  document.getElementById('stmt-patient-select')?.addEventListener('change', (e) => {
    selectedPatientId = e.target.value;
    renderBilling(container, { reloadAndRender, query: {} });
  });

  document.getElementById('stmt-print-btn')?.addEventListener('click', () => {
    if (selectedPatientId) {
      triggerPrint(buildBillingReceiptHtml(selectedPatientId));
    }
  });

  container.querySelectorAll('[data-stmt-pay]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const orderId = Number(btn.getAttribute('data-stmt-pay'));
      openPaymentDrawer({ preselectedOrderId: orderId, onSaved: reloadAndRender });
    });
  });

  container.querySelectorAll('[data-pay-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-pay-edit'));
      const payment = store.payments.find((p) => Number(p.paymentId) === id);
      if (payment) openPaymentDrawer({ payment, onSaved: reloadAndRender });
    });
  });

  container.querySelectorAll('[data-pay-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-pay-del'));
      confirmAction(
        `Delete payment #${id}`,
        'Are you sure you want to remove this payment entry from the ledger?',
        'Delete payment',
        async () => {
          await api.payments.remove(id);
          showToast(`Payment #${id} deleted.`);
          await reloadAndRender();
        }
      );
    });
  });
}

export function getBillingMeta() {
  return {
    title: 'Billing & payments',
    ctaLabel: 'Record payment'
  };
}
