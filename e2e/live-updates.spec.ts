import {test,expect} from '@playwright/test';
test('a remote group message appears through the live connection without reloading',async({page,browser})=>{
 const owner=page.context().request;await owner.post('/api/auth/register',{data:{name:'Live owner',email:`live-owner-${Date.now()}@example.test`,password:'live-browser-password'}});
 const group=await (await owner.post('/api/squads',{data:{name:'Anlık sohbet'}})).json();
 const other=await browser.newContext({baseURL:'http://127.0.0.1:3177'});
 try{
   await other.request.post('/api/auth/register',{data:{name:'Live member',email:`live-member-${Date.now()}@example.test`,password:'live-browser-password'}});
   const invite=await (await owner.post(`/api/squads/${group.id}/invite`,{data:{}})).json();await other.request.post('/api/squads/join',{data:{token:invite.token}});
   const live=page.waitForResponse(r=>r.url().endsWith('/api/live'));await page.goto('/');await live;
   await page.locator('.group-row').filter({hasText:'Anlık sohbet'}).click();await expect(page.getByLabel('Mesaj',{exact:true})).toBeVisible();
   await other.request.post(`/api/squads/${group.id}/action`,{data:{action:'message',text:'Bu mesaj anında geldi'}});
   await expect(page.getByText('Bu mesaj anında geldi',{exact:true})).toBeVisible({timeout:3000});
   // The old 4-second polling path is now a 30-second fallback.
   await page.evaluate(()=>{window.dispatchEvent(new Event('offline'));window.dispatchEvent(new Event('online'));});
   await other.request.post(`/api/squads/${group.id}/action`,{data:{action:'message',text:'Bağlantı sonrası devam'}});
   await expect(page.getByText('Bağlantı sonrası devam',{exact:true})).toBeVisible({timeout:3000});
 }finally{await other.close();}
});
