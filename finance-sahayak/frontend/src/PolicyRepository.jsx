import { useState, useEffect, useRef, useCallback } from "react";

// ── Config ─────────────────────────────────────────────────────
const BACKEND = import.meta.env.VITE_BACKEND_URL || "http://localhost:8001";

// ── Theme ──────────────────────────────────────────────────────
const T = {
  bg:      "#0A0D1A",
  surface: "#0F1528",
  surf2:   "#141D38",
  surf3:   "#1A2545",
  border:  "#243060",
  purple:  "#7C3AED",
  purpleL: "#A78BFA",
  purpleD: "#5B21B6",
  gold:    "#D97706",
  goldL:   "#FCD34D",
  green:   "#059669",
  greenL:  "#34D399",
  red:     "#EF4444",
  blue:    "#3B82F6",
  white:   "#F1F5F9",
  smoke:   "#CBD5E1",
  mid:     "#64748B",
  dim:     "#334155",
  input:   "#0A1020",
};

// ── Markdown renderer ─────────────────────────────────────────
function renderAnswer(text) {
  if (!text) return null;
  return text.split("\n").map((line, i) => {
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
      return <div key={i} style={{ fontWeight:700, fontSize:14, color:T.purpleL,
        margin:"10px 0 4px", fontFamily:"'DM Mono',monospace" }}>{renderInline(line.slice(4))}</div>;
    if (line.startsWith("## "))
      return <div key={i} style={{ fontWeight:700, fontSize:16, color:T.goldL,
        margin:"12px 0 4px", fontFamily:"'DM Mono',monospace" }}>{renderInline(line.slice(3))}</div>;
    if (line.startsWith("# "))
      return <div key={i} style={{ fontWeight:700, fontSize:18, color:T.white,
        margin:"14px 0 6px", fontFamily:"'DM Mono',monospace" }}>{renderInline(line.slice(2))}</div>;
    if (line.match(/^[-*•]\s/))
      return (
        <div key={i} style={{ display:"flex", gap:8, marginBottom:4 }}>
          <span style={{ color:T.purple, flexShrink:0 }}>▸</span>
          <span style={{ fontSize:13, color:T.smoke, lineHeight:1.6 }}>{renderInline(line.replace(/^[-*•]\s/,""))}</span>
        </div>
      );
    if (line.trim() === "") return <div key={i} style={{ height:6 }} />;
    return <div key={i} style={{ fontSize:13, color:T.smoke, lineHeight:1.7 }}>{renderInline(line)}</div>;
  });
}

// ── Spinner ────────────────────────────────────────────────────
function Spinner({ size=14 }) {
  return <span style={{ display:"inline-block", width:size, height:size,
    border:`2px solid ${T.dim}`, borderTopColor:T.purple,
    borderRadius:"50%", animation:"prSpin 0.8s linear infinite", flexShrink:0 }} />;
}

// ── Category metadata ─────────────────────────────────────────
const CAT_META = {
  procurement: { icon:"🛒", color:"#3B82F6",  label:"Procurement & GeM" },
  salary:      { icon:"💰", color:"#10B981",  label:"Salary & Pay (7th CPC)" },
  medical:     { icon:"🏥", color:"#EF4444",  label:"Medical (CGHS / CS(MA))" },
  tour:        { icon:"✈️", color:"#D97706",  label:"Tour & TA/DA (SR Rules)" },
  contingency: { icon:"🗂", color:"#A78BFA",  label:"Contingency Bills (GFR)" },
  audit:       { icon:"🔍", color:"#F59E0B",  label:"Audit (GFR / CAG)" },
  payment:     { icon:"🏦", color:"#14B8A6",  label:"PFMS & Payments" },
  integrity:   { icon:"⚖️", color:"#64748B",  label:"CVC Integrity" },
};

const QUICK_QUERIES = [
  "What is the quotation threshold under GFR Rule 154?",
  "How many days to settle TA/DA advance per SR Rule 170?",
  "What is the current DA rate for 7th CPC employees?",
  "Which hospitals are covered under CGHS?",
  "What is the GeM mandatory procurement rule?",
  "When is Finance Controller concurrence required?",
  "What documents are required for medical reimbursement?",
  "What is the penalty for late TA/DA settlement?",
];

