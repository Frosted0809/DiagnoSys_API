import { api } from '../api.js';
import { store } from '../store.js';
import { escapeHtml, formatCurrency, openDrawer, closeModal, confirmAction, showToast, icons } from '../ui.js';

export function openCatalogDrawer(item = null, { onSaved } = {}) {
  const isEdit = Boolean(item);
  const title = isEdit ? `Edit catalog test #${item.testId}` : 'Add laboratory test';

  const html = `
    <form id="catalog-drawer-form" class="space-y-4">
      <div>
        <label for="cat-name" class="field-label">Test name *</label>
        <input id="cat-name" name="testName" type="text" required maxlength="100" class="field-input" value="${escapeHtml(item?.testName || '')}" placeholder="Complete Blood Count (CBC)" />
      </div>

      <div>
        <label for="cat-price" class="field-label">Standard price (₱) *</label>
        <input id="cat-price" name="standardPrice" type="number" step="0.01" min="0.01" max="100000" required class="field-input tabular-nums" value="${item?.price ?? ''}" placeholder="250.00" />
      </div>

      <div>
        <label for="cat-desc" class="field-label">Description</label>
        <textarea id="cat-desc" name="description" rows="3" maxlength="500" class="field-input" placeholder="Clinical purpose, specimen type, or panel summary...">${escapeHtml(item?.description || '')}</textarea>
      </div>

      <div class="pt-4 hairline-t flex items-center justify-end gap-2.5">
        <button type="button" id="cat-cancel-btn" class="btn-secondary">Cancel</button>
        <button type="submit" id="cat-submit-btn" class="btn-primary">
          ${isEdit ? 'Save changes' : 'Add catalog test'}
        </button>
      </div>
    </form>
  `;

  openDrawer(title, html, (body) => {
    body.querySelector('#cat-cancel-btn')?.addEventListener('click', closeModal);
    body.querySelector('#catalog-drawer-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = body.querySelector('#cat-submit-btn');
      const fd = new FormData(e.target);

      const payload = {
        testName: String(fd.get('testName') || '').trim(),
        description: String(fd.get('description') || '').trim() || null,
        standardPrice: parseFloat(fd.get('standardPrice'))
      };

      btn.disabled = true;
      btn.textContent = 'Saving...';
      try {
        if (isEdit) {
          await api.catalog.update(item.testId, payload);
          showToast(`Test "${payload.testName}" updated.`);
        } else {
          await api.catalog.create(payload);
          showToast(`Test "${payload.testName}" added to catalog.`);
        }
        closeModal();
        if (onSaved) await onSaved();
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = isEdit ? 'Save changes' : 'Add catalog test';
      }
    });
  });
}

export function renderCatalog(container, { reloadAndRender }) {
  const q = (store.globalSearch || '').trim().toLowerCase();
  const filtered = store.catalog
    .filter((t) => {
      if (!q) return true;
      return (t.testName || '').toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q);
    })
    .sort((a, b) => a.testId - b.testId);

  container.innerHTML = `
    <div class="space-y-4 view-enter">
      <div class="surface-sheet overflow-hidden">
        <div class="px-5 py-4 hairline-b flex items-center justify-between gap-3">
          <div>
            <h2 class="section-title">Laboratory test catalog</h2>
            <p class="meta-text mt-0.5 tabular-nums">${filtered.length} offered diagnostic procedures</p>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Test ID</th>
                <th>Test name</th>
                <th>Description</th>
                <th class="text-right">Standard price</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map((t) => `
                <tr>
                  <td class="tabular-nums font-semibold text-[#0D6E6E]">#${escapeHtml(t.testId)}</td>
                  <td class="font-medium text-[#0F1F24]">${escapeHtml(t.testName)}</td>
                  <td class="text-[#4A626A] max-w-md">${escapeHtml(t.description || 'No description provided.')}</td>
                  <td class="tabular-nums text-right font-semibold">${escapeHtml(formatCurrency(t.price))}</td>
                  <td class="text-right whitespace-nowrap">
                    <div class="inline-flex items-center gap-1">
                      <button type="button" class="btn-inline" data-cat-edit="${t.testId}">${icons.edit} Edit</button>
                      <button type="button" class="btn-inline btn-inline-danger" data-cat-del="${t.testId}">${icons.trash}</button>
                    </div>
                  </td>
                </tr>
              `).join('') : `
                <tr><td colspan="5" class="py-12 text-center meta-text">No laboratory tests found in catalog.</td></tr>
              `}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-cat-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-cat-edit'));
      const item = store.catalog.find((t) => Number(t.testId) === id);
      if (item) openCatalogDrawer(item, { onSaved: reloadAndRender });
    });
  });

  container.querySelectorAll('[data-cat-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-cat-del'));
      const item = store.catalog.find((t) => Number(t.testId) === id);
      confirmAction(
        `Delete test #${id}`,
        `Remove "${item?.testName || id}" from the catalog? Tests referenced by existing lab orders cannot be removed.`,
        'Delete test',
        async () => {
          await api.catalog.remove(id);
          showToast('Catalog test deleted.');
          await reloadAndRender();
        }
      );
    });
  });
}

export function getCatalogMeta() {
  return {
    title: 'Test catalog',
    ctaLabel: 'Add catalog test'
  };
}
