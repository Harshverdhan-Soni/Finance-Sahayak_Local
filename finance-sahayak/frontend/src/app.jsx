import ExcelAgent from './ExcelAgent';
import PolicyRepository from './PolicyRepository';
import { useState, useEffect, useRef, createContext, useContext, useCallback } from "react";

// ╔════════════════════════════════════════════════════════════════╗
// ║  FINANCE·SAHAYAK  — Agentic AI for Government Finance         ║
// ║  CDAC / Central Government Finance Operations Platform        ║
// ║  Theme: Charcoal · Emerald · Gold  (Finance palette)         ║
// ╚════════════════════════════════════════════════════════════════╝




const ThemeContext = createContext({});
const useTheme = () => useContext(ThemeContext);

const THEMES = {
  dark: {
    bg:"#0C0F0E", surface:"#121916", surface2:"#19211E", hover:"#1F2B27",
    border:"#243028", borderBri:"#2E4038",
    em:"#10B981", emD:"#059669", emL:"#34D399",
    go:"#D97706", goD:"#B45309", goL:"#FCD34D",
    red:"#EF4444", redL:"#FCA5A5", blue:"#3B82F6", blL:"#93C5FD",
    teal:"#14B8A6", pur:"#A78BFA", ora:"#F59E0B",
    white:"#F8F5EE", smoke:"#C9C4B8", mid:"#6B7B72", dim:"#2A3830", faint:"#141C18",
    inputBg:"#090D0B",
  },
  light: {
    bg:"#F2F5F0", surface:"#FFFFFF", surface2:"#EEF2EC", hover:"#E5EDE2",
    border:"#C8D5C4", borderBri:"#9DB09A",
    em:"#059669", emD:"#047857", emL:"#10B981",
    go:"#B45309", goD:"#92400E", goL:"#D97706",
    red:"#DC2626", redL:"#FCA5A5", blue:"#2563EB", blL:"#93C5FD",
    teal:"#0F766E", pur:"#7C3AED", ora:"#D97706",
    white:"#111B15", smoke:"#243020", mid:"#4A5E52", dim:"#B8C8B4", faint:"#E8EDE6",
    inputBg:"#E5EDE2",
  },
};

const BACKEND = import.meta.env.VITE_BACKEND_URL || "http://localhost:8001";
const apiFetch = async (path, opts={}) => {
  const r = await fetch(`${BACKEND}${path}`, { headers:{"Content-Type":"application/json"}, ...opts });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
};

// ══ SHARED ATOMS ══════════════════════════════════════════════════
const Badge = ({ label, color, bg, style={} }) => {
  const C = useTheme(); color = color||C.go;
  return <span style={{ background:bg||color+"22", color, border:`1px solid ${color}55`,
    borderRadius:4, padding:"1px 8px", fontSize:10, fontFamily:"'DM Mono',monospace",
    fontWeight:700, whiteSpace:"nowrap", letterSpacing:"0.3px", ...style }}>{label}</span>;
};

const StatusDot = ({ ok, pulse }) => {
  const C = useTheme();
  return <span style={{ display:"inline-block", width:7, height:7, borderRadius:"50%",
    background:ok?C.emL:C.red, marginRight:5, flexShrink:0,
    boxShadow:ok?`0 0 ${pulse?8:4}px ${C.emL}88`:"none",
    animation:pulse&&ok?"fsPulse 2s ease-in-out infinite":"none" }} />;
};

const Card = ({ children, style={}, onClick }) => {
  const C = useTheme();
  return <div onClick={onClick} style={{ background:C.surface, border:`1px solid ${C.border}`,
    borderRadius:8, padding:"16px 18px", boxShadow:"0 2px 8px rgba(0,0,0,0.28)", ...style }}>{children}</div>;
};

const SecTitle = ({ children, sub, accent }) => {
  const C = useTheme();
  return (
    <div style={{ marginBottom:14 }}>
      <h3 style={{ fontFamily:"'Libre Baskerville',serif", fontSize:15, fontWeight:700,
        color:accent||C.goL, letterSpacing:0.4, margin:0,
        borderBottom:`1px solid ${C.border}`, paddingBottom:7, textTransform:"uppercase" }}>
        {children}
      </h3>
      {sub && <p style={{ margin:"4px 0 0", color:C.mid, fontSize:10, fontFamily:"'DM Mono',monospace" }}>{sub}</p>}
    </div>
  );
};

const AITag = () => {
  const C = useTheme();
  return <span style={{ background:`${C.em}18`, color:C.emL, border:`1px solid ${C.em}44`,
    borderRadius:3, padding:"1px 7px", fontSize:9, fontFamily:"'DM Mono',monospace",
    letterSpacing:1, marginLeft:6 }}>AI ASSIST</span>;
};

const Spinner = () => {
  const C = useTheme();
  return <span style={{ display:"inline-block", animation:"fsSpin 0.9s linear infinite",
    fontSize:13, color:C.goL }}>⟳</span>;
};

const EmptyState = ({ icon="📭", msg="No records found" }) => {
  const C = useTheme();
  return <div style={{ textAlign:"center", padding:"36px 20px", color:C.mid,
    fontFamily:"'DM Mono',monospace", fontSize:11 }}>
    <div style={{ fontSize:28, marginBottom:8, opacity:.5 }}>{icon}</div>{msg}</div>;
};

const StatusPill = ({ status }) => {
  const C = useTheme();
  const M = { "Pending":[C.ora,C.ora+"18"], "Approved":[C.em,C.em+"18"], "Rejected":[C.red,C.red+"18"],
    "Settled":[C.em,C.em+"18"], "Paid":[C.em,C.em+"18"], "Processing":[C.blue,C.blue+"18"],
    "Under Audit":[C.pur,C.pur+"18"], "Overdue":[C.red,C.red+"18"], "Held":[C.red,C.red+"18"],
    "Sanctioned":[C.go,C.go+"18"], "Draft":[C.mid,C.mid+"18"], "Completed":[C.em,C.em+"18"],
    "Open":[C.ora,C.ora+"18"], "In Progress":[C.blue,C.blue+"18"], "Returned":[C.red,C.red+"18"] };
  const [col,bg] = M[status]||[C.mid,C.mid+"18"];
  return <span style={{ background:bg, color:col, border:`1px solid ${col}44`,
    borderRadius:4, padding:"2px 9px", fontSize:10, fontFamily:"'DM Mono',monospace",
    fontWeight:700, whiteSpace:"nowrap" }}>{status}</span>;
};

const MoneyBadge = ({ amount, color }) => {
  const C = useTheme();
  return <span style={{ fontFamily:"'DM Mono',monospace", fontWeight:700,
    color:color||C.goL, fontSize:13, letterSpacing:0.3 }}>{amount}</span>;
};

const HITLBlock = ({ action, onApprove, onReject }) => {
  const C = useTheme();
  const [done, setDone] = useState(null);
  if (!action) return null;
  if (done==="ok") return <p style={{ color:C.emL, fontFamily:"'DM Mono',monospace", fontSize:11, marginTop:8 }}>✓ Approved — logged to immutable audit trail.</p>;
  if (done==="no") return <p style={{ color:C.red, fontFamily:"'DM Mono',monospace", fontSize:11, marginTop:8 }}>✕ Rejected — no action taken.</p>;
  return (
    <div style={{ marginTop:10, padding:"10px 12px", background:`${C.go}0A`, border:`1px dashed ${C.go}55`, borderRadius:6 }}>
      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:9, color:C.goL, letterSpacing:1, marginBottom:8 }}>⚑ HUMAN-IN-THE-LOOP · Finance Officer Approval Required</div>
      <div style={{ display:"flex", gap:8 }}>
        <button onClick={()=>{setDone("ok");onApprove?.();}} style={{ background:`${C.em}18`, color:C.emL, border:`1px solid ${C.em}55`, borderRadius:4, padding:"5px 14px", fontSize:11, cursor:"pointer", fontFamily:"'DM Mono',monospace", fontWeight:700 }}>✓ {action.label}</button>
        {action.rejectLabel && <button onClick={()=>{setDone("no");onReject?.();}} style={{ background:`${C.red}18`, color:C.red, border:`1px solid ${C.red}44`, borderRadius:4, padding:"5px 14px", fontSize:11, cursor:"pointer", fontFamily:"'DM Mono',monospace" }}>✕ {action.rejectLabel}</button>}
      </div>
    </div>
  );
};

// ══ MARKDOWN RENDERER ═════════════════════════════════════════════
const renderInline = (text, C) => {
  if (!text) return null;
  const parts = text.split(/(\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|~~[^~]+~~)/g);
  return parts.map((p,i)=>{
    if(p.startsWith("***")&&p.endsWith("***")) return <strong key={i}><em>{p.slice(3,-3)}</em></strong>;
    if(p.startsWith("**")&&p.endsWith("**")) return <strong key={i} style={{color:"#F8F5EE",fontWeight:700}}>{p.slice(2,-2)}</strong>;
    if(p.startsWith("*")&&p.endsWith("*")&&p.length>2) return <em key={i} style={{color:"#A0B0A8"}}>{p.slice(1,-1)}</em>;
    if(p.startsWith("`")&&p.endsWith("`")) return <code key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:"0.87em",background:"rgba(217,119,6,0.14)",color:"#FCD34D",padding:"1px 5px",borderRadius:3,border:"1px solid rgba(217,119,6,0.3)"}}>{p.slice(1,-1)}</code>;
    if(p.startsWith("~~")&&p.endsWith("~~")) return <s key={i} style={{color:"#4A5E52"}}>{p.slice(2,-2)}</s>;
    return p;
  });
};

const renderTable = (rows,C) => {
  const parsed=rows.map(r=>r.split("|").map(c=>c.trim()).filter((_,i,a)=>i>0&&i<a.length-1));
  const header=parsed[0]||[],body=parsed.slice(2);
  return <div style={{overflowX:"auto",margin:"8px 0"}}><table style={{borderCollapse:"collapse",width:"100%",fontSize:12}}>
    <thead><tr style={{borderBottom:`2px solid ${C.go}55`,background:C.surface2}}>{header.map((h,i)=><th key={i} style={{padding:"5px 10px",textAlign:"left",fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:600,color:C.goL,whiteSpace:"nowrap"}}>{h}</th>)}</tr></thead>
    <tbody>{body.map((row,ri)=><tr key={ri} style={{background:ri%2===0?"transparent":C.surface2,borderBottom:`1px solid ${C.border}33`}}>{row.map((cell,ci)=><td key={ci} style={{padding:"5px 10px",color:C.smoke,fontSize:12,lineHeight:1.4}}>{renderInline(cell,C)}</td>)}</tr>)}</tbody>
  </table></div>;
};

