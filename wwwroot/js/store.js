import { api } from './api.js';

export const store = {
  patients: [],
  orders: [],
  catalog: [],
  cbc: [],
  urinalysis: [],
  fecalysis: [],
  payments: [],
  users: [],
  connected: false,
  loading: false,
  lastError: null,
  lastSyncedAt: null,
  globalSearch: ''
};

export async function syncAll() {
  store.loading = true;
  store.lastError = null;

  const endpoints = [
    ['patients', api.patients.list],
    ['orders', api.orders.list],
    ['catalog', api.catalog.list],
    ['cbc', api.cbc.list],
    ['urinalysis', api.urinalysis.list],
    ['fecalysis', api.fecalysis.list],
    ['payments', api.payments.list],
    ['users', api.users.list]
  ];

  const results = await Promise.allSettled(endpoints.map(([, fn]) => fn()));

  let successCount = 0;
  let firstError = null;

  results.forEach((res, idx) => {
    const key = endpoints[idx][0];
    if (res.status === 'fulfilled') {
      store[key] = Array.isArray(res.value) ? res.value : [];
      successCount += 1;
    } else if (!firstError) {
      firstError = res.reason?.message || 'Unable to reach API';
    }
  });

  store.connected = successCount > 0;
  store.loading = false;
  store.lastError = firstError;
  if (store.connected) {
    store.lastSyncedAt = new Date();
  }

  return { connected: store.connected, successCount, total: endpoints.length, error: firstError };
}

export function getPatientById(patientId) {
  return store.patients.find((p) => p.patientId === patientId) || null;
}

export function getCatalogItem(testId) {
  return store.catalog.find((t) => Number(t.testId) === Number(testId)) || null;
}

export function getPatientOrders(patientId) {
  return store.orders
    .filter((o) => o.patientId === patientId)
    .sort((a, b) => String(b.orderDate || '').localeCompare(String(a.orderDate || '')) || (b.orderId - a.orderId));
}

export function getPatientLastVisit(patientId) {
  const orders = getPatientOrders(patientId);
  return orders.length ? orders[0].orderDate : null;
}

export function getPatientTestsTaken(patientId) {
  const orders = getPatientOrders(patientId);
  const names = [];
  for (const o of orders) {
    const name = o.test?.testName || getCatalogItem(o.testId)?.testName || `Test #${o.testId}`;
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

export function getResultForOrder(order) {
  if (!order) return null;
  const testId = Number(order.testId);
  if (testId === 1) {
    const record = store.cbc.find((c) => Number(c.orderId) === Number(order.orderId));
    return record ? { type: 'cbc', id: record.cbcId, record } : null;
  }
  if (testId === 2) {
    const record = store.urinalysis.find((u) => Number(u.orderId) === Number(order.orderId));
    return record ? { type: 'urinalysis', id: record.uaId, record } : null;
  }
  if (testId === 3) {
    const record = store.fecalysis.find((f) => Number(f.orderId) === Number(order.orderId));
    return record ? { type: 'fecalysis', id: record.faId, record } : null;
  }
  return null;
}

export function getPatientBillingSummary(patientId) {
  const orders = getPatientOrders(patientId).filter((o) => (o.status || '').toLowerCase() !== 'cancelled');
  const orderIds = new Set(orders.map((o) => Number(o.orderId)));

  const items = orders.map((o) => {
    const cat = o.test || getCatalogItem(o.testId);
    const price = Number(cat?.price ?? 0);
    return {
      orderId: o.orderId,
      orderDate: o.orderDate,
      testName: cat?.testName || `Test #${o.testId}`,
      status: o.status,
      price
    };
  });

  const patientPayments = store.payments.filter((p) => orderIds.has(Number(p.orderId)));
  const totalBilled = items.reduce((sum, item) => sum + item.price, 0);
  const totalPaid = patientPayments
    .filter((p) => (p.status || '').toLowerCase() === 'paid')
    .reduce((sum, p) => sum + Number(p.amountPaid || 0), 0);

  return {
    items,
    payments: patientPayments,
    totalBilled,
    totalPaid,
    balance: Math.max(0, totalBilled - totalPaid)
  };
}
