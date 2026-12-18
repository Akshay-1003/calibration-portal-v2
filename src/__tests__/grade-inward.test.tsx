import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import LimitGaugeTable from '../components/gaugeTypes/LimitGauges';
import { apiClient } from '../services/api';
import { iso286Api, type ISO286Options } from '../services/iso286';

const options: ISO286Options = { engine:'isofits==1.0', minimum_exclusive_mm:3, maximum_inclusive_mm:400,
  classes:{hole:['H7'],shaft:['h6','h7']}, excluded_combinations:[], reference_url:'',production_verified:false,validation_note:'',
  availability:[{feature_type:'hole',tolerance_class:'H7',over_mm:3,through_mm:400},{feature_type:'shaft',tolerance_class:'h6',over_mm:3,through_mm:400},{feature_type:'shaft',tolerance_class:'h7',over_mm:3,through_mm:400}],
  library_audit:{version:'1.0',classes:{hole:['H7'],shaft:['h6','h7']},not_covered:{hole:['H1','H2','H3'],shaft:['h1','h2','h3']},applicability_note:''}};
const response = {go:{basic_size:20,specification_limit_max:20.002,specification_limit_min:20.001,wear_limit:19.999},
 no_go:{basic_size:20.021,specification_limit_max:20.022,specification_limit_min:20.02},
 iso286:{nominal_diameter_mm:'20',tolerance_class:'H7',minimum_size_mm:'20',maximum_size_mm:'20.021',verification_status:'reference_checked',production_eligible:false},
 inputs:{method:'grade',inputs:{diameter:20,grade:'H7'}}};
function Harness({saved=false, unit='mm'}:{saved?:boolean;unit?:string}) {
 const form=useForm({defaultValues:{unit,specifications:saved ? response : {inputs:{method:'grade',inputs:{diameter:20,grade:'H7'}}}}});
 const values=useWatch({control:form.control});
 return <FormProvider {...form}><LimitGaugeTable gaugeType="OD Limit Gauge"/><output data-testid="saved-values">{JSON.stringify(values)}</output></FormProvider>;
}
function mount(saved=false,unit='mm') {return render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><Harness saved={saved} unit={unit}/></QueryClientProvider>);}
function values(){return JSON.parse(screen.getByTestId('saved-values').textContent!);}
beforeEach(()=>{
 Object.defineProperty(Element.prototype,'scrollIntoView',{configurable:true,value:()=>{}});
 Object.defineProperty(Element.prototype,'getAnimations',{configurable:true,value:()=>[]});
 vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
 vi.stubGlobal('IntersectionObserver',class{observe(){}unobserve(){}disconnect(){}});
 vi.spyOn(iso286Api,'options').mockResolvedValue(options);
 vi.spyOn(apiClient,'post').mockResolvedValue(response);
});
afterEach(()=>{vi.restoreAllMocks();vi.unstubAllGlobals();});
async function ready(){await waitFor(()=>expect(screen.getByRole('button',{name:'Calculate'})).toBeEnabled());}
it('populates the complete Grade table and saved provenance through the existing specifications endpoint',async()=>{
 mount();await ready();
 expect(screen.getByLabelText('Nominal Diameter')).toBeInTheDocument();
 expect(screen.queryByText('Feature Type')).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Calculate'}));
 await waitFor(()=>expect(values().specifications.go.basic_size).toBeDefined());
 expect(apiClient.post).toHaveBeenCalledWith('/od-limit/specifications',{method:'grade',inputs:{diameter:20,grade:'H7'},diameter_type:'outer'});
 expect(values().specifications.iso286.tolerance_class).toBe('H7');
 const table=screen.getByRole('table');
 for(const heading of ['Basic Size','Spec Limit Max','Spec Limit Min','Wear Limit'])expect(within(table).getByText(heading)).toBeInTheDocument();
 expect(within(table).getByText(/^20\.0210?$/)).toBeInTheDocument();
 expect(screen.queryByText(/Production certificate use is blocked/)).not.toBeInTheDocument();
});
it('automatically recalculates changed diameter and clears old limits before the new response',async()=>{
 mount(true);await ready();
 expect(apiClient.post).not.toHaveBeenCalled();
 fireEvent.change(screen.getByLabelText('Nominal Diameter'),{target:{value:'25'}});
 expect(values().specifications.go).toBeUndefined();
 await waitFor(()=>expect(apiClient.post).toHaveBeenCalledWith('/od-limit/specifications',{method:'grade',inputs:{diameter:25,grade:'H7'},diameter_type:'outer'}),{timeout:2000});
 await waitFor(()=>expect(values().specifications.go).toBeDefined());
});
it('exposes case-sensitive shaft classes and disabled missing reference classes',async()=>{
 mount();await ready();
 fireEvent.click(screen.getByLabelText('Grade'));
 const h7=await screen.findByRole('option',{name:/^h7$/});
 expect(await screen.findByRole('option',{name:'h1 — reference unavailable'})).toHaveAttribute('aria-disabled','true');
 fireEvent.pointerDown(h7);
 fireEvent.pointerUp(h7);
 fireEvent.click(h7);
 await waitFor(()=>expect(values().specifications.inputs.inputs.grade).toBe('h7'));
 fireEvent.click(screen.getByRole('button',{name:'Calculate'}));
 await waitFor(()=>expect(apiClient.post).toHaveBeenCalledWith('/od-limit/specifications',{method:'grade',inputs:{diameter:20,grade:'h7'},diameter_type:'outer'}));
});
it('blocks unsupported size bands and non-mm inputs',async()=>{
 mount(false,'inch');
 await screen.findByText(/Select mm before calculating/);
 expect(screen.getByRole('button',{name:'Calculate'})).toBeDisabled();
 expect(apiClient.post).not.toHaveBeenCalled();
});
it('shows backend validation errors and allows retry without keeping stale limits',async()=>{
 vi.mocked(apiClient.post).mockRejectedValueOnce(new Error('ISO reference unavailable'));
 mount();await ready();fireEvent.click(screen.getByRole('button',{name:'Calculate'}));
 expect(await screen.findByRole('alert')).toHaveTextContent('ISO reference unavailable');
 expect(values().specifications.go).toBeUndefined();
 fireEvent.click(screen.getByRole('button',{name:'Calculate'}));
 await waitFor(()=>expect(values().specifications.go).toBeDefined());
});
it('ignores an in-flight calculation after the selected diameter changes',async()=>{
 let resolve!:(value:unknown)=>void;
 vi.mocked(apiClient.post).mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
 mount();await ready();fireEvent.click(screen.getByRole('button',{name:'Calculate'}));
 fireEvent.change(screen.getByLabelText('Nominal Diameter'),{target:{value:'1000'}});
 await act(async()=>{resolve(response);});
 expect(values().specifications.go).toBeUndefined();
 expect(screen.getByRole('button',{name:'Calculate'})).toBeDisabled();
});
