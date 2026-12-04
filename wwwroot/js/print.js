import { store, getPatientById, getPatientBillingSummary } from './store.js';
import { escapeHtml, formatCurrency, formatDate, evaluateCbc, evaluateUrinalysis, statusCell } from './ui.js';

function clinicHeaderHtml(subtitle) {
  return `
    <div style="border-bottom: 2px solid #0D6E6E; padding-bottom: 14px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end;">
      <div>
        <div style="font-family: 'Plus Jakarta Sans', sans-serif; font-size: 20px; font-weight: 700; color: #0F1F24;">DiagnoSys Clinical Laboratory</div>
        <div style="font-size: 13px; color: #4A626A; margin-top: 2px;">${escapeHtml(subtitle)}</div>
      </div>
      <div style="font-size: 12px; color: #4A626A; text-align: right;">
        Generated ${escapeHtml(new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }))}
      </div>
    </div>
  `;
}

function patientMetaHtml(record) {
  const order = record.order || store.orders.find((o) => Number(o.orderId) === Number(record.orderId));
  const patient = order?.patient || (order ? getPatientById(order.patientId) : null);
  const fullName = patient ? `${patient.firstName} ${patient.lastName}` : (order?.patientId || 'Unknown Patient');
  const sex = patient?.sex || 'N/A';
  const age = patient?.age != null ? `${patient.age} yrs` : 'N/A';

  return `
    <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 24px; background: #F4F7F8; border: 1px solid #D7E2E5; border-radius: 8px; padding: 12px 16px; margin-bottom: 18px; font-size: 13px;">
      <div><span style="color: #4A626A;">Patient ID:</span> <strong class="tabular-nums">${escapeHtml(patient?.patientId || order?.patientId || 'N/A')}</strong></div>
      <div><span style="color: #4A626A;">Order number:</span> <strong class="tabular-nums">#${escapeHtml(record.orderId)}</strong></div>
      <div><span style="color: #4A626A;">Patient name:</span> <strong>${escapeHtml(fullName)}</strong></div>
      <div><span style="color: #4A626A;">Order date:</span> <strong class="tabular-nums">${escapeHtml(formatDate(order?.orderDate || record.createdAt))}</strong></div>
      <div><span style="color: #4A626A;">Age / Sex:</span> <strong class="tabular-nums">${escapeHtml(age)} / ${escapeHtml(sex)}</strong></div>
      <div><span style="color: #4A626A;">Order status:</span> <strong>${escapeHtml(order?.status || 'Recorded')}</strong></div>
    </div>
  `;
}

const DISCLAIMER_HTML = `
  <div style="margin-top: 20px; padding-top: 12px; border-top: 1px solid #D7E2E5; font-size: 12px; color: #4A626A; line-height: 1.5;">
    Official medical interpretation must always be performed by a licensed physician. Reference ranges reflect standard adult clinic SOP guidelines.
  </div>
`;

export function buildCbcReportHtml(record) {
  const order = record.order || store.orders.find((o) => Number(o.orderId) === Number(record.orderId));
  const patient = order?.patient || (order ? getPatientById(order.patientId) : null);
  const { flags } = evaluateCbc(record, patient?.sex);

  const rows = Object.values(flags).map((f) => `
    <tr>
      <td class="font-medium text-[#0F1F24]">${escapeHtml(f.label)}</td>
      <td class="tabular-nums font-semibold">${f.value != null ? `${escapeHtml(f.value)} ${escapeHtml(f.unit)}` : 'Pending'}</td>
      <td class="tabular-nums text-[#4A626A]">${escapeHtml(f.ref)} ${escapeHtml(f.unit)}</td>
      <td>${statusCell(f.status)}</td>
    </tr>
  `).join('');

  return `
    ${clinicHeaderHtml('Complete Blood Count (CBC) Laboratory Report')}
    ${patientMetaHtml(record)}
    <table class="data-table print-table border border-[#D7E2E5]">
      <thead>
        <tr>
          <th>Parameter</th>
          <th>Observed value</th>
          <th>Reference range</th>
          <th>Flag</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
    ${DISCLAIMER_HTML}
  `;
}

