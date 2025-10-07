// src/PatientRegister.jsx
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";

const API = import.meta.env.VITE_API_URL || ""; // keep empty if same origin

export default function PatientRegister() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    gender: "",
    nid: "",
    dob: "",
    blood_group: "",
    password: "",
    confirm_password: "",
  });


  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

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

    if (!form.blood_group) return setErr("রক্তের গ্রুপ নির্বাচন করুন");
    if (form.password.length < 6)
      return setErr("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে");
    if (form.password !== form.confirm_password)
      return setErr("পাসওয়ার্ড মিলছে না");

    setLoading(true);
    try {
      // send ONLY 'form' to your backend (extra fields are visual-only)
      const regRes = await fetch(`${API}/api/patient/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const regData = await regRes.json();
      if (!regRes.ok) throw new Error(pickErrorMessage(regData));

      const loginRes = await fetch(`${API}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "patient",
          identifier: form.email,
          password: form.password,
        }),
      });
      const loginData = await loginRes.json();
      if (!loginRes.ok) throw new Error(pickErrorMessage(loginData));

      localStorage.setItem("auth", JSON.stringify(loginData));
      localStorage.setItem("token", loginData.token);

      navigate("/PatientDashboard", { replace: true });
    } catch (e) {
      setErr(e.message || "কিছু ভুল হয়েছে");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="h-screen w-screen flex justify-center items-center bg-cover bg-center relative"
      style={{ backgroundImage: "url('/image/patientRG.jpeg')" }}
    >
      <div className="absolute inset-0 backdrop-blur-xs"></div>

      <form
        onSubmit={onSubmit}
        className="bg-[#CAD3D2]/85 rounded-2xl shadow-[0_5px_10px_rgba(0,0,0,0.6)] p-9 h-170 w-180 text-center relative"
      >
        <h1 className="text-4xl font-bold text-[#155C7F] mb-5">
          সহজে নিজের একাউন্ট তৈরি করুন
        </h1>

        {/* Two-column layout matching the mock */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
          {/* Left column (exact order like image) */}
          <div className="space-y-3">
            {/* পূর্ণ নাম */}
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

            {/* ইমেইল */}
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

            {/* ডিভিশন */}
            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                জেন্ডার :
              </label>
              <select
                name="gender"
                value={form.gender}
                onChange={onChange}
                required
                className="w-full h-14 text-lg bg-[#F7F7F7] px-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              >
                <option value="">আপনার জেন্ডার নির্বাচন করুন</option>
                <option value="male">পুরুষ</option>
                <option value="female">মহিলা</option>
                <option value="other">অন্যান্য</option>
              </select>
            </div>

            {/* NID নাম্বার */}
            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                NID নাম্বার :
              </label>
              <input
                name="nid"
                type="text"
                placeholder="আপনার NID নাম্বার লিখুন"
                value={form.nid}
                onChange={onChange}
                required
                maxLength={25}
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            {/* পাসওয়ার্ড */}
            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                পাসওয়ার্ড :
              </label>
              <input
                name="password"
                type="password"
                placeholder="আপনার পাসওয়ার্ড লিখুন"
                value={form.password}
                onChange={onChange}
                required
                minLength={6}
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>
          </div>

          {/* Right column (exact order like image) */}
          <div className="space-y-3">
            {/* ফোন নম্বর */}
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
            {/* জন্ম তারিখ */}
            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                জন্ম তারিখ :
              </label>
              <input
                name="dob"
                type="date"
                value={form.dob}
                onChange={onChange}
                required
                placeholder="আপনার জন্ম তারিখ লিখুন"
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            {/* রক্তের গ্রুপ */}
            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                রক্তের গ্রুপ :
              </label>
              <select
                name="blood_group"
                value={form.blood_group}
                onChange={onChange}
                required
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

            {/* বর্তমান ঠিকানা */}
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

            {/* পুনরায় পাসওয়ার্ড দিন */}
            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                পুনরায় পাসওয়ার্ড দিন :
              </label>
              <input
                name="confirm_password"
                type="password"
                placeholder="আপনার পাসওয়ার্ড আবার লিখুন"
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
          className="mt-5 w-full h-17 text-2xl bg-[#155C7F] text-white py-3 rounded-lg font-semibold hover:bg-[#00214D] transition mb-2 disabled:opacity-60"
        >
          {loading ? "তৈরি হচ্ছে..." : "নতুন অ্যাকাউন্ট তৈরি করুন"}
        </button>

        {err && <p className="text-red-700 text-sm">{err}</p>}
      </form>
    </div>
  );
}
