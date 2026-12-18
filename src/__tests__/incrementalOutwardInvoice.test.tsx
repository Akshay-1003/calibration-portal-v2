import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, expect, it, vi } from 'vitest';
import { apiClient } from '../services/api';
import { apiService } from '../services/apiService';
import { useBillingAvailability } from '../hooks/queries/poInvoicing';
import { useOutwardEntriesQuery } from '../hooks/queries/outwards';

afterEach(() => vi.restoreAllMocks());
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, refetchOnMount: false } } });
  return { client, wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> };
}
it('refreshes cached billing availability after gauges are added to a previously invoiced outward', async () => {
  const get = vi.spyOn(apiClient, 'getApiResponse').mockResolvedValueOnce({ data: { ready: true, outwards: { outward: { total: 2, available: 0, reserved: 0, invoiced: 2, items: [] } } } }).mockResolvedValueOnce({ data: { ready: true, outwards: { outward: { total: 5, available: 3, reserved: 0, invoiced: 2, items: [] } } } });
  const { client, wrapper } = setup();
  const first = renderHook(() => useBillingAvailability('customer'), { wrapper });
  await waitFor(() => expect(first.result.current.data?.outwards.outward.available).toBe(0));
  first.unmount();
  const next = renderHook(() => useBillingAvailability('customer'), { wrapper });
  await waitFor(() => expect(next.result.current.data?.outwards.outward.available).toBe(3));
  expect(get).toHaveBeenCalledTimes(2);
  expect(get).toHaveBeenLastCalledWith('/customers/customer/billing-availability');
  next.unmount(); client.clear();
});
it('can refresh a cached outward selector when returning from adding more gauges', async () => {
  const get = vi.spyOn(apiService, 'get').mockResolvedValueOnce({ data: [], total: 0 }).mockResolvedValueOnce({ data: [{ id: 'outward', outward_no: 16074 }], total: 1 });
  const { client, wrapper } = setup();
  const options = { organizationId: 'customer', limit: 500, refetchOnMount: 'always' as const };
  const first = renderHook(() => useOutwardEntriesQuery(options), { wrapper });
  await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
  first.unmount();
  const next = renderHook(() => useOutwardEntriesQuery(options), { wrapper });
  await waitFor(() => expect(next.result.current.data?.map(row => row.id)).toEqual(['outward']));
  expect(get).toHaveBeenCalledTimes(2);
  next.unmount(); client.clear();
});
it('does not request availability before a customer has been selected', () => {
  const get = vi.spyOn(apiClient, 'getApiResponse');
  const { client, wrapper } = setup();
  const hook = renderHook(() => useBillingAvailability(undefined), { wrapper });
  expect(get).not.toHaveBeenCalled();
  hook.unmount(); client.clear();
});
