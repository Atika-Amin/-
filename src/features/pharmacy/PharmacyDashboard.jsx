// src/features/pharmacy/PharmacyDashboard.jsx
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

export default function PharmacyDashboard() {
  const navigate = useNavigate();

  const [avatarUrl, setAvatarUrl] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [search, setSearch] = useState("");
  const [medicines, setMedicines] = useState([]);

  const [selectedMedicine, setSelectedMedicine] = useState(null);
  const [editImage, setEditImage] = useState(null);
  const [editPreview, setEditPreview] = useState("");

  const [editForm, setEditForm] = useState({
    name: "",
    company_name: "",
    price_per_piece: "",
    stock: "",
  });

  const [stats, setStats] = useState({
    total_medicines: 0,
    low_stock: 0,
    total_requests: 0,
  });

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
    const rawAuth =
      localStorage.getItem("auth") || sessionStorage.getItem("auth");

    let parsed = null;

    try {
      parsed = rawAuth ? JSON.parse(rawAuth) : null;
    } catch {
      parsed = null;
    }

    if (parsed?.user?.name) {
      setDisplayName(parsed.user.name);
    }

    const token = getToken();

    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    const headers = {
      Authorization: `Bearer ${token}`,
    };

    async function loadDashboard() {
      try {
        const [profileRes, medicineRes, statsRes] = await Promise.all([
          fetch("/api/pharmacy/me", { headers }),
          fetch("/api/pharmacy/medicines", { headers }),
          fetch("/api/pharmacy/dashboard/stats", { headers }),
        ]);

        if (profileRes.ok) {
          const data = await profileRes.json();
          setDisplayName(data?.profile?.name || "");
          setAvatarUrl(data?.profile?.avatar_url || "");
        }

        if (medicineRes.ok) {
          const data = await medicineRes.json();
          setMedicines(data?.medicines || []);
        }

        if (statsRes.ok) {
          const data = await statsRes.json();
          setStats(data || {});
        }
      } catch (error) {
        console.error("Pharmacy dashboard load failed:", error);
      }
    }

    loadDashboard();
  }, [navigate]);

  const filteredMedicines = useMemo(() => {
    const q = search.toLowerCase().trim();

    if (!q) return medicines;

    return medicines.filter((medicine) => {
      const text = `${medicine.name || ""} ${medicine.company_name || ""
        }`.toLowerCase();

      return text.includes(q);
    });
  }, [medicines, search]);

  const handleLogout = () => {
    localStorage.removeItem("auth");
    localStorage.removeItem("token");
    sessionStorage.removeItem("auth");
    sessionStorage.removeItem("token");
    navigate("/", { replace: true });
  };

  const openMedicineEditor = (medicine) => {
    setSelectedMedicine(medicine);

    setEditForm({
      name: medicine.name || "",
      company_name: medicine.company_name || "",
      price_per_piece: medicine.price_per_piece || "",
      stock: medicine.stock || "",
    });

    setEditPreview(medicine.image || "");
    setEditImage(null);
  };

  const closeMedicineEditor = () => {
    setSelectedMedicine(null);
    setEditImage(null);
    setEditPreview("");
  };

  const onEditChange = (e) => {
    const { name, value } = e.target;

    setEditForm((s) => ({
      ...s,
      [name]: value,
    }));
  };

  const onEditImageChange = (e) => {
    const file = e.target.files?.[0] || null;

    setEditImage(file);

    if (file) {
      setEditPreview(URL.createObjectURL(file));
    }
  };

  const updateMedicine = async () => {
    const token = getToken();

    try {
      const fd = new FormData();

      fd.append("name", editForm.name);
      fd.append("company_name", editForm.company_name);
      fd.append("price_per_piece", editForm.price_per_piece);
      fd.append("stock", editForm.stock);

      if (editImage) {
        fd.append("image", editImage);
      }

      const res = await fetch(`/api/medicine/${selectedMedicine.id}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: fd,
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data?.error || "মেডিসিন আপডেট করা যায়নি");
        return;
      }

      setMedicines((list) =>
        list.map((item) =>
          item.id === selectedMedicine.id
            ? {
              ...item,
              ...editForm,
              image: data.image || item.image,
            }
            : item
        )
      );

      closeMedicineEditor();
    } catch (error) {
      console.error(error);
      alert("সার্ভার সমস্যা হয়েছে");
    }
  };

  const deleteMedicine = async () => {
    const sure = window.confirm("আপনি কি এই মেডিসিনটি ডিলিট করতে চান?");

    if (!sure) return;

    const token = getToken();

    try {
      const res = await fetch(`/api/medicine/${selectedMedicine.id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data?.error || "মেডিসিন ডিলিট করা যায়নি");
        return;
      }

      setMedicines((list) =>
        list.filter((item) => item.id !== selectedMedicine.id)
      );

      closeMedicineEditor();
    } catch (error) {
      console.error(error);
      alert("সার্ভার সমস্যা হয়েছে");
    }
  };

  const avatarSrc = avatarUrl || "/image/avatar-pharmacy.png";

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
              onClick={() => navigate("/pharmacy/add-medicine")}
              className="px-5 py-2 rounded-full bg-white text-[#0B3D56] font-bold hover:bg-[#E6EAEE]"
            >
              + মেডিসিন যোগ করুন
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

            <div
              role="button"
              tabIndex={0}
              onClick={() => navigate("/pharmacy/profile")}
              onKeyDown={(e) =>
                e.key === "Enter" && navigate("/pharmacy/profile")
              }
              className="w-11 h-11 rounded-full ring-2 ring-blue-400 overflow-hidden cursor-pointer"
              title={displayName || "প্রোফাইল"}
            >
              <img
                className="w-full h-full object-cover"
                src={avatarSrc}
                alt="profile"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </div>
      </header>

      <div className="w-full bg-[#E6EAEE]/70 py-3 md:py-4 min-h-[calc(100vh-4rem)]">
        <div className="flex-1 mx-auto max-w-8xl px-24">
          <section className="rounded-3xl px-6 py-8 md:px-10 md:py-10 text-white bg-[#0E5F85] ring-1 ring-white/10 text-center shadow-xl">
            <h1 className="text-5xl font-extrabold leading-tight">
              ফার্মেসি ড্যাশবোর্ডে স্বাগতম, {displayName || "ফার্মেসি"}{" "}
              <span className="align-middle">👋</span>
            </h1>

            <p className="mt-2 text-lg text-white/90">
              আপনার মেডিসিন, স্টক এবং রোগীদের জন্য মেডিসিন availability পরিচালনা করুন
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-10">
              <button
                onClick={() => navigate("/pharmacy/add-medicine")}
                className="px-10 py-4 text-lg rounded-2xl bg-[#0B3D56] hover:bg-[#082e41] shadow-md"
              >
                মেডিসিন যোগ করুন
              </button>

              <button
                onClick={() => navigate("/pharmacy/medicines")}
                className="px-10 py-4 text-lg rounded-2xl bg-white text-[#0B3D56] hover:bg-[#E6EAEE] shadow-md font-bold"
              >
                সব মেডিসিন দেখুন
              </button>
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
            <div className="bg-white rounded-3xl p-6 shadow-xl ring-1 ring-black/5">
              <p className="text-[#5B6E7A] text-lg">মোট মেডিসিন</p>
              <h2 className="text-5xl font-extrabold text-[#0E5F85] mt-3">
                {stats.total_medicines || 0}
              </h2>
            </div>

            <div className="bg-white rounded-3xl p-6 shadow-xl ring-1 ring-black/5">
              <p className="text-[#5B6E7A] text-lg">কম স্টক</p>
              <h2 className="text-5xl font-extrabold text-red-600 mt-3">
                {stats.low_stock || 0}
              </h2>
            </div>

            <div className="bg-white rounded-3xl p-6 shadow-xl ring-1 ring-black/5">
              <p className="text-[#5B6E7A] text-lg">প্রেসক্রিপশন রিকোয়েস্ট</p>
              <h2 className="text-5xl font-extrabold text-green-700 mt-3">
                {stats.total_requests || 0}
              </h2>
            </div>
          </section>

          <section className="mt-6 bg-white rounded-3xl shadow-xl ring-1 ring-black/5 p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-[#0E5F85]">
                  মেডিসিন তালিকা
                </h2>
                <p className="text-[#5B6E7A]">
                  নাম বা কোম্পানি দিয়ে মেডিসিন খুঁজুন
                </p>
              </div>

              <input
                type="text"
                placeholder="মেডিসিন সার্চ করুন..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full md:w-96 h-13 rounded-2xl border border-[#C9D7E0] px-5 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-6 pb-10">
            {filteredMedicines.map((medicine) => (
              <div
                key={medicine.id}
                className="bg-white rounded-3xl shadow-xl ring-1 ring-black/5 overflow-hidden"
              >
                <div className="h-52 bg-[#F2F6F8]">
                  <img
                    src={medicine.image || "/image/medicine-placeholder.png"}
                    alt={medicine.name}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-2xl font-bold text-[#0E5F85]">
                        {medicine.name}
                      </h3>
                      <p className="text-[#5B6E7A] mt-1">
                        {medicine.company_name}
                      </p>
                    </div>

                    <span
                      className={`px-3 py-1 rounded-full text-sm font-bold ${Number(medicine.stock || 0) <= 10
                        ? "bg-red-100 text-red-700"
                        : "bg-green-100 text-green-700"
                        }`}
                    >
                      Stock: {medicine.stock}
                    </span>
                  </div>

                  <div className="mt-5 flex items-center justify-between">
                    <p className="text-3xl font-extrabold text-green-700">
                      ৳ {medicine.price_per_piece}
                    </p>

                    <button
                      onClick={() => openMedicineEditor(medicine)}
                      className="px-4 py-2 rounded-xl bg-[#0B3D56] text-white hover:bg-[#082e41]"
                    >
                      বিস্তারিত
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {filteredMedicines.length === 0 && (
              <div className="md:col-span-2 lg:col-span-3 bg-white rounded-3xl p-10 shadow-xl text-center">
                <h3 className="text-2xl font-bold text-[#0E5F85]">
                  কোনো মেডিসিন পাওয়া যায়নি
                </h3>
                <p className="text-[#5B6E7A] mt-2">
                  প্রথমে আপনার ফার্মেসির মেডিসিন যোগ করুন।
                </p>
              </div>
            )}
          </section>
        </div>
      </div>

      {selectedMedicine && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center px-4">
          <div className="bg-[#CAD3D2] rounded-3xl shadow-2xl max-w-3xl w-full overflow-hidden">
            <div className="bg-[#0E5F85] text-white px-6 py-5 flex items-center justify-between">
              <h2 className="text-3xl font-extrabold">
                মেডিসিন এডিট করুন
              </h2>

              <button
                type="button"
                onClick={closeMedicineEditor}
                className="text-3xl font-bold hover:text-red-200"
              >
                ×
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6">
              <div className="bg-white rounded-3xl overflow-hidden border border-[#0E5F85] p-4">
                <img
                  src={editPreview || "/image/medicine-placeholder.png"}
                  alt={selectedMedicine.name}
                  className="w-full h-80 object-cover rounded-2xl"
                />


                <div className="mt-4">
                  <label className="block text-[#0E5F85] font-bold mb-3 pl-1">
                    নতুন ছবি আপলোড করুন
                  </label>

                  <label className="w-full h-14 rounded-2xl bg-[#0B3D56] text-white font-bold flex items-center justify-center cursor-pointer hover:bg-[#082e41] transition">
                    ছবি নির্বাচন করুন

                    <input
                      type="file"
                      accept="image/*"
                      onChange={onEditImageChange}
                      className="hidden"
                    />
                  </label>

                  {editImage && (
                    <p className="mt-2 text-sm text-[#0E5F85] font-semibold">
                      {editImage.name}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-[#0E5F85] font-bold mb-2">
                    মেডিসিনের নাম
                  </label>
                  <input
                    name="name"
                    value={editForm.name}
                    onChange={onEditChange}
                    className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[#0E5F85] font-bold mb-2">
                    কোম্পানির নাম
                  </label>
                  <input
                    name="company_name"
                    value={editForm.company_name}
                    onChange={onEditChange}
                    className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[#0E5F85] font-bold mb-2">
                    প্রতি পিস মূল্য
                  </label>
                  <input
                    name="price_per_piece"
                    type="number"
                    value={editForm.price_per_piece}
                    onChange={onEditChange}
                    className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[#0E5F85] font-bold mb-2">
                    স্টক
                  </label>
                  <input
                    name="stock"
                    type="number"
                    value={editForm.stock}
                    onChange={onEditChange}
                    className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 outline-none"
                  />
                </div>

                <div className="flex gap-3 pt-3">
                  <button
                    type="button"
                    onClick={updateMedicine}
                    className="flex-1 h-14 rounded-2xl bg-[#0B3D56] text-white font-bold hover:bg-[#082e41]"
                  >
                    আপডেট করুন
                  </button>

                  <button
                    type="button"
                    onClick={deleteMedicine}
                    className="flex-1 h-14 rounded-2xl bg-red-600 text-white font-bold hover:bg-red-700"
                  >
                    ডিলিট করুন
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}