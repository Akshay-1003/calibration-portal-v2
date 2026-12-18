import { beforeEach, expect, it, vi } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';
import { axiosClient } from '../core/api/axiosClient';
import { downloadInvoiceGst, gstExportSelection } from '../utils/invoiceGstExport';
vi.mock('../core/api/axiosClient',()=>({axiosClient:{getInstance:vi.fn()}}));
const get=vi.fn();
beforeEach(()=>{vi.clearAllMocks();vi.mocked(axiosClient.getInstance).mockReturnValue({get} as unknown as ReturnType<typeof axiosClient.getInstance>);});
it('builds repeated multi-month query parameters without duplicates or page limits',()=>{
 const result=gstExportSelection(2026,[10,8,10,9],'firm-1');
 const url=new URL(result.url,'https://test.invalid');
 expect(url.searchParams.getAll('months')).toEqual(['8','9','10']);
 expect(url.searchParams.get('year')).toBe('2026');expect(url.searchParams.get('billing_firm_id')).toBe('firm-1');
 expect(url.searchParams.has('page')).toBe(false);
 expect(result.filename).toBe('GST-Sales-2026-08_09_10.xlsx');
 for(const [year,months,firm] of [[2026,[],'firm'],[2026,[13],'firm'],[1800,[1],'firm'],[2026,[1],'']] as const)expect(()=>gstExportSelection(year,[...months],firm)).toThrow();
});
it('downloads an authenticated Excel blob with a stable filename',async()=>{
 get.mockResolvedValue({data:new Blob(['sample-xlsx'])});
 const objectUrl=vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:gst-test');
 const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(this:HTMLAnchorElement){expect(this.download).toBe('GST-Sales-2026-01_02.xlsx');});
 await downloadInvoiceGst(2026,[1,2],'firm-1');
 expect(get).toHaveBeenCalledWith('/invoices/gst-export?year=2026&billing_firm_id=firm-1&months=1&months=2',{responseType:'blob',timeout:120000});
 expect(click).toHaveBeenCalledOnce();expect(objectUrl).toHaveBeenCalledOnce();
});
it('shows backend reconciliation errors instead of downloading an error blob',async()=>{
 vi.stubGlobal('Blob',NodeBlob);
 get.mockRejectedValue({response:{data:new NodeBlob([JSON.stringify({detail:'Invoice totals do not reconcile.'})],{type:'application/json'})}});
 await expect(downloadInvoiceGst(2026,[1],'firm-1')).rejects.toThrow('Invoice totals do not reconcile.');
 vi.unstubAllGlobals();
});
