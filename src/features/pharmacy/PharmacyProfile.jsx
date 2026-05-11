import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

export default function PharmacyProfile() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    license_no: "",
    latitude: "",
    longitude: "",
  });

  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const getToken = () => {
    const rawAuth =
      localStorage.getItem("auth") || sessionStorage.getItem("auth");

    let parsed = null;

    try {
      parsed = rawAuth ? JSON.parse(rawAuth) : null;
    } catch {
      parsed = null;
    }

    return (
      localStorage.getItem("token") ||
      sessionStorage.getItem("token") ||
      parsed?.token ||
      ""
    );
  };

  useEffect(() => {
    const token = getToken();

    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    async function loadProfile() {
      try {
        const res = await fetch("/api/pharmacy/me", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await res.json();

        if (!res.ok) {
          setMsg(data?.error || "প্রোফাইল লোড করা যায়নি");
          return;
        }

        setForm((s) => ({
          ...s,
          ...data.profile,
        }));
      } catch (error) {
        console.error(error);
        setMsg("সার্ভার সমস্যা হয়েছে");
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, [navigate]);

  const onChange = (e) => {
    setForm((s) => ({
      ...s,
      [e.target.name]: e.target.value,
    }));
  };

  const saveProfile = async () => {
    const token = getToken();

    try {
      setSaving(true);
      setMsg("");

      const res = await fetch("/api/pharmacy/me", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(form),
      });

      const data = await res.json();

      if (!res.ok) {
        setMsg(data?.error || "প্রোফাইল আপডেট করা যায়নি");
        return;
      }

      setForm((s) => ({
        ...s,
        ...data.profile,
      }));

      setMsg("প্রোফাইল সফলভাবে আপডেট হয়েছে ✅");
    } catch (error) {
      console.error(error);
      setMsg("সার্ভার সমস্যা হয়েছে");
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("auth");
    localStorage.removeItem("token");
    sessionStorage.removeItem("auth");
    sessionStorage.removeItem("token");
    navigate("/", { replace: true });
  };

  return (
    <div className="font-sans text-gray-800 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] min-h-screen">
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

          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate("/pharmacy/dashboard")}
              className="px-5 py-2 rounded-full bg-white text-[#0B3D56] font-bold hover:bg-[#E6EAEE]"
            >
              ড্যাশবোর্ড
            </button>

            <button
              onClick={handleLogout}
              className="p-2 rounded-full hover:bg-white/10"
              aria-label="লগ আউট"
              title="লগ আউট"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-6 h-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <div className="w-full bg-[#E6EAEE]/70 py-3 md:py-4 min-h-[calc(100vh-4rem)]">
        <div className="flex-1 mx-auto max-w-8xl px-24">
          <section className="rounded-3xl px-6 py-8 md:px-10 md:py-10 text-white bg-[#0E5F85] ring-1 ring-white/10 text-center shadow-xl">
            <h1 className="text-5xl font-extrabold leading-tight">
              ফার্মেসি প্রোফাইল 
            </h1>
            <p className="mt-2 text-lg text-white/90">
              আপনার ফার্মেসির তথ্য, লাইসেন্স এবং ঠিকানা আপডেট করুন
            </p>
          </section>

          <main className="mt-6 pb-10">
            <div className="bg-[#CAD3D2] rounded-3xl p-6 shadow ring-1 ring-black/5">
              {msg && (
                <div className="mb-5 bg-white rounded-2xl px-5 py-4 text-[#0E5F85] font-semibold">
                  {msg}
                </div>
              )}

              {loading ? (
                <div className="bg-white rounded-3xl p-10 text-center text-[#0E5F85] font-bold text-2xl">
                  লোড হচ্ছে...
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <div>
                      <label className="block text-[#0E5F85] font-bold mb-2">
                        ফার্মেসির নাম
                      </label>
                      <input
                        name="name"
                        value={form.name || ""}
                        onChange={onChange}
                        className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                      />
                    </div>

                    <div>
                      <label className="block text-[#0E5F85] font-bold mb-2">
                        ফোন নম্বর
                      </label>
                      <input
                        name="phone"
                        value={form.phone || ""}
                        onChange={onChange}
                        className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                      />
                    </div>

                    <div>
                      <label className="block text-[#0E5F85] font-bold mb-2">
                        ইমেইল
                      </label>
                      <input
                        name="email"
                        value={form.email || ""}
                        onChange={onChange}
                        className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-[#0E5F85] font-bold mb-2">
                        লাইসেন্স নম্বর
                      </label>
                      <input
                        name="license_no"
                        value={form.license_no || ""}
                        onChange={onChange}
                        className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                      />
                    </div>

                    <div>
                      <label className="block text-[#0E5F85] font-bold mb-2">
                        ঠিকানা
                      </label>
                      <textarea
                        name="address"
                        value={form.address || ""}
                        onChange={onChange}
                        rows="5"
                        className="w-full rounded-2xl border border-[#0E5F85] bg-white px-5 py-4 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                      />
                    </div>
                  </div>

                  {/* <div className="lg:col-span-2 bg-white rounded-3xl p-5 border border-[#0E5F85]">
                    <h3 className="text-xl font-bold text-[#0E5F85]">
                      লোকেশন তথ্য
                    </h3>
                    <p className="text-[#2C4D5F] mt-1">
                      এই তথ্য রোগীদের নিকটস্থ ফার্মেসি দেখানোর জন্য ব্যবহার হবে।
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                      <input
                        value={form.latitude || ""}
                        readOnly
                        placeholder="Latitude"
                        className="w-full h-14 rounded-2xl border bg-gray-100 px-5"
                      />

                      <input
                        value={form.longitude || ""}
                        readOnly
                        placeholder="Longitude"
                        className="w-full h-14 rounded-2xl border bg-gray-100 px-5"
                      />
                    </div>
                  </div> */}

                  <div className="lg:col-span-2 flex flex-col md:flex-row gap-4">
                    <button
                      type="button"
                      onClick={saveProfile}
                      disabled={saving}
                      className="flex-1 h-14 rounded-2xl bg-[#0B3D56] text-white font-bold text-lg hover:bg-[#082e41] disabled:opacity-60"
                    >
                      {saving ? "সেভ হচ্ছে..." : "প্রোফাইল সেভ করুন"}
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate("/pharmacy/medicines")}
                      className="flex-1 h-14 rounded-2xl bg-white text-[#0E5F85] font-bold ring-1 ring-[#0E5F85]/30 hover:bg-[#F8FAFB]"
                    >
                      মেডিসিন তালিকা দেখুন
                    </button>
                  </div>
                </div>
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}