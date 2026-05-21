import { useState, useEffect, useRef, useCallback } from "react";

// ── Config ─────────────────────────────────────────────────────
const BACKEND = import.meta.env.VITE_BACKEND_URL || "http://localhost:8001";

// ── Theme ──────────────────────────────────────────────────────
const T = {
  bg:      "#0C0F0E",
  surface: "#121916",
  surf2:   "#19211E",
  surf3:   "#1F2B27",
  border:  "#243028",
  em:      "#10B981",
  emD:     "#059669",
  emL:     "#34D399",
  gold:    "#D97706",
  goldL:   "#FCD34D",
  red:     "#EF4444",
  blue:    "#3B82F6",
  blueL:   "#93C5FD",
  white:   "#F8F5EE",
  smoke:   "#C9C4B8",
  mid:     "#6B7B72",
  dim:     "#2A3830",
  input:   "#090D0B",
};

// ── Markdown renderer ─────────────────────────────────────────
function renderMarkdown(text) {
  if (!text) return null;
  const lines = text.split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Table
    if (line.trim().startsWith("|")) {
      const tbl = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) { tbl.push(lines[i]); i++; }
      const rows = tbl
        .filter(l => !l.match(/^\|[-\s|]+\|$/))
        .map(l => l.split("|").slice(1,-1).map(c => c.trim()));
      if (rows.length > 0) {
        out.push(
          <div key={`t${i}`} style={{ overflowX:"auto", margin:"10px 0" }}>
            <table style={{ borderCollapse:"collapse", width:"100%", fontSize:12 }}>
              <thead>
                <tr style={{ background:T.surf3 }}>
                  {rows[0].map((h,ci) => (
                    <th key={ci} style={{ padding:"6px 12px", textAlign:"left",
                      color:T.goldL, fontFamily:"'DM Mono',monospace", fontSize:11,
                      borderBottom:`2px solid ${T.border}` }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(1).map((row,ri) => (
                  <tr key={ri} style={{ background:ri%2===0?"transparent":T.surf2,
                    borderBottom:`1px solid ${T.border}33` }}>
                    {row.map((cell,ci) => (
                      <td key={ci} style={{ padding:"5px 12px", color:T.smoke, fontSize:12 }}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    // Code block
    if (line.startsWith("```")) {
      const code = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) { code.push(lines[i]); i++; }
      i++;
      out.push(
        <pre key={`c${i}`} style={{ background:T.input, borderRadius:6, padding:"10px 14px",
          fontFamily:"'DM Mono',monospace", fontSize:11, color:T.smoke,
          overflowX:"auto", margin:"8px 0", border:`1px solid ${T.border}` }}>
          {code.join("\n")}
        </pre>
      );
      continue;
    }

    const renderInline = (t) => {
      const parts = t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
      return parts.map((p, pi) => {
        if (p.startsWith("**") && p.endsWith("**"))
          return <strong key={pi} style={{ color:T.white }}>{p.slice(2,-2)}</strong>;
        if (p.startsWith("`") && p.endsWith("`"))
          return <code key={pi} style={{ background:T.surf3, color:T.goldL,
            padding:"1px 5px", borderRadius:3, fontSize:"0.88em",
            fontFamily:"'DM Mono',monospace" }}>{p.slice(1,-1)}</code>;
        return p;
      });
    };

    if (line.startsWith("### "))
      out.push(<div key={i} style={{ fontWeight:700, fontSize:14, color:T.blueL, margin:"10px 0 4px", fontFamily:"'DM Mono',monospace" }}>{renderInline(line.slice(4))}</div>);
    else if (line.startsWith("## "))
      out.push(<div key={i} style={{ fontWeight:700, fontSize:16, color:T.goldL, margin:"12px 0 4px", fontFamily:"'DM Mono',monospace" }}>{renderInline(line.slice(3))}</div>);
    else if (line.startsWith("# "))
      out.push(<div key={i} style={{ fontWeight:700, fontSize:18, color:T.white, margin:"14px 0 6px", fontFamily:"'DM Mono',monospace" }}>{renderInline(line.slice(2))}</div>);
    else if (line.match(/^[-*•]\s/))
      out.push(
        <div key={i} style={{ display:"flex", gap:8, marginBottom:3 }}>
          <span style={{ color:T.em, flexShrink:0 }}>▸</span>
          <span style={{ fontSize:13, color:T.smoke, lineHeight:1.6 }}>{renderInline(line.replace(/^[-*•]\s/, ""))}</span>
        </div>
      );
    else if (line.trim() === "")
      out.push(<div key={i} style={{ height:6 }} />);
    else
      out.push(<div key={i} style={{ fontSize:13, color:T.smoke, lineHeight:1.7 }}>{renderInline(line)}</div>);

    i++;
  }
  return out;
}

// ── Spinner ────────────────────────────────────────────────────
function Spinner({ size=14 }) {
  return (
    <span style={{ display:"inline-block", width:size, height:size,
      border:`2px solid ${T.dim}`, borderTopColor:T.em,
      borderRadius:"50%", animation:"xaSpin 0.8s linear infinite",
      flexShrink:0 }} />
  );
}

// ── File badge ─────────────────────────────────────────────────
function FileBadge({ filename, rows, schema, onRemove }) {
  const schemaColors = {
    salary:T.em, budget:T.gold, procurement:T.blue, medical:T.red,
    tour:"#D97706", contingency:"#A78BFA", audit:"#F59E0B", generic:T.mid,
  };
  const schemaIcons = { salary:"💰", budget:"📊", procurement:"🛒", medical:"🏥", tour:"✈️", contingency:"🗂", audit:"🔍", generic:"📄" };
  const col = schemaColors[schema] || T.em;
  return (
    <div style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 12px",
      background:T.surf2, border:`1px solid ${T.border}`, borderRadius:6,
      borderLeft:`3px solid ${col}` }}>
      <span style={{ fontSize:18 }}>{schemaIcons[schema] || "📊"}</span>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:12, color:T.white,
          overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{filename}</div>
        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:T.mid, display:"flex", gap:10 }}>
          {rows !== undefined && <span>{rows} rows</span>}
          {schema && schema !== "generic" && <span style={{ color:col }}>{schema}</span>}
        </div>
      </div>
      {onRemove && (
        <button onClick={() => onRemove(filename)}
          style={{ background:"none", border:"none", color:T.mid,
            cursor:"pointer", fontSize:16, padding:0, lineHeight:1 }}>×</button>
      )}
    </div>
  );
}

// ── Quick prompts ──────────────────────────────────────────────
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

// ══════════════════════════════════════════════════════════════
//  EXCEL AGENT
// ══════════════════════════════════════════════════════════════
export default function ExcelAgent() {
  const [files, setFiles]           = useState([]);
  const [messages, setMessages]     = useState([{
    id:0, role:"assistant",
    text:`# Welcome to Excel Agent 📊\n\nUpload any Finance-SAHAYAK Excel register and ask me anything about the data.\n\n**Supported files:**\n- Salary Register (.xlsx)\n- Budget Statement (.xlsx)\n- Procurement Register (.xlsx)\n- Medical Claims (.xlsx)\n- TA/DA Bills (.xlsx)\n- Contingency Bills (.xlsx)\n- Any custom .xlsx or .csv\n\n**Example questions:**\n- *"List all salary records with status Pending"*\n- *"What is the total value of all procurement orders?"*\n- *"Are there any GFR compliance violations in this data?"*\n- *"Show me the top 5 medical claims by amount"*`,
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
        if (r.ok) {
          const d = await r.json();
          setBackendOk(true);
          setOllamaOk(d.ollama ?? true);
        }
      } catch { setBackendOk(false); }
    };
    check();
    const t = setInterval(check, 15000);
    return () => clearInterval(t);
  }, []);

  // ── Load templates ───────────────────────────────────────────
  useEffect(() => {
    fetch(`${BACKEND}/api/excel/templates`)
      .then(r => r.json())
      .then(d => setTemplates(d.templates || []))
      .catch(() => {});
  }, []);

  // ── Scroll to bottom ─────────────────────────────────────────
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior:"smooth" });
  }, [messages, loading]);

  // ── Upload file ──────────────────────────────────────────────
  const handleUpload = async (fileObj) => {
    if (!fileObj) return;
    const ext = fileObj.name.split(".").pop().toLowerCase();
    if (!["xlsx","xls","csv","xlsm"].includes(ext)) {
      alert("Only .xlsx, .xls, .xlsm, or .csv files are supported");
      return;
    }
    setUploading(true);
    const fd = new FormData();
    fd.append("file", fileObj);
    fd.append("question", "");
    try {
      const r = await fetch(`${BACKEND}/api/excel/upload`, { method:"POST", body:fd });
      const d = await r.json();
      if (r.ok) {
        setFiles(prev => {
          const filtered = prev.filter(f => f.filename !== d.filename);
          return [...filtered, {
            filename: d.filename,
            rows: d.row_count,
            schema: d.schema,
            schema_display: d.schema_display,
            headers: d.headers,
            numeric_stats: d.numeric_stats,
            summary_text: d.summary_text,
          }];
        });
        const statLines = Object.entries(d.numeric_stats || {}).slice(0,4)
          .map(([col, s]) => `- **${col}**: sum ₹${s.sum.toLocaleString("en-IN")} · avg ₹${s.avg.toFixed(0)} · ${s.count} rows`).join("\n");
        setMessages(m => [...m, {
          id: msgId.current++, role:"assistant",
          text: `✅ **${d.filename}** loaded — ${d.row_count} rows · Schema: **${d.schema_display}**\n\n**Columns:** \`${d.headers.slice(0,8).join("`, `")}${d.headers.length>8?`\` … +${d.headers.length-8} more`:"`"}\n\n${statLines ? `**Numeric Columns:**\n${statLines}\n\n` : ""}You can now ask me anything about this data.`,
        }]);
      } else {
        alert(d.detail || "Upload failed");
      }
    } catch (e) { alert("Upload error: " + e.message); }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  // ── Drag & drop ──────────────────────────────────────────────
  const handleDrop = (e) => {
    e.preventDefault(); setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) handleUpload(f);
  };

  // ── Remove file ──────────────────────────────────────────────
  const handleRemove = (filename) => {
    setFiles(prev => prev.filter(f => f.filename !== filename));
    setMessages(m => [...m, {
      id: msgId.current++, role:"assistant",
      text: `🗑️ **${filename}** removed from session.`,
    }]);
  };

  // ── Send message ─────────────────────────────────────────────
  const sendMessage = async (text) => {
    const userText = (text || input).trim();
    if (!userText || loading) return;
    setInput("");
    if (files.length === 0) {
      setMessages(m => [...m, {
        id: msgId.current++, role:"assistant",
        text: "⚠️ Please upload an Excel or CSV file first before asking questions.",
      }]);
      return;
    }

    const uid = msgId.current++;
    setMessages(m => [...m, { id:uid, role:"user", text:userText }]);
    setLoading(true); setStatus("thinking");

    const aid = msgId.current++;
    setMessages(m => [...m, { id:aid, role:"assistant", text:"", streaming:true }]);

    try {
      // Build context from all loaded files
      const fileContext = files.map(f =>
        `File: ${f.filename} (${f.schema_display}, ${f.rows} rows)\n${f.summary_text || ""}`
      ).join("\n\n---\n\n");

      const history = messages.slice(-8).map(m => ({ role:m.role, text:m.text }));

      const r = await fetch(`${BACKEND}/api/excel/analyze`, {
        method:"POST",
        headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({
          schema: files[0]?.schema || "generic",
          summary_text: fileContext,
          question: userText,
          history,
        }),
      });

      if (!r.ok) throw new Error(`${r.status}`);
      const d = await r.json();
      const filesTag = files.length > 0
        ? `\n\n---\n*📂 Source: ${files.map(f=>f.filename).join(", ")}*`
        : "";

      setMessages(m => m.map(msg =>
        msg.id === aid
          ? { ...msg, text:(d.ai_analysis || d.response || "No response") + filesTag, streaming:false }
          : msg
      ));
    } catch (err) {
      setMessages(m => m.map(msg =>
        msg.id === aid
          ? { ...msg,
              text:`**Connection Error**\n\`${err.message}\`\n\nMake sure the Finance-SAHAYAK backend is running:\n\`\`\`\nuvicorn main:app --reload --port 8001\n\`\`\``,
              streaming:false }
          : msg
      ));
    }
    setLoading(false); setStatus("idle");
  };

  const totalRows = files.reduce((a,f) => a + (f.rows||0), 0);

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"100%",
      background:T.bg, fontFamily:"'DM Mono',monospace, system-ui", color:T.white }}>
      <style>{`
        @keyframes xaSpin { to { transform:rotate(360deg) } }
        @keyframes xaPulse { 0%,100%{opacity:.4}50%{opacity:1} }
      `}</style>

      {/* ── Header ── */}
      <div style={{ background:T.surface, borderBottom:`2px solid ${T.em}`,
        padding:"0 20px", height:54, display:"flex", alignItems:"center", gap:14, flexShrink:0 }}>

        <div style={{ width:34, height:34, borderRadius:8,
          background:`linear-gradient(135deg,${T.em},${T.emD})`,
          display:"flex", alignItems:"center", justifyContent:"center", fontSize:18 }}>📊</div>

        <div>
          <div style={{ fontWeight:700, fontSize:15, letterSpacing:.3, color:T.white }}>
            Excel Agent
            <span style={{ marginLeft:8, fontSize:9, background:`${T.em}18`,
              color:T.emL, border:`1px solid ${T.em}44`, borderRadius:3,
              padding:"1px 6px", fontFamily:"'DM Mono',monospace", letterSpacing:1 }}>
              AI POWERED
            </span>
          </div>
          <div style={{ fontSize:10, color: status==="thinking" ? T.goldL : T.em,
            fontFamily:"'DM Mono',monospace", letterSpacing:.5 }}>
            <span style={{ display:"inline-block", width:7, height:7, borderRadius:"50%",
              background: status==="thinking" ? T.goldL : (backendOk ? T.emL : T.red),
              marginRight:5, animation: status==="thinking" ? "xaPulse 1s infinite" : "none" }} />
            {status==="thinking" ? "Reading Excel data + querying LLM…"
              : backendOk ? `Ready · ${files.length} file(s) · ${totalRows.toLocaleString()} rows`
              : "Backend offline — run: uvicorn main:app --port 8001"}
          </div>
        </div>

        <div style={{ marginLeft:"auto", display:"flex", gap:8, alignItems:"center" }}>
          <div style={{ fontSize:11, color: ollamaOk ? T.emL : T.red,
            fontFamily:"'DM Mono',monospace", padding:"4px 8px",
            background: ollamaOk ? `${T.em}18` : `${T.red}18`,
            border:`1px solid ${ollamaOk ? T.em : T.red}44`, borderRadius:4 }}>
            {ollamaOk ? "⬡ Ollama LIVE" : "⬡ Ollama OFFLINE"}
          </div>

          {/* Templates */}
          <button onClick={() => setShowTemplates(v => !v)}
            style={{ background:T.surf2, color:T.smoke, border:`1px solid ${T.border}`,
              borderRadius:6, padding:"6px 12px", fontSize:12, cursor:"pointer" }}>
            📥 Templates
          </button>

          {/* Upload */}
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.xlsm"
            style={{ display:"none" }}
            onChange={e => handleUpload(e.target.files[0])} />
          <button onClick={() => fileRef.current?.click()} disabled={uploading}
            style={{ background:`linear-gradient(135deg,${T.em},${T.emD})`,
              color:"#fff", border:"none", borderRadius:6, padding:"6px 14px",
              fontSize:12, cursor:"pointer", fontWeight:700,
              display:"flex", alignItems:"center", gap:6 }}>
            {uploading ? <Spinner/> : "↑"} Upload Excel / CSV
          </button>

          {/* Toggle sidebar */}
          <button onClick={() => setShowSidebar(v => !v)}
            style={{ background:T.surf2, color:T.mid, border:`1px solid ${T.border}`,
              borderRadius:6, padding:"6px 10px", fontSize:13, cursor:"pointer" }}>
            {showSidebar ? "◂" : "▸"}
          </button>
        </div>
      </div>

      {/* ── Templates dropdown ── */}
      {showTemplates && templates.length > 0 && (
        <div style={{ background:T.surf2, borderBottom:`1px solid ${T.border}`,
          padding:"12px 20px", display:"flex", flexWrap:"wrap", gap:8, flexShrink:0 }}>
          <span style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:T.mid,
            letterSpacing:1, alignSelf:"center" }}>DOWNLOAD TEMPLATE:</span>
          {templates.map(t => (
            <a key={t.key} href={`${BACKEND}/api/excel/templates/${t.key}`} target="_blank" rel="noreferrer"
              style={{ background:`${T.em}18`, border:`1px solid ${T.em}44`, borderRadius:4,
                padding:"4px 12px", fontSize:11, color:T.emL,
                fontFamily:"'DM Mono',monospace", textDecoration:"none" }}>
              ⬇ {t.display}
            </a>
          ))}
          <button onClick={() => setShowTemplates(false)}
            style={{ marginLeft:"auto", background:"none", border:"none",
              color:T.mid, cursor:"pointer", fontSize:16 }}>×</button>
        </div>
      )}

      {/* ── Body ── */}
      <div style={{ display:"flex", flex:1, overflow:"hidden" }}>

        {/* ── Sidebar ── */}
        {showSidebar && (
          <div style={{ width:260, flexShrink:0, background:T.surface,
            borderRight:`1px solid ${T.border}`, display:"flex",
            flexDirection:"column", overflow:"hidden" }}>

            {/* Drop zone */}
            <div
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
              style={{ margin:12, padding:"16px 12px", borderRadius:8,
                border:`2px dashed ${dragOver ? T.em : T.border}`,
                background: dragOver ? `${T.em}0A` : "transparent",
                textAlign:"center", cursor:"pointer", transition:"all .2s" }}>
              <div style={{ fontSize:24, marginBottom:6 }}>📂</div>
              <div style={{ fontSize:11, color:T.mid, fontFamily:"'DM Mono',monospace" }}>
                Drop Excel / CSV here<br/>or click to browse
              </div>
            </div>

            {/* Files label */}
            <div style={{ padding:"0 12px 8px", fontFamily:"'DM Mono',monospace",
              fontSize:10, color:T.mid, letterSpacing:1 }}>
              LOADED FILES ({files.length})
            </div>

            <div style={{ flex:1, overflowY:"auto", padding:"0 12px 12px" }}>
              {files.length === 0 ? (
                <div style={{ color:T.mid, fontSize:11, textAlign:"center",
                  padding:"20px 0", fontFamily:"'DM Mono',monospace" }}>
                  No files loaded yet.<br/>Upload a register above.
                </div>
              ) : (
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {files.map(f => (
                    <FileBadge key={f.filename} filename={f.filename}
                      rows={f.rows} schema={f.schema} onRemove={handleRemove} />
                  ))}
                </div>
              )}
            </div>

            {/* Advisory */}
            <div style={{ borderTop:`1px solid ${T.border}`, padding:"10px 12px",
              fontFamily:"'DM Mono',monospace", fontSize:9, color:T.mid, lineHeight:1.6 }}>
              ⬡ GFR 2017 · 7th CPC · CGHS · SR Rules · GeM compliance analysis
            </div>
          </div>
        )}

        {/* ── Chat area ── */}
        <div style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden" }}>

          {/* Messages */}
          <div style={{ flex:1, overflowY:"auto", padding:"16px 20px" }}>
            {messages.map(msg => (
              <div key={msg.id} style={{ marginBottom:16 }}>
                {msg.role === "user" ? (
                  <div style={{ display:"flex", justifyContent:"flex-end" }}>
                    <div style={{ background:`${T.em}18`, border:`1px solid ${T.em}33`,
                      borderRadius:"12px 12px 2px 12px", padding:"10px 16px",
                      maxWidth:"80%", fontSize:13, color:T.smoke, lineHeight:1.6 }}>
                      {msg.text}
                    </div>
                  </div>
                ) : (
                  <div style={{ display:"flex", gap:10, alignItems:"flex-start" }}>
                    <div style={{ width:28, height:28, borderRadius:6, flexShrink:0,
                      background:`linear-gradient(135deg,${T.em},${T.emD})`,
                      display:"flex", alignItems:"center", justifyContent:"center",
                      fontSize:14 }}>📊</div>
                    <div style={{ background:T.surface, border:`1px solid ${T.border}`,
                      borderRadius:"2px 12px 12px 12px", padding:"12px 16px",
                      maxWidth:"90%", flex:1 }}>
                      {msg.streaming && msg.text === "" ? (
                        <div style={{ display:"flex", gap:4, padding:"4px 0" }}>
                          {[0,1,2].map(i => (
                            <div key={i} style={{ width:7, height:7, borderRadius:"50%",
                              background:T.em, animation:"xaPulse 1.2s ease-in-out infinite",
                              animationDelay:`${i*.2}s` }} />
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize:13, lineHeight:1.7, color:T.smoke }}>
                          {renderMarkdown(msg.text)}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div style={{ display:"flex", gap:10, alignItems:"center", marginBottom:16 }}>
                <div style={{ width:28, height:28, borderRadius:6,
                  background:`linear-gradient(135deg,${T.em},${T.emD})`,
                  display:"flex", alignItems:"center", justifyContent:"center",
                  fontSize:14 }}>📊</div>
                <div style={{ display:"flex", alignItems:"center", gap:8,
                  fontSize:12, color:T.mid, fontFamily:"'DM Mono',monospace" }}>
                  <Spinner/> Reading data and querying LLM…
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Quick prompts — shown when file loaded but no questions yet */}
          {messages.length <= 1 && files.length > 0 && (
            <div style={{ padding:"8px 20px", borderTop:`1px solid ${T.border}33` }}>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10,
                color:T.mid, letterSpacing:1, marginBottom:8 }}>QUICK QUESTIONS</div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                {QUICK_PROMPTS.map((q,i) => (
                  <button key={i} onClick={() => sendMessage(q)}
                    style={{ background:T.surf2, border:`1px solid ${T.border}`,
                      borderRadius:4, padding:"5px 10px", fontSize:11,
                      color:T.smoke, cursor:"pointer", fontFamily:"'DM Mono',monospace" }}>
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Advisory bar */}
          <div style={{ padding:"4px 20px", background:`${T.em}08`,
            borderTop:`1px solid ${T.em}22`, flexShrink:0 }}>
            <span style={{ fontSize:9, color:`${T.emL}99`,
              fontFamily:"'DM Mono',monospace", letterSpacing:.5 }}>
              ⬡ AI answers are based on uploaded data — Finance Officer must verify before action per GFR 2017 Rule 21
            </span>
          </div>

          {/* Input */}
          <div style={{ padding:"12px 20px", background:T.surface,
            borderTop:`1px solid ${T.border}`, flexShrink:0 }}>
            <div style={{ display:"flex", gap:10, alignItems:"flex-end" }}>
              <textarea
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key==="Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
                }}
                placeholder={
                  files.length === 0
                    ? "Upload an Excel or CSV file first, then ask questions…"
                    : "Ask anything about your data — totals, compliance, filters, comparisons…"
                }
                rows={2}
                style={{ flex:1, background:T.input, border:`1px solid ${T.border}`,
                  borderRadius:8, padding:"10px 14px", fontSize:13,
                  fontFamily:"'DM Mono',monospace", resize:"none", outline:"none",
                  lineHeight:1.5, color:T.white,
                  opacity: files.length===0 ? 0.5 : 1 }}
              />
              <button
                onClick={() => sendMessage()}
                disabled={loading || !input.trim()}
                style={{ background:(loading||!input.trim()) ? `${T.dim}55`
                    : `linear-gradient(135deg,${T.em},${T.emD})`,
                  color:(loading||!input.trim()) ? T.mid : "#fff",
                  border:"none", borderRadius:8, padding:"12px 16px",
                  cursor:loading?"wait":"pointer", fontSize:18,
                  flexShrink:0, fontWeight:700, transition:"background .15s" }}>
                {loading ? <Spinner size={18}/> : "↑"}
              </button>
            </div>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:9, color:T.dim, marginTop:5 }}>
              Enter to send · Shift+Enter for new line
              {files.length > 0 && ` · ${files.length} file(s) · ${totalRows.toLocaleString()} rows loaded`}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
