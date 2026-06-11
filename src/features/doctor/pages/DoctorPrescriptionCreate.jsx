import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

const API = import.meta.env.VITE_API_BASE || "";

export default function DoctorPrescriptionCreate() {
  const navigate = useNavigate();
  const { state } = useLocation();

  const appointment = state?.appointment;
  const doctorId = state?.doctorId;

  const [form, setForm] = useState({
    diagnosis: "",
    medicines: "",
    advice: "",
    tests: "",
    follow_up_date: "",
  });

  if (!appointment) {
    return <div className="p-8 text-red-600">Appointment data not found</div>;
  }

  const submitPrescription = async (e) => {
    e.preventDefault();

    const res = await fetch(`${API}/api/doctor/prescriptions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        appointment_id: appointment.id,
        doctor_id: doctorId,
        ...form,
      }),
    });

    const data = await res.json();

    if (data.ok) {
      alert("প্রেসক্রিপশন পাঠানো হয়েছে");
      navigate("/DoctorDashboard");
    } else {
      alert(data.error || "প্রেসক্রিপশন পাঠানো যায়নি");
    }
  };

  return (
  <div className="font-sans text-[#0E5F85] bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] min-h-screen overflow-x-hidden flex flex-col">
    <header className="sticky top-0 z-40 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] text-white">
      <div className="mx-auto max-w-8xl px-6 md:px-10 lg:px-16 h-16 flex items-center justify-between">
        <div
          onClick={() => navigate("/doctor/dashboard")}
          className="flex items-center space-x-2 cursor-pointer"
        >
          <img
            src="/image/logo1.png"
            alt="স্বাস্থ্যসহায়"
            className="h-10 w-9"
          />
          <span className="font-bold text-3xl">স্বাস্থ্যসহায়</span>
        </div>

        <button
          onClick={() => navigate("/doctor/dashboard")}
          className="px-5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold transition"
        >
          ড্যাশবোর্ড
        </button>
      </div>
    </header>

      {/* Main */}
      <main className="flex-1 p-8">
        <div className="max-w-4xl mx-auto bg-[#CAD3D2] rounded-3xl p-8">
          <h1 className="text-3xl font-extrabold text-[#0E5F85] mb-6">
            ডিজিটাল প্রেসক্রিপশন
          </h1>

          <div className="bg-white rounded-2xl p-4 mb-6 text-[#0E5F85] font-bold">
            <p>রোগী: {appointment.patient_name || "—"}</p>
            <p>লক্ষণ: {appointment.symptoms || "—"}</p>
          </div>

          <form onSubmit={submitPrescription} className="space-y-4">
            <textarea
              placeholder="রোগ নির্ণয় / Diagnosis"
              className="w-full p-4 rounded-xl"
              rows="3"
              value={form.diagnosis}
              onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
              required
            />

            <textarea
              placeholder="ঔষধ / Medicines"
              className="w-full p-4 rounded-xl"
              rows="5"
              value={form.medicines}
              onChange={(e) => setForm({ ...form, medicines: e.target.value })}
              required
            />

            <textarea
              placeholder="পরামর্শ / Advice"
              className="w-full p-4 rounded-xl"
              rows="4"
              value={form.advice}
              onChange={(e) => setForm({ ...form, advice: e.target.value })}
            />

            <textarea
              placeholder="টেস্ট / Tests"
              className="w-full p-4 rounded-xl"
              rows="3"
              value={form.tests}
              onChange={(e) => setForm({ ...form, tests: e.target.value })}
            />

            <input
              type="date"
              className="w-full p-4 rounded-xl"
              value={form.follow_up_date}
              onChange={(e) =>
                setForm({ ...form, follow_up_date: e.target.value })
              }
            />

            <button
              type="submit"
              className="bg-[#0E5F85] text-white px-8 py-3 rounded-xl font-bold"
            >
              প্রেসক্রিপশন পাঠান
            </button>
          </form>
        </div>
      </main>

      {/* Footer */}
    <footer className="bg-[#0B3D56] text-white text-center text-sm py-4 px-4">
      © ২০২৫ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত
      চিকিৎসকের পরামর্শ নিন।
    </footer>
    </div>
  );
}