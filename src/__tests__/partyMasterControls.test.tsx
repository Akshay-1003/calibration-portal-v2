import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import PartyMasterForm from '../components/form/PartyMasterForm';

const fixture = vi.hoisted(() => ({
  update: vi.fn(),
  organization: {
    id: 'customer', name: 'Example Customer', contacts: [],
    address: { address_line_1: 'Industrial Estate', city: 'Pune', state: 'Maharashtra', zip_code: '', country: 'India' },
    contract: { calibration_method: 'lab_method', reporting_method: 'lab_format', collection_mode: 'by_hand', dispatch_mode: 'by_hand', conformity_statement: false, conformity_accepted: false },
  },
}));
vi.mock('../hooks/useOrganizations', () => ({ useOrganizations: () => ({
  organizations: [fixture.organization], loading: false, error: null,
  updateOrganization: fixture.update, addOrganization: vi.fn(), refreshOrganizations: vi.fn(),
}) }));

beforeEach(() => {
  Object.defineProperty(Element.prototype, 'getAnimations', { configurable: true, value: () => [] });
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} });
  fixture.update.mockResolvedValue(null);
});
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });
function mount() {
  return render(<MemoryRouter><QueryClientProvider client={new QueryClient()}>
    <PartyMasterForm mode="edit" organizationId="customer" />
  </QueryClientProvider></MemoryRouter>);
}

it('searches location options without changing the saved country until a selection is made, then clears the old state', async () => {
  mount();
  fireEvent.click(screen.getByRole('button', { name: /Search and select country/ }));
  fireEvent.change(await screen.findByRole('searchbox', { name: 'Search and select country' }), { target: { value: 'United Kingdom' } });
  fireEvent.click(await screen.findByRole('option', { name: 'United Kingdom' }));
  expect(screen.getByRole('button', { name: /Search and select country/ }).closest('[data-slot="autocomplete-trigger"]')).toHaveTextContent('United Kingdom');
  expect(screen.getByRole('button', { name: /Search and select state/ }).closest('[data-slot="autocomplete-trigger"]')).not.toHaveTextContent('Maharashtra');
  fireEvent.click(screen.getByRole('button', { name: /Search and select state/ }));
  fireEvent.change(await screen.findByRole('searchbox', { name: 'Search and select state' }), { target: { value: 'England' } });
  fireEvent.click(await screen.findByRole('option', { name: 'England' }));
  fireEvent.click(screen.getByRole('button', { name: 'Update Client' }));
  await waitFor(() => expect(fixture.update).toHaveBeenCalledWith('customer', expect.objectContaining({
    address: expect.objectContaining({ country: 'United Kingdom', state: 'England' }),
  })));
});

it('renders independent conformity checkboxes and saves boolean values', async () => {
  mount();
  expect(screen.getByRole('group', { name: 'Conformity Assessment' })).toBeInTheDocument();
  expect(screen.queryByText(/Recommended wording/i)).not.toBeInTheDocument();
  const statement = screen.getByRole('checkbox', { name: 'Statement of Conformity Required' });
  const decision = screen.getByRole('checkbox', { name: /Decision Rule Agreed/ });
  expect(statement.closest('[data-slot="checkbox-content"]')?.querySelector('[data-slot="checkbox-control"]')).toBeInTheDocument();
  expect(decision.closest('[data-slot="checkbox-content"]')?.querySelector('[data-slot="checkbox-control"]')).toBeInTheDocument();
  fireEvent.click(statement);
  expect(statement).toBeChecked();
  expect(decision).not.toBeChecked();
  fireEvent.click(decision);
  fireEvent.click(screen.getByRole('button', { name: 'Update Client' }));
  await waitFor(() => expect(fixture.update).toHaveBeenCalledWith('customer', expect.objectContaining({
    contract: expect.objectContaining({ conformity_statement: true, conformity_accepted: true }),
  })));
});
