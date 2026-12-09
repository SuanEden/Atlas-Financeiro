import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { LiabilityStore } from './liability-store';
import { writeConfirmedBillPaymentsSnapshot } from './connected-bills';
import { allocateUnlinkedPayment, confirmUnallocatedConnectedPayment } from './payment-allocation';

it('reserves a payment for only one local allocation path in either order', async () => {
 const owner = crypto.randomUUID();
 const store = new LiabilityStore(owner, 'test');
 const values = new Map<string, string>();
 const storage = {getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => {values.set(key, value);}} as Storage;
 const first = crypto.randomUUID();
 const second = crypto.randomUUID();
 const debt = {id: crypto.randomUUID(), kind: 'debt' as const, name: 'Dívida', originalCents:'500', balanceCents:'500', chargesCents:'0', firstDue:'2027-01-10', installments:1};
 const add = (eventId: string) => allocateUnlinkedPayment(storage, store, eventId, records => [...records,
  {id:crypto.randomUUID(), kind:'allocation', target:debt.id+':0', eventId, amountCents:'500'}]);
 const request = vi.fn(async (_key: string, action: () => Promise<unknown>) => action());
 vi.stubGlobal('navigator', {locks:{request}});
 try {
  await store.update(() => [debt]);
  await add(first);
  const write = vi.fn(() => writeConfirmedBillPaymentsSnapshot(storage,store.scope,[
   {cardId:'card', paymentId:'payment', eventId:second, date:'2027-01-10', amountCents:'500'},
  ]));
  await expect(confirmUnallocatedConnectedPayment(store.scope,first,write)).rejects.toThrow('obrigação manual');
  expect(write).not.toHaveBeenCalled();
  await confirmUnallocatedConnectedPayment(store.scope,second,write);
  await expect(add(second)).rejects.toThrow('cartão conectado');
  expect(request.mock.calls.map(([key]) => key)).toEqual(Array(4).fill('atlas-card-payment-links:' + store.scope));
 } finally {
  store.close();
  vi.unstubAllGlobals();
 }
});
