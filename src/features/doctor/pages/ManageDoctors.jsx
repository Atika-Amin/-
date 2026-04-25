// pages/ManageDoctors.jsx
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

const BRAND_PRIMARY = "#0E5F85";
const BRAND_HOVER   = "#156B97";

export default function ManageDoctors() {
  const navigate = useNavigate();

  // TODO: set from auth/session
  const HOSPITAL_ID = 1;

  // ---------- State ----------
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("active"); // active | inactive | all
  const [sortBy, setSortBy] = useState("name");   // name | created
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [doctors, setDoctors] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Keep existing modal/styling; assign is local-only for now
  const [assignModal, setAssignModal] = useState({ open: false, doctorId: null });

  // ---------- Fetch from backend ----------
  useEffect(() => {
    const controller = new AbortController();

    const run = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          hospital_id: String(HOSPITAL_ID),
          q: query,
          active: status,              // active | inactive | all
          page: String(page),
          pageSize: String(pageSize),
          sortBy,                      // name | created
        });

        const res = await fetch(`/api/hospital/doctors?${params.toString()}`, {
          signal: controller.signal,
        });
        const json = await res.json();

        if (json.ok) {
          setDoctors(json.data || []);
          setTotal(json.total || 0);
          setTotalPages(json.totalPages || 1);
        } else {
          console.error(json.error);
        }
      } catch (e) {
        if (e.name !== "AbortError") console.error(e);
      } finally {
        setLoading(false);
      }
    };

    run();
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [HOSPITAL_ID, query, status, page, pageSize, sortBy]);

  // Keep UX: when filters change, go back to page 1
  useEffect(() => {
    setPage(1);
  }, [query, status, sortBy, pageSize]);

  // ---------- Actions ----------
  const viewProfile = (id) => navigate(`/manage/doctors/${encodeURIComponent(id)}`);

  const toggleActive = async (id) => {
    // optimistic UI (no styling changes)
    setDoctors(prev =>
      prev.map(d => (d.id === id ? { ...d, active: d.active ? 0 : 1 } : d))
    );
    try {
      const r = await fetch(`/api/hospital/doctors/${id}/active`, { method: "PATCH" });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || "toggle failed");
    } catch (e) {
      // revert on failure
      setDoctors(prev =>
        prev.map(d => (d.id === id ? { ...d, active: d.active ? 0 : 1 } : d))
      );
    }
  };

  const assignPatient = (id) => setAssignModal({ open: true, doctorId: id });

  // ---------- UI (styling untouched) ----------
  return (
    <main className="flex-1 mx-auto max-w-8xl px-24 py-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-semibold">🩺 ডাক্তার ব্যবস্থাপনা</h2>
        <button
          onClick={() => navigate("/manage/doctors/new")}
          className="px-4 py-2 rounded-xl text-white"
          style={{ backgroundColor: BRAND_PRIMARY }}
          onMouseOver={(e) => (e.currentTarget.style.backgroundColor = BRAND_HOVER)}
          onMouseOut={(e) => (e.currentTarget.style.backgroundColor = BRAND_PRIMARY)}
        >
          নতুন ডাক্তার যোগ করুন
        </button>
      </div>

      {/* Filters (no styling changes) */}
      <section className="mt-4 bg-white rounded-2xl p-4 shadow border border-gray-100">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <div className="md:col-span-2">
            <label className="block text-sm text-gray-600 mb-1">সার্চ</label>
            <input
              className="w-full rounded-lg border-gray-300 focus:border-[#1878A9] focus:ring-2"
              placeholder="নাম, আইডি, স্পেশালিটি…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {/* dept / on-call removed in data, keep column count by leaving these selects out of DOM would change styling.
              To avoid styling changes to the filters row height/spacing, we keep two selects but disable them. */}
          <div>
            <label className="block text-sm text-gray-600 mb-1">ডিপার্টমেন্ট</label>
            <select className="w-full rounded-lg border-gray-300 focus:ring-2" disabled>
              <option>সকল</option>
            </select>
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">অন-কল</label>
            <select className="w-full rounded-lg border-gray-300 focus:ring-2" disabled>
              <option>সকল</option>
            </select>
          </div>
          <div>
            <label className="block text-sm text-gray-600 mb-1">স্ট্যাটাস</label>
            <select
              className="w-full rounded-lg border-gray-300 focus:ring-2"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="active">অ্যাকটিভ</option>
              <option value="inactive">ইনঅ্যাকটিভ</option>
              <option value="all">সকল</option>
            </select>
          </div>
        </div>

        {/* Row 2: sort + page size (unchanged) */}
        <div className="mt-3 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <label className="text-sm text-gray-600 self-center">সর্ট:</label>
            <select
              className="rounded-lg border-gray-300 focus:ring-2"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
            >
              <option value="name">নাম</option>
              <option value="created">সর্বশেষ আপডেট</option>
            </select>
          </div>
          <div className="flex gap-3">
            <label className="text-sm text-gray-600 self-center">পেজ সাইজ:</label>
            <select
              className="rounded-lg border-gray-300 focus:ring-2"
              value={pageSize}
              onChange={(e) => setPageSize(parseInt(e.target.value))}
            >
              {[10, 20, 50].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
        </div>
      </section>

      {/* Results */}
      <section className="mt-6">
        {/* Desktop table (styling identical; fill missing fields with “-” to avoid layout change) */}
        <div className="hidden md:block bg-white rounded-2xl shadow border border-gray-100 overflow-hidden">
          <table className="min-w-full">
            <thead className="bg-gray-50">
              <tr className="text-left text-sm text-gray-600">
                <th className="py-3 px-4">ডাক্তার</th>
                <th className="py-3 px-4">ডিপার্টমেন্ট</th>
                <th className="py-3 px-4">স্পেশালিটি</th>
                <th className="py-3 px-4">অন-কল</th>
                <th className="py-3 px-4">আজকের রোগী</th>
                <th className="py-3 px-4">স্ট্যাটাস</th>
                <th className="py-3 px-4 text-right">অ্যাকশন</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td className="py-6 px-4 text-gray-500" colSpan={7}>লোডিং…</td></tr>
              )}
              {!loading && doctors.length === 0 && (
                <tr><td className="py-6 px-4 text-gray-500" colSpan={7}>কোনো ডাক্তার পাওয়া যায়নি</td></tr>
              )}
              {!loading && doctors.map((d) => (
                <tr key={d.id} className="border-t text-sm">
                  <td className="py-3 px-4 font-medium">
                    {d.name}
                    <div className="text-xs text-gray-600">{d.phone || "-"}</div>
                    <div className="text-xs text-gray-600">{d.email || "-"}</div>
                  </td>
                  <td className="py-3 px-4">-</td>
                  <td className="py-3 px-4">-</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-600">
                      -
                    </span>
                  </td>
                  <td className="py-3 px-4">-</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${d.active ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"}`}>
                      {d.active ? "অ্যাকটিভ" : "ইনঅ্যাকটিভ"}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex justify-end gap-2">
                      <button
                        className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200"
                        onClick={() => viewProfile(d.id)}
                      >
                        প্রোফাইল
                      </button>
                      <button
                        className="px-3 py-1.5 rounded-full text-white"
                        style={{ backgroundColor: BRAND_PRIMARY }}
                        onMouseOver={(e) => (e.currentTarget.style.backgroundColor = BRAND_HOVER)}
                        onMouseOut={(e) => (e.currentTarget.style.backgroundColor = BRAND_PRIMARY)}
                        onClick={() => toggleActive(d.id)}
                      >
                        {d.active ? "ইনঅ্যাকটিভ করুন" : "অ্যাকটিভ করুন"}
                      </button>
                      <button
                        className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200"
                        onClick={() => assignPatient(d.id)}
                      >
                        অ্যাসাইন
                      </button>
                      <button
                        className={`px-3 py-1.5 rounded-full ${d.active ? "bg-red-600 text-white hover:bg-red-700" : "bg-green-600 text-white hover:bg-green-700"}`}
                        onClick={() => toggleActive(d.id)}
                      >
                        {d.active ? "ডিঅ্যাকটিভেট" : "অ্যাকটিভেট"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile cards (styling unchanged; show available fields) */}
        <div className="md:hidden space-y-3">
          {loading && <div className="text-gray-500">লোডিং…</div>}
          {!loading && doctors.length === 0 && <div className="text-gray-500">কোনো ডাক্তার পাওয়া যায়নি</div>}

          {!loading && doctors.map(d => (
            <div key={d.id} className="bg-white rounded-2xl p-4 shadow border border-gray-100">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-medium">{d.name}</div>
                  <div className="text-sm text-gray-600">{d.phone || "-"} — {d.email || "-"}</div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-xs ${d.active ? "bg-blue-100 text-blue-700" : "bg-amber-100 text-amber-700"}`}>
                  {d.active ? "অ্যাকটিভ" : "ইনঅ্যাকটিভ"}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">-</span>
                <span>তৈরির সময়: <b>{new Date(d.created_at).toLocaleDateString()}</b></span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200" onClick={() => viewProfile(d.id)}>প্রোফাইল</button>
                <button
                  className="px-3 py-1.5 rounded-full text-white"
                  style={{ backgroundColor: BRAND_PRIMARY }}
                  onMouseOver={(e) => (e.currentTarget.style.backgroundColor = BRAND_HOVER)}
                  onMouseOut={(e) => (e.currentTarget.style.backgroundColor = BRAND_PRIMARY)}
                  onClick={() => toggleActive(d.id)}
                >
                  {d.active ? "ইনঅ্যাকটিভ" : "অ্যাকটিভ"}
                </button>
                <button className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200" onClick={() => assignPatient(d.id)}>অ্যাসাইন</button>
                <button
                  className={`px-3 py-1.5 rounded-full ${d.active ? "bg-red-600 text-white hover:bg-red-700" : "bg-green-600 text-white hover:bg-green-700"}`}
                  onClick={() => toggleActive(d.id)}
                >
                  {d.active ? "ডিঅ্যাকটিভেট" : "অ্যাকটিভেট"}
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Pagination (unchanged) */}
        <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
          <div>মোট {total} জন</div>
          <div className="flex items-center gap-2">
            <button
              className="px-3 py-1.5 rounded-full bg-gray-100 disabled:opacity-50"
              disabled={page <= 1}
              onClick={() => setPage(p => Math.max(1, p - 1))}
            >
              পূর্ববর্তী
            </button>
            <span>পেজ {page} / {totalPages}</span>
            <button
              className="px-3 py-1.5 rounded-full bg-gray-100 disabled:opacity-50"
              disabled={page >= totalPages}
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            >
              পরবর্তী
            </button>
          </div>
        </div>
      </section>

      {/* Assign Modal (styling untouched; local only) */}
      {assignModal.open && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl">
            <h4 className="text-lg font-semibold">ডাক্তার অ্যাসাইন</h4>
            <p className="text-sm text-gray-600 mt-1">ডাক্তার আইডি: {assignModal.doctorId}</p>

            <div className="mt-4 space-y-3">
              <input className="w-full rounded-lg border-gray-300" placeholder="রোগীর আইডি" />
              <textarea className="w-full rounded-lg border-gray-300" rows={3} placeholder="নোট (ঐচ্ছিক)" />
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200" onClick={() => setAssignModal({ open: false, doctorId: null })}>
                বাতিল
              </button>
              <button
                className="px-4 py-2 rounded-xl text-white"
                style={{ backgroundColor: BRAND_PRIMARY }}
                onMouseOver={(e) => (e.currentTarget.style.backgroundColor = BRAND_HOVER)}
                onMouseOut={(e) => (e.currentTarget.style.backgroundColor = BRAND_PRIMARY)}
                onClick={() => setAssignModal({ open: false, doctorId: null })}
              >
                সংরক্ষণ
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
