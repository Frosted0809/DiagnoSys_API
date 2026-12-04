import { api } from '../api.js';
import { store, getPatientById } from '../store.js';
import {
  escapeHtml,
  formatDate,
  statusCell,
  openDrawer,
  openModal,
  closeModal,
  confirmAction,
  showToast,
  evaluateCbc,
  evaluateUrinalysis,
  icons
} from '../ui.js';
import {
  buildCbcReportHtml,
  buildUrinalysisReportHtml,
  buildFecalysisReportHtml,
  triggerPrint
} from '../print.js';
import { openAiOrderDrawer } from './orders.js';

let activeTab = 'cbc';

const TAB_CONFIG = {
  cbc: { label: 'CBC', testId: 1, title: 'Complete blood count (CBC) records' },
  urinalysis: { label: 'Urinalysis', testId: 2, title: 'Urinalysis records' },
  fecalysis: { label: 'Fecalysis', testId: 3, title: 'Fecalysis records' }
};

function resolveOrderAndPatient(record) {
  const order = record.order || store.orders.find((o) => Number(o.orderId) === Number(record.orderId));
  const patient = order?.patient || (order ? getPatientById(order.patientId) : null);
  return { order, patient };
}

function numOrNull(val) {
  if (val === '' || val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isNaN(n) ? null : n;
}

function intOrNull(val) {
  if (val === '' || val === null || val === undefined) return null;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? null : n;
}

function strOrNull(val) {
  const s = String(val ?? '').trim();
  return s === '' ? null : s;
}

export function openResultReportModal(type, record) {
  let reportHtml = '';
  let title = 'Laboratory Report';

  if (type === 'cbc') {
    reportHtml = buildCbcReportHtml(record);
    title = `CBC Report - Order #${record.orderId}`;
  } else if (type === 'urinalysis') {
    reportHtml = buildUrinalysisReportHtml(record);
    title = `Urinalysis Report - Order #${record.orderId}`;
  } else {
    reportHtml = buildFecalysisReportHtml(record);
    title = `Fecalysis Report - Order #${record.orderId}`;
  }

  openModal(
    title,
    `<div class="space-y-4">${reportHtml}</div>`,
    `
      <button type="button" id="rep-ai-btn" class="btn-secondary">${icons.sparkles} AI summary</button>
      <button type="button" id="rep-print-btn" class="btn-primary">${icons.printer} Print report</button>
    `,
    () => {
      document.getElementById('rep-print-btn')?.addEventListener('click', () => triggerPrint(reportHtml));
      document.getElementById('rep-ai-btn')?.addEventListener('click', () => {
        closeModal();
        openAiOrderDrawer(record.orderId);
      });
    }
  );
}

export function openResultFormDrawer(type, { record = null, preselectedOrderId = null, onSaved } = {}) {
  const isEdit = Boolean(record);
  const cfg = TAB_CONFIG[type];
  const title = isEdit
    ? `Edit ${cfg.label} result (Order #${record.orderId})`
    : `Record ${cfg.label} result`;

  const existingOrderIds = new Set(
    (type === 'cbc' ? store.cbc : type === 'urinalysis' ? store.urinalysis : store.fecalysis).map((r) => Number(r.orderId))
  );

  const eligibleOrders = store.orders.filter(
    (o) => Number(o.testId) === cfg.testId && (!existingOrderIds.has(Number(o.orderId)) || Number(o.orderId) === Number(preselectedOrderId))
  );

  const orderSelectHtml = isEdit
    ? `
      <div class="surface-subtle rounded-lg p-3.5 text-[13px] mb-4">
        <span class="meta-text">Order:</span> <strong class="tabular-nums">#${escapeHtml(record.orderId)}</strong>
      </div>
    `
    : `
      <div class="mb-4">
        <label for="res-order-id" class="field-label">Lab order (${escapeHtml(cfg.label)}) *</label>
        <select id="res-order-id" name="orderId" required class="field-input">
          <option value="">Select eligible order...</option>
          ${eligibleOrders.map((o) => {
            const pt = o.patient || getPatientById(o.patientId);
            const pName = pt ? `${pt.firstName} ${pt.lastName}` : o.patientId;
            const selected = Number(preselectedOrderId) === Number(o.orderId) ? 'selected' : '';
            return `<option value="${o.orderId}" ${selected}>#${o.orderId} - ${escapeHtml(pName)} (${escapeHtml(formatDate(o.orderDate))})</option>`;
          }).join('')}
        </select>
        ${eligibleOrders.length === 0 ? `<p class="meta-text text-[#B45309] mt-1.5">All ${escapeHtml(cfg.label)} orders already have results recorded. Create a new ${escapeHtml(cfg.label)} order first.</p>` : ''}
      </div>
    `;

  let fieldsHtml = '';

  if (type === 'cbc') {
    const r = record || {};
    fieldsHtml = `
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
        <div><label class="field-label">WBC (x10^9/L)</label><input name="wbc" type="number" step="0.01" class="field-input tabular-nums" value="${r.wbc ?? ''}" placeholder="6.80" /></div>
        <div><label class="field-label">RBC (x10^12/L)</label><input name="rbc" type="number" step="0.01" class="field-input tabular-nums" value="${r.rbc ?? ''}" placeholder="4.90" /></div>
        <div><label class="field-label">Hemoglobin (g/dL)</label><input name="hemoglobin" type="number" step="0.01" class="field-input tabular-nums" value="${r.hemoglobin ?? ''}" placeholder="14.20" /></div>
        <div><label class="field-label">Hematocrit (%)</label><input name="hematocrit" type="number" step="0.01" class="field-input tabular-nums" value="${r.hematocrit ?? ''}" placeholder="42.50" /></div>
        <div><label class="field-label">Platelets (x10^9/L)</label><input name="platelets" type="number" step="1" class="field-input tabular-nums" value="${r.platelets ?? ''}" placeholder="260" /></div>
        <div><label class="field-label">MCV (fL)</label><input name="mcv" type="number" step="1" class="field-input tabular-nums" value="${r.mcv ?? ''}" placeholder="88" /></div>
        <div><label class="field-label">MCH (pg)</label><input name="mch" type="number" step="1" class="field-input tabular-nums" value="${r.mch ?? ''}" placeholder="30" /></div>
        <div><label class="field-label">Neutrophils (%)</label><input name="neutrophils" type="number" step="0.01" class="field-input tabular-nums" value="${r.neutrophils ?? ''}" placeholder="58.0" /></div>
        <div><label class="field-label">Lymphocytes (%)</label><input name="lymphocytes" type="number" step="0.01" class="field-input tabular-nums" value="${r.lymphocytes ?? ''}" placeholder="32.0" /></div>
        <div><label class="field-label">Monocytes (%)</label><input name="monocytes" type="number" step="0.01" class="field-input tabular-nums" value="${r.monocytes ?? ''}" placeholder="6.0" /></div>
        <div><label class="field-label">Eosinophils (%)</label><input name="eosinophils" type="number" step="0.01" class="field-input tabular-nums" value="${r.eosinophils ?? ''}" placeholder="3.0" /></div>
        <div><label class="field-label">Basophils (%)</label><input name="basophils" type="number" step="0.01" class="field-input tabular-nums" value="${r.basophils ?? ''}" placeholder="1.0" /></div>
      </div>
    `;
  } else if (type === 'urinalysis') {
    const r = record || {};
    fieldsHtml = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div><label class="field-label">Appearance</label><input name="appearance" type="text" class="field-input" value="${escapeHtml(r.appearance || '')}" placeholder="Clear, Slightly Turbid" /></div>
        <div><label class="field-label">Color</label><input name="color" type="text" class="field-input" value="${escapeHtml(r.color || '')}" placeholder="Pale Yellow, Amber" /></div>
        <div><label class="field-label">pH</label><input name="ph" type="number" step="0.1" class="field-input tabular-nums" value="${r.ph ?? ''}" placeholder="6.0" /></div>
        <div><label class="field-label">Specific gravity</label><input name="specificGravity" type="number" step="0.001" class="field-input tabular-nums" value="${r.specificGravity ?? ''}" placeholder="1.015" /></div>
        <div><label class="field-label">Glucose</label><input name="glucose" type="text" class="field-input" value="${escapeHtml(r.glucose ?? (isEdit ? '' : 'Negative'))}" /></div>
        <div><label class="field-label">Protein</label><input name="protein" type="text" class="field-input" value="${escapeHtml(r.protein ?? (isEdit ? '' : 'Negative'))}" /></div>
        <div><label class="field-label">Ketones</label><input name="ketones" type="text" class="field-input" value="${escapeHtml(r.ketones ?? (isEdit ? '' : 'Negative'))}" /></div>
        <div><label class="field-label">Nitrites</label><input name="nitrites" type="text" class="field-input" value="${escapeHtml(r.nitrites ?? (isEdit ? '' : 'Negative'))}" /></div>
      </div>
      <div class="mt-3.5">
        <label class="field-label">Other findings</label>
        <textarea name="otherFindings" rows="2" class="field-input" placeholder="None, occasional epithelial cells...">${escapeHtml(r.otherFindings || '')}</textarea>
      </div>
    `;
  } else {
    const r = record || {};
    fieldsHtml = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div><label class="field-label">Appearance</label><input name="appearance" type="text" class="field-input" value="${escapeHtml(r.appearance || '')}" placeholder="Brown, Yellow" /></div>
        <div><label class="field-label">Consistency</label><input name="consistency" type="text" class="field-input" value="${escapeHtml(r.consistency || '')}" placeholder="Formed, Soft, Watery" /></div>
        <div><label class="field-label">Occult blood</label><input name="occultBlood" type="text" class="field-input" value="${escapeHtml(r.occultBlood ?? (isEdit ? '' : 'Negative'))}" /></div>
        <div><label class="field-label">Parasite ID</label><input name="parasiteId" type="text" class="field-input" value="${escapeHtml(r.parasiteId ?? (isEdit ? '' : 'None seen'))}" /></div>
        <div><label class="field-label">WBC (/hpf)</label><input name="wbc" type="text" class="field-input tabular-nums" value="${escapeHtml(r.wbc || '')}" placeholder="0-2/hpf" /></div>
        <div><label class="field-label">RBC (/hpf)</label><input name="rbc" type="text" class="field-input tabular-nums" value="${escapeHtml(r.rbc || '')}" placeholder="0/hpf" /></div>
        <div class="sm:col-span-2"><label class="field-label">Bacteria</label><input name="bacteria" type="text" class="field-input" value="${escapeHtml(r.bacteria || '')}" placeholder="Few, Moderate, Abundant" /></div>
      </div>
      <div class="mt-3.5">
        <label class="field-label">Other findings</label>
        <textarea name="otherFindings" rows="2" class="field-input" placeholder="No ova or parasites seen...">${escapeHtml(r.otherFindings || '')}</textarea>
      </div>
    `;
  }

  const html = `
    <form id="result-drawer-form" class="space-y-4">
      ${orderSelectHtml}
      ${fieldsHtml}

      ${!isEdit ? `
        <label class="flex items-center gap-2.5 text-[13px] text-[#0F1F24] pt-2 cursor-pointer">
          <input id="res-mark-completed" type="checkbox" checked class="w-4 h-4 accent-[#0D6E6E]" />
          <span>Mark linked lab order as Completed upon saving</span>
        </label>
      ` : ''}

      <div class="pt-4 hairline-t flex items-center justify-end gap-2.5">
        <button type="button" id="res-cancel-btn" class="btn-secondary">Cancel</button>
        <button type="submit" id="res-submit-btn" class="btn-primary" ${!isEdit && eligibleOrders.length === 0 ? 'disabled' : ''}>
          ${isEdit ? 'Save changes' : 'Save lab result'}
        </button>
      </div>
    </form>
  `;

  openDrawer(title, html, (body) => {
    body.querySelector('#res-cancel-btn')?.addEventListener('click', closeModal);
    body.querySelector('#result-drawer-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = body.querySelector('#res-submit-btn');
      const fd = new FormData(e.target);

      let payload = {};
      if (!isEdit) {
        payload.orderId = parseInt(fd.get('orderId'), 10);
      }

      if (type === 'cbc') {
        payload = {
          ...payload,
          wbc: numOrNull(fd.get('wbc')),
          rbc: numOrNull(fd.get('rbc')),
          hemoglobin: numOrNull(fd.get('hemoglobin')),
          hematocrit: numOrNull(fd.get('hematocrit')),
          platelets: intOrNull(fd.get('platelets')),
          mcv: intOrNull(fd.get('mcv')),
          mch: intOrNull(fd.get('mch')),
          neutrophils: numOrNull(fd.get('neutrophils')),
          lymphocytes: numOrNull(fd.get('lymphocytes')),
          monocytes: numOrNull(fd.get('monocytes')),
          eosinophils: numOrNull(fd.get('eosinophils')),
          basophils: numOrNull(fd.get('basophils'))
        };
      } else if (type === 'urinalysis') {
        payload = {
          ...payload,
          appearance: strOrNull(fd.get('appearance')),
          color: strOrNull(fd.get('color')),
          ph: numOrNull(fd.get('ph')),
          specificGravity: numOrNull(fd.get('specificGravity')),
          glucose: strOrNull(fd.get('glucose')),
          protein: strOrNull(fd.get('protein')),
          ketones: strOrNull(fd.get('ketones')),
          nitrites: strOrNull(fd.get('nitrites')),
          otherFindings: strOrNull(fd.get('otherFindings'))
        };
      } else {
        payload = {
          ...payload,
          appearance: strOrNull(fd.get('appearance')),
          consistency: strOrNull(fd.get('consistency')),
          occultBlood: strOrNull(fd.get('occultBlood')),
          parasiteId: strOrNull(fd.get('parasiteId')),
          wbc: strOrNull(fd.get('wbc')),
          rbc: strOrNull(fd.get('rbc')),
          bacteria: strOrNull(fd.get('bacteria')),
          otherFindings: strOrNull(fd.get('otherFindings'))
        };
      }

      btn.disabled = true;
      btn.textContent = 'Saving...';

      try {
        if (isEdit) {
          if (type === 'cbc') await api.cbc.update(record.cbcId, payload);
          else if (type === 'urinalysis') await api.urinalysis.update(record.uaId, payload);
          else await api.fecalysis.update(record.faId, payload);
          showToast(`${cfg.label} result updated.`);
        } else {
          if (type === 'cbc') await api.cbc.create(payload);
          else if (type === 'urinalysis') await api.urinalysis.create(payload);
          else await api.fecalysis.create(payload);

          if (body.querySelector('#res-mark-completed')?.checked && payload.orderId) {
            await api.orders.update(payload.orderId, { status: 'Completed' });
          }
          showToast(`${cfg.label} result recorded.`);
        }
        closeModal();
        if (onSaved) await onSaved();
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = isEdit ? 'Save changes' : 'Save lab result';
      }
    });
  });
}

export async function routeOrderToResult(orderId, { onSaved } = {}) {
  try {
    const info = await api.orders.resultInfo(orderId);
    if (!info.hasSpecializedResultTable) {
      openModal(
        `Order #${orderId} result routing`,
        `
          <p class="body-text text-[#0F1F24] mb-2">
            <strong>${escapeHtml(info.testDisplayName)}</strong> does not have a dedicated specialized result table yet.
          </p>
          <p class="meta-text">
            Manage progress using the Lab orders status control (Pending, In Progress, Completed), or ask the Clinic SOP copilot for preparation guidelines.
          </p>
        `,
        `<button type="button" id="info-close-btn" class="btn-primary">Got it</button>`,
        () => {
          document.getElementById('info-close-btn')?.addEventListener('click', closeModal);
        }
      );
      return;
    }

    const type = Number(info.testId) === 1 ? 'cbc' : Number(info.testId) === 2 ? 'urinalysis' : 'fecalysis';
    if (info.hasResultRecorded) {
      const list = type === 'cbc' ? store.cbc : type === 'urinalysis' ? store.urinalysis : store.fecalysis;
      const existing = list.find((r) => Number(r.orderId) === Number(orderId));
      if (existing) {
        openResultReportModal(type, existing);
        return;
      }
    }

    openResultFormDrawer(type, { preselectedOrderId: orderId, onSaved });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