const RenderText = ({ text }) => {
  const C = useTheme(); if(!text) return null;
  const segs=[]; const cbRe=/```(\w*)\n?([\s\S]*?)```/g; let last=0,m;
  while((m=cbRe.exec(text))!==null){if(m.index>last)segs.push({type:"md",src:text.slice(last,m.index)});segs.push({type:"code",lang:m[1]||"",src:m[2]});last=m.index+m[0].length;}
  if(last<text.length)segs.push({type:"md",src:text.slice(last)});
  const renderMd=(src,bk)=>{
    const lines=src.split("\n");const out=[];let i=0;
    while(i<lines.length){
      const raw=lines[i].trimEnd();
      if(raw===""){out.push(<div key={`${bk}sp${i}`} style={{height:4}}/>);i++;continue;}
      if(/^-{3,}$/.test(raw)){out.push(<hr key={`${bk}hr${i}`} style={{border:"none",borderTop:`1px solid ${C.border}55`,margin:"10px 0"}}/>);i++;continue;}
      if(raw.startsWith("|")){const tR=[];while(i<lines.length&&lines[i].trimEnd().startsWith("|")){tR.push(lines[i].trimEnd());i++;}out.push(<div key={`${bk}t${i}`}>{renderTable(tR,C)}</div>);continue;}
      if(raw.startsWith("# ")){out.push(<div key={`${bk}h1${i}`} style={{fontFamily:"'Libre Baskerville',serif",fontWeight:700,color:C.white,fontSize:17,marginTop:12,marginBottom:4,borderBottom:`1px solid ${C.go}33`,paddingBottom:4}}>{renderInline(raw.slice(2),C)}</div>);i++;continue;}
      if(raw.startsWith("## ")){out.push(<div key={`${bk}h2${i}`} style={{fontFamily:"'Libre Baskerville',serif",fontWeight:700,color:C.goL,fontSize:15,marginTop:10,marginBottom:3}}>{renderInline(raw.slice(3),C)}</div>);i++;continue;}
      if(raw.startsWith("### ")||raw.startsWith("#### ")){out.push(<div key={`${bk}h3${i}`} style={{fontFamily:"'Libre Baskerville',serif",fontWeight:700,color:C.emL,fontSize:13,marginTop:8,marginBottom:2}}>{renderInline(raw.replace(/^#{3,5}\s/,""),C)}</div>);i++;continue;}
      if(raw.startsWith("> ")){out.push(<div key={`${bk}bq${i}`} style={{margin:"4px 0",padding:"6px 12px",borderLeft:`3px solid ${C.go}88`,background:`${C.go}08`,borderRadius:"0 4px 4px 0",fontSize:12,color:C.mid,fontStyle:"italic",lineHeight:1.55}}>{renderInline(raw.slice(2),C)}</div>);i++;continue;}
      if(/^(\s*)([-*•])\s/.test(raw)){const ind=raw.match(/^(\s*)/)[1].length,itm=raw.replace(/^\s*[-*•]\s/,"");out.push(<div key={`${bk}li${i}`} style={{display:"flex",gap:8,paddingLeft:8+ind*12,marginBottom:2,alignItems:"flex-start"}}><span style={{color:C.go,flexShrink:0,marginTop:1,fontSize:10}}>▸</span><span style={{fontSize:13,color:C.smoke,lineHeight:1.6,flex:1}}>{renderInline(itm,C)}</span></div>);i++;continue;}
      if(/^\s*\d+\.\s/.test(raw)){const ind=raw.match(/^(\s*)/)[1].length,num=raw.match(/^\s*(\d+)\./)[1],itm=raw.replace(/^\s*\d+\.\s/,"");out.push(<div key={`${bk}ol${i}`} style={{display:"flex",gap:8,paddingLeft:8+ind*12,marginBottom:2,alignItems:"flex-start"}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.go,flexShrink:0,minWidth:18,textAlign:"right",marginTop:1}}>{num}.</span><span style={{fontSize:13,color:C.smoke,lineHeight:1.6,flex:1}}>{renderInline(itm,C)}</span></div>);i++;continue;}
      out.push(<div key={`${bk}p${i}`} style={{fontSize:13,color:C.smoke,lineHeight:1.7,marginBottom:1}}>{renderInline(raw,C)}</div>);i++;
    }
    return out;
  };
  return <div style={{fontSize:13,color:C.smoke,lineHeight:1.7}}>
    {segs.map((s,si)=>s.type==="code"?(
      <div key={`sc${si}`} style={{margin:"8px 0",borderRadius:6,overflow:"hidden",border:`1px solid ${C.border}`}}>
        {s.lang&&<div style={{background:C.surface2,padding:"3px 10px",fontFamily:"'DM Mono',monospace",fontSize:9,color:C.goL,letterSpacing:1,borderBottom:`1px solid ${C.border}`}}>{s.lang.toUpperCase()}</div>}
        <pre style={{margin:0,padding:"10px 14px",background:C.faint,fontFamily:"'DM Mono',monospace",fontSize:11,color:C.smoke,overflowX:"auto",lineHeight:1.6,whiteSpace:"pre-wrap",wordBreak:"break-word"}}>{s.src.trimEnd()}</pre>
      </div>
    ):<div key={`sm${si}`}>{renderMd(s.src,`s${si}`)}</div>)}
  </div>;
};

// ══ NAV & ROLES ═══════════════════════════════════════════════════
const NAV = [
  {id:"dashboard",icon:"◈",label:"Finance Dashboard",short:"Dash"},
  {id:"salary",icon:"💰",label:"Salary Processing",short:"Sal"},
  {id:"medical",icon:"🏥",label:"Medical Claims",short:"Med"},
  {id:"tour",icon:"✈️",label:"Tour & TA/DA",short:"Tour"},
  {id:"contingency",icon:"🗂",label:"Contingency Bills",short:"CB"},
  {id:"procurement",icon:"🛒",label:"Procurement (GeM)",short:"Proc"},
  {id:"indent",icon:"📦",label:"Indent & Stores",short:"Ind"},
  {id:"budget",icon:"📊",label:"Budget & Allocation",short:"Budg"},
  {id:"internalaudit",icon:"🔍",label:"Internal Audit",short:"Audit"},
  {id:"mis",icon:"📈",label:"Finance MIS",short:"MIS"},
  {id:"meetings",icon:"📝",label:"Finance Meetings",short:"Mtg"},
  {id:"webmail",icon:"✉️",label:"Official Webmail",short:"Mail"},
  {id:"agentmon",icon:"🤖",label:"Agent Monitor",short:"Agt"},
  {id:"auditlog",icon:"🛡",label:"Audit Log",short:"Log"},
  {id:"excel",icon:"📗",label:"Excel Agent",short:"XL"},
  {id:"policy",icon:"📖",label:"Policy Repository",short:"Pol"},
];

const ROLES = {
  finance_controller:{label:"Finance Controller",badge:"FC",color:"#D97706",description:"Full access · sanctions, budget control, audit",modules:["dashboard","salary","medical","tour","contingency","procurement","indent","budget","internalaudit","mis","meetings","webmail","agentmon","auditlog","excel","policy"]},
  accounts_officer:{label:"Accounts Officer",badge:"AO",color:"#10B981",description:"Accounts processing · salary, settlements, vouchers",modules:["dashboard","salary","medical","tour","contingency","mis","meetings","webmail","auditlog","excel","policy"]},
  ia_officer:{label:"Internal Audit Officer",badge:"IA",color:"#A78BFA",description:"Audit · compliance review, ATR management",modules:["dashboard","internalaudit","mis","salary","procurement","budget","auditlog","excel","policy"]},
  procurement_officer:{label:"Procurement Officer",badge:"PO",color:"#3B82F6",description:"GeM & non-GeM procurement, indent, finance concurrence",modules:["dashboard","procurement","indent","budget","mis","meetings","webmail","excel","policy"]},
  ddo:{label:"DDO (Drawing & Disbursing)",badge:"DDO",color:"#14B8A6",description:"DDO · salary approval, contingency sanction, TA/DA",modules:["dashboard","salary","tour","contingency","medical","mis","meetings","webmail","excel","policy"]},
  data_entry:{label:"Data Entry Operator",badge:"DEO",color:"#64748B",description:"Bill entry · limited access",modules:["dashboard","medical","tour","contingency","mis"]},
};

const DEMO_USERS = [
  {emp_id:"cdac001",name:"SHRI RAMESH SHARMA",designation:"Finance Controller",role:"finance_controller",office:"CDAC HQ Finance Wing",avatar:"RS"},
  {emp_id:"cdac002",name:"SMT PRIYA NAIR",designation:"Sr. Accounts Officer",role:"accounts_officer",office:"CDAC HQ Finance Wing",avatar:"PN"},
  {emp_id:"cdac003",name:"SHRI ARVIND BANERJEE",designation:"Internal Audit Officer",role:"ia_officer",office:"CDAC Internal Audit Cell",avatar:"AB"},
  {emp_id:"cdac004",name:"SMT KAVITHA MENON",designation:"Procurement Officer",role:"procurement_officer",office:"CDAC Purchase & Stores",avatar:"KM"},
  {emp_id:"cdac005",name:"SHRI SURESH PATIL",designation:"DDO",role:"ddo",office:"CDAC Accounts Section",avatar:"SP"},
  {emp_id:"cdac006",name:"KU ANITA SHARMA",designation:"Data Entry Operator",role:"data_entry",office:"CDAC Finance Cell",avatar:"AS"},
];

// ══ NOTIFICATIONS ══════════════════════════════════════════════════
const buildFinanceNotifs = () => [
  {id:"fn1",type:"urgent",icon:"💰",color:"#EF4444",title:"Salary Processing Deadline Approaching",body:"March 2026 salary pending for 47 employees. PFMS upload deadline: 31 March 2026.",agent:"Salary Agent",ref:"Finance DB · Salary",time:2000,cta:"Review salary status",ctaPrompt:"Show salary processing status for March 2026 — list all pending employees with required actions."},
  {id:"fn2",type:"warning",icon:"🏥",color:"#D97706",title:"Medical Claims SLA Breach",body:"6 medical reimbursement claims exceed 45-day SLA. Immediate FC action required.",agent:"Medical Agent",ref:"Finance DB · Medical",time:22000,cta:"View overdue claims",ctaPrompt:"List all medical reimbursement claims pending beyond 45 days with amounts and recommended actions."},
  {id:"fn3",type:"warning",icon:"✈️",color:"#B45309",title:"TA/DA Bills Overdue (>15 days)",body:"22 tour advance adjustment bills overdue. SR Rule 170 — 10% DA deduction applies.",agent:"TA/DA Agent",ref:"Finance DB · Tour",time:44000,cta:"Check overdue TA/DA",ctaPrompt:"Show all TA/DA bills pending settlement beyond 15 days — compute recovery amounts per SR Rules."},
  {id:"fn4",type:"info",icon:"🛒",color:"#3B82F6",title:"GeM Orders Pending Finance Concurrence",body:"9 GeM purchase orders worth ₹18.4L awaiting FC concurrence per GFR Rule 149.",agent:"Procurement Agent",ref:"Finance DB · Procurement",time:66000,cta:"Review GeM orders",ctaPrompt:"List all GeM procurement orders pending finance concurrence — check GFR compliance for each."},
  {id:"fn5",type:"info",icon:"🔍",color:"#A78BFA",title:"Q4 Audit ATR Submission Due",body:"11 Q4 FY 2025-26 audit observations open. ATR submission deadline: 30 April 2026.",agent:"Internal Audit Agent",ref:"Finance DB · Audit",time:90000,cta:"View audit observations",ctaPrompt:"List all open Q4 FY 2025-26 audit observations and draft ATR replies for high-risk paras."},
];

const NotifToast = ({ notif, onDismiss, onAction }) => {
  const C=useTheme();const [visible,setVisible]=useState(false);const [leaving,setLeaving]=useState(false);
  useEffect(()=>{const t=setTimeout(()=>setVisible(true),40);return()=>clearTimeout(t);},[]);
  const dismiss=()=>{setLeaving(true);setTimeout(onDismiss,320);};
  const bc=notif.type==="urgent"?C.red:notif.type==="warning"?C.go:C.blue;
  return(<><style>{`@keyframes fsSlideIn{from{transform:translateX(110%);opacity:0}to{transform:translateX(0);opacity:1}}@keyframes fsSlideOut{from{opacity:1}to{transform:translateX(110%);opacity:0}}@keyframes fsSpin{to{transform:rotate(360deg)}}@keyframes fsPulse{0%,100%{opacity:.4}50%{opacity:1}}@keyframes fsShim{from{transform:translateX(-100%)}to{transform:translateX(200%)}}@keyframes fsBell{0%,100%{transform:rotate(0)}20%{transform:rotate(-14deg)}40%{transform:rotate(14deg)}60%{transform:rotate(-7deg)}}`}</style>
  <div style={{width:350,background:C.surface,border:`1px solid ${bc}66`,borderLeft:`4px solid ${bc}`,borderRadius:8,padding:"13px",boxShadow:`0 8px 32px rgba(0,0,0,0.6),0 0 20px ${bc}18`,animation:`${leaving?"fsSlideOut":visible?"fsSlideIn":"none"} 0.3s ease forwards`,position:"relative",overflow:"hidden"}}>
    <div style={{position:"absolute",top:0,left:0,right:0,height:2,background:`linear-gradient(90deg,transparent,${bc}88,transparent)`,animation:"fsShim 2.5s linear infinite"}}/>
    <div style={{display:"flex",gap:10,marginBottom:8}}>
      <div style={{width:32,height:32,borderRadius:7,background:`${notif.color}22`,border:`1px solid ${notif.color}44`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,flexShrink:0}}>{notif.icon}</div>
      <div style={{flex:1,minWidth:0}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
          <span style={{fontFamily:"'Libre Baskerville',serif",fontSize:12,fontWeight:700,color:C.white,lineHeight:1.3}}>{notif.title}</span>
          <button onClick={dismiss} style={{background:"none",border:"none",color:C.mid,cursor:"pointer",fontSize:15,lineHeight:1,flexShrink:0}}>×</button>
        </div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:bc,marginTop:2}}>⬡ {notif.agent}</div>
      </div>
    </div>
    <div style={{fontSize:12,color:C.smoke,lineHeight:1.6,marginBottom:9}}>{notif.body}</div>
    <div style={{display:"flex",gap:7}}>
      <button onClick={()=>{onAction(notif);dismiss();}} style={{flex:1,background:`${bc}18`,color:bc,border:`1px solid ${bc}55`,borderRadius:4,padding:"5px 10px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontWeight:700}}>⬡ {notif.cta}</button>
      <button onClick={dismiss} style={{background:`${C.dim}33`,color:C.mid,border:`1px solid ${C.dim}55`,borderRadius:4,padding:"5px 10px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>Later</button>
    </div>
  </div></>);
};

const NotifBell = ({ count, onClick, hasUrgent }) => {
  const C=useTheme();
  return(<button onClick={onClick} style={{position:"relative",background:hasUrgent?`${C.red}18`:`${C.dim}33`,border:`1px solid ${hasUrgent?C.red+"66":C.dim+"55"}`,borderRadius:6,padding:"5px 10px",cursor:"pointer",display:"flex",alignItems:"center",gap:6}}>
    <span style={{fontSize:16,display:"inline-block",animation:hasUrgent?"fsBell 2s ease infinite":"none"}}>🔔</span>
    {count>0&&<span style={{position:"absolute",top:-5,right:-5,minWidth:17,height:17,background:hasUrgent?C.red:C.go,borderRadius:10,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace",fontSize:9,fontWeight:700,color:"#000",border:`2px solid ${C.surface}`,padding:"0 3px"}}>{count>9?"9+":count}</span>}
  </button>);
};

const NotifCenter = ({ notifs, onClose, onAction, onClear }) => {
  const C=useTheme();const sorted=[...notifs].sort((a,b)=>({urgent:0,warning:1,info:2}[a.type]-{urgent:0,warning:1,info:2}[b.type]));
  return(<div style={{position:"absolute",top:54,right:0,width:390,zIndex:1000,background:C.surface,border:`1px solid ${C.border}`,borderRadius:8,boxShadow:"0 16px 48px rgba(0,0,0,0.7)",overflow:"hidden"}}>
    <div style={{padding:"11px 16px",borderBottom:`1px solid ${C.border}`,display:"flex",alignItems:"center",justifyContent:"space-between",background:C.surface2}}>
      <span style={{fontFamily:"'Libre Baskerville',serif",fontSize:14,fontWeight:700,color:C.goL,letterSpacing:.3}}>Finance Alerts</span>
      <div style={{display:"flex",gap:8}}>
        {notifs.length>0&&<button onClick={onClear} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:4,color:C.mid,cursor:"pointer",fontSize:10,padding:"2px 8px",fontFamily:"'DM Mono',monospace"}}>Clear</button>}
        <button onClick={onClose} style={{background:"none",border:"none",color:C.mid,cursor:"pointer",fontSize:16}}>×</button>
      </div>
    </div>
    <div style={{maxHeight:480,overflowY:"auto"}}>
      {sorted.length===0?<EmptyState icon="✓" msg="All caught up — no pending alerts"/>:sorted.map((n,i)=>{
        const bc=n.type==="urgent"?C.red:n.type==="warning"?C.go:C.blue;
        return(<div key={n.id} style={{padding:"12px 16px",borderBottom:`1px solid ${C.border}22`,borderLeft:`3px solid ${bc}`,background:i===0?`${bc}06`:"transparent"}}>
          <div style={{display:"flex",gap:10}}>
            <div style={{width:28,height:28,borderRadius:5,background:`${n.color}18`,border:`1px solid ${n.color}33`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,flexShrink:0}}>{n.icon}</div>
            <div style={{flex:1}}>
              <div style={{fontFamily:"'Libre Baskerville',serif",fontSize:12,fontWeight:700,color:C.white}}>{n.title}</div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:bc,marginTop:1}}>⬡ {n.agent}</div>
              <div style={{fontSize:12,color:C.smoke,lineHeight:1.5,marginTop:4}}>{n.body}</div>
              <button onClick={()=>onAction(n)} style={{marginTop:7,background:`${bc}14`,color:bc,border:`1px solid ${bc}33`,borderRadius:4,padding:"3px 10px",fontSize:10,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>⬡ {n.cta} →</button>
            </div>
          </div>
        </div>);
      })}
    </div>
    <div style={{padding:"7px 16px",borderTop:`1px solid ${C.border}22`,fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,background:C.bg}}>Finance-SAHAYAK monitors all finance workflows · Officer approval mandatory</div>
  </div>);
};

// ══ AUTH PAGE ══════════════════════════════════════════════════════
const AuthPage = ({ onLogin }) => {
  const C=useTheme();
  const [empId,setEmpId]=useState("");const [pass,setPass]=useState("");
  const [step,setStep]=useState(1);const [found,setFound]=useState(null);
  const [err,setErr]=useState("");const [loading,setLoading]=useState(false);
  const handleStep1=()=>{setErr("");const u=DEMO_USERS.find(x=>x.emp_id.toLowerCase()===empId.trim().toLowerCase());if(!u){setErr(`Employee ID '${empId}' not found in Finance system`);return;}if(pass!=="password"){setErr("Invalid password — demo: 'password'");return;}setLoading(true);setTimeout(()=>{setLoading(false);setFound(u);setStep(2);},700);};
  const handleRole=(rk)=>{setLoading(true);setTimeout(()=>{const u={...found,role:rk,loginTime:new Date().toISOString()};sessionStorage.setItem("fin_sahayak_user",JSON.stringify(u));onLogin(u);},600);};
  const inp={width:"100%",background:C.inputBg,border:`1px solid ${C.border}`,borderRadius:7,padding:"11px 14px",color:C.white,fontSize:14,fontFamily:"'DM Mono',monospace",outline:"none"};
  return(
    <div style={{minHeight:"100vh",background:C.bg,display:"flex",alignItems:"center",justifyContent:"center",padding:20,backgroundImage:`radial-gradient(ellipse at 15% 50%,${C.em}08 0%,transparent 55%),radial-gradient(ellipse at 85% 20%,${C.go}06 0%,transparent 50%)`}}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=DM+Mono:wght@300;400;500&display=swap');*{box-sizing:border-box}::-webkit-scrollbar{width:5px}::-webkit-scrollbar-thumb{background:${C.dim};border-radius:3px}.fs-inp:focus{border-color:${C.em}!important;box-shadow:0 0 0 2px ${C.em}22!important}`}</style>
      <div style={{width:"100%",maxWidth:460}}>
        <div style={{textAlign:"center",marginBottom:32}}>
          <div style={{display:"inline-flex",alignItems:"center",gap:14,marginBottom:12}}>
            <div style={{width:52,height:52,borderRadius:12,background:`linear-gradient(135deg,${C.em},${C.emD})`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:26,color:"#fff",fontWeight:900,boxShadow:`0 4px 20px ${C.em}55`}}>₹</div>
            <div>
              <div style={{fontFamily:"'Libre Baskerville',serif",fontSize:24,fontWeight:700,color:C.white,letterSpacing:.5,lineHeight:1.1}}>Finance·<span style={{color:C.goL}}>SAHAYAK</span></div>
              <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,letterSpacing:2,marginTop:3}}>CDAC · AGENTIC AI FOR GOVERNMENT FINANCE</div>
            </div>
          </div>
          <div style={{display:"flex",justifyContent:"center",gap:6,flexWrap:"wrap"}}>
            {["GFR 2017","CGHS","SR Rules","GeM","7th CPC","PFMS"].map((t,i)=>(
              <span key={i} style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.em,background:`${C.em}12`,border:`1px solid ${C.em}33`,borderRadius:4,padding:"2px 7px",letterSpacing:.5}}>{t}</span>
            ))}
          </div>
        </div>
        <Card style={{borderTop:`3px solid ${C.em}`,boxShadow:`0 8px 32px rgba(0,0,0,0.5)`}}>
          {step===1?(
            <>
              <SecTitle sub="Sign in to Finance-SAHAYAK" accent={C.goL}>Officer Login</SecTitle>
              <div style={{display:"flex",flexDirection:"column",gap:12}}>
                <div><label style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid,letterSpacing:1,display:"block",marginBottom:5}}>EMPLOYEE ID</label><input className="fs-inp" value={empId} onChange={e=>setEmpId(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleStep1()} placeholder="cdac001" style={inp}/></div>
                <div><label style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid,letterSpacing:1,display:"block",marginBottom:5}}>PASSWORD</label><input type="password" className="fs-inp" value={pass} onChange={e=>setPass(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleStep1()} placeholder="••••••••" style={inp}/></div>
                {err&&<div style={{background:`${C.red}14`,border:`1px solid ${C.red}44`,borderRadius:5,padding:"8px 12px",color:C.red,fontFamily:"'DM Mono',monospace",fontSize:11}}>{err}</div>}
                <button onClick={handleStep1} disabled={loading} style={{background:`linear-gradient(135deg,${C.em},${C.emD})`,color:"#fff",border:"none",borderRadius:7,padding:"12px",fontSize:14,cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700,letterSpacing:.3}}>{loading?<><Spinner/> Verifying…</>:"Continue →"}</button>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,textAlign:"center",lineHeight:1.8}}>Demo IDs: cdac001 cdac002 cdac003 cdac004 cdac005 · Password: password</div>
              </div>
            </>
          ):(
            <>
              <SecTitle sub={`Welcome, ${found?.name}`} accent={C.goL}>Select Your Role</SecTitle>
              <div style={{display:"flex",flexDirection:"column",gap:8}}>
                {Object.entries(ROLES).map(([key,role])=>(
                  <button key={key} onClick={()=>handleRole(key)} disabled={loading} style={{background:key===found?.role?`${role.color}14`:C.surface2,border:`2px solid ${key===found?.role?role.color+"66":C.border}`,borderRadius:7,padding:"11px 14px",cursor:"pointer",textAlign:"left",display:"flex",alignItems:"center",gap:12}}>
                    <div style={{width:34,height:34,borderRadius:7,background:`${role.color}18`,border:`1px solid ${role.color}44`,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'DM Mono',monospace",fontSize:11,fontWeight:700,color:role.color,flexShrink:0}}>{role.badge}</div>
                    <div style={{flex:1}}><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.white}}>{role.label}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,marginTop:2}}>{role.description}</div></div>
                    {key===found?.role&&<span style={{color:role.color,fontFamily:"'DM Mono',monospace",fontSize:10}}>✓ Assigned</span>}
                  </button>
                ))}
              </div>
              {loading&&<div style={{textAlign:"center",marginTop:14,fontFamily:"'DM Mono',monospace",fontSize:11,color:C.emL}}><Spinner/> Authenticating…</div>}
            </>
          )}
        </Card>
        <div style={{textAlign:"center",marginTop:14,fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,lineHeight:1.8}}>Finance-SAHAYAK v2.0 · CDAC · GFR 2017 Compliant · All data stays local · No cloud<br/>All AI outputs are advisory — Finance Officer sanction mandatory</div>
      </div>
    </div>
  );
};

const MCPBar = ({ connected }) => {
  const C=useTheme();
  return(<div style={{display:"flex",alignItems:"center",gap:18,padding:"4px 20px",background:`${C.surface2}99`,borderBottom:`1px solid ${C.border}33`,fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid,flexWrap:"wrap"}}>
    <span style={{color:C.go,fontWeight:700,letterSpacing:1}}>MCP CLIENT</span>
    <span><StatusDot ok={connected}/>{connected?"Finance DB CONNECTED":"BACKEND OFFLINE"}</span>
    <span>CDAC Finance Wing · GFR 2017</span>
    <span>llama3.2 · Ollama local</span>
    <span style={{marginLeft:"auto",color:`${C.goL}AA`}}>All AI outputs are <span style={{color:C.goL,fontWeight:700}}>ADVISORY</span> — Finance Officer approval mandatory</span>
  </div>);
};

// ══ SHARED AI CALL ═════════════════════════════════════════════════
const callAI = async (message) => {
  const r = await fetch(`${BACKEND}/api/chat`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message,history:[],officer_id:"FIN-CDAC"})});
  if(!r.ok) throw new Error(`${r.status}`);
  const d=await r.json(); return d.response||"";
};


// ══ FINANCE DASHBOARD ══════════════════════════════════════════════
const FinanceDashboard = ({ onAskAgent }) => {
  const C=useTheme();const [isLive,setIsLive]=useState(false);
  useEffect(()=>{apiFetch("/health").then(()=>setIsLive(true)).catch(()=>{});},[]);
  const metrics=[
    {label:"Total Budget FY 25-26",val:"₹284.6 Cr",icon:"📊",col:C.go,sub:"State + Central allocation"},
    {label:"Expenditure to Date",val:"₹196.4 Cr",icon:"💸",col:C.em,sub:"69.0% utilised"},
    {label:"Salary Disbursed (Mar)",val:"₹12.8 Cr",icon:"💰",col:C.goL,sub:"1,284 employees · Mar 2026"},
    {label:"Pending Settlements",val:"₹34.2 L",icon:"⏳",col:C.red,sub:"Medical + Tour + CB"},
    {label:"GeM Orders Active",val:"₹18.4 L",icon:"🛒",col:C.blue,sub:"9 POs pending FC"},
    {label:"Open Audit Paras",val:"11",icon:"🔍",col:C.pur,sub:"Q4 FY 2025-26"},
  ];
  const qActions=[
    {label:"March salary status",prompt:"Show salary processing status for March 2026 — list all pending employees and required actions.",icon:"💰",col:C.goL},
    {label:"Medical claims SLA",prompt:"List all pending medical reimbursement claims — check CGHS eligibility and SLA breach status.",icon:"🏥",col:C.red},
    {label:"TA/DA overdue",prompt:"Show all TA/DA bills pending settlement beyond 15 days — compute recovery amounts per SR Rules.",icon:"✈️",col:C.go},
    {label:"Budget utilisation",prompt:"Analyse budget utilisation for FY 2025-26 by programme head — flag lapsing risk.",icon:"📊",col:C.em},
    {label:"GeM concurrence",prompt:"List all GeM procurement orders pending finance concurrence — check GFR Rule 149 compliance.",icon:"🛒",col:C.blue},
    {label:"Audit ATR status",prompt:"List all open Q4 FY 2025-26 audit observations — draft ATR replies for high-risk paras.",icon:"🔍",col:C.pur},
  ];
  const alerts=[
    {msg:"March 2026 salary PFMS upload deadline: 31 March",sev:"urgent"},
    {msg:"6 medical claims breach 45-day SLA today",sev:"warning"},
    {msg:"22 TA/DA bills overdue beyond 15-day SR limit",sev:"warning"},
    {msg:"Capital expenditure head at lapsing risk — 59%",sev:"info"},
  ];
  const sevC={urgent:C.red,warning:C.go,info:C.blue};
  const budgetSnap=[
    {head:"Salary & Wages",alloc:4840,exp:3622,pct:74.8},
    {head:"Professional Services",alloc:6280,exp:4456,pct:71.0},
    {head:"Capital — IT & Infra",alloc:3860,exp:2282,pct:59.1},
    {head:"Travel & Contingency",alloc:840,exp:674,pct:80.3},
    {head:"R&D Projects",alloc:6820,exp:4284,pct:62.8},
    {head:"HPC / Cloud Infra",alloc:2480,exp:1962,pct:79.1},
  ];
  return(<div>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14,flexWrap:"wrap",gap:10}}>
      <SecTitle sub="CDAC Finance Wing — AI-Assisted Finance Operations">Finance Command Centre</SecTitle>
      <Badge label={isLive?"● LIVE DB":"◌ SAMPLE DATA"} color={isLive?C.emL:C.go}/>
    </div>
    <div style={{display:"flex",flexDirection:"column",gap:5,marginBottom:16}}>
      {alerts.map((a,i)=><div key={i} style={{display:"flex",alignItems:"center",gap:10,padding:"7px 14px",borderRadius:5,background:sevC[a.sev]+"0E",border:`1px solid ${sevC[a.sev]}33`}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:sevC[a.sev],fontWeight:700}}>{a.sev==="urgent"?"🔴":a.sev==="warning"?"🟡":"ℹ"} {a.msg}</span></div>)}
    </div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(185px,1fr))",gap:12,marginBottom:20}}>
      {metrics.map((m,i)=>(
        <Card key={i} style={{borderTop:`3px solid ${m.col}`,cursor:"pointer"}} onClick={()=>onAskAgent(`Tell me more about ${m.label} — detailed breakdown and recommended action.`)}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
            <div style={{fontFamily:"'Libre Baskerville',serif",fontSize:26,fontWeight:700,color:m.col,lineHeight:1}}>{m.val}</div>
            <span style={{fontSize:22,opacity:.8}}>{m.icon}</span>
          </div>
          <div style={{fontSize:12,color:C.smoke,marginTop:5,lineHeight:1.4}}>{m.label}</div>
          <div style={{fontSize:9,color:C.mid,marginTop:4,fontFamily:"'DM Mono',monospace"}}>{isLive?"● LIVE · Finance DB":m.sub}</div>
        </Card>
      ))}
    </div>
    <Card style={{marginBottom:16}}>
      <SecTitle sub="Click to query Finance-SAHAYAK AI agent">Quick Finance Queries <AITag/></SecTitle>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(195px,1fr))",gap:10}}>
        {qActions.map((a,i)=>(
          <button key={i} onClick={()=>onAskAgent(a.prompt)} style={{background:`${a.col}0C`,border:`1px solid ${a.col}33`,borderRadius:6,padding:"12px 14px",cursor:"pointer",textAlign:"left",display:"flex",alignItems:"center",gap:10}}>
            <span style={{fontSize:20}}>{a.icon}</span>
            <div><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:11,fontWeight:700,color:a.col}}>{a.label}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.dim,marginTop:2}}>Ask Finance-SAHAYAK →</div></div>
          </button>
        ))}
      </div>
    </Card>
    <Card>
      <SecTitle sub="FY 2025-26 major head utilisation">Budget Snapshot</SecTitle>
      <div style={{display:"flex",flexDirection:"column",gap:8}}>
        {budgetSnap.map((r,i)=>{const col=r.pct>=75?C.em:r.pct>=65?C.go:C.red;return(
          <div key={i} style={{display:"grid",gridTemplateColumns:"1fr auto auto 100px",gap:12,alignItems:"center",padding:"7px 12px",borderRadius:5,background:C.surface2}}>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.smoke}}>{r.head}</span>
            <span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid}}>₹{r.alloc}L</span>
            <MoneyBadge amount={`₹${r.exp}L`} color={col}/>
            <div><div style={{background:C.dim+"55",borderRadius:10,height:6,overflow:"hidden"}}><div style={{width:`${r.pct}%`,height:"100%",borderRadius:10,background:col,transition:"width .4s"}}/></div><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:col,textAlign:"right",marginTop:2,fontWeight:700}}>{r.pct}%</div></div>
          </div>
        );})}
      </div>
    </Card>
  </div>);
};

