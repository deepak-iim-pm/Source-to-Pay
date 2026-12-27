"use strict";
const M=MODEL, $=id=>document.getElementById(id);
const E=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
const inr=n=>E(M.money(n)), iso=s=>s?E(s):"—", tstamp=s=>s?E(new Date(s).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"})):"—";
const store={get:(k,f)=>{try{return JSON.parse(localStorage.getItem(k))??f}catch{return f}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
let db=store.get("spendflow-s2p-v5-db",null);if(!db||db.version!==1||!Array.isArray(db.cases))db=M.demoSeed();
let role=store.get("spendflow-s2p-v5-role","Administrator");if(!M.ROLES.includes(role))role="Administrator";
let supplier=store.get("spendflow-s2p-v5-supplier","SUP-101"),theme=store.get("spendflow-s2p-v5-theme","dark");
let currentDialog=null,toastTimer=null,selectedCase="SF-101";
const NAV_ITEMS={
 dashboard:["▦","Dashboard"],cases:["▤","All sourcing cases"],tasks:["✓","My work queue"],approvals:["☑","Approval center"],flow:["⇄","Lifecycle swimlane"],journey:["↗","Role journeys"],new:["＋","Create intake"],suppliers:["◇","Supplier onboarding"],contracts:["▧","Contract register"],reports:["▥","Spend & reports"],audit:["◷","Audit history"],settings:["⚙","Settings & scope"]
};
const stageItem=(n,label)=>["stage/"+n,String(n).padStart(2,"0"),label||M.stage(n).name];
const item=(route,label)=>[route,NAV_ITEMS[route][0],label||NAV_ITEMS[route][1]];
const group=(name,...items)=>[name,items];
const ROLE_NAV={
 Administrator:[
  group("Workspace",item("dashboard"),item("cases"),item("approvals"),item("flow"),item("journey")),
  group("Source to Contract",...([1,2,3,4,5,6,7].map(n=>stageItem(n)))),
  group("Supporting modules",item("suppliers","Supplier register"),item("contracts"),item("reports"),item("audit"),item("settings"))
 ],
 Requester:[
  group("Workspace",item("dashboard"),item("cases","My requests"),item("tasks"),item("journey","My role journey")),
  group("Source to Contract",item("new","Create intake"),stageItem(1,"My intake requests"),stageItem(2,"Requirements status"))
 ],
 Manager:[
  group("Workspace",item("dashboard"),item("tasks","My decisions"),item("approvals"),item("journey","My role journey")),
  group("Source to Contract",stageItem(1,"Intake approvals"),stageItem(2,"Requirements review"),stageItem(4,"Evaluation results"),stageItem(5,"Award approvals"))
 ],
 Procurement:[
  group("Workspace",item("dashboard"),item("cases"),item("tasks"),item("journey","My role journey")),
  group("Source to Contract",stageItem(2,"Requirements & budget"),stageItem(3,"Sourcing & RFx"),stageItem(4,"Evaluation & scoring"),stageItem(5,"Award status"),stageItem(6,"Contract negotiation status"),stageItem(7,"Contract execution / release")),
  group("Purchase to Pay",stageItem(8,"Purchase orders"),stageItem(9,"Delivery status")),
  group("Supporting modules",item("suppliers","Supplier qualification"),item("contracts"),item("reports"))
 ],
 Supplier:[
  group("Supplier workspace",item("dashboard","Supplier dashboard"),stageItem(3,"RFx opportunities"),item("tasks","My actions"),item("journey","My role journey")),
  group("Contracts & orders",stageItem(6,"Contract negotiation"),stageItem(7,"Contract signatures"),stageItem(8,"My purchase orders"),stageItem(9,"Delivery status")),
  group("Invoices & payment",stageItem(10,"My invoices"),stageItem(11,"Invoice status"),stageItem(12,"Payment status")),
  group("Supporting modules",item("suppliers","My supplier profile"))
 ],
 Legal:[
  group("Workspace",item("dashboard"),item("tasks","My legal work queue"),item("approvals","Legal approvals"),item("journey","My role journey")),
  group("Source to Contract",stageItem(5,"Approved awards"),stageItem(6,"Contract negotiation"),stageItem(7,"Contract execution")),
  group("Supporting modules",item("contracts"))
 ],
 Receiving:[
  group("Workspace",item("dashboard"),item("tasks","Receiving work queue"),item("journey","My role journey")),
  group("Purchase to Pay",stageItem(8,"Incoming purchase orders"),stageItem(9,"Goods receipts / GRN"))
 ],
 "Finance / AP":[
  group("Workspace",item("dashboard"),item("tasks","Finance work queue"),item("approvals","Finance approvals"),item("journey","My role journey")),
  group("Source to Contract",stageItem(2,"Budget approval")),
  group("Purchase to Pay",stageItem(8,"Purchase order reference"),stageItem(9,"Goods receipt reference"),stageItem(10,"Invoice receipt"),stageItem(11,"Three-way match"),stageItem(12,"Payment status"),stageItem(13,"ERP reconciliation")),
  group("Supporting modules",item("reports","Financial reports"))
 ],
 Treasury:[
  group("Workspace",item("dashboard"),item("tasks","Payment work queue"),item("journey","My role journey")),
  group("Purchase to Pay",stageItem(11,"Approved invoices"),stageItem(12,"Payment processing"),stageItem(13,"Reconciliation status"))
 ]
};
const navFor=(r=role)=>ROLE_NAV[r]||ROLE_NAV.Administrator;
const navItems=(r=role)=>navFor(r).flatMap(g=>g[1]);
const pageKey=route=>{const p=String(route||"dashboard").split("?")[0].split("/");return p[0]==="stage"?"stage/"+p[1]:p[0]};
const allowedRoute=(route,r=role)=>navItems(r).some(x=>x[0]===pageKey(route));
const allowedStage=(n,r=role)=>allowedRoute("stage/"+n,r);
const stagesFor=(r=role)=>M.STAGES.filter(s=>allowedStage(s.n,r));
function link(route,label,style="btn",extra=""){if(!allowedRoute(route))return "";return '<a class="'+style+'" href="#/'+E(route)+'" '+extra+'>'+E(label)+'</a>'}
function button(cmd,label,style="btn",attrs={}){return '<button type="button" class="'+style+'" data-cmd="'+E(cmd)+'" '+Object.entries(attrs).map(([k,v])=>'data-'+k+'="'+E(v)+'"').join(" ")+ '>'+E(label)+'</button>'}
function badge(text,kind=""){return '<span class="badge '+kind+'">'+E(text)+'</span>'}
const caseBadge=c=>badge(M.status(c),M.exception(c)?"warn":M.finished(c)?"good":"");
const isStageComplete=(c,n)=>M.currentStage(c)>n||((c.step==="complete"||c.step==="contract_complete")&&M.currentStage(c)===n);
const cLink=(c,n=M.currentStage(c))=>"stage/"+n+"/"+c.id;
const stageAllowed=(c,n)=>allowedStage(n)&&(role!=="Supplier"||M.vendorStageVisible(c,n,supplier));
const defaultRoute=c=>{const reached=stagesFor().filter(s=>s.n<=M.currentStage(c)&&stageAllowed(c,s.n));return reached.length?cLink(c,reached[reached.length-1].n):"dashboard"};
const visibleCases=()=>db.cases.filter(c=>M.canSee(c,role,supplier)&&stagesFor().some(s=>s.n<=M.currentStage(c)&&stageAllowed(c,s.n)));
const isOwnAward=c=>c.award?.approved&&c.award.supplier===supplier;
const findCase=id=>db.cases.find(c=>c.id===id);
const panel=(title,body,action="")=>'<section class="panel"><div class="panel-head"><h2>'+E(title)+'</h2>'+action+'</div><div class="panel-body">'+body+'</div></section>';
const pad=(title,body)=>'<section class="panel pad"><h2>'+E(title)+'</h2>'+body+'</section>';
function page(title,desc,action="",eyebrow=""){return '<div class="pagehead"><div>'+(eyebrow?'<div class="eyebrow">'+E(eyebrow)+'</div>':'')+'<h1>'+E(title)+'</h1><p>'+E(desc)+'</p></div><div class="actions align-end">'+action+'</div></div>'}
function kv(rows){return '<div class="kv">'+rows.map(([k,v])=>'<div>'+E(k)+'</div><div>'+((v===null||v===undefined||v==="")?"—":v)+'</div>').join("")+'</div>'}
function table(headers,rows,empty="No records yet."){return '<div class="table-wrap"><table><thead><tr>'+headers.map(x=>'<th>'+E(x)+'</th>').join("")+'</tr></thead><tbody>'+(rows.length?rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join("")+'</tr>').join(""):'<tr><td colspan="'+headers.length+'" class="empty">'+E(empty)+'</td></tr>')+'</tbody></table></div>'}
function banner(title,desc,action="",kind=""){return '<div class="banner '+kind+'"><div><h2>'+E(title)+'</h2><p>'+E(desc)+'</p></div><div class="actions">'+action+'</div></div>'}
function metric(label,value,sub,route,sym=""){const inner='<span class="sym">'+E(sym)+'</span><div class="label">'+E(label)+'</div><b>'+E(value)+'</b><small>'+E(sub)+'</small>';return allowedRoute(route)?'<a href="#/'+E(route)+'" class="panel metric">'+inner+'</a>':'<div class="panel metric">'+inner+'</div>'}
function persist(){store.set("spendflow-s2p-v5-db",db)}
function flash(msg){clearTimeout(toastTimer);$("toast").textContent=msg;$("toast").classList.remove("hidden");toastTimer=setTimeout(()=>$("toast").classList.add("hidden"),3200)}
function go(r){if(location.hash==="#/"+r)render();else location.hash="#/"+r}
function setRole(r,s){if(!M.ROLES.includes(r))return;role=r;if(s)supplier=s;store.set("spendflow-s2p-v5-role",role);store.set("spendflow-s2p-v5-supplier",supplier);renderHeader()}
function changeTheme(){theme=theme==="dark"?"light":"dark";store.set("spendflow-s2p-v5-theme",theme);renderHeader()}
function renderHeader(){document.documentElement.dataset.theme=theme;$("theme").textContent=theme==="dark"?"☼":"☾";$("role").innerHTML=M.ROLES.map(r=>'<option '+(r===role?"selected ":"")+'value="'+E(r)+'">'+E(r)+'</option>').join("");$("supplier-role").innerHTML=db.suppliers.map(s=>'<option value="'+E(s.id)+'" '+(s.id===supplier?"selected":"")+'>'+E(s.name)+'</option>').join("");$("supplier-role").classList.toggle("hidden",role!=="Supplier");}
function renderNav(route){const active=pageKey(route);$("navigation").innerHTML=navFor().filter(g=>g[1].length).map(([h,items])=>'<div class="nav-group">'+E(h)+'</div>'+items.map(([r,i,n])=>'<a class="nav-item '+(active===r?"active":"")+'" href="#/'+E(r)+'"><span class="nav-icon '+(r.startsWith("stage/")?"nav-stage":"")+'">'+E(i)+'</span>'+E(n)+'</a>').join("")).join("")}
function stageStrip(c,n){return '<div class="stage-strip">'+M.STAGES.filter(s=>stageAllowed(c,s.n)).map(s=>'<a class="stage-link '+(isStageComplete(c,s.n)?"done ":"")+(M.currentStage(c)===s.n&&!M.finished(c)?"current ":"")+(n===s.n?"selected":"")+'" href="#/'+cLink(c,s.n)+'" title="'+E(s.desc)+'"><span class="num">'+(isStageComplete(c,s.n)?"✓":s.n)+'</span><b>'+E(s.name)+'</b></a>').join("")+'</div>'}
function pipeline(cases){
 const segment=(arr,title,klass="")=>arr.length?'<div class="stage-section"><h2>'+E(title)+'</h2><span class="rule"></span></div><div class="pipeline '+klass+'" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">'+arr.map(s=>{const count=cases.filter(c=>M.currentStage(c)===s.n&&!M.finished(c)).length;return '<a class="pipe" href="#/stage/'+s.n+'"><span class="count">'+count+'</span><span class="num">'+String(s.n).padStart(2,"0")+'</span><b>'+E(navItems().find(x=>x[0]==="stage/"+s.n)?.[2]||s.name)+'</b><small>'+E(s.role)+'</small></a>'}).join("")+'</div>':"";
 return segment(stagesFor().filter(s=>s.n<=7),"Source to Contract")+segment(stagesFor().filter(s=>s.n>7),"Purchase to Pay","p2p");
}
function ownTask(c){return M.getActions(c,db,role,supplier).length>0}
function workList(cases){return cases.length?cases.slice(0,6).map(c=>'<div class="task"><div><div class="task-title">'+E(c.title)+'</div><div class="small">'+E(c.id)+' · '+E(M.status(c))+'</div></div>'+link(defaultRoute(c),"Open","btn small-btn")+'</div>').join(""):'<div class="empty">No actionable items in this role. Switch role or open the lifecycle.</div>'}
function vendorDashboard(){
 const cases=visibleCases(),opps=cases.filter(c=>c.step==="rfx_open"),quotes=cases.filter(c=>c.quotes.some(q=>q.supplier===supplier)),orders=cases.filter(c=>isOwnAward(c)&&c.po),invoices=cases.filter(c=>isOwnAward(c)&&c.invoice),mine=cases.filter(ownTask);
 return page("Supplier dashboard",M.supplierName(db,supplier)+" · your business opportunities, awarded contracts and delivery commitments.",link("stage/3","Explore RFx opportunities","btn primary")+link("suppliers","My profile"))+
 '<div class="metrics">'+metric("Open RFx invitations",opps.length,"Invited opportunities","stage/3","◇")+metric("My submitted quotes",quotes.length,"Submitted or revised","stage/3","≡")+metric("My purchase orders",orders.length,"Awarded supplier orders","stage/8","▣")+metric("My invoices",invoices.length,"Submitted invoices","stage/10","₹")+'</div>'+
 '<div class="grid2"><div class="stack">'+panel("RFx marketplace",vendorMarket(opps),link("stage/3","See all","btn small-btn"))+panel("My orders",orders.length?orders.map(c=>'<div class="task"><div><div class="task-title">'+E(c.title)+'</div><div class="small">'+E(c.po.id)+' · '+E(c.po.ack?"Acknowledged":"Awaiting acknowledgement")+'</div></div>'+link(cLink(c,8),"View","btn small-btn")+'</div>').join(""):'<div class="empty">No awarded purchase orders.</div>')+'</div><div class="stack">'+panel("My actions",workList(mine))+panel("Supplier qualification",kv([["Supplier",E(M.supplierName(db,supplier))],["Status",badge(db.suppliers.find(s=>s.id===supplier)?.state||"Unknown","neutral")]])+link("suppliers","View profile","btn small-btn"))+'</div></div>';
}
function vendorMarket(cases){return cases.length?'<div class="market-grid">'+cases.map(c=>{const r=c.rfx,q=c.quotes.find(x=>x.supplier===supplier),open=c.step==="rfx_open"&&r.deadline>=M.today();return '<section class="panel supplier-card"><div>'+badge(open?"Open":"Closed",open?"good":"neutral")+' '+badge(r.type,"neutral")+'</div><h3>'+E(c.title)+'</h3><p class="desc">'+E(c.req?.spec||c.need)+'</p><div class="small">'+E(c.id)+' · '+E(c.req?.qty||0)+' units · Due '+iso(r.deadline)+'</div>'+badge(q?"Quote submitted":"Not quoted",q?"good":"warn")+'<div class="actions">'+link(cLink(c,3),open?"View & quote":"View my quotation","btn primary small-btn")+'</div></section>'}).join("")+'</div>':'<div class="empty">No supplier opportunities.</div>'}
function dashboard(){
 if(role==="Supplier")return vendorDashboard();
 const cases=visibleCases(),open=cases.filter(c=>!M.finished(c)),mine=cases.filter(ownTask),count=(fn)=>cases.filter(fn).length,stageCount=n=>count(c=>M.currentStage(c)===n&&!M.finished(c)),sum=fn=>cases.reduce((a,c)=>a+fn(c),0),contractValue=sum(c=>c.contract?.executed?M.totals(c.contract.qty,c.contract.rate,c.contract.tax).total:0),draft=cases.find(c=>c.id==="SF-101");
 const metrics={
 Administrator:[["Active sourcing cases",open.length,"Across enterprise","cases","▤"],["Pending approvals",count(c=>["intake_review","budget_review","award_review","contract_review","buyer_sign","match_approve"].includes(c.step)),"Approval oversight","approvals","✓"],["Executed contract value",M.money(contractValue),"Gross contract value","contracts","₹"],["Exceptions / returns",count(M.exception),"Require resolution","cases?filter=exceptions","!"]],
 Requester:[["My requests",cases.length,"Created requests","cases","▤"],["My actionable requests",mine.length,"Drafts / returned","tasks","✓"],["Awaiting intake approval",count(c=>c.step==="intake_review"),"Manager decision","stage/1","◷"],["Requirements in progress",stageCount(2),"Scope and budget","stage/2","→"]],
 Manager:[["My pending decisions",mine.length,"Intake and award","approvals","✓"],["Intake approval",count(c=>c.step==="intake_review"),"Need approval","stage/1","▤"],["Award approval",count(c=>c.step==="award_review"),"Supplier decision","stage/5","◇"],["Evaluation in progress",stageCount(4),"Bid review","stage/4","≡"]],
 Procurement:[["My actionable cases",mine.length,"Preparation / revisions","tasks","✓"],["RFx in progress",stageCount(3),"Sourcing events","stage/3","◇"],["Evaluation in progress",stageCount(4),"Bid scoring","stage/4","≡"],["Purchase orders",count(c=>!!c.po),"Issued / acknowledged","stage/8","▣"]],
 Legal:[["My legal actions",mine.length,"Draft / approve / sign","tasks","✓"],["Contracts negotiating",stageCount(6),"Drafts and counteroffers","stage/6","▧"],["Execution pending",stageCount(7),"Signature workflow","stage/7","◷"],["Executed contracts",count(c=>c.contract?.executed),"Contract register","contracts","✓"]],
 Receiving:[["Incoming orders",count(c=>c.po?.ack&&!c.receipts.some(r=>r.accepted>0)),"Acknowledged / awaiting goods","stage/8","▣"],["My receipts to record",mine.length,"Inspections / delivery","tasks","✓"],["Partials / discrepancies",count(c=>c.step==="receipt_hold"),"Outstanding balance","stage/9","!"],["Completed receipts",count(c=>c.po&&M.acceptedQty(c)===c.po.qty),"Fully received","stage/9","✓"]],
 "Finance / AP":[["My finance actions",mine.length,"Budget / matching / reconciliation","tasks","✓"],["Budget approvals",count(c=>c.step==="budget_review"),"Funding decisions","stage/2","₹"],["Invoice match exceptions",count(c=>c.step==="match_exception"),"Awaiting supplier correction","stage/11","!"],["Reconciliation pending",stageCount(13),"Ledger / payment check","stage/13","◎"]],
 Treasury:[["My payment actions",mine.length,"Approved invoice queue","tasks","✓"],["Payment holds",count(c=>c.step==="payment_hold"),"Awaiting resolution","stage/12","!"],["Payments recorded",count(c=>!!c.payment),"Payment references","stage/12","▣"],["Payment value",M.money(sum(c=>c.payment?.amount||0)),"Demo recorded payments","stage/12","₹"]]
 }[role];
 const admin=role==="Administrator",primary=role==="Requester"?link("new","＋ New intake","btn primary"):admin?link("approvals","Review approvals","btn primary"):link("tasks","Open work queue","btn primary");
 const guide=role==="Requester"&&draft?banner("Start the guided procurement","Open your request and follow the explicit role handoffs.",link(defaultRoute(draft),"Open guided case","btn primary")):"";
 const oversight=admin?panel("Purchase-to-Pay oversight",kv([["Issued POs",E(count(c=>!!c.po))],["Approved invoices",E(count(c=>c.invoice?.approved))],["Payments recorded",E(count(c=>!!c.payment))],["Reconciled cases",E(count(c=>c.step==="complete"))]]),link("reports","View spend reports","btn small-btn")):panel("My action queue",workList(mine),link("tasks","View all","btn small-btn"));
 const activity=admin?panel("Latest case activity",historyHtml(db.audit.slice(0,4),true),link("audit","Audit","btn small-btn")):panel("My recent activity",historyHtml(db.audit.filter(a=>a.actor===role||a.actor.startsWith(role+" ·")).slice(0,4),true));
 return page(admin?"Enterprise dashboard":role+" dashboard",admin?"Enterprise oversight · source-to-contract, approvals and purchasing visibility":role+" workspace",primary+link("flow","View swimlane")+link("journey","Role journey"),"SOURCE TO PAY")+
 '<div class="metrics">'+metrics.map(x=>metric(...x)).join("")+'</div>'+guide+
 '<div class="grid2"><div>'+pipeline(cases)+'</div><div class="stack">'+oversight+activity+'</div></div>';
}
function caseTable(cases,n=null){return table(["Case / purchase","Lifecycle","Current step","Next owner","Value","Open"],cases.map(c=>['<a href="#/'+(n?cLink(c,n):defaultRoute(c))+'">'+E(c.title)+'</a><small>'+E(c.id)+' · '+E(c.department)+'</small>',badge(c.type,c.type==="S2C"?"neutral":""),caseBadge(c),E(M.owner(c)),role==="Supplier"?(c.po&&isOwnAward(c)?inr(M.totals(c.po.qty,c.po.rate,c.po.tax).total):c.contract&&isOwnAward(c)?inr(M.totals(c.contract.qty,c.contract.rate,c.contract.tax).total):"—"):inr(c.po?M.totals(c.po.qty,c.po.rate,c.po.tax).total:c.req?.budget??c.estimate),link((n?cLink(c,n):defaultRoute(c)),"View","btn small-btn")]),"No cases at this stage for your current role.")}
function filters(id,placeholder="Search cases or records",options=[]){return '<div class="filters"><input id="'+id+'" type="search" class="search" placeholder="'+E(placeholder)+'" aria-label="'+E(placeholder)+'">'+(options.length?'<select id="status-filter" aria-label="Filter status">'+options.map(o=>'<option value="'+E(o[0])+'">'+E(o[1])+'</option>').join("")+'</select>':"")+'</div>'}
function allCases(exceptions=false){
 const cases=visibleCases().filter(c=>!exceptions||M.exception(c));
 return page(exceptions?"Exceptions & returns":role==="Requester"?"My requests":"Sourcing cases","Track each business requirement in your role’s workspace.",role==="Requester"?link("new","＋ Create intake","btn primary"):"")+filters("filter-cases","Search title, case ID or department",[["all","All statuses"],["active","Active"],["closed","Completed"],["exceptions","Exceptions / returned"]])+'<section class="panel" id="case-table">'+caseTable(cases)+'</section>';
}
function approvalPage(){
 const pending=visibleCases().filter(c=>["intake_review","budget_review","award_review","contract_review","buyer_sign","match_approve"].includes(c.step));
 const admin=role==="Administrator",mine=pending.filter(ownTask),records=admin?pending:mine;
 const kpi={Administrator:[["Awaiting decisions",records.length,"All approval queues","approvals","✓"],["Intake approval",records.filter(c=>c.step==="intake_review").length,"Business requests","stage/1","▤"],["Award approvals",records.filter(c=>c.step==="award_review").length,"Supplier awards","stage/5","◇"],["Matched invoices",records.filter(c=>c.step==="match_approve").length,"Finance approval","reports","₹"]],Manager:[["My pending decisions",records.length,"My queue","approvals","✓"],["Intake approvals",records.filter(c=>c.step==="intake_review").length,"Business need","stage/1","▤"],["Award approvals",records.filter(c=>c.step==="award_review").length,"Supplier decision","stage/5","◇"]],Legal:[["My legal approvals",records.length,"My queue","approvals","✓"],["Contract final review",records.filter(c=>c.step==="contract_review").length,"Negotiated terms","stage/6","▧"],["Buyer signature",records.filter(c=>c.step==="buyer_sign").length,"Execution","stage/7","✓"]],"Finance / AP":[["My finance approvals",records.length,"My queue","approvals","✓"],["Budget approval",records.filter(c=>c.step==="budget_review").length,"Funding","stage/2","₹"],["Matched invoice approval",records.filter(c=>c.step==="match_approve").length,"Invoice control","stage/11","✓"]]}[role]||[];
 return page("Approval center",admin?"Enterprise-wide approval oversight. Review records or explicitly switch to their owner to act.":"Pending decisions assigned to the "+role+" role.",link("tasks","My work queue"))+
 '<div class="metrics">'+kpi.map(x=>metric(...x)).join("")+'</div>'+
 panel(admin?"All pending approvals":"My pending approvals",table(["Case / title","Decision required","Owner","Budget / value","Review"],records.map(c=>[E(c.title)+"<small>"+E(c.id)+"</small>",caseBadge(c),E(M.owner(c)),inr(c.req?.budget??c.estimate),link(defaultRoute(c),"Review record","btn small-btn")+(admin?" "+button("guided","View as owner","btn small-btn",{case:c.id}):"")]),"No pending approvals in this role."))+
 (admin?panel("Supplier qualification",supplierRows(db.suppliers.filter(s=>s.state==="Pending review")),link("suppliers","Supplier register","btn small-btn")):"");
}
function taskPage(){
 const cases=visibleCases().filter(ownTask),other=visibleCases().filter(c=>!M.finished(c)&&!ownTask(c)&&allowedStage(M.currentStage(c)));
 return page("My work queue","Actions available in the "+role+" workspace.",link("journey","Role journeys"))+
 '<div class="grid2">'+panel("Actionable cases · "+cases.length,workList(cases))+panel("Waiting for other roles",other.length?other.map(c=>'<div class="task"><div><div class="task-title">'+E(c.title)+'</div><div class="small">'+E(M.owner(c))+' · '+E(M.status(c))+'</div></div>'+link(defaultRoute(c),"View","btn small-btn")+'</div>').join(""):'<div class="empty">No other cases.</div>')+'</div>'+
 (role==="Procurement"?panel("Supplier qualification queue",supplierRows(db.suppliers.filter(s=>s.state==="Pending review")),link("suppliers","Supplier review","btn small-btn")):"");
}
function formField(x){const name=E(x.name),opts=x.options||[],val=x.value??"",wide=x.type==="textarea"||x.type==="multiselect";let ctrl="";
 if(x.type==="textarea")ctrl='<textarea required name="'+name+'">'+E(val)+'</textarea>';
 else if(x.type==="select"||x.type==="multiselect")ctrl='<select name="'+name+'" required '+(x.type==="multiselect"?'multiple size="'+Math.min(5,Math.max(2,opts.length))+'"':"")+'>'+opts.map(o=>{let v=typeof o==="object"?o.value:o,l=typeof o==="object"?o.label:o,sel=x.type==="multiselect"?Array.isArray(val)&&val.includes(v):String(val)===String(v);return '<option value="'+E(v)+'" '+(sel?"selected":"")+'>'+E(l)+'</option>'}).join("")+'</select>';
 else ctrl='<input required name="'+name+'" type="'+E(x.type)+'" value="'+E(val)+'" '+(x.min!==undefined?'min="'+E(x.min)+'" ':"")+(x.max!==undefined?'max="'+E(x.max)+'" ':"")+(x.step!==undefined?'step="'+E(x.step)+'" ':"")+' maxlength="2000">';
 return '<label class="field '+(wide?"wide":"")+'"><span>'+E(x.label)+'</span>'+ctrl+(x.type==="multiselect"?'<small>Ctrl / Cmd + click to select multiple suppliers.</small>':"")+'</label>'
}
function formHtml(fields,submit,kind){return '<form id="active-form" data-form="'+E(kind)+'"><div id="form-error" class="form-error hidden" role="alert"></div><div class="form-grid">'+(fields.length?fields.map(formField).join(""):'<div class="field wide"><p class="small">Confirm this simulated workflow decision.</p></div>')+'</div><div class="form-footer">'+button("close-modal","Cancel")+'<button class="btn primary" type="submit">'+E(submit)+'</button></div></form>'}
function newPage(){const fs=[M.field("title","What do you need?","text",""),M.field("department","Department","select","IT & Engineering",["IT & Engineering","Administration","Operations","Finance","Engineering","IT Security"]),M.field("type","Lifecycle","select","S2P",[{value:"S2P",label:"Source to Pay (full 13 stages)"},{value:"S2C",label:"Source to Contract (ends at execution)"}]),M.field("estimate","Estimated budget including tax (₹)","number","",[],{min:1,step:"0.01"}),M.field("need","Business need and justification","textarea","")];return page("Create intake","Start a new procurement journey. An approved intake moves into requirements definition.",link("cases","Cancel"),"01 · INTAKE")+(role!=="Requester"?banner("Requester role required","Use the requester workspace to submit an intake.",button("switch-role","Switch to Requester","btn primary",{role:"Requester"}),"warning"):pad("Business request",'<form id="new-form"><div class="form-error hidden" id="new-error" role="alert"></div><div class="form-grid">'+fs.map(formField).join("")+'</div><div class="form-footer">'+link("cases","Cancel")+'<button type="submit" class="btn primary">Create draft</button></div></form>'))}
function historyHtml(events,short=false){
 return events.length?'<div class="timeline">'+events.map(a=>'<div class="event"><strong>'+E(a.action)+'</strong><small>'+E(a.actor)+(a.caseId?' · '+E(a.caseId):"")+(short?"":" · "+tstamp(a.at))+'</small>'+(a.detail?'<p>'+E(a.detail)+'</p>':"")+'</div>').join("")+'</div>':'<div class="empty">No actions recorded yet.</div>';
}
function stageList(n){
 const s=M.stage(n),cases=visibleCases().filter(c=>M.currentStage(c)>=n&&stageAllowed(c,n));
 if(role==="Supplier"&&n===3)return page("RFx opportunities","Browse invited sourcing events, specifications and your own quotations.",link("suppliers","My supplier profile"))+vendorMarket(cases);
 if(role==="Supplier"&&(n<6||n>12))return page("Internal workspace","This module is not part of the supplier workspace.",link("dashboard","Supplier dashboard"));
 return page(s.page,s.desc,link("flow","Swimlane")+(n===1&&role==="Requester"?link("new","＋ Create intake","btn primary"):""),String(n).padStart(2,"0")+" · "+(s.group==="S2C"?"SOURCE TO CONTRACT":"PURCHASE TO PAY"))+
 banner("Handoff",s.output+" · Exception: "+s.exception,link("journey","Journey details"))+filters("filter-stage","Find case or record")+
 '<section class="panel" id="stage-table">'+caseTable(cases,n)+'</section>';
}
function awardInfo(c){if(!c.award)return '<div class="empty">No supplier recommended yet.</div>';let a=c.award,t=M.totals(a.qty,a.rate,a.tax);return kv([["Recommended supplier",E(M.supplierName(db,a.supplier))],["Weighted evaluation",E(a.score.toFixed(1)+" / 100")],["Quantity",E(a.qty)],["Unit price",inr(a.rate)],["Base value",inr(t.base)],["Illustrative tax ("+a.tax+"%)",inr(t.gst)],["Gross award value","<b>"+inr(t.total)+"</b>"],["Approved budget",inr(c.req?.budget)],["Justification",E(a.rationale)],["Decision",badge(a.approved?"Approved":"Awaiting approval",a.approved?"good":"warn")]])}
function quoteTable(c,score=false){
 let q=c.quotes;if(role==="Supplier")q=q.filter(x=>x.supplier===supplier);const rank=M.ranked(c);
 return table(score?["Supplier","Unit price","Gross value","Delivery","Eligibility","Technical","Weighted score"]:["Supplier","Unit price","Tax","Gross value","Delivery","Notes"],q.map(x=>{
  const s=c.scores[x.supplier],r=rank.find(y=>y.supplier===x.supplier),gross=M.totals(c.req.qty,x.rate,x.tax).total;
  return score?[E(M.supplierName(db,x.supplier)),inr(x.rate),inr(gross),E(x.days+" days"),s?badge(s.eligible?"Eligible":"Excluded",s.eligible?"good":"bad"):badge("Not scored","neutral"),s?E(s.tech+" / 100"):"—",r?'<b>'+E(r.score.toFixed(1))+'</b>':"—"]:[E(M.supplierName(db,x.supplier)),inr(x.rate),E(x.tax+"%"),inr(gross),E(x.days+" days"),E(x.notes)];
 }),"No quotations submitted yet.");
}
function contractDetails(c,n){
 let k=c.contract;if(!k)return '<div class="empty">No contract draft created yet.</div>';
 let t=M.totals(k.qty,k.rate,k.tax);
 return kv([["Contract",E(k.id)+" · "+badge("Version "+k.version,"neutral")],["Supplier",E(M.supplierName(db,k.supplier))],["Effective date",iso(k.start)],["Expiry",iso(k.end)],["Quantity",E(k.qty)],["Unit price",inr(k.rate)],["Gross contract value",inr(t.total)],["Commercial & legal terms",E(k.terms)],["Negotiation notes",E(k.notes)],...(n===7?[["Supplier signature",k.supplierSign?badge("Recorded","good")+" "+E(k.supplierSign):badge("Pending","warn")],["Buyer signature",k.buyerSign?badge("Recorded","good")+" "+E(k.buyerSign):badge("Pending","warn")],["Execution status",badge(k.executed?"Executed":"Awaiting signatures",k.executed?"good":"warn")],["Executed date",iso(k.signedDate)]]:[])]);
}
function poDetails(c){let p=c.po;if(!p)return '<div class="empty">No purchase order issued yet.</div>';const t=M.totals(p.qty,p.rate,p.tax);return kv([["Purchase order",E(p.id)+" · "+badge("Version "+p.version,"neutral")],["Contract reference",E(c.contract.id)],["Supplier",E(M.supplierName(db,p.supplier))],["Quantity",E(p.qty)],["Unit rate",inr(p.rate)],["Subtotal",inr(t.base)],["Tax ("+p.tax+"%)",inr(t.gst)],["PO gross total","<b>"+inr(t.total)+"</b>"],["Expected delivery",iso(p.delivery)],["Ship to",E(p.address)],["Instructions",E(p.instructions)],["Acknowledgement",badge(p.ack?"Acknowledged":"Awaiting supplier",p.ack?"good":"warn")]])}
function receiptDetails(c){if(!c.po)return '<div class="empty">PO required.</div>';const a=M.acceptedQty(c),q=c.po.qty;return '<div class="grid3">'+pad("Ordered","<b>"+E(q)+" units</b>")+pad("Accepted","<b>"+E(a)+" units</b>")+pad("Outstanding","<b>"+E(q-a)+" units</b>")+'</div><div class="progress-track"><i style="width:'+Math.min(100,a/q*100)+'%"></i></div>'+table(["GRN / reference","Date","Delivered","Accepted","Rejected","Inspection notes"],c.receipts.map(r=>[E(r.ref),iso(r.date),E(r.received),E(r.accepted),r.rejected?badge(r.rejected+" rejected","bad"):"0",E(r.notes)]),"No goods have been received.")}
function invoiceDetails(c){let i=c.invoice;if(!i)return '<div class="empty">No supplier invoice submitted yet.</div>';const t=M.invoiceMath(c);return kv([["Invoice ID",E(i.id)+" · "+badge("Version "+i.version,"neutral")],["Supplier invoice number",E(i.ref)],["Purchase order",E(c.po.id)],["Invoice date",iso(i.date)],["Quantity",E(i.qty)],["Unit price",inr(i.rate)],["Subtotal",inr(t.base)],["Tax ("+i.tax+"%)",inr(t.gst)],["Invoice gross total","<b>"+inr(t.total)+"</b>"],["AP validation",badge(i.registered?"Registered":"Awaiting validation",i.registered?"good":"warn")],["Three-way match",badge(i.matched?"Passed":"Not passed",i.matched?"good":"warn")],["Invoice approval",badge(i.approved?"Approved":"Not approved",i.approved?"good":"neutral")]])}
function matchDetails(c){const rows=M.matching(c);if(!rows.length)return '<div class="empty">A PO, accepted goods receipt and invoice are required.</div>';const v=(x,u)=>x===null?"—":u==="money"?inr(x):E(x+u);return table(["Control","Purchase order","Goods receipt","Supplier invoice","Validation"],rows.map(x=>[E(x.label),v(x.po,x.unit),v(x.grn,x.unit),v(x.invoice,x.unit),badge(x.pass?"Pass":"Mismatch",x.pass?"good":"bad")]))+'<div class="callout" style="margin-top:12px"><p>'+E(rows.every(x=>x.pass)?"All matching controls agree. Finance must explicitly approve before Treasury can record payment.":"One or more controls do not agree. Return the invoice for correction; payment remains blocked.")+'</p></div>'}
function paymentDetails(c){return kv([["Approved invoice",E(c.invoice?.id||"—")],["Payable amount",c.invoice?.approved?inr(M.invoiceMath(c).total):"Not approved"],["Payment reference",E(c.payment?.ref||"—")],["Payment date",iso(c.payment?.date)],["Payment amount",c.payment?inr(c.payment.amount):"—"],["Payment status",badge(c.payment?"Recorded":c.step==="payment_hold"?"On hold":"Pending",c.payment?"good":"warn")]])+'<p class="small">Only a fictional payment reference is recorded. No banking integration.</p>'}
function reconcileDetails(c){return kv([["Approved invoice",E(c.invoice?.id||"—")],["Invoice amount",c.invoice?inr(M.invoiceMath(c).total):"—"],["Payment reference",E(c.payment?.ref||"—")],["Payment amount",c.payment?inr(c.payment.amount):"—"],["ERP / ledger reference",E(c.reconciliation?.erp||"—")],["Ledger amount",c.reconciliation?inr(c.reconciliation.amount):"—"],["Difference",c.reconciliation?'<span class="'+(c.reconciliation.difference===0?"good-text":"bad-text")+'">'+inr(c.reconciliation.difference)+'</span>':"—"],["Closure",badge(c.step==="complete"?"S2P reconciled":c.step==="reconcile_hold"?"Difference unresolved":"Pending",c.step==="complete"?"good":"warn")]])+'<p class="small">ERP reference is a simulation; no external ledger is updated.</p>'}
function stageBody(c,n){
 const s=M.stage(n);if(n>M.currentStage(c))return panel("Upcoming stage",kv([["Owner",E(s.role)],["Entry condition",E(M.stage(n-1)?.output||"Created intake")],["Deliverable",E(s.output)],["Exception path",E(s.exception)]]));
 switch(n){
 case 1:return panel("Business request",kv([["Case ID",E(c.id)],["Lifecycle",badge(c.type)],["Department",E(c.department)],["Business need",E(c.need)],["Estimated gross budget",inr(c.estimate)],["Created date",iso(c.created)],["Intake decision",badge(isStageComplete(c,1)?"Approved":c.step==="rejected"?"Rejected":M.status(c),isStageComplete(c,1)?"good":"warn")]]));
 case 2:{let r=c.req;return panel("Requirements and funding",r?kv([["Specifications",E(r.spec)],["Quantity",E(r.qty)],["Required delivery",iso(r.delivery)],["Qualification criteria",E(r.criteria)],["Requested gross budget",inr(r.budget)],["Available funding",r.available!==undefined?inr(r.available):"Not checked"],["Budget approval",badge(r.approved?"Approved":"Pending",r.approved?"good":"warn")]]):'<div class="empty">Prepare scope, quantity, acceptance criteria and budget.</div>');}
 case 3:return panel("RFx event",c.rfx?kv([["Event",E(c.rfx.id)],["Type",E(c.rfx.type)],["Submission deadline",iso(c.rfx.deadline)],["Instructions",E(c.rfx.terms)],["Invited suppliers",role==="Supplier"?E(M.supplierName(db,supplier)):E(c.rfx.invited.map(x=>M.supplierName(db,x)).join(", "))],["State",badge(c.rfx.closed?"Closed":"Open",c.rfx.closed?"good":"")]]):'<div class="empty">RFx has not been published.</div>')+panel(role==="Supplier"?"My quotation":"Supplier quotations · "+c.quotes.length,quoteTable(c));
 case 4:return panel("Weighted evaluation & scoring",'<div class="callout"><p>Score = commercial × weight + technical × weight + delivery × weight. Ineligible bids are excluded.</p></div>'+(c.weights?kv([["Commercial",E(c.weights.priceWeight+"%")],["Technical",E(c.weights.techWeight+"%")],["Delivery",E(c.weights.deliveryWeight+"%")]]):'<p class="small">Default weights: 50% commercial, 30% technical, 20% delivery.</p>')+quoteTable(c,true));
 case 5:return panel("Supplier recommendation & award",awardInfo(c));
 case 6:return panel("Negotiation and contract terms",contractDetails(c,6))+(role==="Supplier"?"":panel("Related award",awardInfo(c)));
 case 7:return panel("Contract signatures & execution",contractDetails(c,7)+'<p class="small">Signature references are fictional and do not create a legally binding agreement.</p>');
 case 8:return panel("Purchase order",poDetails(c));
 case 9:return panel("Receiving and inspection",receiptDetails(c));
 case 10:return panel("Invoice details",invoiceDetails(c));
 case 11:return panel("Three-way match controls",matchDetails(c))+panel("Invoice register",invoiceDetails(c));
 case 12:return panel("Payment processing",paymentDetails(c));
 case 13:return panel("ERP & ledger reconciliation",reconcileDetails(c));
 default:return "";
 }
}
function actionButtons(c,n){if(n!==M.currentStage(c)||c.step==="rejected"||c.step==="complete")return "";
 const actions=M.getActions(c,db,role,supplier);
 return actions.filter(a=>a.id!=="recommend"||M.ranked(c).length).map(a=>button("action",a.label,"btn "+a.variant,{case:c.id,action:a.id})).join("");
}
function nextRoles(c){let all=M.actionList(c,db),roles=[...new Set(all.flatMap(a=>a.roles))];return roles.map(r=>button("switch-case-role","View as "+r,"btn small-btn",{role:r,case:c.id})).join("")}
function stageDetail(c,n){
 if(!M.canSee(c,role,supplier)||!stageAllowed(c,n))return page("Case not available","This stage is outside the current role’s workspace.",link("dashboard","Back to dashboard"));
 if(role==="Supplier"&&n===3){const own=M.getActions(c,db,role,supplier).filter(a=>a.id==="submit-quote");return page("RFx opportunity",c.title,link("stage/3","← Opportunities"),E(c.id+" · "+c.rfx.type))+banner(c.step==="rfx_open"?"RFx open to invited suppliers":"RFx submissions closed","Only your own quotation is visible in the supplier workspace.",own.map(a=>button("action",a.label,"btn primary",{case:c.id,action:a.id})).join("")+(c.step==="rfx_open"?button("guided","Guided next action","btn",{case:c.id}):""))+'<div class="grid2"><div class="stack">'+stageBody(c,3)+'</div>'+panel("Requirement",kv([["Specifications",E(c.req.spec)],["Quantity",E(c.req.qty)],["Required delivery",iso(c.req.delivery)],["Submission deadline",iso(c.rfx.deadline)]]))+'</div>';}
 let s=M.stage(n),active=n===M.currentStage(c),actions=actionButtons(c,n),closed=M.finished(c),progress=closed&&c.step!=="rejected"?M.currentStage(c):M.currentStage(c)-1,flowTarget=c.type==="S2C"?7:13;
 const current=closed?(c.step==="rejected"?"Intake rejected":c.step==="contract_complete"?"Contract executed — S2C complete":"Lifecycle reconciled — S2P complete"):M.status(c);
 let stepBanner=active?banner(current,closed?(c.step==="contract_complete"?"The signed contract is ready to release into purchasing.":"No further action is required."):("Next action owner: "+M.owner(c)+(c.lastNote?" · "+c.lastNote:"")),(!closed||c.step==="contract_complete")?button("guided","Guided next action","btn primary",{case:c.id}):"",M.exception(c)?"warning":""):banner(n<M.currentStage(c)?"Completed stage":"Not reached yet","Current stage "+M.currentStage(c)+" · "+current,(allowedStage(M.currentStage(c))&&stageAllowed(c,M.currentStage(c))?link(cLink(c),"Go to current stage","btn primary"):!closed?button("guided","Continue as next role","btn primary",{case:c.id}):""));
 return page(s.page,c.title,link("stage/"+n,"← Back to records")+link("flow","Swimlane"),String(n).padStart(2,"0")+" · "+(s.group==="S2C"?"SOURCE TO CONTRACT":"PURCHASE TO PAY"))+
 '<div class="record-top">'+badge(c.id,"neutral")+badge(c.type)+caseBadge(c)+'<span class="small">'+E(c.department)+'</span>'+link("cases","All cases","btn small-btn")+'</div>'+stageStrip(c,n)+stepBanner+
 '<div class="grid2"><div class="stack">'+stageBody(c,n)+'</div><div class="stack">'+
 pad("Next actions",'<p class="desc">'+(active?"Current role: "+E(role)+". "+E(s.desc):"Read-only view of this stage. Open the current stage to act.")+'</p>'+(active?(actions?'<div class="actions">'+actions+'</div>':'<div class="callout"><p>'+E(closed?"No actions remain in this role.":"No action assigned to your current role.")+'</p></div>'):"")+'<hr style="border:0;border-top:1px solid var(--line);margin:14px 0"><div class="small">OUTPUT</div><b>'+E(s.output)+'</b><div class="small" style="margin-top:7px">EXCEPTION PATH</div><span class="muted">'+E(s.exception)+'</span>')+
 pad("Journey progress",'<div class="small">'+Math.min(progress,flowTarget)+' of '+flowTarget+' stages complete</div><div class="progress-track"><i style="width:'+Math.min(100,progress/flowTarget*100)+'%"></i></div>'+kv([["Current stage",E(M.stage(M.currentStage(c)).name)],["Current owner",E(M.owner(c))],["Linked contract",E(c.contract?.id||"—")],["Linked PO",E(c.po?.id||"—")],["Linked invoice",E(c.invoice?.id||"—")]]))+
 panel("Case activity",historyHtml([...c.history].filter(a=>role!=="Supplier"||a.actor.includes(M.supplierName(db,supplier))).reverse().slice(0,8)),link("audit","Full audit","btn small-btn"))+'</div></div>';
}
const LANE_ROLES=["Requester","Manager","Procurement","Supplier","Legal","Receiving","Finance / AP","Treasury"];
const LANE_ACTIVITIES=[
 {"Requester":"1. Raise intake","Manager":"2. Approve / return intake"},
 {"Procurement":"1. Define requirements","Finance / AP":"2. Validate budget"},
 {"Procurement":"1. Publish RFx · 3. Close","Supplier":"2. Submit competitive quote"},
 {"Procurement":"1. Score · 2. Recommend"},
 {"Manager":"1. Approve / return award","Procurement":"2. Review returned award (if needed)"},
 {"Legal":"1. Draft · 3. Approve terms","Supplier":"2. Accept / counteroffer"},
 {"Legal":"2. Record buyer signature","Supplier":"1. Record supplier signature"},
 {"Procurement":"1. Issue PO","Supplier":"2. Acknowledge / return PO"},
 {"Receiving":"2. Inspect & record GRN","Supplier":"1. Deliver goods / services"},
 {"Supplier":"1. Submit invoice","Finance / AP":"2. Validate / register"},
 {"Finance / AP":"1. Match · 3. Approve","Supplier":"2. Correct mismatch (if needed)"},
 {"Treasury":"1. Record payment / hold"},
 {"Finance / AP":"1. Reconcile · 2. Close"}
];
const sequence=[
 ["Requester: submit","Manager: approve / return / reject"],["Procurement: prepare specifications","Finance / AP: approve budget or return"],["Procurement: publish RFx","Supplier: submit quote","Procurement: close / reissue"],["Procurement: score eligible quotes","Procurement: recommend winner or revise budget"],["Manager: approve award or return"],["Legal: send draft","Supplier: accept or counter","Legal: approve final terms"],["Supplier: record signature","Legal: record buyer signature","S2C complete"],["Procurement: issue PO","Supplier: acknowledge or return"],["Receiving: record partial / full goods receipt"],["Supplier: submit invoice","Finance / AP: validate or return"],["Finance / AP: run match","Supplier: correct mismatch","Finance / AP: approve matched invoice"],["Treasury: record fictional reference or hold"],["Finance / AP: compare ledger and close or resolve difference"]
];
function swimlane(){
 let html='<div class="swimlane"><div class="headcell">STAGE</div>'+LANE_ROLES.map(r=>'<div class="headcell">'+E(r)+'</div>').join("")+'<div class="headcell">HANDOFF / EXCEPTION</div>';
 for(const s of M.STAGES){let edge=s.n===7?" s2c-border":"",activities=LANE_ACTIVITIES[s.n-1];html+='<div class="lane-stage'+edge+'"><span>'+s.group+' · '+s.n+'</span>'+E(s.name)+'</div>'+LANE_ROLES.map(r=>'<div class="'+edge+'">'+(activities[r]?(allowedStage(s.n)?'<a class="lane-node '+(r===s.role?"owner":"")+'" href="#/stage/'+s.n+'">'+E(activities[r])+'<small>Open stage →</small></a>':'<div class="lane-node read-only">'+E(activities[r])+'<small>Role handoff · overview only</small></div>'):"")+'</div>').join("")+'<div class="lane-output'+edge+'">'+E(s.output)+'<small>'+E(s.exception)+'</small></div>';}
 html+='</div>';
 return page("Source-to-Pay lifecycle","BPMN-style role swimlane · operational links are limited to your current role.",link("journey","Role journeys") + link("dashboard","Dashboard"))+
 '<div class="comparison">'+pad("Source to Contract · stages 1–7","<p class='desc'>Strategic sourcing ends when a negotiated contract has both signatures and is stored in the contract register.</p>"+badge("Output: executed contract","good"))+pad("Source to Pay · stages 1–13","<p class='desc'>Uses the executed contract for operational purchasing, invoice controls, payment and reconciliation.</p>"+badge("Output: reconciled payment","good"))+'</div>'+
 '<div class="stage-section"><h2>Supplier onboarding prerequisite</h2><span class="rule"></span>'+link("suppliers","Supplier qualification","btn small-btn")+'</div>'+
 banner("Before sourcing","Supplier submits company profile → Procurement qualifies or returns → only qualified suppliers may receive RFx invitations.")+
 '<section class="panel"><div class="panel-head"><h2>13-stage swimlane</h2><div class="actions">'+badge("Primary owner","good")+badge("Other participant","neutral")+'</div></div><div class="table-wrap">'+html+'</div></section><p class="small">Follow stage numbers top to bottom; activity numbers identify the handoff sequence within each stage. Scroll horizontally to view all eight role lanes.</p>';
}
function journeyPage(){
 const caseOptions=visibleCases().map(c=>'<option value="'+E(c.id)+'" '+(selectedCase===c.id?"selected":"")+'>'+E(c.id+" · "+c.title)+'</option>').join("");
 let c=visibleCases().find(x=>x.id===selectedCase)||visibleCases()[0];
 return page("Role journeys","Role-specific handoffs and accessible pages for the selected workspace.",link("flow","Swimlane"))+
 '<div class="filters"><select id="journey-case" aria-label="Select guided case">'+caseOptions+'</select>'+(c?button("guided","Continue guided journey","btn primary",{case:c.id}):"")+'</div>'+
 '<div class="grid2">'+panel("Lifecycle journey",(role==="Administrator"?M.STAGES:stagesFor()).map(s=>'<div class="journey-card"><span class="num">'+s.n+'</span><div><strong>'+E(s.name)+'</strong><div class="small">'+E(sequence[s.n-1].join(" → "))+'</div></div>'+(allowedStage(s.n)?link(c&&stageAllowed(c,s.n)?cLink(c,s.n):"stage/"+s.n,"Open","btn small-btn"):badge("Overview only","neutral"))+'</div>').join(""))+
 '<div class="stack">'+panel(role==="Administrator"?"Workspace pages by role":"My assigned stages",(role==="Administrator"?M.ROLES:[role]).map(r=>{const owned=stagesFor(r).map(s=>s.name);return '<div class="task"><div><div class="task-title">'+E(r)+'</div><div class="small">'+E(r==="Administrator"?"Full lifecycle overview, reports, audit and settings":owned.join(" · "))+'</div></div>'+(role==="Administrator"?button("switch-role","View workspace","btn small-btn",{role:r}):badge("Current workspace","good"))+'</div>'}).join(""))+panel("Completion rules",kv([["S2C","Contract signed by supplier and buyer"],["S2P","Invoice approved → payment recorded → reconciled ledger"],["Approvals","Must occur in assigned role"],["Exception handling","Return, correct, re-run gate before next stage"]]))+'</div></div>';
}
function supplierRows(items){return table(["Supplier","Category","Qualification","Evidence / note","Action"],items.map(s=>[E(s.name)+"<small>"+E(s.id)+"</small>",E(s.category),badge(s.state,s.state==="Qualified"?"good":"warn"),E(s.notes),role==="Procurement"&&s.state==="Pending review"?button("review-supplier","Review","btn small-btn",{id:s.id}):role==="Supplier"&&s.id===supplier&&s.state==="Returned"?button("resubmit-supplier","Resubmit","btn small-btn",{id:s.id}):badge("View only","neutral")]),"No suppliers.")}
function supplierPage(){
 const items=role==="Supplier"?db.suppliers.filter(s=>s.id===supplier):db.suppliers;
 return page("Supplier onboarding & qualification","Supplier qualification is a prerequisite for RFx invitations. No identity, bank or GST verification is performed.",(role==="Supplier"?button("new-supplier","＋ Register supplier","btn primary"):""))+
 '<div class="metrics">'+metric("Suppliers",items.length,"Demo profile register","suppliers","◇")+metric("Qualified",items.filter(s=>s.state==="Qualified").length,"Eligible to receive RFx","suppliers","✓")+metric("Pending review",items.filter(s=>s.state==="Pending review").length,"Procurement review","suppliers","◷")+metric("Returned",items.filter(s=>s.state==="Returned").length,"Correction needed","suppliers","!")+'</div>'+
 '<div class="panel">'+supplierRows(items)+'</div><div class="stage-section"><h2>Qualification process</h2><span class="rule"></span></div>'+panel("Supplier → Procurement",'<div class="grid3">'+pad("1. Registration","Company, tax identifier, contact and fictional evidence.")+pad("2. Qualification","Review capability and compliance notes. Qualify or return.")+pad("3. Eligible supplier","Qualified supplier can submit an RFx quote.")+'</div>');
}
function contracts(){
 const cases=visibleCases().filter(c=>c.contract&&(role!=="Supplier"||isOwnAward(c)));
 return page("Contract register","Contracts created through S2C. Executed records are used for downstream purchase orders.",link("stage/6","Negotiation")+link("stage/7","Execution"))+
 '<section class="panel">'+table(["Contract","Case","Supplier","Version","Gross value","Execution","Open"],cases.map(c=>[E(c.contract.id),E(c.title),E(M.supplierName(db,c.contract.supplier)),E(c.contract.version),inr(M.totals(c.contract.qty,c.contract.rate,c.contract.tax).total),badge(c.contract.executed?"Executed":"Draft / negotiation",c.contract.executed?"good":"warn"),link(cLink(c,c.contract.executed?7:6),"View","btn small-btn")]))+'</section>';
}
function reports(){if(role==="Procurement"){
 const cs=visibleCases(),awards=cs.filter(c=>c.award?.approved),orders=cs.filter(c=>c.po),sum=fn=>cs.reduce((a,c)=>a+fn(c),0);
 return page("Sourcing & purchasing reports","Procurement activity, contracts, purchase order commitments and deliveries.",button("export","Export case register CSV","btn primary"))+'<div class="metrics">'+metric("Open RFx",cs.filter(c=>c.step==="rfx_open").length,"Sourcing pipeline","stage/3","◇")+metric("Awarded suppliers",awards.length,"Approved awards","stage/5","✓")+metric("PO commitment",M.money(sum(c=>c.po?M.totals(c.po.qty,c.po.rate,c.po.tax).total:0)),"Gross demo order value","stage/8","₹")+metric("Outstanding deliveries",orders.filter(c=>M.acceptedQty(c)<c.po.qty).length,"Goods receipt pending","stage/9","◷")+'</div>'+pipeline(cs)+panel("Purchase orders",caseTable(orders,8));
 }const cases=visibleCases().filter(c=>role!=="Supplier"||isOwnAward(c)),sum=(fn)=>cases.reduce((a,c)=>a+fn(c),0),commit=sum(c=>c.po?M.totals(c.po.qty,c.po.rate,c.po.tax).total:0),paid=sum(c=>c.payment?.amount||0),approved=sum(c=>c.invoice?.approved?M.invoiceMath(c).total:0),reconciled=sum(c=>c.step==="complete"?c.payment.amount:0);
 return page("Spend & operational reports","Calculated directly from fictional prototype records.",button("export","Export case register CSV","btn primary"))+'<div class="metrics">'+metric("PO commitment",M.money(commit),"Gross demo order value","stage/8","₹")+metric("Approved invoices",M.money(approved),"Gross amount","stage/11","✓")+metric("Payments recorded",M.money(paid),"Fictional references","stage/12","₹")+metric("Reconciled value",M.money(reconciled),"Closed S2P cases","stage/13","◎")+'</div>'+
 '<div class="grid2">'+panel("Current stage distribution",M.STAGES.map(s=>{const n=cases.filter(c=>M.currentStage(c)===s.n&&!M.finished(c)).length;return '<div style="display:flex;align-items:center;gap:10px;margin:7px 0"><span class="small" style="width:135px">'+E(s.n+". "+s.name)+'</span><div class="progress-track" style="flex:1;margin:0"><i style="width:'+Math.round(n/Math.max(1,cases.length)*100)+'%"></i></div><b>'+n+'</b></div>'}).join(""))+panel("Lifecycle status",kv([["Open cases",E(cases.filter(c=>!M.finished(c)).length)],["Exception cases",E(cases.filter(M.exception).length)],["S2C closed",E(cases.filter(c=>c.step==="contract_complete").length)],["S2P closed",E(cases.filter(c=>c.step==="complete").length)],["Unreconciled payments",inr(paid-reconciled)]]))+'</div>';
}
function audit(){const cases=visibleCases(),entries=role==="Supplier"?db.audit.filter(a=>cases.some(c=>c.id===a.caseId)&&a.actor.includes(M.supplierName(db,supplier))):db.audit;return page("Audit history","Timeline of recorded demo actions; not an immutable compliance audit ledger.",button("export-audit","Export audit CSV","btn primary"))+filters("filter-audit","Search case ID, actor or action")+'<section class="panel" id="audit-table">'+table(["Timestamp","Case","Actor","Action","Details"],entries.map(a=>[tstamp(a.at),E(a.caseId),E(a.actor),E(a.action),E(a.detail)]))+'</section>'}
function settings(){return page("Settings & implementation scope","Repository-aligned product prototype · standalone offline edition.",button("reset","Reset demo records","btn danger"))+
 '<div class="grid2">'+panel("Workspace settings",kv([["View as",E(role)],["Theme",E(theme)],["Data", "Browser-local demo data (if browser allows local storage)"],["Source baseline", "SpendFlow main · commit fe027dd"],["Role access", "UI simulation only; not authenticated RBAC"]])+ '<div class="actions" style="margin-top:12px">'+button("theme","Toggle theme")+button("export","Export case CSV")+'</div>')+
 panel("Repository → target product",table(["Area","Existing repository","This prototype"],[["Requirements / RFx / quote","MVP flow","Structured stage pages"],["Evaluation / award","Select supplier","Weighted scoring + approval"],["Contract","Guide-only","Draft, counteroffer, signature records"],["PO / receiving","Basic full receipt","Contract-linked PO, partial GRN"],["Matching / payment","Amount match / reference","Quantity, rate, tax, gross + payment gate"],["Reconciliation","Missing","ERP ledger difference check"]]))+'</div>'+
 '<div class="stage-section"><h2>Production implementation required</h2><span class="rule"></span></div>'+panel("Engineering backlog",'<div class="grid2">'+pad("Domain and security","Server-side domain services, normalized relational tables, authorization, approval policies, immutable audit, concurrency and migrations.")+pad("Integrations and controls","Real supplier identity, document management, legal e-signature, tax validation, multi-PO/multi-invoice, tolerance configuration, payment integration, ERP APIs and reconciliation.")+'</div><p class="small">This prototype models one contract, one purchase order and one invoice per case; multiple receipt records are supported. It is not modified or deployed to GitHub.</p>');
}
function render(){
 renderHeader();let route=(location.hash||"#/dashboard").replace(/^#\/?/,""),query=route.split("?")[1]||"",p=route.split("?")[0].split("/"),body="",label="";
 renderNav(p.join("/"));$("sidebar").classList.remove("open");
 if(!allowedRoute(p.join("/"))){
  $("crumb").innerHTML='Workspace / <b>Not available</b>';
  $("content").innerHTML=page("Page not available for "+role,"This page is outside the selected role’s workspace. Use the sidebar or select another role using View as.",link("dashboard","Back to dashboard","btn primary"));return;
 }
 if(p[0]==="stage"&&M.stage(Number(p[1]))){let n=Number(p[1]),c=p[2]&&findCase(p[2]);if(c)selectedCase=c.id;body=c?stageDetail(c,n):stageList(n);label=M.stage(n).page}
 else switch(p[0]){
 case "cases":body=role==="Supplier"?vendorDashboard():allCases(query.includes("exceptions"));label="Sourcing cases";break;
 case "new":body=newPage();label="Create intake";break;
 case "tasks":body=taskPage();label="My work queue";break;
 case "approvals":body=role==="Supplier"?vendorDashboard():approvalPage();label="Approval center";break;
 case "flow":body=role==="Supplier"?page("Lifecycle overview","Supplier actions are shown in Role journeys.",link("journey","Role journeys")):swimlane();label="Lifecycle swimlane";break;
 case "journey":body=journeyPage();label="Role journeys";break;
 case "suppliers":body=supplierPage();label="Supplier onboarding";break;
 case "contracts":body=contracts();label="Contract register";break;
 case "reports":body=reports();label="Reports";break;
 case "audit":body=audit();label="Audit history";break;
 case "settings":body=settings();label="Settings & scope";break;
 default:body=dashboard();label="Dashboard";break;
 }
 $("crumb").innerHTML='Workspace / <b>'+E(label)+'</b>';$("content").innerHTML=body;
 const fc=$("filter-cases"),sf=$("status-filter"),fst=$("filter-stage"),fa=$("filter-audit"),jc=$("journey-case"),nf=$("new-form");
 if(fc){if(query.includes("exceptions")&&sf)sf.value="exceptions";const update=()=>{let f=sf?.value||"all",q=fc.value.toLowerCase();$("case-table").innerHTML=caseTable(visibleCases().filter(c=>(c.title+" "+c.id+" "+c.department+" "+M.status(c)).toLowerCase().includes(q)&&(f==="all"||f==="active"&&!M.finished(c)||f==="closed"&&M.finished(c)||f==="exceptions"&&M.exception(c))))};fc.oninput=update;if(sf)sf.onchange=update;}
 if(fst)fst.oninput=()=>{$("stage-table").innerHTML=caseTable(visibleCases().filter(c=>M.currentStage(c)>=Number(p[1])&&stageAllowed(c,Number(p[1]))&&(c.title+" "+c.id+" "+M.status(c)).toLowerCase().includes(fst.value.toLowerCase())),Number(p[1]))};
 if(fa)fa.oninput=()=>{const q=fa.value.toLowerCase();$("audit-table").querySelectorAll("tbody tr").forEach(r=>r.hidden=!r.textContent.toLowerCase().includes(q))};
 if(jc)jc.onchange=()=>{selectedCase=jc.value;render()};
 if(nf)nf.onsubmit=e=>{e.preventDefault();try{const c=M.createCase(db,role,dataFrom(nf));persist();selectedCase=c.id;go(cLink(c));flash("Intake draft created.")}catch(err){showError("new-error",err.message)}};
}
function dataFrom(form){const data={};for(const [k,v] of new FormData(form)){if(k in data)data[k]=Array.isArray(data[k])?[...data[k],v]:[data[k],v];else data[k]=v}return data}
function showError(id,msg){let el=$(id);if(el){el.textContent=msg;el.classList.remove("hidden")}else flash(msg)}
function openModal(title,html,submit){$("modal-title").textContent=title;$("modal-body").innerHTML=html;$("modal").classList.remove("hidden");currentDialog=submit;const form=$("active-form");if(form)form.onsubmit=e=>{e.preventDefault();try{currentDialog?.(dataFrom(form));}catch(err){showError("form-error",err.message)}};const focus=$("modal-body").querySelector("input,select,textarea,button");focus?.focus()}
function closeModal(){$("modal").classList.add("hidden");currentDialog=null}
function openAction(id,actionId){
 const c=findCase(id);if(!c||!stageAllowed(c,M.currentStage(c)))throw Error("Case not available for this role.");let a=M.getActions(c,db,role,supplier).find(x=>x.id===actionId);if(!a)throw Error("Action is not available in this role.");
 let fields=M.clone(a.fields);
 if(actionId==="submit-quote"){let q=c.quotes.find(x=>x.supplier===supplier);if(q){for(let f of fields)if(q[f.name]!==undefined)f.value=q[f.name]}else if(c.quotes.length){const r=fields.find(f=>f.name==="rate");r.value=Math.ceil(r.value*1.06);}}
 if(actionId==="recommend"&&!fields[0].options.length)throw Error("Score eligible quotations first.");
 const note='<p class="desc" style="margin-top:0">'+E(c.id+" · "+c.title+" · "+role)+'</p>';
 openModal(a.label,note+formHtml(fields,a.label,"action"),d=>{let event=M.applyAction(db,c,actionId,role,supplier,d);persist();closeModal();selectedCase=c.id;go(defaultRoute(c));flash(event.detail||event.action+" recorded.");});
}
function guided(id){
 const c=findCase(id);if(!c)return;
 let r=M.owner(c),s=c.award?.supplier;
 if(c.step==="rfx_open"){let next=c.rfx.invited.find(i=>!c.quotes.some(q=>q.supplier===i)&&M.qualified(db).some(q=>q.id===i));r=next?"Supplier":"Procurement";s=next;}
 if(c.step==="contract_complete")r="Procurement";
 setRole(r,s||supplier);selectedCase=id;go(defaultRoute(c));flash("Now viewing "+r+(r==="Supplier"?" · "+M.supplierName(db,supplier):"")+".");
}
function registerSupplier(){
 if(role!=="Supplier")throw Error("Supplier role required.");
 const fs=[M.field("name","Legal company name"),M.field("category","Business category"),M.field("contact","Contact email","email"),M.field("tax","Fictional tax identifier"),M.field("notes","Qualification evidence / profile","textarea")];
 openModal("Register supplier",formHtml(fs,"Submit registration","supplier"),d=>{const s=M.addSupplier(db,role,d);persist();setRole("Supplier",s.id);closeModal();go("suppliers");flash("Registration submitted for procurement review.")});
}
function resubmitSupplier(id){const s=db.suppliers.find(x=>x.id===id);if(!s||s.id!==supplier)return;const fs=[M.field("contact","Updated contact email","email",s.contact),M.field("notes","Updated qualification evidence","textarea",s.notes)];openModal("Resubmit "+s.name,formHtml(fs,"Resubmit for review","supplier"),d=>{M.resubmitSupplier(db,role,id,d);persist();closeModal();render();flash("Supplier application resubmitted.")});}
function reviewSupplier(id){
 if(role!=="Procurement")throw Error("Procurement role required.");const s=db.suppliers.find(x=>x.id===id);if(!s)return;const fs=[M.field("decision","Qualification decision","select","Qualify",["Qualify","Return"]),M.field("note","Evidence / decision note","textarea",s.notes)];openModal("Review "+s.name,formHtml(fs,"Save decision","qualification"),d=>{M.qualifySupplier(db,role,id,d.decision==="Qualify",d.note);persist();closeModal();render();flash("Supplier qualification updated.")});
}
function csv(name,rows){const body=rows.map(r=>r.map(x=>'"'+String(x??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");const url=URL.createObjectURL(new Blob([body],{type:"text/csv;charset=utf-8"}));let a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function openSearch(){const html='<input id="modal-search" type="search" class="search" placeholder="Search pages or cases" aria-label="Search pages or cases"><div id="search-results" style="margin-top:12px"></div>';openModal("Search workspace",html,null);const el=$("modal-search"),update=()=>{const q=el.value.toLowerCase();let rows=[...navItems().map(x=>[x[2],x[0]]),...visibleCases().map(c=>[c.id+" · "+c.title,defaultRoute(c)])].filter(x=>x[0].toLowerCase().includes(q)).slice(0,15);$("search-results").innerHTML=rows.map(x=>'<div class="task"><span>'+E(x[0])+'</span>'+link(x[1],"Open","btn small-btn")+'</div>').join("")||'<div class="empty">No results.</div>'};el.oninput=update;update()}
document.addEventListener("click",e=>{let b=e.target.closest?.("[data-cmd]");if(!b){if(e.target.closest?.("#modal a"))closeModal();return}let d=b.dataset;try{switch(d.cmd){
 case "close-modal":closeModal();break;case "theme":changeTheme();break;
 case "role-new":if(role!=="Requester")throw Error("Only Requester can create intake.");go("new");break;
 case "switch-role":closeModal();setRole(d.role);go("dashboard");break;
 case "switch-case-role":{let c=findCase(d.case);if(!c)break;let s=d.role==="Supplier"?(c.award?.supplier||c.rfx?.invited[0]||supplier):supplier;setRole(d.role,s);go(defaultRoute(c));break}
 case "guided":guided(d.case);break;case "action":openAction(d.case,d.action);break;
 case "new-supplier":registerSupplier();break;case "review-supplier":reviewSupplier(d.id);break;case "resubmit-supplier":resubmitSupplier(d.id);break;
 case "reset":if(role!=="Administrator")throw Error("Only Administrator can reset demo records.");if(confirm("Reset all fictional prototype records to the initial demo?")){db=M.demoSeed();persist();setRole("Administrator","SUP-101");go("dashboard");flash("Demo records reset.")}break;
 case "export":if(!allowedRoute("reports")&&!allowedRoute("settings"))throw Error("Report export not available.");if(role==="Procurement"){csv("SpendFlow_Procurement_Register.csv",[["Case","Title","Department","Lifecycle","Stage","Status","Owner","PO value"],...visibleCases().map(c=>[c.id,c.title,c.department,c.type,M.currentStage(c),M.status(c),M.owner(c),c.po?M.totals(c.po.qty,c.po.rate,c.po.tax).total:""])]);break;}csv("SpendFlow_S2P_Case_Register.csv",[["Case","Title","Department","Lifecycle","Stage","Status","Owner","PO value","Invoice amount","Payment reference","ERP reference"],...visibleCases().map(c=>[c.id,c.title,c.department,c.type,M.currentStage(c),M.status(c),M.owner(c),c.po?M.totals(c.po.qty,c.po.rate,c.po.tax).total:"",c.invoice?M.invoiceMath(c).total:"",c.payment?.ref,c.reconciliation?.erp])]);break;
 case "export-audit":if(!allowedRoute("audit"))throw Error("Audit export not available.");csv("SpendFlow_S2P_Audit.csv",[["Timestamp","Case","Actor","Action","Detail"],...db.audit.filter(a=>role!=="Supplier"||visibleCases().some(c=>c.id===a.caseId)&&a.actor.includes(M.supplierName(db,supplier))).map(a=>[a.at,a.caseId,a.actor,a.action,a.detail])]);break;
 }}catch(err){flash(err.message)}});
$("role").onchange=e=>{closeModal();setRole(e.target.value);go("dashboard")};
$("supplier-role").onchange=e=>{closeModal();setRole(role,e.target.value);go("dashboard")};
$("theme").onclick=changeTheme;
$("mobile").onclick=()=>$("sidebar").classList.toggle("open");
$("search-open").onclick=openSearch;
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeModal();if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();openSearch()}});
window.addEventListener("hashchange",()=>{closeModal();render();window.scrollTo(0,0)});
render();
