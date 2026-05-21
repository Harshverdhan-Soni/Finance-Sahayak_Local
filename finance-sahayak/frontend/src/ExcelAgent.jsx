import { useState, useEffect, useRef, useCallback } from "react";

const BACKEND = import.meta.env.VITE_BACKEND_URL || "http://localhost:8001";

const T = {
  bg:"#0C0F0E", surface:"#121916", surf2:"#19211E", surf3:"#1F2B27",
  border:"#243028", em:"#10B981", emD:"#059669", emL:"#34D399",
  gold:"#D97706", goldL:"#FCD34D", red:"#EF4444", blue:"#3B82F6",
  blueL:"#93C5FD", white:"#F8F5EE", smoke:"#C9C4B8", mid:"#6B7B72",
  dim:"#2A3830", input:"#090D0B",
};

const SCHEMA_COLORS = { salary:T.em, budget:T.gold, procurement:T.blue, medical:T.red, tour:"#D97706", contingency:"#A78BFA", audit:"#F59E0B", generic:T.mid };
const SCHEMA_ICONS  = { salary:"💰", budget:"📊", procurement:"🛒", medical:"🏥", tour:"✈️", contingency:"🗂", audit:"🔍", generic:"📄" };

const QUICK_PROMPTS = [
  "Show a summary of all data with totals",
  "What are the column names in each sheet?",
  "List all rows where status is Pending",
  "What is the total of all amount/value columns?",
  "Identify any compliance issues per GFR 2017",
  "Show the top 10 rows by value",
  "Are there any rows with missing or empty values?",
  "Count records by status category",
];

function Spinner({ size=14 }) {
  return <span style={{ display:"inline-block", width:size, height:size,
    border:`2px solid ${T.dim}`, borderTopColor:T.em,
    borderRadius:"50%", animation:"xaSpin 0.8s linear infinite", flexShrink:0 }} />;
}

function renderMarkdown(text) {
  if (!text) return null;
  const lines = text.split("\n");
  const out = []; let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith("|")) {
      const tbl = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) { tbl.push(lines[i]); i++; }
      const rows = tbl.filter(l => !l.match(/^\|[-\s|]+\|$/)).map(l => l.split("|").slice(1,-1).map(c => c.trim()));
      if (rows.length > 0) out.push(
        <div key={`t${i}`} style={{ overflowX:"auto", margin:"10px 0" }}>
          <table style={{ borderCollapse:"collapse", width:"100%", fontSize:12 }}>
            <thead><tr style={{ background:T.surf3 }}>{rows[0].map((h,ci) => <th key={ci} style={{ padding:"6px 12px", textAlign:"left", color:T.goldL, fontFamily:"'DM Mono',monospace", fontSize:11, borderBottom:`2px solid ${T.border}` }}>{h}</th>)}</tr></thead>
            <tbody>{rows.slice(1).map((row,ri) => <tr key={ri} style={{ background:ri%2===0?"transparent":T.surf2, borderBottom:`1px solid ${T.border}33` }}>{row.map((cell,ci) => <td key={ci} style={{ padding:"5px 12px", color:T.smoke, fontSize:12 }}>{cell}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
      continue;
    }
    if (line.startsWith("```")) {
      const code = []; i++;
      while (i < lines.length && !lines[i].startsWith("```")) { code.push(lines[i]); i++; }
      i++;
      out.push(<pre key={`c${i}`} style={{ background:T.input, borderRadius:6, padding:"10px 14px", fontFamily:"'DM Mono',monospace", fontSize:11, color:T.smoke, overflowX:"auto", margin:"8px 0", border:`1px solid ${T.border}` }}>{code.join("\n")}</pre>);
      continue;
    }
    const ri = (t) => t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p,pi) =>
      p.startsWith("**")&&p.endsWith("**") ? <strong key={pi} style={{ color:T.white }}>{p.slice(2,-2)}</strong> :
      p.startsWith("`")&&p.endsWith("`")   ? <code key={pi} style={{ background:T.surf3, color:T.goldL, padding:"1px 5px", borderRadius:3, fontSize:"0.88em", fontFamily:"'DM Mono',monospace" }}>{p.slice(1,-1)}</code> : p
    );
    if (line.startsWith("### ")) out.push(<div key={i} style={{ fontWeight:700, fontSize:14, color:T.blueL, margin:"10px 0 4px", fontFamily:"'DM Mono',monospace" }}>{ri(line.slice(4))}</div>);
    else if (line.startsWith("## ")) out.push(<div key={i} style={{ fontWeight:700, fontSize:16, color:T.goldL, margin:"12px 0 4px", fontFamily:"'DM Mono',monospace" }}>{ri(line.slice(3))}</div>);
    else if (line.startsWith("# ")) out.push(<div key={i} style={{ fontWeight:700, fontSize:18, color:T.white, margin:"14px 0 6px", fontFamily:"'DM Mono',monospace" }}>{ri(line.slice(2))}</div>);
    else if (line.match(/^[-*•]\s/)) out.push(<div key={i} style={{ display:"flex", gap:8, marginBottom:3 }}><span style={{ color:T.em, flexShrink:0 }}>▸</span><span style={{ fontSize:13, color:T.smoke, lineHeight:1.6 }}>{ri(line.replace(/^[-*•]\s/,""))}</span></div>);
    else if (line.trim()==="") out.push(<div key={i} style={{ height:6 }} />);
    else out.push(<div key={i} style={{ fontSize:13, color:T.smoke, lineHeight:1.7 }}>{ri(line)}</div>);
    i++;
  }
  return out;
}