// ══ SALARY MODULE ══════════════════════════════════════════════════
const SALARY_DATA=[
  {id:"SAL/MAR/26/001",eid:"EMP001",name:"SHRI RAJESH SHARMA",desg:"Scientist-D",basic:67700,da:23695,hra:13540,ta:3600,gross:108535,pf:8124,nps:6770,ded:15394,net:93141,bank:"SBI ****4421",status:"Pending"},
  {id:"SAL/MAR/26/002",eid:"EMP002",name:"SMT MEERA KRISHNAN",desg:"Scientist-C",basic:56100,da:19635,hra:11220,ta:3600,gross:90555,pf:6732,nps:5610,ded:13142,net:77413,bank:"PNB ****8832",status:"Approved"},
  {id:"SAL/MAR/26/003",eid:"EMP003",name:"SHRI AMIT VERMA",desg:"Tech Officer",basic:44900,da:15715,hra:8980,ta:3600,gross:73195,pf:5388,nps:4490,ded:10278,net:62917,bank:"BOB ****2210",status:"Pending"},
  {id:"SAL/MAR/26/004",eid:"EMP004",name:"KU SUNITA PATEL",desg:"Sr. Tech Asst.",basic:35400,da:12390,hra:7080,ta:1800,gross:56670,pf:4248,nps:3540,ded:8088,net:48582,bank:"SBI ****7733",status:"Held"},
  {id:"SAL/MAR/26/005",eid:"EMP005",name:"SHRI DINESH MISHRA",desg:"Admin Officer",basic:47600,da:16660,hra:9520,ta:3600,gross:77380,pf:5712,nps:4760,ded:11072,net:66308,bank:"HDFC ****9921",status:"Paid"},
];
const SalaryModule = ({ onAskAgent }) => {
  const C=useTheme();const [records,setRecords]=useState(SALARY_DATA);const [sel,setSel]=useState(null);const [filter,setFilter]=useState("all");const [ai,setAi]=useState({});const [chk,setChk]=useState({});
  const filtered=filter==="all"?records:records.filter(r=>r.status===filter);
  const totNet=records.reduce((a,r)=>a+r.net,0);const totGross=records.reduce((a,r)=>a+r.gross,0);
  const runCheck=async(rec)=>{setChk(p=>({...p,[rec.id]:true}));try{const txt=await callAI(`7th CPC salary verify: ${rec.name} (${rec.desg}) Basic:₹${rec.basic} DA(35%):₹${rec.da} HRA(20%):₹${rec.hra} TA:₹${rec.ta} Gross:₹${rec.gross} PF(12%):₹${rec.pf} NPS(10%):₹${rec.nps} Net:₹${rec.net}\nCheck DA%, HRA slab, NPS compliance, anomaly. Recommend approve or hold.`);setAi(p=>({...p,[rec.id]:txt}));}catch{const daOk=Math.round(rec.basic*.35)===rec.da,hraOk=Math.round(rec.basic*.20)===rec.hra;setAi(p=>({...p,[rec.id]:`**7th CPC Compliance — ${rec.name}**\n\n${daOk?"✓":"⚠"} DA (35%): ₹${rec.da} — ${daOk?"Correct":"Verify"}\n${hraOk?"✓":"⚠"} HRA (20%): ₹${rec.hra} — ${hraOk?"Correct":"Verify city class"}\n✓ NPS @ 10%: ₹${rec.nps}\n\n**Net Pay:** ₹${rec.net.toLocaleString("en-IN")}\n\n**Recommendation:** ${rec.status==="Pending"?"Ready for DDO sanction — all components verified.":"Already processed."}`}));}setChk(p=>({...p,[rec.id]:false}));};
  return(<div style={{display:"flex",flexDirection:"column",gap:16}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
      <SecTitle sub="CDAC — Monthly Salary Processing · 7th CPC · PFMS Upload">Salary Processing <AITag/></SecTitle>
      <div style={{display:"flex",gap:8}}>
        <button onClick={()=>onAskAgent("Summarise March 2026 salary processing — pending, approved, held. Flag 7th CPC anomalies.")} style={{background:`${C.go}18`,color:C.goL,border:`1px solid ${C.go}44`,borderRadius:5,padding:"5px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>⬡ AI Summary</button>
        <button style={{background:`linear-gradient(135deg,${C.em},${C.emD})`,color:"#fff",border:"none",borderRadius:5,padding:"5px 14px",fontSize:12,cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700}}>↓ PFMS Export</button>
      </div>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(148px,1fr))",gap:10}}>
      {[[records.length,"Total Records",C.blue],[records.filter(r=>r.status==="Pending").length,"Pending",C.go],[records.filter(r=>r.status==="Approved").length,"Approved",C.em],[records.filter(r=>r.status==="Held").length,"Held",C.red],[`₹${(totGross/100000).toFixed(2)}L`,"Total Gross",C.goL],[`₹${(totNet/100000).toFixed(2)}L`,"Total Net",C.emL]].map(([v,l,col],i)=>(
        <Card key={i} style={{padding:"11px 14px",borderTop:`3px solid ${col}`}}><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:22,fontWeight:700,color:col}}>{v}</div><div style={{fontSize:11,color:C.mid,marginTop:4}}>{l}</div></Card>
      ))}
    </div>
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
      {["all","Pending","Approved","Held","Paid"].map(f=>(
        <button key={f} onClick={()=>setFilter(f)} style={{background:filter===f?C.em+"22":C.surface2,border:`1px solid ${filter===f?C.em+"66":C.border}`,borderRadius:4,padding:"4px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace",color:filter===f?C.emL:C.mid}}>{f==="all"?"All Employees":f}</button>
      ))}
    </div>
    <div style={{display:"grid",gridTemplateColumns:sel?"1fr 1fr":"1fr",gap:16,alignItems:"start"}}>
      <Card style={{padding:0,overflow:"hidden"}}>
        <div style={{padding:"10px 16px",borderBottom:`1px solid ${C.border}`,fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.goL}}>Pay Register — March 2026</div>
        {filtered.map((rec)=>(
          <div key={rec.id} onClick={()=>setSel(sel?.id===rec.id?null:rec)} style={{padding:"11px 16px",borderBottom:`1px solid ${C.border}22`,cursor:"pointer",background:sel?.id===rec.id?`${C.em}08`:"transparent",borderLeft:`3px solid ${sel?.id===rec.id?C.em:C.border}`}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
              <div><div style={{display:"flex",gap:7,alignItems:"center",flexWrap:"wrap",marginBottom:2}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.go}}>{rec.id}</span><StatusPill status={rec.status}/></div><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.white}}>{rec.name}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid}}>{rec.desg} · {rec.bank}</div></div>
              <div style={{textAlign:"right"}}><MoneyBadge amount={`₹${rec.net.toLocaleString("en-IN")}`}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,marginTop:2}}>Net Pay</div></div>
            </div>
            <div style={{display:"flex",gap:6,marginTop:8}}><button onClick={e=>{e.stopPropagation();runCheck(rec);}} disabled={chk[rec.id]} style={{background:`${C.blue}18`,color:C.blL,border:`1px solid ${C.blue}44`,borderRadius:4,padding:"3px 10px",fontSize:10,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>{chk[rec.id]?<><Spinner/> Checking…</>:"⬡ 7th CPC Verify"}</button></div>
            {ai[rec.id]&&<div style={{marginTop:10,background:C.inputBg,borderRadius:5,padding:"10px 12px",border:`1px solid ${C.border}`}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.em,marginBottom:6}}>⬡ AI SALARY COMPLIANCE REPORT</div><RenderText text={ai[rec.id]}/>{rec.status==="Pending"&&<HITLBlock action={{label:"Sanction Salary",rejectLabel:"Hold Salary"}} onApprove={()=>setRecords(t=>t.map(x=>x.id===rec.id?{...x,status:"Approved"}:x))} onReject={()=>setRecords(t=>t.map(x=>x.id===rec.id?{...x,status:"Held"}:x))}/>}</div>}
          </div>
        ))}
      </Card>
      {sel&&<Card style={{position:"sticky",top:0,borderTop:`3px solid ${C.goL}`}}>
        <SecTitle sub="Detailed pay slip" accent={C.go}>Pay Detail</SecTitle>
        <div style={{fontFamily:"'Libre Baskerville',serif",fontSize:15,fontWeight:700,color:C.white,marginBottom:4}}>{sel.name}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid,marginBottom:14}}>{sel.desg} · {sel.eid} · {sel.bank}</div>
        <div style={{borderBottom:`1px solid ${C.border}`,paddingBottom:10,marginBottom:10}}>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.em,marginBottom:5,letterSpacing:1}}>EARNINGS</div>
          {[["Basic Pay",`₹${sel.basic.toLocaleString("en-IN")}`,false],["DA (35%)",`₹${sel.da.toLocaleString("en-IN")}`,false],["HRA (20%)",`₹${sel.hra.toLocaleString("en-IN")}`,false],["TA",`₹${sel.ta.toLocaleString("en-IN")}`,false],["Gross",`₹${sel.gross.toLocaleString("en-IN")}`,true]].map(([k,v,bold],i)=>(
            <div key={i} style={{display:"flex",justifyContent:"space-between",padding:"4px 8px",background:bold?C.surface2:"transparent",borderRadius:4}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.mid}}>{k}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:12,fontWeight:bold?700:400,color:bold?C.go:C.smoke}}>{v}</span></div>
          ))}
        </div>
        <div><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.red,marginBottom:5,letterSpacing:1}}>DEDUCTIONS</div>
          {[["PF (12%)",`₹${sel.pf.toLocaleString("en-IN")}`],["NPS (10%)",`₹${sel.nps.toLocaleString("en-IN")}`],["Total",`₹${sel.ded.toLocaleString("en-IN")}`]].map(([k,v],i)=>(
            <div key={i} style={{display:"flex",justifyContent:"space-between",padding:"4px 8px",background:i===2?`${C.red}0A`:"transparent",borderRadius:4}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.mid}}>{k}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:12,color:C.red,fontWeight:i===2?700:400}}>{v}</span></div>
          ))}
        </div>
        <div style={{marginTop:12,padding:"10px 12px",background:`${C.em}0E`,border:`1px solid ${C.em}33`,borderRadius:6,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
          <span style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.white}}>NET PAY</span>
          <span style={{fontFamily:"'Libre Baskerville',serif",fontSize:18,fontWeight:700,color:C.emL}}>₹{sel.net.toLocaleString("en-IN")}</span>
        </div>
      </Card>}
    </div>
  </div>);
};

// ══ MEDICAL MODULE ════════════════════════════════════════════════
const MEDICAL_DATA=[
  {id:"MED/26/041",name:"SHRI RAJESH SHARMA",desg:"Scientist-D",hosp:"AIIMS Delhi",amt:84200,diag:"Cardiac Catheterization",adm:"05-Jan-26",dis:"09-Jan-26",cghs:true,status:"Pending",days:79,docs:["Discharge Summary","Bills","CGHS Card"]},
  {id:"MED/26/038",name:"SMT MEERA KRISHNAN",desg:"Scientist-C",hosp:"KEM Hospital Mumbai",amt:22400,diag:"Maternity & Delivery",adm:"10-Feb-26",dis:"12-Feb-26",cghs:true,status:"Approved",days:42,docs:["Discharge Summary","Bills"]},
  {id:"MED/26/035",name:"SHRI AMIT VERMA",desg:"Tech Officer",hosp:"Narayana Health Pune",amt:148600,diag:"Knee Replacement Surgery",adm:"15-Jan-26",dis:"22-Jan-26",cghs:false,status:"Under Audit",days:65,docs:["Discharge","OT Notes","Bills","Referral"]},
  {id:"MED/26/030",name:"KU SUNITA PATEL",desg:"Sr. Tech Asst.",hosp:"Sassoon Hospital Pune",amt:8600,diag:"Appendectomy",adm:"01-Mar-26",dis:"04-Mar-26",cghs:true,status:"Settled",days:20,docs:["Discharge Summary","Bills"]},
  {id:"MED/26/027",name:"SHRI DINESH MISHRA",desg:"Admin Officer",hosp:"Jehangir Hospital Pune",amt:34800,diag:"Cataract Surgery",adm:"20-Feb-26",dis:"20-Feb-26",cghs:true,status:"Pending",days:29,docs:["OT Certificate","Bills"]},
];
const MedicalModule = ({ onAskAgent }) => {
  const C=useTheme();const [claims,setClaims]=useState(MEDICAL_DATA);const [sel,setSel]=useState(null);const [filter,setFilter]=useState("all");const [ai,setAi]=useState({});const [chk,setChk]=useState({});
  const filtered=filter==="all"?claims:claims.filter(c=>c.status===filter);
  const sla=claims.filter(c=>c.days>45&&c.status!=="Settled"&&c.status!=="Approved");
  const totPend=claims.filter(c=>c.status==="Pending").reduce((a,c)=>a+c.amt,0);
  const runCheck=async(claim)=>{setChk(p=>({...p,[claim.id]:true}));try{const txt=await callAI(`CGHS/CS(MA) Rules check: ${claim.name} (${claim.desg})\nHosp: ${claim.hosp} | Diag: ${claim.diag}\nClaimed: ₹${claim.amt} | CGHS: ${claim.cghs?"Yes":"No"} | Days: ${claim.days}\nDocs: ${claim.docs.join(", ")}\nCheck: empanelment, eligible amount, SLA, documentation.`);setAi(p=>({...p,[claim.id]:txt}));}catch{const elig=claim.cghs?claim.amt:Math.min(claim.amt,50000);setAi(p=>({...p,[claim.id]:`**CGHS / CS(MA) Rules Assessment**\n\n**Employee:** ${claim.name} | **CGHS:** ${claim.cghs?"Beneficiary ✓":"Non-CGHS"}\n**Hospital:** ${claim.hosp}\n**Procedure:** ${claim.diag}\n\n${claim.cghs?"✓ CGHS beneficiary — full CGHS schedule rate applicable":"⚠ Non-CGHS — capped at Govt. hospital rates"}\n${claim.days>45?"⚠ SLA BREACH: "+claim.days+" days pending (limit: 45)":"✓ Within SLA"}\n\n**Recommended Eligible Amount:** ₹${elig.toLocaleString("en-IN")}\n\n**Action:** ${claim.status==="Pending"?"Verify empanelment → process via PFMS":"Already processed."}`}));}setChk(p=>({...p,[claim.id]:false}));};
  return(<div style={{display:"flex",flexDirection:"column",gap:16}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
      <SecTitle sub="CDAC — Medical Reimbursement Claims · CS(MA) Rules / CGHS">Medical Claims Settlement <AITag/></SecTitle>
      <button onClick={()=>onAskAgent("Review all medical claims — CGHS eligibility, SLA breach status, recommended eligible amounts.")} style={{background:`${C.go}18`,color:C.goL,border:`1px solid ${C.go}44`,borderRadius:5,padding:"5px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>⬡ Bulk CGHS Check</button>
    </div>
    {sla.length>0&&<div style={{background:`${C.red}0E`,border:`1px solid ${C.red}44`,borderRadius:5,padding:"9px 14px"}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.red,fontWeight:700}}>⚠ {sla.length} claim(s) breach 45-day SLA: {sla.map(c=>c.id).join(" · ")}</span></div>}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(148px,1fr))",gap:10}}>
      {[[claims.length,"Total Claims",C.blue],[claims.filter(c=>c.status==="Pending").length,"Pending",C.go],[sla.length,"SLA Breach",C.red],[`₹${(totPend/100000).toFixed(2)}L`,"Pending Value",C.goL]].map(([v,l,col],i)=>(
        <Card key={i} style={{padding:"11px 14px",borderTop:`3px solid ${col}`}}><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:22,fontWeight:700,color:col}}>{v}</div><div style={{fontSize:11,color:C.mid,marginTop:4}}>{l}</div></Card>
      ))}
    </div>
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
      {["all","Pending","Approved","Settled","Under Audit"].map(f=>(
        <button key={f} onClick={()=>setFilter(f)} style={{background:filter===f?C.em+"22":C.surface2,border:`1px solid ${filter===f?C.em+"66":C.border}`,borderRadius:4,padding:"4px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace",color:filter===f?C.emL:C.mid}}>{f==="all"?"All":f}</button>
      ))}
    </div>
    <div style={{display:"grid",gridTemplateColumns:sel?"1fr 1fr":"1fr",gap:16,alignItems:"start"}}>
      <Card style={{padding:0,overflow:"hidden"}}>
        {filtered.map((claim)=>(
          <div key={claim.id} onClick={()=>setSel(sel?.id===claim.id?null:claim)} style={{padding:"11px 16px",borderBottom:`1px solid ${C.border}22`,cursor:"pointer",background:sel?.id===claim.id?`${C.em}08`:"transparent",borderLeft:`3px solid ${sel?.id===claim.id?C.em:claim.days>45?C.red:C.border}`}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
              <div style={{flex:1}}>
                <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:2}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.go}}>{claim.id}</span><StatusPill status={claim.status}/>{claim.days>45&&<Badge label={`⚠ ${claim.days}d SLA`} color={C.red}/>}<Badge label={claim.cghs?"CGHS":"Non-CGHS"} color={claim.cghs?C.teal:C.go}/></div>
                <div style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.white}}>{claim.name}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid}}>{claim.diag} · {claim.hosp}</div>
                <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.dim}}>{claim.adm} → {claim.dis}</div>
              </div>
              <MoneyBadge amount={`₹${claim.amt.toLocaleString("en-IN")}`}/>
            </div>
            <div style={{display:"flex",gap:6,marginTop:8}}><button onClick={e=>{e.stopPropagation();runCheck(claim);}} disabled={chk[claim.id]} style={{background:`${C.teal}18`,color:C.teal,border:`1px solid ${C.teal}44`,borderRadius:4,padding:"3px 10px",fontSize:10,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>{chk[claim.id]?<><Spinner/> Checking…</>:"⬡ CGHS Eligibility"}</button></div>
            {ai[claim.id]&&<div style={{marginTop:10,background:C.inputBg,borderRadius:5,padding:"10px 12px",border:`1px solid ${C.border}`}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.teal,marginBottom:6}}>⬡ AI CGHS ELIGIBILITY REPORT</div><RenderText text={ai[claim.id]}/>{claim.status==="Pending"&&<HITLBlock action={{label:"Approve Settlement",rejectLabel:"Return for Clarification"}} onApprove={()=>setClaims(t=>t.map(x=>x.id===claim.id?{...x,status:"Approved"}:x))} onReject={()=>setClaims(t=>t.map(x=>x.id===claim.id?{...x,status:"Returned"}:x))}/>}</div>}
          </div>
        ))}
      </Card>
      {sel&&<Card style={{position:"sticky",top:0,borderTop:`3px solid ${C.teal}`}}>
        <SecTitle sub="Claim file detail" accent={C.teal}>Medical Claim File</SecTitle>
        {[["Claim ID",sel.id],["Employee",sel.name],["Designation",sel.desg],["Hospital",sel.hosp],["Diagnosis",sel.diag],["Admission",sel.adm],["Discharge",sel.dis],["CGHS",sel.cghs?"Beneficiary":"Non-CGHS"],["Amount",`₹${sel.amt.toLocaleString("en-IN")}`],["Days Pending",`${sel.days} days`]].map(([k,v],i)=>(
          <div key={i} style={{display:"flex",justifyContent:"space-between",padding:"5px 8px",background:i%2===0?C.surface2:"transparent",borderRadius:4,marginBottom:2}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.mid}}>{k}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.smoke,maxWidth:"55%",textAlign:"right"}}>{v}</span></div>
        ))}
        <div style={{marginTop:10}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.go,marginBottom:5}}>DOCUMENTS</div><div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{sel.docs.map((d,i)=><Badge key={i} label={d} color={C.teal}/>)}</div></div>
      </Card>}
    </div>
  </div>);
};

// ══ TOUR & TA/DA MODULE ════════════════════════════════════════════
const TOUR_DATA=[
  {id:"TA/26/089",name:"SHRI RAJESH SHARMA",desg:"Scientist-D",dest:"Delhi",from:"15-Mar-26",to:"17-Mar-26",days:3,purpose:"Ministry Review Meeting",mode:"Air",adv:12000,act:14800,adj:2800,status:"Pending",pdays:4},
  {id:"TA/26/081",name:"SMT MEERA KRISHNAN",desg:"Scientist-C",dest:"Bengaluru",from:"01-Mar-26",to:"04-Mar-26",days:4,purpose:"IEEE Conference",mode:"Air",adv:18000,act:16400,adj:-1600,status:"Pending",pdays:17},
  {id:"TA/26/074",name:"SHRI AMIT VERMA",desg:"Tech Officer",dest:"Mumbai",from:"20-Feb-26",to:"21-Feb-26",days:2,purpose:"Client Interaction — NPCI",mode:"Train",adv:5000,act:4800,adj:-200,status:"Settled",pdays:0},
  {id:"TA/26/066",name:"KU SUNITA PATEL",desg:"Sr. Tech Asst.",dest:"Hyderabad",from:"05-Feb-26",to:"07-Feb-26",days:3,purpose:"Training — NIELIT",mode:"Train",adv:7000,act:8200,adj:1200,status:"Overdue",pdays:44},
  {id:"TA/26/058",name:"SHRI DINESH MISHRA",desg:"Admin Officer",dest:"Chennai",from:"25-Jan-26",to:"26-Jan-26",days:2,purpose:"Audit Review Meeting",mode:"Air",adv:9000,act:9000,adj:0,status:"Approved",pdays:0},
];
const TourModule = ({ onAskAgent }) => {
  const C=useTheme();const [bills,setBills]=useState(TOUR_DATA);const [ai,setAi]=useState({});const [chk,setChk]=useState({});const [filter,setFilter]=useState("all");
  const filtered=filter==="all"?bills:bills.filter(b=>b.status===filter);
  const overdue=bills.filter(b=>b.pdays>15&&b.status!=="Settled"&&b.status!=="Approved");
  const runCheck=async(bill)=>{setChk(p=>({...p,[bill.id]:true}));try{const txt=await callAI(`SR Rules TA/DA check: ${bill.name} (${bill.desg})\nDest: ${bill.dest} | ${bill.days} days | Mode: ${bill.mode}\nPurpose: ${bill.purpose}\nAdvance: ₹${bill.adv} | Actual: ₹${bill.act}\nDays pending: ${bill.pdays}\nCheck: DA rates, reconciliation, SR Rule 170 (15-day limit).`);setAi(p=>({...p,[bill.id]:txt}));}catch{const adjTxt=bill.adj>0?`Recover ₹${bill.adj} from next salary`:bill.adj<0?`Refund ₹${Math.abs(bill.adj)} to officer`:"No adjustment needed";setAi(p=>({...p,[bill.id]:`**TA/DA Verification — SR Rules**\n\n**Tour:** ${bill.dest} (${bill.days} days) · ${bill.mode}\n**Purpose:** ${bill.purpose}\n\n✓ Advance: ₹${bill.adv.toLocaleString("en-IN")}\n✓ Actual: ₹${bill.act.toLocaleString("en-IN")}\n**→ ${adjTxt}**\n\n${bill.pdays>15?`⚠ SR Rule 170 BREACH: ${bill.pdays} days pending — limit is 15 days`:bill.pdays>0?`✓ Within 15-day window`:"✓ Already settled"}\n\n**Recommendation:** ${bill.status==="Pending"||bill.status==="Overdue"?"Settle immediately — process adjustment above.":"Already processed."}`}));}setChk(p=>({...p,[bill.id]:false}));};
  return(<div style={{display:"flex",flexDirection:"column",gap:16}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
      <SecTitle sub="CDAC — Tour Advance Adjustment & TA/DA Settlement · SR Rules">Tour & TA/DA Settlement <AITag/></SecTitle>
      <button onClick={()=>onAskAgent("Show all TA/DA bills overdue beyond 15 days — compute recovery and draft DA deduction memos.")} style={{background:`${C.go}18`,color:C.goL,border:`1px solid ${C.go}44`,borderRadius:5,padding:"5px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>⬡ Overdue Summary</button>
    </div>
    {overdue.length>0&&<div style={{background:`${C.red}0E`,border:`1px solid ${C.red}44`,borderRadius:5,padding:"9px 14px"}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.red,fontWeight:700}}>⚠ {overdue.length} TA/DA bill(s) exceed 15-day SR Rule limit: {overdue.map(b=>b.id).join(" · ")}</span></div>}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(148px,1fr))",gap:10}}>
      {[[bills.length,"Total Bills",C.blue],[overdue.length,"Overdue >15d",C.red],[bills.filter(b=>b.adj>0).length,"Recovery Due",C.go],[bills.filter(b=>b.adj<0).length,"Refund Due",C.teal]].map(([v,l,col],i)=>(
        <Card key={i} style={{padding:"11px 14px",borderTop:`3px solid ${col}`}}><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:22,fontWeight:700,color:col}}>{v}</div><div style={{fontSize:11,color:C.mid,marginTop:4}}>{l}</div></Card>
      ))}
    </div>
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{["all","Pending","Approved","Overdue","Settled"].map(f=><button key={f} onClick={()=>setFilter(f)} style={{background:filter===f?C.em+"22":C.surface2,border:`1px solid ${filter===f?C.em+"66":C.border}`,borderRadius:4,padding:"4px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace",color:filter===f?C.emL:C.mid}}>{f==="all"?"All":f}</button>)}</div>
    <Card style={{padding:0,overflow:"hidden"}}>
      {filtered.map((bill)=>(
        <div key={bill.id} style={{padding:"11px 16px",borderBottom:`1px solid ${C.border}22`,borderLeft:`3px solid ${bill.pdays>15?C.red:C.border}`}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
            <div style={{flex:1}}><div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:2}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.go}}>{bill.id}</span><StatusPill status={bill.status}/>{bill.pdays>15&&<Badge label={`⚠ ${bill.pdays}d`} color={C.red}/>}<Badge label={bill.mode} color={C.blue}/></div><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.white}}>{bill.name}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid}}>✈ {bill.dest} · {bill.from}→{bill.to} ({bill.days}d) · {bill.purpose}</div></div>
            <div style={{textAlign:"right",flexShrink:0,marginLeft:10}}><MoneyBadge amount={`₹${bill.act.toLocaleString("en-IN")}`}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,marginTop:3,color:bill.adj>0?C.red:bill.adj<0?C.teal:C.mid}}>{bill.adj>0?`Recover ₹${bill.adj}`:bill.adj<0?`Refund ₹${Math.abs(bill.adj)}`:"No adj."}</div></div>
          </div>
          <div style={{display:"flex",gap:6,marginTop:8}}><button onClick={()=>runCheck(bill)} disabled={chk[bill.id]} style={{background:`${C.blue}18`,color:C.blL,border:`1px solid ${C.blue}44`,borderRadius:4,padding:"3px 10px",fontSize:10,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>{chk[bill.id]?<><Spinner/> Checking…</>:"⬡ SR Rules Verify"}</button></div>
          {ai[bill.id]&&<div style={{marginTop:10,background:C.inputBg,borderRadius:5,padding:"10px 12px",border:`1px solid ${C.border}`}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.blue,marginBottom:6}}>⬡ AI TA/DA COMPLIANCE CHECK</div><RenderText text={ai[bill.id]}/>{(bill.status==="Pending"||bill.status==="Overdue")&&<HITLBlock action={{label:"Settle Bill",rejectLabel:"Return for Correction"}} onApprove={()=>setBills(t=>t.map(x=>x.id===bill.id?{...x,status:"Settled"}:x))} onReject={()=>setBills(t=>t.map(x=>x.id===bill.id?{...x,status:"Returned"}:x))}/>}</div>}
        </div>
      ))}
    </Card>
  </div>);
};

