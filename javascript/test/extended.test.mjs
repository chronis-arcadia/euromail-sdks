import {test} from "node:test";
import assert from "node:assert/strict";
import {EuroMail} from "../dist/index.js";
test("API and management keys stay on their intended routes",async()=>{
 const log=[];
 const client=new EuroMail({apiKey:"api",automationKey:"manage",fetch:async(url,options)=>{
 log.push([url,options.method,options.headers.get("authorization")]);return Response.json({result:[]})}});
 await client.list({status:"scheduled"});await client.update("id",{subject:"Later"});await client.cancel("id");await client.metrics();await client.webhooks("id");
 assert.deepEqual(log.map(row=>row[1]),["GET","PATCH","POST","GET","POST"]);
 assert.equal(log[3][2],"Bearer api");
 assert.deepEqual(log[4],["https://app.euromail.net/api/management/manage_webhooks","POST","Bearer manage"]);
});