// ══════════════════════════════════════════════════════════════
//  POLICY REPOSITORY
// ══════════════════════════════════════════════════════════════
export default function PolicyRepository() {
  const [activeTab, setActiveTab]   = useState("docs");
  const [categories, setCategories] = useState([]);
  const [activeCat, setActiveCat]   = useState(null);
  const [catPolicies, setCatPolicies] = useState([]);
  const [selectedPolicy, setSelectedPolicy] = useState(null);
  const [totalPolicies, setTotalPolicies]   = useState(0);
  const [searchQ, setSearchQ]       = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching]   = useState(false);
  const [messages, setMessages]     = useState([{
    id:0, role:"assistant",
    text:"# Policy Repository 📋\n\nSearch and browse government finance regulations. Ask any compliance question and get answers grounded in GFR 2017, 7th CPC, CGHS, SR Rules, GeM guidelines and CVC circulars.\n\n**Available policy categories:**\n- **GFR 2017** — Procurement, Contingency, Audit rules\n- **7th CPC** — Pay Matrix, DA, HRA, Allowances\n- **CGHS / CS(MA)** — Medical reimbursement rules\n- **SR Rules** — Tour & TA/DA settlement\n- **GeM Guidelines** — e-Marketplace procurement process\n- **CVC** — Integrity and transparency requirements\n- **PFMS** — Payment and reconciliation rules\n\nUse the **Documents** tab to browse rules or **Policy Query** to ask questions.",
  }]);
  const [input, setInput]           = useState("");
  const [querying, setQuerying]     = useState(false);
  const [backendOk, setBackendOk]   = useState(false);
  const [dragOver, setDragOver]     = useState(false);
  const [uploading, setUploading]   = useState(false);
  // Uploaded user documents (PDF/DOCX)
  const [uploadedDocs, setUploadedDocs] = useState([]);

  const fileRef   = useRef(null);
  const bottomRef = useRef(null);
  const msgId     = useRef(1);

  // ── Load categories ──────────────────────────────────────────
  const refresh = useCallback(async () => {
    try {
      const r = await fetch(`${BACKEND}/api/policy/categories`);
      if (r.ok) {
        const d = await r.json();
        setCategories(d.categories || []);
        setTotalPolicies(d.total_policies || 0);
        setBackendOk(true);
      }
    } catch { setBackendOk(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // ── Scroll ───────────────────────────────────────────────────
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior:"smooth" });
  }, [messages, querying]);

  // ── Load category ────────────────────────────────────────────
  const loadCategory = async (key) => {
    setActiveCat(key); setSelectedPolicy(null);
    try {
      const r = await fetch(`${BACKEND}/api/policy/rules/${key}`);
      const d = await r.json();
      setCatPolicies(d.policies || []);
    } catch { setCatPolicies([]); }
  };

  // ── Load single policy ───────────────────────────────────────
  const loadPolicy = async (id) => {
    try {
      const r = await fetch(`${BACKEND}/api/policy/${id}`);
      const d = await r.json();
      setSelectedPolicy(d);
    } catch { setSelectedPolicy(null); }
  };

  // ── Search ───────────────────────────────────────────────────
  const handleSearch = async () => {
    if (!searchQ.trim()) return;
    setSearching(true); setSearchResults([]);
    try {
      const r = await fetch(`${BACKEND}/api/policy/search?q=${encodeURIComponent(searchQ)}`);
      const d = await r.json();
      setSearchResults(d.results || []);
    } catch { setSearchResults([]); }
    setSearching(false);
  };

  // ── Refresh uploaded docs list ──────────────────────────────
  const refreshDocs = useCallback(async () => {
    try {
      const r = await fetch(`${BACKEND}/api/policy/files`);
      if (r.ok) {
        const d = await r.json();
        setUploadedDocs(d.files || []);
      }
    } catch {}
  }, []);

  useEffect(() => { refreshDocs(); }, [refreshDocs]);

  // ── Upload policy doc ────────────────────────────────────────
  const handleUpload = async (fileObj) => {
    if (!fileObj) return;
    const ext = fileObj.name.split(".").pop().toLowerCase();
    if (!["pdf","docx","doc","txt","md"].includes(ext)) {
      alert("Only PDF, Word (.docx), or Text files supported");
      return;
    }
    setUploading(true);
    const fd = new FormData();
    fd.append("file", fileObj);
    try {
      const r = await fetch(`${BACKEND}/api/policy/upload`, { method:"POST", body:fd });
      const d = await r.json();
      if (r.ok) {
        await refreshDocs();
        setMessages(m => [...m, {
          id: msgId.current++, role:"assistant",
          text: `✅ **${d.filename}** saved to \`backend/docs/policy/\` and indexed!\n\n- **${d.chunks}** searchable sections\n- **${d.size_kb} KB**\n\nThis document will now be searched automatically for every policy query.`,
        }]);
        setActiveTab("chat");
      } else {
        alert(d.detail || "Upload failed");
      }
    } catch(e) { alert("Upload error: " + e.message); }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleDrop = (e) => {
    e.preventDefault(); setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) handleUpload(f);
  };

  // ── Reload docs folder ───────────────────────────────────────
  const handleReload = async () => {
    try {
      const r = await fetch(`${BACKEND}/api/policy/reload`, { method:"POST" });
      const d = await r.json();
      await refreshDocs();
      setMessages(m => [...m, {
        id: msgId.current++, role:"assistant",
        text: `🔄 Policy folder reloaded — **${d.count}** doc(s) indexed from \`backend/docs/policy/\`:\n${d.loaded.map(f=>`- ${f}`).join("\n")||"- none"}`,
      }]);
    } catch(e) { alert("Reload failed"); }
  };

  const handleDelete = async (filename) => {
    if (!window.confirm(`Remove "${filename}" from Policy Repository?`)) return;
    try {
      await fetch(`${BACKEND}/api/policy/files/${encodeURIComponent(filename)}`, { method:"DELETE" });
      await refreshDocs();
      setMessages(m => [...m, {
        id: msgId.current++, role:"assistant",
        text: `🗑️ **${filename}** removed from Policy Repository.`,
      }]);
    } catch(e) { alert("Delete failed: " + e.message); }
  };

  // ── Policy chat ──────────────────────────────────────────────
  const sendQuery = async (text) => {
    const q = (text || input).trim();
    if (!q || querying) return;
    setInput(""); setActiveTab("chat");

    const uid = msgId.current++;
    setMessages(m => [...m, { id:uid, role:"user", text:q }]);
    setQuerying(true);

    const aid = msgId.current++;
    setMessages(m => [...m, { id:aid, role:"assistant", text:"", streaming:true }]);

    try {
      const r = await fetch(`${BACKEND}/api/policy/chat`, {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ question:q, category: activeCat || "" }),
      });
      const d = await r.json();
      const sources = d.sources?.length
        ? `\n\n---\n📋 *Sources: ${d.sources.join(" · ")}*`
        : "";
      setMessages(m => m.map(msg =>
        msg.id===aid
          ? { ...msg, text:(d.answer||d.detail||"No answer")+sources, streaming:false }
          : msg
      ));
    } catch(err) {
      setMessages(m => m.map(msg =>
        msg.id===aid
          ? { ...msg, text:`**Error:** ${err.message}\n\nMake sure backend is running on port 8001.`, streaming:false }
          : msg
      ));
    }
    setQuerying(false);
  };

  const totalDocs = uploadedDocs.length;
  const getCatColor = (key) => CAT_META[key]?.color || T.mid;
  const getCatIcon  = (key) => CAT_META[key]?.icon  || "📄";

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"100%", minHeight:0,
      background:T.bg, fontFamily:"'DM Mono',monospace, system-ui", color:T.white }}>
      <style>{`
        @keyframes prSpin { to { transform:rotate(360deg) } }
        @keyframes prPulse { 0%,100%{opacity:.4}50%{opacity:1} }
      `}</style>

      {/* ── Header ── */}
      <div style={{ background:T.surface, borderBottom:`2px solid ${T.purple}`,
        padding:"0 20px", height:54, display:"flex", alignItems:"center", gap:14, flexShrink:0 }}>

        <div style={{ width:34, height:34, borderRadius:8,
          background:`linear-gradient(135deg,${T.purple},${T.purpleD})`,
          display:"flex", alignItems:"center", justifyContent:"center", fontSize:18 }}>📋</div>

        <div>
          <div style={{ fontWeight:700, fontSize:15, letterSpacing:.5, color:T.white }}>
            Policy Repository
            <span style={{ marginLeft:8, fontSize:9, background:`${T.purple}22`,
              color:T.purpleL, border:`1px solid ${T.purple}44`, borderRadius:3,
              padding:"1px 6px", fontFamily:"'DM Mono',monospace", letterSpacing:1 }}>
              {totalPolicies} RULES · {totalDocs > 0 ? `+${totalDocs} DOCS` : "GFR · 7th CPC · CGHS · GeM"}
            </span>
          </div>
          <div style={{ fontSize:10, color:backendOk?T.greenL:T.red,
            fontFamily:"'DM Mono',monospace", letterSpacing:.5 }}>
            <span style={{ display:"inline-block", width:7, height:7, borderRadius:"50%",
              background:backendOk?T.greenL:T.red, marginRight:5 }} />
            {backendOk
              ? `${totalPolicies} built-in rules · AI-powered policy Q&A`
              : "Backend offline — run: uvicorn main:app --port 8001"}
          </div>
        </div>

        <div style={{ marginLeft:"auto", display:"flex", gap:8, alignItems:"center" }}>
          <input ref={fileRef} type="file" accept=".pdf,.docx,.doc,.txt,.md"
            style={{ display:"none" }}
            onChange={e => handleUpload(e.target.files[0])} />
          <button onClick={handleReload}
            style={{ background:T.surf2, color:T.smoke, border:`1px solid ${T.border}`,
              borderRadius:6, padding:"6px 12px", fontSize:12, cursor:"pointer" }}>
            ⟳ Reload
          </button>
          <button onClick={() => fileRef.current?.click()} disabled={uploading}
            style={{ background:`linear-gradient(135deg,${T.purple},${T.purpleD})`,
              color:"#fff", border:"none", borderRadius:6, padding:"6px 14px",
              fontSize:12, cursor:"pointer", fontWeight:700,
              display:"flex", alignItems:"center", gap:6 }}>
            {uploading ? <Spinner/> : "↑"} Upload Policy Doc
          </button>
        </div>
      </div>

      {/* ── Tabs ── */}
      <div style={{ display:"flex", background:T.surface,
        borderBottom:`1px solid ${T.border}`, flexShrink:0 }}>
        {[["docs","📂 Browse Rules"],["search","🔍 Search"],["chat","💬 Policy Query"]].map(([id,label]) => (
          <button key={id} onClick={() => setActiveTab(id)}
            style={{ padding:"10px 20px", border:"none", cursor:"pointer",
              fontFamily:"'DM Mono',monospace", fontWeight:600, fontSize:12,
              background:activeTab===id?`${T.purple}22`:"transparent",
              color:activeTab===id?T.purpleL:T.mid,
              borderBottom:activeTab===id?`2px solid ${T.purple}`:"2px solid transparent" }}>
            {label}
          </button>
        ))}
      </div>

      {/* ── Documents / Browse Tab ── */}
      {activeTab==="docs" && (
        <div style={{ flex:1, display:"flex", overflow:"hidden" }}>

          {/* Category sidebar */}
          <div style={{ width:230, flexShrink:0, background:T.surface,
            borderRight:`1px solid ${T.border}`, overflowY:"auto", padding:"12px 10px" }}>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:9, color:T.mid,
              letterSpacing:1, marginBottom:10 }}>POLICY CATEGORIES</div>
            {categories.map(cat => {
              const meta = CAT_META[cat.key] || {};
              const col = meta.color || T.mid;
              return (
                <button key={cat.key} onClick={() => loadCategory(cat.key)}
                  style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 12px",
                    width:"100%", background:activeCat===cat.key?`${col}18`:"none",
                    border:activeCat===cat.key?`1px solid ${col}44`:`1px solid ${T.border}22`,
                    borderRadius:7, cursor:"pointer", textAlign:"left", marginBottom:6,
                    transition:"all .15s" }}>
                  <span style={{ fontSize:18, flexShrink:0 }}>{meta.icon || "📄"}</span>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:11,
                      color:activeCat===cat.key?col:T.smoke, fontWeight:700,
                      overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                      {cat.label}
                    </div>
                    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:9, color:T.mid }}>
                      {cat.count} rule{cat.count!==1?"s":""}
                    </div>
                  </div>
                </button>
              );
            })}

            {/* Uploaded docs */}
            {uploadedDocs.length > 0 && (
              <div style={{ marginTop:16 }}>
                <div style={{ fontFamily:"'DM Mono',monospace", fontSize:9, color:T.mid,
                  letterSpacing:1, marginBottom:8 }}>UPLOADED DOCS</div>
                {uploadedDocs.map(f => (
                  <div key={f.filename} style={{ background:T.surf2,
                    border:`1px solid ${T.purple}33`, borderRadius:6, padding:"8px 10px",
                    marginBottom:6, display:"flex", alignItems:"center", gap:8 }}>
                    <span style={{ fontSize:16 }}>
                      {f.ext==="pdf"?"📄":f.ext==="docx"||f.ext==="doc"?"📝":"📃"}
                    </span>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10,
                        color:T.smoke, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                        {f.filename}
                      </div>
                      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:9, color:T.mid }}>
                        {f.size_kb} KB · session
                      </div>
                    </div>
                    <button onClick={() => handleDelete(f.filename)}
                      style={{ background:"none", border:"none", color:T.mid,
                        cursor:"pointer", fontSize:14, padding:0 }}>×</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Policy list / detail */}
          <div style={{ flex:1, overflowY:"auto", padding:20 }}>
            {!activeCat ? (
              /* Landing — drop zone + overview */
              <div>
                <div onDragOver={e=>{e.preventDefault();setDragOver(true);}}
                  onDragLeave={()=>setDragOver(false)} onDrop={handleDrop}
                  onClick={() => fileRef.current?.click()}
                  style={{ border:`2px dashed ${dragOver?T.purple:T.border}`,
                    borderRadius:10, padding:"28px 20px", textAlign:"center",
                    cursor:"pointer", marginBottom:20, transition:"all .2s",
                    background:dragOver?`${T.purple}0A`:"transparent" }}>
                  <div style={{ fontSize:32, marginBottom:8 }}>📂</div>
                  <div style={{ fontFamily:"'DM Mono',monospace", fontSize:14, fontWeight:700,
                    color:T.purpleL, marginBottom:4 }}>Upload Your Policy Documents</div>
                  <div style={{ fontSize:11, color:T.mid, fontFamily:"'DM Mono',monospace" }}>
                    PDF · Word (.docx) · Text (.txt / .md)
                  </div>
                </div>

                <div style={{ fontFamily:"'DM Mono',monospace", fontSize:9, color:T.mid,
                  letterSpacing:1, marginBottom:12 }}>BUILT-IN POLICY COVERAGE</div>
                <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))", gap:10 }}>
                  {categories.map(cat => {
                    const meta = CAT_META[cat.key] || {};
                    const col = meta.color || T.mid;
                    return (
                      <div key={cat.key} onClick={() => loadCategory(cat.key)}
                        style={{ background:T.surface, border:`1px solid ${col}33`,
                          borderRadius:8, padding:"14px 16px", cursor:"pointer",
                          transition:"all .15s", borderLeft:`3px solid ${col}` }}>
                        <div style={{ fontSize:24, marginBottom:6 }}>{meta.icon || "📄"}</div>
                        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:12,
                          fontWeight:700, color:T.white, marginBottom:3 }}>{cat.label}</div>
                        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:T.mid }}>
                          {cat.count} rule{cat.count!==1?"s":""}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : !selectedPolicy ? (
              /* Policy list */
              <div>
                <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:16 }}>
                  <button onClick={() => { setActiveCat(null); setCatPolicies([]); }}
                    style={{ background:"none", border:`1px solid ${T.border}`, borderRadius:5,
                      padding:"4px 12px", color:T.mid, fontFamily:"'DM Mono',monospace",
                      fontSize:10, cursor:"pointer" }}>← Back</button>
                  <span style={{ fontFamily:"'DM Mono',monospace", fontSize:11, color:T.mid }}>
                    {catPolicies.length} rules in category
                  </span>
                </div>
                <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                  {catPolicies.map(p => {
                    const col = getCatColor(p.category || activeCat);
                    return (
                      <div key={p.id} onClick={() => loadPolicy(p.id)}
                        style={{ background:T.surface, border:`1px solid ${T.border}`,
                          borderLeft:`3px solid ${col}`, borderRadius:8, padding:"14px 16px",
                          cursor:"pointer", transition:"all .15s" }}>
                        <div style={{ display:"flex", gap:8, marginBottom:6, flexWrap:"wrap" }}>
                          <span style={{ background:`${col}22`, color:col, border:`1px solid ${col}55`,
                            borderRadius:3, padding:"1px 8px", fontSize:10,
                            fontFamily:"'DM Mono',monospace", fontWeight:700 }}>{p.act}</span>
                          <span style={{ background:`${T.gold}22`, color:T.goldL, border:`1px solid ${T.gold}55`,
                            borderRadius:3, padding:"1px 8px", fontSize:10,
                            fontFamily:"'DM Mono',monospace", fontWeight:700 }}>{p.rule_no}</span>
                        </div>
                        <div style={{ fontFamily:"'DM Mono',monospace", fontSize:13, fontWeight:700,
                          color:T.white, marginBottom:5 }}>{p.title}</div>
                        <div style={{ fontSize:12, color:T.smoke, lineHeight:1.5 }}>{p.summary}</div>
                        <div style={{ display:"flex", flexWrap:"wrap", gap:4, marginTop:8 }}>
                          {(p.tags||[]).slice(0,5).map(t => (
                            <span key={t} style={{ fontFamily:"'DM Mono',monospace", fontSize:9,
                              color:T.mid, background:T.surf3, padding:"1px 6px", borderRadius:3 }}>{t}</span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Policy detail */
              <div>
                <button onClick={() => setSelectedPolicy(null)}
                  style={{ background:"none", border:`1px solid ${T.border}`, borderRadius:5,
                    padding:"4px 12px", color:T.mid, fontFamily:"'DM Mono',monospace",
                    fontSize:10, cursor:"pointer", marginBottom:16 }}>← Back</button>

                <div style={{ background:T.surface, border:`1px solid ${getCatColor(selectedPolicy.category)}44`,
                  borderLeft:`3px solid ${getCatColor(selectedPolicy.category)}`, borderRadius:8, padding:"18px 20px" }}>
                  <div style={{ display:"flex", gap:8, marginBottom:10, flexWrap:"wrap" }}>
                    <span style={{ background:`${getCatColor(selectedPolicy.category)}22`,
                      color:getCatColor(selectedPolicy.category),
                      border:`1px solid ${getCatColor(selectedPolicy.category)}55`,
                      borderRadius:3, padding:"1px 8px", fontSize:10,
                      fontFamily:"'DM Mono',monospace", fontWeight:700 }}>{selectedPolicy.act}</span>
                    <span style={{ background:`${T.gold}22`, color:T.goldL, border:`1px solid ${T.gold}55`,
                      borderRadius:3, padding:"1px 8px", fontSize:10,
                      fontFamily:"'DM Mono',monospace", fontWeight:700 }}>{selectedPolicy.rule_no}</span>
                  </div>

                  <div style={{ fontFamily:"'DM Mono',monospace", fontSize:16, fontWeight:700,
                    color:T.white, marginBottom:6 }}>{selectedPolicy.title}</div>

                  <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10, color:T.mid, marginBottom:14 }}>
                    Applicability: {selectedPolicy.applicability}
                  </div>

                  <div style={{ background:T.surf2, borderRadius:6, padding:"12px 14px", marginBottom:14 }}>
                    <div style={{ fontFamily:"'DM Mono',monospace", fontSize:9, color:T.gold,
                      letterSpacing:1, marginBottom:6 }}>SUMMARY</div>
                    <div style={{ fontSize:12, color:T.smoke, lineHeight:1.6 }}>{selectedPolicy.summary}</div>
                  </div>

                  <div style={{ fontFamily:"'DM Mono',monospace", fontSize:9, color:T.gold,
                    letterSpacing:1, marginBottom:8 }}>FULL TEXT</div>
                  <pre style={{ fontFamily:"'DM Mono',monospace", fontSize:11, color:T.smoke,
                    background:T.input, padding:"14px 16px", borderRadius:6,
                    border:`1px solid ${T.border}`, overflowX:"auto",
                    whiteSpace:"pre-wrap", lineHeight:1.7, margin:0 }}>
                    {selectedPolicy.full_text}
                  </pre>

                  <div style={{ display:"flex", gap:10, marginTop:14 }}>
                    <button onClick={() => {
                        setActiveTab("chat");
                        sendQuery(`Explain ${selectedPolicy.rule_no} (${selectedPolicy.title}) with practical examples for CDAC Finance Wing.`);
                      }}
                      style={{ background:`${T.purple}22`, color:T.purpleL,
                        border:`1px solid ${T.purple}44`, borderRadius:6,
                        padding:"7px 16px", fontSize:11, cursor:"pointer",
                        fontFamily:"'DM Mono',monospace" }}>
                      ⬡ AI Explain
                    </button>
                    <button onClick={() => {
                        setActiveTab("chat");
                        sendQuery(`What are the compliance action steps for ${selectedPolicy.rule_no} — ${selectedPolicy.title}?`);
                      }}
                      style={{ background:`${T.gold}22`, color:T.goldL,
                        border:`1px solid ${T.gold}44`, borderRadius:6,
                        padding:"7px 16px", fontSize:11, cursor:"pointer",
                        fontFamily:"'DM Mono',monospace" }}>
                      ⬡ Compliance Steps
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Search Tab ── */}
      {activeTab==="search" && (
        <div style={{ flex:1, overflowY:"auto", padding:20 }}>
          <div style={{ display:"flex", gap:10, marginBottom:16 }}>
            <input value={searchQ} onChange={e=>setSearchQ(e.target.value)}
              onKeyDown={e=>e.key==="Enter"&&handleSearch()}
              placeholder="Search rules… e.g. quotation threshold · DA rate · CGHS empanelment · tour advance · GeM"
              style={{ flex:1, background:T.input, border:`1px solid ${T.border}`, borderRadius:6,
                padding:"10px 14px", color:T.white, fontFamily:"'DM Mono',monospace",
                fontSize:12, outline:"none" }}/>
            <button onClick={handleSearch} disabled={!searchQ.trim()||searching}
              style={{ background:searchQ.trim()&&!searching?`linear-gradient(135deg,${T.purple},${T.purpleD})`:T.dim,
                color:searchQ.trim()&&!searching?"#fff":T.mid,
                border:"none", borderRadius:6, padding:"10px 20px", fontFamily:"'DM Mono',monospace",
                fontSize:12, fontWeight:700, cursor:searchQ.trim()&&!searching?"pointer":"not-allowed" }}>
              {searching?"⟳":"🔍 SEARCH"}
            </button>
          </div>

          {/* Quick search chips */}
          <div style={{ display:"flex", flexWrap:"wrap", gap:6, marginBottom:16 }}>
            {["GFR Rule 154","DA rate","CGHS hospital","SR Rule 170","GeM mandatory","finance concurrence","audit ATR","PFMS payment"].map(q => (
              <button key={q} onClick={() => { setSearchQ(q); }}
                style={{ background:`${T.purple}11`, border:`1px solid ${T.purple}33`, borderRadius:20,
                  padding:"4px 12px", color:T.purpleL, fontFamily:"'DM Mono',monospace",
                  fontSize:10, cursor:"pointer" }}>{q}</button>
            ))}
          </div>

          {searching && (
            <div style={{ display:"flex", alignItems:"center", gap:8, color:T.mid,
              fontFamily:"'DM Mono',monospace", fontSize:12, padding:"20px 0" }}>
              <Spinner/> Searching policy database…
            </div>
          )}

          {searchResults.length > 0 && (
            <div>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:9, color:T.mid,
                letterSpacing:1, marginBottom:12 }}>
                {searchResults.length} RESULTS FOR "{searchQ}"
              </div>
              <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                {searchResults.map(p => {
                  const col = getCatColor(p.category);
                  return (
                    <div key={p.id} onClick={() => { setActiveCat(p.category); loadPolicy(p.id); setActiveTab("docs"); }}
                      style={{ background:T.surface, border:`1px solid ${T.border}`,
                        borderLeft:`3px solid ${col}`, borderRadius:8, padding:"14px 16px",
                        cursor:"pointer", transition:"all .15s" }}>
                      <div style={{ display:"flex", gap:8, marginBottom:6, flexWrap:"wrap" }}>
                        <span style={{ background:`${col}22`, color:col, border:`1px solid ${col}55`,
                          borderRadius:3, padding:"1px 8px", fontSize:10,
                          fontFamily:"'DM Mono',monospace", fontWeight:700 }}>{p.act}</span>
                        <span style={{ background:`${T.gold}22`, color:T.goldL, border:`1px solid ${T.gold}55`,
                          borderRadius:3, padding:"1px 8px", fontSize:10,
                          fontFamily:"'DM Mono',monospace", fontWeight:700 }}>{p.rule_no}</span>
                      </div>
                      <div style={{ fontFamily:"'DM Mono',monospace", fontSize:13, fontWeight:700,
                        color:T.white, marginBottom:4 }}>{p.title}</div>
                      <div style={{ fontSize:12, color:T.smoke, lineHeight:1.5 }}>{p.summary}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {searchResults.length===0 && searchQ && !searching && (
            <div style={{ textAlign:"center", padding:"40px 20px", color:T.mid,
              fontFamily:"'DM Mono',monospace", fontSize:12 }}>
              No matching rules for "{searchQ}". Try Policy Query for AI-generated answers.
            </div>
          )}
        </div>
      )}

      {/* ── Policy Chat Tab ── */}
      {activeTab==="chat" && (
        <div style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden" }}>

          {/* Messages */}
          <div style={{ flex:1, overflowY:"auto", padding:"16px 20px" }}>
            {messages.map(msg => (
              <div key={msg.id} style={{ marginBottom:16 }}>
                {msg.role==="user" ? (
                  <div style={{ display:"flex", justifyContent:"flex-end" }}>
                    <div style={{ background:`${T.purple}18`, border:`1px solid ${T.purple}33`,
                      borderRadius:"12px 12px 2px 12px", padding:"10px 16px",
                      maxWidth:"80%", fontSize:13, color:T.smoke, lineHeight:1.6 }}>
                      {msg.text}
                    </div>
                  </div>
                ) : (
                  <div style={{ display:"flex", gap:10, alignItems:"flex-start" }}>
                    <div style={{ width:28, height:28, borderRadius:6, flexShrink:0,
                      background:`linear-gradient(135deg,${T.purple},${T.purpleD})`,
                      display:"flex", alignItems:"center", justifyContent:"center",
                      fontSize:14 }}>📋</div>
                    <div style={{ background:T.surface, border:`1px solid ${T.border}`,
                      borderRadius:"2px 12px 12px 12px", padding:"12px 16px",
                      maxWidth:"90%", flex:1 }}>
                      {msg.streaming && msg.text==="" ? (
                        <div style={{ display:"flex", gap:4, padding:"4px 0" }}>
                          {[0,1,2].map(i => (
                            <div key={i} style={{ width:7, height:7, borderRadius:"50%",
                              background:T.purple, animation:"prPulse 1.2s ease-in-out infinite",
                              animationDelay:`${i*.2}s` }} />
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize:13, lineHeight:1.7, color:T.smoke }}>
                          {renderAnswer(msg.text)}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
            {querying && (
              <div style={{ display:"flex", gap:10, alignItems:"center", marginBottom:16 }}>
                <div style={{ width:28, height:28, borderRadius:6,
                  background:`linear-gradient(135deg,${T.purple},${T.purpleD})`,
                  display:"flex", alignItems:"center", justifyContent:"center", fontSize:14 }}>📋</div>
                <div style={{ fontSize:12, color:T.mid, fontFamily:"'DM Mono',monospace",
                  display:"flex", alignItems:"center", gap:8 }}>
                  <Spinner/> Searching policy database…
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Quick queries */}
          {messages.length <= 1 && (
            <div style={{ padding:"8px 20px", borderTop:`1px solid ${T.border}33` }}>
              <div style={{ fontFamily:"'DM Mono',monospace", fontSize:10,
                color:T.mid, letterSpacing:1, marginBottom:8 }}>QUICK POLICY QUERIES</div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                {QUICK_QUERIES.map((q,i) => (
                  <button key={i} onClick={() => sendQuery(q)}
                    style={{ background:T.surf2, border:`1px solid ${T.border}`,
                      borderRadius:4, padding:"5px 10px", fontSize:11,
                      color:T.smoke, cursor:"pointer", fontFamily:"'DM Mono',monospace" }}>{q}</button>
                ))}
              </div>
            </div>
          )}

          {/* Advisory */}
          <div style={{ padding:"4px 20px", background:`${T.purple}08`,
            borderTop:`1px solid ${T.purple}22`, flexShrink:0 }}>
            <span style={{ fontSize:9, color:`${T.purpleL}99`,
              fontFamily:"'DM Mono',monospace", letterSpacing:.5 }}>
              ⬡ Policy answers are from the Finance-SAHAYAK rules database — verify with official circulars before any action
            </span>
          </div>

          {/* Input */}
          <div style={{ padding:"12px 20px", background:T.surface,
            borderTop:`1px solid ${T.border}`, flexShrink:0 }}>
            <div style={{ display:"flex", gap:10, alignItems:"flex-end" }}>
              <textarea value={input} onChange={e=>setInput(e.target.value)}
                onKeyDown={e=>{
                  if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendQuery();}
                }}
                placeholder="Ask any compliance or policy question…"
                rows={2}
                style={{ flex:1, background:T.input, border:`1px solid ${T.border}`,
                  borderRadius:8, padding:"10px 14px", fontSize:13,
                  fontFamily:"'DM Mono',monospace", resize:"none", outline:"none",
                  lineHeight:1.5, color:T.white }} />
              <button onClick={()=>sendQuery()}
                disabled={querying||!input.trim()}
                style={{ background:(querying||!input.trim())
                    ? `${T.dim}55`
                    : `linear-gradient(135deg,${T.purple},${T.purpleD})`,
                  color:(querying||!input.trim())?T.mid:"#fff",
                  border:"none", borderRadius:8, padding:"12px 16px",
                  cursor:querying?"wait":"pointer", fontSize:18,
                  flexShrink:0, fontWeight:700 }}>
                {querying ? <Spinner size={18}/> : "↑"}
              </button>
            </div>
            <div style={{ fontFamily:"'DM Mono',monospace", fontSize:9, color:T.dim, marginTop:5 }}>
              Enter to send · Shift+Enter for new line
              {` · ${totalPolicies} built-in rules${totalDocs>0?` · ${totalDocs} uploaded doc(s)`:""}`}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