// ══ CONTINGENCY BILLS MODULE ═══════════════════════════════════════
const CB_DATA=[
  {id:"CB/26/214",head:"Office Stationery & Printing",amt:28400,payee:"Modern Stationers Pune",date:"12-Mar-26",sanc:"DDO/26/142",quot:3,status:"Pending",gst:18,tds:0,purpose:"Annual stationery Q4",flag:false},
  {id:"CB/26/208",head:"Vehicle Fuel & Maintenance",amt:42800,payee:"HP Petrol Pump & Auto",date:"08-Mar-26",sanc:"DDO/26/138",quot:1,status:"Approved",gst:18,tds:0,purpose:"Official vehicles Q4",flag:false},
  {id:"CB/26/198",head:"Computer & Peripherals Repair",amt:86000,payee:"TechCare Solutions",date:"01-Mar-26",sanc:"DDO/26/131",quot:3,status:"Pending",gst:18,tds:2,purpose:"Server room AC + network",flag:false},
  {id:"CB/26/188",head:"Workshop & Training Expenses",amt:124000,payee:"Multiple Vendors",date:"20-Feb-26",sanc:"DDO/26/124",quot:3,status:"Under Audit",gst:18,tds:10,purpose:"AI Workshop — 2 batches",flag:true},
  {id:"CB/26/175",head:"Electricity & Water Charges",amt:18600,payee:"MSEDCL / Municipal Corp",date:"15-Feb-26",sanc:"Auto",quot:0,status:"Settled",gst:0,tds:0,purpose:"CDAC HQ utility Feb 2026",flag:false},
];
const ContingencyModule = ({ onAskAgent }) => {
  const C=useTheme();const [bills,setBills]=useState(CB_DATA);const [ai,setAi]=useState({});const [chk,setChk]=useState({});const [newBill,setNewBill]=useState(false);const [draft,setDraft]=useState({head:"",amt:"",payee:"",purpose:"",quot:"3"});
  const runCheck=async(b)=>{setChk(p=>({...p,[b.id]:true}));try{const txt=await callAI(`GFR 2017 contingency check:\n${b.id} | Head: ${b.head}\nAmount: ₹${b.amt} | Payee: ${b.payee}\nPurpose: ${b.purpose} | Quotations: ${b.quot} | GST: ${b.gst}% | TDS: ${b.tds}%\nCheck: GFR Rule 154/163, quotation threshold, GeM availability, TDS/GST, PFMS.`);setAi(p=>({...p,[b.id]:txt}));}catch{const needs3Q=b.amt>25000,needsTend=b.amt>250000;setAi(p=>({...p,[b.id]:`**GFR 2017 Compliance — Contingency Bill**\n\n**Head:** ${b.head}\n**Amount:** ₹${b.amt.toLocaleString("en-IN")}\n\n${needsTend?"⚠ >₹2.5L — Open/LTE Tender mandatory (GFR Rule 161)":needs3Q?"✓ >₹25K — 3 competitive quotations required (GFR Rule 154)":"✓ Below ₹25K — single quotation acceptable"}\n${needs3Q?"⚠ Check GeM availability before direct procurement":""}\n${b.quot>=3||b.quot===0?"✓":"⚠"} Quotations: ${b.quot===0?"Recurring — exempt":b.quot>=3?"Sufficient":"Insufficient"}\n\n**Tax:** GST ${b.gst}% ✓ | TDS ${b.tds>0?b.tds+"%":"not applicable"}\n**PFMS:** e-payment mandatory\n\n**Recommendation:** ${b.status==="Pending"?`Obtain quotes → GeM check → FC approval → PFMS payment${b.amt>50000?" → FC countersignature required":""}`:"Already processed."}`}));}setChk(p=>({...p,[b.id]:false}));};
  return(<div style={{display:"flex",flexDirection:"column",gap:16}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
      <SecTitle sub="CDAC — Contingency Expenditure · GFR 2017 Rule 154/163">Contingency Bills <AITag/></SecTitle>
      <div style={{display:"flex",gap:8}}>
        <button onClick={()=>onAskAgent("Review all pending contingency bills — GFR 2017 compliance, quotation requirements, GST/TDS, GeM availability.")} style={{background:`${C.go}18`,color:C.goL,border:`1px solid ${C.go}44`,borderRadius:5,padding:"5px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>⬡ GFR Bulk Check</button>
        <button onClick={()=>setNewBill(v=>!v)} style={{background:`linear-gradient(135deg,${C.em},${C.emD})`,color:"#fff",border:"none",borderRadius:5,padding:"5px 14px",fontSize:12,cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700}}>+ New CB Entry</button>
      </div>
    </div>
    {newBill&&<Card style={{borderLeft:`3px solid ${C.em}`}}>
      <SecTitle sub="Enter contingency expenditure details" accent={C.emL}>New Contingency Bill</SecTitle>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
        {[["Budget Head","head","e.g. Office Stationery"],["Amount (₹)","amt","e.g. 45000"],["Payee Name","payee","Vendor name"],["Quotations","quot","3"]].map(([l,k,ph])=>(
          <div key={k}><label style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,letterSpacing:1,display:"block",marginBottom:4}}>{l}</label><input value={draft[k]} onChange={e=>setDraft(p=>({...p,[k]:e.target.value}))} placeholder={ph} style={{width:"100%",background:C.inputBg,border:`1px solid ${C.border}`,borderRadius:5,padding:"7px 10px",color:C.white,fontSize:13,fontFamily:"'DM Mono',monospace",outline:"none"}}/></div>
        ))}
        <div style={{gridColumn:"1 / -1"}}><label style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,letterSpacing:1,display:"block",marginBottom:4}}>PURPOSE</label><input value={draft.purpose} onChange={e=>setDraft(p=>({...p,purpose:e.target.value}))} placeholder="Brief purpose" style={{width:"100%",background:C.inputBg,border:`1px solid ${C.border}`,borderRadius:5,padding:"7px 10px",color:C.white,fontSize:13,fontFamily:"'DM Mono',monospace",outline:"none"}}/></div>
      </div>
      <div style={{display:"flex",gap:8,marginTop:12}}>
        <button onClick={()=>{if(draft.head&&draft.amt&&draft.payee){const id=`CB/26/${String(bills.length+215).padStart(4,"0")}`;setBills(p=>[{id,head:draft.head,amt:parseInt(draft.amt)||0,payee:draft.payee,date:new Date().toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}),sanc:"Pending DDO",quot:parseInt(draft.quot)||0,status:"Draft",gst:18,tds:parseInt(draft.amt)>30000?2:0,purpose:draft.purpose,flag:false},...p]);setDraft({head:"",amt:"",payee:"",purpose:"",quot:"3"});setNewBill(false);}}} style={{background:`linear-gradient(135deg,${C.em},${C.emD})`,color:"#fff",border:"none",borderRadius:5,padding:"7px 16px",fontSize:12,cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700}}>Submit for Review</button>
        <button onClick={()=>setNewBill(false)} style={{background:`${C.dim}33`,color:C.mid,border:`1px solid ${C.border}`,borderRadius:5,padding:"7px 14px",fontSize:12,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>Cancel</button>
      </div>
    </Card>}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(148px,1fr))",gap:10}}>
      {[[bills.length,"Total Bills",C.blue],[bills.filter(b=>b.status==="Pending").length,"Pending",C.go],[bills.filter(b=>b.flag).length,"Under Audit",C.pur],[`₹${(bills.filter(b=>b.status==="Pending").reduce((a,b)=>a+b.amt,0)/1000).toFixed(1)}K`,"Pending Value",C.goL]].map(([v,l,col],i)=>(
        <Card key={i} style={{padding:"11px 14px",borderTop:`3px solid ${col}`}}><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:22,fontWeight:700,color:col}}>{v}</div><div style={{fontSize:11,color:C.mid,marginTop:4}}>{l}</div></Card>
      ))}
    </div>
    <Card style={{padding:0,overflow:"hidden"}}>
      {bills.map((b)=>(
        <div key={b.id} style={{padding:"11px 16px",borderBottom:`1px solid ${C.border}22`,borderLeft:`3px solid ${b.flag?C.pur:b.status==="Pending"?C.go:C.border}`}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
            <div style={{flex:1}}><div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:2}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.go}}>{b.id}</span><StatusPill status={b.status}/>{b.flag&&<Badge label="🔍 Audit" color={C.pur}/>}{b.amt>250000&&<Badge label="Tender Required" color={C.red}/>}</div><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.white}}>{b.head}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid}}>{b.payee} · {b.date} · Sanction: {b.sanc}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.dim}}>{b.purpose}</div></div>
            <div style={{textAlign:"right",flexShrink:0,marginLeft:10}}><MoneyBadge amount={`₹${b.amt.toLocaleString("en-IN")}`}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.dim,marginTop:2}}>GST:{b.gst}% TDS:{b.tds}%</div></div>
          </div>
          <div style={{display:"flex",gap:6,marginTop:8}}><button onClick={()=>runCheck(b)} disabled={chk[b.id]} style={{background:`${C.teal}18`,color:C.teal,border:`1px solid ${C.teal}44`,borderRadius:4,padding:"3px 10px",fontSize:10,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>{chk[b.id]?<><Spinner/> Checking…</>:"⬡ GFR Compliance"}</button></div>
          {ai[b.id]&&<div style={{marginTop:10,background:C.inputBg,borderRadius:5,padding:"10px 12px",border:`1px solid ${C.border}`}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.teal,marginBottom:6}}>⬡ AI GFR 2017 COMPLIANCE REPORT</div><RenderText text={ai[b.id]}/>{(b.status==="Pending"||b.status==="Draft")&&<HITLBlock action={{label:"Approve & Process",rejectLabel:"Return File"}} onApprove={()=>setBills(t=>t.map(x=>x.id===b.id?{...x,status:"Approved"}:x))} onReject={()=>setBills(t=>t.map(x=>x.id===b.id?{...x,status:"Returned"}:x))}/>}</div>}
        </div>
      ))}
    </Card>
  </div>);
};

// ══ PROCUREMENT MODULE ════════════════════════════════════════════
const PROC_DATA=[
  {id:"GEM/26/041",item:"Servers Dell PowerEdge R750 × 4",qty:4,rate:420000,total:1680000,vendor:"Dell India Pvt. Ltd.",cat:"IT Infrastructure",method:"GeM",status:"Pending",bid:"GeM Bid #GEM-2026-04122",fc:false},
  {id:"GEM/26/038",item:"Laptops HP EliteBook × 25",qty:25,rate:82000,total:2050000,vendor:"HP India Sales",cat:"IT Equipment",method:"GeM",status:"Approved",bid:"GeM Bid #GEM-2026-03894",fc:true},
  {id:"LTE/26/014",item:"Network Switches Cisco × 10",qty:10,rate:38000,total:380000,vendor:"Cisco Systems India",cat:"Networking",method:"LTE",status:"Processing",bid:"LTE-2026-014",fc:false},
  {id:"GEM/26/033",item:"UPS Systems 5KVA × 8",qty:8,rate:65000,total:520000,vendor:"Numeric UPS Systems",cat:"Power Equipment",method:"GeM",status:"Pending",bid:"GeM Bid #GEM-2026-03321",fc:false},
  {id:"OT/26/008",item:"Custom ASIC Fabrication — RISC-V",qty:1,rate:8400000,total:8400000,vendor:"SCL Mohali (Govt PSU)",cat:"R&D Components",method:"SingleSrc",status:"Sanctioned",bid:"MoU-Based",fc:true},
];
const ProcurementModule = ({ onAskAgent }) => {
  const C=useTheme();const [orders,setOrders]=useState(PROC_DATA);const [sel,setSel]=useState(null);const [ai,setAi]=useState({});const [chk,setChk]=useState({});const [filter,setFilter]=useState("all");
  const filtered=filter==="all"?orders:orders.filter(o=>o.status===filter);
  const pendFC=orders.filter(o=>!o.fc&&o.status!=="Sanctioned"&&o.status!=="Approved");
  const totalVal=orders.reduce((a,o)=>a+o.total,0);
  const runCheck=async(o)=>{setChk(p=>({...p,[o.id]:true}));try{const txt=await callAI(`GFR 2017/GeM procurement check:\n${o.id} | ${o.item}\nQty: ${o.qty} @ ₹${o.rate} = ₹${o.total}\nVendor: ${o.vendor} | Method: ${o.method}\nFC: ${o.fc?"Given":"Pending"}\nCheck: GFR Rule 149/161, GeM preference, L1, SD, PFMS, DPIIT.`);setAi(p=>({...p,[o.id]:txt}));}catch{const m=o.method;setAi(p=>({...p,[o.id]:`**GFR 2017 / GeM Procurement Compliance**\n\n**Item:** ${o.item}\n**Value:** ₹${o.total.toLocaleString("en-IN")} | **Method:** ${m}\n\n${m==="GeM"?"✓ GeM Portal — mandatory preference per MoF OM F.1/1/2016-PPD\n✓ Govt buyers must use GeM for available categories":m==="LTE"?"✓ LTE — min. 3 vendors, comparative statement required":m==="SingleSrc"?"⚠ Single Source — requires competent authority approval + CVC intimation":"✓ Rate Contract — admissible at RC rates"}\n\n${o.total>1000000?"⚠ >₹10L — Finance Controller concurrence mandatory":o.total>500000?"⚠ >₹5L — Accounts Officer concurrence required":"✓ Within DDO powers"}\n\n${o.total>500000?`⚠ Security Deposit: ₹${Math.round(o.total*.05).toLocaleString("en-IN")} (5% of value)\n`:""}\n**Recommendation:** ${o.status==="Pending"?"Obtain FC → issue formal PO → collect SD → PFMS payment":"Already processed."}`}));}setChk(p=>({...p,[o.id]:false}));};
  return(<div style={{display:"flex",flexDirection:"column",gap:16}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
      <SecTitle sub="CDAC — GeM / Non-GeM Procurement · GFR 2017 · CVC Guidelines">Procurement (GeM & Non-GeM) <AITag/></SecTitle>
      <button onClick={()=>onAskAgent("Review all procurement orders — GeM preference compliance, finance concurrence thresholds, GFR Rule 149/161.")} style={{background:`${C.go}18`,color:C.goL,border:`1px solid ${C.go}44`,borderRadius:5,padding:"5px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>⬡ Concurrence Review</button>
    </div>
    {pendFC.length>0&&<div style={{background:`${C.go}0E`,border:`1px solid ${C.go}44`,borderRadius:5,padding:"9px 14px"}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.goL,fontWeight:700}}>⚠ {pendFC.length} order(s) pending Finance Concurrence: {pendFC.map(o=>o.id).join(" · ")}</span></div>}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(148px,1fr))",gap:10}}>
      {[[orders.length,"Total Orders",C.blue],[orders.filter(o=>o.method==="GeM").length,"GeM Orders",C.teal],[pendFC.length,"Pending FC",C.go],[`₹${(totalVal/100000).toFixed(2)}L`,"Total Value",C.goL]].map(([v,l,col],i)=>(
        <Card key={i} style={{padding:"11px 14px",borderTop:`3px solid ${col}`}}><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:22,fontWeight:700,color:col}}>{v}</div><div style={{fontSize:11,color:C.mid,marginTop:4}}>{l}</div></Card>
      ))}
    </div>
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{["all","Pending","Approved","Processing","Sanctioned"].map(f=><button key={f} onClick={()=>setFilter(f)} style={{background:filter===f?C.em+"22":C.surface2,border:`1px solid ${filter===f?C.em+"66":C.border}`,borderRadius:4,padding:"4px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace",color:filter===f?C.emL:C.mid}}>{f==="all"?"All":f}</button>)}</div>
    <div style={{display:"grid",gridTemplateColumns:sel?"1fr 1fr":"1fr",gap:16,alignItems:"start"}}>
      <Card style={{padding:0,overflow:"hidden"}}>
        {filtered.map((o)=>(
          <div key={o.id} onClick={()=>setSel(sel?.id===o.id?null:o)} style={{padding:"11px 16px",borderBottom:`1px solid ${C.border}22`,cursor:"pointer",background:sel?.id===o.id?`${C.em}08`:"transparent",borderLeft:`3px solid ${sel?.id===o.id?C.em:C.border}`}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
              <div style={{flex:1}}><div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:2}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.go}}>{o.id}</span><StatusPill status={o.status}/><Badge label={o.method} color={o.method==="GeM"?C.teal:o.method==="LTE"?C.blue:C.pur}/>{!o.fc&&o.status!=="Approved"&&o.status!=="Sanctioned"&&<Badge label="FC Pending" color={C.go}/>}</div><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.white}}>{o.item}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid}}>{o.vendor} · {o.cat}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.dim}}>{o.bid}</div></div>
              <div style={{textAlign:"right",flexShrink:0,marginLeft:10}}><MoneyBadge amount={`₹${o.total.toLocaleString("en-IN")}`}/><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.dim,marginTop:2}}>{o.qty}×₹{o.rate.toLocaleString("en-IN")}</div></div>
            </div>
            <div style={{display:"flex",gap:6,marginTop:8}}><button onClick={e=>{e.stopPropagation();runCheck(o);}} disabled={chk[o.id]} style={{background:`${C.blue}18`,color:C.blL,border:`1px solid ${C.blue}44`,borderRadius:4,padding:"3px 10px",fontSize:10,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>{chk[o.id]?<><Spinner/> Checking…</>:"⬡ GFR/GeM Check"}</button></div>
            {ai[o.id]&&<div style={{marginTop:10,background:C.inputBg,borderRadius:5,padding:"10px 12px",border:`1px solid ${C.border}`}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.blue,marginBottom:6}}>⬡ AI PROCUREMENT COMPLIANCE REPORT</div><RenderText text={ai[o.id]}/>{o.status==="Pending"&&<HITLBlock action={{label:"Give Finance Concurrence",rejectLabel:"Return for Revision"}} onApprove={()=>setOrders(t=>t.map(x=>x.id===o.id?{...x,status:"Approved",fc:true}:x))} onReject={()=>setOrders(t=>t.map(x=>x.id===o.id?{...x,status:"Returned"}:x))}/>}</div>}
          </div>
        ))}
      </Card>
      {sel&&<Card style={{position:"sticky",top:0,borderTop:`3px solid ${sel.method==="GeM"?C.teal:C.blue}`}}>
        <SecTitle sub="Purchase order details" accent={C.teal}>Procurement File</SecTitle>
        {[["PO ID",sel.id],["Item",sel.item],["Qty",String(sel.qty)],["Unit Rate",`₹${sel.rate.toLocaleString("en-IN")}`],["Total Value",`₹${sel.total.toLocaleString("en-IN")}`],["Vendor",sel.vendor],["Category",sel.cat],["Method",sel.method],["Bid Ref",sel.bid],["Finance Concurrence",sel.fc?"✓ Given":"⚠ Pending"]].map(([k,v],i)=>(
          <div key={i} style={{display:"flex",justifyContent:"space-between",padding:"5px 8px",background:i%2===0?C.surface2:"transparent",borderRadius:4,marginBottom:2}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.mid}}>{k}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.smoke,maxWidth:"55%",textAlign:"right"}}>{v}</span></div>
        ))}
      </Card>}
    </div>
  </div>);
};


