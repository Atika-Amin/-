// src/dashborad/AISuggestionChatPanel.jsx
import { useState, useRef, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

/* ---------- API base detection (no const reassignment) ---------- */
const DEFAULT_API = import.meta.env.VITE_API_BASE || "/api";
const API_BASE =
  window.location.port === "4000" ? "http://localhost:4000/api" : DEFAULT_API;

console.log("[UI] API_BASE =", API_BASE);

/* -------------------- Helpers -------------------- */
function parseTriagePayload(value) {
  try {
    if (!value) return null;

    // Already parsed object
    if (typeof value === "object") {
      if (
        value.primary ||
        value.follow_up_questions ||
        value.possible_conditions ||
        value.nextSteps ||
        value.specialists
      ) {
        return value;
      }

      // Backend may return { reply: {...} } or { reply: "json..." }
      if (value.reply) return parseTriagePayload(value.reply);

      return null;
    }

    let text = String(value || "").trim();
    if (!text) return null;

    // Remove markdown fences if Gemini sends ```json ... ```
    const jsonMatch =
      text.match(/```json([\s\S]*?)```/i) || text.match(/```([\s\S]*?)```/i);
    if (jsonMatch) text = jsonMatch[1].trim();

    // Keep only the JSON object if extra text exists
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      text = text.slice(start, end + 1);
    }

    const p = JSON.parse(text);

    if (
      p &&
      typeof p === "object" &&
      (p.primary ||
        p.follow_up_questions ||
        p.possible_conditions ||
        p.nextSteps ||
        p.specialists)
    ) {
      return p;
    }
  } catch (e) {
    console.log("TRIAGE PARSE ERROR:", e);
  }

  return null;
}

