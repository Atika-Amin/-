// src/DoctorRegister.jsx
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";

const API = import.meta.env.VITE_API_URL || ""; // e.g. "http://localhost:4000"

export default function DoctorRegister() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    degree: "",
    specialization: "",
    registration_no: "",
    password: "",
    confirm_password: "",
  });

  // UI-only extra to mirror the mock (NOT posted)
  const [extra, setExtra] = useState({ blood_group: "" });

  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  // ensure fresh session for a new registration
  useEffect(() => {
    try {
      localStorage.removeItem("auth");
      localStorage.removeItem("token");
      sessionStorage.removeItem("auth");
      sessionStorage.removeItem("token");
    } catch {}
  }, []);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((s) => ({ ...s, [name]: value }));
  };
  const onExtraChange = (e) => {
    const { name, value } = e.target;
    setExtra((s) => ({ ...s, [name]: value }));
  };

  const pickErrorMessage = (data) => {
    if (data?.error?.formErrors?.formIssue?.length) {
      return data.error.formErrors.formIssue[0];
    }
    if (data?.error?.fieldErrors) {
      const first = Object.values(data.error.fieldErrors)[0];
      if (Array.isArray(first) && first.length) return first[0];
    }
    return data?.error || "Registration failed";
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr("");

    if (!form.registration_no.trim()) return setErr("নিবন্ধন নম্বর (BMDC) দিন");
    if (form.password.length < 6)
      return setErr("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে");
    if (form.password !== form.confirm_password)
      return setErr("পাসওয়ার্ড মিলছে না");

    setLoading(true);
    try {
      // send ONLY expected fields to match your server validator
      // inside onSubmit -> payload
      const payload = {
        name: form.name,
        phone: form.phone,
        email: form.email,
        address: form.address,
        degree: form.degree,
        specialization: form.specialization,
        registration_no: form.registration_no,
        blood_group: extra.blood_group || undefined, // optional
        password: form.password,
        confirm_password: form.confirm_password, // ✅ add this line
      };

      const res = await fetch(`${API}/api/doctor/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const txt = await res.text();
      let data;
      try {
        data = JSON.parse(txt);
      } catch {
        data = { error: txt || "Server error" };
      }

      if (!res.ok) throw new Error(pickErrorMessage(data));

      navigate("/DoctorDashboard", { replace: true });
    } catch (e) {
      setErr(e.message || "কিছু ভুল হয়েছে");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="h-screen w-screen flex justify-center items-center bg-cover bg-center relative "
      style={{ backgroundImage: "url('/image/doctorRG.jpg')" }}
    >
      <div className="absolute inset-0 backdrop-blur-xs"></div>

      <form
        onSubmit={onSubmit}
        className="bg-[#CAD3D2]/70 rounded-2xl shadow-[0_5px_10px_rgba(0,0,0,0.6)] p-8 h-170 w-180 text-center relative"
      >
        <h1 className="text-4xl font-bold text-[#155C7F] mb-4">
          আপনার চিকিৎসক প্রোফাইল তৈরি করুন
        </h1>

        {/* two-column layout to match the image */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
          {/* Left column */}
          <div className="space-y-3">
            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                পূর্ণ নাম :
              </label>
              <input
                name="name"
                type="text"
                placeholder="আপনার পূর্ণ নাম লিখুন"
                value={form.name}
                onChange={onChange}
                required
                maxLength={100}
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                ইমেইল :
              </label>
              <input
                name="email"
                type="email"
                placeholder="আপনার ইমেইল ঠিকানা লিখুন"
                value={form.email}
                onChange={onChange}
                required
                maxLength={190}
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                ডিগ্রী :
              </label>
              <input
                name="degree"
                type="text"
                placeholder="আপনার পেশাগত ডিগ্রী লিখুন"
                value={form.degree}
                onChange={onChange}
                required
                maxLength={120}
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                BMDC নিবন্ধন নাম্বার :
              </label>
              <input
                name="registration_no"
                type="text"
                placeholder="আপনার BMDC নাম্বার লিখুন"
                value={form.registration_no}
                onChange={onChange}
                required
                maxLength={120}
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                পাসওয়ার্ড :
              </label>
              <input
                name="password"
                type="password"
                placeholder="আপনার পাসওয়ার্ড লিখুন"
                value={form.password}
                onChange={onChange}
                required
                minLength={6}
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>
          </div>

          {/* Right column */}
          <div className="space-y-3">
            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                ফোন নম্বর :
              </label>
              <input
                name="phone"
                type="tel"
                placeholder="আপনার ফোন নম্বর লিখুন"
                value={form.phone}
                onChange={onChange}
                required
                maxLength={20}
                pattern="[0-9+\-()\\s]{6,}"
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            {/* UI-only to mirror the mock; not posted */}
            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                রক্তের গ্রুপ :
              </label>
              <select
                name="blood_group"
                value={extra.blood_group}
                onChange={onExtraChange}
                className="w-full h-14 text-lg bg-[#F7F7F7] px-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              >
                <option value="">আপনার রক্তের গ্রুপ নির্বাচন করুন</option>
                <option value="A+">A+</option>
                <option value="A-">A-</option>
                <option value="B+">B+</option>
                <option value="B-">B-</option>
                <option value="AB+">AB+</option>
                <option value="AB-">AB-</option>
                <option value="O+">O+</option>
                <option value="O-">O-</option>
              </select>
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                বিশেষত্ব :
              </label>
              <input
                name="specialization"
                type="text"
                placeholder="আপনার বিশেষত্ব লিখুন"
                value={form.specialization}
                onChange={onChange}
                required
                maxLength={120}
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                বর্তমান ঠিকানা :
              </label>
              <input
                name="address"
                type="text"
                placeholder="আপনার বর্তমান ঠিকানা লিখুন"
                value={form.address}
                onChange={onChange}
                required
                maxLength={255}
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                পুনরায় পাসওয়ার্ড দিন :
              </label>
              <input
                name="confirm_password"
                type="password"
                placeholder="আপনার পাসওয়ার্ড পুনরায় লিখুন"
                value={form.confirm_password}
                onChange={onChange}
                required
                minLength={6}
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-5 w-full h-16 text-2xl bg-[#155C7F] text-white py-3 rounded-lg font-semibold hover:bg-[#00214D] transition mb-2 disabled:opacity-60"
        >
          {loading ? "তৈরি হচ্ছে..." : "নতুন অ্যাকাউন্ট তৈরি করুন"}
        </button>

        {err && <p className="text-red-700 text-sm">{err}</p>}
      </form>
    </div>
  );
}
