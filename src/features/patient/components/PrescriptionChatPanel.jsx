// src/dashborad/PrescriptionChatPanel.jsx
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

/* ---------- API base detection ---------- */
const DEFAULT_API = import.meta.env.VITE_API_BASE || "/api";
const API_BASE =
  window.location.port === "4000" ? "http://localhost:4000/api" : DEFAULT_API;

console.log("[RX-UI] API_BASE =", API_BASE);

/* -------------------- Tiny markdown + Bubble -------------------- */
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

function Bubble({ role, text, rawHTML }) {
  const user = role === "user";
  return (
    <div className={`flex my-2 ${user ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[820px] leading-[1.6] rounded-2xl border shadow px-4 py-4 text-slate-900 ${
          user ? "bg-[#E6FBF1]" : "bg-white"
        } border-[rgba(0,0,0,0.06)]`}
        style={{ fontSize: "20px" }} // increased base font size
        dangerouslySetInnerHTML={{
          __html: rawHTML ? text : mdLite(String(text || "")),
        }}
      />
    </div>
  );
}

/* -------------------- Storage helpers (separate keys) -------------------- */
const STORAGE_KEY = "rxbot.messages.v1";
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
  } catch {}
};

/* -------------------- Medicine helpers (same as in AISuggestion) -------------------- */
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
        "ছবিটি আরও পরিষ্কার দিন (পুরো প্রেসক্রিপশন, কোণ সোজা) অথবা নীচে ‘নামে সার্চ’ বাটনে ক্লিক করে ওষুধের নাম লিখুন।";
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
    lines.push(`<strong>সারসংক্ষেপ:</strong> ${summary}`);
    lines.push("<strong>মূল্য ও বিকল্পের তালিকা:</strong>");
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
        brand ? `<strong>${brand}</strong>` : "",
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
    console.error("[RX-UI] formatMedReply fatal:", e);
    return "রেসপন্স এসেছে, কিন্তু দেখাতে গিয়ে সমস্যা হয়েছে। পরে আবার চেষ্টা করুন।";
  }
}

