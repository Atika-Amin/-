// src/pages/PharmacyDashboard.jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { socket } from "../rtm/socket";

// Optional bell (won’t crash if missing)
let PharmacyNotificationBell = () => null;
try {
    // eslint-disable-next-line import/no-unresolved
    PharmacyNotificationBell =
        require("../components/PharmacyNotificationBell").default || PharmacyNotificationBell;
} catch { }

const API = (import.meta.env.VITE_API_BASE ?? import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

export default function PharmacyDashboard() {
    const navigate = useNavigate();

    // ---------- Auth & IDs ----------
    const auth =
        JSON.parse(localStorage.getItem("auth") || sessionStorage.getItem("auth") || "null") || null;
    const token = localStorage.getItem("token") || auth?.token || "";

    const PHARMACY_ID = useMemo(() => {
        if (auth?.user?.role === "pharmacist") {
            return auth?.user?.id || auth?.pharmacy_id || auth?.profile?.pharmacy_id || null;
        }
        return auth?.pharmacy_id || auth?.profile?.pharmacy_id || null;
    }, [auth]);

    useEffect(() => {
        if (!token || !PHARMACY_ID) navigate("/login", { replace: true });
    }, [token, PHARMACY_ID, navigate]);

    // ---------- UI State ----------
    const [avatarUrl, setAvatarUrl] = useState(auth?.profile?.avatar_url || auth?.user?.avatar_url || "");
    const [displayName, setDisplayName] = useState(auth?.profile?.name || auth?.user?.name || "");
    const [pharmacyName, setPharmacyName] = useState(
        auth?.profile?.name || auth?.user?.name || "ফার্মেসি"
    );
    const avatarSrc = avatarUrl || "/image/avatar-pharmacy.png";

    const [kpis, setKpis] = useState([
        { key: "pending", label: "পেন্ডিং প্রেসক্রিপশন", value: "০" },
        { key: "ready", label: "রেডি ফর পিকআপ", value: "০" },
        { key: "lowstock", label: "লো-স্টক আইটেম", value: "০" },
        { key: "revenue", label: "আজকের আয়", value: "৳০" },
    ]);
    const [incomingRx, setIncomingRx] = useState([]);
    const [inventory, setInventory] = useState([]);
    const [patientAlerts, setPatientAlerts] = useState([]);

    // ---------- Robust dedupe & abort handling ----------
    const initKeyRef = useRef("");
    const profileKeyRef = useRef("");
    const inflightRef = useRef(new Map());     // key -> Promise
    const lastRunRef = useRef(new Map());      // key -> timestamp
    const aborters = useRef(new Set());        // AbortController set
    const TTL_MS = 1200;                       // minimum gap between same call

    const runOnce = async (key, fn) => {
        const now = Date.now();
        const last = lastRunRef.current.get(key) || 0;

        if (now - last < TTL_MS) return inflightRef.current.get(key);
        if (inflightRef.current.has(key)) return inflightRef.current.get(key);

        const p = (async () => {
            try {
                return await fn();
            } finally {
                lastRunRef.current.set(key, Date.now());
                inflightRef.current.delete(key);
            }
        })();

        inflightRef.current.set(key, p);
        return p;
    };

    const fetchJSON = async (url, opts = {}) => {
        const ctrl = new AbortController();
        aborters.current.add(ctrl);
        try {
            const res = await fetch(url, { ...opts, signal: ctrl.signal });
            let data = null;
            try {
                data = await res.json();
            } catch {
                // non-JSON response
            }
            return { ok: res.ok, data, status: res.status };
        } catch (e) {
            // ignore unmount/abort; return a soft failure
            if (e?.name === "AbortError") return { ok: false, data: null, status: 499 };
            return { ok: false, data: null, status: 0 };
        } finally {
            aborters.current.delete(ctrl);
        }
    };

    useEffect(() => () => {
        // cancel in-flight requests on unmount
        aborters.current.forEach((c) => c.abort());
        aborters.current.clear();
    }, []);

    // ---------- Profile (StrictMode/HMR safe) ----------
    useEffect(() => {
        if (!PHARMACY_ID || !token) return;
        const key = `profile:${token}:${PHARMACY_ID}`;
        if (profileKeyRef.current === key) return;
        profileKeyRef.current = key;

        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        runOnce(key, async () => {
            // try primary alias
            let resp = await fetchJSON(`${API}/api/pharmacy/profile/${PHARMACY_ID}`, { headers });
            // fallback to /pharmacist alias if 404 (some installs use that route)
            if (!resp.ok && resp.status === 404) {
                resp = await fetchJSON(`${API}/api/pharmacist/profile/${PHARMACY_ID}`, { headers });
            }

            // Only force-login on 401/403. For other errors, keep seeded name.
            if (!resp.ok && (resp.status === 401 || resp.status === 403)) {
                navigate("/login", { replace: true });
                return;
            }
            if (!resp.ok || !resp.data?.ok || !resp.data.data) return;

            const d = resp.data.data;
            if (d.name) {
                setPharmacyName(d.name);
                setDisplayName(d.name);
            }
            if (d.avatar_url) setAvatarUrl(d.avatar_url);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [PHARMACY_ID, token]);

    // ---------- Data fetchers (wrapped with runOnce) ----------
    const fetchSummary = async () => {
        if (!token || !PHARMACY_ID) return;
        const key = `summary:${PHARMACY_ID}`;
        const headers = { Authorization: `Bearer ${token}` };

        return runOnce(key, async () => {
            const { ok, data } = await fetchJSON(
                `${API}/api/pharmacy/dashboard/summary?pharmacy_id=${encodeURIComponent(PHARMACY_ID)}`,
                { headers }
            );
            if (!ok || !data) return;

            if (data?.stats) {
                setKpis((prev) =>
                    prev.map((s) => {
                        if (s.key === "pending" && data.stats.pending != null)
                            return { ...s, value: String(data.stats.pending) };
                        if (s.key === "ready" && data.stats.ready != null)
                            return { ...s, value: String(data.stats.ready) };
                        if (s.key === "lowstock" && data.stats.lowstock != null)
                            return { ...s, value: String(data.stats.lowstock) };
                        if (s.key === "revenue" && data.stats.revenue_today != null)
                            return { ...s, value: `৳${Number(data.stats.revenue_today).toLocaleString("bn-BD")}` };
                        return s;
                    })
                );
            }

            setPatientAlerts(
                Array.isArray(data?.alerts)
                    ? data.alerts.map((a, i) => ({
                        id: a.id ?? i,
                        title: a.title || a.subject || "বার্তা",
                        status: a.unread ? "unread" : (a.is_read ? "read" : "unread"),
                        tags: a.tags || [],
                        created_at: a.created_at || null,
                    }))
                    : []
            );
        });
    };

    const fetchIncomingRx = async () => {
        if (!token || !PHARMACY_ID) return;
        const key = `incoming:${PHARMACY_ID}`;
        const headers = { Authorization: `Bearer ${token}` };

        return runOnce(key, async () => {
            const params = new URLSearchParams({
                pharmacy_id: String(PHARMACY_ID),
                status: "incoming",
                page: "1",
                pageSize: "10",
            });
            const { ok, data } = await fetchJSON(`${API}/api/pharmacy/prescriptions?${params.toString()}`, {
                headers,
            });
            if (!ok || !data) return;

            if (data?.ok && Array.isArray(data.data)) {
                setIncomingRx(
                    data.data.map((row, i) => ({
                        _id: row.id ?? i,
                        id: row.display_id || row.code || row.id || `#P-${i}`,
                        patient: row.patient || row.patient_name || "অজানা",
                        doctor: row.doctor || row.doctor_name || "অজানা",
                        items: (() => {
                            try {
                                const it = typeof row.items === "string" ? JSON.parse(row.items) : row.items;
                                return Array.isArray(it) ? it : [];
                            } catch {
                                return [];
                            }
                        })(),
                        time: row.created_at || row.time || "",
                        status: row.status || "pending",
                        total: row.total_amount ?? 0,
                    }))
                );
                const totalPending = typeof data.total === "number" ? data.total : data.data.length;
                setKpis((prev) =>
                    prev.map((s) => (s.key === "pending" ? { ...s, value: String(totalPending) } : s))
                );
            } else {
                setIncomingRx([]);
                setKpis((prev) => prev.map((s) => (s.key === "pending" ? { ...s, value: "০" } : s)));
            }
        });
    };

    const fetchInventory = async () => {
        if (!token || !PHARMACY_ID) return;
        const key = `inventory:${PHARMACY_ID}`;
        const headers = { Authorization: `Bearer ${token}` };

        return runOnce(key, async () => {
            const params = new URLSearchParams({
                pharmacy_id: String(PHARMACY_ID),
                page: "1",
                pageSize: "8",
                sortBy: "name",
            });
            const { ok, data } = await fetchJSON(`${API}/api/pharmacy/inventory?${params.toString()}`, {
                headers,
            });
            if (!ok || !data) return;

            if (data?.ok && Array.isArray(data.data)) {
                setInventory(
                    data.data.map((row, i) => ({
                        id: row.id ?? i,
                        name: row.name || row.generic_name || "Unnamed",
                        strength: row.strength || row.dose || "",
                        stock: typeof row.stock === "number" ? row.stock : Number(row.stock ?? 0),
                        min: typeof row.min === "number" ? row.min : Number(row.min ?? 0),
                        expiry: row.expiry_date?.slice?.(0, 10) || row.expiry || "",
                    }))
                );
                const low = data.data.filter((x) => Number(x.stock ?? 0) <= Number(x.min ?? 0)).length;
                setKpis((prev) => prev.map((s) => (s.key === "lowstock" ? { ...s, value: String(low) } : s)));
            } else {
                setInventory([]);
                setKpis((prev) => prev.map((s) => (s.key === "lowstock" ? { ...s, value: "০" } : s)));
            }
        });
    };

    // ---------- Initial loads (single guarded pass) ----------
    useEffect(() => {
        if (!token || !PHARMACY_ID) return;
        const key = `init:${token}:${PHARMACY_ID}`;
        if (initKeyRef.current === key) return;
        initKeyRef.current = key;

        fetchSummary();
        fetchIncomingRx();
        fetchInventory();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, PHARMACY_ID]);

    // ---------- Socket (dedupbed & safe) ----------
    useEffect(() => {
        if (!PHARMACY_ID) return;

        const onConnect = () => socket.emit("auth", { type: "pharmacy", id: PHARMACY_ID });
        const onRx = () => {
            fetchIncomingRx();
            fetchSummary();
        };
        const onInv = () => {
            fetchInventory();
            fetchSummary();
        };

        socket.off("connect", onConnect);
        socket.off("rx:new", onRx);
        socket.off("rx:updated", onRx);
        socket.off("inventory:low", onInv);

        socket.on("connect", onConnect);
        socket.on("rx:new", onRx);
        socket.on("rx:updated", onRx);
        socket.on("inventory:low", onInv);

        if (socket.connected) onConnect();

        return () => {
            socket.off("connect", onConnect);
            socket.off("rx:new", onRx);
            socket.off("rx:updated", onRx);
            socket.off("inventory:low", onInv);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [PHARMACY_ID, token]);

    // ---------- Actions ----------
    const headersAuth = token
        ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }
        : {};

    const verifyRx = async (id) => {
        try {
            const { data } = await fetchJSON(
                `${API}/api/pharmacy/prescriptions/${encodeURIComponent(id)}/verify`,
                { method: "POST", headers: headersAuth }
            );
            if (!data?.ok) alert(data?.error || "ভেরিফাই করা যায়নি");
            fetchIncomingRx();
            fetchSummary();
        } catch {
            alert("নেটওয়ার্ক সমস্যা");
        }
    };

    const rejectRx = async (id) => {
        try {
            const { data } = await fetchJSON(
                `${API}/api/pharmacy/prescriptions/${encodeURIComponent(id)}/reject`,
                { method: "POST", headers: headersAuth }
            );
            if (!data?.ok) alert(data?.error || "রিজেক্ট করা যায়নি");
            fetchIncomingRx();
            fetchSummary();
        } catch {
            alert("নেটওয়ার্ক সমস্যা");
        }
    };

    const notifyRx = async (id) => {
        try {
            const { data } = await fetchJSON(
                `${API}/api/pharmacy/prescriptions/${encodeURIComponent(id)}/notify`,
                { method: "POST", headers: headersAuth }
            );
            if (!data?.ok) alert(data?.error || "নোটিফাই করা যায়নি");
        } catch {
            alert("নেটওয়ার্ক সমস্যা");
        }
    };

    const labelPrint = (id) => {
        navigate(`/pharmacy/labels/${encodeURIComponent(id)}`);
    };

    const restockItem = (row) => {
        navigate(`/pharmacy/inventory/${encodeURIComponent(row.id)}/restock`, {
            state: { from: "/pharmacy" },
        });
    };
    const orderItem = (row) => {
        navigate(`/pharmacy/purchase/new?item=${encodeURIComponent(row.id)}`, {
            state: { from: "/pharmacy" },
        });
    };
    const editItem = (row) => {
        navigate(`/pharmacy/inventory/${encodeURIComponent(row.id)}/edit`, {
            state: { from: "/pharmacy" },
        });
    };

    const handleLogout = () => {
        try {
            localStorage.removeItem("auth");
            localStorage.removeItem("token");
            sessionStorage.removeItem("auth");
            sessionStorage.removeItem("token");
        } catch { }
        navigate("/", { replace: true });
    };

    // ---------- UI ----------
    return (
        <div className="font-sans text-gray-800 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4]">
            {/* NAVBAR */}
            <header className="sticky top-0 z-40 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] text-white">
                <div className="mx-auto max-w-8xl px-24 h-16 flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                        <img src="/image/logo1.png" alt="স্বাস্থ্যসহায়" className="h-10 w-9" />
                        <span className="font-bold text-3xl">স্বাস্থ্যসহায়</span>
                    </div>

                    <div className="flex items-center gap-4">
                        {PHARMACY_ID && token && (
                            <PharmacyNotificationBell pharmacyId={PHARMACY_ID} token={token} />
                        )}

                        <button
                            onClick={handleLogout}
                            className="p-2 rounded-full hover:bg-white/10"
                            aria-label="লগ আউট"
                            title="লগ আউট"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                                <polyline points="16 17 21 12 16 7" />
                                <line x1="21" y1="12" x2="9" y2="12" />
                            </svg>
                        </button>

                        <div
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                                PHARMACY_ID &&
                                navigate(`/pharmacy/profile/${PHARMACY_ID}`, { state: { from: "/pharmacy" } })
                            }
                            onKeyDown={(e) =>
                                e.key === "Enter" &&
                                PHARMACY_ID &&
                                navigate(`/pharmacy/profile/${PHARMACY_ID}`, { state: { from: "/pharmacy" } })
                            }
                            className="w-9 h-9 rounded-full ring-2 ring-blue-400 overflow-hidden cursor-pointer shadow-sm shadow-black/10"
                            title={displayName || "প্রোফাইল"}
                        >
                            <img className="w-9 h-9 object-cover" src={avatarSrc} alt="profile" referrerPolicy="no-referrer" />
                        </div>
                    </div>
                </div>
            </header>

            {/* HERO + ACTIONS + KPIs */}
            <div className="w-full bg-[#E6EAEE]/70 py-3 md:py-4">
                <div className="flex-1 mx-auto max-w-8xl px-24">
                    {/* Name */}
                    <section className="rounded-3xl px-6 py-8 md:px-10 md:py-10 text-white bg-[#0E5F85] ring-1 ring-white/10 shadow-lg shadow-black/20 text-center">
                        <h1 className="text-4xl md:text-4xl font-extrabold leading-tight">
                            {pharmacyName || "ফার্মেসি"}
                        </h1>

                        


                    </section>

                    {/* KPI cards just below buttons */}
                        <div className="xl:col-span-2 mt-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
                            {kpis.map((s) => (
                                <div
                                    key={s.key}
                                    className="rounded-2xl bg-[#0E5F85] text-white ring-1 ring-white/10
                 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20
                 transition-shadow h-[110px] min-w-[160px]
                 flex flex-col items-center justify-center text-center px-3"
                                >
                                    <div className="text-xs sm:text-sm font-semibold  text-white leading-tight whitespace-nowrap">
                                        {s.label}
                                    </div>
                                    <div className="mt-1 text-2xl sm:text-3xl font-semibold tracking-wide text-white">
                                        {s.value}
                                    </div>
                                </div>
                            ))}
                        </div>
                </div>
            </div>

            {/* MAIN */}
            <main className="flex-1 mx-auto max-w-8xl px-24 py-6">
                <section className="mt-6 grid grid-cols-1 xl:grid-cols-2 gap-6">

                    {/* 4 buttons — same size as KPI cards */}
                    <div className="xl:col-span-2 mt-2 grid grid-cols-2 sm:grid-cols-4 gap-4">
                        {[
                            { label: "স্ক্যান প্রেসক্রিপশন", to: "/pharmacy/scan" },
                            { label: "নতুন অর্ডার", to: "/pharmacy/new-rx" },
                            { label: "স্টক যোগ", to: "/pharmacy/inventory" },
                            { label: "ডেলিভারি কিউ", to: "/pharmacy/procure" },
                        ].map((b) => (
                            <button
                                key={b.to}
                                onClick={() => navigate(b.to)}
                                className="h-[110px] min-w-[160px] w-full
                 rounded-2xl bg-[#E6EAEE]/70 ring-1 ring-white/10
                 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20
                 transition-all flex items-center justify-center text-center px-3
                 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0E5F85]/50"
                            >
                                <span className="text-sm sm:text-base font-semibold text-[#0E5F85]">
                                    {b.label}
                                </span>
                            </button>
                        ))}
                    </div>


                    {/* Incoming Prescriptions */}
                    <div className="xl:col-span-2 bg-[#E6EAEE]/70 rounded-2xl p-5 border border-gray-100 ring-1 ring-black/5 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20 transition-shadow">
                        <div className="flex items-center justify-between">
                            <h3 className="font-semibold">💊 ইনকামিং প্রেসক্রিপশন</h3>
                            <button
                                className="text-sm px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200"
                                onClick={() => navigate("/manage/prescriptions")}
                            >
                                সব দেখুন
                            </button>
                        </div>



                        <ul className="mt-3 space-y-3">
                            {incomingRx.map((p, idx) => (
                                <li
                                    key={p._id ?? idx}
                                    className="p-4 rounded-xl border hover:bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm shadow-black/5 hover:shadow-md hover:shadow-black/10 transition-shadow"
                                >
                                    <div className="text-left text-sm sm:text-base">
                                        <span className="font-semibold">
                                            {idx + 1}. {p.id}
                                        </span>{" "}
                                        — রোগী: {p.patient} — ডাক্তার: {p.doctor} — {p.time?.slice?.(11, 16) || ""}
                                        {" — ৳"}{Number(p.total || 0).toLocaleString("bn-BD")}
                                        {p.items?.length ? ` — ${p.items.length} আইটেম` : ""}
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        <button className="px-3 py-1.5 rounded-full bg-[#0E5F85] text-white hover:bg-[#0C5071] text-sm" onClick={() => verifyRx(p._id)}>ভেরিফাই</button>
                                        <button className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-sm" onClick={() => rejectRx(p._id)}>রিজেক্ট</button>
                                        <button className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-sm" onClick={() => notifyRx(p._id)}>নোটিফাই</button>
                                        <button className="px-3 py-1.5 rounded-full bg-[#0E5F85] text-white hover:bg-[#0C5071] text-sm" onClick={() => labelPrint(p._id)}>লেবেল প্রিন্ট</button>
                                    </div>
                                </li>
                            ))}

                            {incomingRx.length === 0 && (
                                <li className="p-6 rounded-xl border text-center text-gray-500 shadow-sm shadow-black/5">
                                    কোনো প্রেসক্রিপশন অপেক্ষমান নেই।
                                </li>
                            )}
                        </ul>
                    </div>



                    {/* Inventory Management */}
                    <div className="xl:col-span-2 bg-[#E6EAEE]/70 rounded-2xl p-5 border border-gray-100 ring-1 ring-black/5 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20 transition-shadow">
                        <div className="flex items-center justify-between mb-2">
                            <h3 className="font-semibold">📦 ইনভেন্টরি ম্যানেজমেন্ট</h3>
                            <div className="flex gap-2">
                                <button className="text-sm px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200" onClick={() => navigate("/pharmacy/inventory")}>
                                    স্টক যোগ
                                </button>
                                <button className="text-sm px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200" onClick={() => navigate("/pharmacy/procure")}>
                                    ডেলিভারি কিউ
                                </button>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="min-w-full text-sm">
                                <thead>
                                    <tr className="text-left text-gray-600">
                                        <th className="py-2 pr-3">ওষুধের নাম</th>
                                        <th className="py-2 pr-3">শক্তি</th>
                                        <th className="py-2 pr-3">স্টক</th>
                                        <th className="py-2 pr-3">মিনিমাম</th>
                                        <th className="py-2 pr-3">মেয়াদ</th>
                                        <th className="py-2">অ্যাকশন</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {inventory.map((row, i) => {
                                        const isLow = Number(row.stock) <= Number(row.min);
                                        return (
                                            <tr key={row.id ?? i} className={`border-t ${isLow ? "bg-red-50/40" : ""}`}>
                                                <td className="py-2 pr-3">{row.name}</td>
                                                <td className="py-2 pr-3">{row.strength}</td>
                                                <td className="py-2 pr-3">{row.stock}</td>
                                                <td className="py-2 pr-3">{row.min}</td>
                                                <td className="py-2 pr-3">{row.expiry}</td>
                                                <td className="py-2">
                                                    <div className="flex flex-wrap gap-2">
                                                        <button className="px-3 py-1.5 rounded-full bg-[#0E5F85] text-white hover:bg-[#0C5071]" onClick={() => restockItem(row)}>রিস্টক</button>
                                                        <button className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200" onClick={() => orderItem(row)}>অর্ডার</button>
                                                        <button className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200" onClick={() => editItem(row)}>এডিট</button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {inventory.length === 0 && (
                                        <tr>
                                            <td className="py-6 text-center text-gray-500" colSpan={6}>
                                                ইনভেন্টরিতে কোনো আইটেম নেই।
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Today’s Summary (placeholder) */}
                    <div className="bg-[#E6EAEE]/70 rounded-2xl p-5 border border-gray-100 ring-1 ring-black/5 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20 transition-shadow">
                        <h3 className="font-semibold mb-3">📅 আজকের সারাংশ</h3>
                        <ol className="list-decimal pl-6 space-y-2 text-sm">
                            <li>মিনিট/ঘণ্টা ভিত্তিক অর্ডার বার চার্ট (প্লেসহোল্ডার)</li>
                            <li>ডোজ চার্ট: Rx বনাম OTC আইটেম অনুপাত</li>
                            <li>শীর্ষ ৫ বিক্রিত / শীর্ষ ৫ লো-স্টক</li>
                        </ol>
                        <button
                            className="mt-4 px-4 py-2 rounded-full bg-[#0E5F85] text-white hover:bg-[#0C5071] text-sm"
                            onClick={() => navigate("/pharmacy/reports/today")}
                        >
                            পূর্ণ রিপোর্ট দেখুন
                        </button>
                    </div>

                    {/* Patient Messages */}
                    <div className="bg-[#E6EAEE]/70 rounded-2xl p-5 border border-gray-100 ring-1 ring-black/5 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20 transition-shadow">
                        <h3 className="font-semibold mb-3">🗣️ রোগীর বার্তা</h3>
                        <ul className="space-y-3">
                            {patientAlerts.map((a, i) => (
                                <li key={a.id ?? i} className="p-4 rounded-xl border flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                        {a.status === "unread" && (
                                            <span className="inline-flex items-center justify-center text-xs font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 ring-1 ring-blue-200">
                                                Unread
                                            </span>
                                        )}
                                        <div className="text-sm">
                                            <div className="font-medium">{a.title}</div>
                                            {a.created_at && (
                                                <div className="text-xs text-gray-500">
                                                    {new Date(a.created_at).toLocaleString()}
                                                </div>
                                            )}
                                            {Array.isArray(a.tags) && a.tags.length > 0 && (
                                                <div className="text-xs text-gray-600">ট্যাগ: {a.tags.join(", ")}</div>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-sm"
                                        onClick={() => navigate(`/pharmacy/messages/${encodeURIComponent(a.id ?? i)}`)}
                                    >
                                        বিস্তারিত
                                    </button>
                                </li>
                            ))}
                            {patientAlerts.length === 0 && (
                                <li className="p-6 rounded-xl border text-center text-gray-500">
                                    কোনো বার্তা নেই।
                                </li>
                            )}
                        </ul>
                    </div>
                </section>
            </main>

            {/* Footer */}
            <footer className="bg-[#0E5F85] text-white text-center text-sm py-4 px-4">
                © ২০২৫ স্বাস্থ্যসহায় | সব তথ্য কেবল সহায়ক হিসেবে প্রদান করা হয়। সঠিক চিকিৎসার জন্য সর্বদা নিবন্ধিত চিকিৎসকের পরামর্শ নিন।
            </footer>

            {/* Floating shortcuts */}
            <div className="fixed bottom-6 right-6 flex flex-col gap-3">
                <button
                    onClick={() => navigate("/pharmacy/inventory")}
                    className="shadow-xl rounded-full px-5 py-3 bg-teal-600 text-white font-semibold hover:bg-teal-700"
                >
                    📦 ইনভেন্টরি
                </button>
            </div>
        </div>
    );
}
