#!/usr/bin/env node
import {EuroMail,EuroMailError} from "./dist/index.js";
const env=process.env;
const client=new EuroMail({apiKey:env.EUROMAIL_API_KEY,automationKey:env.EUROMAIL_AUTOMATION_TOKEN,baseUrl:env.EUROMAIL_API_URL,managementUrl:env.EUROMAIL_APP_URL});
const json=process.argv.includes("--json");
const [command,id,domainId]=process.argv.slice(2).filter(x=>!x.startsWith("--"));
function required(value){if(!value)throw new Error("missing input");return value}
const commands={
 check:()=>client.connection(),
 list:()=>client.list(id?{after:id}:{}),
 scheduled:()=>client.list({status:"scheduled"}),
 status:()=>client.get(required(id)),
 domains:()=>client.manage("list_domains",{projectId:required(id)}),
 dns:()=>client.manage("get_dns_records",{projectId:required(id),domainId:required(domainId)}),
 verify:()=>client.manage("refresh_domain",{projectId:required(id),domainId:required(domainId)}),
 usage:()=>client.usage(), metrics:()=>client.metrics(),
 templates:()=>id?client.templates.get(id):client.templates.list(),
 webhooks:()=>client.webhooks(required(id)),
 simulate:()=>client.simulate(id??"delivered"),
 test:()=>{
  if(!process.argv.includes("--confirm"))throw new Error("confirm required");
  return client.send({from:required(env.EUROMAIL_FROM),to:required(env.EUROMAIL_TO),subject:"EuroMail connection test",text:"Your EuroMail test message."},{idempotencyKey:required(env.EUROMAIL_REQUEST_ID)});
 }
};
if(!command||command==="help")console.log("euromail check | list [after] | scheduled | status ID | domains PROJECT | dns PROJECT DOMAIN | verify PROJECT DOMAIN | usage | metrics | templates [id] | webhooks PROJECT | simulate [outcome] | test --confirm   [--json]");
else try{
 if(!Object.hasOwn(commands,command))throw new Error();
 const data=await commands[command]();
 if(json)console.log(JSON.stringify(data));else console.dir(data,{depth:6,colors:!!process.stdout.isTTY});
}catch(e){
 const error=e instanceof EuroMailError?{status:e.status,code:e.code,retry_after:e.retryAfter}:{code:"check_inputs_or_connection"};
 console.error(json?JSON.stringify(error):"EuroMail · "+error.code+" · see euromail help");
 process.exitCode=1;
}