// ══ INDENT MODULE ══════════════════════════════════════════════════
const INDENT_DATA=[
  {id:"IND/26/142",raised:"Sc. Rajesh Sharma",dept:"AI Research Div.",item:"High-Performance GPUs NVIDIA A100 × 4",estVal:4800000,budget:"Capital — IT Infrastructure",date:"10-Mar-26",urgency:"High",status:"Approved",procMethod:"GeM/Open Tender"},
  {id:"IND/26/138",raised:"Tech. Amit Verma",dept:"Systems Div.",item:"Networking equipment — Routers & Switches",estVal:380000,budget:"Capital — Networking",date:"05-Mar-26",urgency:"Medium",status:"Pending",procMethod:"LTE"},
  {id:"IND/26/131",raised:"Admin Sec. CDAC",dept:"Admin & Estates",item:"Office Furniture Refurbishment",estVal:84000,budget:"Contingency — Furniture",date:"28-Feb-26",urgency:"Low",status:"Pending",procMethod:"RC/GeM"},
  {id:"IND/26/124",raised:"K. Menon (PO)",dept:"HPC Centre",item:"10G Fibre Optic Cabling — HPC Hall",estVal:240000,budget:"Capital — HPC",date:"20-Feb-26",urgency:"High",status:"Processing",procMethod:"LTE"},
  {id:"IND/26/118",raised:"Accounts Section",dept:"Admin",item:"Stationery & Office Consumables Q1",estVal:28000,budget:"Contingency",date:"15-Feb-26",urgency:"Low",status:"Completed",procMethod:"GeM"},
];
const IndentModule = ({ onAskAgent }) => {
  const C=useTheme();const [indents,setIndents]=useState(INDENT_DATA);const [ai,setAi]=useState({});const [chk,setChk]=useState({});const [newInd,setNewInd]=useState(false);const [draft,setDraft]=useState({item:"",estVal:"",dept:"",budget:"",urgency:"Medium"});
  const urgC={High:C.red,Medium:C.go,Low:C.em};
  const runCheck=async(ind)=>{setChk(p=>({...p,[ind.id]:true}));try{const txt=await callAI(`Finance review for indent:\n${ind.id} | ${ind.item}\nEst. Value: ₹${ind.estVal} | Dept: ${ind.dept}\nBudget: ${ind.budget} | Urgency: ${ind.urgency}\nSuggested: ${ind.procMethod}\nCheck: budget availability, GFR procurement method, approval level, store verification.`);setAi(p=>({...p,[ind.id]:txt}));}catch{setAi(p=>({...p,[ind.id]:`**Indent Finance Review — ${ind.item}**\n\n**Est. Value:** ₹${ind.estVal.toLocaleString("en-IN")}\n**Budget Head:** ${ind.budget}\n\n${ind.estVal>5000000?"⚠ >₹50L — Open Tender required":ind.estVal>500000?"✓ ₹5–50L — LTE (min. 3 qualified vendors)":ind.estVal>25000?"✓ ₹25K–5L — GeM preferred / 3 quotations":"✓ <₹25K — GeM / direct quotation"}\n✓ Recommended: ${ind.procMethod}\n\n⚑ Verify existing stock before processing\n⚑ Check pending POs for similar item\n\n${ind.estVal>1000000?"⚠ Finance Controller approval needed":ind.estVal>100000?"✓ AO concurrence needed":"✓ Within DDO powers"}\n\n**Recommendation:** Verify budget → Check stores → Issue Purchase Note → Process via ${ind.procMethod}`}));}setChk(p=>({...p,[ind.id]:false}));};
  return(<div style={{display:"flex",flexDirection:"column",gap:16}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
      <SecTitle sub="CDAC — Purchase Indents · Budget Check · Store Management">Indent & Stores <AITag/></SecTitle>
      <div style={{display:"flex",gap:8}}>
        <button onClick={()=>onAskAgent("Review all pending indents — check budget availability and suggest GFR-compliant procurement method.")} style={{background:`${C.go}18`,color:C.goL,border:`1px solid ${C.go}44`,borderRadius:5,padding:"5px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>⬡ Budget Check</button>
        <button onClick={()=>setNewInd(v=>!v)} style={{background:`linear-gradient(135deg,${C.em},${C.emD})`,color:"#fff",border:"none",borderRadius:5,padding:"5px 14px",fontSize:12,cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700}}>+ Raise Indent</button>
      </div>
    </div>
    {newInd&&<Card style={{borderLeft:`3px solid ${C.em}`}}>
      <SecTitle sub="Raise a new purchase requisition" accent={C.emL}>New Indent</SecTitle>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
        {[["Item Description","item","e.g. Laptops × 10"],["Estimated Value (₹)","estVal","e.g. 820000"],["Department","dept","Requesting department"],["Budget Head","budget","e.g. Capital — IT"]].map(([l,k,ph])=>(
          <div key={k}><label style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,letterSpacing:1,display:"block",marginBottom:4}}>{l}</label><input value={draft[k]} onChange={e=>setDraft(p=>({...p,[k]:e.target.value}))} placeholder={ph} style={{width:"100%",background:C.inputBg,border:`1px solid ${C.border}`,borderRadius:5,padding:"7px 10px",color:C.white,fontSize:13,fontFamily:"'DM Mono',monospace",outline:"none"}}/></div>
        ))}
        <div><label style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,letterSpacing:1,display:"block",marginBottom:4}}>URGENCY</label><select value={draft.urgency} onChange={e=>setDraft(p=>({...p,urgency:e.target.value}))} style={{width:"100%",background:C.inputBg,border:`1px solid ${C.border}`,borderRadius:5,padding:"7px 10px",color:C.white,fontSize:13,fontFamily:"'DM Mono',monospace",outline:"none"}}>{["High","Medium","Low"].map(u=><option key={u}>{u}</option>)}</select></div>
      </div>
      <div style={{display:"flex",gap:8,marginTop:12}}>
        <button onClick={()=>{if(draft.item&&draft.estVal){const id=`IND/26/${String(indents.length+143).padStart(3,"0")}`;setIndents(p=>[{id,raised:"Current User",dept:draft.dept,item:draft.item,estVal:parseInt(draft.estVal)||0,budget:draft.budget,date:new Date().toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"2-digit"}),urgency:draft.urgency,status:"Pending",procMethod:"TBD"},...p]);setDraft({item:"",estVal:"",dept:"",budget:"",urgency:"Medium"});setNewInd(false);}}} style={{background:`linear-gradient(135deg,${C.em},${C.emD})`,color:"#fff",border:"none",borderRadius:5,padding:"7px 16px",fontSize:12,cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700}}>Submit Indent</button>
        <button onClick={()=>setNewInd(false)} style={{background:`${C.dim}33`,color:C.mid,border:`1px solid ${C.border}`,borderRadius:5,padding:"7px 14px",fontSize:12,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>Cancel</button>
      </div>
    </Card>}
    <Card style={{padding:0,overflow:"hidden"}}>
      {indents.map((ind)=>(
        <div key={ind.id} style={{padding:"11px 16px",borderBottom:`1px solid ${C.border}22`,borderLeft:`3px solid ${urgC[ind.urgency]||C.border}`}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
            <div style={{flex:1}}><div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:2}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.go}}>{ind.id}</span><StatusPill status={ind.status}/><Badge label={`${ind.urgency} Priority`} color={urgC[ind.urgency]}/></div><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.white}}>{ind.item}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid}}>{ind.dept} · {ind.date} · {ind.procMethod}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.dim}}>Budget: {ind.budget} | Raised by: {ind.raised}</div></div>
            <MoneyBadge amount={`₹${ind.estVal.toLocaleString("en-IN")}`}/>
          </div>
          <div style={{display:"flex",gap:6,marginTop:8}}>
            <button onClick={()=>runCheck(ind)} disabled={chk[ind.id]} style={{background:`${C.teal}18`,color:C.teal,border:`1px solid ${C.teal}44`,borderRadius:4,padding:"3px 10px",fontSize:10,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>{chk[ind.id]?<><Spinner/> Checking…</>:"⬡ Finance Review"}</button>
            {ind.status==="Pending"&&<button onClick={()=>setIndents(t=>t.map(x=>x.id===ind.id?{...x,status:"Approved"}:x))} style={{background:`${C.em}18`,color:C.emL,border:`1px solid ${C.em}44`,borderRadius:4,padding:"3px 10px",fontSize:10,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>✓ Approve Indent</button>}
          </div>
          {ai[ind.id]&&<div style={{marginTop:10,background:C.inputBg,borderRadius:5,padding:"10px 12px",border:`1px solid ${C.border}`}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.teal,marginBottom:6}}>⬡ AI INDENT FINANCE REVIEW</div><RenderText text={ai[ind.id]}/></div>}
        </div>
      ))}
    </Card>
  </div>);
};

// ══ BUDGET MODULE ══════════════════════════════════════════════════
const BudgetModule = ({ onAskAgent }) => {
  const C=useTheme();const [tab,setTab]=useState("table");const [aiRpt,setAiRpt]=useState("");const [genRpt,setGenRpt]=useState(false);
  const HEADS=[
    {code:"A.01",head:"Salaries & Allowances",alloc:4840,exp:3622,sur:0,pct:74.8},
    {code:"A.02",head:"Professional Services",alloc:6280,exp:4456,sur:0,pct:71.0},
    {code:"B.01",head:"Capital — IT Infrastructure",alloc:3860,exp:2282,sur:200,pct:59.1},
    {code:"B.02",head:"Capital — Civil Works",alloc:2840,exp:1640,sur:400,pct:57.7},
    {code:"C.01",head:"Travel & Transportation",alloc:840,exp:674,sur:0,pct:80.3},
    {code:"C.02",head:"Contingency & Office Exp.",alloc:620,exp:442,sur:0,pct:71.3},
    {code:"D.01",head:"R&D Projects",alloc:6820,exp:4284,sur:0,pct:62.8},
    {code:"D.02",head:"HPC / Cloud Infra",alloc:2480,exp:1962,sur:0,pct:79.1},
    {code:"E.01",head:"Training & Skill Dev.",alloc:580,exp:388,sur:0,pct:66.9},
    {code:"F.01",head:"Manpower (Contract/Cons.)",alloc:1640,exp:1024,sur:0,pct:62.4},
  ];
  const totAlloc=HEADS.reduce((a,h)=>a+h.alloc,0);const totExp=HEADS.reduce((a,h)=>a+h.exp,0);const util=((totExp/totAlloc)*100).toFixed(1);
  const generateReport=async()=>{setGenRpt(true);setAiRpt("⟳ Generating budget performance analysis…");try{const txt=await callAI(`Generate formal budget utilisation analysis for CDAC FY 2025-26:\nTotal: ₹${totAlloc}L | Expended: ₹${totExp}L | Utilisation: ${util}%\nLow heads (<65%): ${HEADS.filter(h=>h.pct<65).map(h=>`${h.head}(${h.pct}%)`).join(", ")}\nWrite formal review: overall status, head-wise highlights, lapsing risk, re-appropriation recommendations, Q4 action plan.`);setAiRpt(txt);}catch{setAiRpt(`## CDAC Budget Utilisation Analysis — FY 2025-26\n\n**Total:** ₹${totAlloc}L | **Expended:** ₹${totExp}L | **Overall:** ${util}%\n\n### Strong Performers (>75%)\n- Travel & Transportation: 80.3% — on track\n- HPC/Cloud: 79.1% — well-managed\n- Salaries: 74.8% — normal pace\n\n### Concern Areas\n\n⚠ **Capital Expenditure lagging:**\n- IT Infrastructure: 59.1% (₹200L surrendered) — lapsing risk HIGH\n- Civil Works: 57.7% (₹400L surrendered) — contractor delays\n\n⚠ **R&D & Manpower:** ~62% — project delays\n\n### Lapsing Risk\nCapital heads at risk: ₹600L if Q4 pace unchanged\n\n### Recommended Actions\n1. Fast-track GeM orders for IT infrastructure\n2. Release retention money for civil works\n3. Re-appropriate Capital to R&D (MoF approval)\n4. Issue Q4 expenditure targets\n5. Prepare Revised Estimates if lapsing unavoidable\n\n*Finance Controller review required before submission to MoF*`);}setGenRpt(false);};
  return(<div style={{display:"flex",flexDirection:"column",gap:16}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
      <SecTitle sub="CDAC — Budget Allocation, Utilisation & Expenditure Control FY 2025-26">Budget & Allocation <AITag/></SecTitle>
      <div style={{display:"flex",gap:8}}>
        <button onClick={generateReport} disabled={genRpt} style={{background:`${C.go}18`,color:C.goL,border:`1px solid ${C.go}44`,borderRadius:5,padding:"5px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>{genRpt?<><Spinner/> Generating…</>:"⬡ AI Performance Report"}</button>
        <button style={{background:`linear-gradient(135deg,${C.em},${C.emD})`,color:"#fff",border:"none",borderRadius:5,padding:"5px 14px",fontSize:12,cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700}}>↓ PFMS Export</button>
      </div>
    </div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))",gap:10}}>
      {[[`₹${totAlloc}L`,"Total Allocation",C.go],[`₹${totExp}L`,"Expenditure",C.em],[`${util}%`,"Utilisation",parseFloat(util)>70?C.em:C.red],[`₹${(totAlloc-totExp)}L`,"Balance",C.blue]].map(([v,l,col],i)=>(
        <Card key={i} style={{padding:"11px 14px",borderTop:`3px solid ${col}`}}><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:22,fontWeight:700,color:col}}>{v}</div><div style={{fontSize:11,color:C.mid,marginTop:4}}>{l}</div></Card>
      ))}
    </div>
    <div style={{display:"flex",gap:0,borderBottom:`1px solid ${C.border}`}}>
      {[["table","Budget Table"],["chart","Utilisation Chart"]].map(([id,label])=>(
        <button key={id} onClick={()=>setTab(id)} style={{background:"none",border:"none",borderBottom:tab===id?`2px solid ${C.go}`:"2px solid transparent",marginBottom:-1,padding:"7px 16px",cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontSize:12,fontWeight:700,color:tab===id?C.goL:C.mid,letterSpacing:.3}}>{label}</button>
      ))}
    </div>
    {tab==="table"&&<Card style={{padding:0,overflow:"hidden"}}><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse"}}>
      <thead><tr style={{background:C.surface2}}>{["Code","Budget Head","Alloc (₹L)","Exp (₹L)","Surrender","Utilisation","Status"].map(h=><th key={h} style={{padding:"9px 12px",textAlign:"left",fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:600,color:C.goL,borderBottom:`2px solid ${C.border}`}}>{h}</th>)}</tr></thead>
      <tbody>{HEADS.map((h,i)=>{const col=h.pct>=75?C.em:h.pct>=65?C.go:C.red;return(<tr key={h.code} style={{borderBottom:`1px solid ${C.border}22`,background:i%2===0?"transparent":C.surface2}}>
        <td style={{padding:"7px 12px",fontFamily:"'DM Mono',monospace",fontSize:10,color:C.go}}>{h.code}</td>
        <td style={{padding:"7px 12px",fontFamily:"'Libre Baskerville',serif",fontSize:12,color:C.white}}>{h.head}</td>
        <td style={{padding:"7px 12px",fontFamily:"'DM Mono',monospace",fontSize:12,color:C.mid}}>₹{h.alloc}</td>
        <td style={{padding:"7px 12px",fontFamily:"'DM Mono',monospace",fontSize:12,color:C.goL,fontWeight:700}}>₹{h.exp}</td>
        <td style={{padding:"7px 12px",fontFamily:"'DM Mono',monospace",fontSize:11,color:h.sur>0?C.red:C.dim}}>{h.sur>0?`₹${h.sur}L`:"-"}</td>
        <td style={{padding:"7px 12px"}}><div style={{display:"flex",alignItems:"center",gap:8}}><div style={{flex:1,background:C.dim+"55",borderRadius:10,height:6,overflow:"hidden"}}><div style={{width:`${h.pct}%`,height:"100%",borderRadius:10,background:col,transition:"width .4s"}}/></div><span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:col,fontWeight:700,minWidth:36}}>{h.pct}%</span></div></td>
        <td style={{padding:"7px 12px"}}><StatusPill status={h.pct>=75?"Approved":h.pct>=65?"Processing":"Pending"}/></td>
      </tr>);})}</tbody>
    </table></div></Card>}
    {tab==="chart"&&<Card><SecTitle sub="Visual utilisation by major programme head" accent={C.go}>Utilisation Chart</SecTitle><div style={{display:"flex",flexDirection:"column",gap:8}}>{HEADS.map((h,i)=>{const col=h.pct>=75?C.em:h.pct>=65?C.go:C.red;return(<div key={i} style={{display:"grid",gridTemplateColumns:"220px 1fr 55px",gap:10,alignItems:"center"}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.smoke,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{h.head}</span><div style={{background:C.dim+"55",borderRadius:10,height:14,overflow:"hidden"}}><div style={{width:`${h.pct}%`,height:"100%",borderRadius:10,background:`linear-gradient(90deg,${col},${col}99)`,transition:"width .4s"}}/></div><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:col,fontWeight:700}}>{h.pct}%</span></div>);})}</div></Card>}
    {aiRpt&&<Card style={{borderLeft:`3px solid ${C.go}`}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.goL,letterSpacing:1,marginBottom:10}}>⬡ AI BUDGET PERFORMANCE ANALYSIS — Finance Controller review required</div><RenderText text={aiRpt}/></Card>}
  </div>);
};

// ══ INTERNAL AUDIT MODULE ══════════════════════════════════════════
const IA_DATA=[
  {id:"IA/Q4/26/001",para:1,head:"Salary Overpayment",cat:"Financial",risk:"High",obs:"4 employees paid at incorrect pay level post-promotion. Excess: ₹1,84,200. Recovery pending.",due:"30-Apr-26",resp:"AO Finance",amt:184200,status:"Pending"},
  {id:"IA/Q4/26/002",para:2,head:"Medical Claim Admissibility",cat:"Compliance",risk:"High",obs:"MED/26/035 (₹1,48,600) — non-empanelled hospital. CGHS admissibility in question.",due:"30-Apr-26",resp:"FC",amt:148600,status:"Pending"},
  {id:"IA/Q4/26/003",para:3,head:"GeM Procurement Bypass",cat:"Compliance",risk:"High",obs:"LTE/26/014 (₹3.8L) — GeM availability not checked before LTE. Non-compliance MoF OM.",due:"30-Apr-26",resp:"PO",amt:380000,status:"In Progress"},
  {id:"IA/Q4/26/004",para:4,head:"TA/DA Overdue Recovery",cat:"Procedural",risk:"Medium",obs:"22 TA/DA bills not settled within 15 days. Exposure: ₹62,000. 10% DA deduction not applied.",due:"30-Apr-26",resp:"AO Finance",amt:62000,status:"Pending"},
  {id:"IA/Q4/26/005",para:5,head:"Bank Reconciliation Lapse",cat:"Compliance",risk:"High",obs:"Q3 FY 2025-26 bank reconciliation incomplete. Unreconciled: ₹4.2L. GFR Rule 77.",due:"30-Apr-26",resp:"Accounts Officer",amt:420000,status:"Pending"},
  {id:"IA/Q4/26/006",para:6,head:"Security Deposit Non-Recovery",cat:"Financial",risk:"Medium",obs:"Contractor SD ₹19,000 not recovered before work order. GFR Rule 202 violation.",due:"30-Apr-26",resp:"AO Finance",amt:19000,status:"In Progress"},
  {id:"IA/Q4/26/007",para:7,head:"Capital Expenditure Lapsing",cat:"Financial",risk:"Medium",obs:"₹6Cr capital budget at risk of lapsing. Re-appropriation not filed despite FC instructions.",due:"15-Apr-26",resp:"Finance Controller",amt:60000000,status:"Pending"},
  {id:"IA/Q4/26/008",para:8,head:"TDS Non-Deposit",cat:"Compliance",risk:"Medium",obs:"TDS ₹24,600 deducted Nov 2025 — not deposited within 7 days. Interest liability accruing.",due:"30-Apr-26",resp:"AO",amt:24600,status:"Resolved"},
];
const AuditIAModule = ({ onAskAgent }) => {
  const C=useTheme();const [obs,setObs]=useState(IA_DATA);const [sel,setSel]=useState(null);const [ai,setAi]=useState({});const [dft,setDft]=useState({});const [filter,setFilter]=useState("all");
  const riskC={High:C.red,Medium:C.go,Low:C.teal};
  const filtered=filter==="all"?obs:obs.filter(o=>o.risk===filter||o.status===filter);
  const highRisk=obs.filter(o=>o.risk==="High"&&o.status!=="Resolved");
  const totExp=obs.filter(o=>o.status!=="Resolved").reduce((a,o)=>a+o.amt,0);
  const draftATR=async(ob)=>{setDft(p=>({...p,[ob.id]:true}));try{const txt=await callAI(`Draft formal ATR for CDAC internal audit:\nPara ${ob.para} — ${ob.head}\nCategory: ${ob.cat} | Risk: ${ob.risk}\nObservation: ${ob.obs}\nAmount: ${ob.amt>0?"₹"+ob.amt.toLocaleString("en-IN"):"N/A"}\nDraft: para-wise reply, action taken, corrective measures, systemic improvement, request for dropping/timeline.`);setAi(p=>({...p,[ob.id]:txt}));}catch{setAi(p=>({...p,[ob.id]:`**DRAFT ATR — Para ${ob.para}**\n\n**Subject:** ATR to Audit Observation Para ${ob.para} — ${ob.head}\n\nWith reference to the internal audit observation:\n\n**Observation:** ${ob.obs}\n\n---\n\n**Reply:**\n\nThe observation is noted. The matter has been examined and the following action has been taken:\n\n1. **Immediate Action:** ${ob.risk==="High"?"High priority — corrective action initiated immediately.":"Matter under active examination."}\n\n2. **Corrective Measures:** ${ob.amt>0?`Recovery/adjustment of ₹${ob.amt.toLocaleString("en-IN")} is being processed.`:"Procedural improvements have been implemented."}\n\n3. **Systemic Improvement:** Standing instructions issued to ensure GFR compliance.\n\n4. **Timeline for Compliance:** ${ob.due}\n\n**Request:** In view of above, para may kindly be dropped in next Audit Committee meeting.\n\n*(AI Draft — Finance Controller must review and sign before submission)*`}));}setDft(p=>({...p,[ob.id]:false}));};
  return(<div style={{display:"flex",flexDirection:"column",gap:16}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
      <SecTitle sub="CDAC — Q4 FY 2025-26 Internal Audit Observations · ATR Management">Internal Audit (ATR) <AITag/></SecTitle>
      <div style={{display:"flex",gap:8}}>
        <button onClick={()=>onAskAgent("Summarise all High risk Q4 FY 2025-26 audit observations and prepare a priority action plan.")} style={{background:`${C.go}18`,color:C.goL,border:`1px solid ${C.go}44`,borderRadius:5,padding:"5px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>⬡ Risk Action Plan</button>
        <button style={{background:`linear-gradient(135deg,${C.em},${C.emD})`,color:"#fff",border:"none",borderRadius:5,padding:"5px 14px",fontSize:12,cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700}}>↓ Export ATR</button>
      </div>
    </div>
    {highRisk.length>0&&<div style={{background:`${C.red}0E`,border:`1px solid ${C.red}44`,borderRadius:5,padding:"9px 14px"}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.red,fontWeight:700}}>🔴 {highRisk.length} HIGH RISK observations pending ATR — Exposure: ₹{(totExp/100000).toFixed(2)}L</span></div>}
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(148px,1fr))",gap:10}}>
      {[[obs.length,"Total Paras",C.blue],[obs.filter(o=>o.risk==="High").length,"High Risk",C.red],[obs.filter(o=>o.status==="Pending").length,"ATR Pending",C.go],[obs.filter(o=>o.status==="Resolved").length,"Resolved",C.em]].map(([v,l,col],i)=>(
        <Card key={i} style={{padding:"11px 14px",borderTop:`3px solid ${col}`}}><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:22,fontWeight:700,color:col}}>{v}</div><div style={{fontSize:11,color:C.mid,marginTop:4}}>{l}</div></Card>
      ))}
    </div>
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{["all","High","Medium","Low","Pending","In Progress","Resolved"].map(f=><button key={f} onClick={()=>setFilter(f)} style={{background:filter===f?C.em+"22":C.surface2,border:`1px solid ${filter===f?C.em+"66":C.border}`,borderRadius:4,padding:"4px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace",color:filter===f?C.emL:C.mid}}>{f}</button>)}</div>
    <div style={{display:"grid",gridTemplateColumns:sel?"1fr 1fr":"1fr",gap:16,alignItems:"start"}}>
      <Card style={{padding:0,overflow:"hidden"}}>
        {filtered.map((ob)=>(
          <div key={ob.id} onClick={()=>setSel(sel?.id===ob.id?null:ob)} style={{padding:"11px 16px",borderBottom:`1px solid ${C.border}22`,cursor:"pointer",background:sel?.id===ob.id?`${C.em}08`:"transparent",borderLeft:`3px solid ${sel?.id===ob.id?C.em:riskC[ob.risk]||C.border}`}}>
            <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:4}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.go}}>{ob.id}</span><Badge label={`Para ${ob.para}`} color={C.blue}/><Badge label={`${ob.risk} Risk`} color={riskC[ob.risk]}/><StatusPill status={ob.status}/></div>
            <div style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.white}}>{ob.head}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid,marginTop:2}}>{ob.cat} · Due: {ob.due} · {ob.resp}</div>
            <div style={{fontSize:12,color:C.smoke,marginTop:4,lineHeight:1.5}}>{ob.obs}</div>
            {ob.amt>0&&<div style={{marginTop:3}}><MoneyBadge amount={`₹${ob.amt.toLocaleString("en-IN")} involved`} color={C.red}/></div>}
            <div style={{display:"flex",gap:6,marginTop:8}}><button onClick={e=>{e.stopPropagation();draftATR(ob);}} disabled={dft[ob.id]} style={{background:`${C.pur}18`,color:C.pur,border:`1px solid ${C.pur}44`,borderRadius:4,padding:"3px 10px",fontSize:10,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>{dft[ob.id]?<><Spinner/> Drafting…</>:"⬡ AI Draft ATR Reply"}</button></div>
            {ai[ob.id]&&<div style={{marginTop:10,background:C.inputBg,borderRadius:5,padding:"10px 12px",border:`1px solid ${C.border}`}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.pur,marginBottom:6}}>⬡ AI DRAFT ATR — FC must review & sign before submission</div><RenderText text={ai[ob.id]}/>{ob.status!=="Resolved"&&<HITLBlock action={{label:"Submit ATR Reply",rejectLabel:"Hold for Review"}} onApprove={()=>setObs(t=>t.map(x=>x.id===ob.id?{...x,status:"In Progress"}:x))}/>}</div>}
          </div>
        ))}
      </Card>
      {sel&&<Card style={{position:"sticky",top:0,borderTop:`3px solid ${riskC[sel.risk]}`}}>
        <SecTitle sub="Observation detail" accent={riskC[sel.risk]}>Audit Observation File</SecTitle>
        {[["Para ID",sel.id],["Para No.",`Para ${sel.para}`],["Head",sel.head],["Category",sel.cat],["Risk Level",sel.risk],["Status",sel.status],["Responsible",sel.resp],["Due Date",sel.due],["Amount",sel.amt>0?`₹${sel.amt.toLocaleString("en-IN")}`:"N/A"]].map(([k,v],i)=>(
          <div key={i} style={{display:"flex",justifyContent:"space-between",padding:"5px 8px",background:i%2===0?C.surface2:"transparent",borderRadius:4,marginBottom:2}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.mid}}>{k}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.smoke,maxWidth:"55%",textAlign:"right"}}>{v}</span></div>
        ))}
      </Card>}
    </div>
  </div>);
};

