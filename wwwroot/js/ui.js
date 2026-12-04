export const icons = {
  plus: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>`,
  edit: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  trash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
  file: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>`,
  printer: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>`,
  sparkles: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.8L20 10.7l-6.1 1.9L12 18.5l-1.9-5.9L4 10.7l6.1-1.9Z"/></svg>`,
  receipt: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/></svg>`,
  close: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
  arrowRight: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>`
};

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInlineMarkdown(escapedLine) {
  return escapedLine
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
}

export function renderMarkdown(rawText) {
  if (!rawText) return '';
  const lines = escapeHtml(String(rawText).replace(/\r\n/g, '\n')).split('\n');
  const html = [];
  let listType = null; // 'ul' | 'ol'
  let paragraphLines = [];

  const flushParagraph = () => {
    if (!paragraphLines.length) return;
    html.push(`<p>${formatInlineMarkdown(paragraphLines.join('<br />'))}</p>`);
    paragraphLines = [];
  };

  const flushList = () => {
    if (!listType) return;
    html.push(`</${listType}>`);
    listType = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      flushParagraph();
      flushList();
      continue;
    }

    // Horizontal rule (---, ***, ___)
    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      flushParagraph();
      flushList();
      html.push('<hr />');
      continue;
    }

    // Headings (#, ##, ###, ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = headingMatch[1].length;
      const tag = level <= 2 ? 'h3' : 'h4';
      // Strip redundant outer **bold** inside headings since headings are already semibold
      const content = headingMatch[2].replace(/^\*\*(.+)\*\*$/, '$1');
      html.push(`<${tag}>${formatInlineMarkdown(content)}</${tag}>`);
      continue;
    }

    // Unordered list (* item or - item)
    const ulMatch = trimmed.match(/^[*-]\s+(.+)$/);
    if (ulMatch) {
      flushParagraph();
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
        html.push('<ul>');
      }
      html.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
      continue;
    }

    // Ordered list (1. item)
    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      flushParagraph();
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
        html.push('<ol>');
      }
      html.push(`<li>${formatInlineMarkdown(olMatch[1])}</li>`);
      continue;
    }

    flushList();
    paragraphLines.push(trimmed);
  }

  flushParagraph();
  flushList();
  return html.join('');
}

export function formatCurrency(amount) {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return '₱0.00';
  return `₱${num.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDate(value) {
  if (!value) return 'N/A';
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-');
    return `${y}-${m}-${d}`;
  }
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleDateString('en-CA');
}

export function formatDateTime(value) {
  if (!value) return 'N/A';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function statusCell(status) {
  const normalized = String(status || '').toLowerCase();
  let cls = 'status-neutral';
  if (normalized === 'completed' || normalized === 'paid' || normalized === 'normal') {
    cls = 'status-ok';
  } else if (normalized === 'pending' || normalized === 'in progress') {
    cls = 'status-warn';
  } else if (normalized === 'cancelled' || normalized === 'refunded' || normalized === 'high' || normalized === 'low' || normalized === 'abnormal') {
    cls = 'status-alert';
  }
  return `<span class="status-cell ${cls}">${escapeHtml(status || 'Unknown')}</span>`;
}

export function showToast(message, type = 'success') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  const bg = type === 'error' ? 'bg-[#B91C1C]' : type === 'info' ? 'bg-[#0F1F24]' : 'bg-[#0D6E6E]';
  el.className = `pointer-events-auto ${bg} text-white text-[13px] font-medium px-4 py-3 rounded-lg shadow-lg view-enter`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 160ms ease-out';
    setTimeout(() => el.remove(), 180);
  }, 3800);
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

export function openDrawer(title, bodyHtml, onMount) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="drawer-backdrop" id="drawer-backdrop">
      <div class="drawer-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <div class="px-6 py-4 hairline-b flex items-center justify-between gap-4 shrink-0">
          <h2 class="section-title">${escapeHtml(title)}</h2>
          <button type="button" id="drawer-close-btn" class="p-1.5 rounded-md text-[#4A626A] hover:bg-[#ECF2F3]" aria-label="Close panel">
            ${icons.close}
          </button>
        </div>
        <div id="drawer-body" class="flex-1 overflow-y-auto px-6 py-5">${bodyHtml}</div>
      </div>
    </div>
  `;

  document.getElementById('drawer-close-btn')?.addEventListener('click', closeModal);
  document.getElementById('drawer-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'drawer-backdrop') closeModal();
  });

  if (typeof onMount === 'function') {
    onMount(document.getElementById('drawer-body'));
  }
}

