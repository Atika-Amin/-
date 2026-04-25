// pages/ManageAdmissions.jsx
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const API = import.meta.env.VITE_API_BASE || "";

export default function ManageAdmissions() {
  const navigate = useNavigate();
  const auth = JSON.parse(localStorage.getItem("auth") || "null");
  const token = auth?.token;
  const HOSPITAL_ID =
    auth?.hospital_id ??
    auth?.user?.hospital_id ??
    auth?.profile?.hospital_id ??
    auth?.org?.hospital_id ?? 1;

  const [admissions, setAdmissions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);

  // Modal form state
  const [lookup, setLookup] = useState(""); // name/phone/email search
  const [searchResults, setSearchResults] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);

  const [patientForm, setPatientForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    blood_group: "",
  });
  const [admitForm, setAdmitForm] = useState({
    ward: "",
    bed_no: "",
    admitted_at: "", // optional ISO (YYYY-MM-DDTHH:mm)
  });

  // Fetch admissions
  useEffect(() => {
    const controller = new AbortController();

    (async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          hospital_id: String(HOSPITAL_ID),
          active: "1",
          page: String(page),
          pageSize: String(pageSize),
        });
        const res = await fetch(`${API}/api/hospital/admissions?${params.toString()}`, {
          signal: controller.signal,
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const j = await res.json();
        if (j.ok) {
          setAdmissions(j.data);
          setTotal(j.total);
          setTotalPages(j.totalPages);
        }
      } catch (e) {
        if (e.name !== "AbortError") console.error(e);
      } finally {
        setLoading(false);
      }
    })();

    return () => controller.abort();
  }, [API, HOSPITAL_ID, token, page, pageSize]);

  // Patient search (debounced by user action: click Search)
  const runSearch = async () => {
    if (!lookup.trim()) {
      setSearchResults([]);
      return;
    }
    try {
      const params = new URLSearchParams({ q: lookup.trim() });
      const r = await fetch(`${API}/api/patients/search?${params.toString()}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const j = await r.json();
      if (j.ok) setSearchResults(j.data || []);
    } catch (e) {
      console.error(e);
    }
  };

  const resetModal = () => {
    setLookup("");
    setSearchResults([]);
    setSelectedPatient(null);
    setPatientForm({ name: "", phone: "", email: "", address: "", blood_group: "" });
    setAdmitForm({ ward: "", bed_no: "", admitted_at: "" });
  };

  const openModal = () => {
    resetModal();
    setCreateOpen(true);
  };

  const createAdmission = async () => {
    // validation minimal
    if (!admitForm.ward || !admitForm.bed_no) {
      alert("ওয়ার্ড ও বেড নাম্বার দিন");
      return;
    }

    // payload: either selectedPatient.id OR patientForm (if name present)
    const payload = {
      hospital_id: HOSPITAL_ID,
      ward: admitForm.ward,
      bed_no: admitForm.bed_no,
      admitted_at: admitForm.admitted_at || undefined,
    };

    if (selectedPatient?.id) {
      payload.patient_user_id = selectedPatient.id;
    } else if (patientForm.name) {
      payload.patient = {
        name: patientForm.name,
        phone: patientForm.phone || undefined,
        email: patientForm.email || undefined,
        address: patientForm.address || undefined,
        blood_group: patientForm.blood_group || undefined,
      };
    } else if (lookup) {
      // if user typed phone/email only without selecting or filling name,
      // pass raw phone/email so backend can try to match existing
      if (lookup.includes("@")) payload.email = lookup.trim();
      else payload.phone = lookup.trim();
    } else {
      alert("রোগীর তথ্য নির্বাচন/ভর্তি করুন");
      return;
    }

    try {
      const r = await fetch(`${API}/api/hospital/admissions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      const j = await r.json();
      if (j.ok) {
        setCreateOpen(false);
        // refresh list
        setPage(1);
        // quick refetch
        const params = new URLSearchParams({
          hospital_id: String(HOSPITAL_ID),
          active: "1",
          page: "1",
          pageSize: String(pageSize),
        });
        const res = await fetch(`${API}/api/hospital/admissions?${params.toString()}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const json = await res.json();
        if (json.ok) {
          setAdmissions(json.data);
          setTotal(json.total);
          setTotalPages(json.totalPages);
        }
      } else {
        alert(j.error || "ভর্তি করা যায়নি");
      }
    } catch (e) {
      console.error(e);
      alert("ভর্তি করা যায়নি");
    }
  };

  const discharge = async (id) => {
    if (!confirm("রোগী ছাড়প্রাপ্ত করবেন?")) return;
    try {
      const r = await fetch(`${API}/api/hospital/admissions/${id}/discharge`, {
        method: "PATCH",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const j = await r.json();
      if (j.ok) {
        // remove from active list
        setAdmissions((prev) => prev.filter((x) => x.id !== id));
        setTotal((t) => Math.max(0, t - 1));
      } else {
        alert(j.error || "ছাড়প্রাপ্ত করা যায়নি");
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <main className="flex-1 mx-auto max-w-8xl px-24 py-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold">🏥 ভর্তিকরণ ব্যবস্থাপনা</h2>
        <button
          className="text-sm px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200"
          onClick={openModal}
        >
          নতুন ভর্তি
        </button>
      </div>

      {/* Admissions list card (theme: same as Pharmacy) */}
      <div className="mt-4 bg-white rounded-2xl p-5 shadow border border-gray-100">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">বর্তমানে ভর্তিকৃত রোগী</h3>
        </div>

        <ul className="mt-3 space-y-3">
          {loading && (
            <li className="p-4 rounded-xl border text-gray-500">লোডিং…</li>
          )}

          {!loading && admissions.length === 0 && (
            <li className="p-4 rounded-xl border text-gray-500 text-center">
              কোনো রোগী বর্তমানে ভর্তি নেই
            </li>
          )}

          {!loading &&
            admissions.map((r, idx) => (
              <li
                key={r.id}
                className="p-4 rounded-xl border hover:bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <button
                  className="text-left text-sm sm:text-base"
                  onClick={() =>
                    navigate(`/manage/admissions/${encodeURIComponent(r.id)}`)
                  }
                >
                  <span className="font-semibold">
                    {idx + 1}. {r.name}
                  </span>{" "}
                  — ওয়ার্ড: {r.ward} — বেড: {r.bed_no} — ভর্তি:{" "}
                  {new Date(r.admitted_at).toLocaleString()}
                </button>
                <div className="flex gap-2">
                  <button
                    className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-sm"
                    onClick={() =>
                      navigate(`/manage/admissions/${encodeURIComponent(r.id)}`)
                    }
                  >
                    বিস্তারিত
                  </button>
                  <button
                    className="px-3 py-1.5 rounded-full bg-blue-700 text-white hover:bg-blue-800 text-sm"
                    onClick={() => discharge(r.id)}
                  >
                    ছাড়প্রাপ্ত
                  </button>
                </div>
              </li>
            ))}
        </ul>

        {/* Pager */}
        <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
          <div>মোট {total} জন</div>
          <div className="flex items-center gap-2">
            <button
              className="px-3 py-1.5 rounded-full bg-gray-100 disabled:opacity-50"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              পূর্ববর্তী
            </button>
            <span>
              পেজ {page} / {totalPages}
            </span>
            <button
              className="px-3 py-1.5 rounded-full bg-gray-100 disabled:opacity-50"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              পরবর্তী
            </button>
          </div>
        </div>
      </div>

      {/* Admit modal */}
      {createOpen && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="bg-white rounded-2xl p-6 w-full max-w-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-semibold mb-3">নতুন ভর্তি</h4>

            {/* Patient lookup */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="md:col-span-2">
                <label className="block text-sm text-gray-600 mb-1">
                  সার্চ (নাম/ফোন/ইমেইল)
                </label>
                <input
                  className="w-full rounded-lg border-gray-300 focus:border-[#1878A9] focus:ring-2"
                  placeholder="উদা: 01XXXXXXXXX বা name@mail.com"
                  value={lookup}
                  onChange={(e) => setLookup(e.target.value)}
                />
              </div>
              <div className="flex items-end">
                <button
                  className="w-full text-sm px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200"
                  onClick={runSearch}
                >
                  সার্চ
                </button>
              </div>
            </div>

            {/* Search results */}
            {searchResults.length > 0 && (
              <div className="mt-3 border rounded-xl">
                <ul className="divide-y">
                  {searchResults.map((p) => (
                    <li
                      key={p.id}
                      className={`p-3 cursor-pointer hover:bg-gray-50 ${
                        selectedPatient?.id === p.id ? "bg-gray-50" : ""
                      }`}
                      onClick={() => setSelectedPatient(p)}
                    >
                      <div className="font-medium">{p.name}</div>
                      <div className="text-sm text-gray-600">
                        {p.phone || "-"} — {p.email || "-"} — {p.blood_group || "-"}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* OR create new patient */}
            <div className="mt-4">
              <div className="text-sm text-gray-600 mb-1">
                অথবা নতুন রোগীর তথ্য দিন:
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  className="w-full rounded-lg border-gray-300"
                  placeholder="নাম *"
                  value={patientForm.name}
                  onChange={(e) => setPatientForm({ ...patientForm, name: e.target.value })}
                />
                <input
                  className="w-full rounded-lg border-gray-300"
                  placeholder="ফোন"
                  value={patientForm.phone}
                  onChange={(e) => setPatientForm({ ...patientForm, phone: e.target.value })}
                />
                <input
                  className="w-full rounded-lg border-gray-300"
                  placeholder="ইমেইল"
                  value={patientForm.email}
                  onChange={(e) => setPatientForm({ ...patientForm, email: e.target.value })}
                />
                <input
                  className="w-full rounded-lg border-gray-300"
                  placeholder="রক্তের গ্রুপ (যেমন O+)"
                  value={patientForm.blood_group}
                  onChange={(e) => setPatientForm({ ...patientForm, blood_group: e.target.value })}
                />
                <input
                  className="md:col-span-2 w-full rounded-lg border-gray-300"
                  placeholder="ঠিকানা"
                  value={patientForm.address}
                  onChange={(e) => setPatientForm({ ...patientForm, address: e.target.value })}
                />
              </div>
            </div>

            {/* Admission details */}
            <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                className="w-full rounded-lg border-gray-300"
                placeholder="ওয়ার্ড *"
                value={admitForm.ward}
                onChange={(e) => setAdmitForm({ ...admitForm, ward: e.target.value })}
              />
              <input
                className="w-full rounded-lg border-gray-300"
                placeholder="বেড *"
                value={admitForm.bed_no}
                onChange={(e) => setAdmitForm({ ...admitForm, bed_no: e.target.value })}
              />
              <input
                type="datetime-local"
                className="w-full rounded-lg border-gray-300"
                value={admitForm.admitted_at}
                onChange={(e) => setAdmitForm({ ...admitForm, admitted_at: e.target.value })}
              />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200"
                onClick={() => setCreateOpen(false)}
              >
                বাতিল
              </button>
              <button
                className="px-4 py-2 rounded-xl bg-blue-700 text-white hover:bg-blue-800"
                onClick={createAdmission}
              >
                ভর্তি করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