export function buildUrinalysisReportHtml(record) {
  const { checks } = evaluateUrinalysis(record);
  const rows = [
    ['Appearance', record.appearance, 'Clear / Pale yellow', null],
    ['Color', record.color, 'Pale yellow to amber', null],
    ['pH', record.ph, checks.ph.ref, checks.ph.status],
    ['Specific gravity', record.specificGravity, checks.specificGravity.ref, checks.specificGravity.status],
    ['Glucose', record.glucose, 'Negative', checks.glucose.status],
    ['Protein', record.protein, 'Negative', checks.protein.status],
    ['Ketones', record.ketones, 'Negative', checks.ketones.status],
    ['Nitrites', record.nitrites, 'Negative', checks.nitrites.status],
    ['Other findings', record.otherFindings || 'None', 'None', null]
  ];

  const body = rows.map(([label, val, ref, status]) => `
    <tr>
      <td class="font-medium text-[#0F1F24]">${escapeHtml(label)}</td>
      <td class="tabular-nums font-semibold">${val != null && val !== '' ? escapeHtml(val) : 'Pending'}</td>
      <td class="tabular-nums text-[#4A626A]">${escapeHtml(ref)}</td>
      <td>${status ? statusCell(status) : '<span class="meta-text">Recorded</span>'}</td>
    </tr>
  `).join('');

  return `
    ${clinicHeaderHtml('Urinalysis Laboratory Report')}
    ${patientMetaHtml(record)}
    <table class="data-table print-table border border-[#D7E2E5]">
      <thead>
        <tr>
          <th>Parameter</th>
          <th>Observed finding</th>
          <th>Reference</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>${body}</tbody>
    </table>
    ${DISCLAIMER_HTML}
  `;
}

export function buildFecalysisReportHtml(record) {
  const rows = [
    ['Appearance', record.appearance, 'Brown'],
    ['Consistency', record.consistency, 'Formed / Soft'],
    ['Occult blood', record.occultBlood, 'Negative'],
    ['Parasite ID', record.parasiteId, 'None seen'],
    ['WBC', record.wbc, '0 to 2 / hpf'],
    ['RBC', record.rbc, '0 / hpf'],
    ['Bacteria', record.bacteria, 'Few'],
    ['Other findings', record.otherFindings || 'None', 'None']
  ];

  const body = rows.map(([label, val, ref]) => `
    <tr>
      <td class="font-medium text-[#0F1F24]">${escapeHtml(label)}</td>
      <td class="tabular-nums font-semibold">${val != null && val !== '' ? escapeHtml(val) : 'Pending'}</td>
      <td class="tabular-nums text-[#4A626A]">${escapeHtml(ref)}</td>
    </tr>
  `).join('');

  return `
    ${clinicHeaderHtml('Fecalysis Laboratory Report')}
    ${patientMetaHtml(record)}
    <table class="data-table print-table border border-[#D7E2E5]">
      <thead>
        <tr>
          <th>Parameter</th>
          <th>Observed finding</th>
          <th>Reference</th>
        </tr>
      </thead>
      <tbody>${body}</tbody>
    </table>
    ${DISCLAIMER_HTML}
  `;
}

