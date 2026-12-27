const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ids=["sidebar","navigation","crumb","role","supplier-role","theme","mobile","search-open","content","modal","modal-title","modal-body","toast"];
const nodes=Object.fromEntries(ids.map(id=>[id,{innerHTML:"",textContent:"",value:"",classList:{add(){},remove(){},toggle(){}},querySelector(){return null},querySelectorAll(){return []}}]));
const listeners={},ctx={console,document:{getElementById:id=>nodes[id]||null,documentElement:{dataset:{}},addEventListener:(name,fn)=>{listeners[name]=fn;}},window:{addEventListener(){},scrollTo(){}},location:{hash:"#/dashboard"},localStorage:{getItem(){return null},setItem(){}},setTimeout:()=>0,clearTimeout(){},Date,Intl,URL,Blob};
vm.createContext(ctx);const run=x=>vm.runInContext(x,ctx);
run(fs.readFileSync(__dirname+"/model.js","utf8"));run(fs.readFileSync(__dirname+"/ui.js","utf8"));
const expected={
 "Administrator":["dashboard","cases","approvals","flow","journey","stage/1","stage/2","stage/3","stage/4","stage/5","stage/6","stage/7","suppliers","contracts","reports","audit","settings"],
 "Requester":["dashboard","cases","tasks","journey","new","stage/1","stage/2"],
 "Manager":["dashboard","tasks","approvals","journey","stage/1","stage/2","stage/4","stage/5"],
 "Procurement":["dashboard","cases","tasks","journey","stage/2","stage/3","stage/4","stage/5","stage/6","stage/7","stage/8","stage/9","suppliers","contracts","reports"],
 "Supplier":["dashboard","stage/3","tasks","journey","stage/6","stage/7","stage/8","stage/9","stage/10","stage/11","stage/12","suppliers"],
 "Legal":["dashboard","tasks","approvals","journey","stage/5","stage/6","stage/7","contracts"],
 "Receiving":["dashboard","tasks","journey","stage/8","stage/9"],
 "Finance / AP":["dashboard","tasks","approvals","journey","stage/2","stage/8","stage/9","stage/10","stage/11","stage/12","stage/13","reports"],
 "Treasury":["dashboard","tasks","journey","stage/11","stage/12","stage/13"]
};
const routes=["dashboard","cases","cases?filter=exceptions","new","tasks","approvals","flow","journey","suppliers","contracts","reports","audit","settings"];
const idsCases=run("db.cases.map(c=>c.id)");
for(let n=1;n<=13;n++){routes.push("stage/"+n);for(const id of idsCases)routes.push("stage/"+n+"/"+id)}
const links=html=>Array.from(html.matchAll(/href="#\/([^"]+)"/g),m=>m[1].replace(/&amp;/g,"&"));
let rendered=0,blocked=0,allowed=0,linkChecks=0;
for(const role of run("M.ROLES")){
 run("setRole("+JSON.stringify(role)+",'SUP-101')");
 const nav=run("navItems().map(x=>x[0])");
 assert.deepEqual(Array.from(nav),expected[role],role+" navigation matrix");
 run("renderNav('dashboard')");
 assert.deepEqual(links(nodes.navigation.innerHTML),expected[role],role+" visible navigation");
 for(const route of routes){
  ctx.location.hash="#/"+route;
  try{
   run("render()");const html=nodes.content.innerHTML;assert.ok(html.includes("<h1>"));assert.ok(!html.includes("[object Object]"));
   const permitted=expected[role].includes(run("pageKey("+JSON.stringify(route)+")"));
   if(!permitted){assert.ok(html.includes("Page not available for "+role));blocked++;}
   else{assert.ok(!html.includes("Page not available for "+role));allowed++;}
   for(const href of [...links(nodes.navigation.innerHTML),...links(html)]){assert.ok(expected[role].includes(run("pageKey("+JSON.stringify(href)+")")),"Link to unauthorized route: "+href);linkChecks++;}
   rendered++;
  }catch(e){throw Error(role+" / "+route+": "+e.message)}
 }
 console.log("PASS",role,"role navigation + route access");
}
run("setRole('Administrator')");
const h=run("swimlane()");for(let n=1;n<=7;n++)assert.ok(h.includes('href="#/stage/'+n+'"'));for(let n=8;n<=13;n++)assert.ok(!h.includes('href="#/stage/'+n+'"'));assert.ok(h.includes("Reconciliation"));
console.log("PASS administrator full 13-stage overview, only authorized operational links");
for(const r of run("M.ROLES")){run("setRole("+JSON.stringify(r)+",'SUP-101')");for(const c of idsCases){const actionCount=run("M.getActions(findCase("+JSON.stringify(c)+"),db,role,supplier).length");if(actionCount){const stage=run("M.currentStage(findCase("+JSON.stringify(c)+"))");assert.ok(expected[r].includes("stage/"+stage),r+" action stage missing")}}}
console.log("PASS all actionable demo stages have role permission");
ctx.location.hash="#/stage/9";nodes.role.onchange({target:{value:"Requester"}});assert.equal(ctx.location.hash,"#/dashboard");run("render()");assert.ok(!nodes.navigation.innerHTML.includes("Goods receipts"));
console.log("PASS role switch returns to new dashboard");
console.log("PASS "+rendered+" role/route checks ("+blocked+" unauthorized blocked; "+allowed+" authorized pages), "+linkChecks+" visible-link checks; DOM stub, no live browser layout");
