// src/pages/HospitalProfile.jsx
import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

const API = import.meta.env.VITE_API_BASE || "";

export default function HospitalProfile() {
  const navigate = useNavigate();
  const { id } = useParams();

  const auth =
    JSON.parse(
      localStorage.getItem("auth") || sessionStorage.getItem("auth") || "null"
    ) || null;

  const token = localStorage.getItem("token") || auth?.token || "";

  const HOSPITAL_ID = id
    ? Number(id)
    : auth?.user?.role === "hospital"
      ? auth.user.id
      : null;

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [editUnitModal, setEditUnitModal] = useState(false);
  const [editingUnit, setEditingUnit] = useState(null);


  const [profile, setProfile] = useState(null);
  const [units, setUnits] = useState([]);
  useEffect(() => {
    if (!HOSPITAL_ID) return;

    const headers = token
      ? { Authorization: `Bearer ${token}` }
      : {};

    async function loadUnits() {
      try {
        const r = await fetch(
          `${API}/api/hospital/units?hospital_id=${HOSPITAL_ID}`,
          { headers }
        );

        const j = await r.json();

        if (j.ok) {
          setUnits(j.data || []);
        }
      } catch (e) {
        console.log("Failed to load units", e);
      }
    }

    loadUnits();
  }, [HOSPITAL_ID, token]);

  const [unitForm, setUnitForm] = useState({
    name: "",
    code: "",
    total_beds: "",
  });
  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    hospital_type: "",
    bed_number: "",
    active: 1,
  });

  const [newPwd, setNewPwd] = useState("");
  const [confirmPwd, setConfirmPwd] = useState("");

  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [unitPage, setUnitPage] = useState(0);


  useEffect(() => {
    if (!token || !HOSPITAL_ID) {
      navigate("/login", { replace: true });
    }
  }, [token, HOSPITAL_ID, navigate]);

  useEffect(() => {
    if (!HOSPITAL_ID) return;

    const ac = new AbortController();
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    (async () => {
      setLoading(true);
      setErr("");

      try {
        const r = await fetch(`${API}/api/hospital/profile/${HOSPITAL_ID}`, {
          headers,
          signal: ac.signal,
        });

        const j = await r.json();

        if (!j.ok) throw new Error(j.error || "লোড করা যায়নি");

        setProfile(j.data);

        setForm({
          name: j.data.name || "",
          phone: j.data.phone || "",
          email: j.data.email || "",
          address: j.data.address || "",
          hospital_type: j.data.hospital_type || "",
          bed_number:
            j.data.bed_number === null || j.data.bed_number === undefined
              ? ""
              : j.data.bed_number,
          active: j.data.active ? 1 : 0,
        });
      } catch (e) {
        if (e.name !== "AbortError") setErr(e.message);
      } finally {
        setLoading(false);
      }
    })();

    return () => {
      ac.abort();
    };
  }, [HOSPITAL_ID, token]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);



  const [activities, setActivities] = useState([]);
  useEffect(() => {
    if (!HOSPITAL_ID) return;

    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    async function loadActivities() {
      try {
        const r = await fetch(`${API}/api/hospital/profile/${HOSPITAL_ID}/activities`, {
          headers,
        });

        const j = await r.json();

        if (j.ok) {
          setActivities(j.data || []);
        }
      } catch (e) {
        console.log("Activity load failed:", e);
      }
    }

    loadActivities();
  }, [HOSPITAL_ID, token]);

  const onChange = (e) => {
    const { name, value, type, checked } = e.target;

    setForm((s) => ({
      ...s,
      [name]: type === "checkbox" ? (checked ? 1 : 0) : value,
    }));
  };
  const handleAddUnit = async () => {
    if (!unitForm.name.trim()) {
      alert("ইউনিট নাম দিন");
      return;
    }

    try {
      const isEdit = !!unitForm.id;

      const res = await fetch(
        isEdit
          ? `${API}/api/hospital/units/${unitForm.id}`
          : `${API}/api/hospital/units`,
        {
          method: isEdit ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token
              ? { Authorization: `Bearer ${token}` }
              : {}),
          },
          body: JSON.stringify({
            hospital_id: HOSPITAL_ID,
            name: unitForm.name,
            code: unitForm.code,
            total_beds: Number(unitForm.total_beds || 0),
          }),
        }
      );

      const data = await res.json();

      if (!data.ok) {
        alert(data.error || "ইউনিট সংরক্ষণ করা যায়নি");
        return;
      }

      if (isEdit) {
        setUnits((prev) =>
          prev.map((u) =>
            u.id === unitForm.id
              ? {
                ...u,
                name: unitForm.name,
                code: unitForm.code,
                total_beds: unitForm.total_beds,
              }
              : u
          )
        );
      } else {
        setUnits((prev) => [
          ...prev,
          {
            id: data.id,
            name: unitForm.name,
            code: unitForm.code,
            total_beds: unitForm.total_beds,
          },
        ]);
      }

      setUnitForm({
        id: null,
        name: "",
        code: "",
        total_beds: "",
      });
    } catch (e) {
      console.error(e);
      alert("Server error");
    }
  };

  const handleEditUnit = (unit) => {
    setUnitForm({
      id: unit.id,
      name: unit.name || "",
      code: unit.code || "",
      total_beds: unit.total_beds || "",
    });
  };

  const handleDeleteUnit = async (id) => {
    if (!confirm("এই ইউনিটটি রিমুভ করতে চান?")) return;

    try {
      const res = await fetch(`${API}/api/hospital/units/${id}`, {
        method: "DELETE",
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      });

      const data = await res.json();

      if (!data.ok) {
        alert(data.error || "ইউনিট রিমুভ করা যায়নি");
        return;
      }

      setUnits((prev) => prev.filter((u) => u.id !== id));
    } catch (e) {
      console.error(e);
      alert("Server error");
    }
  };

  const authHeaders = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const saveInfo = async () => {
    setErr("");
    setOkMsg("");

    try {
      const r = await fetch(`${API}/api/hospital/profile/${HOSPITAL_ID}`, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({
          ...form,
          bed_number:
            form.bed_number === "" || Number.isNaN(Number(form.bed_number))
              ? null
              : Number(form.bed_number),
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

    if (!newPwd || newPwd.length < 6) {
      setErr("পাসওয়ার্ড কমপক্ষে ৬ অক্ষর হতে হবে");
      return;
    }

    if (newPwd !== confirmPwd) {
      setErr("পাসওয়ার্ড মিলছে না");
      return;
    }

    try {
      const r = await fetch(
        `${API}/api/hospital/profile/${HOSPITAL_ID}/password`,
        {
          method: "PATCH",
          headers: authHeaders,
          body: JSON.stringify({ new_password: newPwd }),
        }
      );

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

    if (!selectedFile) {
      setErr("প্রথমে ছবি নির্বাচন করুন");
      return;
    }

    const fd = new FormData();
    fd.append("avatar", selectedFile);

    try {
      const r = await fetch(
        `${API}/api/hospital/profile/${HOSPITAL_ID}/avatar`,
        {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: fd,
        }
      );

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
    previewUrl || profile?.avatar_url || "/image/avatar-hospital.png";

  const openEditUnit = (unit) => {
    setEditingUnit({
      ...unit,
      total_beds: unit.total_beds || "",
    });

    setEditUnitModal(true);
  };

  const updateUnit = async (e) => {
    e.preventDefault();

    try {
      const r = await fetch(
        `${API}/api/hospital/units/${editingUnit.id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: editingUnit.name,
            code: editingUnit.code,
            total_beds: Number(editingUnit.total_beds || 0),
          }),
        }
      );

      const j = await r.json();

      if (!j?.ok) {
        alert(j?.error || "ইউনিট আপডেট করা যায়নি");
        return;
      }

      setUnits((prev) =>
        prev.map((u) =>
          u.id === editingUnit.id ? editingUnit : u
        )
      );

      setEditUnitModal(false);
    } catch {
      alert("ইউনিট আপডেট করা যায়নি");
    }
  };

  const UNITS_PER_PAGE = 3;

  const visibleUnits = units.slice(
    unitPage * UNITS_PER_PAGE,
    unitPage * UNITS_PER_PAGE + UNITS_PER_PAGE
  );

  const totalUnitPages = Math.ceil(units.length / UNITS_PER_PAGE);

  const prevUnitPage = () => {
    setUnitPage((p) => Math.max(0, p - 1));
  };

  const nextUnitPage = () => {
    setUnitPage((p) => Math.min(totalUnitPages - 1, p + 1));
  };

  return (
    <div className="text-gray-800 font-size: 20px bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] min-h-screen">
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
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 font-size: 17px"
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
                {form.name || "হাসপাতালের নাম"}
              </div>
              <div className="text-sm text-[#2C4D5F]">Hospital</div>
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
                <div className="text-xs text-[#2C4D5F]">ধরণ</div>
                <div className="font-medium">{form.hospital_type || "—"}</div>
              </div>

              <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                <div className="text-xs text-[#2C4D5F]">বেড সংখ্যা</div>
                <div className="font-medium">{form.bed_number || "—"}</div>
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
              হাসপাতালের তথ্য
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">
                  হাসপাতালের নাম
                </label>
                <input
                  name="name"
                  value={form.name}
                  onChange={onChange}
                  placeholder="হাসপাতালের নাম"
                  className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">
                  ফোন
                </label>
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
                  ধরণ
                </label>
                <select
                  name="hospital_type"
                  value={form.hospital_type}
                  onChange={onChange}
                  className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                >
                  <option value="">ধরণ নির্বাচন করুন</option>
                  <option value="Private">Private</option>
                  <option value="Govt">Govt</option>
                  <option value="Clinic">Clinic</option>
                </select>
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">
                  বেড সংখ্যা
                </label>

                <input
                  name="bed_number"
                  value={form.bed_number}
                  onChange={onChange}
                  placeholder="বেড সংখ্যা"
                  inputMode="numeric"
                  className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#2C4D5F] mb-1">
                  ঠিকানা
                </label>

                <input
                  name="address"
                  value={form.address}
                  onChange={onChange}
                  placeholder="ঠিকানা"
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
                className="ml-auto px-4 py-2 rounded-xl bg-[#0B3D56] text-white hover:bg-[#082e41] font-size: 17px"
              >
                পরিবর্তন সংরক্ষণ
              </button>
            </div>

            <h3 className="text-xl font-bold text-[#0E5F85] mt-6 mb-3 font-size: 17px">
              পাসওয়ার্ড পরিবর্তন
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-4 items-center ">
              <input
                type="password"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                placeholder="নতুন পাসওয়ার্ড"
                className="h-11 rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85] "
              />

              <input
                type="password"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                placeholder="পাসওয়ার্ড পুনরায় লিখুন"
                className="h-11 rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85] font-size: 17px"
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

        <div className="mt-6 grid grid-cols-1 gap-6 ">
          <div className="bg-[#CAD3D2]/85 rounded-3xl p-6 shadow ring-1 ring-black/10 w-full">
            <h4 className="text-2x1 font-bold text-[#0E5F85] mb-4 ">
              বিশেষ ইউনিটসমূহ
            </h4>



            {/* Units List */}
            {units.length === 0 ? (
              <div className="text-sm text-[#2C4D5F]">
                এখনো কোনো বিশেষ ইউনিট যোগ করা হয়নি
              </div>
            ) : (

              <div className="relative px-8">
                {unitPage > 0 && (
                  <button
                    type="button"
                    onClick={prevUnitPage}
                    className="absolute left-0 top-1/2 -translate-y-1/2 text-[#0E5F85] hover:text-[#0B4F6C] text-7xl font-bold z-10 transition"
                  >
                    ‹
                  </button>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {visibleUnits.map((unit) => (
                    <div
                      key={unit.id}
                      className="bg-white rounded-2xl p-5 ring-1 ring-black/10 shadow-sm hover:shadow-md transition min-h-[170px] flex flex-col justify-between"
                    >
                      <div>
                        <div className="text-2x1 font-bold text-[#0E5F85]">
                          {unit.name}
                        </div>

                        <div className="text-sm text-[#5B7280] mt-2">
                          ইউনিট কোড:{" "}
                          <span className="font-semibold text-[#234]">
                            {unit.code || "—"}
                          </span>
                        </div>

                        <div className="text-sm text-[#5B7280] mt-1">
                          মোট বেড:{" "}
                          <span className="font-semibold text-[#234]">
                            {unit.total_beds ?? "—"}
                          </span>
                        </div>
                      </div>

                      <div className="mt-5 flex items-center justify-between">
                        <span className="inline-block px-3 py-1 rounded-full bg-[#E7F4FA] text-[#0E5F85] text-sm font-semibold">
                          সক্রিয় ইউনিট
                        </span>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => openEditUnit(unit)}
                            className="px-3 py-1 rounded-lg bg-[#0E5F85] text-white text-sm hover:bg-[#0C5071]"
                          >
                            এডিট
                          </button>

                          <button
                            onClick={() => handleDeleteUnit(unit.id)}
                            className="px-3 py-1 rounded-lg bg-red-600 text-white text-sm hover:bg-red-700"
                          >
                            রিমুভ
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {unitPage < totalUnitPages - 1 && (
                  <button
                    type="button"
                    onClick={nextUnitPage}
                    className="absolute right-0 top-1/2 -translate-y-1/2 text-[#0E5F85] hover:text-[#0B4F6C] text-7xl font-bold z-10 transition"
                  >
                    ›
                  </button>
                )}
              </div>

            )}
          </div>

          {/* <div className="bg-[#CAD3D2]/85 rounded-3xl p-6 shadow ring-1 ring-black/10">
            <h4 className="text-lg font-bold text-[#0E5F85] mb-3">
              সাম্প্রতিক কার্যকলাপ
            </h4>

            <div className="text-sm text-[#2C4D5F]">
              — (এখনো কোনো সাম্প্রতিক কার্যকলাপ নেই)
            </div>
          </div> */}
        </div>
      </div>

       <footer className="bg-[#0E5F85] text-white text-center text-sm py-4 px-4">
        © ২০২৫ স্বাস্থ্যসহায় | সব তথ্য কেবল সহায়ক হিসেবে প্রদান করা হয়। সঠিক
        চিকিৎসার জন্য সর্বদা নিবন্ধিত চিকিৎসকের পরামর্শ নিন।
      </footer>

      {editUnitModal && editingUnit && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => setEditUnitModal(false)}
        >
          <div
            className="bg-[#E6EAEE] rounded-3xl p-6 w-full max-w-xl shadow-2xl border border-[#C7D7E2]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-xl font-bold text-[#0B3D56]">
                ইউনিট এডিট
              </h3>

              <button
                onClick={() => setEditUnitModal(false)}
                className="text-[#0E5F85] font-bold hover:text-red-600"
              >
                ✕
              </button>
            </div>

            <form onSubmit={updateUnit} className="space-y-4">
              <input
                value={editingUnit.name}
                onChange={(e) =>
                  setEditingUnit({
                    ...editingUnit,
                    name: e.target.value,
                  })
                }
                placeholder="ইউনিট নাম"
                className="w-full rounded-xl border px-4 py-3 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <input
                value={editingUnit.code}
                onChange={(e) =>
                  setEditingUnit({
                    ...editingUnit,
                    code: e.target.value,
                  })
                }
                placeholder="ইউনিট কোড"
                className="w-full rounded-xl border px-4 py-3 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <input
                type="number"
                value={editingUnit.total_beds}
                onChange={(e) =>
                  setEditingUnit({
                    ...editingUnit,
                    total_beds: e.target.value,
                  })
                }
                placeholder="মোট বেড"
                className="w-full rounded-xl border px-4 py-3 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <button
                type="submit"
                className="w-full rounded-xl bg-[#0E5F85] text-white font-bold py-3 hover:bg-[#0C5071]"
              >
                পরিবর্তন সংরক্ষণ
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}