export function buildBillingReceiptHtml(patientId) {
  const patient = getPatientById(patientId);
  const summary = getPatientBillingSummary(patientId);
  const fullName = patient ? `${patient.firstName} ${patient.lastName}` : patientId;

  const itemRows = summary.items.length
    ? summary.items.map((item) => `
      <tr>
        <td class="tabular-nums">#${escapeHtml(item.orderId)}</td>
        <td>${escapeHtml(item.testName)}</td>
        <td class="tabular-nums">${escapeHtml(formatDate(item.orderDate))}</td>
        <td class="tabular-nums text-right font-medium">${escapeHtml(formatCurrency(item.price))}</td>
      </tr>
    `).join('')
    : `<tr><td colspan="4" class="text-center text-[#4A626A] py-4">No billable lab orders recorded.</td></tr>`;

  const paymentRows = summary.payments.length
    ? summary.payments.map((p) => `
      <tr>
        <td class="tabular-nums">#${escapeHtml(p.paymentId)} (Order #${escapeHtml(p.orderId)})</td>
        <td>${escapeHtml(p.paymentMethod)}</td>
        <td class="tabular-nums">${escapeHtml(formatDate(p.paymentDate))}</td>
        <td class="tabular-nums">${escapeHtml(p.receiptNumber || 'N/A')}</td>
        <td>${statusCell(p.status)}</td>
        <td class="tabular-nums text-right font-medium">${escapeHtml(formatCurrency(p.amountPaid))}</td>
      </tr>
    `).join('')
    : `<tr><td colspan="6" class="text-center text-[#4A626A] py-4">No payments recorded yet.</td></tr>`;

  return `
    ${clinicHeaderHtml('Patient Billing Statement & Official Receipt')}
    <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 24px; background: #F4F7F8; border: 1px solid #D7E2E5; border-radius: 8px; padding: 12px 16px; margin-bottom: 18px; font-size: 13px;">
      <div><span style="color: #4A626A;">Patient ID:</span> <strong class="tabular-nums">${escapeHtml(patientId)}</strong></div>
      <div><span style="color: #4A626A;">Contact:</span> <strong class="tabular-nums">${escapeHtml(patient?.contact || 'N/A')}</strong></div>
      <div><span style="color: #4A626A;">Patient name:</span> <strong>${escapeHtml(fullName)}</strong></div>
      <div><span style="color: #4A626A;">Address:</span> <strong>${escapeHtml(patient?.address || 'N/A')}</strong></div>
    </div>

    <div style="font-size: 14px; font-weight: 600; margin-bottom: 8px;">Itemized laboratory charges</div>
    <table class="data-table print-table border border-[#D7E2E5]">
      <thead>
        <tr>
          <th>Order</th>
          <th>Laboratory test</th>
          <th>Order date</th>
          <th class="text-right">Amount</th>
        </tr>
      </thead>
      <tbody>${itemRows}</tbody>
    </table>

    <div style="font-size: 14px; font-weight: 600; margin: 18px 0 8px;">Recorded payments</div>
    <table class="data-table print-table border border-[#D7E2E5]">
      <thead>
        <tr>
          <th>Payment</th>
          <th>Method</th>
          <th>Date</th>
          <th>Receipt #</th>
          <th>Status</th>
          <th class="text-right">Amount paid</th>
        </tr>
      </thead>
      <tbody>${paymentRows}</tbody>
    </table>

    <div style="margin-top: 18px; display: flex; justify-content: flex-end;">
      <div style="width: 280px; border: 1px solid #D7E2E5; border-radius: 8px; padding: 12px 16px; background: #F4F7F8; font-size: 13px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
          <span style="color: #4A626A;">Total billed</span>
          <strong class="tabular-nums">${escapeHtml(formatCurrency(summary.totalBilled))}</strong>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
          <span style="color: #4A626A;">Total settled</span>
          <strong class="tabular-nums">${escapeHtml(formatCurrency(summary.totalPaid))}</strong>
        </div>
        <div style="display: flex; justify-content: space-between; border-top: 1px solid #D7E2E5; padding-top: 8px; font-size: 15px;">
          <strong>Remaining balance</strong>
          <strong class="tabular-nums" style="color: ${summary.balance > 0 ? '#B91C1C' : '#15803D'};">${escapeHtml(formatCurrency(summary.balance))}</strong>
        </div>
      </div>
    </div>
  `;
}

export function triggerPrint(html) {
  const sheet = document.getElementById('print-sheet');
  if (!sheet) return;
  sheet.innerHTML = html;
  window.print();
}
