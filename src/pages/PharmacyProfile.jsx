// src/pages/PharmacyProfile.jsx
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

const API = import.meta.env.VITE_API_BASE || "";

export default function PharmacyProfile() {
  const navigate = useNavigate();
  const { id } = useParams();

  const auth =
    JSON.parse(localStorage.getItem("auth") || sessionStorage.getItem("auth") || "null") || null;
  const token = localStorage.getItem("token") || auth?.token || "";
  const PHARMACY_ID = useMemo(() => {
    if (id) return Number(id);
    if (auth?.user?.role === "pharmacist") {
      return auth?.user?.id || auth?.pharmacy_id || auth?.profile?.pharmacy_id || null;
    }
    return auth?.pharmacy_id || auth?.profile?.pharmacy_id || null;
  }, [id, auth]);

  useEffect(() => {
    if (!token || !PHARMACY_ID) navigate("/login", { replace: true });
  }, [token, PHARMACY_ID, navigate]);

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [okMsg, setOkMsg] = useState("");

  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    license_no: "",
    incharge_name: "",
    active: 1,
  });

  // password change
  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");

  // avatar
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");

  // ---- Load profile ----
  useEffect(() => {
    if (!PHARMACY_ID) return;
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    (async () => {
      try {
        const r = await fetch(`${API}/api/pharmacy/profile/${PHARMACY_ID}`, { headers });
        const j = await r.json();
        if (!j?.ok) throw new Error(j?.error || "লোড করা যায়নি");

        setProfile(j.data);
        setForm({
          name: j.data.name || "",
          phone: j.data.phone || "",
          email: j.data.email || "",
          address: j.data.address || "",
          license_no: j.data.license_no || "",
          incharge_name: j.data.incharge_name || "",
          active: j.data.active ? 1 : 0,
        });
      } catch (e) {
        setErr(e.message);
      } finally {
        setLoading(false);
      }
    })();

    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [PHARMACY_ID, token]);

  const onChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((s) => ({ ...s, [name]: type === "checkbox" ? (checked ? 1 : 0) : value }));
  };

  const authHeaders = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const saveInfo = async () => {
    setErr("");
    setOkMsg("");
    try {
      const r = await fetch(`${API}/api/pharmacy/profile/${PHARMACY_ID}`, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({
          name: form.name,
          phone: form.phone,
          email: form.email,
          address: form.address,
          license_no: form.license_no,
          incharge_name: form.incharge_name,
          active: form.active ? 1 : 0,
        }),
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
    if (!newPwd || newPwd.length < 6) return setErr("পাসওয়ার্ড কমপক্ষে ৬ অক্ষর হতে হবে");
    if (newPwd !== confirmPwd) return setErr("পাসওয়ার্ড মিলছে না");
    try {
      const r = await fetch(`${API}/api/pharmacy/profile/${PHARMACY_ID}/password`, {
        method: "PATCH",
        headers: authHeaders,
        body: JSON.stringify({ new_password: newPwd }),
      });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "পাসওয়ার্ড পরিবর্তন ব্যর্থ");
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
    if (!selectedFile) return setErr("प्रথমে ছবি নির্বাচন করুন");
    const fd = new FormData();
    fd.append("avatar", selectedFile);
    try {
      const r = await fetch(`${API}/api/pharmacy/profile/${PHARMACY_ID}/avatar`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: fd, // don't set Content-Type manually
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

  const avatarSrc = previewUrl || profile?.avatar_url || "/image/avatar-pharmacy.png";

  return (
    <div className="font-sans text-gray-800 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] text-white">
        <div className="mx-auto max-w-8xl px-6 md:px-10 lg:px-16 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <img src="/image/logo1.png" alt="স্বাস্থ্যসহায়" className="h-10 w-9" />
            <span className="font-bold text-3xl">স্বাস্থ্যসহায়</span>
          </div>
          <button
            onClick={() => navigate(-1)}
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg:white/20"
          >
            ← ফিরে যান
          </button>
        </div>
      </header>

      {/* Content */}
      <div className="mx-auto max-w-8xl px-6 md:px-10 lg:px-16 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* LEFT: avatar + summary */}
          <div className="bg-[#CAD3D2]/85 rounded-3xl p-6 shadow ring-1 ring-black/10">
            <div className="w-40 h-40 mx-auto rounded-full overflow-hidden ring-4 ring-white/60 bg-white">
              <img src={avatarSrc} alt="" className="w-full h-full object-cover" />
            </div>
            <div className="text-center mt-4">
              <div className="text-xl font-bold text-[#0E5F85]">
                {form.name || "ফার্মেসির নাম"}
              </div>
              <div className="text-sm text-[#2C4D5F]">Pharmacy</div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3">
              <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                <div className="text-xs text-[#2C4D5F]">ইমেইল</div>
                <div className="font-medium break-all">{form.email || "—"}</div>
              </div>
              <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                <div className="text-xs text-[#2C4D5F]">ফোন</div>
                <div className="font-medium">{form.phone || "—"}</div>
              </div>
              <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                <div className="text-xs text-[#2C4D5F]">লাইসেন্স নং</div>
                <div className="font-medium">{form.license_no || "—"}</div>
              </div>
              <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                <div className="text-xs text-[#2C4D5F]">ইনচার্জ (নাম)</div>
                <div className="font-medium">{form.incharge_name || "—"}</div>
              </div>
              <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                <div className="text-xs text-[#2C4D5F]">ঠিকানা</div>
                <div className="font-medium break-words">{form.address || "—"}</div>
              </div>
              <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                <div className="text-xs text-[#2C4D5F]">স্ট্যাটাস</div>
                <div className="font-medium">{form.active ? "সক্রিয়" : "নিষ্ক্রিয়"}</div>
              </div>
            </div>

            {/* Select vs Upload */}
            <div className="mt-4 flex flex-col sm:flex-row gap-3">
              <label className="flex-1 text-center px-3 py-2 rounded-xl bg-[#0B3D56] text-white hover:bg-[#082e41] cursor-pointer">
                ছবি নির্বাচন
                <input type="file" accept="image/*" className="hidden" onChange={onChooseFile} />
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

          {/* RIGHT: editable form */}
          <div className="lg:col-span-2 bg-[#CAD3D2]/85 rounded-3xl p-6 shadow ring-1 ring-black/10">
            <h3 className="text-xl font-bold text-[#0E5F85] mb-4">ফার্মেসির তথ্য</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">ফার্মেসির নাম</label>
                <input
                  name="name"
                  value={form.name}
                  onChange={onChange}
                  placeholder="ফার্মেসির নাম"
                  className="h-11 w-full rounded-xl px-4 ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">ফোন</label>
                <input
                  name="phone"
                  value={form.phone}
                  onChange={onChange}
                  placeholder="ফোন"
                  className="h-11 w-full rounded-xl px-4 ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">ইমেইল</label>
                <input
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={onChange}
                  placeholder="ইমেইল"
                  className="h-11 w-full rounded-xl px-4 ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">লাইসেন্স নং</label>
                <input
                  name="license_no"
                  value={form.license_no}
                  onChange={onChange}
                  placeholder="ড্রাগ লাইসেন্স নং"
                  className="h-11 w-full rounded-xl px-4 ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm text-[#2C4D5F] mb-1">ইনচার্জ (নাম)</label>
                <input
                  name="incharge_name"
                  value={form.incharge_name}
                  onChange={onChange}
                  placeholder="ইনচার্জ/মালিকের নাম"
                  className="h-11 w-full rounded-xl px-4 ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm text-[#2C4D5F] mb-1">ঠিকানা</label>
                <input
                  name="address"
                  value={form.address}
                  onChange={onChange}
                  placeholder="ঠিকানা"
                  className="h-11 w-full rounded-xl px-4 ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="active" checked={!!form.active} onChange={onChange} />
                <span>সক্রিয়</span>
              </label>
              <button
                onClick={saveInfo}
                className="ml-auto px-4 py-2 rounded-xl bg-[#0B3D56] text-white hover:bg-[#082e41]"
              >
                পরিবর্তন সংরক্ষণ
              </button>
            </div>

            {/* Password change */}
            <h3 className="text-xl font-bold text-[#0E5F85] mt-6 mb-3">পাসওয়ার্ড পরিবর্তন</h3>
            <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-4 items-center">
              <input
                type="password"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder="নতুন পাসওয়ার্ড"
                className="h-11 rounded-xl px-4 ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />
              <input
                type="password"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                placeholder="পাসওয়ার্ড পুনরায় লিখুন"
                className="h-11 rounded-xl px-4 ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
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

        {/* Optional activity */}
        <div className="mt-6 bg-[#CAD3D2]/85 rounded-3xl p-6 shadow ring-1 ring-black/10">
          <h4 className="text-lg font-bold text-[#0E5F85] mb-3">সাম্প্রতিক কার্যকলাপ</h4>
          <div className="text-sm text-[#2C4D5F]">— (API যুক্ত করলে এখানে দেখাবেন)</div>
        </div>
      </div>

      <footer className="bg-[#0B3D56] text-white text-center text-sm py-4 px-4">
        © ২০২৫ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত চিকিৎসকের পরামর্শ নিন।
      </footer>
    </div>
  );
}
