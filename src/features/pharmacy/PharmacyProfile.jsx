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
    avatar_url: "",
  });

  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");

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

        setAvatarPreview(data.profile?.avatar_url || "");
      } catch (error) {
        console.error(error);
        setMsg("সার্ভার সমস্যা হয়েছে");
      } finally {
        setLoading(false);
      }
    }

    loadProfile();

    return () => {
      if (avatarPreview?.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [navigate]);

  const onChange = (e) => {
    setForm((s) => ({
      ...s,
      [e.target.name]: e.target.value,
    }));
  };

  const onChooseAvatar = (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const uploadAvatar = async () => {
    if (!avatarFile) {
      setMsg("প্রথমে ছবি নির্বাচন করুন");
      return;
    }

    const token = getToken();
    const fd = new FormData();

    fd.append("avatar", avatarFile);

    try {
      setMsg("");

      const res = await fetch("/api/pharmacy/me/avatar", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: fd,
      });

      const data = await res.json();

      if (!res.ok) {
        setMsg(data?.error || "ছবি আপলোড করা যায়নি");
        return;
      }

      setForm((s) => ({
        ...s,
        avatar_url: data.avatar_url,
      }));

      setAvatarPreview(data.avatar_url || "");
      setAvatarFile(null);
      setMsg("প্রোফাইল ছবি আপলোড হয়েছে ✅");
    } catch (error) {
      console.error(error);
      setMsg("সার্ভার সমস্যা হয়েছে");
    }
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

  const avatarSrc =
    avatarPreview ||
    form.avatar_url ||
    "https://ui-avatars.com/api/?name=Pharmacy&background=0E5F85&color=fff";

  return (
    <div className="font-sans text-gray-800 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] min-h-screen flex flex-col">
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
            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20"
          >
            ← ফিরে যান
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-8xl w-full px-6 md:px-10 lg:px-16 py-6 flex-1">
        <section className="rounded-3xl px-6 py-8 md:px-10 md:py-10 text-white bg-[#0E5F85] ring-1 ring-white/10 text-center shadow-xl">
          <h1 className="text-5xl font-extrabold leading-tight">
            ফার্মেসি প্রোফাইল
          </h1>

          <p className="mt-2 text-lg text-white/90">
            আপনার ফার্মেসির তথ্য, লাইসেন্স এবং ঠিকানা আপডেট করুন
          </p>
        </section>

        <main className="mt-6">
          {msg && (
            <div className="mb-5 bg-[#CAD3D2]/90 rounded-2xl px-5 py-4 text-[#0E5F85] font-semibold shadow ring-1 ring-black/5">
              {msg}
            </div>
          )}

          {loading ? (
            <div className="bg-[#CAD3D2]/85 rounded-3xl p-10 text-center text-[#0E5F85] font-bold text-2xl">
              লোড হচ্ছে...
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-[#CAD3D2]/85 rounded-3xl p-6 shadow ring-1 ring-black/10">
                <div className="w-40 h-40 mx-auto rounded-full overflow-hidden ring-4 ring-white/60 bg-white">
                  <img
                    src={avatarSrc}
                    alt="Pharmacy"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="text-center mt-4">
                  <div className="text-xl font-bold text-[#0E5F85]">
                    {form.name || "ফার্মেসির নাম"}
                  </div>
                  <div className="text-sm text-[#2C4D5F]">Pharmacy</div>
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
                    <div className="text-xs text-[#2C4D5F]">লাইসেন্স নম্বর</div>
                    <div className="font-medium">
                      {form.license_no || "—"}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white p-3 ring-1 ring-black/10">
                    <div className="text-xs text-[#2C4D5F]">ঠিকানা</div>
                    <div className="font-medium">{form.address || "—"}</div>
                  </div>
                </div>

                <div className="mt-4 flex flex-col sm:flex-row gap-3">
                  <label className="flex-1 text-center px-3 py-2 rounded-xl bg-[#0B3D56] text-white hover:bg-[#082e41] cursor-pointer">
                    ছবি নির্বাচন
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={onChooseAvatar}
                    />
                  </label>

                  <button
                    className="flex-1 text-center px-3 py-2 rounded-xl bg-[#1E7AF2] text-white hover:bg-[#1667cf] disabled:opacity-50 disabled:cursor-not-allowed"
                    onClick={uploadAvatar}
                    disabled={!avatarFile}
                  >
                    ছবি আপলোড
                  </button>
                </div>

                {avatarFile && (
                  <div className="mt-2 text-center text-xs text-[#2C4D5F]">
                    নির্বাচিত: {avatarFile.name}
                  </div>
                )}
              </div>

              <div className="lg:col-span-2 bg-[#CAD3D2]/85 rounded-3xl p-6 shadow ring-1 ring-black/10">
                <h3 className="text-xl font-bold text-[#0E5F85] mb-4">
                  ফার্মেসির তথ্য
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-[#2C4D5F] mb-1">
                      ফার্মেসির নাম
                    </label>
                    <input
                      name="name"
                      value={form.name || ""}
                      onChange={onChange}
                      placeholder="ফার্মেসির নাম"
                      className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[#2C4D5F] mb-1">
                      ফোন নম্বর
                    </label>
                    <input
                      name="phone"
                      value={form.phone || ""}
                      onChange={onChange}
                      placeholder="ফোন নম্বর"
                      className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[#2C4D5F] mb-1">
                      ইমেইল
                    </label>
                    <input
                      name="email"
                      value={form.email || ""}
                      onChange={onChange}
                      placeholder="ইমেইল"
                      className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                    />
                  </div>

                  <div>
                    <label className="block text-sm text-[#2C4D5F] mb-1">
                      লাইসেন্স নম্বর
                    </label>
                    <input
                      name="license_no"
                      value={form.license_no || ""}
                      onChange={onChange}
                      placeholder="লাইসেন্স নম্বর"
                      className="h-11 w-full rounded-xl px-4 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-sm text-[#2C4D5F] mb-1">
                      ঠিকানা
                    </label>
                    <textarea
                      name="address"
                      value={form.address || ""}
                      onChange={onChange}
                      rows="5"
                      placeholder="ঠিকানা"
                      className="w-full rounded-xl px-4 py-3 bg-white ring-1 ring-black/10 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                    />
                  </div>
                </div>

                <div className="mt-5 flex flex-col md:flex-row gap-4">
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
            </div>
          )}
        </main>
      </div>

      <footer className="bg-[#0B3D56] text-white text-center text-sm py-4 px-4">
        © ২০২৬ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত
        চিকিৎসকের পরামর্শ নিন।
      </footer>
    </div>
  );
}