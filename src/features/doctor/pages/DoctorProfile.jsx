// src/pages/DoctorProfile.jsx
import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

const API = import.meta.env.VITE_API_BASE || "";

export default function DoctorProfile() {
  const navigate = useNavigate();
  const { id } = useParams();

  const auth =
    JSON.parse(
      localStorage.getItem("auth") || sessionStorage.getItem("auth") || "null",
    ) || null;

  const token = localStorage.getItem("token") || auth?.token || "";
  const DOCTOR_ID = id ? Number(id) : auth?.user?.doctor_id || auth?.doctor_id;

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [okMsg, setOkMsg] = useState("");

  const [profile, setProfile] = useState(null);
  const [activities, setActivities] = useState([]);

  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    degree: "",
    specialization: "",
    registration_no: "",
    visiting_hours: "",
    working_hospital_name: "",
    active: 1,
  });

  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");

  useEffect(() => {
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    async function loadProfile() {
      try {
        const r = await fetch(`${API}/api/doctor/profile/${DOCTOR_ID}`, {
          headers,
        });

        const j = await r.json();

        if (!j.ok) throw new Error(j.error || "লোড করা যায়নি");

        setProfile(j.data);

        setForm({
          name: j.data.name || "",
          phone: j.data.phone || "",
          email: j.data.email || "",
          address: j.data.address || "",
          degree: j.data.degree || "",
          specialization: j.data.specialization || "",
          registration_no: j.data.registration_no || "",
          visiting_hours: j.data.visiting_hours || "",
          working_hospital_name: j.data.working_hospital_name || "",
          active: j.data.active ? 1 : 0,
        });
      } catch (e) {
        setErr(e.message);
      } finally {
        setLoading(false);
      }
    }

    loadProfile();


    async function loadActivities() {
  try {
    const r = await fetch(`${API}/api/doctor/activities/${DOCTOR_ID}`, {
      headers,
    });

    const j = await r.json();

    if (j?.ok) {
      setActivities(j.data || []);
    }
  } catch (e) {
    console.log("Doctor activity load failed:", e);
  }
}

loadActivities();

    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [DOCTOR_ID, token]);

  const onChange = (e) => {
    const { name, value, type, checked } = e.target;

    setForm((s) => ({
      ...s,
      [name]: type === "checkbox" ? (checked ? 1 : 0) : value,
    }));
  };

 

  const authHeaders = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const saveInfo = async () => {
    setErr("");
    setOkMsg("");

    try {
      const r = await fetch(`${API}/api/doctor/profile/${DOCTOR_ID}`, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify(form),
      });

      const j = await r.json();

      if (!j.ok) throw new Error(j.error || "আপডেট ব্যর্থ");

      setOkMsg("তথ্য সফলভাবে সংরক্ষিত হয়েছে");
    } catch (e) {
      setErr(e.message);
    }
  };

  const changePwd = async () => {
    setErr("");
    setOkMsg("");

    if (!newPwd || newPwd.length < 6) {
      setErr("পাসওয়ার্ড কমপক্ষে ৬ অক্ষর হতে হবে");
      return;
    }

    if (newPwd !== confirmPwd) {
      setErr("পাসওয়ার্ড মিলছে না");
      return;
    }

    const url = `${API}/api/doctor/profile/${DOCTOR_ID}/password`;

    async function parseJsonOrThrow(r) {
      const ct = r.headers.get("content-type") || "";

      if (!ct.includes("application/json")) {
        const text = await r.text().catch(() => "");
        throw new Error(
          `HTTP ${r.status} ${r.statusText} — ${text.slice(0, 200) || "non-JSON response"
          }`,
        );
      }

      const j = await r.json();

      if (!r.ok || j?.ok === false) {
        throw new Error(j?.error || `HTTP ${r.status} ${r.statusText}`);
      }

      return j;
    }

    try {
      let r = await fetch(url, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ new_password: newPwd }),
      });

      if (r.status === 404 || r.status === 405) {
        r = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ new_password: newPwd }),
        });
      }

      await parseJsonOrThrow(r);

      setNewPwd("");
      setConfirmPwd("");
      setOkMsg("পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে");
    } catch (e) {
      setErr(e.message);
    }
  };

  const onChooseFile = (e) => {
    const f = e.target.files?.[0];

    if (!f) return;

    setErr("");
    setOkMsg("");
    setSelectedFile(f);

    const url = URL.createObjectURL(f);

    if (previewUrl) URL.revokeObjectURL(previewUrl);

    setPreviewUrl(url);
  };

  const uploadAvatar = async () => {
    setErr("");
    setOkMsg("");

    if (!selectedFile) {
      setErr("প্রথমে ছবি নির্বাচন করুন");
      return;
    }

    const fd = new FormData();
    fd.append("avatar", selectedFile);

    try {
      const r = await fetch(`${API}/api/doctor/profile/${DOCTOR_ID}/avatar`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: fd,
      });

      const j = await r.json();

      if (!j.ok) throw new Error(j.error || "আপলোড ব্যর্থ");

      setProfile((p) => ({ ...p, avatar_url: j.avatar_url }));
      setSelectedFile(null);

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl("");
      }

      setOkMsg("প্রোফাইল ছবি আপলোড হয়েছে");
    } catch (e) {
      setErr(e.message);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] flex items-center justify-center text-white">
        লোড হচ্ছে…
      </div>
    );
  }

  const avatarSrc =
    previewUrl || profile?.avatar_url || "/image/placeholder-doctor.png";

  return (
    <div className="font-sans text-gray-800 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] min-h-screen">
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

      <div className="mx-auto max-w-8xl px-6 md:px-10 lg:px-16 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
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
                {form.name || "নাম"}
              </div>
              <div className="text-sm text-[#2C4D5F]">Doctor</div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3">
              <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                <div className="text-xs text-[#2C4D5F]">ইমেইল</div>
                <div className="font-medium">{form.email || "—"}</div>
              </div>

              <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                <div className="text-xs text-[#2C4D5F]">ফোন</div>
                <div className="font-medium">{form.phone || "—"}</div>
              </div>

              <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                <div className="text-xs text-[#2C4D5F]">বিশেষত্ব</div>
                <div className="font-medium">{form.specialization || "—"}</div>
              </div>

              <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                <div className="text-xs text-[#2C4D5F]">কর্মরত হাসপাতাল</div>
                <div className="font-medium">
                  {form.working_hospital_name || "—"}
                </div>
              </div>

              <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                <div className="text-xs text-[#2C4D5F]">স্ট্যাটাস</div>
                <div className="font-medium">
                  {form.active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row gap-3">
              <label className="flex-1 text-center px-3 py-2 rounded-xl bg-[#0B3D56] text-white hover:bg-[#082e41] cursor-pointer">
                ছবি নির্বাচন
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={onChooseFile}
                />
              </label>

              <button
                className="flex-1 text-center px-3 py-2 rounded-xl bg-[#1E7AF2] text-white hover:bg-[#1667cf] disabled:opacity-50 disabled:cursor-not-allowed"
                onClick={uploadAvatar}
                disabled={!selectedFile}
              >
                ছবি আপলোড
              </button>
            </div>

            {selectedFile && (
              <div className="mt-2 text-center text-xs text-[#2C4D5F]">
                নির্বাচিত: {selectedFile.name}
              </div>
            )}
          </div>

          <div className="lg:col-span-2 bg-[#CAD3D2]/85 rounded-3xl p-6 shadow ring-1 ring-black/10">
            <h3 className="text-xl font-bold text-[#0E5F85] mb-4">
              ব্যক্তিগত তথ্য
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">
                  পূর্ণ নাম
                </label>
                <input
                  name="name"
                  value={form.name}
                  onChange={onChange}
                  placeholder="পূর্ণ নাম"
                  className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">ফোন</label>
                <input
                  name="phone"
                  value={form.phone}
                  onChange={onChange}
                  placeholder="ফোন"
                  className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">
                  ইমেইল
                </label>
                <input
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={onChange}
                  placeholder="ইমেইল"
                  className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">
                  বিশেষত্ব
                </label>
                <input
                  name="specialization"
                  value={form.specialization}
                  onChange={onChange}
                  placeholder="বিশেষত্ব"
                  className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">
                  ডিগ্রি
                </label>
                <input
                  name="degree"
                  value={form.degree}
                  onChange={onChange}
                  placeholder="ডিগ্রি"
                  className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">
                  নিবন্ধন নম্বর (BMDC)
                </label>
                <input
                  name="registration_no"
                  value={form.registration_no}
                  onChange={onChange}
                  placeholder="নিবন্ধন নম্বর (BMDC)"
                  className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">
                  ভিজিটিং সময়
                </label>
                <input
                  name="visiting_hours"
                  value={form.visiting_hours}
                  onChange={onChange}
                  placeholder="যেমন: সোম-বুধ ৫–৯PM"
                  className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">
                  কর্মরত হাসপাতালের নাম
                </label>
                <input
                  name="working_hospital_name"
                  value={form.working_hospital_name}
                  onChange={onChange}
                  placeholder="যেমন: Square Hospital"
                  className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm text-[#2C4D5F] mb-1">
                  চেম্বারের ঠিকানা
                </label>
                <input
                  name="address"
                  value={form.address}
                  onChange={onChange}
                  placeholder="চেম্বারের ঠিকানা"
                  className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  name="active"
                  checked={!!form.active}
                  onChange={onChange}
                />
                <span>সক্রিয়</span>
              </label>

              <button
                onClick={saveInfo}
                className="ml-auto px-4 py-2 rounded-xl bg-[#0B3D56] text-white hover:bg-[#082e41]"
              >
                পরিবর্তন সংরক্ষণ
              </button>
            </div>

            <h3 className="text-xl font-bold text-[#0E5F85] mt-6 mb-3">
              পাসওয়ার্ড পরিবর্তন
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-4 items-center">
              <input
                type="password"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder="নতুন পাসওয়ার্ড"
                className="h-11 rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <input
                type="password"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                placeholder="পাসওয়ার্ড পুনরায় লিখুন"
                className="h-11 rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <button
                onClick={changePwd}
                className="px-4 py-2 rounded-xl bg-[#E0312D] text-white hover:bg-[#c02825]"
              >
                পাসওয়ার্ড পরিবর্তন
              </button>
            </div>

            {err && <p className="mt-3 text-red-700 text-sm">{err}</p>}
            {okMsg && <p className="mt-3 text-green-700 text-sm">{okMsg}</p>}
          </div>
        </div>

        <div className="mt-6 bg-[#CAD3D2]/85 rounded-3xl p-6 shadow ring-1 ring-black/10">
          <h4 className="text-lg font-bold text-[#0E5F85] mb-3">
            সাম্প্রতিক কার্যকলাপ
          </h4>
          <div className="space-y-3">
            {activities.length === 0 ? (
              <div className="text-sm text-[#2C4D5F]">
                — এখনো কোনো সাম্প্রতিক কার্যকলাপ নেই
              </div>
            ) : (
              activities.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl bg-white/80 border border-[#C7D7E2] px-4 py-3"
                >
                  <div className="font-semibold text-[#0B3D56]">
                    {a.title}
                  </div>

                  <div className="text-xs text-[#607584] mt-1">
                    {a.created_at?.slice?.(0, 16)?.replace("T", " ") || ""}
                  </div>
                </div>
              ))
            )}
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