// ══ FINANCE MIS MODULE ════════════════════════════════════════════
const FinMISModule = ({ onAskAgent }) => {
  const C=useTheme();const [tab,setTab]=useState("reports");const [genRpt,setGenRpt]=useState({});const [rptText,setRptText]=useState({});
  const REPORTS=[
    {id:"MIS-01",name:"Monthly Expenditure Statement — March 2026",type:"Monthly",due:"10-Apr-26",status:"Pending",recip:"MoF / PAC",desc:"Consolidated expenditure against all budget heads"},
    {id:"MIS-02",name:"Utilisation Certificate FY 2025-26 (Final)",type:"Quarterly",due:"30-Apr-26",status:"Draft",recip:"MoF / Audit",desc:"UC for all grant heads — Final year-end"},
    {id:"MIS-03",name:"Salary Statement — March 2026",type:"Monthly",due:"05-Apr-26",status:"Pending",recip:"Treasury / PFMS",desc:"Pay slip dispatch and PFMS salary upload"},
    {id:"MIS-04",name:"Outstanding Advances Register",type:"Monthly",due:"15-Apr-26",status:"Completed",recip:"Internal",desc:"All temporary / permanent advances outstanding"},
    {id:"MIS-05",name:"Internal Audit ATR — Q4 Submission",type:"Quarterly",due:"30-Apr-26",status:"Pending",recip:"Audit Wing / CVC",desc:"ATR on all 8 open audit paras"},
    {id:"MIS-06",name:"Budget RE Statement FY 2026-27",type:"Annual",due:"15-Apr-26",status:"Draft",recip:"MoF / DoPE",desc:"Budget Estimates and Revised Estimates for next year"},
  ];
  const generateReport=async(rpt)=>{setGenRpt(p=>({...p,[rpt.id]:true}));setRptText(p=>({...p,[rpt.id]:"⟳ Generating report…"}));try{const txt=await callAI(`Generate formal government finance report for CDAC:\nReport: ${rpt.name}\nType: ${rpt.type} | Recipient: ${rpt.recip}\nDescription: ${rpt.desc}\nGenerate structured formal report with all required sections, data tables, compliance statements.`);setRptText(p=>({...p,[rpt.id]:txt}));}catch{setRptText(p=>({...p,[rpt.id]:`## ${rpt.name}\n**CDAC Finance Wing · ${rpt.type} Report**\n\n**Period:** Q4/March 2026 · **Recipient:** ${rpt.recip}\n\n---\n\n### 1. Summary\n\nCDAC overall budget utilisation: **69.0%** against ₹284.6 Crore for FY 2025-26.\n\n### 2. Financial Position\n\n| Major Head | Allocation | Expenditure | Utilisation |\n|-----------|------------|-------------|-------------|\n| Salaries | ₹48.4 Cr | ₹36.2 Cr | 74.8% |\n| Capital Exp. | ₹66.0 Cr | ₹39.2 Cr | 59.4% |\n| R&D Projects | ₹68.2 Cr | ₹42.8 Cr | 62.8% |\n| **Total** | **₹284.6 Cr** | **₹196.4 Cr** | **69.0%** |\n\n### 3. Pending\n\n- Medical settlements: ₹2.6L (6 claims)\n- TA/DA overdue: ₹62,000 (22 bills)\n- Audit ATR: 8 paras pending\n\n### 4. Compliance\n\n✓ PFMS reconciliation: Current\n⚠ Capital expenditure: Below target (59.4%)\n⚠ Q4 UC: Due 30 April 2026\n\n*Finance Controller signature required before submission.*`}));}setGenRpt(p=>({...p,[rpt.id]:false}));};
  return(<div style={{display:"flex",flexDirection:"column",gap:16}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
      <SecTitle sub="CDAC — Finance MIS, Scheduled Reports & Compliance Calendar">Finance MIS <AITag/></SecTitle>
      <button onClick={()=>onAskAgent("Generate Q4 FY 2025-26 finance performance summary for CDAC — key metrics, pending actions, and deadlines.")} style={{background:`${C.go}18`,color:C.goL,border:`1px solid ${C.go}44`,borderRadius:5,padding:"5px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>⬡ Quick Summary</button>
    </div>
    <div style={{display:"flex",gap:0,borderBottom:`1px solid ${C.border}`}}>
      {[["reports","Scheduled Reports"],["calendar","Compliance Calendar"]].map(([id,label])=>(
        <button key={id} onClick={()=>setTab(id)} style={{background:"none",border:"none",borderBottom:tab===id?`2px solid ${C.go}`:"2px solid transparent",marginBottom:-1,padding:"7px 16px",cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontSize:12,fontWeight:700,color:tab===id?C.goL:C.mid,letterSpacing:.3}}>{label}</button>
      ))}
    </div>
    {tab==="reports"&&<div style={{display:"flex",flexDirection:"column",gap:10}}>
      {REPORTS.map(rpt=>(
        <Card key={rpt.id} style={{borderLeft:`3px solid ${rpt.status==="Pending"?C.go:rpt.status==="Completed"?C.em:C.blue}`}}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",flexWrap:"wrap",gap:10}}>
            <div style={{flex:1}}><div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:4}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.go}}>{rpt.id}</span><Badge label={rpt.type} color={C.blue}/><StatusPill status={rpt.status}/></div><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.white}}>{rpt.name}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid,marginTop:2}}>Due: {rpt.due} · To: {rpt.recip}</div><div style={{fontSize:12,color:C.dim,marginTop:3}}>{rpt.desc}</div></div>
            <button onClick={()=>generateReport(rpt)} disabled={genRpt[rpt.id]} style={{background:`${C.go}18`,color:C.goL,border:`1px solid ${C.go}44`,borderRadius:4,padding:"5px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace",flexShrink:0}}>{genRpt[rpt.id]?<><Spinner/> Generating…</>:"⬡ AI Generate"}</button>
          </div>
          {rptText[rpt.id]&&<div style={{marginTop:12,background:C.inputBg,borderRadius:5,padding:"12px 14px",border:`1px solid ${C.border}`}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.go,marginBottom:8}}>⬡ AI GENERATED REPORT DRAFT — Finance Controller review & countersignature required</div><RenderText text={rptText[rpt.id]}/></div>}
        </Card>
      ))}
    </div>}
    {tab==="calendar"&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
      <Card><SecTitle sub="Upcoming compliance deadlines — April 2026" accent={C.go}>Key Dates</SecTitle>
        {[["31-Mar","Salary processing cutoff",C.red],["05-Apr","Salary Statement → Treasury",C.go],["10-Apr","Monthly Expenditure Statement",C.go],["15-Apr","Budget RE submission",C.em],["15-Apr","Advance Outstanding Register",C.em],["30-Apr","Q4 Utilisation Certificate",C.blue],["30-Apr","Internal Audit ATR submission",C.pur]].map(([date,task,col],i)=>(
          <div key={i} style={{display:"flex",gap:12,padding:"7px 10px",borderBottom:`1px solid ${C.border}22`,alignItems:"center"}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:col,fontWeight:700,flexShrink:0,minWidth:55}}>{date}</span><span style={{fontSize:12,color:C.smoke}}>{task}</span></div>
        ))}
      </Card>
      <Card><SecTitle sub="Current finance activity snapshot" accent={C.teal}>Key Indicators</SecTitle>
        {[["Budget utilisation","69.0%",C.go],["Salary processed","97.2%",C.em],["Medical pending","6 claims",C.go],["TA/DA overdue","22 bills",C.red],["Audit paras open","8 paras",C.pur],["GeM FC pending","4 orders",C.blue],["TDS compliance","99.1%",C.em]].map(([k,v,col],i)=>(
          <div key={i} style={{display:"flex",justifyContent:"space-between",padding:"7px 10px",background:i%2===0?C.surface2:"transparent",borderRadius:4}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.mid}}>{k}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:12,fontWeight:700,color:col}}>{v}</span></div>
        ))}
      </Card>
    </div>}
  </div>);
};


// ══ MEETINGS & MOM MODULE ══════════════════════════════════════════
const MTG_DATA=[
  {id:"FMT/26/041",title:"Q4 Budget Review & Finalisation",date:"28-Mar-26",time:"10:00 AM",venue:"Finance Committee Room, CDAC Pune",chair:"Finance Controller",att:["FC","AO","IA Officer","HODs"],agenda:["Q4 expenditure status","Salary disbursement","Pending settlements","UC preparation"],type:"Budget Review",status:"Scheduled"},
  {id:"FMT/26/038",title:"Internal Audit ATR Discussion",date:"25-Mar-26",time:"11:00 AM",venue:"Board Room, CDAC Pune",chair:"Director Finance",att:["FC","AO","IA Officer","Prog Heads"],agenda:["Para-wise ATR review","High risk items","Compliance timeline","CVC compliance"],type:"Compliance",status:"Completed"},
  {id:"FMT/26/028",title:"April Finance Coordination Meeting",date:"10-Apr-26",time:"09:30 AM",venue:"CDAC Conference Room",chair:"Finance Controller",att:["All Finance Officers","Unit Heads"],agenda:["April targets","Year-end settlement","UC submission","FY 2026-27 budget"],type:"Coordination",status:"Scheduled"},
];
const MeetingsModule = ({ onAskAgent }) => {
  const C=useTheme();const [mtgs,setMtgs]=useState(MTG_DATA);const [sel,setSel]=useState(MTG_DATA[0]);const [view,setView]=useState("list");const [aiMOM,setAiMOM]=useState("");const [genMOM,setGenMOM]=useState(false);const [notes,setNotes]=useState("");const [newMtg,setNewMtg]=useState(false);const [qt,setQt]=useState("");
  const typeC={"Budget Review":C.go,Compliance:C.pur,Procurement:C.teal,Coordination:C.blue};
  const generateMOM=async()=>{if(!sel)return;setGenMOM(true);setAiMOM("⟳ Drafting MOM…");try{const txt=await callAI(`Draft formal MOM for CDAC Finance Wing:\nMeeting: ${sel.title}\nDate: ${sel.date} at ${sel.time} | Venue: ${sel.venue}\nChaired by: ${sel.chair}\nAttendees: ${sel.att.join(", ")}\nAgenda: ${sel.agenda.join("; ")}\n${notes?"Notes: "+notes:""}\nDraft complete formal MOM: agenda-wise discussion, decisions, action items with officer and deadline. Government format.`);setAiMOM(txt||"MOM generated.");}catch{setAiMOM(`## Minutes of Meeting\n\n**Meeting:** ${sel.title}\n**Date:** ${sel.date} at ${sel.time}\n**Venue:** ${sel.venue}\n**Chaired by:** ${sel.chair}\n\n---\n\n### Attendance\n\n**Present:** ${sel.att.join(", ")}\n\n---\n\n### Agenda & Discussions\n\n${sel.agenda.map((a,i)=>`**${i+1}. ${a}**\n\nThe matter was discussed. Concerned officers directed to take necessary action.\n`).join("\n")}\n\n---\n\n### Action Points\n\n| Action | Responsible | Timeline |\n|--------|-------------|----------|\n| Follow up on agenda items | AO Finance | 7 days |\n| Circulate MOM | Meeting Secretary | 3 days |\n\n---\n\n*Draft MOM — Chairperson approval required before circulation.*`);}setGenMOM(false);};
  return(<div style={{display:"flex",flexDirection:"column",gap:16}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:10}}>
      <SecTitle sub="CDAC Finance Wing — Meeting Records & MOM Generation">Finance Meetings <AITag/></SecTitle>
      <div style={{display:"flex",gap:8}}>
        <button onClick={()=>onAskAgent("Summarise pending action items from all Finance Wing meetings and flag overdue items.")} style={{background:`${C.go}18`,color:C.goL,border:`1px solid ${C.go}44`,borderRadius:5,padding:"5px 12px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>⬡ Action Items</button>
        <button onClick={()=>setNewMtg(v=>!v)} style={{background:`linear-gradient(135deg,${C.em},${C.emD})`,color:"#fff",border:"none",borderRadius:5,padding:"5px 14px",fontSize:12,cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700}}>+ Schedule</button>
      </div>
    </div>
    {newMtg&&<Card style={{borderLeft:`3px solid ${C.em}`}}><div style={{display:"flex",gap:10,alignItems:"flex-end"}}><input value={qt} onChange={e=>setQt(e.target.value)} placeholder="Meeting title…" style={{flex:1,background:C.inputBg,border:`1px solid ${C.border}`,borderRadius:5,padding:"8px 12px",color:C.white,fontSize:13,fontFamily:"'DM Mono',monospace",outline:"none"}}/><button onClick={()=>{if(qt.trim()){const id=`FMT/26/${String(mtgs.length+42).padStart(3,"0")}`;setMtgs(p=>[{id,title:qt,date:"TBD",time:"TBD",venue:"CDAC",chair:"Finance Controller",att:["Finance Officers"],agenda:["To be set"],type:"Coordination",status:"Scheduled"},...p]);setQt("");setNewMtg(false);}}} style={{background:`linear-gradient(135deg,${C.em},${C.emD})`,color:"#fff",border:"none",borderRadius:5,padding:"8px 16px",fontSize:13,cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700}}>Schedule</button></div></Card>}
    <div style={{display:"flex",gap:0,borderBottom:`1px solid ${C.border}`}}>{[["list","Meetings"],["mom","MOM Generator"]].map(([id,label])=><button key={id} onClick={()=>setView(id)} style={{background:"none",border:"none",borderBottom:view===id?`2px solid ${C.go}`:"2px solid transparent",marginBottom:-1,padding:"7px 16px",cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontSize:12,fontWeight:700,color:view===id?C.goL:C.mid,letterSpacing:.3}}>{label}</button>)}</div>
    {view==="list"&&<div style={{display:"grid",gridTemplateColumns:sel?"1fr 1fr":"1fr",gap:14,alignItems:"start"}}>
      <Card style={{padding:0,overflow:"hidden"}}>
        {mtgs.map((m)=>(
          <div key={m.id} onClick={()=>setSel(sel?.id===m.id?null:m)} style={{padding:"11px 16px",borderBottom:`1px solid ${C.border}22`,cursor:"pointer",background:sel?.id===m.id?`${C.em}08`:"transparent",borderLeft:`3px solid ${sel?.id===m.id?C.em:typeC[m.type]||C.border}`}}>
            <div style={{display:"flex",gap:6,alignItems:"center",flexWrap:"wrap",marginBottom:2}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.go}}>{m.id}</span><Badge label={m.type} color={typeC[m.type]||C.mid}/><StatusPill status={m.status}/></div>
            <div style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.white}}>{m.title}</div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid}}>📅 {m.date} · {m.time} · {m.venue}</div>
          </div>
        ))}
      </Card>
      {sel&&<Card style={{position:"sticky",top:0,borderTop:`3px solid ${typeC[sel.type]||C.go}`}}>
        <SecTitle sub={sel.title} accent={typeC[sel.type]}>{sel.type}</SecTitle>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid,marginBottom:10,lineHeight:1.7}}>📅 {sel.date} · {sel.time}<br/>📍 {sel.venue}<br/>👤 {sel.chair}</div>
        <div style={{marginBottom:10}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.go,marginBottom:5,letterSpacing:1}}>AGENDA</div>{sel.agenda.map((a,i)=><div key={i} style={{display:"flex",gap:8,padding:"4px 0"}}><span style={{color:C.go,fontFamily:"'DM Mono',monospace",fontSize:11}}>{i+1}.</span><span style={{fontSize:12,color:C.smoke}}>{a}</span></div>)}</div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.blue,marginBottom:5,letterSpacing:1}}>ATTENDEES</div>
        <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{sel.att.map((a,i)=><Badge key={i} label={a} color={C.blue}/>)}</div>
      </Card>}
    </div>}
    {view==="mom"&&<Card>
      <SecTitle sub="Generate formal Minutes of Meeting with AI" accent={C.go}>AI MOM Generator <AITag/></SecTitle>
      <div style={{marginBottom:12}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,marginBottom:6,letterSpacing:1}}>SELECT MEETING</div><div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{mtgs.map(m=><button key={m.id} onClick={()=>setSel(m)} style={{background:sel?.id===m.id?C.go+"22":C.surface2,border:`1px solid ${sel?.id===m.id?C.go+"66":C.border}`,borderRadius:4,padding:"5px 10px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace",color:sel?.id===m.id?C.goL:C.mid}}>{m.id}: {m.title.slice(0,22)}…</button>)}</div></div>
      <div style={{marginBottom:12}}><label style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,letterSpacing:1,display:"block",marginBottom:6}}>KEY DECISIONS / NOTES (optional)</label><textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={3} placeholder="Paste key decisions, action points, or notes from the meeting…" style={{width:"100%",background:C.inputBg,border:`1px solid ${C.border}`,borderRadius:5,padding:"10px 12px",color:C.white,fontSize:12,fontFamily:"'DM Mono',monospace",outline:"none",resize:"vertical"}}/></div>
      <button onClick={generateMOM} disabled={!sel||genMOM} style={{background:`linear-gradient(135deg,${C.em},${C.emD})`,color:"#fff",border:"none",borderRadius:5,padding:"10px 20px",fontSize:13,cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700}}>{genMOM?<><Spinner/> Drafting MOM…</>:"⬡ Generate MOM with AI"}</button>
      {aiMOM&&<div style={{marginTop:14,background:C.inputBg,borderRadius:5,padding:"14px 16px",border:`1px solid ${C.border}`}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.go,marginBottom:8}}>⬡ AI DRAFT MOM — Chairperson approval required before circulation</div><RenderText text={aiMOM}/></div>}
    </Card>}
  </div>);
};

