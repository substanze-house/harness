import fs from 'node:fs';
import {planLocally,runLocalPlan} from '../src/lib/local-orchestration';
import {LOCAL_ORCHESTRATOR} from '../src/lib/local-orchestrator';
import type {DespachoWorkspaceState} from '../src/stores/despacho-workspace';
const allowed=[{id:LOCAL_ORCHESTRATOR,label:'Local reasoning',provider:'local'}];
const files:Record<string,any>={};
const workspace={files,writeFile:(path:string,content:string,author:string)=>{files[path]={path,content,author,updatedAt:Date.now()};},listFiles:()=>Object.values(files),readFile:(path:string)=>files[path]??null} as DespachoWorkspaceState;
const original=globalThis.fetch;globalThis.fetch=async(input,options)=>{if(!String(input).startsWith('http://127.0.0.1:8092/v1/'))throw Error('External requests forbidden in local file test');return original(input,options);};
try{
 const plan=await planLocally('Crea un único archivo saludo.txt con el texto exacto Hola SUBSTANZE. No necesitas especialistas. El criterio es que exista saludo.txt y contenga Hola SUBSTANZE.',allowed);
 console.log('PLAN',JSON.stringify(plan));
 const output=await runLocalPlan(plan,{currentAllowed:allowed,workspace,tools:true,repair:true,onProgress:e=>console.log(e.phase)});
 fs.writeFileSync('test-results/local-file-probe.json',JSON.stringify({plan,output,files},null,2));
 if(output.status!=='complete'||!files['saludo.txt']?.content.includes('Hola SUBSTANZE'))throw Error('Local file probe did not pass');
 console.log('PASS real local planning, execution, file authorization and final review; only isolated memory files used.');
}finally{globalThis.fetch=original;}
