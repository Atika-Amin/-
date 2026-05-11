// src/dashborad/AISuggestionChatPanel.jsx
import { useState, useRef, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

/* ---------- API base detection (no const reassignment) ---------- */
const DEFAULT_API = import.meta.env.VITE_API_BASE || "/api";
const API_BASE =
  window.location.port === "4000" ? "http://localhost:4000/api" : DEFAULT_API;

console.log("[UI] API_BASE =", API_BASE);

/* -------------------- Helpers -------------------- */
function parseTriagePayload(text) {
  try {
    const jsonMatch = text.match(/```json([\s\S]*?)```/i);
    const body = jsonMatch ? jsonMatch[1] : text;
    const p = JSON.parse(body);
    if (
      p &&
      typeof p === "object" &&
      (p.primary || p.nextSteps || p.specialists)
    ) {
      return p;
    }
  } catch { }
  return null;
}

// --- Simple keyword helpers (Bangla + English) ---
const KW = {
  fever: [/জ্বর/i, /\bfever\b/i, /উচ্চ\s*জ্বর/i],
  cough: [/কাশি/i, /\bcough\b/i, /শুকনো\s*কাশি/i],
  soreThroat: [/গলা\s*ব্যথা/i, /\bsore\s*throat\b/i],
  chest: [/বুক/i, /\bchest\b/i],
  breath: [
    /শ্বাস/i,
    /শ্বাসকষ্ট/i,
    /\bbreath/i,
    /\bshort(ness)?\s*of\s*breath\b/i,
  ],
  dizziness: [
    /মাথা\s*ঘোরা/i,
    /\bdizzi(er|ness)?\b/i,
    /জ্ঞান\s*হারানো/i,
    /\bfaint(ing)?\b/i,
  ],
  vomit: [/বমি/i, /বমিভাব/i, /\bnausea\b/i, /\bvomit(ing)?\b/i],
  diarrhea: [/ডায়রিয়া/i, /পাতলা\s*পায়খানা/i, /\bdiarrh(oe)?a\b/i],
  stomach: [/পেট\s*ব্যথা/i, /\bstomach\b/i, /\babdominal\b/i],
  rash: [/র‍্যাশ/i, /চুলকানি/i, /\brash\b/i, /\bitch(ing)?\b/i],
  headPain: [/মাথা\s*ব্যথা/i, /\bheadache\b/i, /মাইগ্রেন/i, /\bmigraine\b/i],
  urinary: [/প্রস্রাব/i, /\burine|urinary|dysuria|burning\b/i],
  period: [/পিরিয়ড/i, /মাসিক/i, /\bperiod\b/i],
};
const match = (text, regs) => regs?.some((r) => r.test(text));
function deriveSuggestions(messages) {
  const lastUsers = messages
    .filter((m) => m.role === "user")
    .slice(-6)
    .map((m) => m.text)
    .join(" \n ")
    .toLowerCase();
  const has = (key) => match(lastUsers, KW[key]);

  if (has("chest") || has("breath")) {
    return [
      { id: "s1", text: "বুকে ব্যথা ও শ্বাসকষ্ট" },
      { id: "s2", text: "বুকের মাঝখানে চাপা ব্যথা, বাম হাতে ছড়ায়" },
      { id: "s3", text: "হাঁটলে শ্বাসকষ্ট ও ঘাম" },
      { id: "s4", text: "শ্বাস নিতে কষ্ট, শোঁ শোঁ শব্দ" },
      { id: "s5", text: "হঠাৎ বুক ধড়ফড়, মাথা ঝিমঝিম" },
    ];
  }
  if (has("fever")) {
    return [
      { id: "f1", text: "জ্বর ৩ দিন, গলা ব্যথা" },
      { id: "f2", text: "জ্বর + কাশি + শরীর ব্যথা" },
      { id: "f3", text: "উচ্চ জ্বর, মাথা ব্যথা ও আলোতে চোখে ব্যথা" },
      { id: "f4", text: "জ্বরের সাথে র‍্যাশ ও জয়েন্ট ব্যথা" },
      { id: "f5", text: "জ্বর + পেট ব্যথা + ডায়রিয়া" },
    ];
  }
  if (has("cough") || has("soreThroat")) {
    return [
      { id: "c1", text: "শুকনো কাশি ও গলা ব্যথা" },
      { id: "c2", text: "কাশি, নাক বন্ধ ও জ্বর" },
      { id: "c3", text: "দীর্ঘদিনের কাশি, শ্বাসকষ্ট" },
      { id: "c4", text: "কাশি, বুকে শোঁ শোঁ শব্দ" },
      { id: "c5", text: "হলদে কফ ও জ্বর" },
    ];
  }
  if (has("diarrhea") || has("vomit") || has("stomach")) {
    return [
      { id: "g1", text: "পেট ব্যথা ও ডায়রিয়া" },
      { id: "g2", text: "বমিভাব, বমি ও পেট মোচড়" },
      { id: "g3", text: "খাবার খেলে পেট ফেঁপে যায় ও জ্বালা" },
      { id: "g4", text: "পাতলা পায়খানা, দুর্বল লাগা" },
      { id: "g5", text: "ডান পাশের তীক্ষ্ণ পেট ব্যথা (অ্যাপেন্ডিক্স সন্দেহ)" },
    ];
  }
  if (has("dizziness") || has("headPain")) {
    return [
      { id: "n1", text: "মাথা ঘোরা ও বমিভাব" },
      { id: "n2", text: "তীব্র মাথা ব্যথা, আলোতে বেশি লাগে" },
      { id: "n3", text: "হঠাৎ দুর্বলতা, জিহ্বা জড়ানো (স্ট্রোক রুল-আউট)" },
      { id: "n4", text: "দাঁড়ালে মাথা ঘোরে, চোখে ঝাপসা" },
      { id: "n5", text: "ঘাড় শক্ত, মাথা ব্যথা ও জ্বর" },
    ];
  }
  if (has("rash")) {
    return [
      { id: "r1", text: "চুলকানি, র‍্যাশ ও জ্বর" },
      { id: "r2", text: "চামড়ায় র‍্যাশ ফুসকুড়ি, খুসখুসে কাশি" },
      { id: "r3", text: "হাতে-পায়ে চাকা চাকা দাগ, চুলকানি" },
      { id: "r4", text: "নতুন ওষুধ খাওয়ার পর র‍্যাশ" },
      { id: "r5", text: "রোদে বের হলে র‍্যাশ বাড়ে" },
    ];
  }
  if (has("urinary") || has("period")) {
    return [
      { id: "u1", text: "প্রস্রাবে জ্বালা ও ঘন ঘন প্রস্রাব" },
      { id: "u2", text: "পেটে নিচে ব্যথা, প্রস্রাবে গন্ধ" },
      { id: "u3", text: "অনিয়মিত পিরিয়ড ও পেট ব্যথা" },
      { id: "u4", text: "পিরিয়ডে অতিরিক্ত রক্তপাত ও মাথা ঘোরা" },
      { id: "u5", text: "পিরিয়ড মিস, বমিভাব (প্রেগন্যান্সি চেক?)" },
    ];
  }
  return [
    { id: "d1", text: "বুকে ব্যথা ও শ্বাসকষ্ট" },
    { id: "d2", text: "জ্বর ৩ দিন, গলা ব্যথা" },
    { id: "d3", text: "মাথা ঘোরা ও বমিভাব" },
    { id: "d4", text: "পেট ব্যথা ও ডায়রিয়া" },
    { id: "d5", text: "চুলকানি, র‍্যাশ ও জ্বর" },
  ];
}

/* -------------------- Markdown-lite + Bubble -------------------- */
function mdLite(s = "") {
  let html = String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  const lines = html.split(/\n/);
  if (lines.some((l) => /^(\s*[•\-]\s+|\d+\.\s+)/.test(l))) {
    html =
      "<ul>" +
      lines
        .map((l) => {
          const m = l.match(/^(\s*(?:•|\-|\d+\.)\s+)(.+)$/);
          return m ? `<li>${m[2]}</li>` : l ? `<li>${l}</li>` : "";
        })
        .join("") +
      "</ul>";
  } else {
    html = html.replace(/\n/g, "<br/>");
  }
  return html;
}
function Bubble({ role, text }) {
  const user = role === "user";
  return (
    <div className={`flex my-2 ${user ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[720px] leading-[1.45] rounded-2xl border shadow px-3 py-3 text-slate-900 ${user ? "bg-[#E6FBF1]" : "bg-white"
          } border-[rgba(0,0,0,0.06)]`}
        dangerouslySetInnerHTML={{ __html: mdLite(String(text || "")) }}
      />
    </div>
  );
}

/* -------------------- Triage cards -------------------- */
function TriageCards({ payload, onBookDoctor }) {
  const {
    primary,
    understood_symptoms = [],
    possible_conditions = [],
    follow_up_questions = [],
    red_flags = [],
    home_care = [],
    nextSteps = [],
    specialists = [],
  } = payload;
  const Card = ({ children }) => (
    <div className="bg-white border border-[rgba(0,0,0,0.06)] rounded-2xl p-4">
      {children}
    </div>
  );
  return (
    <div className="grid gap-3">
      {primary && (
        <Card>
          <div className="font-extrabold text-[#0E5F85] mb-1">
            প্রাথমিক বিশ্লেষণ
          </div>
          {primary.title && (
            <div className="text-[#2C4D5F] mb-1">{primary.title}</div>
          )}
          {(primary.lines || []).map((ln, i) => (
            <div key={i} className="text-[#2C4D5F]">
              • {ln}
            </div>
          ))}
        </Card>
      )}
      {understood_symptoms.length > 0 && (
        <Card>
          <div className="font-extrabold text-[#0E5F85] mb-1">
            আমি যেসব উপসর্গ বুঝেছি
          </div>
          <ul className="list-disc pl-5 m-0">
            {understood_symptoms.map((s, i) => (
              <li key={i} className="text-[#2C4D5F] my-[2px]">
                {s}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {possible_conditions.length > 0 && (
        <Card>
          <div className="font-extrabold text-[#0E5F85] mb-1">
            সম্ভাব্য কারণ হতে পারে
          </div>
          <ul className="list-disc pl-5 m-0">
            {possible_conditions.map((c, i) => (
              <li key={i} className="text-[#2C4D5F] my-[2px]">
                <strong>{c.name}</strong>
                {c.why_possible ? ` — ${c.why_possible}` : ""}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {follow_up_questions.length > 0 && (
        <Card>
          <div className="font-extrabold text-[#0E5F85] mb-1">
            আপনার কি এই লক্ষণগুলোও আছে?
          </div>
          <ul className="list-disc pl-5 m-0">
            {follow_up_questions.map((q, i) => (
              <li key={i} className="text-[#2C4D5F] my-[2px]">
                {q}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {home_care.length > 0 && (
        <Card>
          <div className="font-extrabold text-[#0E5F85] mb-1">
            ঘরে প্রাথমিকভাবে যা করতে পারেন
          </div>
          <ul className="list-disc pl-5 m-0">
            {home_care.map((s, i) => (
              <li key={i} className="text-[#2C4D5F] my-[2px]">
                {s}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {red_flags.length > 0 && (
        <Card>
          <div className="font-extrabold text-red-700 mb-1">
            সতর্ক লক্ষণ
          </div>
          <ul className="list-disc pl-5 m-0">
            {red_flags.map((s, i) => (
              <li key={i} className="text-red-700 my-[2px]">
                {s}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {nextSteps.length > 0 && (
        <Card>
          <div className="font-extrabold text-[#0E5F85] mb-1">
            পরবর্তী করণীয়
          </div>
          <ul className="list-disc pl-5 m-0">
            {nextSteps.map((s, i) => (
              <li key={i} className="text-[#2C4D5F] my-[2px]">
                {s}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {specialists.length > 0 && (
        <Card>
          <div className="font-extrabold text-[#0E5F85] mb-2">
            নিকটস্থ বিশেষজ্ঞ
          </div>
          <div className="grid gap-2">
            {specialists.map((s, i) => (
              <div
                key={i}
                className="flex items-center justify-between border border-[rgba(0,0,0,0.06)] rounded-xl p-3 bg-[#F8FAFB]"
              >
                <div>
                  <div className="font-semibold text-slate-900">
                    {s.name} • {s.dept}
                  </div>
                  <div className="text-slate-600 text-sm">
                    {s.place} • {s.dist} • ⭐ {s.rating}
                  </div>
                </div>
                {onBookDoctor && (
                  <button
                    onClick={() => onBookDoctor(s)}
                    className="bg-[#1E7AF2] text-white rounded-full px-3 py-2 font-semibold"
                  >
                    অ্যাপয়েন্টমেন্ট
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

/* -------------------- Storage helpers -------------------- */
const STORAGE_KEY = "symptombot.messages.v1";
const CONVOS_KEY = "symptombot.conversations.v1";
const loadHistory = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw && JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};
const saveHistory = (m) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(m.slice(-200)));
  } catch { }
};
const loadConversations = () => {
  try {
    return JSON.parse(localStorage.getItem(CONVOS_KEY)) || [];
  } catch {
    return [];
  }
};
const saveConversations = (list) => {
  try {
    localStorage.setItem(CONVOS_KEY, JSON.stringify(list.slice(-20)));
  } catch { }
};
const hash = (msgs) => {
  try {
    const s = JSON.stringify(msgs);
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return String(h);
  } catch {
    return String(Date.now());
  }
};

/* ---------- Disease → Dept mapping + Doctors fetch ---------- */
function extractPredictedDisease(triage) {
  const title = triage?.primary?.title?.trim() || "";
  if (title) return title;
  const firstLine = Array.isArray(triage?.primary?.lines)
    ? triage.primary.lines[0]
    : "";
  return (firstLine || "").trim();
}
function mapDiseaseToDeptFromTable(disease) {
  const s = (disease || "").toLowerCase();
  if (/myocardial infarction|অ্যাটাক|heart attack|অ্যাঞ্জাইনা|coronary/.test(s))
    return "Cardiology";
  if (/asthma|copd|শ্বাসকষ্ট|wheez|pneumonia/.test(s)) return "Pulmonology";
  if (/stroke|tia|epilep|seizure|মৃগী|পার্কিনসন|মাথা/.test(s))
    return "Neurology";
  if (/urticaria|eczema|psoriasis|rash|চুলকানি|স্কিন/.test(s))
    return "Dermatology";
  if (/uti|dysuria|প্রস্রাব|kidney|stone/.test(s)) return "Urology";
  if (/pcos|fibroid|menorrhagia|পিরিয়ড|প্রেগ/.test(s)) return "Gynecology";
  if (/diarrh|ibs|ulcer|gastr|পেট|লিভার|jaundice/.test(s))
    return "Gastroenterology";
  if (/diabetes|thyroid|হরমোন/.test(s)) return "Endocrinology";
  if (/arthritis|joint|back pain|হাড়/.test(s)) return "Orthopedics";
  return "Internal Medicine";
}
async function fetchDoctorsForDisease(API_BASE, disease, dept, limit = 6) {
  const url =
    `${API_BASE}/doctors/recommend` +
    `?disease=${encodeURIComponent(disease)}` +
    `&dept=${encodeURIComponent(dept)}` +
    `&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Doctors API ${res.status}`);
  const data = await res.json();
  const items = (data.items || data.result || data.data || []).map((d) => ({
    name: d.name || d.full_name || "অজানা ডাক্তার",
    dept: d.dept || d.department || dept,
    place: d.place || d.hospital || d.clinic || "",
    dist: d.dist || d.district || d.city || "",
    rating: d.rating ?? d.avg_rating ?? "—",
  }));
  return items.slice(0, limit);
}

/* -------------------- Full-page Chat -------------------- */
export default function AISuggestionChatPanel() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const bootMessage = (params.get("q") || "").trim();

  const currentIsArchivedRef = useRef(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const listRef = useRef(null);

  // history notice + re-render bump
  const [historyNotice, setHistoryNotice] = useState("");
  const [lsBump, setLsBump] = useState(0);

  // per-suggestion sending state
  const [sendingSuggestion, setSendingSuggestion] = useState(null);

  // Upload + manual-search states
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadErr, setUploadErr] = useState("");
  const [manualQuery, setManualQuery] = useState("");
  const [manualBusy, setManualBusy] = useState(false);
  const [manualErr, setManualErr] = useState("");

  // to avoid double doctor fetch for same triage blob
  const lastDoctorMsgRef = useRef("");

  // Boot: greeting or restore
  useEffect(() => {
    const history = loadHistory();
    if (history?.length) {
      setMessages(history);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/bot`);
        const data = res.ok ? await res.json() : {};
        if (!cancelled)
          setMessages([
            {
              role: "assistant",
              text: data?.message || "হ্যালো! 👋 কেমন আছেন?",
            },
          ]);
      } catch {
        if (!cancelled)
          setMessages([{ role: "assistant", text: "হ্যালো! 👋 কেমন আছেন?" }]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-send initial ?q=
  useEffect(() => {
    if (!bootMessage) return;
    const t = setTimeout(() => sendMessage(bootMessage), 60);
    return () => clearTimeout(t);
  }, [bootMessage]);

  useEffect(() => saveHistory(messages), [messages]);
  useEffect(() => {
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, loading]);

  const lastAssistant = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--)
      if (messages[i].role === "assistant") return messages[i].text;
    return "";
  }, [messages]);

  const quickMode = useMemo(
    () =>
      /এগুলোর কোনোটা কি আছে|আরও নির্দিষ্ট করতে|সারাংশের আগে/gi.test(
        lastAssistant
      ),
    [lastAssistant]
  );

  const suggestions = useMemo(() => deriveSuggestions(messages), [messages]);

  async function sendMessage(raw) {
    currentIsArchivedRef.current = false;
    if (showHistory) setShowHistory(false);

    let value, display;
    if (raw == null) {
      value = input;
      display = input;
    } else if (typeof raw === "string") {
      value = raw;
      display = raw;
    } else {
      value = raw.value;
      display = raw.display ?? raw.value;
    }

    const text = String(value || "").trim();
    if (!text) return;

    setInput("");
    setMessages((p) => [...p, { role: "user", text: String(display ?? text) }]);
    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${API_BASE}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      if (!res.ok) throw new Error(`Server ${res.status}`);
      const data = await res.json();
      setMessages((p) => [...p, { role: "assistant", text: data.reply }]);
    } catch (e) {
      setError("সার্ভারে পৌঁছানো যায়নি। FastAPI চলছে কি?");
      setMessages((p) => [
        ...p,
        {
          role: "assistant",
          text: "দুঃখিত, সার্ভারে পৌঁছাতে পারিনি। FastAPI চালু আছে কিনা দেখুন।",
        },
      ]);
    } finally {
      setLoading(false);
      setSendingSuggestion(null);
    }
  }

  function startNewChat() {
    if (
      messages.length > 0 &&
      !currentIsArchivedRef.current &&
      messages.some((m) => m.role === "user")
    ) {
      const all = loadConversations();
      const h = hash(messages);
      if (!all.length || all[all.length - 1].hash !== h) {
        all.push({
          id: Date.now() + "-" + Math.random().toString(36).slice(2, 7),
          ts: Date.now(),
          hash: h,
          messages,
        });
        saveConversations(all);
      }
    }
    localStorage.removeItem(STORAGE_KEY);
    setMessages([]);
    setInput("");
    setError("");
    currentIsArchivedRef.current = false;

    fetch(`${API_BASE}/reset`, { method: "POST" }).finally(async () => {
      try {
        const res = await fetch(`${API_BASE}/bot`);
        const data = await res.json();
        setMessages([
          {
            role: "assistant",
            text: data?.message || "হ্যালো! 👋 আবার শুরু করি।",
          },
        ]);
      } catch {
        setMessages([{ role: "assistant", text: "হ্যালো! 👋 আবার শুরু করি।" }]);
      }
    });
  }

  const filePickerRef = useRef(null);

  // Suggestion click logic (Click = send, Shift+Click = fill)
  async function handleSuggestionClick(e, s) {
    if (e.shiftKey) {
      setInput(s.text);
      return;
    }
    if (sendingSuggestion) return;
    setSendingSuggestion(s.id);
    await sendMessage(s.text);
  }

  /* -------------------- Medicine helpers (kept; used elsewhere) -------------------- */
  function pickItems(payload) {
    if (!payload || typeof payload !== "object") return [];
    if (Array.isArray(payload.items)) return payload.items;
    if (Array.isArray(payload.medicines)) return payload.medicines;
    if (payload.result && Array.isArray(payload.result.items))
      return payload.result.items;
    if (payload.data && Array.isArray(payload.data.items))
      return payload.data.items;
    return [];
  }
  function formatMedReply(payload) {
    try {
      const items = pickItems(payload);
      if (!items.length) {
        const ocrText =
          payload?.ocr_text ||
          payload?.text ||
          payload?.result?.text ||
          payload?.raw ||
          "";
        const tips =
          "ছবিটি আরও পরিষ্কার দিন (পুরো প্রেসক্রিপশন, কোণ সোজা) অথবা নিচে ওষুধের নাম লিখে সার্চ করুন।";
        return ocrText
          ? `দুঃখিত—প্রেসক্রিপশন থেকে স্পষ্ট কোনো ওষুধ পাইনি।\n\n**সনাক্ত করা টেক্সট (আংশিক):**\n${ocrText}\n\n${tips}`
          : `দুঃখিত—প্রেসক্রিপশন থেকে স্পষ্ট কোনো ওষুধ পাইনি। ${tips}`;
      }
      const lines = [];
      const summary =
        payload.summary ||
        payload.message ||
        payload.result?.summary ||
        "নীচে সম্ভাব্য ব্র্যান্ড ও বিকল্প দেওয়া হলো:";
      lines.push(`**সারসংক্ষেপ:** ${summary}\n`);
      lines.push("**মূল্য ও বিকল্পের তালিকা:**");
      items.forEach((it, idx) => {
        const brand = it.brand || it.trade_name || it.name || "";
        const generic = it.generic || it.generic_name || "";
        const strength = it.strength || it.dose || "";
        const form = it.form || it.dosage_form || "";
        const priceMin =
          it.price_min ??
          it.min_price ??
          it.mrp_min ??
          it.price?.min ??
          it.price_value;
        const priceMax =
          it.price_max ??
          it.max_price ??
          it.mrp_max ??
          it.price?.max ??
          it.price_value;
        const price =
          priceMin != null && priceMax != null
            ? `৳${priceMin}–৳${priceMax}`
            : priceMin != null
              ? `~৳${priceMin}+`
              : priceMax != null
                ? `≤৳${priceMax}`
                : it.price
                  ? String(it.price)
                  : "মূল্য অজানা";
        const head = [
          brand ? `**${brand}**` : "",
          strength || "",
          form || "",
          generic ? `(${generic})` : "",
        ]
          .filter(Boolean)
          .join(" ");
        lines.push(`${idx + 1}. ${head} • ${price}`);
        const similars =
          it.similars ||
          it.alternatives ||
          it.generics ||
          it.result?.similars ||
          [];
        if (Array.isArray(similars) && similars.length) {
          const sims = similars
            .slice(0, 6)
            .map((s) => {
              const sb = s.brand || s.trade_name || s.name || "";
              const sMin =
                s.price_min ?? s.min_price ?? s.mrp_min ?? s.price?.min;
              const sMax =
                s.price_max ?? s.max_price ?? s.mrp_max ?? s.price?.max;
              const sp =
                sMin != null && sMax != null
                  ? ` (৳${sMin}–৳${sMax})`
                  : sMin != null
                    ? ` (~৳${sMin}+)`
                    : sMax != null
                      ? ` (≤৳${sMax})`
                      : "";
              return `${sb}${sp}`;
            })
            .join(", ");
          lines.push(`   • বিকল্প: ${sims}`);
        }
      });
      lines.push(
        "\nℹ️ দাম লোকেশন/ফার্মেসি অনুসারে কিছুটা কম-বেশি হতে পারে। সঠিক চিকিৎসার জন্য নিবন্ধিত চিকিৎসকের পরামর্শ নিন।"
      );
      return lines.join("\n");
    } catch (e) {
      console.error("[UI] formatMedReply fatal:", e);
      return "রেসপন্স এসেছে, কিন্তু দেখাতে গিয়ে সমস্যা হয়েছে। পরে আবার চেষ্টা করুন।";
    }
  }

  async function uploadPrescription(file) {
    if (!file) return;
    console.log("[UI] picked file", {
      name: file.name,
      size: file.size,
      type: file.type,
    });
    if (file.size > 10 * 1024 * 1024) {
      setUploadErr("ফাইলটি 10MB এর চেয়ে বড়। ছোট ফাইল দিন, দয়া করে।");
      return;
    }
    const name = (file.name || "").toLowerCase();
    const byExt = /\.(png|jpe?g|gif|webp|bmp|tiff|pdf)$/i.test(name);
    const okType =
      file.type?.startsWith?.("image/") ||
      file.type === "application/pdf" ||
      (!file.type && byExt) ||
      (file.type === "application/octet-stream" && byExt);
    if (!okType) {
      setUploadErr("শুধু ছবি বা PDF আপলোড করুন।");
      return;
    }
    setUploadBusy(true);
    setUploadErr("");
    setMessages((p) => [
      ...p,
      { role: "assistant", text: `📄 "${file.name}" পেয়েছি — প্রসেসিং…` },
    ]);
    try {
      const form = new FormData();
      form.append("file", file);
      const url = `${API_BASE}/prescription/upload`;
      const res = await fetch(url, { method: "POST", body: form });
      const raw = await res.text();
      if (!res.ok) {
        setMessages((p) => [
          ...p,
          {
            role: "assistant",
            text: `❌ সার্ভার ত্রুটি (HTTP ${res.status}):\n${raw.slice(
              0,
              800
            )}`,
          },
        ]);
        setUploadErr(`আপলোড ব্যর্থ (HTTP ${res.status}).`);
        return;
      }
      let data;
      try {
        data = JSON.parse(raw);
      } catch (e) {
        setMessages((p) => [
          ...p,
          {
            role: "assistant",
            text: `❌ JSON পার্স করা যায়নি:\n${raw.slice(0, 800)}`,
          },
        ]);
        setUploadErr("সার্ভার অবৈধ JSON পাঠিয়েছে।");
        return;
      }
      const reply = formatMedReply(data);
      setMessages((p) => [...p, { role: "assistant", text: reply }]);
    } catch (e) {
      console.error("[UI] upload error:", e);
      setMessages((p) => [
        ...p,
        { role: "assistant", text: `❌ আপলোড ত্রুটি:\n${String(e)}` },
      ]);
      setUploadErr(
        "আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন। (ফাইল: ছবি বা PDF দিন)"
      );
    } finally {
      setUploadBusy(false);
    }
  }

  async function manualMedSearch(q) {
    const query = q?.trim();
    if (!query) return;
    // hand off to PrescriptionChatPanel
    navigate("/PrescriptionChat", { state: { manualQuery: query } });
  }

  /* ---------- AUTO doctor suggestions based on predicted disease ---------- */
  useEffect(() => {
    if (!messages.length) return;

    // find the latest assistant message
    const last = [...messages]
      .reverse()
      .find((m) => m.role === "assistant" && m.text);
    if (!last) return;

    // avoid refetching for the same assistant text
    if (lastDoctorMsgRef.current === last.text) return;

    const triage = parseTriagePayload(last.text);
    if (!triage) return;

    // if payload already has specialists, do nothing
    if (Array.isArray(triage.specialists) && triage.specialists.length) return;

    const disease = extractPredictedDisease(triage);
    if (!disease) return;

    const dept = mapDiseaseToDeptFromTable(disease);
    lastDoctorMsgRef.current = last.text;

    let cancelled = false;
    (async () => {
      try {
        const doctors = await fetchDoctorsForDisease(
          API_BASE,
          disease,
          dept,
          6
        );
        if (cancelled || !doctors?.length) return;
        const payload = { specialists: doctors };
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: "```json\n" + JSON.stringify(payload) + "\n```",
          },
        ]);
      } catch (e) {
        console.warn("[UI] doctors fetch failed:", e);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [messages]);

  return (
    <div className="min-h-[100dvh] grid grid-rows-[auto_1fr_auto]">
      {/* Header */}
      <header
        className="text-white h-16 flex items-center justify-between px-24 sticky top-0 z-10 border-b border-white/15"
        style={{
          background:
            "linear-gradient(90deg,#1878A9 0%,#306C8E 35%,#005076 70%,#6B92A4 100%)",
        }}
      >
        <div className="flex items-center gap-2">
          <img
            src="/image/logo1.png"
            alt="স্বাস্থ্যসহায়"
            className="h-10 w-9"
          />
          <span className="font-extrabold text-[22px]">স্বাস্থ্যসহায়</span>
          <span className="opacity-85 text-[13px] ml-2">
            • AI উপসর্গ সহায়ক
          </span>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => navigate("/PatientDashboard")}
            className="bg-white text-[#0B3D56] rounded-full px-3.5 py-2 font-bold"
          >
            ← ড্যাশবোর্ড
          </button>
          <button
            onClick={startNewChat}
            className="bg-transparent text-white border border-white/50 rounded-lg px-3 py-2 font-semibold"
          >
            🆕 নতুন চ্যাট
          </button>
          <button
            onClick={() => setShowHistory(true)}
            className="bg-transparent text-white border border-white/50 rounded-lg px-3 py-2 font-semibold"
          >
            📜 ইতিহাস
          </button>
        </div>
      </header>

      {/* Body */}
      <div
        className="px-24 py-3 grid gap-4"
        style={{
          background:
            "linear-gradient(90deg,#1878A9 0%,#306C8E 35%,#005076 70%,#6B92A4 100%)",
          gridTemplateColumns: "300px 1fr",
        }}
      >
        {(() => {
          const PANEL_HEIGHT = "85vh";
          return (
            <>
              {/* Left (Suggestions + Upload) */}
              <aside
                className="flex flex-col justify-between bg-[#CAD3D2] rounded-2xl p-4 shadow-[0_10px_24px_rgba(0,0,0,0.08)] border border-[rgba(0,0,0,0.06)]"
                style={{
                  height: PANEL_HEIGHT,
                  minHeight: PANEL_HEIGHT,
                  maxHeight: PANEL_HEIGHT,
                }}
              >
                <div>
                  <div className="text-[#0E5F85] font-extrabold text-lg">
                    সাজেশন
                  </div>
                  <p className="text-[12px] text-[#2C4D5F] mt-1 mb-2">
                    সাম্প্রতিক উপসর্গ অনুযায়ী সাজেশন দেখানো হচ্ছে।{" "}
                    <strong>Click</strong> করলে পাঠাবে,{" "}
                    <strong>Shift+Click</strong> করলে শুধু ইনপুটে বসবে।
                  </p>
                  <ul className="list-none grid gap-2 mt-2 p-0">
                    {suggestions.map((s) => (
                      <li key={s.id}>
                        <button
                          onClick={(e) => handleSuggestionClick(e, s)}
                          disabled={sendingSuggestion === s.id || loading}
                          className="w-full text-left px-3 py-2 rounded-xl border border-[rgba(0,0,0,0.06)] bg-[#F8FAFB] text-slate-900 font-semibold hover:bg-white disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          {sendingSuggestion === s.id
                            ? "পাঠানো হচ্ছে…"
                            : s.text}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Upload + manual search */}
                <div className="mt-auto bg-[#F2F6F8] border border-dashed border-[rgba(0,0,0,0.06)] rounded-xl p-3 text-center">
                  <form onSubmit={(e) => e.preventDefault()}>
                    <div className="mb-1 font-bold text-[#0E5F85]">
                      প্রেসক্রিপশন আপলোড করুন
                    </div>
                    <div className="text-xs text-[#2C4D5F]">ছবি / PDF</div>

                    <input
                      ref={filePickerRef}
                      type="file"
                      accept="image/*,application/pdf"
                      className="mt-2 w-full text-sm"
                      disabled={uploadBusy}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (!f) return;
                        navigate("/patient/prescription-chat", { state: { file: f } });
                      }}
                    />

                    <button
                      type="button"
                      disabled={uploadBusy}
                      onClick={() => filePickerRef.current?.click()}
                      className="mt-2 w-full bg-[#E0312D] text-white rounded-xl px-3 py-2 font-bold hover:bg-[#c02825] disabled:opacity-60"
                    >
                      {uploadBusy ? "প্রসেসিং…" : "দাম তুলনা করুন"}
                    </button>

                    {uploadErr && (
                      <div className="mt-2 text-[12px] text-red-700 bg-red-50 border border-red-200 rounded-md px-2 py-1">
                        {uploadErr}
                      </div>
                    )}

                    <div className="mt-3 text-left">
                      <label className="text-[12px] text-[#2C4D5F]">
                        ওষুধের নাম বা জেনেরিক লিখুন
                      </label>
                      <div className="mt-1 flex gap-2">
                        <input
                          className="flex-1 rounded-lg border border-[rgba(0,0,0,0.08)] bg-white px-3 py-2 text-sm"
                          placeholder="উদাহরণ: Omeprazole 20mg / Atorvastatin"
                          value={manualQuery}
                          onChange={(e) => setManualQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") manualMedSearch(manualQuery);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => manualMedSearch(manualQuery)}
                          disabled={manualBusy}
                          className="px-3 py-2 rounded-lg bg-[#0B3D56] text-white text-sm font-semibold disabled:opacity-60"
                        >
                          {manualBusy ? "সার্চ…" : "সার্চ"}
                        </button>
                      </div>
                      {manualErr && (
                        <div className="mt-2 text-[12px] text-red-700 bg-red-50 border border-red-200 rounded-md px-2 py-1">
                          {manualErr}
                        </div>
                      )}
                    </div>
                  </form>
                </div>
              </aside>

              {/* Right (Conversation) */}
              <section
                className="bg-[#CAD3D2] rounded-2xl p-3 shadow-[0_10px_24px_rgba(0,0,0,0.08)] border border-[rgba(0,0,0,0.06)] grid grid-rows-[1fr_auto]"
                style={{
                  height: PANEL_HEIGHT,
                  minHeight: PANEL_HEIGHT,
                  maxHeight: PANEL_HEIGHT,
                }}
              >
                <main ref={listRef} className="overflow-auto p-1">
                  {error && (
                    <div className="bg-red-50 text-red-800 border border-red-300 px-3 py-2 rounded-xl mb-2">
                      {error}
                    </div>
                  )}
                  {messages.map((m, i) => {
                    if (m.role === "assistant") {
                      const payload = parseTriagePayload(m.text);
                      return payload ? (
                        <TriageCards
                          key={i}
                          payload={payload}
                          onBookDoctor={(doc) => alert(`Book ${doc.name}`)}
                        />
                      ) : (
                        <Bubble key={i} role={m.role} text={m.text} />
                      );
                    }
                    return <Bubble key={i} role={m.role} text={m.text} />;
                  })}
                  {loading && <Bubble role="assistant" text="Typing..." />}
                </main>

                <footer className="pt-2 border-t border-[rgba(0,0,0,0.06)] bg-transparent">
                  {quickMode ? (
                    <QuickReplies
                      lastAssistant={lastAssistant}
                      onDraft={setInput}
                      onSubmit={(p) => sendMessage(p)}
                    />
                  ) : (
                    <div className="flex gap-2">
                      <textarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            sendMessage();
                          }
                        }}
                        placeholder="আপনার উপসর্গ লিখুন (যেমন: জ্বর ৩ দিন, গলা ব্যথা)…"
                        rows={2}
                        className="flex-1 p-3 rounded-xl border border-[rgba(0,0,0,0.06)] resize-y bg-[#F9FAFB] text-slate-900"
                      />
                      <button
                        onClick={() => sendMessage()}
                        disabled={loading}
                        className="px-4 py-2 rounded-xl bg-[#0B3D56] text-white font-bold disabled:opacity-60"
                      >
                        বিশ্লেষণ করুন
                      </button>
                    </div>
                  )}
                </footer>
              </section>
            </>
          );
        })()}
      </div>

      {/* Footer */}
      <footer className="bg-[#0B3D56] text-white text-center text-[13px] px-3 py-3">
        © ২০২৫ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত
        চিকিৎসকের পরামর্শ নিন।
      </footer>

      {/* History modal */}
      {showHistory && (
        <div className="fixed inset-0 bg-black/45 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-4 w-[min(720px,92vw)] max-h-[80vh] overflow-y-auto shadow-[0_10px_30px_rgba(0,0,0,0.2)]">
            <div className="flex items-center justify-between mb-2">
              <h2 className="m-0 text-[#0E5F85] font-bold">পূর্ববর্তী আলাপ</h2>
              <button
                onClick={() => setShowHistory(false)}
                className="border border-[rgba(0,0,0,0.06)] px-3 py-1.5 rounded-lg bg-[#F9FAFB] text-slate-900"
              >
                ✖️ বন্ধ করুন
              </button>
            </div>

            {historyNotice && (
              <div className="mb-3 rounded-lg border border-green-200 bg-green-50 text-green-800 px-3 py-2 text-sm">
                {historyNotice}
              </div>
            )}

            {(() => {
              void lsBump;
              const all = loadConversations();
              return all.length === 0 ? (
                <p className="mt-2">কোনো সংরক্ষিত আলাপ নেই।</p>
              ) : (
                <div className="flex flex-col gap-3">
                  {all.map((c, idx) => (
                    <div
                      key={idx}
                      className="border border-[rgba(0,0,0,0.06)] rounded-xl p-3"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <small className="text-gray-500">
                          {new Date(c.ts).toLocaleString()}
                        </small>
                        <button
                          onClick={() => {
                            setMessages(c.messages || []);
                            localStorage.setItem(
                              STORAGE_KEY,
                              JSON.stringify(c.messages || [])
                            );
                            currentIsArchivedRef.current = true;
                            setShowHistory(false);
                          }}
                          className="bg-[#0B3D56] text-white rounded-lg px-3 py-1.5 font-bold"
                        >
                          খুলুন
                        </button>
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-1">
                        {(c.messages || []).slice(0, 6).map((m, j) => (
                          <div key={j} className="opacity-90">
                            <strong>{m.role === "user" ? "👤" : "🤖"}</strong>{" "}
                            {m.text}
                          </div>
                        ))}
                        {(c.messages || []).length > 6 && <em>…</em>}
                      </div>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        localStorage.removeItem(CONVOS_KEY);
                        setLsBump((v) => v + 1);
                        setHistoryNotice(
                          "✅ সব চ্যাট ইতিহাস মুছে ফেলা হয়েছে।"
                        );
                        setTimeout(() => setHistoryNotice(""), 2500);
                      }}
                      className="border border-[rgba(0,0,0,0.06)] px-3 py-1.5 rounded-lg bg-[#F9FAFB] text-slate-900"
                    >
                      🗑️ সব ইতিহাস মুছুন
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------- QuickReplies footer -------------------- */
function QuickReplies({ lastAssistant, onDraft, onSubmit }) {
  if (!lastAssistant) return null;
  const ASK_PREFIXES = [
    "Could you tell me if you also have any of these:",
    "Could you also let me know if any of these apply:",
    "One quick check before I summarize:",
    "বলবেন কি—এগুলোর কোনোটা কি আছে আপনার?",
    "আরও জানাবেন কি—এগুলোর কোনোটা কি আছে?",
    "একটা দ্রুত যাচাই—সারাংশের আগে:",
    "যেগুলো **আছে** সেগুলো নির্বাচন/লিখে পাঠান",
    "যেগুলো **আছে** সেগুলো নির্বাচন/লিখুন",
    "আরও নির্দিষ্ট করতে জানাবেন—",
    "সারাংশ বলার আগে একটু চেক করি:",
  ];
  const isAsk =
    ASK_PREFIXES.some((p) => lastAssistant.includes(p)) ||
    /এগুলোর কোনোটা কি আছে/gi.test(lastAssistant);
  if (!isAsk) return null;

  const lines = lastAssistant
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
  const qline = [...lines].reverse().find((s) => s.endsWith("?"));
  let options = [];
  if (qline) {
    let body = qline.replace(/\?+$/, "");
    const cut = Math.max(body.lastIndexOf(":"), body.lastIndexOf("—"));
    if (cut !== -1) body = body.slice(cut + 1);
    options = body
      .split(",")
      .map((s) =>
        s
          .replace(/^•/g, "")
          .replace(/[।.]+$/g, "")
          .trim()
      )
      .filter(Boolean);
  }
  options = [...new Set(options)];
  if (options.length === 0) return null;

  const [draft, setDraft] = useState("");
  const [none, setNone] = useState(false);

  useEffect(() => {
    setDraft("");
    setNone(false);
  }, [lastAssistant]);

  useEffect(() => {
    onDraft?.(none ? "কিছু নেই" : draft);
  }, [draft, none, onDraft]);

  const split = (t) =>
    t
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  const tokens = split(draft);
  const selected = new Set(tokens.filter((t) => options.includes(t)));
  const canSubmit = none || draft.trim().length > 0;

  return (
    <div
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" && canSubmit) {
          e.preventDefault();
          onSubmit?.(
            none ? { value: "কিছু নেই", display: "কিছু নেই" } : undefined
          );
        }
      }}
      className="flex flex-col w-full gap-2"
    >
      <input
        type="text"
        value={none ? "কিছু নেই" : draft}
        onChange={(e) => {
          setNone(false);
          setDraft(e.target.value);
        }}
        placeholder="নির্বাচন করুন বা লিখুন… (কমা দিয়ে আলাদা করুন)"
        className="w-full min-h-11 bg-[#F9FAFB] border border-[rgba(0,0,0,0.06)] rounded-xl px-3 py-2 text-sm"
      />
      <div className="flex gap-2 items-center flex-wrap">
        <div className="flex flex-wrap gap-2 flex-1">
          {options.map((label) => {
            const active = selected.has(label) && !none;
            const toggle = () =>
              active
                ? setDraft(
                  split(draft)
                    .filter((x) => x !== label)
                    .join(", ")
                )
                : setDraft([...new Set([...split(draft), label])].join(", "));
            return (
              <button
                key={label}
                type="button"
                onClick={toggle}
                aria-pressed={active}
                className={`px-2.5 py-1.5 rounded-full border text-[13px] ${active
                    ? "bg-[#1E7AF2] text-white border-[#1E7AF2]"
                    : "bg-white text-gray-900 border-[rgba(0,0,0,0.06)] hover:bg-gray-50"
                  }`}
              >
                {label}
              </button>
            );
          })}
          {tokens.length === 0 && draft.trim() === "" && (
            <button
              type="button"
              onClick={() => {
                setNone(true);
                setDraft("");
              }}
              className={`px-2.5 py-1.5 rounded-full border text-[13px] ${none
                  ? "bg-[#0B3D56] text-white border-[#0B3D56]"
                  : "bg-white text-gray-900 border-[rgba(0,0,0,0.06)] hover:bg-gray-50"
                }`}
            >
              কিছু নেই
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() =>
            onSubmit?.(
              none ? { value: "কিছু নেই", display: "কিছু নেই" } : undefined
            )
          }
          disabled={!canSubmit}
          className={`px-4 py-2 rounded-xl text-white font-semibold ${canSubmit ? "bg-[#0B3D56]" : "bg-gray-400"
            }`}
        >
          সাবমিট (Send)
        </button>
      </div>
    </div>
  );
}