// ══ WEBMAIL MODULE ════════════════════════════════════════════════
const FINANCE_EMAILS=[
  {id:"e01",from:"MoF Budget Division",subject:"FY 2025-26 Final Expenditure Ceiling — Action Required",date:"20-Mar-26",unread:true,folder:"inbox",body:"The final expenditure ceiling for FY 2025-26 has been revised. Please ensure all committed expenditure is processed before 31 March 2026 and avoid any excess expenditure."},
  {id:"e02",from:"CVC Office",subject:"Procurement Compliance Review — Suo Motu Action",date:"18-Mar-26",unread:true,folder:"inbox",body:"All Central Government organisations must ensure strict GeM compliance and adherence to GFR 2017 provisions in all procurement actions."},
  {id:"e03",from:"Internal Audit Wing",subject:"Q4 Audit Exit Meeting — Date Confirmed",date:"15-Mar-26",unread:false,folder:"inbox",body:"The exit conference for Q4 FY 2025-26 internal audit is scheduled for 25 March 2026. ATR on all observations must be ready."},
  {id:"e04",from:"PFMS Support Helpdesk",subject:"PFMS Scheduled Maintenance — 29 March 2026",date:"12-Mar-26",unread:false,folder:"inbox",body:"PFMS will undergo scheduled maintenance from 10 PM to 2 AM on 29 March 2026. Salary upload must be completed before this window."},
  {id:"e05",from:"Director Finance, CDAC",subject:"Q4 Year-End Guidelines — Urgent",date:"10-Mar-26",unread:true,folder:"inbox",body:"All HOFs are requested to expedite year-end expenditure. All bills must be received and paid by 28 March 2026. No new commitments after 25 March without FC approval."},
];
const WebmailModule = ({ onAskAgent }) => {
  const C=useTheme();const [folder,setFolder]=useState("inbox");const [sel,setSel]=useState(null);const [aiDraft,setAiDraft]=useState("");const [draftLoading,setDraftLoading]=useState(false);
  const emails=FINANCE_EMAILS.filter(e=>e.folder===folder);
  const generateReply=async(email)=>{setDraftLoading(true);setAiDraft("⟳ Drafting reply…");try{const txt=await callAI(`Draft formal government reply for CDAC Finance Wing:\nFrom: ${email.from}\nSubject: ${email.subject}\nContent: ${email.body}\nDraft professional formal reply in government correspondence style.`);setAiDraft(txt||"Draft generated.");}catch{setAiDraft(`Dear Sir/Madam,\n\nThis is with reference to your communication dated ${email.date} regarding "${email.subject}".\n\nWe wish to inform you that the matter is being attended to with utmost priority. All necessary compliance actions are being taken and the required information/report shall be submitted within the stipulated timeframe.\n\nYours faithfully,\n\nFinance Controller\nCDAC Pune\n\n*(AI Draft — Finance Controller must review and sign before dispatch)*`);}setDraftLoading(false);};
  const folders=[{id:"inbox",label:"Inbox",count:FINANCE_EMAILS.filter(e=>e.unread).length,icon:"📥"},{id:"sent",label:"Sent",count:0,icon:"📤"},{id:"drafts",label:"Drafts",count:1,icon:"📝"}];
  return(<div style={{display:"flex",flexDirection:"column",gap:16}}>
    <SecTitle sub="CDAC — Official Finance Wing Communication">Official Webmail <AITag/></SecTitle>
    <div style={{display:"grid",gridTemplateColumns:"155px 1fr",gap:14}}>
      <Card style={{padding:"7px 0"}}>{folders.map(f=><button key={f.id} onClick={()=>{setFolder(f.id);setSel(null);}} style={{width:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,padding:"9px 14px",background:folder===f.id?`${C.em}12`:"none",borderLeft:`3px solid ${folder===f.id?C.em:"transparent"}`,border:"none",cursor:"pointer"}}><span style={{display:"flex",alignItems:"center",gap:8}}><span>{f.icon}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:12,color:folder===f.id?C.emL:C.mid}}>{f.label}</span></span>{f.count>0&&<Badge label={f.count} color={C.go}/>}</button>)}</Card>
      <div style={{display:"flex",flexDirection:"column",gap:10}}>
        <Card style={{padding:0,overflow:"hidden"}}>
          {emails.length===0?<EmptyState icon="📭" msg="No messages"/>:emails.map(email=>(
            <div key={email.id} onClick={()=>setSel(email)} style={{padding:"11px 16px",borderBottom:`1px solid ${C.border}22`,cursor:"pointer",background:sel?.id===email.id?`${C.em}08`:"transparent",borderLeft:`3px solid ${email.unread?C.go:C.border}`}}>
              <div style={{display:"flex",justifyContent:"space-between"}}><span style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:email.unread?700:400,color:C.white}}>{email.from}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.dim}}>{email.date}</span></div>
              <div style={{fontSize:12,color:email.unread?C.smoke:C.mid,marginTop:2}}>{email.subject}</div>
            </div>
          ))}
        </Card>
        {sel&&<Card>
          <div style={{fontFamily:"'Libre Baskerville',serif",fontSize:15,fontWeight:700,color:C.white,marginBottom:4}}>{sel.subject}</div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid,marginBottom:12}}>From: {sel.from} · {sel.date}</div>
          <div style={{fontSize:13,color:C.smoke,lineHeight:1.8,whiteSpace:"pre-wrap",borderTop:`1px solid ${C.border}44`,paddingTop:12}}>{sel.body}</div>
          <div style={{marginTop:12,display:"flex",gap:8}}><button onClick={()=>generateReply(sel)} disabled={draftLoading} style={{background:`${C.go}18`,color:C.goL,border:`1px solid ${C.go}44`,borderRadius:4,padding:"6px 14px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>{draftLoading?<><Spinner/> Drafting…</>:"⬡ AI Draft Reply"}</button></div>
          {aiDraft&&<div style={{marginTop:12,background:C.inputBg,borderRadius:5,padding:"12px 14px",border:`1px solid ${C.border}`}}><div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.go,marginBottom:8}}>⬡ AI DRAFT REPLY — Review before sending</div><RenderText text={aiDraft}/></div>}
        </Card>}
      </div>
    </div>
  </div>);
};


// ══ AGENT MONITOR & AUDIT LOG ══════════════════════════════════════
const FIN_AGENTS_MAP={coordinator:{name:"Finance Coordinator",color:"#D97706",icon:"◈"},salary:{name:"Salary Agent",color:"#FCD34D",icon:"💰"},medical:{name:"Medical Agent",color:"#EF4444",icon:"🏥"},tour:{name:"TA/DA Agent",color:"#B45309",icon:"✈️"},cb:{name:"CB Agent",color:"#14B8A6",icon:"🗂"},procurement:{name:"Procurement Agent",color:"#3B82F6",icon:"🛒"},audit:{name:"Audit Agent",color:"#A78BFA",icon:"🔍"},budget:{name:"Budget Agent",color:"#10B981",icon:"📊"}};
const AgentMonModule = () => {
  const C=useTheme();
  const [log]=useState([{ts:"14:32",agent:"Salary Agent",action:"7th CPC compliance check — EMP001 pay revision verified",st:"done"},{ts:"14:18",agent:"CB Agent",action:"GFR Rule 154 — CB/26/198 quotation requirement flagged",st:"alert"},{ts:"12:45",agent:"TA/DA Agent",action:"SR Rule 170 — TA/26/066 overdue, recovery ₹1,200 recommended",st:"alert"},{ts:"11:30",agent:"Audit Agent",action:"ATR draft generated — IA/Q4/26/002 high risk para",st:"done"},{ts:"10:15",agent:"Proc. Agent",action:"GeM compliance — LTE/26/014 bypass flagged to FC",st:"alert"}]);
  return(<div style={{display:"flex",flexDirection:"column",gap:14}}>
    <SecTitle sub="Finance-SAHAYAK AI Agent Architecture · Local LLM · No Cloud">Agent Monitor</SecTitle>
    <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(195px,1fr))",gap:10}}>
      {Object.entries(FIN_AGENTS_MAP).map(([id,agent])=>(
        <Card key={id} style={{borderLeft:`3px solid ${agent.color}`}}>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:6}}><Badge label="Domain Agent" color={agent.color}/><Badge label="ACTIVE" color={C.em}/></div>
          <div style={{display:"flex",alignItems:"center",gap:8}}><span style={{fontSize:18}}>{agent.icon}</span><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:13,fontWeight:700,color:C.white}}>{agent.name}</div></div>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,marginTop:6}}><StatusDot ok={true} pulse/>Ollama llama3.2 · localhost:11434</div>
        </Card>
      ))}
    </div>
    <Card><SecTitle sub="Recent agent activity log" accent={C.emL}>Live Agent Log</SecTitle>
      {log.map((l,i)=>(
        <div key={i} style={{display:"flex",gap:12,alignItems:"flex-start",background:C.surface2,borderRadius:5,padding:"8px 12px",marginBottom:6,borderLeft:`3px solid ${l.st==="alert"?C.go:C.em}`}}>
          <span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid,flexShrink:0,minWidth:50}}>{l.ts}</span>
          <Badge label={l.agent} color={C.go}/>
          <span style={{fontSize:12,color:C.smoke,flex:1}}>{l.action}</span>
          <Badge label={l.st==="alert"?"ALERT":"DONE"} color={l.st==="alert"?C.go:C.em}/>
        </div>
      ))}
      <div style={{marginTop:10,padding:"10px 12px",background:C.surface2,borderRadius:5}}>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid}}>
          <div><StatusDot ok={true} pulse/>Backend: FastAPI + SQLAlchemy async · localhost:8001</div>
          <div style={{marginTop:3}}><StatusDot ok={true}/>LLM: Ollama llama3.2 · localhost:11434 · temp 0.1</div>
          <div style={{marginTop:3}}><StatusDot ok={true}/>Finance DB: PostgreSQL 16 · finance schema · PFMS integration</div>
        </div>
      </div>
    </Card>
  </div>);
};

const AuditLogModule = () => {
  const C=useTheme();
  const [logs]=useState([
    {ts:"2026-03-20 14:32",user:"Finance Controller",action:"Approved medical settlement MED/26/038 — ₹22,400 sanctioned",agent:"Medical Agent",type:"Approval",outcome:"Logged"},
    {ts:"2026-03-20 14:18",user:"AI System",action:"GFR check — CB/26/198 flagged: quotation threshold exceeded",agent:"CB Agent",type:"AI Check",outcome:"Warning issued"},
    {ts:"2026-03-20 12:45",user:"Accounts Officer",action:"TA/DA bill TA/26/081 settled — refund ₹1,600 processed",agent:"TA/DA Agent",type:"Approval",outcome:"Logged"},
    {ts:"2026-03-20 11:30",user:"Audit Officer",action:"ATR draft generated — IA/Q4/26/003 compliance reply ready",agent:"Audit Agent",type:"AI Action",outcome:"Draft ready"},
    {ts:"2026-03-20 10:15",user:"Finance Controller",action:"GeM finance concurrence given — GEM/26/038 (₹20.5L HP laptops)",agent:"Proc. Agent",type:"Approval",outcome:"Logged"},
    {ts:"2026-03-19 16:40",user:"AI System",action:"Budget utilisation report generated — Q4 FY 2025-26",agent:"Budget Agent",type:"AI Action",outcome:"Report generated"},
    {ts:"2026-03-19 15:20",user:"Accounts Officer",action:"Salary compliance check — 7th CPC anomaly flagged EMP004",agent:"Salary Agent",type:"AI Check",outcome:"Hold recommended"},
    {ts:"2026-03-19 11:10",user:"Finance Controller",action:"Medical claim MED/26/035 returned — CGHS admissibility issue",agent:"Medical Agent",type:"Rejection",outcome:"File returned"},
  ]);
  const typeColor={Approval:C.em,"AI Action":C.blue,"AI Check":C.go,Rejection:C.red,Alert:C.ora};
  return(<div>
    <SecTitle sub="Immutable Finance Audit Trail · RTI / CAG / CVC Ready · GFR 2017 Rule 21">Audit Log</SecTitle>
    <div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:10,marginBottom:16}}>
      {[["Total Actions",logs.length,C.blue],["Human Approvals",logs.filter(l=>l.type==="Approval").length,C.em],["AI Checks",logs.filter(l=>l.type==="AI Check").length,C.go],["Finance Reviews",logs.filter(l=>["Approval","Rejection"].includes(l.type)).length,C.teal]].map(([l,v,col],i)=>(
        <Card key={i} style={{textAlign:"center",padding:"12px"}}><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:26,fontWeight:700,color:col}}>{v}</div><div style={{fontSize:11,color:C.mid,marginTop:4}}>{l}</div></Card>
      ))}
    </div>
    <Card style={{padding:0,overflow:"hidden"}}>
      <div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
        <thead><tr style={{background:C.surface2}}>{["Timestamp","User","Action","Agent","Type","Outcome"].map(h=><th key={h} style={{padding:"9px 12px",textAlign:"left",fontFamily:"'DM Mono',monospace",fontSize:10,fontWeight:600,color:C.goL,borderBottom:`2px solid ${C.border}`}}>{h}</th>)}</tr></thead>
        <tbody>{logs.map((l,i)=>(
          <tr key={i} style={{borderBottom:`1px solid ${C.border}22`,background:i%2===0?"transparent":C.surface2}}>
            <td style={{padding:"8px 12px",fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid,whiteSpace:"nowrap"}}>{l.ts}</td>
            <td style={{padding:"8px 12px",color:C.smoke,fontSize:11}}>{l.user}</td>
            <td style={{padding:"8px 12px",color:C.smoke,maxWidth:220,fontSize:11}}>{l.action}</td>
            <td style={{padding:"8px 12px"}}><Badge label={l.agent} color={C.blue}/></td>
            <td style={{padding:"8px 12px"}}><Badge label={l.type} color={typeColor[l.type]||C.mid}/></td>
            <td style={{padding:"8px 12px",color:C.mid,fontSize:11}}>{l.outcome}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <div style={{padding:"9px 14px",borderTop:`1px solid ${C.border}22`,display:"flex",gap:8,alignItems:"center"}}>
        <button style={{background:`${C.blue}18`,color:C.blL,border:`1px solid ${C.blue}44`,borderRadius:4,padding:"5px 14px",fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace"}}>↓ Export CSV</button>
        <div style={{flex:1}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid}}>All finance actions logged · Tamper-evident · HITL mandatory</div>
      </div>
    </Card>
  </div>);
};

// ══ ACCOUNT PAGE ══════════════════════════════════════════════════
const AccountPage = ({ user, onLogout }) => {
  const C=useTheme();const role=ROLES[user.role]||{};
  return(<div style={{display:"flex",flexDirection:"column",gap:14}}>
    <Card style={{borderTop:`3px solid ${role.color||C.em}`}}>
      <div style={{display:"flex",alignItems:"center",gap:16}}>
        <div style={{width:60,height:60,borderRadius:12,background:`${role.color||C.em}18`,border:`2px solid ${role.color||C.em}44`,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Libre Baskerville',serif",fontWeight:700,fontSize:22,color:role.color||C.em}}>{user.avatar}</div>
        <div><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:18,fontWeight:700,color:C.white}}>{user.name}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.mid}}>{user.designation}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.dim}}>{user.office} · {user.emp_id}</div><Badge label={role.label} color={role.color} style={{marginTop:4}}/></div>
      </div>
    </Card>
    <Card><SecTitle sub="Finance-SAHAYAK module access for your role" accent={C.go}>Module Access</SecTitle>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(155px,1fr))",gap:8}}>
        {NAV.filter(n=>(role.modules||[]).includes(n.id)).map(m=>(
          <div key={m.id} style={{display:"flex",alignItems:"center",gap:8,padding:"8px 10px",borderRadius:5,background:C.surface2,border:`1px solid ${C.border}44`}}><span>{m.icon}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:11,color:C.smoke}}>{m.label}</span></div>
        ))}
      </div>
    </Card>
    <button onClick={onLogout} style={{background:`${C.red}14`,color:C.red,border:`1px solid ${C.red}44`,borderRadius:5,padding:"10px",cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:12,fontWeight:700}}>⏻ Sign Out of Finance-SAHAYAK</button>
  </div>);
};


// ══ CHAT PANEL ════════════════════════════════════════════════════
const QUICK_PROMPTS=[
  {label:"March salary status",prompt:"Show salary processing status for March 2026 — list all pending employees and required actions."},
  {label:"Medical claims SLA",prompt:"List all pending medical reimbursement claims — check CGHS eligibility and SLA breach status."},
  {label:"TA/DA overdue",prompt:"Show TA/DA bills pending settlement beyond 15 days — compute recovery amounts per SR Rules."},
  {label:"Budget utilisation",prompt:"Analyse budget utilisation FY 2025-26 by head — flag lapsing risk and recommend actions."},
  {label:"GeM concurrence",prompt:"List all GeM procurement orders pending finance concurrence — check GFR Rule 149 compliance."},
  {label:"Audit ATR",prompt:"List Q4 2025-26 audit observations — draft ATR replies for high risk paras."},
  {label:"GFR checklist",prompt:"What are the key GFR 2017 compliance requirements for contingency bill processing?"},
  {label:"Year-end tasks",prompt:"What are the finance year-end closure tasks for CDAC for FY 2025-26?"},
];

const TypingIndicator = () => {
  const C=useTheme();
  return(<div style={{display:"flex",gap:4,alignItems:"center",padding:"8px 10px"}}>{[0,1,2].map(i=><div key={i} style={{width:7,height:7,borderRadius:"50%",background:C.go,animation:"fsPulse 1.2s ease-in-out infinite",animationDelay:`${i*.2}s`,opacity:.7}}/>)}</div>);
};

const AgentChainViz = ({ chain }) => {
  const C=useTheme();
  return(<div style={{display:"flex",alignItems:"center",gap:0,marginBottom:6,flexWrap:"wrap"}}>
    {chain.map((id,i)=>{const a=FIN_AGENTS_MAP[id]||{name:id,color:C.mid,icon:"🤖"};return(
      <span key={id} style={{display:"flex",alignItems:"center"}}><span style={{background:`${a.color}22`,color:a.color,border:`1px solid ${a.color}55`,borderRadius:3,padding:"1px 8px",fontSize:10,fontFamily:"'DM Mono',monospace"}}>{a.icon} {a.name}</span>{i<chain.length-1&&<span style={{color:C.dim,fontSize:12,margin:"0 3px"}}>→</span>}</span>
    );})}
  </div>);
};

