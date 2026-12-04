import { api } from '../api.js';
import { store, getPatientLastVisit, getPatientTestsTaken } from '../store.js';
import { escapeHtml, formatDate, openDrawer, closeModal, confirmAction, showToast, icons } from '../ui.js';

export function openPatientDrawer(patient = null, { onSaved } = {}) {
  const isEdit = Boolean(patient);
  const title = isEdit ? `Edit patient ${patient.patientId}` : 'Register new patient';

  const html = `
    <form id="patient-drawer-form" class="space-y-4">
      <p class="meta-text">
        ${isEdit
          ? 'Update demographic and contact details for this patient chart.'
          : 'Patient IDs (PAT-###) are assigned automatically by the server upon registration.'}
      </p>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label for="pt-first" class="field-label">First name *</label>
          <input id="pt-first" name="firstName" type="text" required maxlength="50" class="field-input" value="${escapeHtml(patient?.firstName || '')}" placeholder="Juan" />
        </div>
        <div>
          <label for="pt-last" class="field-label">Last name *</label>
          <input id="pt-last" name="lastName" type="text" required maxlength="50" class="field-input" value="${escapeHtml(patient?.lastName || '')}" placeholder="Dela Cruz" />
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label for="pt-age" class="field-label">Age *</label>
          <input id="pt-age" name="age" type="number" required min="0" max="150" class="field-input tabular-nums" value="${patient?.age ?? ''}" placeholder="28" />
        </div>
        <div>
          <label for="pt-sex" class="field-label">Sex *</label>
          <select id="pt-sex" name="sex" required class="field-input">
            <option value="M" ${patient?.sex === 'M' ? 'selected' : ''}>M (Male)</option>
            <option value="F" ${patient?.sex === 'F' ? 'selected' : ''}>F (Female)</option>
          </select>
        </div>
      </div>

      <div>
        <label for="pt-contact" class="field-label">Contact number</label>
        <input id="pt-contact" name="contact" type="text" maxlength="20" class="field-input tabular-nums" value="${escapeHtml(patient?.contact || '')}" placeholder="0917-000-0000" />
      </div>

      <div>
        <label for="pt-address" class="field-label">Home address</label>
        <textarea id="pt-address" name="address" rows="2" maxlength="150" class="field-input" placeholder="Quezon City, Metro Manila">${escapeHtml(patient?.address || '')}</textarea>
      </div>

      <div class="pt-4 hairline-t flex items-center justify-end gap-2.5">
        <button type="button" id="pt-cancel-btn" class="btn-secondary">Cancel</button>
        <button type="submit" id="pt-submit-btn" class="btn-primary">
          ${isEdit ? 'Save changes' : 'Register patient'}
        </button>
      </div>
    </form>
  `;

  openDrawer(title, html, (body) => {
    body.querySelector('#pt-cancel-btn')?.addEventListener('click', closeModal);
    body.querySelector('#patient-drawer-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = body.querySelector('#pt-submit-btn');
      const fd = new FormData(e.target);
      const payload = {
        firstName: String(fd.get('firstName') || '').trim(),
        lastName: String(fd.get('lastName') || '').trim(),
        age: parseInt(fd.get('age'), 10),
        sex: String(fd.get('sex') || 'M'),
        contact: String(fd.get('contact') || '').trim() || null,
        address: String(fd.get('address') || '').trim() || null
      };

      btn.disabled = true;
      btn.textContent = isEdit ? 'Saving...' : 'Registering...';
      try {
        if (isEdit) {
          await api.patients.update(patient.patientId, payload);
          showToast(`Patient ${patient.patientId} updated.`);
        } else {
          const created = await api.patients.create(payload);
          showToast(`Patient registered with ID ${created.patientId}.`);
        }
        closeModal();
        if (onSaved) await onSaved();
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = isEdit ? 'Save changes' : 'Register patient';
      }
    });
  });
}

