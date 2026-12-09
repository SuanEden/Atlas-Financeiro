import { readConfirmedBillPayments } from './connected-bills';
import { LiabilityStore } from './liability-store';
import type { LiabilityRecord } from '../domain/liabilities';

async function withPaymentLock<T>(scope: string, action: () => Promise<T>): Promise<T> {
  // The two stores use different persistence engines. Serialize their
  // read/check/write operations under the same lock in every open tab.
  if (!navigator.locks) throw new Error('Este navegador não oferece o bloqueio necessário para vincular pagamentos.');
  return navigator.locks.request('atlas-card-payment-links:' + scope, action);
}

export function allocateUnlinkedPayment(
  storage: Storage,
  store: LiabilityStore,
  eventId: string,
  allocate: (records: LiabilityRecord[]) => LiabilityRecord[],
) {
  return withPaymentLock(store.scope, async () => {
    if (readConfirmedBillPayments(storage, store.scope).some(link => link.eventId === eventId)) {
      throw new Error('Este pagamento já está vinculado a um cartão conectado.');
    }
    return store.update(allocate);
  });
}

export function confirmUnallocatedConnectedPayment<T>(scope: string, eventId: string, confirm: () => T) {
  return withPaymentLock(scope, async () => {
    const separator = scope.lastIndexOf(':');
    const store = new LiabilityStore(scope.slice(separator + 1), scope.slice(0, separator));
    try {
      const records = await store.read();
      if (records.some(record => record.kind === 'allocation' && record.eventId === eventId)) {
        throw new Error('Este pagamento já está alocado a uma obrigação manual.');
      }
      return confirm();
    } finally {
      store.close();
    }
  });
}
