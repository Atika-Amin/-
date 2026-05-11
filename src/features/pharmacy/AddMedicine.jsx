import React, { useState } from "react";
import { useNavigate } from "react-router-dom";

export default function AddMedicine() {
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    company_name: "",
    price_per_piece: "",
    stock: "",
  });

  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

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

  const onChange = (e) => {
    setForm((s) => ({
      ...s,
      [e.target.name]: e.target.value,
    }));
  };

  const onImageChange = (e) => {
    const file = e.target.files?.[0] || null;
    setImage(file);

    if (file) {
      setPreview(URL.createObjectURL(file));
    } else {
      setPreview("");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("auth");
    localStorage.removeItem("token");
    sessionStorage.removeItem("auth");
    sessionStorage.removeItem("token");
    navigate("/", { replace: true });
  };

  const onSubmit = async (e) => {
    e.preventDefault();

    const token = getToken();

    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    setLoading(true);
    setMsg("");

    try {
      const fd = new FormData();
      fd.append("name", form.name);
      fd.append("company_name", form.company_name);
      fd.append("price_per_piece", form.price_per_piece);
      fd.append("stock", form.stock);

      if (image) {
        fd.append("image", image);
      }

      const res = await fetch("/api/medicine/add", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: fd,
      });

      const data = await res.json();

      if (!res.ok) {
        setMsg(data?.error || "মেডিসিন যোগ করা যায়নি");
        return;
      }

      setMsg("মেডিসিন সফলভাবে যোগ হয়েছে ✅");

      setForm({
        name: "",
        company_name: "",
        price_per_piece: "",
        stock: "",
      });

      setImage(null);
      setPreview("");
    } catch (error) {
      console.error(error);
      setMsg("সার্ভার সমস্যা হয়েছে");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="font-sans text-gray-800 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] min-h-screen">
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] text-white">
        <div className="mx-auto max-w-8xl px-24 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <img src="/image/logo1.png" alt="স্বাস্থ্যসহায়" className="h-10 w-9" />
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
              নতুন মেডিসিন যোগ করুন 💊
            </h1>
            <p className="mt-2 text-lg text-white/90">
              মেডিসিনের নাম, কোম্পানি, প্রতি পিস মূল্য, স্টক এবং ছবি দিন
            </p>
          </section>

          <main className="mt-6 pb-10">
            <div className="bg-[#CAD3D2] rounded-3xl p-6 shadow ring-1 ring-black/5">
              {msg && (
                <div className="mb-5 bg-white rounded-2xl px-5 py-4 text-[#0E5F85] font-semibold">
                  {msg}
                </div>
              )}

              <form onSubmit={onSubmit} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-[#0E5F85] font-bold mb-2">
                      মেডিসিনের নাম
                    </label>
                    <input
                      name="name"
                      type="text"
                      value={form.name}
                      onChange={onChange}
                      placeholder="যেমন: Napa"
                      required
                      className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                    />
                  </div>

                  <div>
                    <label className="block text-[#0E5F85] font-bold mb-2">
                      কোম্পানির নাম
                    </label>
                    <input
                      name="company_name"
                      type="text"
                      value={form.company_name}
                      onChange={onChange}
                      placeholder="যেমন: Beximco"
                      required
                      className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                    />
                  </div>

                  <div>
                    <label className="block text-[#0E5F85] font-bold mb-2">
                      প্রতি পিস মূল্য
                    </label>
                    <input
                      name="price_per_piece"
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.price_per_piece}
                      onChange={onChange}
                      placeholder="যেমন: 2.50"
                      required
                      className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                    />
                  </div>

                  <div>
                    <label className="block text-[#0E5F85] font-bold mb-2">
                      স্টক
                    </label>
                    <input
                      name="stock"
                      type="number"
                      min="0"
                      value={form.stock}
                      onChange={onChange}
                      placeholder="যেমন: 100"
                      required
                      className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="bg-white rounded-3xl p-5 border border-[#0E5F85]">
                    <label className="block text-[#0E5F85] font-bold mb-3">
                      মেডিসিনের ছবি
                    </label>

                    <label className="block border-2 border-dashed border-[#0E5F85] rounded-3xl p-6 text-center cursor-pointer hover:bg-[#F8FAFB]">
                      <input
                        type="file"
                        accept="image/*"
                        onChange={onImageChange}
                        className="hidden"
                      />

                      {preview ? (
                        <img
                          src={preview}
                          alt="preview"
                          className="w-full h-64 object-cover rounded-2xl"
                        />
                      ) : (
                        <div>
                          <div className="text-5xl mb-3">📷</div>
                          <div className="font-bold text-[#0E5F85]">
                            ছবি আপলোড করুন
                          </div>
                          <div className="text-[#2C4D5F] text-sm mt-1">
                            JPG, PNG, WEBP
                          </div>
                        </div>
                      )}
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full h-14 rounded-2xl bg-[#0B3D56] text-white font-bold text-lg hover:bg-[#082e41] disabled:opacity-60"
                  >
                    {loading ? "যোগ হচ্ছে..." : "মেডিসিন যোগ করুন"}
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate("/pharmacy/medicines")}
                    className="w-full h-14 rounded-2xl bg-white text-[#0E5F85] font-bold ring-1 ring-[#0E5F85]/30 hover:bg-[#F8FAFB]"
                  >
                    সব মেডিসিন দেখুন
                  </button>
                </div>
              </form>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}