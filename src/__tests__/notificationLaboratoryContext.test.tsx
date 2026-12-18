import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SettingsNotifications } from '../pages/settings/notifications';
import { LaboratoryContextSwitcher } from '../components/auth/LaboratoryContextSwitcher';

const fixture = vi.hoisted(() => ({ scope: 'platform', laboratory: null as string | null, switching: vi.fn() }));
vi.mock('../features/auth', () => ({ useAuth: () => ({
  user: { role: 'super_admin', organization_id: fixture.laboratory, organization_name: 'Test laboratory' },
  switchLaboratoryContext: fixture.switching,
}) }));
vi.mock('../features/auth/store/authStore', () => ({ useAuthStore: (selector: (state: unknown) => unknown) => selector({
  accessToken: `header.${btoa(JSON.stringify({ scope: fixture.scope }))}.signature`, isLoading: false,
}) }));
vi.mock('../hooks/queries/organizations', () => ({ useOrganizationsQuery: () => ({ data: { organizations: [{ id:'lab-a', name:'Test laboratory', org_type:'laboratory', is_active:true }] } }) }));
vi.mock('../features/notifications/hooks', () => ({
  useOrganizationNotificationSettings: () => ({ data: null, isLoading: false }),
  useUpdateOrganizationNotificationSettings: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('../features/notifications/PlanningRequests', () => ({ PlanningRequests: () => null }));
vi.mock('../features/notifications/WhatsAppTestPanel', () => ({ WhatsAppTestPanel: () => <p>Scoped test panel</p> }));
function mount(path='/settings/notifications') {
 return render(<MemoryRouter initialEntries={[path]}><QueryClientProvider client={new QueryClient()}><LaboratoryContextSwitcher/><SettingsNotifications/></QueryClientProvider></MemoryRouter>);
}
beforeEach(() => {
 fixture.scope='platform';fixture.laboratory=null;
 fixture.switching.mockReset();fixture.switching.mockResolvedValue(undefined);
 Object.defineProperty(Element.prototype,'getAnimations',{configurable:true,value:()=>[]});
 Object.defineProperty(Element.prototype,'scrollIntoView',{configurable:true,value:()=>{}});
 vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
});
afterEach(()=>vi.unstubAllGlobals());
it('requires explicit laboratory selection before mounting lab notification workflows',async()=>{
 mount();
 expect(screen.getByText(/Select a laboratory to manage/)).toBeInTheDocument();
 expect(screen.queryByRole('tab',{name:'WhatsApp'})).not.toBeInTheDocument();
 fireEvent.click(screen.getByLabelText('Laboratory'));
 const option=await screen.findByRole('option',{name:'Test laboratory'});
 fireEvent.pointerDown(option);fireEvent.pointerUp(option);fireEvent.click(option);
 fireEvent.click(screen.getByRole('button',{name:'Use laboratory'}));
 await waitFor(()=>expect(fixture.switching).toHaveBeenCalledWith('lab-a'));
});
it('preserves a signed-in laboratory context on Notifications instead of reverting to platform access',async()=>{
 fixture.scope='laboratory';fixture.laboratory='lab-a';mount();
 expect(screen.getByRole('tab',{name:'WhatsApp'})).toBeInTheDocument();
 expect(screen.getByText('Laboratory: Test laboratory')).toBeInTheDocument();
 expect(fixture.switching).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Change laboratory'}));
 await waitFor(()=>expect(fixture.switching).toHaveBeenCalledWith(null));
});
it('retains the existing return-to-platform behavior outside Notifications',async()=>{
 fixture.scope='laboratory';fixture.laboratory='lab-a';mount('/settings/accounts');
 await waitFor(()=>expect(fixture.switching).toHaveBeenCalledWith(null));
});
it('shows a readable failure if entering laboratory context is denied',async()=>{
 fixture.switching.mockRejectedValueOnce(new Error('Laboratory access denied'));
 mount();fireEvent.click(screen.getByLabelText('Laboratory'));
 const option=await screen.findByRole('option',{name:'Test laboratory'});
 fireEvent.pointerDown(option);fireEvent.pointerUp(option);fireEvent.click(option);
 fireEvent.click(screen.getByRole('button',{name:'Use laboratory'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('Laboratory access denied');
 expect(screen.queryByRole('tab',{name:'WhatsApp'})).not.toBeInTheDocument();
});
