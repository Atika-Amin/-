// src/HospitalRegister.jsx
import React, { useState, useEffect } from "react";

import { useLoadScript, Autocomplete } from "@react-google-maps/api";
import { useNavigate } from "react-router-dom";


export default function HospitalRegister() {
  const navigate = useNavigate();

  const { isLoaded } = useLoadScript({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: ["places"],
  });

  const [autocomplete, setAutocomplete] = useState(null);

  const [placeData, setPlaceData] = useState({
    google_place_id: "",
    formatted_address: "",
    latitude: "",
    longitude: "",
  });

  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    hospital_type: "",
    password: "",
    confirm_password: "",
  });

  // UI-only to mirror the mock (NOT posted)
  const [extra, setExtra] = useState({ registration_no: "" });

  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  // ensure fresh session (avoid “previous user” problems)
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
    if (data?.error?.formErrors?.formIssue?.length)
      return data.error.formErrors.formIssue[0];
    if (data?.error?.fieldErrors) {
      const first = Object.values(data.error.fieldErrors)[0];
      if (Array.isArray(first) && first.length) return first[0];
    }
    return data?.error || "Registration failed";
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr("");

    // quick validations
    if (!form.hospital_type) return setErr("হাসপাতালের ধরণ নির্বাচন করুন");
    if (form.password.length < 6)
      return setErr("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে");
    if (form.password !== form.confirm_password)
      return setErr("পাসওয়ার্ড মিলছে না");

    setLoading(true);
    try {
      // send only the fields your server expects
      const payload = {
        name: form.name,
        phone: form.phone,
        email: form.email,
        address: form.address,
        hospital_type: form.hospital_type,

        google_place_id: placeData.google_place_id,
        formatted_address: placeData.formatted_address,
        latitude: placeData.latitude,
        longitude: placeData.longitude,

        registration_no: extra.registration_no || undefined,
        password: form.password,
        confirm_password: form.confirm_password,
      };

      const res = await fetch(`/api/hospital/register`, {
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
      // ✅ go to login (no token returned from /hospital/register)
      navigate("/login", { replace: true });
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="h-screen w-screen flex justify-center items-center bg-cover bg-center relative "
      style={{ backgroundImage: "url('/image/hospitalRG.webp')" }}
    >
      <div className="absolute inset-0 backdrop-blur-xs"></div>

      <form
        onSubmit={onSubmit}
        className="bg-[#CAD3D2]/70 rounded-2xl shadow-[0_5px_10px_rgba(0,0,0,0.6)] p-8 h-146 w-180 text-center relative"
      >
        <h1 className="text-4xl font-bold text-[#155C7F] mb-5">
          হাসপাতালের তথ্য দিয়ে একাউন্ট খুলুন
        </h1>

        {/* two-column layout to match the mock */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
          {/* Left column */}
          <div className="space-y-3">
            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                হাসপাতালের নাম :
              </label>
              <input
                name="name"
                type="text"
                placeholder="হাসপাতালের নাম লিখুন"
                value={form.name}
                onChange={onChange}
                required
                maxLength={150}
                disabled={loading}
                autoComplete="organization"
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
                placeholder="হাসপাতালের ইমেইল ঠিকানা লিখুন"
                value={form.email}
                onChange={onChange}
                required
                maxLength={190}
                disabled={loading}
                autoComplete="email"
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            {/* UI-only for visual parity */}
            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                নিবন্ধন নাম্বার :
              </label>
              <input
                name="registration_no"
                type="text"
                placeholder="হাসপাতালের নিবন্ধন নাম্বার লিখুন"
                value={extra.registration_no}
                onChange={onExtraChange}
                disabled={loading}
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
                placeholder="হাসপাতালের পাসওয়ার্ড লিখুন"
                value={form.password}
                onChange={onChange}
                required
                minLength={6}
                disabled={loading}
                autoComplete="new-password"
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
                placeholder="ফোন নম্বর লিখুন"
                value={form.phone}
                onChange={onChange}
                required
                maxLength={20}
                disabled={loading}
                autoComplete="tel"
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                ধরন :
              </label>
              <select
                name="hospital_type"
                value={form.hospital_type}
                onChange={onChange}
                required
                disabled={loading}
                className="w-full h-14 text-lg bg-[#F7F7F7] px-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              >
                <option value="">হাসপাতালের ধরণ নির্বাচন করুন</option>
                <option value="Private">Private</option>
                <option value="Govt">Govt</option>
                <option value="Clinic">Clinic</option>
              </select>
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                বর্তমান ঠিকানা :
              </label>

              {isLoaded ? (
                <Autocomplete
                  onLoad={(auto) => setAutocomplete(auto)}
                  onPlaceChanged={() => {
                    const place = autocomplete?.getPlace();

                    if (!place?.geometry?.location) return;

                    const lat = place.geometry.location.lat();
                    const lng = place.geometry.location.lng();

                    setForm((s) => ({
                      ...s,
                      address: place.formatted_address || place.name || "",
                    }));

                    setPlaceData({
                      google_place_id: place.place_id || "",
                      formatted_address: place.formatted_address || "",
                      latitude: lat,
                      longitude: lng,
                    });
                  }}
                >
                  <input
                    name="address"
                    type="text"
                    placeholder="হাসপাতালের নাম বা ঠিকানা লিখুন"
                    value={form.address}
                    onChange={onChange}
                    required
                    disabled={loading}
                    autoComplete="street-address"
                    className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
                  />
                </Autocomplete>
              ) : (
                <input
                  name="address"
                  type="text"
                  placeholder="Loading Google Maps..."
                  disabled
                  className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl"
                />
              )}
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                পুনরায় পাসওয়ার্ড দিন :
              </label>
              <input
                name="confirm_password"
                type="password"
                placeholder="পাসওয়ার্ড পুনরায় লিখুন"
                value={form.confirm_password}
                onChange={onChange}
                required
                minLength={6}
                disabled={loading}
                autoComplete="new-password"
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
