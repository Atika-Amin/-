import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

const API = import.meta.env.VITE_API_BASE || "";

export default function HospitalAmbulances() {
  const navigate = useNavigate();

  const auth =
    JSON.parse(
      localStorage.getItem("auth") || sessionStorage.getItem("auth") || "null"
    ) || null;

  const token = localStorage.getItem("token") || auth?.token || "";

  const HOSPITAL_ID =
    auth?.user?.role === "hospital"
      ? auth?.user?.id || auth?.hospital_id || auth?.profile?.hospital_id || null
      : auth?.hospital_id || auth?.profile?.hospital_id || null;

  const [form, setForm] = useState({
    vehicle_no: "",
    tracking_number: "",
    operator_name: "",
    operator_phone: "",
    operator_license_no: "",
    operator_photo: null,
  });

  const goBack = () => {
    navigate(-1);
  };

  const handleChange = (e) => {
    setForm({
      ...form,
      [e.target.name]: e.target.value,
    });
  };

  const handlePhotoChange = (e) => {
    setForm({
      ...form,
      operator_photo: e.target.files[0],
    });
  };

  const handleSaveAmbulance = async () => {
    if (!HOSPITAL_ID) {
      alert("Hospital ID পাওয়া যায়নি। আবার লগইন করুন।");
      return;
    }

    if (!form.vehicle_no || !form.tracking_number || !form.operator_name) {
      alert("অ্যাম্বুলেন্স নম্বর, ট্র্যাকিং নম্বর এবং অপারেটরের নাম দিন");
      return;
    }

    try {
      const fd = new FormData();
      fd.append("hospital_id", HOSPITAL_ID);
      fd.append("vehicle_no", form.vehicle_no);
      fd.append("tracking_number", form.tracking_number);
      fd.append("operator_name", form.operator_name);
      fd.append("operator_phone", form.operator_phone);
      fd.append("operator_license_no", form.operator_license_no);

      if (form.operator_photo) {
        fd.append("operator_photo", form.operator_photo);
      }

      const res = await fetch(`${API}/api/hospital/ambulances`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: fd,
      });

      const data = await res.json();

      if (!data.ok) {
        alert(data.error || "অ্যাম্বুলেন্স সংরক্ষণ করা যায়নি");
        return;
      }

      alert("অ্যাম্বুলেন্স সফলভাবে সংরক্ষণ করা হয়েছে");

      setForm({
        vehicle_no: "",
        tracking_number: "",
        operator_name: "",
        operator_phone: "",
        operator_license_no: "",
        operator_photo: null,
      });
    } catch (err) {
      console.error(err);
      alert("Server error হয়েছে");
    }
  };

  return (
    <div className="min-h-screen bg-[#0E5F85] flex flex-col">
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] text-white">
        <div className="mx-auto max-w-8xl px-24 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <img
              src="/image/logo1.png"
              alt="স্বাস্থ্যসহায়"
              className="h-10 w-9"
            />
            <span className="font-bold text-3xl">স্বাস্থ্যসহায়</span>
          </div>

          <button
            onClick={goBack}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20"
          >
            ← ফিরে যান
          </button>
        </div>
      </header>

      <main className="flex-1 px-4 py-8">
        <div className="max-w-4xl mx-auto bg-[#CAD3D2] rounded-3xl shadow-lg p-8">
          <h1 className="text-3xl font-bold text-[#0E5F85] mb-8 flex items-center justify-center gap-3 text-center">
            🚑 জরুরি অ্যাম্বুলেন্স সেবা
          </h1>

          <div className="bg-white rounded-2xl shadow p-8 max-w-2xl mx-auto">
            <h2 className="text-xl font-bold text-[#0E5F85] mb-6">
              নতুন অ্যাম্বুলেন্স যোগ করুন
            </h2>

            <div className="space-y-5">
              <input
                name="vehicle_no"
                value={form.vehicle_no}
                onChange={handleChange}
                type="text"
                placeholder="অ্যাম্বুলেন্স নম্বর"
                className="w-full border border-gray-300 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <input
                name="tracking_number"
                value={form.tracking_number}
                onChange={handleChange}
                type="text"
                placeholder="ট্র্যাকিং নম্বর"
                className="w-full border border-gray-300 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <input
                name="operator_name"
                value={form.operator_name}
                onChange={handleChange}
                type="text"
                placeholder="অপারেটরের নাম"
                className="w-full border border-gray-300 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <input
                name="operator_phone"
                value={form.operator_phone}
                onChange={handleChange}
                type="text"
                placeholder="অপারেটরের ফোন"
                className="w-full border border-gray-300 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <input
                name="operator_license_no"
                value={form.operator_license_no}
                onChange={handleChange}
                type="text"
                placeholder="অপারেটরের লাইসেন্স নম্বর"
                className="w-full border border-gray-300 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <div>
                <label className="block text-sm font-semibold text-[#0E5F85] mb-2">
                  অপারেটরের ছবি
                </label>

                <input
                  name="operator_photo"
                  onChange={handlePhotoChange}
                  type="file"
                  accept="image/*"
                  className="w-full border border-gray-300 rounded-xl px-4 py-3 bg-white"
                />
              </div>
            </div>

            <button
              onClick={handleSaveAmbulance}
              className="mt-7 bg-[#0E5F85] hover:bg-[#0C5071] text-white px-6 py-3 rounded-xl font-semibold transition"
            >
              অ্যাম্বুলেন্স সংরক্ষণ করুন
            </button>
          </div>
        </div>
      </main>

      <footer className="bg-[#0B3D56] text-white text-center text-sm py-4 px-4">
        © ২০২৫ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক।
      </footer>
    </div>
  );
}