import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

const API = import.meta.env.VITE_API_BASE || "";

export default function HospitalDoctorProfile() {
  const navigate = useNavigate();
  const { doctorUserId } = useParams();

  // only hospitals should view this page
  const auth =
    JSON.parse(
      localStorage.getItem("auth") || sessionStorage.getItem("auth") || "null",
    ) || null;
  const token = localStorage.getItem("token") || auth?.token || "";
  const role = auth?.user?.role || auth?.role || "";

  useEffect(() => {
    if (!token || role !== "hospital") navigate("/login", { replace: true });
  }, [token, role, navigate]);

  const headers = useMemo(
    () => (token ? { Authorization: `Bearer ${token}` } : {}),
    [token],
  );

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    if (!doctorUserId) return;
    (async () => {
      setLoading(true);
      setErr("");
      try {
        const r = await fetch(
          `${API}/api/doctor/profile/${encodeURIComponent(doctorUserId)}`,
          {
            headers,
          },
        );
        const j = await r.json();
        if (!j?.ok) throw new Error(j?.error || "লোড করা যায়নি");
        setProfile(j.data || null);
      } catch (e) {
        setErr(e.message || "লোড করা যায়নি");
      } finally {
        setLoading(false);
      }
    })();
  }, [doctorUserId, headers]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] flex items-center justify-center text-white">
        লোড হচ্ছে…
      </div>
    );
  }

  const avatarSrc = profile?.avatar_url || "/image/placeholder-doctor.png";

  return (
    <div className="font-sans text-gray-800 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] min-h-screen">
      {/* Header bar (same style) */}
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] text-white">
        <div className="mx-auto max-w-8xl px-6 md:px-10 lg:px-16 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <img
              src="/image/logo1.png"
              alt="স্বাস্থ্যসহায়"
              className="h-10 w-9"
            />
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

      {/* Content band (same layout/colors as DoctorProfile) */}
      <div className="mx-auto max-w-8xl px-6 md:px-10 lg:px-16 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* LEFT: photo + summary (card) */}
          <div className="bg-[#CAD3D2]/85 rounded-3xl p-6 shadow ring-1 ring-black/10">
            <div className="w-40 h-40 mx-auto rounded-full overflow-hidden ring-4 ring-white/60 bg-white">
              <img
                src={avatarSrc}
                alt=""
                className="w-full h-full object-cover"
              />
            </div>
            <div className="text-center mt-4">
              <div className="text-xl font-bold text-[#0E5F85]">
                {profile?.name || "নাম"}
              </div>
              <div className="text-sm text-[#2C4D5F]">Doctor</div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3">
              <ReadOnlyCard label="ইমেইল" value={profile?.email} />
              <ReadOnlyCard label="ফোন" value={profile?.phone} />
              <ReadOnlyCard label="বিশেষত্ব" value={profile?.specialization} />
              <ReadOnlyCard
                label="স্ট্যাটাস"
                value={profile?.active ? "সক্রিয়" : "নিষ্ক্রিয়"}
              />
              <ReadOnlyCard label="ডিগ্রি" value={profile?.degree} />
              <ReadOnlyCard
                label="ভিজিটিং সময়"
                value={profile?.visiting_hours}
              />
              <ReadOnlyCard label="রেটিং" value={profile?.rating} />
            </div>
          </div>

          {/* RIGHT: read-only details (no inputs, no save, no password, no upload) */}
          <div className="lg:col-span-2 bg-[#CAD3D2]/85 rounded-3xl p-6 shadow ring-1 ring-black/10">
            <h3 className="text-xl font-bold text-[#0E5F85] mb-4">
              ব্যক্তিগত তথ্য
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ReadOnlyField label="পূর্ণ নাম" value={profile?.name} />
              <ReadOnlyField label="ফোন" value={profile?.phone} />
              <ReadOnlyField label="ইমেইল" value={profile?.email} />
              <ReadOnlyField label="বিশেষত্ব" value={profile?.specialization} />
              <ReadOnlyField label="ডিগ্রি" value={profile?.degree} />
              <ReadOnlyField
                label="নিবন্ধন নম্বর (BMDC)"
                value={profile?.registration_no}
              />
              <ReadOnlyField
                label="ভিজিটিং সময়"
                value={profile?.visiting_hours}
              />
              <ReadOnlyField
                label="কর্মরত হাসপাতাল"
                value={profile?.working_hospital_name}
              />
              <ReadOnlyField label="রেটিং" value={profile?.rating} />
              <ReadOnlyField label="মোট রিভিউ" value={profile?.rating_count} />
              <ReadOnlyField
                label="স্ট্যাটাস"
                value={profile?.active ? "সক্রিয়" : "নিষ্ক্রিয়"}
              />
              <ReadOnlyField
                label="চেম্বারের ঠিকানা"
                value={profile?.address}
              />
            </div>
          </div>
        </div>

        {/* Optional: activity/history placeholder */}
        <div className="mt-6 bg-[#CAD3D2]/85 rounded-3xl p-6 shadow ring-1 ring-black/10">
          <h4 className="text-lg font-bold text-[#0E5F85] mb-3">
            সাম্প্রতিক কার্যকলাপ
          </h4>
          <div className="text-sm text-[#2C4D5F]">
            — (API যুক্ত করলে এখানে দেখাবেন)
          </div>
        </div>
      </div>

      <footer className="bg-[#0B3D56] text-white text-center text-sm py-4 px-4">
        © ২০২৫ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত
        চিকিৎসকের পরামর্শ নিন।
      </footer>
    </div>
  );
}

function ReadOnlyCard({ label, value }) {
  return (
    <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
      <div className="text-xs text-[#2C4D5F]">{label}</div>
      <div className="font-medium">{value ? String(value) : "—"}</div>
    </div>
  );
}

function ReadOnlyField({ label, value }) {
  return (
    <div>
      <label className="block text-sm text-[#2C4D5F] mb-1">{label}</label>
      <div className="h-11 w-full rounded-xl px-4 flex items-center bg-white ring-1 ring-black/10">
        {value ? String(value) : "—"}
      </div>
    </div>
  );
}