function normalizeChatResponse(data) {
  try {
    const payload = parseTriagePayload(data);

    if (payload) {
      return {
        role: "assistant",
        text: JSON.stringify(payload),
        data: payload,
      };
    }

    const replyText =
      typeof data?.reply === "string"
        ? data.reply
        : typeof data === "string"
          ? data
          : "দুঃখিত, উত্তরটি দেখাতে সমস্যা হয়েছে।";

    return {
      role: "assistant",
      text: replyText,
    };
  } catch (e) {
    console.error("normalizeChatResponse error:", e, data);

    return {
      role: "assistant",
      text: "দুঃখিত, উত্তরটি ঠিকভাবে দেখাতে সমস্যা হয়েছে।",
    };
  }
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
        className={`max-w-[720px] text-[21px] leading-[2] rounded-2xl border shadow px-5 py-4 text-slate-900 ${user ? "bg-[#E6FBF1]" : "bg-white"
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
    negative_findings = [],
    possible_conditions = [],
    follow_up_questions = [],
    red_flags = [],
    home_care = [],
    nextSteps = [],
    specialists = [],
  } = payload;

  const isEmptyCard =
    !primary?.title?.trim() &&
    understood_symptoms.length === 0 &&
    possible_conditions.length === 0 &&
    follow_up_questions.length === 0 &&
    red_flags.length === 0 &&
    home_care.length === 0 &&
    nextSteps.length === 0 &&
    specialists.length === 0;

  if (isEmptyCard) return null;

  const Section = ({ title, children, danger = false }) => (
    <div className="border-b border-[rgba(0,0,0,0.06)] last:border-b-0 pb-3 last:pb-0">
      <div
        className={`text-[30px] font-extrabold mb-3 ${danger ? "text-red-700" : "text-[#0E5F85]"
          }`}
      >
        {title}
      </div>
      {children}
    </div>
  );

  return (
    <div className="my-2 flex justify-start">
      <div className="w-full max-w-[760px] bg-white border border-[rgba(0,0,0,0.06)] rounded-2xl p-4 shadow space-y-3">
        {primary?.lines?.[0] && (
          <div className="text-[18px] leading-9 text-[#2C4D5F] my-[2px]">
            {primary.lines[0]}
          </div>
        )}
        {(primary?.lines?.length > 0 || primary?.title?.trim()) && (
          <Section title="প্রাথমিক বিশ্লেষণ">
            {/* emotional/supportive first line
            {primary?.supportive_line && (
              <div className="text-[18px] leading-8 text-[#4B5563] mb-3 italic">
                {primary.supportive_line}
              </div>
            )} */}

            {primary.title && (
              <div className="text-[20px] leading-9 text-[#2C4D5F] font-semibold mb-1">
                {primary.title}
              </div>
            )}

            {(primary.lines || []).slice(1).map((ln, i) => (
              <div
                key={i}
                className="text-[18px] leading-9 text-[#2C4D5F] my-[2px]"
              >
                • {ln}
              </div>
            ))}
          </Section>
        )}

        {possible_conditions.length > 0 && (
          <Section title="সম্ভাব্য কারণ হতে পারে">
            <ul className="list-disc pl-5 m-0">
              {possible_conditions.map((c, i) => (
                <li
                  key={i}
                  className="text-[18px] leading-9 text-[#2C4D5F] my-[2px]"
                >
                  <strong>{c.name}</strong>
                  {c.probability ? ` — ${c.probability}%` : ""}
                  {c.why_possible ? ` — ${c.why_possible}` : ""}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {follow_up_questions.length > 0 && (
          <Section title="আপনার কি এই লক্ষণগুলোও আছে?">
            <ul className="list-disc pl-5 m-0">
              {follow_up_questions.map((q, i) => (
                <li
                  key={i}
                  className="text-[18px] leading-9 text-[#2C4D5F] my-[2px]"
                >
                  {q}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {home_care.length > 0 && (
          <Section title="ঘরে প্রাথমিকভাবে যা করতে পারেন">
            <ul className="list-disc pl-5 m-0">
              {home_care.map((s, i) => (
                <li
                  key={i}
                  className="text-[18px] leading-9 text-[#2C4D5F] my-[2px]"
                >
                  {s}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {red_flags.length > 0 && (
          <Section title="সতর্ক লক্ষণ" red>
            <p className="mb-4 text-[18px] leading-8 font text-[#C40000]">
              যদি আপনার মধ্যে নিচের কোনো লক্ষণ থাকে, তাহলে দ্রুত হাসপাতালে বা
              জরুরি বিভাগে যান। আপনি সরাসরি আমাদের জরুরি সহায়তাও গ্রহণ করতে
              পারেন।
            </p>

            <button
              type="button"
              onClick={() => navigate("/patient/emergency")}
              className="mb-4 rounded-full bg-red-600 px-5 py-3 text-white text-[17px] font-bold shadow-md hover:bg-red-700"
            >
              🚨 জরুরি সহায়তা
            </button>

            {red_flags.map((x, i) => (
              <div
                key={`red-${i}`}
                className="text-[18px] leading-8 font text-[#C40000]"
              >
                • {x}
              </div>
            ))}
          </Section>
        )}

        {nextSteps.length > 0 && (
          <Section title="পরবর্তী করণীয়">
            <ul className="list-disc pl-5 m-0">
              {nextSteps.map((s, i) => (
                <li
                  key={i}
                  className="text-[18px] leading-9 text-[#2C4D5F] my-[2px]"
                >
                  {s}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {specialists.length > 0 && (
          <Section title="নিকটস্থ বিশেষজ্ঞ">
            {specialists.map((doc, i) => (
              <div
                key={i}
                className="mb-5 last:mb-0 flex items-center justify-between gap-6 border-2 border-[#0E5F85] rounded-[32px] bg-white px-8 py-6"
              >
                <div className="flex items-center gap-6">
                  <img
                    src={doc.avatar_url}
                    alt={doc.name}
                    className="w-24 h-24 rounded-full object-cover"
                  />

                  <div>
                    <div className="text-[18px] font-extrabold text-slate-800">
                      {doc.name} • {doc.dept}
                    </div>

                    <div className="text-[15px] text-[#2C4D5F] mt-1">
                      {doc.place || "Hospital not added"} • ⭐ {doc.rating}
                    </div>
                  </div>
                </div>

                <button
                  onClick={() => onBookDoctor(doc)}
                  className="bg-[#0B3D56] text-white px-8 py-4 rounded-[24px] text-[24px] font-extrabold"
                >
                  অ্যাপয়েন্টমেন্ট
                </button>
              </div>
            ))}
          </Section>
        )}
      </div>
    </div>
  );
}

/* -------------------- Storage helpers -------------------- */
const getPatientId = () => {
  const keys = [
    "patient_user",
    "auth",
    "patientUser",
    "patient",
    "authUser",
    "loggedInUser",
    "currentUser",
    "user",
  ];

  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key) || sessionStorage.getItem(key);

      if (!raw) continue;

      const user = JSON.parse(raw);

      const id =
        user?.patient_user_id ||
        user?.patient_id ||
        user?.id ||
        user?.user_id ||
        user?.data?.patient_user_id ||
        user?.data?.patient_id ||
        user?.data?.id ||
        user?.user?.patient_user_id ||
        user?.user?.patient_id ||
        user?.user?.id;

      const email = user?.email || user?.data?.email || user?.user?.email;

      if (id) return `patient_${String(id)}`;
      if (email)
        return `patient_${String(email).replace(/[^a-zA-Z0-9]/g, "_")}`;
    } catch { }
  }

  return "no_patient_logged_in";
};


/* ---------- Disease → Dept mapping + Doctors fetch ---------- */
function extractPredictedDisease(triage) {
  const conditions = triage?.possible_conditions || [];

  if (conditions.length > 0) {
    const sorted = [...conditions].sort(
      (a, b) => Number(b.probability || 0) - Number(a.probability || 0),
    );

    return sorted[0]?.name || "";
  }

  return "";
}
function mapDiseaseToDeptFromTable(disease) {
  const s = (disease || "").toLowerCase();

  if (/dengue|ডেঙ্গু|fever|জ্বর|typhoid|malaria/.test(s))
    return "Medicine";

  if (/heart attack|অ্যাটাক|coronary|বুকে ব্যথা/.test(s))
    return "Cardiology";

  if (/asthma|copd|শ্বাসকষ্ট|pneumonia/.test(s))
    return "Pulmonology";

  if (/stroke|seizure|মাথা|migraine/.test(s))
    return "Neurology";

  if (/rash|চুলকানি|স্কিন/.test(s))
    return "Dermatology";

  if (/uti|প্রস্রাব|kidney/.test(s))
    return "Urology";

  if (/পিরিয়ড|pregnancy|প্রেগ/.test(s))
    return "Gynecology";

  if (/diarrh|gastr|পেট|লিভার|jaundice/.test(s))
    return "Gastroenterology";

  if (/diabetes|thyroid|হরমোন/.test(s))
    return "Endocrinology";

  if (/joint|back pain|হাড়/.test(s))
    return "Orthopedics";

  return "Medicine";
}
async function fetchDoctorsForDisease(API_BASE, disease, dept, limit = 2) {
  const url =
    `${API_BASE}/doctors/recommend` +
    `?disease=${encodeURIComponent(disease)}` +
    `&dept=${encodeURIComponent(dept)}` +
    `&limit=${limit}`;

  const res = await fetch(url);

  if (!res.ok) {
    throw new Error(`Doctors API ${res.status}`);
  }

  const data = await res.json();

  const items = (data.items || data.result || data.data || []).map((d) => ({
    id: d.id,
    name: d.name || "অজানা ডাক্তার",
    dept: d.specialization || d.department || dept,
    place: d.working_hospital_name || "",
    rating: d.rating ?? "—",
    avatar_url: d.avatar_url || "/image/doctor.png",
  }));

  return items.slice(0, limit);
}

/* -------------------- Full-page Chat -------------------- */
export default function AISuggestionChatPanel() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const bootMessage = (params.get("q") || "").trim();

  const PATIENT_ID = getPatientId();

  const STORAGE_KEY = `symptombot.messages.v1.${PATIENT_ID}`;
  const CONVOS_KEY = `symptombot.conversations.v1.${PATIENT_ID}`;

  console.log("CHAT PATIENT_ID =", PATIENT_ID);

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
      const all = JSON.parse(localStorage.getItem(CONVOS_KEY)) || [];

      return all.filter((c) => {
        return c.patient_id === PATIENT_ID;
      });
    } catch {
      return [];
    }
  };

  const saveConversations = (list) => {
    try {
      localStorage.setItem(CONVOS_KEY, JSON.stringify(list.slice(-20)));
    } catch { }
  };

  const currentIsArchivedRef = useRef(false);
  const restoredFromHistoryRef = useRef(false);
  const [chatReady, setChatReady] = useState(false);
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

  // Boot: restore active chat on reload/back, otherwise show greeting
  useEffect(() => {
    const history = loadHistory();

    if (history?.length) {
      restoredFromHistoryRef.current = true;
      setMessages(history);
      setChatReady(true);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const res = await fetch(`${API_BASE}/bot`);
        const data = res.ok ? await res.json() : {};

        if (!cancelled) {
          setMessages([
            {
              role: "assistant",
              text: data?.message || "হ্যালো! 👋 কেমন আছেন?",
            },
          ]);
          setChatReady(true);
        }
      } catch {
        if (!cancelled) {
          setMessages([{ role: "assistant", text: "হ্যালো! 👋 কেমন আছেন?" }]);
          setChatReady(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-send initial ?q= only once per user/session
  useEffect(() => {
    if (!chatReady) return;
    if (!bootMessage) return;
    if (restoredFromHistoryRef.current) return;

    const alreadySentKey = `symptombot.boot.sent.${PATIENT_ID}.${bootMessage}`;
    const alreadySent = sessionStorage.getItem(alreadySentKey);

    if (alreadySent) return;

    sessionStorage.setItem(alreadySentKey, "1");

    const t = setTimeout(() => {
      sendMessage(bootMessage);
    }, 80);

    return () => clearTimeout(t);
  }, [bootMessage, chatReady]);

  useEffect(() => {
    if (!chatReady) return;
    saveHistory(messages);
  }, [messages, chatReady]);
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
        lastAssistant,
      ),
    [lastAssistant],
  );

  const lastBot = [...messages]
    .reverse()
    .find((m) => m.role === "assistant" && m.data);

  const defaultSuggestions = [
    { id: "d1", text: "বুকে ব্যথা ও শ্বাসকষ্ট" },
    { id: "d2", text: "জ্বর ৩ দিন, গলা ব্যথা" },
    { id: "d3", text: "মাথা ঘোরা ও বমিভাব" },
    { id: "d4", text: "পেট ব্যথা ও ডায়রিয়া" },
    { id: "d5", text: "চুলকানি, র‍্যাশ ও জ্বর" },
  ];

  const cleanSuggestionText = (text) => {
    return String(text || "")
      .replace(/\?/g, "")
      .replace(/^আপনার\s*/g, "")
      .replace(/^আপনি\s*/g, "")
      .replace(/^কি\s*/g, "")
      .replace(/কি$/g, "")
      .replace(/হচ্ছে$/g, "হচ্ছে")
      .trim();
  };

  const looksLikeQuestion = (text) => {
    const s = String(text || "").trim();

    return (
      s.includes("?") ||
      s.includes(" কি ") ||
      s.endsWith("কি") ||
      s.includes("কোন") ||
      s.includes("কতক্ষণ") ||
      s.includes("কেমন") ||
      s.includes("কখন") ||
      s.includes("খেয়েছেন")

    );
  };


  const answerSuggestionsFromQuestions = (questions = []) => {
    const joined = questions.join(" ");

    if (joined.includes("পায়খানা")) {
      return [
        { id: "a1", text: "পায়খানা স্বাভাবিক" },
        { id: "a2", text: "কোষ্ঠকাঠিন্য আছে" },
        { id: "a3", text: "ডায়রিয়া আছে" },
        { id: "a4", text: "পেটে ফাঁপা লাগছে" },
      ];
    }

    if (joined.includes("খাবার")) {
      return [
        { id: "a1", text: "নতুন খাবার খেয়েছি" },
        { id: "a2", text: "নতুন খাবার খাইনি" },
        { id: "a3", text: "ঝাল খাবার খেয়েছি" },
        { id: "a4", text: "খাবারের পর ব্যথা বাড়ে" },
      ];
    }

    if (joined.includes("জ্বর")) {
      return [
        { id: "a1", text: "জ্বর আছে" },
        { id: "a2", text: "জ্বর নেই" },
        { id: "a3", text: "শরীর ব্যথা আছে" },
        { id: "a4", text: "দুর্বল লাগছে" },
      ];
    }

    return [
      { id: "a1", text: "ব্যথা বাড়ছে" },
      { id: "a2", text: "বমি হয়েছে" },
      { id: "a3", text: "জ্বর আছে" },
      { id: "a4", text: "অন্য সমস্যা নেই" },
    ];
  };

  const aiSuggestions = lastBot?.data?.suggested_replies || [];
  const followQuestions = lastBot?.data?.follow_up_questions || [];

  const cleanedAiSuggestions = aiSuggestions
    .map(cleanSuggestionText)
    .filter((s) => s && !looksLikeQuestion(s))
    .slice(0, 4)
    .map((text, i) => ({ id: `ai-${i}`, text }));


  const suggestions =
    cleanedAiSuggestions.length > 0
      ? cleanedAiSuggestions
      : followQuestions.length > 0
        ? answerSuggestionsFromQuestions(followQuestions)
        : defaultSuggestions;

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
      console.log("SEND START", text);

      const res = await fetch(`${API_BASE}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: messages.slice(-12),
        }),
      });

      console.log("FETCH DONE", res.status);

      if (!res.ok) throw new Error(`Server ${res.status}`);

      const data = await res.json();

      console.log("JSON DONE", data);

      const assistantMessage = normalizeChatResponse(data);

      setMessages((p) => [...p, assistantMessage]);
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
  function hash(obj) {
    try {
      const str = JSON.stringify(obj);
      let h = 0;

      for (let i = 0; i < str.length; i++) {
        h = (h * 31 + str.charCodeAt(i)) >>> 0;
      }

      return `${h}_${str.length}_${Date.now()}`;
    } catch {
      return String(Date.now());
    }
  }
  function archiveCurrentChat() {
    if (
      messages.length > 0 &&
      !currentIsArchivedRef.current &&
      messages.some((m) => m.role === "user")
    ) {
      const all = loadConversations();
      const h = hash(messages);

      if (!all.some((c) => JSON.stringify(c.messages) === JSON.stringify(messages))) {
        all.push({
          id: Date.now() + "-" + Math.random().toString(36).slice(2, 7),
          ts: Date.now(),
          hash: h,
          patient_id: PATIENT_ID,
          messages,
        });

        saveConversations(all);
      }

      currentIsArchivedRef.current = true;
    }
  }

  function goBackToDashboard() {
    archiveCurrentChat();

    localStorage.removeItem(STORAGE_KEY);

    if (bootMessage) {
      sessionStorage.removeItem(
        `symptombot.boot.sent.${PATIENT_ID}.${bootMessage}`,
      );
    }

    setMessages([]);
    setInput("");
    setError("");
    currentIsArchivedRef.current = false;

    navigate("/PatientDashboard");
  }

  function clearActiveChat() {
    localStorage.removeItem(STORAGE_KEY);

    if (bootMessage) {
      sessionStorage.removeItem(
        `symptombot.boot.sent.${PATIENT_ID}.${bootMessage}`,
      );
    }

    restoredFromHistoryRef.current = false;
    lastDoctorMsgRef.current = "";
  }


  function startNewChat() {
    archiveCurrentChat();
    clearActiveChat();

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
        "\nℹ️ দাম লোকেশন/ফার্মেসি অনুসারে কিছুটা কম-বেশি হতে পারে। সঠিক চিকিৎসার জন্য নিবন্ধিত চিকিৎসকের পরামর্শ নিন।",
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
              800,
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
        "আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন। (ফাইল: ছবি বা PDF দিন)",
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
  function isFinalPrediction(triage) {
    return (
      triage?.possible_conditions?.length > 0 &&
      (triage?.home_care?.length > 0 ||
        triage?.nextSteps?.length > 0 ||
        triage?.red_flags?.length > 0) &&
      (!triage?.follow_up_questions || triage.follow_up_questions.length === 0)
    );
  }
  useEffect(() => {
    if (!messages.length) return;

    // find the latest assistant message
    const last = [...messages]
      .reverse()
      .find((m) => m.role === "assistant" && m.text);
    if (!last) return;

    // avoid refetching for the same assistant text
    if (lastDoctorMsgRef.current === last.text) return;

    const triage = last.data || parseTriagePayload(last.text);
    if (!triage) return;

    if (!isFinalPrediction(triage)) return;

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
          2,
        );
        if (cancelled || !doctors?.length) return;
        const payload = { specialists: doctors };
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: JSON.stringify(payload),
            data: payload,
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
            onClick={goBackToDashboard}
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
                          className="w-full rounded-2xl bg-white px-4 py-3 text-[18px] leading-7 font-semibold text-left shadow-sm"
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
                        navigate("/patient/prescription-chat", {
                          state: { file: f },
                        });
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
                      const payload = m.data || parseTriagePayload(m.text);
                      if (payload) {
                        const isTinyReply =
                          !payload?.primary?.title?.trim() &&
                          (!payload?.understood_symptoms ||
                            payload.understood_symptoms.length === 0) &&
                          (!payload?.possible_conditions ||
                            payload.possible_conditions.length === 0) &&
                          (!payload?.follow_up_questions ||
                            payload.follow_up_questions.length === 0) &&
                          (!payload?.home_care ||
                            payload.home_care.length === 0) &&
                          (!payload?.nextSteps ||
                            payload.nextSteps.length === 0) &&
                          (!payload?.specialists ||
                            payload.specialists.length === 0);

                        if (isTinyReply) {
                          return (
                            <Bubble
                              key={i}
                              role="assistant"
                              text={
                                payload?.primary?.lines?.[0] || "ঠিক আছে 👍"
                              }
                            />
                          );
                        }

                        return (
                          <TriageCards
                            key={i}
                            payload={payload}
                            onBookDoctor={(doc) =>
                              navigate(`/book-appointment/${doc.id}`)
                            }
                          />
                        );
                      }

                      return <Bubble key={i} role={m.role} text={m.text} />;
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
                              JSON.stringify(c.messages || []),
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
                          "✅ সব চ্যাট ইতিহাস মুছে ফেলা হয়েছে।",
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
          .trim(),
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
            none ? { value: "কিছু নেই", display: "কিছু নেই" } : undefined,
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
                    .join(", "),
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
              none ? { value: "কিছু নেই", display: "কিছু নেই" } : undefined,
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

