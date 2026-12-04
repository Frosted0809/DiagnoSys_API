import { api } from '../api.js';
import { store } from '../store.js';
import { escapeHtml, formatDate, statusCell, openDrawer, closeModal, confirmAction, showToast, icons } from '../ui.js';

export function openStaffDrawer(user = null, { onSaved } = {}) {
  const isEdit = Boolean(user);
  const title = isEdit ? `Edit account ${user.username}` : 'Add staff account';
  const roles = ['Admin', 'Staff', 'Patient'];

  const html = `
    <form id="staff-drawer-form" class="space-y-4">
      <div>
        <label for="stf-username" class="field-label">Username *</label>
        <input id="stf-username" name="username" type="text" required maxlength="50" class="field-input" value="${escapeHtml(user?.username || '')}" placeholder="jdelacruz" />
      </div>

      <div>
        <label for="stf-email" class="field-label">Email address *</label>
        <input id="stf-email" name="email" type="email" required class="field-input" value="${escapeHtml(user?.email || '')}" placeholder="staff@diagnosys.local" />
      </div>

      <div>
        <label for="stf-password" class="field-label">${isEdit ? 'New password *' : 'Password *'}</label>
        <input id="stf-password" name="password" type="password" required minlength="6" class="field-input" placeholder="Minimum 6 characters" />
      </div>

      <div>
        <label for="stf-role" class="field-label">Role *</label>
        <select id="stf-role" name="role" required class="field-input">
          ${roles.map((r) => `<option value="${r}" ${(user?.role || 'Staff') === r ? 'selected' : ''}>${r}</option>`).join('')}
        </select>
      </div>

      <div class="pt-4 hairline-t flex items-center justify-end gap-2.5">
        <button type="button" id="stf-cancel-btn" class="btn-secondary">Cancel</button>
        <button type="submit" id="stf-submit-btn" class="btn-primary">
          ${isEdit ? 'Save changes' : 'Create account'}
        </button>
      </div>
    </form>
  `;

  openDrawer(title, html, (body) => {
    body.querySelector('#stf-cancel-btn')?.addEventListener('click', closeModal);
    body.querySelector('#staff-drawer-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = body.querySelector('#stf-submit-btn');
      const fd = new FormData(e.target);

      const payload = {
        username: String(fd.get('username') || '').trim(),
        email: String(fd.get('email') || '').trim(),
        password: String(fd.get('password') || ''),
        role: String(fd.get('role') || 'Staff')
      };

      btn.disabled = true;
      btn.textContent = 'Saving...';
      try {
        if (isEdit) {
          await api.users.update(user.userId, payload);
          showToast(`Account "${payload.username}" updated.`);
        } else {
          await api.users.create(payload);
          showToast(`Account "${payload.username}" created.`);
        }
        closeModal();
        if (onSaved) await onSaved();
      } catch (err) {
        showToast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = isEdit ? 'Save changes' : 'Create account';
      }
    });
  });
}

export function renderStaff(container, { reloadAndRender }) {
  const q = (store.globalSearch || '').trim().toLowerCase();
  const filtered = store.users
    .filter((u) => {
      if (!q) return true;
      return (
        (u.username || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => a.userId - b.userId);

  container.innerHTML = `
    <div class="space-y-4 view-enter">
      <div class="surface-sheet overflow-hidden">
        <div class="px-5 py-4 hairline-b flex items-center justify-between gap-3">
          <div>
            <h2 class="section-title">Clinic staff and user accounts</h2>
            <p class="meta-text mt-0.5 tabular-nums">${filtered.length} registered accounts</p>
          </div>
        </div>

        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>User ID</th>
                <th>Username</th>
                <th>Email</th>
                <th>Role</th>
                <th>Created</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map((u) => `
                <tr>
                  <td class="tabular-nums font-semibold">#${escapeHtml(u.userId)}</td>
                  <td class="font-medium text-[#0F1F24]">${escapeHtml(u.username)}</td>
                  <td class="text-[#4A626A]">${escapeHtml(u.email)}</td>
                  <td>${statusCell(u.role)}</td>
                  <td class="tabular-nums text-[#4A626A]">${escapeHtml(formatDate(u.createdAt))}</td>
                  <td class="text-right whitespace-nowrap">
                    <div class="inline-flex items-center gap-1">
                      <button type="button" class="btn-inline" data-stf-edit="${u.userId}">${icons.edit} Edit</button>
                      <button type="button" class="btn-inline btn-inline-danger" data-stf-del="${u.userId}">${icons.trash}</button>
                    </div>
                  </td>
                </tr>
              `).join('') : `
                <tr><td colspan="6" class="py-12 text-center meta-text">No staff accounts found.</td></tr>
              `}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-stf-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-stf-edit'));
      const user = store.users.find((u) => Number(u.userId) === id);
      if (user) openStaffDrawer(user, { onSaved: reloadAndRender });
    });
  });

  container.querySelectorAll('[data-stf-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = Number(btn.getAttribute('data-stf-del'));
      const user = store.users.find((u) => Number(u.userId) === id);
      confirmAction(
        `Delete account ${user?.username || `#${id}`}`,
        'This permanently removes the account from the clinic directory.',
        'Delete account',
        async () => {
          await api.users.remove(id);
          showToast('User account deleted.');
          await reloadAndRender();
        }
      );
    });
  });
}

export function getStaffMeta() {
  return {
    title: 'Staff accounts',
    ctaLabel: 'Add account'
  };
}