/* -------------------- Prescription Chat Panel (single column) -------------------- */
export default function PrescriptionChatPanel() {
  const navigate = useNavigate();
  const { state } = useLocation(); // may contain { file, manualQuery }
  const [params] = useSearchParams();

  // Prefer state.manualQuery; fallback to ?q= to avoid double triggers
  const stateManual = (state?.manualQuery || "").trim();
  const urlQuery = stateManual ? "" : (params.get("q") || "").trim();

  const bootFile = state?.file || null;

  const listRef = useRef(null);
  const fileInputRef = useRef(null); // single hidden input
  const ranBootSearch = useRef(false); // de-dupe guard

  const [messages, setMessages] = useState([]);
  const [error, setError] = useState("");

  // fixed chat frame height
  const PANEL_HEIGHT = "85vh";

  // file bar
  const [fileBarFile, setFileBarFile] = useState(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadErr, setUploadErr] = useState("");

  // manual search
  const [showManual, setShowManual] = useState(false);
  const [manualText, setManualText] = useState("");
  const [manualBusy, setManualBusy] = useState(false);

  // Boot: restore history or greet
  useEffect(() => {
    const history = loadHistory();
    if (history?.length) {
      setMessages(history);
    } else {
      setMessages([
        {
          role: "assistant",
          text:
            "স্বাগতম 👋 প্রেসক্রিপশনের দাম/বিকল্প জানতে **ছবি বা PDF আপলোড করুন**। " +
            "চাইলেই ‘নামে সার্চ’ বাটনে ক্লিক করে ওষুধের নাম লিখে খুঁজতে পারেন।",
        },
      ]);
    }
  }, []);

  // Run incoming manual query exactly once
  useEffect(() => {
    const q = stateManual || urlQuery;
    if (!q || ranBootSearch.current) return;
    ranBootSearch.current = true;
    // optional activity hint
    setMessages((p) => [
      ...p,
      { role: "assistant", text: "🔎 সার্চ করা হচ্ছে…" },
    ]);
    manualMedSearch(q);
  }, [stateManual, urlQuery]);

  // Auto-upload if file passed from previous page
  useEffect(() => {
    if (bootFile instanceof File) {
      const t = setTimeout(() => handleFilePicked(bootFile), 60);
      return () => clearTimeout(t);
    }
  }, [bootFile]);

  // Persist + autoscroll
  useEffect(() => saveHistory(messages), [messages]);
  useEffect(() => {
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, uploadBusy, manualBusy]);

  /* -------------------- network helpers -------------------- */
  async function manualMedSearch(text) {
    const q = String(text || manualText || "").trim();
    if (!q) return;

    // Show user's query in chat
    setMessages((p) => [...p, { role: "user", text: q }]);
    setManualBusy(true);
    setError("");

    try {
      // 1️⃣ Fetch medicines & alternatives
      const res = await fetch(
        `${API_BASE}/med/search?q=` + encodeURIComponent(q),
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const items = pickItems(data);
      const medNames = items.map((it) => it.brand).filter(Boolean);

      // 2️⃣ Fetch top 2 nearest pharmacies if medicines found
      let pharmacyText = "";
      if (medNames.length) {
        try {
          const pos = await new Promise((resolve, reject) =>
            navigator.geolocation.getCurrentPosition(resolve, reject),
          );

          const phRes = await fetch(`${API_BASE}/pharmacy/nearest`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              medicines: medNames,
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            }),
          });

          if (phRes.ok) {
            const phData = await phRes.json();
            const pharmacies = phData.pharmacies || [];
            if (pharmacies.length) {
              pharmacyText = pharmacies
                .slice(0, 2)
                .map(
                  (p) =>
                    `<div class="pharmacy-card" style="border:1px solid #ccc; padding:14px; border-radius:12px; margin-top:10px; background:#f9fafb; font-size:16px;">
        <div style="font-weight:bold; color:#0B3D56; margin-bottom:6px; font-size:18px;">${p.pharmacy_name}</div>
        <div style="color:#333; font-size:15px;">${p.distance} km • ⭐ ${p.rating || "—"} • ${p.open_now ? "খোলা এখন" : "বন্ধ"}</div>
        <div style="color:#666; font-size:14px;">Address: ${p.address}</div>
      </div>`,
                )
                .join("");
            }
          }
        } catch (err) {
          console.error("[RX-UI] nearest pharmacy fetch error:", err);
        }
      }

      // 3️⃣ Fallback to dummy pharmacies if none found
      if (!pharmacyText) {
        pharmacyText = `
    <div class="pharmacy-card" style="border:1px solid #ccc; padding:14px; border-radius:12px; margin-top:10px; background:#f9fafb; font-size:16px;">
      <div style="font-weight:bold; color:#0B3D56; margin-bottom:6px; font-size:20px;">হেলথ প্লাস ফার্মেসি</div>
      <div style="font-size:17px; color:#333;">0.8 কিমি দূরে • ⭐ 4.7 • খোলা এখন</div>
      <div style="font-size:15px; color:#666;">Address: 12/A, Dhanmondi, Dhaka</div>
    </div>
    <div class="pharmacy-card" style="border:1px solid #ccc; padding:14px; border-radius:12px; margin-top:10px; background:#f9fafb; font-size:16px;">
      <div style="font-weight:bold; color:#0B3D56; margin-bottom:6px; font-size:20px;">সিটি মেডিকেল</div>
      <div style="font-size:17px; color:#333;">1.2 কিমি দূরে • ⭐ 4.5 • খোলা এখন</div>
      <div style="font-size:15px; color:#666;">Address: 45/B, Banani, Dhaka</div>
    </div>
  `;
      }

      // 4️⃣ Convert medicine summary to HTML and combine with pharmacy cards
      const medHtml = formatMedReply(data).replace(/\n/g, "<br/>");
      

      // 5️⃣ Display in chat
      const replyHtml = `<div>${medHtml}${pharmacyText}</div>`;
      setMessages((p) => [
        ...p,
        { role: "assistant", text: replyHtml, rawHTML: true },
      ]);
    } catch (e) {
      console.error("[RX-UI] search error:", e);
      setError("সার্ভারে পৌঁছানো যায়নি। Medicine API চলছে কি?");
      setMessages((p) => [
        ...p,
        {
          role: "assistant",
          text: "দুঃখিত—সার্ভারে পৌঁছাতে পারিনি। পরে আবার চেষ্টা করুন।",
        },
      ]);
    } finally {
      setManualBusy(false);
      setManualText("");
    }
  }

  async function fetchNearestPharmacies(meds) {
    if (!meds.length) return [];
    try {
      const pos = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject),
      );
      const res = await fetch(`${API_BASE}/pharmacy/nearest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          medicines: meds,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return data.pharmacies || [];
    } catch (e) {
      console.error("[RX-UI] fetchNearestPharmacies:", e);
      return [];
    }
  }

  function validateFile(file) {
    if (!file) return "ফাইলটি পাওয়া যায়নি।";
    if (file.size > 10 * 1024 * 1024) return "ফাইলটি 10MB এর চেয়ে বড়।";
    const name = (file.name || "").toLowerCase();
    const byExt = /\.(png|jpe?g|gif|webp|bmp|tiff|pdf)$/i.test(name);
    const okType =
      file.type?.startsWith?.("image/") ||
      file.type === "application/pdf" ||
      (!file.type && byExt) ||
      (file.type === "application/octet-stream" && byExt);
    return okType ? null : "শুধু ছবি বা PDF আপলোড করুন।";
  }

  async function handleFilePicked(file) {
    const err = validateFile(file);
    if (err) {
      setUploadErr(err);
      return;
    }

    // Show the file as a USER bubble immediately
    setMessages((p) => [...p, { role: "user", text: `📄 ${file.name}` }]);

    setFileBarFile(file);
    await uploadPrescription(file);
  }

  async function uploadPrescription(file) {
    setUploadErr("");
    setUploadBusy(true);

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
            text: `❌ সার্ভার ত্রুটি (HTTP ${res.status}):\n${raw.slice(0, 800)}`,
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

      
      // Dummy pharmacy card (since file upload cannot get geolocation)
      const pharmacyText = `
      <div class="pharmacy-card" style="border:1px solid #ccc; padding:14px; border-radius:12px; margin-top:10px; background:#f9fafb; font-size:16px;">
        <div style="font-weight:bold; color:#0B3D56; margin-bottom:6px; font-size:20px;">হেলথ প্লাস ফার্মেসি</div>
        <div style="font-size:17px; color:#333;">0.8 কিমি দূরে • ⭐ 4.7 • খোলা এখন</div>
        <div style="font-size:15px; color:#666;">Address: 12/A, Dhanmondi, Dhaka</div>
      </div>
      <div class="pharmacy-card" style="border:1px solid #ccc; padding:14px; border-radius:12px; margin-top:10px; background:#f9fafb; font-size:16px;">
        <div style="font-weight:bold; color:#0B3D56; margin-bottom:6px; font-size:20px;">সিটি মেডিকেল</div>
        <div style="font-size:17px; color:#333;">1.2 কিমি দূরে • ⭐ 4.5 • খোলা এখন</div>
        <div style="font-size:15px; color:#666;">Address: 45/B, Banani, Dhaka</div>
      </div>
    `;

      // 4️⃣ Convert medicine summary to HTML and combine with pharmacy cards
      const medHtml = formatMedReply(data).replace(/\n/g, "<br/>");

      // 5️⃣ Display in chat
      const replyHtml = `<div>${medHtml}${pharmacyText}</div>`;
      setMessages((p) => [
        ...p,
        { role: "assistant", text: replyHtml, rawHTML: true },
      ]);
    } catch (e) {
      console.error("[RX-UI] upload error:", e);
      setMessages((p) => [
        ...p,
        { role: "assistant", text: `❌ আপলোড ত্রুটি:\n${String(e)}` },
      ]);
      setUploadErr("আপলোড ব্যর্থ হয়েছে। আবার চেষ্টা করুন।");
    } finally {
      setUploadBusy(false);
    }
  }

  /* -------------------- UI -------------------- */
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
            • প্রেসক্রিপশন সহায়ক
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
            onClick={() => navigate("/AISuggestionChatPanel")}
            className="bg-transparent text-white border border-white/50 rounded-lg px-3 py-2 font-semibold"
          >
            🤖 উপসর্গ চ্যাট
          </button>
        </div>
      </header>

      {/* Body: single centered column with FIXED height */}
      <div
        className="px-24 py-3"
        style={{
          background:
            "linear-gradient(90deg,#1878A9 0%,#306C8E 35%,#005076 70%,#6B92A4 100%)",
        }}
      >
        <section
          className="max-w-8xl px-6 mx-auto bg-[#CAD3D2] rounded-2xl p-3 shadow-[0_10px_24px_rgba(0,0,0,0.08)] border border-[rgba(0,0,0,0.06)] grid grid-rows-[1fr_auto]"
          style={{
            height: PANEL_HEIGHT,
            minHeight: PANEL_HEIGHT,
            maxHeight: PANEL_HEIGHT,
          }}
        >
          <main ref={listRef} className="overflow-auto p-1">
            <div className="text-center text-[#0E5F85] font-semibold mb-2">
              তথ্য ভিত্তিক সহায়ক, এটি ডাক্তারের পরামর্শ নয়
            </div>

            {error && (
              <div className="bg-red-50 text-red-800 border border-red-300 px-3 py-2 rounded-xl mb-2">
                {error}
              </div>
            )}

            {messages.map((m, i) => (
              <Bubble
                key={i}
                role={m.role}
                text={m.text}
                rawHTML={m.rawHTML || false}
              />
            ))}

            {uploadErr && (
              <div className="bg-red-50 text-red-800 border border-red-300 px-3 py-2 rounded-xl my-2">
                {uploadErr}
              </div>
            )}
          </main>

          {/* Footer: FILE-UPLOAD BAR */}
          <footer className="pt-2 border-t border-[rgba(0,0,0,0.06)] bg-transparent">
            <div className="flex items-center gap-2 flex-wrap">
              {/* Hidden file input with ref */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) handleFilePicked(f);
                }}
              />

              {/* File pill / text area look */}
              <div className="flex-1 min-h-12 rounded-xl border border-dashed border-[rgba(0,0,0,0.15)] bg-[#F9FAFB] px-3 py-2 flex items-center">
                {!fileBarFile ? (
                  <span className="text-slate-700">
                    প্রেসক্রিপশনের ছবি / PDF আপলোড করুন…
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2 text-slate-800">
                    <span className="inline-block px-2 py-1 rounded-full bg-[#0B3D56] text-white text-sm font-semibold">
                      {fileBarFile.name}
                    </span>
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={uploadBusy}
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-xl bg-[#E0312D] text-white font-bold disabled:opacity-60"
              >
                {uploadBusy ? "প্রসেসিং…" : "দাম তুলনা করুন"}
              </button>

              <button
                type="button"
                onClick={() => setShowManual((v) => !v)}
                className="px-3 py-2 rounded-xl bg-[#0B3D56] text-white font-semibold"
                title="ওষুধের নাম দিয়ে সার্চ"
              >
                নামে সার্চ
              </button>
            </div>

            {showManual && (
              <div className="mt-2 flex gap-2 items-center">
                <input
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      manualMedSearch();
                    }
                  }}
                  placeholder="উদাহরণ: Omeprazole 20mg / Atorvastatin"
                  className="flex-1 rounded-xl border border-[rgba(0,0,0,0.06)] bg-white px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => manualMedSearch()}
                  disabled={manualBusy}
                  className="px-4 py-2 rounded-xl bg-[#0B3D56] text-white font-semibold disabled:opacity-60"
                >
                  {manualBusy ? "সার্চ…" : "সার্চ"}
                </button>
              </div>
            )}
          </footer>
        </section>
      </div>

      {/* Footer */}
      <footer className="bg-[#0B3D56] text-white text-center text-[13px] px-3 py-3">
        © ২০২৫ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত
        চিকিৎসকের পরামর্শ নিন।
      </footer>
    </div>
  );
}
