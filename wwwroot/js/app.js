import { getApiBase, setApiBase, getDefaultOrigin } from './api.js';
import { store, syncAll } from './store.js';
import { showToast, icons } from './ui.js';
import { renderDashboard, getDashboardMeta } from './views/dashboard.js';
import { renderPatients, getPatientsMeta, openPatientDrawer } from './views/patients.js';
import { renderOrders, getOrdersMeta, openOrderDrawer } from './views/orders.js';
import { renderResults, getResultsMeta, getActiveResultsTab, openResultFormDrawer, routeOrderToResult } from './views/results.js';
import { renderBilling, getBillingMeta, openPaymentDrawer } from './views/billing.js';
import { renderCatalog, getCatalogMeta, openCatalogDrawer } from './views/catalog.js';
import { renderStaff, getStaffMeta, openStaffDrawer } from './views/staff.js';
import { renderCopilot, getCopilotMeta } from './views/copilot.js';

function parseRoute() {
  const raw = window.location.hash || '#/dashboard';
  const cleaned = raw.startsWith('#') ? raw.slice(1) : raw;
  const [pathPart, queryPart] = cleaned.split('?');
  const route = (pathPart || '/dashboard').replace(/^\/+/, '').toLowerCase() || 'dashboard';
  const query = {};
  if (queryPart) {
    const params = new URLSearchParams(queryPart);
    for (const [k, v] of params.entries()) {
      query[k] = v;
    }
  }
  return { route, query };
}

function navigate(hash) {
  window.location.hash = hash;
}

