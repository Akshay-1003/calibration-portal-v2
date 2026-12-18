import { afterEach, expect, it, vi } from 'vitest';
import { apiClient, ApiError } from '../core/api/client';
afterEach(()=>vi.unstubAllGlobals());
it('extracts a readable error from the backend errors envelope',async()=>{
 const message='Select a laboratory context before accessing laboratory data.';
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({errors:[{code:'VACLE-403',message,target:'Authorization',type:'Forbidden'}]}),{status:403,headers:{'Content-Type':'application/json'}})));
 try {await apiClient.get('/notifications/whatsapp-test/config');throw new Error('Expected rejection');}
 catch(error){expect(error).toBeInstanceOf(ApiError);expect((error as ApiError).status).toBe(403);expect((error as Error).message).toBe(message);}
});
it('retains standard FastAPI detail errors',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({detail:'Access denied'}),{status:403})));
 await expect(apiClient.get('/notifications/whatsapp-test/config')).rejects.toThrow('Access denied');
});
