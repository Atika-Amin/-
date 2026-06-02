import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

export default function EmergencyCreate() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    phone: "",
    emergency_type: "",
    description: "",
  });

  const [location, setLocation] = useState({
    latitude: "",
    longitude: "",
  });

  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const getToken = () => {
    const raw = localStorage.getItem("auth") || sessionStorage.getItem("auth");
    const parsed = raw ? JSON.parse(raw) : null;

    return (
      localStorage.getItem("token") ||
      sessionStorage.getItem("token") ||
      parsed?.token ||
      ""
    );
  };

  useEffect(() => {
    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      () => {
        setErr("লোকেশন পাওয়া যায়নি। তবুও তথ্য জমা দিতে পারবেন।");
      },
    );
  }, []);

  const onChange = (e) => {
    const { name, value } = e.target;
    setForm((s) => ({ ...s, [name]: value }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr("");

    if (!form.phone.trim()) return setErr("ফোন নম্বর দিন");
    if (!form.emergency_type) return setErr("জরুরি অবস্থার ধরন নির্বাচন করুন");

    const token = getToken();

    if (!token) {
      navigate("/login");
      return;
    }

    setLoading(true);

    try {
      const body = new FormData();

      body.append("phone", form.phone);
      body.append("emergency_type", form.emergency_type);
      body.append("description", form.description);
      body.append("latitude", location.latitude);
      body.append("longitude", location.longitude);

      files.forEach((file) => {
        body.append("files", file);
      });

      const res = await fetch("/api/patient/emergencies", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Emergency submit failed");
      }

      navigate(`/patient/emergencies/${data.emergency_id}`);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-cover bg-center flex items-center justify-center relative"
      style={{ backgroundImage: "url('/image/emergency_bg.jpg')" }}
    >
      <div className="absolute inset-0 bg-black/10 backdrop-blur-[1px]" />

      <button
        type="button"
        onClick={() => navigate("/patient/dashboard")}
        className="absolute bottom-8 left-8 z-10 bg-white text-[#E0312D] px-6 py-3 rounded-2xl font-bold border border-[#E0312D]"
      >
        ← ফিরে যান
      </button>

      <form
        onSubmit={onSubmit}
        className="relative z-10 w-[570px] bg-[#E6E6E6]/90 rounded-2xl p-7 shadow-2xl"
      >
        <h1 className="text-4xl text-center font-extrabold text-[#E0312D] mb-4">
          জরুরি সহায়তার জন্য কিছু তথ্য দিন
        </h1>

        <label className="block font-bold text-2xl mb-1">যোগাযোগ নম্বর</label>
        <input
          name="phone"
          value={form.phone}
          onChange={onChange}
          placeholder="ফোন নম্বর লিখুন"
          className="w-full h-14 rounded-xl border border-[#E0312D] px-4 text-xl mb-3 focus:outline-none focus:ring-2 focus:ring-[#E0312D]"
        />

        <label className="block font-bold text-2xl mb-1">
          জরুরি অবস্থার ধরন
        </label>
        <select
          name="emergency_type"
          value={form.emergency_type}
          onChange={onChange}
          className="w-full h-14 rounded-xl border border-[#E0312D] px-4 text-xl mb-3 focus:outline-none focus:ring-2 focus:ring-[#E0312D]"
        >
          <option value="">জরুরি অবস্থার ধরন নির্বাচন করুন</option>
          <option value="heart_attack">হার্ট অ্যাটাক</option>
          <option value="accident">অ্যাক্সিডেন্ট / দুর্ঘটনা</option>
          <option value="breathing">শ্বাসকষ্ট</option>
          <option value="stroke">স্ট্রোক</option>
          <option value="bleeding">রক্তপাত</option>
          <option value="burn">আগুনে পোড়া / বার্ন</option>
          <option value="choking">শ্বাসনালীতে কিছু আটকে গেছে</option>
          <option value="seizure">খিঁচুনি</option>
          <option value="poisoning">বিষক্রিয়া / সাপে কামড়</option>
          <option value="electric_shock">বিদ্যুৎস্পৃষ্ট</option>
          <option value="drowning">পানিতে ডুবে যাওয়া</option>
          <option value="pregnancy">প্রেগনেন্সি ইমার্জেন্সি</option>
          <option value="unconscious">অজ্ঞান / অচেতন</option>
          <option value="other">অন্যান্য</option>
        </select>

        <label className="block font-bold text-2xl mb-1">বিস্তারিত</label>
        <textarea
          name="description"
          value={form.description}
          onChange={onChange}
          placeholder="কি ঘটেছে বিস্তারিত লিখুন। যেমন: রোগীর বুকে তীব্র ব্যথা, ঘাম হচ্ছে, শ্বাস নিতে কষ্ট হচ্ছে"
          rows={3}
          className="w-full rounded-xl border border-[#E0312D] px-4 py-3 text-xl mb-2 focus:outline-none focus:ring-2 focus:ring-[#E0312D]"
        />

        <p className="text-sm text-gray-700 mb-3 font-medium">
          রোগীর অবস্থা, ব্যথা, রক্তপাত, শ্বাসকষ্ট, অজ্ঞান হওয়া বা দুর্ঘটনার
          বিস্তারিত লিখুন।
        </p>

        <label className="block font-bold text-2xl mb-1">
          ছবি / ভিডিও আপলোড করুন (ঐচ্ছিক)
        </label>
        <input
          type="file"
          multiple
          accept="image/*,video/*"
          onChange={(e) => setFiles(Array.from(e.target.files || []))}
          className="w-full bg-white rounded-xl border border-[#E0312D] p-3 mb-2"
        />

        <p className="text-sm text-gray-700 mb-4 font-medium">
          হাসপাতাল জরুরি অবস্থা দ্রুত বুঝতে এটি ব্যবহার করতে পারবে।
        </p>

        {location.latitude && (
          <p className="text-sm text-green-700 mb-2 font-semibold">
            ✅ লোকেশন পাওয়া গেছে
          </p>
        )}

        {err && <p className="text-red-700 font-semibold mb-2">{err}</p>}

        <button
          disabled={loading}
          className="w-full h-16 bg-[#E0312D] text-white rounded-2xl text-3xl font-extrabold disabled:opacity-60 hover:bg-[#c92824] transition"
        >
          {loading ? "পাঠানো হচ্ছে..." : "জরুরি সহায়তা চান"}
        </button>
      </form>
    </div>
  );
}
