import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

export default function PharmacyMedicineList() {
  const navigate = useNavigate();

  const [medicines, setMedicines] = useState([]);
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);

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

    async function loadMedicines() {
      try {
        const res = await fetch("/api/pharmacy/medicines", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await res.json();

        if (!res.ok) {
          setMsg(data?.error || "মেডিসিন লোড করা যায়নি");
          return;
        }

        setMedicines(data?.medicines || []);
      } catch (error) {
        console.error(error);
        setMsg("সার্ভার সমস্যা হয়েছে");
      } finally {
        setLoading(false);
      }
    }

    loadMedicines();
  }, [navigate]);

  const filteredMedicines = useMemo(() => {
    const q = search.toLowerCase().trim();

    if (!q) return medicines;

    return medicines.filter((medicine) => {
      const text = `${medicine.name || ""} ${medicine.company_name || ""}`.toLowerCase();
      return text.includes(q);
    });
  }, [search, medicines]);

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
            <img src="/image/logo1.png" alt="স্বাস্থ্যসহায়" className="h-10 w-9" />
            <span className="font-bold text-3xl">স্বাস্থ্যসহায়</span>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate(-1)}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20"
            >
              ← ফিরে যান
            </button>



            {/* <button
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
            </button> */}
          </div>
        </div>
      </header>

      <div className="w-full bg-[#E6EAEE]/70 py-3 md:py-4 min-h-[calc(100vh-4rem)]">
        <div className="flex-1 mx-auto max-w-8xl px-24">
          <section className="rounded-3xl px-6 py-8 md:px-10 md:py-10 text-white bg-[#0E5F85] ring-1 ring-white/10 text-center shadow-xl">
            <h1 className="text-5xl font-extrabold leading-tight">
              আপনার মেডিসিন তালিকা 💊
            </h1>
            <p className="mt-2 text-lg text-white/90">
              আপনার ফার্মেসিতে যুক্ত করা সব মেডিসিন এখানে দেখুন
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-10">
              {/* <button
                onClick={() => navigate("/pharmacy/dashboard")}
                className="px-10 py-4 text-lg rounded-2xl bg-[#0B3D56] hover:bg-[#082e41] shadow-md"
              >
                ড্যাশবোর্ড
              </button> */}

              <button

                onClick={() => navigate("/pharmacy/add-medicine")}

                className="px-10 py-4 text-lg rounded-2xl bg-[#0B3D56] hover:bg-[#082e41] shadow-md"

              >

                মেডিসিন যোগ করুন

              </button>
            </div>
          </section>

          <main className="mt-6 pb-10">
            <section className="bg-[#CAD3D2] rounded-3xl p-5 md:p-6 shadow ring-1 ring-black/5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h3 className="text-xl font-bold text-[#0E5F85]">
                    মেডিসিন খুঁজুন
                  </h3>
                  <p className="text-[#2C4D5F]">
                    মেডিসিন নাম অথবা কোম্পানি নাম দিয়ে সার্চ করুন
                  </p>
                </div>

                <input
                  type="text"
                  placeholder="মেডিসিন সার্চ করুন..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full md:w-96 h-14 rounded-2xl border border-[#0E5F85] bg-white px-4 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                />
              </div>
            </section>

            {msg && (
              <div className="mt-6 bg-[#CAD3D2] rounded-3xl p-5 shadow text-[#0E5F85] font-bold">
                {msg}
              </div>
            )}

            {loading ? (
              <div className="mt-6 bg-[#CAD3D2] rounded-3xl p-10 shadow text-center text-[#0E5F85] font-bold text-2xl">
                লোড হচ্ছে...
              </div>
            ) : (
              <section className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredMedicines.map((medicine) => (
                  <div
                    key={medicine.id}
                    className="bg-white rounded-3xl shadow-md hover:shadow-xl transition-all duration-300 overflow-hidden border border-[#0E5F85]/10"
                  >
                    {/* IMAGE SECTION */}
                    <div className="relative h-56 bg-gradient-to-b from-gray-50 to-gray-100">
                      <img
                        src={medicine.image || "/image/medicine-placeholder.png"}
                        alt={medicine.name}
                        className="w-full h-full object-contain p-4 transition-transform duration-300 hover:scale-105"
                      />

                      {/* STOCK BADGE */}
                      <div
                        className={`absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-bold shadow ${Number(medicine.stock || 0) <= 10
                            ? "bg-red-100 text-red-700"
                            : "bg-green-100 text-green-700"
                          }`}
                      >
                        {Number(medicine.stock || 0) <= 10 ? "Low Stock" : "Available"}
                      </div>
                    </div>

                    {/* CONTENT */}
                    <div className="p-5 space-y-3">
                      <div>
                        <h3 className="text-xl font-bold text-[#0E5F85] leading-snug">
                          {medicine.name}
                        </h3>

                        <p className="text-sm text-gray-500 mt-1">
                          {medicine.company_name}
                        </p>
                      </div>

                      {/* PRICE + STOCK */}
                      <div className="flex items-end justify-between pt-2">
                        <div>
                          <p className="text-xs text-gray-400">Price per piece</p>
                          <p className="text-2xl font-extrabold text-green-700">
                            ৳ {medicine.price_per_piece}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-xs text-gray-400">Stock</p>
                          <p className="text-lg font-semibold text-[#2C4D5F]">
                            {medicine.stock}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}

                {filteredMedicines.length === 0 && (
                  <div className="lg:col-span-3 bg-[#CAD3D2] rounded-3xl p-10 shadow text-center">
                    <h3 className="text-2xl font-bold text-[#0E5F85]">
                      কোনো মেডিসিন পাওয়া যায়নি
                    </h3>
                    <p className="text-[#2C4D5F] mt-2">
                      নতুন মেডিসিন যোগ করলে এখানে দেখা যাবে।
                    </p>
                  </div>
                )}
              </section>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}