import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

function parseCsvLine(line) {
  const values = [];
  let current = "";
  let insideQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (char === '"' && insideQuotes && nextChar === '"') {
      current += '"';
      i++;
    } else if (char === '"') {
      insideQuotes = !insideQuotes;
    } else if (char === "," && !insideQuotes) {
      values.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  values.push(current.trim());
  return values;
}

function parseMedicineCsv(csvText) {
  const lines = csvText.split(/\r?\n/).filter((line) => line.trim());
  const rows = lines.slice(1);

  return rows
    .map((line) => {
      const cols = parseCsvLine(line);
      const priceText = cols[8] || "";
      const priceMatch = priceText.match(/৳\s*([0-9]+(?:\.[0-9]+)?)/);

      return {
        brandId: cols[0] || "",
        brandName: cols[1] || "",
        type: cols[2] || "",
        dosageForm: cols[4] || "",
        generic: cols[5] || "",
        strength: cols[6] || "",
        manufacturer: cols[7] || "",
        packageContainer: cols[8] || "",
        packageSize: cols[9] || "",
        price: priceMatch ? priceMatch[1] : "",
      };
    })
    .filter((item) => item.brandName);
}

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
  const [csvMedicines, setCsvMedicines] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [csvLoading, setCsvLoading] = useState(false);
  const [csvSummary, setCsvSummary] = useState(null);
  const [showCSVModal, setShowCSVModal] = useState(false);

  const suggestions = useMemo(() => {
    const q = form.name.toLowerCase().trim();
    if (!q) return [];

    return csvMedicines
      .filter((medicine) => {
        const text = `${medicine.brandName} ${medicine.generic} ${medicine.manufacturer}`.toLowerCase();
        return text.includes(q);
      })
      .slice(0, 8);
  }, [csvMedicines, form.name]);

  useEffect(() => {
    async function searchMedicine() {
      try {
        if (!form.name.trim()) {
          setCsvMedicines([]);
          return;
        }

        const res = await fetch(
          `http://localhost:4000/api/medicine-csv/search?q=${form.name}`
        );

        const data = await res.json();

        setCsvMedicines(
          data.map((item) => ({
            brandName: item.brand_name,
            manufacturer: item.manufacturer,
            price: item.price,
            generic: item.generic,
          }))
        );
      } catch (error) {
        console.error("medicine search error:", error);
      }
    }

    const timeout = setTimeout(() => {
      searchMedicine();
    }, 300);

    return () => clearTimeout(timeout);
  }, [form.name]);

  const getToken = () => {
    const rawAuth = localStorage.getItem("auth") || sessionStorage.getItem("auth");
    let parsed = null;

    try {
      parsed = rawAuth ? JSON.parse(rawAuth) : null;
    } catch {
      parsed = null;
    }

    return localStorage.getItem("token") || sessionStorage.getItem("token") || parsed?.token || "";
  };

  const onChange = (e) => {
    setForm((s) => ({ ...s, [e.target.name]: e.target.value }));
  };

  const selectMedicine = (medicine) => {
    setForm((s) => ({
      ...s,
      name: medicine.brandName || "",
      company_name: medicine.manufacturer || "",
      price_per_piece: medicine.price || "",
    }));

    setShowSuggestions(false);
  };

  const onImageChange = (e) => {
    const file = e.target.files?.[0] || null;
    setImage(file);
    setPreview(file ? URL.createObjectURL(file) : "");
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

      if (image) fd.append("image", image);

      const res = await fetch("/api/medicine/add", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });

      const data = await res.json();

      if (!res.ok) {
        setMsg(data?.error || "মেডিসিন যোগ করা যায়নি");
        return;
      }

      setMsg("মেডিসিন সফলভাবে যোগ হয়েছে ✅");
      setForm({ name: "", company_name: "", price_per_piece: "", stock: "" });
      setImage(null);
      setPreview("");
    } catch (error) {
      console.error(error);
      setMsg("সার্ভার সমস্যা হয়েছে");
    } finally {
      setLoading(false);
    }
  };

  const uploadCSV = async () => {
    if (!csvFile) {
      setMsg("CSV ফাইল নির্বাচন করুন");
      return;
    }

    const token = getToken();

    try {
      setCsvLoading(true);
      setMsg("");
      setCsvSummary(null);

      const fd = new FormData();
      fd.append("csv", csvFile);

      const res = await fetch("/api/pharmacy/upload-csv", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: fd,
      });

      const data = await res.json();

      if (!res.ok) {
        setMsg(data?.error || "CSV আপলোড করা যায়নি");
        return;
      }

      setCsvSummary(data.summary);
      setMsg("CSV সফলভাবে আপলোড হয়েছে ✅");
      setCsvFile(null);
    } catch (error) {
      console.error(error);
      setMsg("সার্ভার সমস্যা হয়েছে");
    } finally {
      setCsvLoading(false);
    }
  };

  return (
    <div className="font-sans text-gray-800 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] min-h-screen flex flex-col">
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

            {/* <button onClick={handleLogout} className="p-2 rounded-full hover:bg-white/10" aria-label="লগ আউট" title="লগ আউট">
              <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button> */}
          </div>
        </div>
      </header>

      <div className="w-full bg-[#E6EAEE]/70 py-3 md:py-4 flex-1 flex flex-col">
        <div className="flex-1 mx-auto max-w-8xl px-24 w-full">
          <section className="rounded-3xl px-6 py-8 md:px-10 md:py-10 text-white bg-[#0E5F85] ring-1 ring-white/10 text-center shadow-xl">
            <h1 className="text-5xl font-extrabold leading-tight">নতুন মেডিসিন যোগ করুন 💊</h1>

          </section>

          <main className="mt-6 flex-1">
            <div className="bg-[#CAD3D2] rounded-3xl p-6 shadow ring-1 ring-black/5">
              {msg && <div className="mb-5 bg-white rounded-2xl px-5 py-4 text-[#0E5F85] font-semibold">{msg}</div>}

              <form onSubmit={onSubmit} className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div className="relative">
                    <label className="block text-[#0E5F85] font-bold mb-2">মেডিসিনের নাম</label>
                    <div className="relative">
                      <input
                        name="name"
                        type="text"
                        value={form.name}
                        onChange={(e) => {
                          onChange(e);
                          setShowSuggestions(true);
                        }}
                        placeholder="যেমন: Napa"
                        required
                        className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                      />

                      {showSuggestions && suggestions.length > 0 && (
                        <div className="absolute z-50 top-16 left-0 w-full bg-white border border-[#0E5F85] rounded-2xl shadow-lg overflow-hidden max-h-72 overflow-y-auto">
                          {suggestions.map((medicine, index) => (
                            <button
                              type="button"
                              key={index}
                              onClick={() => selectMedicine(medicine)}
                              className="w-full text-left px-4 py-3 hover:bg-gray-100 border-b"
                            >
                              <div className="font-bold text-[#0E5F85]">
                                {medicine.brandName}
                              </div>

                              <div className="text-sm text-gray-600">
                                {medicine.manufacturer}
                              </div>

                              <div className="text-sm font-semibold text-green-700">
                                ৳ {medicine.price}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {showSuggestions && suggestions.length > 0 && (
                      <div className="absolute z-50 mt-2 w-full max-h-80 overflow-y-auto rounded-2xl bg-white border border-[#0E5F85] shadow-xl">
                        {suggestions.map((medicine) => (
                          <button
                            key={`${medicine.brandId}-${medicine.brandName}`}
                            type="button"
                            onMouseDown={() => selectMedicine(medicine)}
                            className="w-full text-left px-5 py-3 hover:bg-[#E6EAEE] border-b last:border-b-0"
                          >
                            <div className="font-bold text-[#0E5F85]">{medicine.brandName}</div>
                            <div className="text-sm text-[#2C4D5F]">
                              {medicine.generic} {medicine.strength ? `• ${medicine.strength}` : ""}
                            </div>
                            <div className="text-sm text-gray-600">
                              {medicine.manufacturer} {medicine.price ? `• ৳ ${medicine.price}` : ""}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[#0E5F85] font-bold mb-2">কোম্পানির নাম</label>
                    <input
                      name="company_name"
                      type="text"
                      value={form.company_name}
                      readOnly
                      placeholder="CSV থেকে অটো আসবে"
                      required
                      className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-gray-100 px-5 cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-[#0E5F85] font-bold mb-2">মূল্য</label>
                    <input
                      name="price_per_piece"
                      type="number"
                      value={form.price_per_piece}
                      readOnly
                      placeholder="CSV থেকে অটো আসবে"
                      className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-gray-100 px-5 cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="block text-[#0E5F85] font-bold mb-2">স্টক</label>
                    <input name="stock" type="number" min="0" value={form.stock} onChange={onChange} placeholder="যেমন: 100" required className="w-full h-14 rounded-2xl border border-[#0E5F85] bg-white px-5 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]" />
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="bg-white rounded-3xl p-5 border border-[#0E5F85]">
                    <label className="block text-[#0E5F85] font-bold mb-3">মেডিসিনের ছবি</label>
                    <label className="block border-2 border-dashed border-[#0E5F85] rounded-3xl p-6 text-center cursor-pointer hover:bg-[#F8FAFB]">
                      <input type="file" accept="image/*" onChange={onImageChange} className="hidden" />
                      {preview ? <img src={preview} alt="preview" className="w-full h-64 object-cover rounded-2xl" /> : <div><div className="text-5xl mb-3">📷</div><div className="font-bold text-[#0E5F85]">ছবি আপলোড করুন</div><div className="text-[#2C4D5F] text-sm mt-1">JPG, PNG, WEBP</div></div>}
                    </label>
                  </div>

                  <button type="submit" disabled={loading} className="w-full h-14 rounded-2xl bg-[#0B3D56] text-white font-bold text-lg hover:bg-[#082e41] disabled:opacity-60">
                    {loading ? "যোগ হচ্ছে..." : "মেডিসিন যোগ করুন"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCSVModal(true)}
                    className="w-full h-14 rounded-2xl bg-white text-[#0E5F85] font-bold ring-1 ring-[#0E5F85]/30 hover:bg-[#F8FAFB]"
                  >
                    CSV দিয়ে মেডিসিন আপলোড করুন
                  </button>

                </div>
              </form>
            </div>
          </main>


        </div>

      </div>
      <footer className="bg-[#0B3D56] text-white py-4 text-center shrink-0">
        <p className="text-sm font-medium">
          © ২০২৬ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত চিকিৎসকের পরামর্শ নিন।
        </p>
      </footer>

      {showCSVModal && (
  <div
    className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
    onClick={() => setShowCSVModal(false)}
  >
    <div
      className="w-full max-w-2xl bg-[#CAD3D2] rounded-[28px] shadow-2xl border border-white/60 p-6"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex justify-between items-center mb-5">
        <h3 className="text-3xl font-extrabold text-[#0E5F85]">
          CSV দিয়ে মেডিসিন আপলোড
        </h3>

        <button
          onClick={() => setShowCSVModal(false)}
          className="text-3xl font-bold text-[#0E5F85] hover:text-red-600"
        >
          ×
        </button>
      </div>

      <p className="text-[#2C4D5F] mb-4">
        Format: name, company_name, price_per_piece, stock
      </p>

      <label className="w-full h-16 rounded-2xl bg-[#0B3D56] text-white font-bold flex items-center justify-center cursor-pointer hover:bg-[#082e41] transition">
        CSV ফাইল নির্বাচন করুন

        <input
          type="file"
          accept=".csv"
          onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
          className="hidden"
        />
      </label>

      {csvFile && (
        <div className="mt-4 bg-white rounded-2xl p-4">
          <p className="font-semibold text-[#0E5F85]">
            {csvFile.name}
          </p>
        </div>
      )}

      <button
        type="button"
        onClick={uploadCSV}
        disabled={csvLoading}
        className="mt-5 w-full h-14 rounded-2xl bg-[#0B3D56] text-white font-bold hover:bg-[#082e41]"
      >
        {csvLoading ? "আপলোড হচ্ছে..." : "CSV আপলোড করুন"}
      </button>

      {csvSummary && (
        <div className="grid grid-cols-3 gap-3 mt-5">
          <div className="bg-green-100 rounded-2xl p-4 text-center">
            <div className="font-bold text-green-700">
              Added
            </div>
            <div className="text-2xl font-extrabold text-green-700">
              {csvSummary.added}
            </div>
          </div>

          <div className="bg-blue-100 rounded-2xl p-4 text-center">
            <div className="font-bold text-blue-700">
              Updated
            </div>
            <div className="text-2xl font-extrabold text-blue-700">
              {csvSummary.updated}
            </div>
          </div>

          <div className="bg-red-100 rounded-2xl p-4 text-center">
            <div className="font-bold text-red-700">
              Failed
            </div>
            <div className="text-2xl font-extrabold text-red-700">
              {csvSummary.failed}
            </div>
          </div>
        </div>
      )}
    </div>
  </div>
)}
    </div>
  );
}