export function getActiveResultsTab() {
  return activeTab;
}

export function renderResults(container, { reloadAndRender, query }) {
  if (query?.tab && TAB_CONFIG[query.tab]) {
    activeTab = query.tab;
  }

  const q = (store.globalSearch || '').trim().toLowerCase();
  const cfg = TAB_CONFIG[activeTab];
  const rawList = activeTab === 'cbc' ? store.cbc : activeTab === 'urinalysis' ? store.urinalysis : store.fecalysis;

  const filtered = rawList
    .filter((r) => {
      if (!q) return true;
      const { order, patient } = resolveOrderAndPatient(r);
      const pName = patient ? `${patient.firstName} ${patient.lastName}` : '';
      return String(r.orderId).includes(q) || (order?.patientId || '').toLowerCase().includes(q) || pName.toLowerCase().includes(q);
    })
    .sort((a, b) => Number(b.orderId) - Number(a.orderId));

  let theadHtml = '';
  let tbodyHtml = '';

  if (activeTab === 'cbc') {
    theadHtml = `
      <tr>
        <th>Order</th>
        <th>Patient</th>
        <th>Date</th>
        <th>WBC</th>
        <th>RBC</th>
        <th>Hb</th>
        <th>HCT</th>
        <th>Platelets</th>
        <th>MCV / MCH</th>
        <th>SOP flag</th>
        <th class="text-right">Actions</th>
      </tr>
    `;
    tbodyHtml = filtered.length ? filtered.map((r) => {
      const { order, patient } = resolveOrderAndPatient(r);
      const pName = patient ? `${patient.firstName} ${patient.lastName}` : (order?.patientId || 'Unknown');
      const { abnormalCount } = evaluateCbc(r, patient?.sex);
      const highlight = query?.order && Number(query.order) === Number(r.orderId);
      return `
        <tr class="${highlight ? 'bg-[#E6F4F4]' : ''}">
          <td class="tabular-nums font-semibold">#${escapeHtml(r.orderId)}</td>
          <td>
            <div class="font-medium text-[#0F1F24]">${escapeHtml(pName)}</div>
            <div class="meta-text tabular-nums">${escapeHtml(order?.patientId || '')}</div>
          </td>
          <td class="tabular-nums text-[#4A626A] whitespace-nowrap">${escapeHtml(formatDate(order?.orderDate || r.createdAt))}</td>
          <td class="tabular-nums">${r.wbc ?? 'N/A'}</td>
          <td class="tabular-nums">${r.rbc ?? 'N/A'}</td>
          <td class="tabular-nums">${r.hemoglobin != null ? `${r.hemoglobin} g/dL` : 'N/A'}</td>
          <td class="tabular-nums">${r.hematocrit != null ? `${r.hematocrit}%` : 'N/A'}</td>
          <td class="tabular-nums">${r.platelets ?? 'N/A'}</td>
          <td class="tabular-nums">${r.mcv ?? '-'} / ${r.mch ?? '-'}</td>
          <td>${statusCell(abnormalCount > 0 ? 'Abnormal' : 'Normal')}</td>
          <td class="text-right whitespace-nowrap">
            <div class="inline-flex items-center gap-1">
              <button type="button" class="btn-inline" data-res-view="${r.cbcId}">${icons.file} Report</button>
              <button type="button" class="btn-inline" data-res-edit="${r.cbcId}">${icons.edit} Edit</button>
              <button type="button" class="btn-inline btn-inline-danger" data-res-del="${r.cbcId}">${icons.trash}</button>
            </div>
          </td>
        </tr>
      `;
    }).join('') : `<tr><td colspan="11" class="py-12 text-center meta-text">No CBC records found.</td></tr>`;
  } else if (activeTab === 'urinalysis') {
    theadHtml = `
      <tr>
        <th>Order</th>
        <th>Patient</th>
        <th>Date</th>
        <th>Appearance</th>
        <th>Color</th>
        <th>pH</th>
        <th>Sp. gravity</th>
        <th>Protein / Glucose</th>
        <th>SOP flag</th>
        <th class="text-right">Actions</th>
      </tr>
    `;
    tbodyHtml = filtered.length ? filtered.map((r) => {
      const { order, patient } = resolveOrderAndPatient(r);
      const pName = patient ? `${patient.firstName} ${patient.lastName}` : (order?.patientId || 'Unknown');
      const { abnormalCount } = evaluateUrinalysis(r);
      const highlight = query?.order && Number(query.order) === Number(r.orderId);
      return `
        <tr class="${highlight ? 'bg-[#E6F4F4]' : ''}">
          <td class="tabular-nums font-semibold">#${escapeHtml(r.orderId)}</td>
          <td>
            <div class="font-medium text-[#0F1F24]">${escapeHtml(pName)}</div>
            <div class="meta-text tabular-nums">${escapeHtml(order?.patientId || '')}</div>
          </td>
          <td class="tabular-nums text-[#4A626A] whitespace-nowrap">${escapeHtml(formatDate(order?.orderDate || r.createdAt))}</td>
          <td>${escapeHtml(r.appearance || 'N/A')}</td>
          <td>${escapeHtml(r.color || 'N/A')}</td>
          <td class="tabular-nums">${r.ph ?? 'N/A'}</td>
          <td class="tabular-nums">${r.specificGravity ?? 'N/A'}</td>
          <td>${escapeHtml(r.protein || 'N/A')} / ${escapeHtml(r.glucose || 'N/A')}</td>
          <td>${statusCell(abnormalCount > 0 ? 'Abnormal' : 'Normal')}</td>
          <td class="text-right whitespace-nowrap">
            <div class="inline-flex items-center gap-1">
              <button type="button" class="btn-inline" data-res-view="${r.uaId}">${icons.file} Report</button>
              <button type="button" class="btn-inline" data-res-edit="${r.uaId}">${icons.edit} Edit</button>
              <button type="button" class="btn-inline btn-inline-danger" data-res-del="${r.uaId}">${icons.trash}</button>
            </div>
          </td>
        </tr>
      `;
    }).join('') : `<tr><td colspan="10" class="py-12 text-center meta-text">No Urinalysis records found.</td></tr>`;
  } else {
    theadHtml = `
      <tr>
        <th>Order</th>
        <th>Patient</th>
        <th>Date</th>
        <th>Appearance</th>
        <th>Consistency</th>
        <th>Occult blood</th>
        <th>Parasite ID</th>
        <th>WBC / RBC</th>
        <th class="text-right">Actions</th>
      </tr>
    `;
    tbodyHtml = filtered.length ? filtered.map((r) => {
      const { order, patient } = resolveOrderAndPatient(r);
      const pName = patient ? `${patient.firstName} ${patient.lastName}` : (order?.patientId || 'Unknown');
      const highlight = query?.order && Number(query.order) === Number(r.orderId);
      return `
        <tr class="${highlight ? 'bg-[#E6F4F4]' : ''}">
          <td class="tabular-nums font-semibold">#${escapeHtml(r.orderId)}</td>
          <td>
            <div class="font-medium text-[#0F1F24]">${escapeHtml(pName)}</div>
            <div class="meta-text tabular-nums">${escapeHtml(order?.patientId || '')}</div>
          </td>
          <td class="tabular-nums text-[#4A626A] whitespace-nowrap">${escapeHtml(formatDate(order?.orderDate || r.createdAt))}</td>
          <td>${escapeHtml(r.appearance || 'N/A')}</td>
          <td>${escapeHtml(r.consistency || 'N/A')}</td>
          <td>${escapeHtml(r.occultBlood || 'N/A')}</td>
          <td>${escapeHtml(r.parasiteId || 'N/A')}</td>
          <td class="tabular-nums">${escapeHtml(r.wbc || '-')} / ${escapeHtml(r.rbc || '-')}</td>
          <td class="text-right whitespace-nowrap">
            <div class="inline-flex items-center gap-1">
              <button type="button" class="btn-inline" data-res-view="${r.faId}">${icons.file} Report</button>
              <button type="button" class="btn-inline" data-res-edit="${r.faId}">${icons.edit} Edit</button>
              <button type="button" class="btn-inline btn-inline-danger" data-res-del="${r.faId}">${icons.trash}</button>
            </div>
          </td>
        </tr>
      `;
    }).join('') : `<tr><td colspan="9" class="py-12 text-center meta-text">No Fecalysis records found.</td></tr>`;
  }

  container.innerHTML = `
    <div class="space-y-4 view-enter">
      <div class="surface-sheet overflow-hidden">
        <div class="px-5 py-4 hairline-b flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="section-title">${escapeHtml(cfg.title)}</h2>
            <p class="meta-text mt-0.5 tabular-nums">${filtered.length} recorded examinations</p>
          </div>
          <div class="segmented-control" role="tablist" aria-label="Specialized lab test sheet">
            <button type="button" class="segmented-option ${activeTab === 'cbc' ? 'is-selected' : ''}" data-res-tab="cbc">CBC (${store.cbc.length})</button>
            <button type="button" class="segmented-option ${activeTab === 'urinalysis' ? 'is-selected' : ''}" data-res-tab="urinalysis">Urinalysis (${store.urinalysis.length})</button>
            <button type="button" class="segmented-option ${activeTab === 'fecalysis' ? 'is-selected' : ''}" data-res-tab="fecalysis">Fecalysis (${store.fecalysis.length})</button>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>${theadHtml}</thead>
            <tbody>${tbodyHtml}</tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-res-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.getAttribute('data-res-tab');
      renderResults(container, { reloadAndRender, query: {} });
    });
  });

  const findRecord = (id) => {
    if (activeTab === 'cbc') return store.cbc.find((r) => Number(r.cbcId) === Number(id));
    if (activeTab === 'urinalysis') return store.urinalysis.find((r) => Number(r.uaId) === Number(id));
    return store.fecalysis.find((r) => Number(r.faId) === Number(id));
  };

  container.querySelectorAll('[data-res-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rec = findRecord(btn.getAttribute('data-res-view'));
      if (rec) openResultReportModal(activeTab, rec);
    });
  });

  container.querySelectorAll('[data-res-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rec = findRecord(btn.getAttribute('data-res-edit'));
      if (rec) openResultFormDrawer(activeTab, { record: rec, onSaved: reloadAndRender });
    });
  });

  container.querySelectorAll('[data-res-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-res-del'));
      confirmAction(
        `Delete ${cfg.label} result #${id}`,
        'This removes the recorded lab values for the linked order.',
        'Delete result',
        async () => {
          if (activeTab === 'cbc') await api.cbc.remove(id);
          else if (activeTab === 'urinalysis') await api.urinalysis.remove(id);
          else await api.fecalysis.remove(id);
          showToast(`${cfg.label} result deleted.`);
          await reloadAndRender();
        }
      );
    });
  });
}

export function getResultsMeta() {
  return {
    title: 'Lab results',
    ctaLabel: `Record ${TAB_CONFIG[activeTab].label}`
  };
}
