import fs from 'node:fs';
import {distillLocally,planLocally,runLocalPlan} from '../src/lib/local-orchestration';
import {LOCAL_ORCHESTRATOR} from '../src/lib/local-orchestrator';
const allowed=[{id:LOCAL_ORCHESTRATOR,label:'DeepSeek R1 local',provider:'local'}];
const original=globalThis.fetch;
globalThis.fetch=async(input,options)=>{if(!String(input).startsWith('http://127.0.0.1:8092/v1/'))throw Error('External request blocked in local probe');return original(input,options);};
const start=Date.now();
try{
 const goal=await distillLocally('Explica brevemente por qué 6 multiplicado por 7 es 42. No crees archivos.');
 console.log('Local distillation:',goal);
 const plan=await planLocally(goal,allowed);console.log('Local plan:',JSON.stringify(plan));
 const out=await runLocalPlan(plan,{currentAllowed:allowed,tools:false,repair:false,onProgress:event=>console.log(event.phase,event.model)});
 const evidence={goal,plan,result:out,ms:Date.now()-start};fs.writeFileSync('test-results/local-live-probe.json',JSON.stringify(evidence,null,2));console.log('LIVE RESULT',out.status,out.answer,out.review);
 if(out.status!=='complete'||!/42/.test(out.answer))throw Error('Local end-to-end verification did not pass');
}finally{globalThis.fetch=original;}