function updateConnectionUi() {
  const dot = document.getElementById('api-status-dot');
  const label = document.getElementById('api-status-label');
  const syncTime = document.getElementById('sidebar-sync-time');
  const apiInput = document.getElementById('api-base-input');

  if (apiInput) apiInput.value = getApiBase();

  if (store.loading) {
    if (dot) dot.className = 'w-2 h-2 rounded-full bg-amber-500';
    if (label) label.textContent = 'Syncing';
  } else if (store.connected) {
    if (dot) dot.className = 'w-2 h-2 rounded-full bg-[#15803D]';
    if (label) label.textContent = 'Connected';
    if (syncTime && store.lastSyncedAt) {
      syncTime.textContent = store.lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  } else {
    if (dot) dot.className = 'w-2 h-2 rounded-full bg-[#B91C1C]';
    if (label) label.textContent = 'Offline';
    if (syncTime) syncTime.textContent = 'Offline';
  }
}

function closeMobileSidebar() {
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  sidebar?.classList.add('-translate-x-full');
  backdrop?.classList.add('hidden');
}

function openMobileSidebar() {
  const sidebar = document.getElementById('app-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  sidebar?.classList.remove('-translate-x-full');
  backdrop?.classList.remove('hidden');
}

async function reloadAndRender() {
  updateConnectionUi();
  const res = await syncAll();
  updateConnectionUi();
  if (!res.connected && res.error) {
    showToast(`API sync failed: ${res.error}`, 'error');
  }
  renderActiveRoute();
}

function renderActiveRoute() {
  const { route, query } = parseRoute();
  const container = document.getElementById('app-view');
  const titleEl = document.getElementById('topbar-title');
  const ctaBtn = document.getElementById('topbar-cta-btn');
  if (!container) return;

  // Highlight active sidebar item
  document.querySelectorAll('.nav-link[data-route]').forEach((link) => {
    const isMatch = link.getAttribute('data-route') === route;
    link.classList.toggle('is-active', isMatch);
  });

  const openOrderModal = (preselectedPatientId = '') => {
    openOrderDrawer({
      preselectedPatientId,
      onSaved: reloadAndRender,
      onOpenResult: (orderId) => routeOrderToResult(orderId, { onSaved: reloadAndRender })
    });
  };

  const openPatientModal = () => {
    openPatientDrawer(null, { onSaved: reloadAndRender });
  };

  let meta = { title: 'Clinic overview', ctaLabel: null };
  let ctaAction = null;

  switch (route) {
    case 'patients':
      meta = getPatientsMeta();
      ctaAction = () => openPatientModal();
      renderPatients(container, {
        reloadAndRender,
        navigate,
        openOrderForPatient: (patientId) => openOrderModal(patientId)
      });
      break;

    case 'orders':
      meta = getOrdersMeta();
      ctaAction = () => openOrderModal();
      renderOrders(container, {
        reloadAndRender,
        openResultForOrder: (orderId) => routeOrderToResult(orderId, { onSaved: reloadAndRender }),
        query
      });
      break;

    case 'results':
      meta = getResultsMeta();
      ctaAction = () => openResultFormDrawer(getActiveResultsTab(), { onSaved: reloadAndRender });
      renderResults(container, { reloadAndRender, query });
      break;

    case 'billing':
      meta = getBillingMeta();
      ctaAction = () => openPaymentDrawer({ onSaved: reloadAndRender });
      renderBilling(container, { reloadAndRender, query });
      break;

    case 'catalog':
      meta = getCatalogMeta();
      ctaAction = () => openCatalogDrawer(null, { onSaved: reloadAndRender });
      renderCatalog(container, { reloadAndRender });
      break;

    case 'staff':
      meta = getStaffMeta();
      ctaAction = () => openStaffDrawer(null, { onSaved: reloadAndRender });
      renderStaff(container, { reloadAndRender });
      break;

    case 'copilot':
      meta = getCopilotMeta();
      renderCopilot(container);
      break;

    case 'dashboard':
    default:
      meta = getDashboardMeta();
      ctaAction = () => openOrderModal();
      renderDashboard(container, {
        navigate,
        openOrderModal: () => openOrderModal(),
        openPatientModal: () => openPatientModal()
      });
      break;
  }

  if (titleEl) titleEl.textContent = meta.title;
  if (ctaBtn) {
    if (meta.ctaLabel && ctaAction) {
      ctaBtn.classList.remove('hidden');
      ctaBtn.innerHTML = `${icons.plus} <span>${meta.ctaLabel}</span>`;
      ctaBtn.onclick = ctaAction;
    } else {
      ctaBtn.classList.add('hidden');
      ctaBtn.onclick = null;
    }
  }
}

function initShell() {
  document.getElementById('open-sidebar-btn')?.addEventListener('click', openMobileSidebar);
  document.getElementById('close-sidebar-btn')?.addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileSidebar);

  document.querySelectorAll('.nav-link').forEach((link) => {
    link.addEventListener('click', closeMobileSidebar);
  });

  const searchEl = document.getElementById('global-search-input');
  searchEl?.addEventListener('input', (e) => {
    store.globalSearch = e.target.value;
    renderActiveRoute();
  });

  // API Popover
  const statusBtn = document.getElementById('api-status-btn');
  const popover = document.getElementById('api-popover');
  const apiInput = document.getElementById('api-base-input');

  statusBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = popover.classList.contains('hidden');
    popover.classList.toggle('hidden', !isHidden);
    statusBtn.setAttribute('aria-expanded', String(isHidden));
    if (apiInput) apiInput.value = getApiBase();
  });

  document.addEventListener('click', (e) => {
    if (popover && !popover.classList.contains('hidden') && !popover.contains(e.target) && e.target !== statusBtn) {
      popover.classList.add('hidden');
      statusBtn?.setAttribute('aria-expanded', 'false');
    }
  });

  document.getElementById('api-reset-btn')?.addEventListener('click', async () => {
    setApiBase(getDefaultOrigin());
    if (apiInput) apiInput.value = getDefaultOrigin();
    popover?.classList.add('hidden');
    await reloadAndRender();
  });

  document.getElementById('api-sync-btn')?.addEventListener('click', async () => {
    if (apiInput) setApiBase(apiInput.value);
    popover?.classList.add('hidden');
    await reloadAndRender();
  });

  window.addEventListener('hashchange', renderActiveRoute);
}

window.addEventListener('DOMContentLoaded', async () => {
  initShell();
  if (!window.location.hash) {
    window.location.hash = '#/dashboard';
  }
  await reloadAndRender();
});