export default function ExcelAgent() {
  const [files, setFiles]           = useState([]);
  const [messages, setMessages]     = useState([{
    id:0, role:"assistant",
    text:"# Welcome to Excel Agent 📊\n\nUpload any Finance-SAHAYAK Excel register and ask me anything about the data.\n\n**Supported files:**\n- Salary Register, Budget Statement, Procurement Register\n- Medical Claims, TA/DA Bills, Contingency Bills\n- Any custom .xlsx, .xls, or .csv\n\n**You can also place files directly in:**\n`backend/data/excel/`  then click **Reload Folder**\n\n**Example questions:**\n- *\"List all salary records with status Pending\"*\n- *\"What is the total value of all procurement orders?\"*\n- *\"Are there any GFR compliance violations in this data?\"*",
  }]);
  const [input, setInput]           = useState("");
  const [loading, setLoading]       = useState(false);
  const [uploading, setUploading]   = useState(false);
  const [backendOk, setBackendOk]   = useState(false);
  const [ollamaOk, setOllamaOk]     = useState(false);
  const [status, setStatus]         = useState("idle");
  const [showSidebar, setShowSidebar] = useState(true);
  const [dragOver, setDragOver]     = useState(false);
  const [templates, setTemplates]   = useState([]);
  const [showTemplates, setShowTemplates] = useState(false);

  const bottomRef = useRef(null);
  const fileRef   = useRef(null);
  const msgId     = useRef(1);

  // ── Health check ─────────────────────────────────────────────
  useEffect(() => {
    const check = async () => {
      try {
        const r = await fetch(`${BACKEND}/health`);
        if (r.ok) { const d = await r.json(); setBackendOk(true); setOllamaOk(d.ollama ?? true); }
      } catch { setBackendOk(false); }
    };
    check();
    const t = setInterval(check, 15000);
    return () => clearInterval(t);
  }, []);

  // ── Load files list from backend ─────────────────────────────
  const refreshFiles = useCallback(async () => {
    try {
      const r = await fetch(`${BACKEND}/api/excel/files`);
      if (r.ok) { const d = await r.json(); setFiles(d.files || []); }
    } catch {}
  }, []);

  useEffect(() => { refreshFiles(); }, [refreshFiles]);

  // ── Load templates ───────────────────────────────────────────
  useEffect(() => {
    fetch(`${BACKEND}/api/excel/templates`).then(r=>r.json()).then(d=>setTemplates(d.templates||[])).catch(()=>{});
  }, []);

  // ── Scroll to bottom ─────────────────────────────────────────
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior:"smooth" }); }, [messages, loading]);

  // ── Upload file ──────────────────────────────────────────────
  const handleUpload = async (fileObj) => {
    if (!fileObj) return;
    const ext = fileObj.name.split(".").pop().toLowerCase();
    if (!["xlsx","xls","csv","xlsm"].includes(ext)) { alert("Only .xlsx, .xls, .xlsm, or .csv supported"); return; }
    setUploading(true);
    const fd = new FormData();
    fd.append("file", fileObj);
    try {
      const r = await fetch(`${BACKEND}/api/excel/upload`, { method:"POST", body:fd });
      const d = await r.json();
      if (r.ok) {
        await refreshFiles();
        const sheetLines = d.sheets.map(s => `- **${s.sheet}**: ${s.rows} rows · ${s.columns.length} columns · schema: \`${s.schema}\``).join("\n");
        setMessages(m => [...m, { id:msgId.current++, role:"assistant",
          text:`✅ **${d.filename}** saved to \`backend/data/excel/\` and loaded!\n\n${sheetLines}\n\nYou can now ask me anything about this data.` }]);
      } else { alert(d.detail || "Upload failed"); }
    } catch (e) { alert("Upload error: " + e.message); }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  // ── Drag & drop ──────────────────────────────────────────────
  const handleDrop = (e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) handleUpload(f); };

  // ── Reload folder ────────────────────────────────────────────
  const handleReload = async () => {
    try {
      const r = await fetch(`${BACKEND}/api/excel/reload`, { method:"POST" });
      const d = await r.json();
      await refreshFiles();
      setMessages(m => [...m, { id:msgId.current++, role:"assistant",
        text:`🔄 Folder reloaded — **${d.count}** file(s) in \`backend/data/excel/\`:\n${d.loaded.map(f=>`- ${f}`).join("\n")||"- none"}` }]);
    } catch (e) { alert("Reload failed: " + e.message); }
  };

  // ── Remove file ──────────────────────────────────────────────
  const handleRemove = async (filename) => {
    try {
      await fetch(`${BACKEND}/api/excel/files/${encodeURIComponent(filename)}`, { method:"DELETE" });
      await refreshFiles();
    } catch {}
  };

  // ── Send message → /api/excel/chat ───────────────────────────
  const sendMessage = async (text) => {
    const userText = (text || input).trim();
    if (!userText || loading) return;
    setInput("");
    if (files.length === 0) {
      setMessages(m => [...m, { id:msgId.current++, role:"assistant",
        text:"⚠️ No files loaded. Upload an Excel file above, or place files in `backend/data/excel/` and click **Reload Folder**." }]);
      return;
    }
    const uid = msgId.current++;
    setMessages(m => [...m, { id:uid, role:"user", text:userText }]);
    setLoading(true); setStatus("thinking");
    const aid = msgId.current++;
    setMessages(m => [...m, { id:aid, role:"assistant", text:"", streaming:true }]);
    try {
      const history = messages.slice(-8).map(m => ({ role:m.role, text:m.text }));
      const r = await fetch(`${BACKEND}/api/excel/chat`, {
        method:"POST", headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({ message:userText, history, max_rows:100 }),
      });
      if (!r.ok) throw new Error(`${r.status}`);
      const d = await r.json();
      const tag = d.files_used?.length ? `\n\n---\n*📂 Source: ${d.files_used.join(", ")}*` : "";
      setMessages(m => m.map(msg => msg.id===aid ? { ...msg, text:(d.response||"No response")+tag, streaming:false } : msg));
    } catch (err) {
      setMessages(m => m.map(msg => msg.id===aid ? { ...msg,
        text:`**Connection Error**\n\`${err.message}\`\n\nMake sure backend is running:\n\`\`\`\nuvicorn main:app --reload --port 8001\n\`\`\``, streaming:false } : msg));
    }
    setLoading(false); setStatus("idle");
  };

  const totalRows = files.reduce((a,f) => a + (f.sheets?.reduce((b,s)=>b+s.rows,0)||0), 0);

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"100%", minHeight:0,
      background:T.bg, fontFamily:"'DM Mono',monospace, system-ui", color:T.white }}>
      <style>{`@keyframes xaSpin{to{transform:rotate(360deg)}} @keyframes xaPulse{0%,100%{opacity:.4}50%{opacity:1}}`}</style>

      {/* ── Header ── */}
      <div style={{ background:T.surface, borderBottom:`2px solid ${T.em}`,
        padding:"0 20px", height:54, display:"flex", alignItems:"center", gap:14, flexShrink:0 }}>
        <div style={{ width:34, height:34, borderRadius:8, background:`linear-gradient(135deg,${T.em},${T.emD})`,
          display:"flex", alignItems:"center", justifyContent:"center", fontSize:18 }}>📊</div>
        <div>
          <div style={{ fontWeight:700, fontSize:15, color:T.white }}>
            Excel Agent
            <span style={{ marginLeft:8, fontSize:9, background:`${T.em}18`, color:T.emL,
              border:`1px solid ${T.em}44`, borderRadius:3, padding:"1px 6px", letterSpacing:1 }}>AI POWERED</span>
          </div>
          <div style={{ fontSize:10, color:status==="thinking"?T.goldL:T.em, letterSpacing:.5 }}>
            <span style={{ display:"inline-block", width:7, height:7, borderRadius:"50%",
              background:status==="thinking"?T.goldL:(backendOk?T.emL:T.red), marginRight:5,
              animation:status==="thinking"?"xaPulse 1s infinite":"none" }} />
            {status==="thinking" ? "Reading Excel data + querying LLM…"
              : backendOk ? `Ready · ${files.length} file(s) · ${totalRows.toLocaleString()} rows`
              : "Backend offline — run: uvicorn main:app --port 8001"}
          </div>
        </div>
        <div style={{ marginLeft:"auto", display:"flex", gap:8, alignItems:"center" }}>
          <div style={{ fontSize:11, color:ollamaOk?T.emL:T.red, padding:"4px 8px",
            background:ollamaOk?`${T.em}18`:`${T.red}18`, border:`1px solid ${ollamaOk?T.em:T.red}44`, borderRadius:4 }}>
            {ollamaOk?"⬡ Ollama LIVE":"⬡ Ollama OFFLINE"}
          </div>
          {templates.length>0 && (
            <button onClick={()=>setShowTemplates(v=>!v)}
              style={{ background:T.surf2, color:T.smoke, border:`1px solid ${T.border}`, borderRadius:6, padding:"6px 12px", fontSize:12, cursor:"pointer" }}>
              📥 Templates
            </button>
          )}
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.xlsm" style={{ display:"none" }}
            onChange={e=>handleUpload(e.target.files[0])} />
          <button onClick={()=>fileRef.current?.click()} disabled={uploading}
            style={{ background:`linear-gradient(135deg,${T.em},${T.emD})`, color:"#fff", border:"none",
              borderRadius:6, padding:"6px 14px", fontSize:12, cursor:"pointer", fontWeight:700,
              display:"flex", alignItems:"center", gap:6 }}>
            {uploading?<Spinner/>:"↑"} Upload Excel / CSV
          </button>
          <button onClick={handleReload}
            style={{ background:T.surf2, color:T.smoke, border:`1px solid ${T.border}`,
              borderRadius:6, padding:"6px 12px", fontSize:12, cursor:"pointer" }}>
            ⟳ Reload Folder
          </button>
          <button onClick={()=>setShowSidebar(v=>!v)}
            style={{ background:T.surf2, color:T.mid, border:`1px solid ${T.border}`,
              borderRadius:6, padding:"6px 10px", fontSize:13, cursor:"pointer" }}>
            {showSidebar?"◂":"▸"}
          </button>
        </div>
      </div>

      {/* ── Templates bar ── */}
      {showTemplates && templates.length>0 && (
        <div style={{ background:T.surf2, borderBottom:`1px solid ${T.border}`, padding:"10px 20px",
          display:"flex", flexWrap:"wrap", gap:8, flexShrink:0, alignItems:"center" }}>
          <span style={{ fontSize:10, color:T.mid, letterSpacing:1 }}>DOWNLOAD TEMPLATE:</span>
          {templates.map(t => (
            <a key={t.key} href={`${BACKEND}/api/excel/templates/${t.key}`} target="_blank" rel="noreferrer"
              style={{ background:`${T.em}18`, border:`1px solid ${T.em}44`, borderRadius:4,
                padding:"4px 12px", fontSize:11, color:T.emL, textDecoration:"none" }}>
              ⬇ {t.display}
            </a>
          ))}
          <button onClick={()=>setShowTemplates(false)}
            style={{ marginLeft:"auto", background:"none", border:"none", color:T.mid, cursor:"pointer", fontSize:16 }}>×</button>
        </div>
      )}

      {/* ── Body ── */}
      <div style={{ display:"flex", flex:1, overflow:"hidden" }}>

        {/* ── Sidebar ── */}
        {showSidebar && (
          <div style={{ width:260, flexShrink:0, background:T.surface,
            borderRight:`1px solid ${T.border}`, display:"flex", flexDirection:"column", overflow:"hidden" }}>
            {/* Drop zone */}
            <div onDragOver={e=>{e.preventDefault();setDragOver(true);}} onDragLeave={()=>setDragOver(false)}
              onDrop={handleDrop} onClick={()=>fileRef.current?.click()}
              style={{ margin:12, padding:"16px 12px", borderRadius:8,
                border:`2px dashed ${dragOver?T.em:T.border}`, background:dragOver?`${T.em}0A`:"transparent",
                textAlign:"center", cursor:"pointer", transition:"all .2s" }}>
              <div style={{ fontSize:24, marginBottom:6 }}>📂</div>
              <div style={{ fontSize:11, color:T.mid }}>Drop Excel / CSV here<br/>or click to browse</div>
            </div>
            <div style={{ padding:"0 12px 8px", fontSize:10, color:T.mid, letterSpacing:1 }}>
              LOADED FILES ({files.length})
            </div>
            <div style={{ flex:1, overflowY:"auto", padding:"0 12px 12px" }}>
              {files.length===0 ? (
                <div style={{ color:T.mid, fontSize:11, textAlign:"center", padding:"20px 0" }}>
                  No files loaded.<br/>Upload above or place files in<br/>
                  <code style={{ fontSize:10, color:T.emL }}>`backend/data/excel/`</code><br/>
                  then click Reload Folder.
                </div>
              ) : (
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {files.map(f => {
                    const totalR = f.sheets?.reduce((a,s)=>a+s.rows,0)||0;
                    const schema = f.sheets?.[0]?.schema||"generic";
                    const col = SCHEMA_COLORS[schema]||T.mid;
                    return (
                      <div key={f.filename}>
                        <div style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 10px",
                          background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6, borderLeft:`3px solid ${col}` }}>
                          <span style={{ fontSize:16 }}>{SCHEMA_ICONS[schema]||"📊"}</span>
                          <div style={{ flex:1, minWidth:0 }}>
                            <div style={{ fontSize:11, color:T.white, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{f.filename}</div>
                            <div style={{ fontSize:9, color:T.mid }}>{totalR} rows · <span style={{ color:col }}>{schema}</span></div>
                          </div>
                          <button onClick={()=>handleRemove(f.filename)}
                            style={{ background:"none", border:"none", color:T.mid, cursor:"pointer", fontSize:14, padding:0 }}>×</button>
                        </div>
                        {f.sheets?.length>1 && f.sheets.map(s => (
                          <div key={s.sheet} style={{ paddingLeft:14, marginTop:2, fontSize:9, color:T.mid }}>
                            📋 {s.sheet}: {s.rows} rows · {s.columns?.length} cols
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div style={{ borderTop:`1px solid ${T.border}`, padding:"10px 12px", fontSize:9, color:T.mid, lineHeight:1.6 }}>
              ⬡ GFR 2017 · 7th CPC · CGHS · SR Rules · GeM
            </div>
          </div>
        )}

        {/* ── Chat area ── */}
        <div style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden" }}>
          <div style={{ flex:1, overflowY:"auto", padding:"16px 20px" }}>
            {messages.map(msg => (
              <div key={msg.id} style={{ marginBottom:16 }}>
                {msg.role==="user" ? (
                  <div style={{ display:"flex", justifyContent:"flex-end" }}>
                    <div style={{ background:`${T.em}18`, border:`1px solid ${T.em}33`,
                      borderRadius:"12px 12px 2px 12px", padding:"10px 16px",
                      maxWidth:"80%", fontSize:13, color:T.smoke, lineHeight:1.6 }}>{msg.text}</div>
                  </div>
                ) : (
                  <div style={{ display:"flex", gap:10, alignItems:"flex-start" }}>
                    <div style={{ width:28, height:28, borderRadius:6, flexShrink:0,
                      background:`linear-gradient(135deg,${T.em},${T.emD})`,
                      display:"flex", alignItems:"center", justifyContent:"center", fontSize:14 }}>📊</div>
                    <div style={{ background:T.surface, border:`1px solid ${T.border}`,
                      borderRadius:"2px 12px 12px 12px", padding:"12px 16px", maxWidth:"90%", flex:1 }}>
                      {msg.streaming && msg.text==="" ? (
                        <div style={{ display:"flex", gap:4, padding:"4px 0" }}>
                          {[0,1,2].map(i=><div key={i} style={{ width:7, height:7, borderRadius:"50%", background:T.em, animation:"xaPulse 1.2s ease-in-out infinite", animationDelay:`${i*.2}s` }}/>)}
                        </div>
                      ) : (
                        <div style={{ fontSize:13, lineHeight:1.7, color:T.smoke }}>{renderMarkdown(msg.text)}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div style={{ display:"flex", gap:10, alignItems:"center", marginBottom:16 }}>
                <div style={{ width:28, height:28, borderRadius:6, background:`linear-gradient(135deg,${T.em},${T.emD})`,
                  display:"flex", alignItems:"center", justifyContent:"center", fontSize:14 }}>📊</div>
                <div style={{ display:"flex", alignItems:"center", gap:8, fontSize:12, color:T.mid }}>
                  <Spinner/> Reading Excel data and querying LLM…
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Quick prompts */}
          {messages.length<=1 && files.length>0 && (
            <div style={{ padding:"8px 20px", borderTop:`1px solid ${T.border}33` }}>
              <div style={{ fontSize:10, color:T.mid, letterSpacing:1, marginBottom:8 }}>QUICK QUESTIONS</div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                {QUICK_PROMPTS.map((q,i)=>(
                  <button key={i} onClick={()=>sendMessage(q)}
                    style={{ background:T.surf2, border:`1px solid ${T.border}`, borderRadius:4,
                      padding:"5px 10px", fontSize:11, color:T.smoke, cursor:"pointer" }}>{q}</button>
                ))}
              </div>
            </div>
          )}

          {/* Advisory */}
          <div style={{ padding:"4px 20px", background:`${T.em}08`, borderTop:`1px solid ${T.em}22`, flexShrink:0 }}>
            <span style={{ fontSize:9, color:`${T.emL}99`, letterSpacing:.5 }}>
              ⬡ AI answers are based on uploaded data — Finance Officer must verify before action per GFR 2017 Rule 21
            </span>
          </div>

          {/* Input */}
          <div style={{ padding:"12px 20px", background:T.surface, borderTop:`1px solid ${T.border}`, flexShrink:0 }}>
            <div style={{ display:"flex", gap:10, alignItems:"flex-end" }}>
              <textarea value={input} onChange={e=>setInput(e.target.value)}
                onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage();}}}
                placeholder={files.length===0 ? "Upload an Excel file first…" : "Ask anything about your data — totals, compliance, filters…"}
                rows={2}
                style={{ flex:1, background:T.input, border:`1px solid ${T.border}`, borderRadius:8,
                  padding:"10px 14px", fontSize:13, fontFamily:"'DM Mono',monospace", resize:"none",
                  outline:"none", lineHeight:1.5, color:T.white, opacity:files.length===0?0.5:1 }} />
              <button onClick={()=>sendMessage()} disabled={loading||!input.trim()}
                style={{ background:(loading||!input.trim())?`${T.dim}55`:`linear-gradient(135deg,${T.em},${T.emD})`,
                  color:(loading||!input.trim())?T.mid:"#fff", border:"none", borderRadius:8,
                  padding:"12px 16px", cursor:loading?"wait":"pointer", fontSize:18, flexShrink:0, fontWeight:700 }}>
                {loading?<Spinner size={18}/>:"↑"}
              </button>
            </div>
            <div style={{ fontSize:9, color:T.dim, marginTop:5 }}>
              Enter to send · Shift+Enter for new line
              {files.length>0 && ` · ${files.length} file(s) · ${totalRows.toLocaleString()} rows`}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
