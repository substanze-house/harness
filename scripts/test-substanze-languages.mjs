import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const out=process.env.SUBSTANZE_TEST_OUTPUT??'test-results/substanze';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
page.setDefaultTimeout(10000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
await context.route(/^https:\/\//,route=>route.fulfill({status:402,json:{error:{message:'Local test: remote calls blocked'}}}));
await context.addInitScript(()=>{
 if(localStorage.getItem('substanze-locale-test'))return;localStorage.setItem('substanze-locale-test','1');
 localStorage.setItem('substanze-settings',JSON.stringify({state:{apiKeys:{openrouter:'fixture-not-a-real-key'},customModels:[],connections:[],theme:'dark',lang:'es',defaultModel:'',orchestratorModel:'',autoStartEngine:false},version:0}));
 localStorage.setItem('substanze-chat',JSON.stringify({state:{conversations:[{id:'locale-chat',title:'Mi conversación / my conversation',messages:[{id:'m',role:'user',content:'Hello. Mi texto original.',createdAt:1,status:'done'}],model:'',createdAt:1,updatedAt:1}],activeId:'locale-chat'},version:0}));
 localStorage.setItem('substanze-projects',JSON.stringify({state:{projects:[{id:'fixture',name:'Café Aurora',description:'My original project description',type:'landing',style:'modern',status:'draft',brief:'Horario y contacto',files:[{path:'index.html',content:'<h1>Café Aurora</h1>',language:'html'}],createdAt:1,updatedAt:1,deployments:[],tags:[]}],activeId:null},version:0}));
});
async function navigate(route){await page.goto('http://127.0.0.1:4173'+route);await page.locator('.workspace-header').waitFor();await page.waitForTimeout(300);}
async function selectLanguage(code){await page.getByRole('button',{name:/^(Idioma|Language)$/}).click();await page.getByRole('menuitemradio',{name:code==='es'?'Español':'English',exact:true}).click();await page.waitForFunction(code=>document.documentElement.lang===code,code);}
async function dump(name){await fs.writeFile(`${out}/${name}.txt`,await page.locator('body').innerText());await page.screenshot({path:`${out}/${name}.png`,animations:'disabled'});assert.equal(await page.title(),'SUBSTANZE');assert.doesNotMatch(await page.locator('body').innerText(),/Depadua House|SubstanzeHouse|Substance/);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,name+' overflow');}
try{
 await navigate('/chat/locale-chat');const input=page.getByRole('textbox',{name:'Escribir un mensaje',exact:true});await input.fill('Borrador conservado / draft retained');await selectLanguage('en');assert.equal(await page.getByRole('textbox',{name:'Write a message',exact:true}).inputValue(),'Borrador conservado / draft retained');await page.getByText('Hello. Mi texto original.',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('substanze-settings')).state.apiKeys.openrouter),'fixture-not-a-real-key');await dump('chat-en');
 await page.reload();assert.equal(await page.locator('html').getAttribute('lang'),'en');
 for(const lang of ['en','es']){
  await selectLanguage(lang);
  for(const [route,name]of [['/','home'],['/chat/locale-chat','chat'],['/orchestrator','orchestrator'],['/websites','websites'],['/images','images'],['/videos','videos'],['/audio','audio'],['/files','files'],['/websites/fixture','project'],['/settings','settings']]){await navigate(route);await dump(`${name}-${lang}`);}
  const tabs=page.locator('.settings-nav [role=tab]');for(let i=0;i<await tabs.count();i++){await tabs.nth(i).click();await dump(`settings-${i}-${lang}`);}
  await navigate('/websites');await page.getByRole('button',{name:lang==='es'?'Nuevo proyecto':'New project',exact:true}).first().click();const wizard=page.getByRole('dialog');await wizard.locator('#name').fill('Proyecto del usuario');for(let step=0;step<4;step++){await dump(`wizard-${step}-${lang}`);if(step<3)await wizard.getByRole('button',{name:lang==='es'?'Siguiente':'Next',exact:true}).click();}await page.keyboard.press('Escape');
  await navigate('/chat/locale-chat');await page.getByRole('button',{name:lang==='es'?/Elegir proveedor y modelo/:/Choose provider and model/}).first().click();await dump(`model-picker-${lang}`);await page.keyboard.press('Escape');
 }
 assert.deepEqual(errors,[]);console.log('PASS SUBSTANZE: both languages, 10 routes, all settings tabs, project wizard, model picker, draft retention, language persistence, original content and credentials preserved. Remote requests blocked.');
}catch(error){await page.screenshot({path:`${out}/failure.png`});console.error((await page.locator('body').innerText()).slice(-4000));throw error;}finally{await browser.close();}
