import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const API = import.meta.env.VITE_API_BASE || "";

export default function HospitalAssignDoctor() {
  const navigate = useNavigate();

  const auth =
    JSON.parse(localStorage.getItem("auth") || sessionStorage.getItem("auth") || "null") || null;

  const token = localStorage.getItem("token") || auth?.token || "";

  const HOSPITAL_ID =
    auth?.user?.role === "hospital"
      ? auth?.user?.id || auth?.hospital_id || auth?.profile?.hospital_id || null
      : null;

  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [list, setList] = useState([]);
  const [okMsg, setOkMsg] = useState("");

  const headers = token ? { Authorization: `Bearer ${token}` } : {};

  const searchDoctors = async (keyword) => {
    setErr("");
    setOkMsg("");

    if (!keyword.trim()) {
      setList([]);
      return;
    }

    setLoading(true);

    try {
      const r = await fetch(
        `${API}/api/linking/doctors/search?q=${encodeURIComponent(keyword)}`,
        { headers }
      );

      const j = await r.json();

      if (!j.ok) throw new Error(j.error || "সার্চ ব্যর্থ");

      setList(j.data || []);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      searchDoctors(q);
    }, 400);

    return () => clearTimeout(timer);
  }, [q]);

  const invite = async (doctor_user_id) => {
    setErr("");
    setOkMsg("");

    if (!HOSPITAL_ID) {
      setErr("হাসপাতাল অ্যাকাউন্ট দিয়ে লগইন করুন");
      return;
    }

    try {
      const r = await fetch(`${API}/api/linking/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ hospital_id: HOSPITAL_ID, doctor_user_id }),
      });

      const j = await r.json();

      if (!j.ok) throw new Error(j.error || "ইনভাইট ব্যর্থ");

      setOkMsg("ইনভাইট পাঠানো হয়েছে");

      setList((prev) =>
        prev.map((d) =>
          d.id === doctor_user_id
            ? { ...d, invite_status: "Pending" }
            : d
        )
      );
    } catch (e) {
      setErr(e.message);
    }
  };

  return (
    <div className="font-sans text-gray-800 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] text-white">
        <div className="mx-auto max-w-8xl px-6 md:px-10 lg:px-16 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <img src="/image/logo1.png" alt="স্বাস্থ্যসহায়" className="h-10 w-9" />
            <span className="font-bold text-3xl">স্বাস্থ্যসহায়</span>
          </div>

          <button
            onClick={() => navigate(-1)}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20"
          >
            ← ফিরে যান
          </button>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-8xl px-6 md:px-10 lg:px-16 py-6">
        <section className="bg-[#DDE8EE] rounded-3xl p-6 shadow-sm shadow-black/5 border border-[#C7D7E2]">
          <h2 className="text-2xl font-bold text-[#0E5F85] mb-4">
            ডাক্তার খুঁজুন ও ইনভাইট পাঠান
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="নাম / রেজি: নম্বর / বিশেষত্ব লিখুন"
              className="h-11 rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
            />

            <button
              type="button"
              onClick={() => searchDoctors(q)}
              className="px-5 h-11 rounded-xl bg-[#0B3D56] text-white hover:bg-[#082e41]"
            >
              সার্চ
            </button>
          </div>

          {err && <p className="mt-3 text-red-700 text-sm">{err}</p>}
          {okMsg && <p className="mt-3 text-green-700 text-sm">{okMsg}</p>}

          <div className="mt-5 space-y-3">
            {loading && <div className="text-sm text-[#2C4D5F]">লোড হচ্ছে…</div>}

            {!loading && list.length === 0 && q.trim() && (
              <div className="text-sm text-[#2C4D5F]">কোনো ফলাফল পাওয়া যায়নি</div>
            )}

            {list.map((d) => {
              const alreadyInvited = d.invite_status === "Pending";
              const accepted = d.invite_status === "Accepted";

              if (accepted) return null;

              return (
                <div
                  key={d.id}
                  className="p-4 rounded-xl bg-white/90 ring-1 ring-black/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm shadow-black/5"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={d.avatar_url || "/image/placeholder-doctor.png"}
                      alt=""
                      className="w-12 h-12 rounded-full object-cover ring-2 ring-white/70"
                    />

                    <div>
                      <div className="font-semibold text-[#0E5F85]">{d.name}</div>

                      <div className="text-sm text-[#2C4D5F]">
                        Reg: {d.registration_no || "—"} • {d.specialization || "—"}
                      </div>
                    </div>
                  </div>

                  <button
                    disabled={alreadyInvited}
                    onClick={() => invite(d.id)}
                    className={`px-4 py-2 rounded-xl text-white ${
                      alreadyInvited
                        ? "bg-gray-400 cursor-not-allowed"
                        : "bg-blue-700 hover:bg-blue-800"
                    }`}
                  >
                    {alreadyInvited ? "ইনভাইট পাঠানো হয়েছে" : "ইনভাইট পাঠান"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="bg-[#0B3D56] text-white text-center text-sm py-4 px-4">
        © ২০২৫ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত চিকিৎসকের পরামর্শ নিন।
      </footer>
    </div>
  );
}