// src/PharmacyRegister.jsx
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useLoadScript, Autocomplete } from "@react-google-maps/api";

const API = import.meta.env.VITE_API_URL || ""; // e.g. "http://localhost:4000"
const LIBRARIES = ["places"]; // Keep static to avoid performance warnings

export default function PharmacyRegister() {
  const navigate = useNavigate();

  const { isLoaded } = useLoadScript({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: LIBRARIES,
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
    license_no: "",
    password: "",
    confirm_password: "",
  });

  // UI-only field to match mock
  const [extra, setExtra] = useState({ incharge_name: "" });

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

    if (!form.license_no.trim()) return setErr("লাইসেন্স নম্বর দিন");
    if (form.password.length < 6)
      return setErr("পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে");
    if (form.password !== form.confirm_password)
      return setErr("পাসওয়ার্ড মিলছে না");

    setLoading(true);
    try {
      const payload = {
        ...form,
        incharge_name: extra.incharge_name,
        google_place_id: placeData.google_place_id || null,
        formatted_address: placeData.formatted_address || null,
        latitude: placeData.latitude || null,
        longitude: placeData.longitude || null,
      };

      const res = await fetch(`${API}/api/pharmacist/register`, {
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
      navigate("/login", { replace: true });
    } catch (e) {
      setErr(e.message || "কিছু ভুল হয়েছে");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="h-screen w-screen flex justify-center items-center bg-cover bg-center relative"
      style={{ backgroundImage: "url('/image/PharmacyRG.jpg')" }}
    >
      <div className="absolute inset-0 backdrop-blur-sm"></div>

      <form
        onSubmit={onSubmit}
        className="bg-[#CAD3D2]/85 rounded-2xl shadow-[0_5px_10px_rgba(0,0,0,0.6)] p-8 w-180 text-center relative"
      >
        <h1 className="text-3xl font-bold text-[#155C7F] mb-5">
          আপনার ফার্মেসির তথ্য দিয়ে রেজিস্ট্রেশন করুন
        </h1>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
          {/* Left column */}
          <div className="space-y-3">
            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                ফার্মেসির নাম :
              </label>
              <input
                name="name"
                type="text"
                placeholder="ফার্মেসির নাম লিখুন"
                value={form.name}
                onChange={onChange}
                required
                maxLength={100}
                disabled={loading}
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
                placeholder="ফার্মেসির ইমেইল ঠিকানা লিখুন"
                value={form.email}
                onChange={onChange}
                required
                maxLength={190}
                disabled={loading}
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                লাইসেন্স নম্বর :
              </label>
              <input
                name="license_no"
                type="text"
                placeholder="ফার্মেসির লাইসেন্স নম্বর লিখুন"
                value={form.license_no}
                onChange={onChange}
                required
                maxLength={120}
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
                placeholder="পাসওয়ার্ড লিখুন"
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
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                ফার্মেসি ইনচার্জ (নাম) :
              </label>
              <input
                name="incharge_name"
                type="text"
                placeholder="ফার্মেসি ইনচার্জের নাম লিখুন"
                value={extra.incharge_name}
                onChange={onExtraChange}
                disabled={loading}
                className="w-full h-14 text-lg bg-[#F7F7F7] p-5 rounded-lg shadow-xl focus:outline-none focus:ring-2 focus:ring-[#1D3E56]"
              />
            </div>

            <div>
              <label className="block text-[#155C7F] font-semibold mb-1">
                ঠিকানা :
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
                    placeholder="ঠিকানা লিখুন"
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
