import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { socket } from "../../../rtm/socket";
import DoctorInvitesBell from "../components/DoctorInvitesBell";


const API = import.meta.env.VITE_API_BASE || "";

export default function DoctorDashboard() {
  const navigate = useNavigate();

  // ---- auth + ids (NO default to 1!) ----
  const auth =
    JSON.parse(localStorage.getItem("auth") || sessionStorage.getItem("auth") || "null") || null;
  const token = localStorage.getItem("token") || auth?.token || "";

  // Prefer the logged-in user's id if role is doctor
  const DOCTOR_ID =
    auth?.user?.role === "doctor"
      ? (auth?.user?.id || auth?.doctor_id || auth?.profile?.doctor_id || null)
      : (auth?.doctor_id || auth?.profile?.doctor_id || null);

  // ---- guard ----
  useEffect(() => {
    if (!token || !DOCTOR_ID) navigate("/login", { replace: true });
  }, [token, DOCTOR_ID, navigate]);

  // navbar + greeting
  const [avatarUrl, setAvatarUrl] = useState("");
  const [displayName, setDisplayName] = useState("");

  // page data
  const [profile, setProfile] = useState(null);
  const [summary, setSummary] = useState({
    todays_patients: 0,
    pending_reports: 0,
    ongoing_rx: 0,
    emergencies_week: 0,
    top_diagnoses: [],
  });
  const [todayAppts, setTodayAppts] = useState([]);

  // ---- socket auth for doctor ----
  // ---- socket auth for doctor ----
useEffect(() => {
  if (!DOCTOR_ID) return;

  const onConnect = () => socket.emit("auth", { type: "doctor", id: DOCTOR_ID });
  socket.on("connect", onConnect);

  // if the socket was already connected before this effect ran
  if (socket.connected) onConnect();

  // optional: react to new invites
  const onNewInvite = () => {
    // no-op; DoctorInvitesBell will refetch itself
  };
  socket.on("invite:new", onNewInvite);

  return () => {
    socket.off("connect", onConnect);
    socket.off("invite:new", onNewInvite);
  };
}, [DOCTOR_ID]);


  // ---- load profile + summary ----
  useEffect(() => {
    if (!DOCTOR_ID) return;
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    (async () => {
      try {
        const p = await fetch(`${API}/api/doctor/profile/${DOCTOR_ID}`, { headers });
        const pj = await p.json();
        if (pj.ok) {
          setProfile(pj.data);
          if (pj.data?.avatar_url) setAvatarUrl(pj.data.avatar_url);
          if (pj.data?.name) setDisplayName(pj.data.name);
        }

        const s = await fetch(
          `${API}/api/doctor/dashboard/summary?doctor_id=${DOCTOR_ID}`,
          { headers }
        );
        const sj = await s.json();
        if (sj.ok) {
          setSummary(sj.summary);
          setTodayAppts(sj.appointments_today || []);
        }
      } catch {
        // ignore
      }
    })();
  }, [DOCTOR_ID, token]);

  const avatarSrc = avatarUrl || "/image/placeholder-doctor.png";

  const handleLogout = () => {
    try {
      localStorage.removeItem("auth");
      localStorage.removeItem("token");
      sessionStorage.removeItem("auth");
      sessionStorage.removeItem("token");
    } catch {}
    navigate("/", { replace: true });
  };

  const setStatus = async (id, status) => {
    const r = await fetch(`${API}/api/doctor/appointments/${id}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ status }),
    });
    const j = await r.json();
    if (j.ok) setTodayAppts((list) => list.map((x) => (x.id === id ? { ...x, status } : x)));
  };

  return (
    <div
      className="
        font-sans text-gray-800
        bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4]
        min-h-screen
        overflow-x-hidden
      "
    >
      {/* HEADER */}
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] text-white">
        <div className="mx-auto max-w-8xl px-6 md:px-10 lg:px-16 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <img src="/image/logo1.png" alt="স্বাস্থ্যসহায়" className="h-10 w-9" />
            <span className="font-bold text-3xl">স্বাস্থ্যসহায়</span>
          </div>
          <div className="flex items-center gap-4">
            {/* Real-time invites bell */}
            {DOCTOR_ID && token && (
              <>
              <DoctorInvitesBell doctorId={DOCTOR_ID} token={token} />
              
              </>
              
              
            )}

            <button
              onClick={handleLogout}
              className="p-2 rounded-full hover:bg-white/10"
              aria-label="লগ আউট"
              title="লগ আউট"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-6 h-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>

            <div
              role="button"
              tabIndex={0}
              onClick={() =>
                DOCTOR_ID && navigate(`/doctor/profile/${DOCTOR_ID}`, { state: { from: "/DoctorDashboard" } })
              }
              onKeyDown={(e) =>
                e.key === "Enter" &&
                DOCTOR_ID &&
                navigate(`/doctor/profile/${DOCTOR_ID}`, { state: { from: "/DoctorDashboard" } })
              }
              className="w-9 h-9 rounded-full ring-2 ring-blue-400 overflow-hidden cursor-pointer"
              title={displayName || "প্রোফাইল"}
            >
              <img
                className="w-9 h-9 object-cover"
                src={avatarSrc}
                alt="profile"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </div>
      </header>

      {/* MAIN */}
      <main className="flex-1 mx-auto max-w-8xl px-6 md:px-10 lg:px-16 py-6">
        <div className="relative left-1/2 right-1/2 -ml-[50vw] -mr-[50vw] w-[100vw] bg-[#E6EAEE]/70 py-6 md:py-8 overflow-x-hidden">
          <div className="mx-auto max-w-8xl px-6 md:px-10 lg:px-16">
            <section
              className="
                grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch
                lg:[grid-template-columns:1.35fr_1fr]
                rounded-[24px]
                min-h-[340px] md:min-h-[380px]
              "
            >
              {/* PROFILE CARD */}
              <div className="bg-[#0E5F85] text-white rounded-[20px] p-8 md:p-10 shadow ring-1 ring-white/10 h-full">
                <div className="flex flex-col md:flex-row items-start gap-10">
                  <img
                    src={profile?.avatar_url || "/image/placeholder-doctor.png"}
                    alt=""
                    className="
                      flex-none
                      w-44 h-52
                      sm:w-52 sm:h-60
                      md:w-60 md:h-72
                      xl:w-64 xl:h-80
                      rounded-2xl object-cover ring-4 ring-[#2A7A9E] bg-white/5 shadow-lg
                    "
                  />
                  <div className="flex-1">
                    <h2 className="text-[clamp(30px,3.4vw,46px)] font-extrabold leading-tight tracking-tight">
                      {profile?.name || "ডা."}
                    </h2>
                    <div className="mt-5 space-y-3 md:space-y-3.5 text-white/95 text-[clamp(16px,1.3vw,18px)] leading-relaxed">
                      <div>
                        <span className="font-semibold">বিশেষত্ব:</span>{" "}
                        {profile?.specialization || "—"}
                      </div>
                      <div>
                        <span className="font-semibold">উপস্থিতি:</span>{" "}
                        {profile?.active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                      </div>
                      <div>
                        <span className="font-semibold">নিবন্ধন নং (BMDC):</span>{" "}
                        {profile?.registration_no || "—"}
                      </div>
                      <div>
                        <span className="font-semibold">চেম্বার:</span>{" "}
                        {profile?.address || "—"}
                      </div>
                      <div>
                        <span className="font-semibold">ভিজিটিং সময়:</span>{" "}
                        {profile?.visiting_hours || "—"}
                      </div>
                      <div className="leading-relaxed">
                        <span className="font-semibold">রেটিং:</span> ★{" "}
                        {profile?.rating ?? 0}
                        <span className="opacity-90">
                          {" "}
                          ({profile?.rating_count ?? 0} রিভিউ)
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* INSIGHTS */}
              <div className="bg-[#0E5F85] text-white rounded-[20px] p-8 md:p-10 shadow ring-1 ring-white/10 h-full">
                <h3 className="text-[clamp(26px,2.8vw,40px)] font-extrabold leading-tight mb-6">
                  ইনসাইটস / অ্যানালিটিক্স
                </h3>
                <ul className="space-y-3.5 text-white/95 text-[clamp(16px,1.35vw,20px)] leading-relaxed">
                  <li className="flex items-baseline gap-2.5">
                    <span className="opacity-95">আজকের রোগী:</span>
                    <span className="font-extrabold text-white">{summary.todays_patients}</span>
                  </li>
                  <li className="flex items-baseline gap-2.5">
                    <span className="opacity-95">অপেক্ষমান রিপোর্ট:</span>
                    <span className="font-extrabold text-white">{summary.pending_reports}</span>
                  </li>
                  <li className="flex items-baseline gap-2.5">
                    <span className="opacity-95">চলমান প্রেসক্রিপশন:</span>
                    <span className="font-extrabold text-white">{summary.ongoing_rx}</span>
                  </li>
                  <li className="flex items-baseline gap-2.5">
                    <span className="opacity-95">এই সপ্তাহে জরুরি কেস:</span>
                    <span className="font-extrabold text-white">{summary.emergencies_week}</span>
                  </li>
                  <li className="flex items-baseline gap-2.5">
                    <span className="opacity-95">শীর্ষ রোগনির্ণয় (সপ্তাহ):</span>
                    <span className="font-semibold text-white leading-relaxed">
                      {summary.top_diagnoses?.length
                        ? summary.top_diagnoses
                            .map((d) => `${d.diagnosis} (${d.percent}%)`)
                            .join(", ")
                        : "—"}
                    </span>
                  </li>
                </ul>
              </div>
            </section>
          </div>
        </div>

        {/* APPOINTMENTS */}
        <section className="mt-8">
          <div
            className="
              bg-[#D9E2E6]
              rounded-[24px]
              shadow ring-1 ring-black/5
              px-6 md:px-8 py-6
              flex flex-col
            "
            style={{ maxHeight: "calc(100vh - 64px - 96px - 48px)" }}
          >
            <h3 className="text-2xl md:text-3xl font-extrabold text-gray-900">
              আজকের অ্যাপয়েন্টমেন্ট (লিস্ট)
            </h3>

            <ul className="mt-4 space-y-3 flex-1 overflow-auto pr-1">
              {todayAppts.length === 0 && (
                <li className="p-4 rounded-xl border border-[#B8C7CF] text-center text-[#335766] bg-white/60">
                  আজ কোনো অ্যাপয়েন্টমেন্ট নেই
                </li>
              )}

              {todayAppts.map((a, i) => {
                const t = new Date(a.scheduled_at).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                const isPending = a.status === "Pending";
                return (
                  <li
                    key={a.id}
                    className="p-4 rounded-2xl border border-[#B8C7CF] bg-white/70 hover:bg-white transition grid grid-cols-1 md:grid-cols-5 gap-3 items-center"
                  >
                    <div className="md:col-span-2">
                      <span className="font-semibold text-[#143C4F]">
                        {i + 1}. {a.patient_name}
                      </span>
                    </div>
                    <div className="font-medium text-[#143C4F]">{t}</div>
                    <div className="text-[#143C4F]">{a.status}</div>

                    <div className="flex gap-2 justify-start md:justify-end">
                      <button className="px-4 py-1.5 rounded-full bg-[#2A6CA6] text-white hover:opacity-90 text-sm">
                        দেখুন
                      </button>

                      {isPending ? (
                        <>
                          <button
                            className="px-4 py-1.5 rounded-full bg-[#48B06A] text-white hover:opacity-90 text-sm"
                            onClick={() => setStatus(a.id, "Accepted")}
                          >
                            গ্রহণ
                          </button>
                          <button
                            className="px-4 py-1.5 rounded-full bg-[#E85D2A] text-white hover:opacity-90 text-sm"
                            onClick={() => setStatus(a.id, "Declined")}
                          >
                            মুছুন
                          </button>
                        </>
                      ) : (
                        <button
                          className="px-4 py-1.5 rounded-full bg-[#E85D2A] text-white hover:opacity-90 text-sm"
                          onClick={() => setStatus(a.id, "Completed")}
                        >
                          মুছুন
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="bg-[#0B3D56] text-white text-center text-sm py-4 px-4">
        © ২০২৫ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত চিকিৎসকের পরামর্শ নিন।
      </footer>
    </div>
  );
}