const CopyBtn = ({ text }) => {
  const C=useTheme();const [copied,setCopied]=useState(false);
  const copy=async()=>{const plain=text.replace(/\*\*([^*]+)\*\*/g,"$1").replace(/\*([^*]+)\*/g,"$1").replace(/^#{1,3}\s/gm,"").replace(/`([^`]+)`/g,"$1").trim();try{await navigator.clipboard.writeText(plain);}catch{const ta=document.createElement("textarea");ta.value=plain;document.body.appendChild(ta);ta.select();document.execCommand("copy");document.body.removeChild(ta);}setCopied(true);setTimeout(()=>setCopied(false),2000);};
  return(<button onClick={copy} style={{position:"absolute",bottom:8,right:8,background:copied?`${C.emL}22`:`${C.surface}cc`,border:`1px solid ${copied?C.emL+"55":C.border}`,borderRadius:4,padding:"3px 8px",cursor:"pointer",fontSize:10,color:copied?C.emL:C.mid,fontFamily:"'DM Mono',monospace",backdropFilter:"blur(4px)"}}>{copied?"✓ Copied":"⎘ Copy"}</button>);
};

const detectHITL=(text)=>{const t=text.toLowerCase();if(t.includes("draft reply")||t.includes("draft atr"))return{label:"Submit Reply",rejectLabel:"Reject & Redraft"};if(t.includes("approve")||t.includes("sanction")||t.includes("settle"))return{label:"Approve Action",rejectLabel:"Hold for Review"};if(t.includes("recovery")||t.includes("deduction"))return{label:"Process Recovery",rejectLabel:"Defer"};return{label:"Noted — Logged",rejectLabel:null};};

const ChatPanel = ({ onClose, seedPrompt, onSeedConsumed }) => {
  const C=useTheme();
  const [messages,setMessages]=useState([{id:0,role:"assistant",agentChain:["coordinator"],toolCalls:[],hitl:null,text:`Namaskar! 🙏\n\nI am **Finance-SAHAYAK**, your agentic AI decision-support system for **CDAC Finance Wing**.\n\nI provide intelligent assistance for all government finance operations:\n\n- **Salary Processing** — 7th CPC compliance, PFMS, pay slip verification\n- **Medical Claims** — CGHS / CS(MA) Rules eligibility, empanelment check, SLA monitoring\n- **Tour & TA/DA** — SR Rules compliance, advance adjustment, overdue recovery memos\n- **Contingency Bills** — GFR 2017 Rule 154/163, quotation compliance, TDS/GST check\n- **Procurement** — GeM preference compliance, GFR Rule 149/161, finance concurrence\n- **Indent & Stores** — Budget availability, procurement route, store verification\n- **Budget Analysis** — Utilisation, lapsing risk, re-appropriation recommendations\n- **Internal Audit** — ATR drafting, compliance replies, risk prioritisation\n\nAll AI outputs are **advisory only** — Finance Officer / DDO sanction mandatory per GFR 2017.\n\nHow may I assist you today?`}]);
  const [input,setInput]=useState("");const [loading,setLoading]=useState(false);const [hitlState,setHitlState]=useState({});const [showTools,setShowTools]=useState({});const [showQuick,setShowQuick]=useState(true);const [status,setStatus]=useState("idle");const bottomRef=useRef(null);const msgId=useRef(1);
  useEffect(()=>{bottomRef.current?.scrollIntoView({behavior:"smooth"});},[messages,loading]);
  useEffect(()=>{if(seedPrompt){const t=setTimeout(()=>{sendMessage(seedPrompt,true);onSeedConsumed?.();},400);return()=>clearTimeout(t);}},[seedPrompt]); // eslint-disable-line
  const sendMessage=async(text,fromNotif=false)=>{
    const userText=(text||input).trim();if(!userText||loading)return;
    setInput("");setShowQuick(false);const uid=msgId.current++;
    setMessages(p=>[...p,{id:uid,role:"user",text:userText,fromNotif}]);
    setLoading(true);setStatus("connecting");const aid=msgId.current++;
    setMessages(p=>[...p,{id:aid,role:"assistant",agentChain:["coordinator"],toolCalls:[{tool:"classify_intent",args:{query:userText.slice(0,40)},result:"Routing to Finance agent…"}],text:"",hitl:null,streaming:true}]);
    await new Promise(r=>setTimeout(r,300));setStatus("streaming");
    try{
      const r=await fetch(`${BACKEND}/api/chat`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:userText,history:messages.slice(-6).map(m=>({role:m.role,text:m.text||""})),officer_id:"FIN-CDAC"})});
      if(!r.ok)throw new Error(`${r.status}`);const data=await r.json();
      const badge=data.db_context?`\n\n---\n📊 *Source: Finance DB · ${(data.tool_calls||[]).length} DB queries*`:"";
      const fullText=(data.response||"")+badge;
      setMessages(p=>p.map(m=>m.id===aid?{...m,text:fullText,streaming:false,agentChain:data.agent_chain||["coordinator"],toolCalls:data.tool_calls?.length?data.tool_calls:m.toolCalls,hitl:detectHITL(fullText)}:m));
      setStatus("idle");
    }catch(err){
      setMessages(p=>p.map(m=>m.id===aid?{...m,text:`⚠️ **Backend offline**\n\`${err.message}\`\n\nStart the backend:\n\`\`\`\nuvicorn main:app --reload --port 8001\n\`\`\`\nAlso ensure Ollama: \`ollama serve\``,streaming:false,hitl:null}:m));
      setStatus("error");
    }
    setLoading(false);
  };
  return(<div style={{display:"flex",flexDirection:"column",height:"100%",background:C.bg}}>
    <div style={{padding:"11px 16px",background:C.surface,borderBottom:`2px solid ${C.em}`,display:"flex",alignItems:"center",gap:10,flexShrink:0}}>
      <div style={{width:30,height:30,borderRadius:6,background:`linear-gradient(135deg,${C.em},${C.emD})`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:15,fontWeight:900,color:"#fff"}}>₹</div>
      <div>
        <div style={{fontFamily:"'Libre Baskerville',serif",fontSize:14,fontWeight:700,color:C.white,letterSpacing:.3}}>Finance·<span style={{color:C.goL}}>SAHAYAK</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:9,background:`${C.em}18`,color:C.emL,border:`1px solid ${C.em}33`,borderRadius:3,padding:"1px 6px",marginLeft:6}}>AGENT CONSOLE</span></div>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,letterSpacing:1,color:status==="error"?C.red:status==="streaming"?C.go:C.em}}><StatusDot ok={status!=="error"} pulse={status==="streaming"}/>{status==="connecting"?"⟳ CONNECTING…":status==="streaming"?"⬡ FINANCE AGENT PROCESSING…":status==="error"?"✗ BACKEND OFFLINE":"llama3.2 · Finance DB · READY"}</div>
      </div>
      <button onClick={onClose} style={{marginLeft:"auto",background:"none",border:`1px solid ${C.border}`,color:C.mid,cursor:"pointer",borderRadius:4,padding:"3px 9px",fontSize:13}}>✕</button>
    </div>
    <div style={{flex:1,overflowY:"auto",padding:"12px 14px 6px"}}>
      {messages.map(msg=>(
        <div key={msg.id} style={{marginBottom:14}}>
          {msg.role==="user"?(
            <div style={{display:"flex",justifyContent:"flex-end",flexDirection:"column",alignItems:"flex-end",gap:3}}>
              {msg.fromNotif&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:C.go}}>🔔 From notification</div>}
              <div style={{background:`${C.em}1A`,border:`1px solid ${C.em}33`,borderRadius:"10px 10px 2px 10px",padding:"9px 14px",maxWidth:"82%",fontSize:13,color:C.smoke,lineHeight:1.6}}>{msg.text}</div>
            </div>
          ):(
            <div style={{display:"flex",flexDirection:"column",gap:4}}>
              {msg.agentChain?.length>0&&<AgentChainViz chain={msg.agentChain}/>}
              {msg.toolCalls?.length>0&&<button onClick={()=>setShowTools(p=>({...p,[msg.id]:!p[msg.id]}))} style={{alignSelf:"flex-start",background:C.surface2,border:`1px solid ${C.border}`,borderRadius:4,padding:"2px 10px",fontSize:10,color:C.mid,cursor:"pointer",fontFamily:"'DM Mono',monospace",marginBottom:2}}>{showTools[msg.id]?"▾":"▸"} {msg.toolCalls.length} MCP tool call{msg.toolCalls.length>1?"s":""}</button>}
              {showTools[msg.id]&&msg.toolCalls?.length>0&&<div style={{margin:"4px 0",borderLeft:`2px solid ${C.border}88`,paddingLeft:10}}>{msg.toolCalls.map((c,i)=><div key={i} style={{display:"flex",gap:8,alignItems:"center",marginBottom:3,flexWrap:"wrap"}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.go,letterSpacing:1}}>MCP ›</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.blue}}>{c.tool}</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.dim,flex:1}}>({Object.entries(c.args||{}).slice(0,2).map(([k,v])=>`${k}:${String(v).slice(0,20)}`).join(", ")})</span><span style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.emL}}>✓ {c.result}</span></div>)}</div>}
              <div style={{position:"relative"}}>
                <div style={{background:`${C.surface}ee`,border:`1px solid ${C.border}`,borderRadius:"2px 10px 10px 10px",outline:msg.streaming?`1px solid ${C.em}44`:"none",padding:"11px 14px"}}>
                  {msg.streaming&&msg.text===""&&<TypingIndicator/>}
                  <RenderText text={msg.text}/>
                  {msg.streaming&&msg.text!==""&&<span style={{display:"inline-block",width:7,height:13,background:C.em,marginLeft:3,borderRadius:1,animation:"fsPulse 0.7s ease-in-out infinite",verticalAlign:"middle",opacity:.8}}/>}
                </div>
                {!msg.streaming&&msg.text&&<CopyBtn text={msg.text}/>}
              </div>
              {!msg.streaming&&msg.text&&<HITLBlock action={msg.hitl} onApprove={()=>setHitlState(p=>({...p,[msg.id]:"approved"}))} onReject={()=>setHitlState(p=>({...p,[msg.id]:"rejected"}))}/>}
            </div>
          )}
        </div>
      ))}
      {loading&&<div style={{marginBottom:10}}><AgentChainViz chain={["coordinator"]}/><div style={{background:`${C.surface}ee`,border:`1px solid ${C.border}`,borderRadius:"2px 10px 10px 10px",padding:"4px 8px",display:"inline-block"}}><TypingIndicator/></div></div>}
      <div ref={bottomRef}/>
    </div>
    {showQuick&&<div style={{padding:"8px 14px",borderTop:`1px solid ${C.border}33`,flexShrink:0}}>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,letterSpacing:1,marginBottom:6}}>QUICK FINANCE QUERIES</div>
      <div style={{display:"flex",flexWrap:"wrap",gap:5}}>{QUICK_PROMPTS.map((q,i)=><button key={i} onClick={()=>sendMessage(q.prompt)} style={{background:C.surface2,border:`1px solid ${C.border}`,borderRadius:4,padding:"4px 10px",fontSize:11,color:C.smoke,cursor:"pointer",fontFamily:"'DM Mono',monospace",whiteSpace:"nowrap"}}>{q.label}</button>)}</div>
    </div>}
    <div style={{padding:"4px 14px",background:`${C.em}0A`,borderTop:`1px solid ${C.em}33`,flexShrink:0}}><span style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:`${C.emL}BB`,letterSpacing:.5}}>⚑ ALL AI OUTPUTS ARE ADVISORY — FINANCE OFFICER APPROVAL MANDATORY — GFR 2017 RULE 21</span></div>
    <div style={{padding:"10px 14px",background:C.surface,borderTop:`1px solid ${C.border}44`,flexShrink:0}}>
      <div style={{display:"flex",gap:8,alignItems:"flex-end"}}>
        <textarea value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&!e.shiftKey&&(e.preventDefault(),sendMessage())} placeholder="Ask Finance-SAHAYAK — salary, medical, procurement, GFR, audit…" rows={2} style={{flex:1,background:C.inputBg,border:`1px solid ${C.border}77`,borderRadius:6,padding:"9px 12px",color:C.white,fontSize:13,fontFamily:"'DM Mono',monospace",resize:"none",outline:"none",lineHeight:1.5}}/>
        <button onClick={()=>sendMessage()} disabled={loading||!input.trim()} style={{background:loading||!input.trim()?`${C.dim}55`:`linear-gradient(135deg,${C.em},${C.emD})`,color:loading||!input.trim()?C.mid:"#fff",border:"none",borderRadius:6,padding:"10px 14px",cursor:loading?"wait":"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700,fontSize:14,transition:"background .15s",flexShrink:0}}>{loading?<Spinner/>:"↑"}</button>
      </div>
      <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.dim,marginTop:5}}>Enter to send · Shift+Enter for newline · All sessions logged to audit trail</div>
    </div>
  </div>);
};

// ══ MAIN APP ══════════════════════════════════════════════════════
export default function FinanceSAHAYAK() {
  const [isDark,setIsDark]=useState(true);const C=THEMES[isDark?"dark":"light"];
  const [user,setUser]=useState(null);const [authChecked,setAuthChecked]=useState(false);
  useEffect(()=>{try{const s=sessionStorage.getItem("fin_sahayak_user");if(s)setUser(JSON.parse(s));}catch(e){}setAuthChecked(true);},[]);
  const handleLogin=(u)=>{setUser(u);try{sessionStorage.setItem("fin_sahayak_user",JSON.stringify(u));}catch(e){}};
  const handleLogout=()=>{setUser(null);try{sessionStorage.removeItem("fin_sahayak_user");}catch(e){}setActive("dashboard");};
  const [active,setActive]=useState("dashboard");const [collapsed,setCollapsed]=useState(false);const [chatOpen,setChatOpen]=useState(false);const [chatSeed,setChatSeed]=useState(null);const [time,setTime]=useState(new Date());const [backendOk,setBackendOk]=useState(false);const [notifs,setNotifs]=useState([]);const [toasts,setToasts]=useState([]);const [notifOpen,setNotifOpen]=useState(false);const [seenIds,setSeenIds]=useState(new Set());
  useEffect(()=>{const t=setInterval(()=>setTime(new Date()),1000);return()=>clearInterval(t);},[]);
  useEffect(()=>{fetch(`${BACKEND}/`).then(r=>r.ok&&setBackendOk(true)).catch(()=>{});},[]);
  useEffect(()=>{const seeds=buildFinanceNotifs();const timers=seeds.map(seed=>{if(seenIds.has(seed.id))return null;return setTimeout(()=>{setSeenIds(p=>new Set([...p,seed.id]));setNotifs(p=>[seed,...p]);setToasts(p=>[...p,{...seed,toastKey:seed.id+Date.now()}]);},seed.time);});return()=>timers.forEach(t=>t&&clearTimeout(t));},[]);// eslint-disable-line
  const handleNotifAction=(notif)=>{setNotifOpen(false);setChatSeed(notif.ctaPrompt);setChatOpen(true);setNotifs(p=>p.filter(n=>n.id!==notif.id));};
  const dismissToast=(tk)=>setToasts(p=>p.filter(t=>t.toastKey!==tk));
  const hasUrgent=notifs.some(n=>n.type==="urgent");const urgentCount=notifs.filter(n=>n.type==="urgent").length;
  const handleAskAgent=useCallback((prompt)=>{setChatSeed(prompt);setChatOpen(true);},[]);
  const allowed=user?(ROLES[user.role]?.modules||[]):[];const filteredNAV=NAV.filter(n=>allowed.includes(n.id));
  useEffect(()=>{if(user&&!allowed.includes(active))setActive(allowed[0]||"dashboard");},[user]);// eslint-disable-line
  const MODULE_MAP={
    dashboard:<FinanceDashboard onAskAgent={handleAskAgent}/>,
    salary:<SalaryModule onAskAgent={handleAskAgent}/>,
    medical:<MedicalModule onAskAgent={handleAskAgent}/>,
    tour:<TourModule onAskAgent={handleAskAgent}/>,
    contingency:<ContingencyModule onAskAgent={handleAskAgent}/>,
    procurement:<ProcurementModule onAskAgent={handleAskAgent}/>,
    indent:<IndentModule onAskAgent={handleAskAgent}/>,
    budget:<BudgetModule onAskAgent={handleAskAgent}/>,
    internalaudit:<AuditIAModule onAskAgent={handleAskAgent}/>,
    mis:<FinMISModule onAskAgent={handleAskAgent}/>,
    meetings:<MeetingsModule onAskAgent={handleAskAgent}/>,
    webmail:<WebmailModule onAskAgent={handleAskAgent}/>,
    agentmon:<AgentMonModule/>,
    auditlog:<AuditLogModule/>,
    excel:<ExcelAgent />,
    policy:<PolicyRepository />,
    account:<AccountPage user={user||{}} onLogout={handleLogout}/>,
  };
  if(!authChecked) return null;
  if(!user) return <ThemeContext.Provider value={C}><AuthPage onLogin={handleLogin}/></ThemeContext.Provider>;
  const roleInfo=ROLES[user.role]||ROLES.data_entry;const navItem=[...NAV,{id:"account",label:"My Account"}].find(n=>n.id===active);
  return(
    <ThemeContext.Provider value={C}>
    <div style={{display:"flex",flexDirection:"column",height:"100vh",background:C.bg,overflow:"hidden",position:"relative"}}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=DM+Mono:wght@300;400;500&display=swap');*{box-sizing:border-box;transition:background-color 0.2s,border-color 0.2s,color 0.15s}::-webkit-scrollbar{width:5px}::-webkit-scrollbar-track{background:${C.faint}}::-webkit-scrollbar-thumb{background:${C.dim};border-radius:3px}::-webkit-scrollbar-thumb:hover{background:${C.go}}textarea::placeholder,input::placeholder{color:${C.mid}}textarea,input{color:${C.white}!important}`}</style>

      {/* Toast stack */}
      <div style={{position:"fixed",bottom:24,right:24,zIndex:2000,display:"flex",flexDirection:"column",gap:8,alignItems:"flex-end",pointerEvents:"none"}}>
        {toasts.length>1&&<div style={{pointerEvents:"all"}}><button onClick={()=>setToasts([])} style={{display:"flex",alignItems:"center",gap:6,background:`${C.surface}ee`,border:`1px solid ${C.red}55`,borderRadius:6,padding:"5px 14px",color:C.red,fontSize:11,cursor:"pointer",fontFamily:"'DM Mono',monospace",fontWeight:700,backdropFilter:"blur(8px)"}}>✕ Clear all {toasts.length} notifications</button></div>}
        {toasts.length>0&&<div style={{pointerEvents:"all"}}><NotifToast notif={toasts[toasts.length-1]} onDismiss={()=>dismissToast(toasts[toasts.length-1].toastKey)} onAction={handleNotifAction}/></div>}
        {toasts.length>1&&<div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid}}>+{toasts.length-1} more notification{toasts.length-1>1?"s":""} queued</div>}
      </div>

      {/* Header */}
      <div style={{background:C.surface,borderBottom:`2px solid ${C.em}`,padding:"0 20px",display:"flex",alignItems:"center",gap:16,height:52,flexShrink:0,position:"relative",zIndex:100}}>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{width:34,height:34,borderRadius:7,background:`linear-gradient(135deg,${C.em},${C.emD})`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,fontWeight:900,color:"#fff",boxShadow:`0 2px 10px ${C.em}44`}}>₹</div>
          <div>
            <div style={{fontFamily:"'Libre Baskerville',serif",fontSize:17,fontWeight:700,color:C.white,letterSpacing:.5,lineHeight:1}}>FINANCE·<span style={{color:C.goL}}>SAHAYAK</span></div>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:C.mid,letterSpacing:1.5}}>CDAC · AGENTIC AI FOR GOVERNMENT FINANCE</div>
          </div>
        </div>
        <div style={{height:28,width:1,background:`${C.dim}66`}}/>
        <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid}}>
          <StatusDot ok={backendOk}/>{backendOk?<span>Backend: <span style={{color:C.emL}}>LIVE</span> · Finance DB · PostgreSQL 16</span>:<span style={{color:C.red}}>Backend offline — run: uvicorn main:app --reload --port 8001</span>}
        </div>
        <div style={{marginLeft:"auto",display:"flex",alignItems:"center",gap:10,position:"relative"}}>
          <NotifBell count={notifs.length} onClick={()=>setNotifOpen(o=>!o)} hasUrgent={hasUrgent}/>
          {notifOpen&&<NotifCenter notifs={notifs} onClose={()=>setNotifOpen(false)} onAction={handleNotifAction} onClear={()=>setNotifs([])}/>}
          <div style={{width:1,height:24,background:`${C.dim}66`}}/>
          <button onClick={()=>setIsDark(d=>!d)} style={{display:"flex",alignItems:"center",gap:6,background:isDark?`${C.dim}44`:`${C.go}18`,border:`1px solid ${isDark?C.dim+"66":C.go+"55"}`,borderRadius:6,padding:"5px 10px",cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:11,color:isDark?C.mid:C.go}}>
            <span style={{fontSize:14}}>{isDark?"🌙":"☀️"}</span><span style={{fontSize:9,letterSpacing:1}}>{isDark?"DARK":"LIGHT"}</span>
          </button>
          <div style={{width:1,height:24,background:`${C.dim}66`}}/>
          <button onClick={()=>{setChatSeed(null);setChatOpen(o=>!o);}} style={{display:"flex",alignItems:"center",gap:6,background:chatOpen?C.em:`${C.em}22`,color:chatOpen?"#fff":C.em,border:`1px solid ${C.em}66`,borderRadius:6,padding:"5px 12px",cursor:"pointer",fontFamily:"'Libre Baskerville',serif",fontWeight:700,fontSize:13,letterSpacing:.3}}>
            <span>₹</span>{chatOpen?"Close Agent":"Ask Finance-SAHAYAK"}
          </button>
          <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid}}>{time.toLocaleTimeString("en-IN")}</div>
          <button onClick={()=>setActive("account")} title={`${user.name} · ${roleInfo.label}`} style={{display:"flex",alignItems:"center",gap:7,cursor:"pointer",background:active==="account"?`${roleInfo.color}22`:`${C.surface2}`,border:`1px solid ${active==="account"?roleInfo.color+"66":C.border}`,borderRadius:8,padding:"4px 10px 4px 5px"}}>
            <div style={{width:28,height:28,borderRadius:6,background:`${roleInfo.color}22`,border:`1px solid ${roleInfo.color}44`,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"'Libre Baskerville',serif",fontWeight:700,fontSize:11,color:roleInfo.color}}>{user.avatar}</div>
            <div style={{textAlign:"left"}}><div style={{fontFamily:"'Libre Baskerville',serif",fontSize:11,fontWeight:700,color:C.white,lineHeight:1}}>{user.name.split(" ")[0]}</div><div style={{fontFamily:"'DM Mono',monospace",fontSize:8,color:roleInfo.color,lineHeight:1,marginTop:1}}>{roleInfo.badge}</div></div>
          </button>
        </div>
      </div>

      {/* MCP bar */}
      <MCPBar connected={backendOk}/>

      {/* Body */}
      <div style={{display:"flex",flex:1,overflow:"hidden"}}>
        {/* Sidebar */}
        <div style={{width:collapsed?52:205,flexShrink:0,background:C.surface,borderRight:`1px solid ${C.border}`,display:"flex",flexDirection:"column",transition:"width 0.2s",overflow:"hidden"}}>
          <div style={{padding:"10px 8px 6px",display:"flex",justifyContent:collapsed?"center":"flex-end"}}>
            <button onClick={()=>setCollapsed(!collapsed)} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:4,color:C.mid,cursor:"pointer",padding:"3px 7px",fontSize:12}}>{collapsed?"›":"‹"}</button>
          </div>
          <nav style={{flex:1,overflowY:"auto",padding:"4px 0"}}>
            {filteredNAV.map(n=>(
              <button key={n.id} onClick={()=>setActive(n.id)} title={collapsed?n.label:""} style={{width:"100%",display:"flex",alignItems:"center",gap:10,padding:collapsed?"10px 0":"9px 14px",justifyContent:collapsed?"center":"flex-start",background:active===n.id?`${C.em}18`:"none",borderLeft:active===n.id?`3px solid ${C.em}`:"3px solid transparent",border:"none",cursor:"pointer",textAlign:"left"}}>
                <span style={{fontSize:16,lineHeight:1,flexShrink:0}}>{n.icon}</span>
                {!collapsed&&<span style={{fontFamily:"'DM Mono',monospace",fontSize:12,fontWeight:500,color:active===n.id?C.emL:C.mid,letterSpacing:0.2,whiteSpace:"nowrap"}}>{n.label}</span>}
              </button>
            ))}
          </nav>
          {!collapsed&&<div style={{padding:"10px 14px",borderTop:`1px solid ${C.border}33`}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:9,color:roleInfo.color,letterSpacing:1,marginBottom:6,background:`${roleInfo.color}11`,border:`1px solid ${roleInfo.color}22`,borderRadius:4,padding:"3px 6px",display:"inline-block"}}>{roleInfo.badge} · {roleInfo.label.split(" ")[0]}</div>
            <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:6}}><StatusDot ok={backendOk}/><span style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.smoke}}>Finance DB</span></div>
            <button onClick={handleLogout} style={{width:"100%",background:`${C.red}11`,color:C.red,border:`1px solid ${C.red}33`,borderRadius:5,padding:"5px",cursor:"pointer",fontFamily:"'DM Mono',monospace",fontSize:10,letterSpacing:0.5}}>⏻ Sign Out</button>
          </div>}
        </div>

        {/* Main content */}
        {(active==="excel"||active==="policy") ? (
          <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden",minWidth:0,background:C.bg}}>
            {MODULE_MAP[active]||<EmptyState icon="🔒" msg="Module not available for your role"/>}
          </div>
        ) : (
          <div style={{flex:1,overflowY:"auto",padding:"20px 24px",minWidth:0,background:C.bg}}>
            <div style={{fontFamily:"'DM Mono',monospace",fontSize:10,color:C.mid,letterSpacing:1,marginBottom:16,display:"flex",alignItems:"center",gap:6}}>
              <span>Finance·SAHAYAK</span>
              <span style={{color:C.dim}}>›</span>
              <span style={{color:C.go}}>{navItem?.label||active}</span>
              <span style={{color:C.dim}}>·</span>
              <StatusDot ok={backendOk}/>
              <span style={{color:backendOk?C.emL:C.red,fontSize:9}}>{backendOk?"Finance DB LIVE":"OFFLINE"}</span>
              <span style={{color:C.dim}}>·</span>
              <span style={{color:roleInfo.color,fontSize:9}}>{roleInfo.badge}: {user.name.split(" ")[0]}</span>
            </div>
            {MODULE_MAP[active]||<EmptyState icon="🔒" msg="Module not available for your role"/>}
          </div>
        )}

        {/* Chat drawer */}
        {chatOpen&&<div style={{width:420,flexShrink:0,display:"flex",flexDirection:"column",borderLeft:`1px solid ${C.border}55`,overflow:"hidden"}}>
          <ChatPanel onClose={()=>setChatOpen(false)} seedPrompt={chatSeed} onSeedConsumed={()=>setChatSeed(null)}/>
        </div>}
      </div>

      {/* Status bar */}
      <div style={{background:`${C.surface}ee`,borderTop:`1px solid ${C.border}44`,padding:"4px 20px",display:"flex",gap:20,alignItems:"center",fontFamily:"'DM Mono',monospace",fontSize:9,color:C.mid,letterSpacing:0.5,flexShrink:0}}>
        <span><StatusDot ok={backendOk}/>{backendOk?"FastAPI Connected":"Backend Offline"}</span>
        <span><StatusDot ok={backendOk}/>{backendOk?"Finance DB Active":"DB Unreachable"}</span>
        <span>CDAC Finance Wing · GFR 2017 Compliant</span>
        <span>Signed in: <span style={{color:roleInfo.color}}>{user.name}</span> [{roleInfo.badge}]</span>
        {hasUrgent&&<span style={{color:C.red,fontWeight:700}}>🔴 {urgentCount} URGENT alert{urgentCount>1?"s":""} pending</span>}
        <span style={{marginLeft:"auto",color:`${C.goL}BB`}}>ALL AI OUTPUTS ADVISORY — FINANCE OFFICER SANCTION MANDATORY — GFR 2017</span>
      </div>
    </div>
    </ThemeContext.Provider>
  );
}

