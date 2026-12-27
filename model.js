"use strict";
const ROLES=["Administrator","Requester","Manager","Procurement","Supplier","Legal","Receiving","Finance / AP","Treasury"];
const STAGES=[
 {n:1,name:"Intake",role:"Requester",group:"S2C",page:"Intake requests",desc:"Capture the business need, department, scope and estimated budget.",output:"Approved intake",exception:"Return or reject the intake."},
 {n:2,name:"Requirements",role:"Procurement",group:"S2C",page:"Requirements & budget",desc:"Specify quantity, delivery date, acceptance criteria and funding.",output:"Approved requirements and budget",exception:"Insufficient budget → revise scope."},
 {n:3,name:"Sourcing & RFx",role:"Procurement",group:"S2C",page:"RFx & supplier marketplace",desc:"Publish an RFx to qualified suppliers, collect competitive quotations and close submissions.",output:"Closed RFx with eligible quotes",exception:"No eligible quotes → reopen or reissue."},
 {n:4,name:"Evaluation",role:"Procurement",group:"S2C",page:"Evaluation & scoring",desc:"Compare submitted quotations using weighted commercial, technical and delivery criteria.",output:"Ranked bids and recommended supplier",exception:"Non-compliant bid → exclude."},
 {n:5,name:"Award",role:"Manager",group:"S2C",page:"Award decisions",desc:"Review the recommendation and approve or return the supplier award.",output:"Approved award",exception:"Return for reevaluation or reject award."},
 {n:6,name:"Contract",role:"Legal",group:"S2C",page:"Contract negotiation",desc:"Draft commercial terms, review counterproposals and approve final terms.",output:"Negotiated contract ready for signature",exception:"Counterproposal → revise draft."},
 {n:7,name:"Execution",role:"Legal",group:"S2C",page:"Contract execution",desc:"Capture supplier and authorized buyer signatures and store the executed contract.",output:"Executed contract (S2C complete)",exception:"Signature declined → renegotiate."},
 {n:8,name:"Purchase order",role:"Procurement",group:"P2P",page:"Purchase orders",desc:"Issue a PO against the signed contract and obtain supplier acknowledgement.",output:"Acknowledged purchase order",exception:"Supplier rejects PO → revise."},
 {n:9,name:"Goods receipt",role:"Receiving",group:"P2P",page:"Goods receipts · GRN",desc:"Inspect actual goods or services, record accepted quantities, discrepancies and receipts.",output:"Accepted GRN(s)",exception:"Partial or damaged goods → hold balance."},
 {n:10,name:"Invoice receipt",role:"Supplier",group:"P2P",page:"Invoice receipt",desc:"Submit and register a supplier invoice against the issued order and receipt.",output:"Registered invoice",exception:"Invalid or duplicate invoice → return."},
 {n:11,name:"Three-way match",role:"Finance / AP",group:"P2P",page:"Three-way matching",desc:"Compare PO, accepted GRN and invoice quantity, unit price, tax and total.",output:"Matched and approved invoice",exception:"Mismatch → correct invoice and rematch."},
 {n:12,name:"Payment",role:"Treasury",group:"P2P",page:"Payments",desc:"Record a payment reference only for an approved, matched invoice.",output:"Payment recorded",exception:"Payment hold → investigate."},
 {n:13,name:"Reconciliation",role:"Finance / AP",group:"P2P",page:"ERP reconciliation",desc:"Compare the payment with the approved invoice and record the ERP/ledger reference.",output:"Reconciled and closed S2P",exception:"Difference → resolve before closure."}
];
const stage=n=>STAGES[n-1], money=n=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(Number(n)||0);
const round=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
const today=()=>new Date().toISOString().slice(0,10);
const future=d=>{const t=new Date();t.setDate(t.getDate()+d);return t.toISOString().slice(0,10)};
const clone=o=>JSON.parse(JSON.stringify(o));
const totals=(qty,rate,tax)=>{const base=round(qty*rate),gst=round(base*tax/100);return {base,gst,total:round(base+gst)}};
const field=(name,label,type="text",value="",options=[],extra={})=>({name,label,type,value,options,...extra});
const f=field;
const number=(n,label,v,min=0,max=undefined,step="0.01")=>f(n,label,"number",v,[],{min,max,step});
const textarea=(n,label,v="")=>f(n,label,"textarea",v);
const pick=(n,label,v,options)=>f(n,label,"select",v,options);
const reason=()=>textarea("reason","Decision reason");
const act=(id,label,roles,fields=[],variant="primary")=>({id,label,roles:Array.isArray(roles)?roles:[roles],fields,variant});
const fail=m=>{throw new Error(m)};
const check=(cond,m)=>{if(!cond)fail(m)};
const required=(x,label)=>{check(String(x??"").trim().length>0,label+" is required.");return String(x).trim()};
const val=(x,label,min=0,max=Infinity)=>{let n=Number(x);check(String(x??"").trim()!==""&&Number.isFinite(n)&&n>=min&&n<=max,label+" is invalid.");return n};
const whole=(x,label,min=1,max=1000000)=>{let n=val(x,label,min,max);check(Number.isInteger(n),label+" must be a whole number.");return n};
const date=(x,label)=>{check(/^\d{4}-\d{2}-\d{2}$/.test(x||"")&&!Number.isNaN(Date.parse(x)),label+" must be a date.");return x};
const stagesByStep={
 draft:[1,"Requester","Draft intake"],intake_review:[1,"Manager","Intake approval"],intake_returned:[1,"Requester","Intake returned"],rejected:[1,"Manager","Rejected"],
 requirements:[2,"Procurement","Requirements preparation"],budget_review:[2,"Finance / AP","Budget approval"],budget_returned:[2,"Procurement","Budget revision"],
 rfx_draft:[3,"Procurement","RFx preparation"],rfx_open:[3,"Procurement","RFx open · supplier quotes"],evaluation:[4,"Procurement","Bid scoring"],award_review:[5,"Manager","Award approval"],
 contract_draft:[6,"Legal","Contract draft"],contract_supplier:[6,"Supplier","Supplier terms review"],contract_revision:[6,"Legal","Contract revision"],contract_review:[6,"Legal","Final legal review"],
 supplier_sign:[7,"Supplier","Supplier signature"],buyer_sign:[7,"Legal","Buyer signature"],contract_complete:[7,"Procurement","Contract executed · S2C complete"],
 po_draft:[8,"Procurement","PO preparation"],po_ack:[8,"Supplier","PO acknowledgement"],po_revision:[8,"Procurement","PO returned"],
 receipt:[9,"Receiving","Goods receipt"],receipt_hold:[9,"Receiving","Receipt discrepancy / partial"],
 invoice_draft:[10,"Supplier","Supplier invoice submission"],invoice_validation:[10,"Finance / AP","Invoice validation"],invoice_returned:[10,"Supplier","Invoice returned"],
 match_ready:[11,"Finance / AP","Three-way match"],match_exception:[11,"Supplier","Match exception · correction"],match_approve:[11,"Finance / AP","Matched invoice approval"],
 payment:[12,"Treasury","Payment processing"],payment_hold:[12,"Treasury","Payment hold"],reconcile:[13,"Finance / AP","Reconciliation"],reconcile_hold:[13,"Finance / AP","Reconciliation difference"],complete:[13,"Finance / AP","Reconciled · S2P complete"]
};
const stepInfo=c=>stagesByStep[c.step]||stagesByStep.draft;
const currentStage=c=>stepInfo(c)[0];
const owner=c=>stepInfo(c)[1];
const status=c=>stepInfo(c)[2];
const finished=c=>["complete","contract_complete","rejected"].includes(c.step);
const exception=c=>/returned|revision|exception|hold|rejected/.test(c.step);
const qualified=db=>db.suppliers.filter(s=>s.state==="Qualified");
const supplierName=(db,id)=>db.suppliers.find(s=>s.id===id)?.name||"—";
const canSee=(c,role,supplier)=>role!=="Supplier"||(!!supplier&&((c.award?.approved&&c.award.supplier===supplier)||(c.rfx?.invited.includes(supplier)&&currentStage(c)>=3)));
const vendorStageVisible=(c,n,supplier)=>n===3?!!c.rfx?.invited.includes(supplier):n>=6&&n<=12&&!!c.award?.approved&&c.award.supplier===supplier;
const invoiceMath=c=>c.invoice?totals(c.invoice.qty,c.invoice.rate,c.invoice.tax):null;
const acceptedQty=c=>c.receipts.reduce((a,r)=>a+r.accepted,0);
function matching(c){
 if(!c.po||!c.invoice)return [];
 const q=acceptedQty(c),t=totals(c.po.qty,c.po.rate,c.po.tax),i=invoiceMath(c);
 return [
  {label:"Quantity",po:c.po.qty,grn:q,invoice:c.invoice.qty,pass:c.po.qty===q&&q===c.invoice.qty,unit:""},
  {label:"Unit price",po:c.po.rate,grn:null,invoice:c.invoice.rate,pass:c.po.rate===c.invoice.rate,unit:"money"},
  {label:"Tax rate",po:c.po.tax,grn:null,invoice:c.invoice.tax,pass:c.po.tax===c.invoice.tax,unit:"%"},
  {label:"Gross total",po:t.total,grn:null,invoice:i.total,pass:t.total===i.total,unit:"money"}
 ];
}
const suppliersSeed=[
 {id:"SUP-101",name:"Vertex Systems",category:"IT hardware & services",contact:"demo@vertex.example",tax:"DEMO-GST-101",state:"Qualified",notes:"Demo qualification complete"},
 {id:"SUP-102",name:"Ananya Technology",category:"IT hardware",contact:"demo@ananya.example",tax:"DEMO-GST-102",state:"Qualified",notes:"Demo qualification complete"},
 {id:"SUP-103",name:"Nimbus Office Solutions",category:"Office supplies",contact:"demo@nimbus.example",tax:"DEMO-GST-103",state:"Pending review",notes:"Qualification documents pending"}
];
function blankDb(){return {version:1,seq:100,cases:[],suppliers:clone(suppliersSeed),audit:[]}}
function log(db,c,actor,action,detail=""){db.audit.unshift({at:new Date().toISOString(),caseId:c?.id||"Supplier",actor,action,detail});}
function createCase(db,role,d){
 check(role==="Requester","Switch to Requester to create an intake.");
 let c={id:"SF-"+(++db.seq),title:required(d.title,"Request title"),department:required(d.department,"Department"),need:required(d.need,"Business need"),
 type:d.type==="S2C"?"S2C":"S2P",estimate:val(d.estimate,"Estimated budget",1),step:"draft",created:today(),updated:today(),req:null,rfx:null,quotes:[],scores:{},recommend:null,award:null,
 contract:null,po:null,receipts:[],invoice:null,payment:null,reconciliation:null,history:[],lastNote:"",contractOnly:false};
 db.cases.unshift(c);log(db,c,role,"Intake created",c.title);return c;
}
function actionList(c,db){
 const req=c.req||{},rfx=c.rfx||{},con=c.contract||{},po=c.po||{},inv=c.invoice||{},estim=c.estimate;
 switch(c.step){
  case "draft":case "intake_returned":return [act("submit-intake","Submit intake for approval","Requester",[textarea("need","Business justification",c.need),number("estimate","Estimated budget (₹)",estim,1)])];
  case "intake_review":return [act("approve-intake","Approve intake","Manager"),act("return-intake","Return for revision","Manager",[reason()],"secondary"),act("reject-intake","Reject intake","Manager",[reason()],"danger")];
  case "requirements":case "budget_returned":return [act("submit-req","Submit requirements for budget approval","Procurement",[textarea("spec","Specifications / acceptance criteria",req.spec||c.need),number("qty","Quantity",req.qty||(c.id==="SF-101"?10:1),1,1000000,1),number("budget","Approved spend requested (₹)",req.budget||estim,1),f("delivery","Required delivery date","date",req.delivery||future(21)),textarea("criteria","Qualification criteria",req.criteria||"Qualified supplier; warranty and required specifications"),])];
  case "budget_review":return [act("approve-budget","Approve budget and requirements","Finance / AP",[number("available","Available budget (₹)",req.budget,0)]),act("return-budget","Return requirements","Finance / AP",[reason()],"secondary")];
  case "rfx_draft":return [act("publish-rfx","Publish RFx","Procurement",[pick("type","RFx type",rfx.type||"RFQ",["RFQ","RFP","RFI"]),f("deadline","Quotation deadline","date",rfx.deadline||future(7)),textarea("terms","Commercial instructions",rfx.terms||"Submit unit price, delivery commitment and commercial notes."),f("invited","Qualified suppliers","multiselect",rfx.invited||qualified(db).map(s=>s.id),qualified(db).map(s=>({value:s.id,label:s.name})))])];
  case "rfx_open":return [act("submit-quote","Submit / revise quotation","Supplier",[number("rate","Unit price, before tax (₹)",Math.max(1,Math.floor(c.req.budget/c.req.qty/1.18*.85)),1),number("days","Delivery days",7,1,365,1),number("tax","Tax rate (%)",18,0,100),textarea("notes","Commercial notes","Warranty included")]),act("close-rfx","Close RFx & start evaluation","Procurement"),act("reissue-rfx","Reissue RFx","Procurement",[reason()],"secondary")];
  case "evaluation":return [act("score-bids","Score eligible quotations","Procurement",[number("priceWeight","Commercial weight (%)",c.weights?.priceWeight??50,0,100),number("techWeight","Technical weight (%)",c.weights?.techWeight??30,0,100),number("deliveryWeight","Delivery weight (%)",c.weights?.deliveryWeight??20,0,100),...c.quotes.flatMap(q=>[pick("eligible_"+q.supplier,supplierName(db,q.supplier)+" eligibility",c.scores[q.supplier]?.eligible===false?"No":"Yes",["Yes","No"]),number("tech_"+q.supplier,supplierName(db,q.supplier)+" technical score /100",c.scores[q.supplier]?.tech??80,0,100)])]),act("recommend","Recommend supplier for award","Procurement",[pick("supplier","Recommended supplier",c.recommend||ranked(c)[0]?.supplier||"",ranked(c).map(q=>({value:q.supplier,label:supplierName(db,q.supplier)+" · "+q.score.toFixed(1)}))),textarea("rationale","Evaluation rationale","Highest eligible weighted score")]),act("revise-budget","Return to requirements / budget","Procurement",[reason()],"secondary")];
  case "award_review":return [act("approve-award","Approve supplier award","Manager"),act("return-award","Return for reevaluation","Manager",[reason()],"secondary")];
  case "contract_draft":case "contract_revision":return [act("send-contract","Send contract draft to supplier","Legal",[f("start","Effective date","date",con.start||today()),f("end","Expiry date","date",con.end||future(365)),textarea("terms","Commercial and legal terms",con.terms||"Payment net 30 days. Agreed delivery and acceptance criteria. Warranty as quoted."),textarea("notes","Negotiation notes",con.notes||"Standard contract draft")])];
  case "contract_supplier":return [act("accept-terms","Accept draft terms","Supplier"),act("counter-terms","Propose amendments","Supplier",[textarea("reason","Counterproposal")],"secondary")];
  case "contract_review":return [act("approve-terms","Approve final terms for signature","Legal"),act("reopen-contract","Reopen negotiation","Legal",[reason()],"secondary")];
  case "supplier_sign":return [act("sign-supplier","Record supplier signature","Supplier",[f("reference","Fictional signature reference","text","DEMO-SUP-SIGN")]),act("decline-sign","Decline signature","Supplier",[reason()],"secondary")];
  case "buyer_sign":return [act("sign-buyer","Record buyer signature & execute","Legal",[f("reference","Fictional signature reference","text","DEMO-BUY-SIGN")])];
  case "contract_complete":return [act("start-p2p","Release contract into S2P","Procurement")];
  case "po_draft":case "po_revision":return [act("issue-po","Issue purchase order","Procurement",[f("delivery","Expected delivery date","date",po.delivery||req.delivery||future(14)),textarea("address","Delivery location",po.address||"Demo corporate receiving dock"),textarea("instructions","Order instructions",po.instructions||"Deliver as per signed contract.")])];
  case "po_ack":return [act("ack-po","Acknowledge purchase order","Supplier"),act("return-po","Return PO for correction","Supplier",[reason()],"secondary")];
  case "receipt":case "receipt_hold":return [act("record-grn","Record goods receipt","Receiving",[number("received","Quantity delivered",Math.max(0,po.qty-acceptedQty(c)),1,po.qty,1),number("accepted","Quantity accepted",Math.max(0,po.qty-acceptedQty(c)),0,po.qty,1),f("reference","Delivery / receipt reference","text","GRN-DEMO-"+(c.receipts.length+1)),textarea("notes","Inspection notes","Accepted against specifications")])];
  case "invoice_draft":case "invoice_returned":case "match_exception":return [act("submit-invoice",c.step==="match_exception"?"Correct invoice & resubmit":"Submit supplier invoice","Supplier",[f("ref","Supplier invoice number","text",inv.ref||"INV-"+c.id),f("date","Invoice date","date",inv.date||today()),number("qty","Invoiced quantity",inv.qty??po.qty,1,1000000,1),number("rate","Invoice unit price (₹)",inv.rate??po.rate,1),number("tax","Tax rate (%)",inv.tax??po.tax,0,100)])];
  case "invoice_validation":return [act("register-invoice","Validate & register invoice","Finance / AP"),act("return-invoice","Return invalid invoice","Finance / AP",[reason()],"secondary")];
  case "match_ready":return [act("run-match","Run three-way match","Finance / AP")];
  case "match_approve":return [act("approve-match","Approve matched invoice","Finance / AP"),act("return-match","Return for correction","Finance / AP",[reason()],"secondary")];
  case "payment":case "payment_hold":return [act("record-payment","Record payment","Treasury",[f("reference","Fictional payment reference","text","DEMO-PAY-"+c.id),f("date","Payment date","date",today())]),act("hold-payment","Place payment on hold","Treasury",[reason()],"secondary")];
  case "reconcile":case "reconcile_hold":return [act("reconcile-payment","Reconcile & close lifecycle","Finance / AP",[f("erp","ERP / GL journal reference","text","GL-DEMO-"+c.id),number("ledgerAmount","Ledger amount (₹)",c.payment?.amount||0,0),f("date","Reconciliation date","date",today())])];
  default:return [];
 }
}
function ranked(c){
 if(!c.weights)return [];
 const eligible=c.quotes.filter(q=>c.scores[q.supplier]?.eligible);
 if(!eligible.length)return [];
 const minRate=Math.min(...eligible.map(q=>q.rate*(1+q.tax/100))),bestDays=Math.min(...eligible.map(q=>q.days));
 return eligible.map(q=>({...q,score:round((minRate/(q.rate*(1+q.tax/100))*100*c.weights.priceWeight+c.scores[q.supplier].tech*c.weights.techWeight+(bestDays/q.days*100)*c.weights.deliveryWeight)/100)})).sort((a,b)=>b.score-a.score);
}
function getActions(c,db,role,supplier){
 return actionList(c,db).filter(a=>a.roles.includes(role)&&
  (role!=="Supplier"||(a.id==="submit-quote"?c.rfx?.invited.includes(supplier)&&qualified(db).some(s=>s.id===supplier):c.award?.supplier===supplier)));
}
function applyAction(db,c,id,role,supplier,d={}){
 const allowed=getActions(c,db,role,supplier).find(a=>a.id===id);check(allowed,"Action not available for this role or stage.");
 const old=c.step;let note="";
 switch(id){
  case "submit-intake":c.need=required(d.need,"Business justification");c.estimate=val(d.estimate,"Estimate",1);c.step="intake_review";break;
  case "approve-intake":c.step="requirements";break;
  case "return-intake":note=required(d.reason,"Reason");c.step="intake_returned";break;
  case "reject-intake":note=required(d.reason,"Reason");c.step="rejected";break;
  case "submit-req":c.req={spec:required(d.spec,"Specifications"),qty:whole(d.qty,"Quantity"),budget:val(d.budget,"Requested budget",1),delivery:date(d.delivery,"Delivery date"),criteria:required(d.criteria,"Qualification criteria")};c.step="budget_review";break;
  case "approve-budget":{const available=val(d.available,"Available budget",0);c.req.available=available;if(available<c.req.budget){c.step="budget_returned";note="Insufficient budget: "+money(available)+" available vs "+money(c.req.budget)+" requested.";}else{c.req.approved=true;c.step="rfx_draft";}break;}
  case "return-budget":note=required(d.reason,"Reason");c.step="budget_returned";break;
  case "publish-rfx":{const invited=Array.isArray(d.invited)?d.invited:[d.invited].filter(Boolean);check(invited.length>0&&invited.every(x=>qualified(db).some(s=>s.id===x)),"Select qualified suppliers.");const dl=date(d.deadline,"Deadline");check(dl>=today(),"Deadline cannot be in the past.");check(["RFQ","RFP","RFI"].includes(d.type),"Invalid RFx type.");c.rfx={id:"RFx-"+c.id,type:d.type,deadline:dl,terms:required(d.terms,"Commercial instructions"),invited:[...new Set(invited)],closed:false};c.step="rfx_open";break;}
  case "submit-quote":{check(c.rfx.deadline>=today(),"RFx deadline has passed.");const q={supplier,rate:val(d.rate,"Unit price",1),days:whole(d.days,"Delivery days",1,365),tax:val(d.tax,"Tax",0,100),notes:required(d.notes,"Commercial notes"),date:today()};c.quotes=c.quotes.filter(x=>x.supplier!==supplier);c.quotes.push(q);note=supplierName(db,supplier)+" · "+money(totals(c.req.qty,q.rate,q.tax).total);break;}
  case "close-rfx":check(c.quotes.length>0,"At least one eligible quote is required before closing.");check(c.rfx.type!=="RFI","RFI is information-only; reissue as RFQ/RFP to award.");c.rfx.closed=true;c.step="evaluation";break;
  case "reissue-rfx":note=required(d.reason,"Reason");c.rfx.closed=false;c.quotes=[];c.scores={};c.weights=null;c.step="rfx_draft";break;
  case "score-bids":{const w={priceWeight:val(d.priceWeight,"Commercial weight",0,100),techWeight:val(d.techWeight,"Technical weight",0,100),deliveryWeight:val(d.deliveryWeight,"Delivery weight",0,100)};check(Math.abs(w.priceWeight+w.techWeight+w.deliveryWeight-100)<0.0001,"Weights must total 100%.");let scores={};for(const q of c.quotes)scores[q.supplier]={eligible:d["eligible_"+q.supplier]==="Yes"&&qualified(db).some(s=>s.id===q.supplier),tech:val(d["tech_"+q.supplier],"Technical score",0,100)};check(Object.values(scores).some(s=>s.eligible),"At least one eligible bid is required.");c.weights=w;c.scores=scores;break;}
  case "revise-budget":note=required(d.reason,"Reason");c.rfx=null;c.quotes=[];c.scores={};c.weights=null;c.recommend=null;c.award=null;c.step="requirements";break;
  case "recommend":{const q=ranked(c).find(q=>q.supplier===d.supplier);check(q,"Score eligible quotations first and select a ranked supplier.");const t=totals(c.req.qty,q.rate,q.tax);check(t.total<=c.req.budget,"Selected bid exceeds the approved spend. Return to budget approval by revising the requirements.");note=required(d.rationale,"Rationale");c.recommend=q.supplier;c.award={supplier:q.supplier,rate:q.rate,tax:q.tax,qty:c.req.qty,days:q.days,score:q.score,rationale:note,approved:false};c.step="award_review";break;}
  case "approve-award":c.award.approved=true;c.step="contract_draft";break;
  case "return-award":note=required(d.reason,"Reason");c.award=null;c.step="evaluation";break;
  case "send-contract":{const start=date(d.start,"Effective date"),end=date(d.end,"Expiry date");check(end>=start,"Expiry must be on or after effective date.");c.contract={id:"CTR-"+c.id,version:(c.contract?.version||0)+1,start,end,terms:required(d.terms,"Contract terms"),notes:required(d.notes,"Negotiation notes"),supplier:c.award.supplier,qty:c.award.qty,rate:c.award.rate,tax:c.award.tax,supplierSign:null,buyerSign:null,executed:false};c.step="contract_supplier";break;}
  case "accept-terms":c.step="contract_review";break;
  case "counter-terms":note=required(d.reason,"Counterproposal");c.step="contract_revision";break;
  case "approve-terms":c.step="supplier_sign";break;
  case "reopen-contract":note=required(d.reason,"Reason");c.step="contract_revision";break;
  case "sign-supplier":c.contract.supplierSign=required(d.reference,"Signature reference");c.step="buyer_sign";break;
  case "decline-sign":note=required(d.reason,"Reason");c.contract.supplierSign=null;c.step="contract_revision";break;
  case "sign-buyer":check(c.contract.supplierSign,"Supplier signature is required.");c.contract.buyerSign=required(d.reference,"Signature reference");c.contract.executed=true;c.contract.signedDate=today();c.step=c.type==="S2C"?"contract_complete":"po_draft";break;
  case "start-p2p":check(c.contract?.executed,"Executed contract required.");c.type="S2P";c.step="po_draft";break;
  case "issue-po":check(c.contract?.executed,"Executed contract required.");check(c.contract.start<=today()&&c.contract.end>=today(),"Contract must be effective and not expired before ordering.");c.po={id:"PO-"+c.id,supplier:c.contract.supplier,qty:c.contract.qty,rate:c.contract.rate,tax:c.contract.tax,delivery:date(d.delivery,"Expected delivery"),address:required(d.address,"Delivery location"),instructions:required(d.instructions,"Instructions"),ack:false,version:(c.po?.version||0)+1};c.step="po_ack";break;
  case "ack-po":c.po.ack=true;c.step="receipt";break;
  case "return-po":note=required(d.reason,"Reason");c.step="po_revision";break;
  case "record-grn":{check(c.po.ack,"Supplier acknowledgement required.");const remaining=c.po.qty-acceptedQty(c),received=whole(d.received,"Delivered quantity",1,remaining),accepted=whole(d.accepted,"Accepted quantity",0,received),ref=required(d.reference,"Receipt reference");check(!c.receipts.some(r=>r.ref===ref),"Receipt reference already exists.");c.receipts.push({ref,received,accepted,rejected:received-accepted,notes:required(d.notes,"Inspection notes"),date:today()});const total=acceptedQty(c);c.step=total===c.po.qty?"invoice_draft":"receipt_hold";note=total+" of "+c.po.qty+" accepted";break;}
  case "submit-invoice":{let ref=required(d.ref,"Invoice reference");check(!db.cases.some(x=>x!==c&&x.award?.supplier===c.award.supplier&&x.invoice?.ref===ref),"Duplicate supplier invoice number.");c.invoice={id:"INV-"+c.id,ref,date:date(d.date,"Invoice date"),qty:whole(d.qty,"Invoice quantity"),rate:val(d.rate,"Invoice rate",1),tax:val(d.tax,"Tax",0,100),registered:false,matched:false,approved:false,version:(c.invoice?.version||0)+1};c.step="invoice_validation";break;}
  case "register-invoice":c.invoice.registered=true;c.step="match_ready";break;
  case "return-invoice":note=required(d.reason,"Reason");c.step="invoice_returned";break;
  case "run-match":{const m=matching(c);check(m.length,"PO and invoice required.");c.invoice.matched=m.every(x=>x.pass);c.step=c.invoice.matched?"match_approve":"match_exception";note=c.invoice.matched?"All matching controls passed.":"Mismatch: "+m.filter(x=>!x.pass).map(x=>x.label).join(", ");break;}
  case "approve-match":check(c.invoice.matched&&matching(c).every(x=>x.pass),"Three-way match must pass.");c.invoice.approved=true;c.step="payment";break;
  case "return-match":note=required(d.reason,"Reason");c.invoice.matched=false;c.invoice.approved=false;c.step="match_exception";break;
  case "record-payment":{check(c.invoice.approved&&c.invoice.matched,"Invoice must be matched and approved.");check(!c.payment,"Payment already recorded.");let ref=required(d.reference,"Payment reference");check(!db.cases.some(x=>x!==c&&x.payment?.ref===ref),"Duplicate payment reference.");c.payment={ref,date:date(d.date,"Payment date"),amount:invoiceMath(c).total};c.step="reconcile";break;}
  case "hold-payment":note=required(d.reason,"Reason");c.step="payment_hold";break;
  case "reconcile-payment":{check(c.payment&&c.invoice.approved,"Approved invoice and recorded payment required.");const amount=val(d.ledgerAmount,"Ledger amount",0),erp=required(d.erp,"ERP reference");check(!db.cases.some(x=>x!==c&&x.reconciliation?.erp===erp),"ERP reference already used.");c.reconciliation={erp,amount,date:date(d.date,"Reconciliation date"),difference:round(amount-c.payment.amount)};c.step=c.reconciliation.difference===0?"complete":"reconcile_hold";note=c.step==="complete"?"ERP amount matches the payment.":"Ledger difference "+money(c.reconciliation.difference);break;}
  default:fail("Unknown action.");
 }
 c.updated=today();if(note)c.lastNote=note;
 const event={at:new Date().toISOString(),actor:role+(role==="Supplier"?" · "+supplierName(db,supplier):""),action:allowed.label,from:old,to:c.step,detail:note};c.history.push(event);log(db,c,event.actor,event.action,event.detail);return event;
}
function addSupplier(db,role,d){check(role==="Supplier","Use the Supplier workspace.");const tax=required(d.tax,"Tax ID");check(!db.suppliers.some(s=>s.tax===tax),"Supplier tax ID already registered.");const s={id:"SUP-"+(Math.max(100,...db.suppliers.map(x=>Number(x.id.split("-")[1])||0))+1),name:required(d.name,"Company name"),category:required(d.category,"Category"),contact:required(d.contact,"Contact email"),tax,state:"Pending review",notes:required(d.notes,"Qualification evidence")};check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.contact),"Valid contact email required.");db.suppliers.push(s);log(db,null,role,"Supplier registration submitted",s.name);return s}
function resubmitSupplier(db,role,id,d){check(role==="Supplier","Use Supplier workspace.");const s=db.suppliers.find(x=>x.id===id);check(s&&s.state==="Returned","Only a returned supplier can resubmit.");const contact=required(d.contact,"Contact email");check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact),"Valid contact email required.");const note=required(d.notes,"Updated evidence");s.contact=contact;s.notes=note;s.state="Pending review";log(db,null,role,"Supplier registration resubmitted",s.name);return s}
function qualifySupplier(db,role,id,approved,note){check(role==="Procurement","Only Procurement can review onboarding.");const s=db.suppliers.find(x=>x.id===id);check(s&&s.state==="Pending review","Pending supplier not found.");s.notes=required(note,"Review note");s.state=approved?"Qualified":"Returned";log(db,null,role,approved?"Supplier qualified":"Supplier returned",s.name+" · "+s.notes);return s}
function demoSeed(){
 const db=blankDb();
 const create=(title,department,estimate,type="S2P")=>createCase(db,"Requester",{title,department,estimate,type,need:"Purchase "+title.toLowerCase()+" with agreed acceptance and delivery criteria."});
 const advance=(c,stop,mismatch=false)=>{
  const run=(id,r,d={},s="SUP-101")=>applyAction(db,c,id,r,s,d);
  const steps=[
  ["submit-intake","Requester",{need:c.need,estimate:c.estimate}],["approve-intake","Manager",{}],["submit-req","Procurement",{spec:"Agreed business specification and installation",qty:10,budget:c.estimate,delivery:future(30),criteria:"Qualified supplier and warranty"}],["approve-budget","Finance / AP",{available:c.estimate}],["publish-rfx","Procurement",{type:"RFQ",deadline:future(7),terms:"Net 30 · commercial offer inclusive of delivery",invited:["SUP-101","SUP-102"]}],["submit-quote","Supplier",{rate:Math.floor(c.estimate/14),days:8,tax:18,notes:"Warranty included"},"SUP-101"],["submit-quote","Supplier",{rate:Math.floor(c.estimate/13),days:12,tax:18,notes:"Delivery included"},"SUP-102"],["close-rfx","Procurement",{}],["score-bids","Procurement",{priceWeight:50,techWeight:30,deliveryWeight:20,"eligible_SUP-101":"Yes","tech_SUP-101":92,"eligible_SUP-102":"Yes","tech_SUP-102":85}],["recommend","Procurement",{supplier:"SUP-101",rationale:"Highest weighted eligible supplier score"}],["approve-award","Manager",{}],["send-contract","Legal",{start:today(),end:future(365),terms:"Net 30; warranty included; acceptance on GRN.",notes:"Reviewed standard terms"}],["accept-terms","Supplier",{}],["approve-terms","Legal",{}],["sign-supplier","Supplier",{reference:"SIGN-SUP-"+c.id}],["sign-buyer","Legal",{reference:"SIGN-BUY-"+c.id}],["issue-po","Procurement",{delivery:future(30),address:"Demo receiving dock",instructions:"Supply against contract"}],["ack-po","Supplier",{}],["record-grn","Receiving",{received:10,accepted:10,reference:"GRN-"+c.id,notes:"All accepted"}],["submit-invoice","Supplier",{ref:"INV-"+c.id,date:today(),qty:10,rate:Math.floor(c.estimate/14)+(mismatch?200:0),tax:18}],["register-invoice","Finance / AP",{}],["run-match","Finance / AP",{}],["approve-match","Finance / AP",{}],["record-payment","Treasury",{reference:"PAY-"+c.id,date:today()}],["reconcile-payment","Finance / AP",{erp:"ERP-"+c.id,ledgerAmount:null,date:today()}]];
  for(const [id,r,data,s] of steps){if(c.step===stop)break;if(id==="reconcile-payment")data.ledgerAmount=c.payment.amount;run(id,r,data,s);}
  return c;
 };
 const a=create("Business laptops","IT & Engineering",600000); // draft for the guided full journey
 advance(create("Cloud support annual agreement","Engineering",1500000,"S2C"),"contract_supplier");
 advance(create("Office workstations","Administration",450000),"rfx_open");
 advance(create("Network infrastructure upgrade","IT & Engineering",350000),"receipt");
 advance(create("Conference room displays","Administration",250000),"match_exception",true);
 advance(create("Security service renewal","IT Security",500000),"reconcile");
 advance(create("Office supplies","Operations",130000),"complete");
 return db;
}
const MODEL={ROLES,STAGES,stage,field,stepInfo,currentStage,owner,status,finished,exception,qualified,supplierName,canSee,vendorStageVisible,invoiceMath,acceptedQty,matching,ranked,createCase,actionList,getActions,applyAction,addSupplier,resubmitSupplier,qualifySupplier,blankDb,demoSeed,money,totals,today,future,clone};
if(typeof module!=="undefined")module.exports=MODEL;
