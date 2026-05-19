import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

export default function BookAppointment() {
  const { doctorId } = useParams();
  const navigate = useNavigate();

  const [doctor, setDoctor] = useState(null);
  const [reports, setReports] = useState([]);

  const [form, setForm] = useState({
    patient_name: "",
    age: "",
    gender: "",
    blood_group: "",
    email: "",
    phone: "",
    symptoms: "",
    appointment_type: "",
    appointment_date: "",
    appointment_time: "",
  });

  const getToken = () => {
    const rawAuth =
      localStorage.getItem("auth") || sessionStorage.getItem("auth");
    const parsed = rawAuth ? JSON.parse(rawAuth) : null;

    return (
      localStorage.getItem("token") ||
      sessionStorage.getItem("token") ||
      parsed?.token ||
      ""
    );
  };

  useEffect(() => {
    const token = getToken();

    fetch(`/api/patient/doctors/${doctorId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then((data) => setDoctor(data.doctor))
      .catch(console.error);
  }, [doctorId]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    const token = getToken();

    const fd = new FormData();

    fd.append("doctor_id", doctorId);

    Object.entries(form).forEach(([key, value]) => {
      fd.append(key, value);
    });

    reports.forEach((file) => {
      fd.append("reports", file);
    });

    const res = await fetch("/api/patient/appointments/request", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: fd,
    });

    if (res.ok) {
      alert("অ্যাপয়েন্টমেন্ট রিকোয়েস্ট পাঠানো হয়েছে");
      navigate("/PatientDashboard");
    } else {
      alert("রিকোয়েস্ট পাঠানো যায়নি");
    }
  };

  if (!doctor) return <div className="p-10 text-white">Loading...</div>;

  return (
    <div className="min-h-screen font-sans bg-gradient-to-r from-[#1878A9] via-[#005076] to-[#6B92A4] text-gray-900 flex flex-col">
      <main className="flex-1 px-10 py-4">
        <div className="flex justify-between items-center mb-5 text-[#CAD3D2]">
          <div className="flex items-center gap-2">
            <img src="/image/logo1.png" className="h-10 w-9" alt="logo" />
            <h1 className="text-3xl font-bold">স্বাস্থ্যসহায়</h1>
          </div>

          <button
            onClick={() => navigate("/PatientDashboard")}
            className="bg-[#CAD3D2] text-[#0E5F85] px-5 py-2 rounded-full font-bold"
          >
            ← ড্যাশবোর্ড
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <aside className="bg-[#CAD3D2] rounded-3xl p-5 text-center">
            <img
              src={doctor.avatar_url || "/image/default-doctor.png"}
              alt={doctor.name}
              className="w-64 h-64 object-cover rounded-3xl mx-auto border-4 border-[#0E5F85]"
            />

            <h2 className="text-2xl font-extrabold text-[#0E5F85] mt-5">
              {doctor.name}
            </h2>

            <p className="text-[#0E5F85] font-bold mt-2">
              {doctor.degree || doctor.specialty}
            </p>

            <div className="bg-white rounded-2xl p-4 mt-4 text-left">
              <h3 className="font-bold text-[#0E5F85]">সিনিয়র কনসালটেন্ট</h3>
              <p>ডিপার্টমেন্ট: {doctor.specialty || "—"}</p>
              <p>চেম্বার: {doctor.hospital || "—"}</p>
            </div>

            <div className="bg-white rounded-2xl p-4 mt-4 text-left">
              <h3 className="font-bold text-[#0E5F85]">দক্ষতা ও অভিজ্ঞতা</h3>
              <p>{doctor.experience || "অভিজ্ঞ ডাক্তার"}</p>
              <p className="font-bold text-[#0E5F85] mt-2">
                রেটিং: ⭐ {doctor.rating || 0}
              </p>
            </div>
          </aside>

          <form
            onSubmit={handleSubmit}
            className="lg:col-span-2 bg-[#CAD3D2] rounded-3xl p-5"
          >
            <h2 className="text-3xl font-extrabold text-[#0E5F85] text-center mb-5">
              অ্যাপয়েন্টমেন্ট রিকোয়েস্ট ফর্ম
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                ["patient_name", "রোগীর পূর্ণনাম", "রোগীর নাম লিখুন"],
                ["age", "রোগীর বয়স", "রোগীর বয়স লিখুন"],
                ["blood_group", "ব্লাড গ্রুপ", "রোগীর ব্লাড গ্রুপ লিখুন"],
                ["email", "ইমেইল", "ইমেইল এড্রেস লিখুন"],
                ["phone", "ফোন নাম্বার", "ফোন নাম্বার লিখুন"],
                ["symptoms", "লক্ষণ", "রোগীর লক্ষণ গুলো লিখুন"],
                ["appointment_date", "অ্যাপয়েন্টমেন্টের তারিখ", ""],
                ["appointment_time", "অ্যাপয়েন্টমেন্টের সময়", ""],
              ].map(([name, label, placeholder]) => (
                <div key={name}>
                  <label className="font-bold text-[#0E5F85]">{label} :</label>

                  <input
                    type={
                      name === "appointment_date"
                        ? "date"
                        : name === "appointment_time"
                          ? "time"
                          : "text"
                    }
                    value={form[name]}
                    onChange={(e) =>
                      setForm({ ...form, [name]: e.target.value })
                    }
                    placeholder={placeholder}
                    className="w-full mt-2 h-14 rounded-xl border-2 border-[#0E5F85] px-4 outline-none"
                  />
                </div>
              ))}

              <div>
                <label className="font-bold text-[#0E5F85]">জেন্ডার :</label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="w-full mt-2 h-14 rounded-xl border-2 border-[#0E5F85] px-4 outline-none"
                >
                  <option value="">জেন্ডার নির্বাচন করুন</option>
                  <option value="male">পুরুষ</option>
                  <option value="female">মহিলা</option>
                  <option value="other">অন্যান্য</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-[#0E5F85]">
                  রিকোয়েস্ট ফর :
                </label>
                <select
                  value={form.appointment_type}
                  onChange={(e) =>
                    setForm({ ...form, appointment_type: e.target.value })
                  }
                  className="w-full mt-2 h-14 rounded-xl border-2 border-[#0E5F85] px-4 outline-none"
                >
                  <option value="">অ্যাপয়েন্টমেন্টের ধরন নির্বাচন</option>
                  <option value="online">অনলাইন</option>
                  <option value="chamber">চেম্বার</option>
                  <option value="emergency">জরুরি</option>
                </select>
              </div>
            </div>

            <div className="mt-4 bg-white rounded-2xl p-4 border-2 border-dashed border-[#0E5F85]">
              <label className="block font-bold text-[#0E5F85] mb-2">
                আগের রিপোর্ট / প্রেসক্রিপশন আপলোড করুন
              </label>

              <input
                type="file"
                multiple
                accept="image/*,.pdf"
                onChange={(e) => setReports(Array.from(e.target.files || []))}
                className="w-full bg-[#CAD3D2] rounded-xl p-3 text-[#0E5F85] font-semibold"
              />

              <p className="text-sm text-gray-600 mt-2">
                ছবি বা PDF ফাইল আপলোড করা যাবে। একাধিক ফাইল নির্বাচন করা যাবে।
              </p>

              {reports.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm text-[#0E5F85] font-semibold">
                  {reports.map((file, i) => (
                    <li key={i}>
                      {i + 1}. {file.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="submit"
              className="w-full mt-4 h-16 rounded-xl bg-[#0E5F85] text-white text-2xl font-bold hover:bg-[#0B3D56]"
            >
              অ্যাপয়েন্টমেন্ট রিকোয়েস্ট করুন
            </button>
          </form>
        </div>
      </main>

      <footer className="bg-[#0B3D56] text-white text-center text-sm py-4 px-4">
        © ২০২৬ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত
        চিকিৎসকের পরামর্শ নিন।
      </footer>
    </div>
  );
}
