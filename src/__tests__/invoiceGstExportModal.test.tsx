import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InvoiceGstExport } from '../components/billing/InvoiceGstExport';
import { downloadInvoiceGst } from '../utils/invoiceGstExport';
vi.mock('../hooks/queries/accountDetails',()=>({useAccountDetailsQuery:()=>({data:{accountDetails:[{id:'firm-1',firm_name:'Sample Trading Firm'}]},isLoading:false,isError:false})}));
vi.mock('../utils/invoiceGstExport',()=>({downloadInvoiceGst:vi.fn()}));
vi.mock('sonner',()=>({toast:{success:vi.fn(),error:vi.fn()}}));
beforeEach(()=>{
 vi.clearAllMocks();
 Object.defineProperty(Element.prototype,'getAnimations',{configurable:true,value:()=>[]});
 Object.defineProperty(Element.prototype,'scrollIntoView',{configurable:true,value:()=>{}});
 vi.stubGlobal('ResizeObserver',class{observe(){}unobserve(){}disconnect(){}});
});
it('selects a year and multiple months before downloading the GST workbook',async()=>{
 vi.mocked(downloadInvoiceGst).mockResolvedValue(undefined);
 render(<InvoiceGstExport/>);
 fireEvent.click(screen.getByRole('button',{name:'Download Excel'}));
 await screen.findByRole('dialog');
 fireEvent.click(screen.getByRole('button',{name:'Clear'}));
 const buttons=screen.getAllByRole('button',{name:'Download Excel'});const submit=buttons[buttons.length-1];
 expect(submit).toBeDisabled();
 fireEvent.change(screen.getByLabelText('Year'),{target:{value:'2026'}});
 fireEvent.click(screen.getByRole('checkbox',{name:'January'}));
 fireEvent.click(screen.getByRole('checkbox',{name:'March'}));
 await waitFor(()=>expect(submit).toBeEnabled());
 fireEvent.click(submit);
 await waitFor(()=>expect(downloadInvoiceGst).toHaveBeenCalledWith(2026,[1,3],'firm-1'));
});