export function renderPatients(container, { reloadAndRender, navigate, openOrderForPatient }) {
  const q = (store.globalSearch || '').trim().toLowerCase();
  const filtered = store.patients
    .filter((p) => {
      if (!q) return true;
      const fullName = `${p.firstName} ${p.lastName}`.toLowerCase();
      return (
        (p.patientId || '').toLowerCase().includes(q) ||
        fullName.includes(q) ||
        (p.contact || '').toLowerCase().includes(q) ||
        (p.address || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => String(a.patientId).localeCompare(String(b.patientId)));

  container.innerHTML = `
    <div class="space-y-4 view-enter">
      <div class="surface-sheet overflow-hidden">
        <div class="px-5 py-4 hairline-b flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="section-title">Patient directory</h2>
            <p class="meta-text mt-0.5 tabular-nums">${filtered.length} of ${store.patients.length} patient charts shown</p>
          </div>
          <div class="flex items-center gap-2.5">
            <input
              id="patients-local-search"
              type="search"
              value="${escapeHtml(store.globalSearch)}"
              placeholder="Search ID, name, contact..."
              class="field-input py-1.5 px-3 text-[13px] w-56 sm:w-64"
            />
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Patient ID</th>
                <th>Full name</th>
                <th>Age / Sex</th>
                <th>Contact</th>
                <th>Address</th>
                <th>Last visit</th>
                <th>Tests taken</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map((p) => {
                const lastVisit = getPatientLastVisit(p.patientId);
                const tests = getPatientTestsTaken(p.patientId);
                return `
                  <tr>
                    <td class="tabular-nums font-semibold text-[#0D6E6E] whitespace-nowrap">${escapeHtml(p.patientId)}</td>
                    <td class="font-medium text-[#0F1F24] whitespace-nowrap">${escapeHtml(p.firstName)} ${escapeHtml(p.lastName)}</td>
                    <td class="tabular-nums whitespace-nowrap">${escapeHtml(p.age)} / ${escapeHtml(p.sex)}</td>
                    <td class="tabular-nums text-[#4A626A] whitespace-nowrap">${escapeHtml(p.contact || 'N/A')}</td>
                    <td class="text-[#4A626A] max-w-[160px] truncate" title="${escapeHtml(p.address || '')}">${escapeHtml(p.address || 'N/A')}</td>
                    <td class="tabular-nums text-[#4A626A] whitespace-nowrap">${escapeHtml(formatDate(lastVisit))}</td>
                    <td class="text-[#4A626A] max-w-[140px] truncate" title="${escapeHtml(tests.join(', '))}">
                      ${tests.length ? escapeHtml(tests.join(', ')) : 'No orders'}
                    </td>
                    <td class="text-right whitespace-nowrap">
                      <div class="inline-flex items-center gap-0.5">
                        <button type="button" class="btn-inline" data-pt-order="${escapeHtml(p.patientId)}" title="Create lab order">${icons.plus} Order</button>
                        <button type="button" class="btn-inline" data-pt-billing="${escapeHtml(p.patientId)}" title="View billing statement">${icons.receipt} Billing</button>
                        <button type="button" class="btn-inline" data-pt-edit="${escapeHtml(p.patientId)}" title="Edit patient">${icons.edit} Edit</button>
                        <button type="button" class="btn-inline btn-inline-danger" data-pt-delete="${escapeHtml(p.patientId)}" title="Delete patient">${icons.trash}</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('') : `
                <tr>
                  <td colspan="8" class="py-12 text-center meta-text">No matching patient records found.</td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  const searchInput = document.getElementById('patients-local-search');
  searchInput?.addEventListener('input', (e) => {
    store.globalSearch = e.target.value;
    const topSearch = document.getElementById('global-search-input');
    if (topSearch) topSearch.value = store.globalSearch;
    renderPatients(container, { reloadAndRender, navigate, openOrderForPatient });
    const refocused = document.getElementById('patients-local-search');
    if (refocused) {
      refocused.focus();
      refocused.setSelectionRange(refocused.value.length, refocused.value.length);
    }
  });

  container.querySelectorAll('[data-pt-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pt-edit');
      const pt = store.patients.find((p) => p.patientId === id);
      if (pt) openPatientDrawer(pt, { onSaved: reloadAndRender });
    });
  });

  container.querySelectorAll('[data-pt-order]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pt-order');
      openOrderForPatient(id);
    });
  });

  container.querySelectorAll('[data-pt-billing]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pt-billing');
      navigate(`#/billing?mode=statements&patient=${encodeURIComponent(id)}`);
    });
  });

  container.querySelectorAll('[data-pt-delete]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pt-delete');
      const pt = store.patients.find((p) => p.patientId === id);
      const name = pt ? `${pt.firstName} ${pt.lastName}` : id;
      confirmAction(
        `Delete patient ${id}`,
        `Are you sure you want to remove ${name}? Patients with existing lab orders cannot be deleted.`,
        'Delete patient',
        async () => {
          await api.patients.remove(id);
          showToast(`Patient ${id} removed.`);
          await reloadAndRender();
        }
      );
    });
  });
}

export function getPatientsMeta() {
  return {
    title: 'Patients',
    ctaLabel: 'Register patient'
  };
}