export function openModal(title, bodyHtml, footerHtml = '', onMount) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <div class="px-6 py-4 hairline-b flex items-center justify-between gap-4 shrink-0">
          <h2 class="section-title">${escapeHtml(title)}</h2>
          <button type="button" id="modal-close-btn" class="p-1.5 rounded-md text-[#4A626A] hover:bg-[#ECF2F3]" aria-label="Close modal">
            ${icons.close}
          </button>
        </div>
        <div id="modal-body" class="flex-1 overflow-y-auto px-6 py-5">${bodyHtml}</div>
        ${footerHtml ? `<div class="px-6 py-3.5 hairline-t bg-[#F4F7F8] flex items-center justify-end gap-2.5 shrink-0">${footerHtml}</div>` : ''}
      </div>
    </div>
  `;

  document.getElementById('modal-close-btn')?.addEventListener('click', closeModal);
  document.getElementById('modal-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  });

  if (typeof onMount === 'function') {
    onMount(document.getElementById('modal-body'));
  }
}

export function confirmAction(title, message, confirmLabel, onConfirm) {
  openModal(
    title,
    `<p class="body-text text-[#4A626A]">${escapeHtml(message)}</p>`,
    `
      <button type="button" id="confirm-cancel-btn" class="btn-secondary">Cancel</button>
      <button type="button" id="confirm-ok-btn" class="btn-danger">${escapeHtml(confirmLabel || 'Delete')}</button>
    `,
    () => {
      document.getElementById('confirm-cancel-btn')?.addEventListener('click', closeModal);
      document.getElementById('confirm-ok-btn')?.addEventListener('click', async () => {
        const btn = document.getElementById('confirm-ok-btn');
        btn.disabled = true;
        try {
          await onConfirm();
          closeModal();
        } catch (err) {
          showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    }
  );
}

// SOP-Grounded Reference Range Evaluators (from KnowledgeBase/clinic_sop.json)
export function evaluateCbc(record, sex) {
  const isFemale = String(sex || '').toUpperCase() === 'F';
  const ranges = {
    wbc: { label: 'WBC', unit: 'x10^9/L', min: 4.5, max: 11.0, ref: '4.5 to 11.0' },
    rbc: { label: 'RBC', unit: 'x10^12/L', min: isFemale ? 4.1 : 4.5, max: isFemale ? 5.1 : 5.9, ref: isFemale ? '4.1 to 5.1' : '4.5 to 5.9' },
    hemoglobin: { label: 'Hemoglobin', unit: 'g/dL', min: isFemale ? 12.0 : 13.5, max: isFemale ? 15.5 : 17.5, ref: isFemale ? '12.0 to 15.5' : '13.5 to 17.5' },
    hematocrit: { label: 'Hematocrit', unit: '%', min: isFemale ? 36 : 41, max: isFemale ? 46 : 50, ref: isFemale ? '36 to 46' : '41 to 50' },
    platelets: { label: 'Platelets', unit: 'x10^9/L', min: 150, max: 450, ref: '150 to 450' },
    mcv: { label: 'MCV', unit: 'fL', min: 80, max: 100, ref: '80 to 100' },
    mch: { label: 'MCH', unit: 'pg', min: 27, max: 33, ref: '27 to 33' },
    neutrophils: { label: 'Neutrophils', unit: '%', min: 40, max: 70, ref: '40 to 70' },
    lymphocytes: { label: 'Lymphocytes', unit: '%', min: 20, max: 40, ref: '20 to 40' },
    monocytes: { label: 'Monocytes', unit: '%', min: 2, max: 8, ref: '2 to 8' },
    eosinophils: { label: 'Eosinophils', unit: '%', min: 1, max: 4, ref: '1 to 4' },
    basophils: { label: 'Basophils', unit: '%', min: 0, max: 1, ref: '0 to 1' }
  };

  const flags = {};
  let abnormalCount = 0;

  for (const [key, spec] of Object.entries(ranges)) {
    const val = record?.[key];
    if (val === null || val === undefined || val === '') {
      flags[key] = { ...spec, value: null, status: 'Pending' };
    } else {
      const num = Number(val);
      let status = 'Normal';
      if (num < spec.min) status = 'Low';
      else if (num > spec.max) status = 'High';
      if (status !== 'Normal') abnormalCount += 1;
      flags[key] = { ...spec, value: num, status };
    }
  }

  return { flags, abnormalCount };
}

export function evaluateUrinalysis(record) {
  const checks = {
    ph: {
      value: record?.ph,
      ref: '4.5 to 8.0',
      status: record?.ph == null ? 'Pending' : (Number(record.ph) < 4.5 || Number(record.ph) > 8.0 ? 'Abnormal' : 'Normal')
    },
    specificGravity: {
      value: record?.specificGravity,
      ref: '1.005 to 1.030',
      status: record?.specificGravity == null ? 'Pending' : (Number(record.specificGravity) < 1.005 || Number(record.specificGravity) > 1.030 ? 'Abnormal' : 'Normal')
    },
    glucose: {
      value: record?.glucose,
      ref: 'Negative',
      status: !record?.glucose ? 'Pending' : (String(record.glucose).toLowerCase() === 'negative' ? 'Normal' : 'Abnormal')
    },
    protein: {
      value: record?.protein,
      ref: 'Negative',
      status: !record?.protein ? 'Pending' : (String(record.protein).toLowerCase() === 'negative' ? 'Normal' : 'Abnormal')
    },
    ketones: {
      value: record?.ketones,
      ref: 'Negative',
      status: !record?.ketones ? 'Pending' : (String(record.ketones).toLowerCase() === 'negative' ? 'Normal' : 'Abnormal')
    },
    nitrites: {
      value: record?.nitrites,
      ref: 'Negative',
      status: !record?.nitrites ? 'Pending' : (String(record.nitrites).toLowerCase() === 'negative' ? 'Normal' : 'Abnormal')
    }
  };

  const abnormalCount = Object.values(checks).filter((c) => c.status === 'Abnormal').length;
  return { checks, abnormalCount };
}
