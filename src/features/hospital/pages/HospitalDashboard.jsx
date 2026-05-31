import React, { useEffect, useState, useRef } from "react";
import HospitalNotificationBell from "../components/HospitalNotificationBell";
import { useNavigate } from "react-router-dom";
import { socket } from "../../../rtm/socket";

const API = import.meta.env.VITE_API_BASE || "";

function recentGuard(key, windowMs = 1500) {
  try {
    const k = `rf:${key}`;
    const now = Date.now();
    const last = Number(sessionStorage.getItem(k) || 0);
    if (now - last < windowMs) return true;
    sessionStorage.setItem(k, String(now));
  } catch {}
  return false;
}

export default function HospitalDashboard() {
  const navigate = useNavigate();
  const [assignModal, setAssignModal] = useState(false);

  const auth =
    JSON.parse(
      localStorage.getItem("auth") || sessionStorage.getItem("auth") || "null",
    ) || null;

  const token = localStorage.getItem("token") || auth?.token || "";

  const HOSPITAL_ID =
    auth?.user?.role === "hospital"
      ? auth?.user?.id ||
        auth?.hospital_id ||
        auth?.profile?.hospital_id ||
        null
      : auth?.hospital_id || auth?.profile?.hospital_id || null;

  useEffect(() => {
    if (!token || !HOSPITAL_ID) navigate("/login", { replace: true });
  }, [token, HOSPITAL_ID, navigate]);

  const [avatarUrl, setAvatarUrl] = useState("");
  const [displayName, setDisplayName] = useState("");
  const avatarSrc = avatarUrl || "/image/avatar-hospital.png";

  const [hospitalName, setHospitalName] = useState("");

  const [stats, setStats] = useState([
    { key: "doctors", label: "সক্রিয় ডাক্তার", value: "০ জন" },
    { key: "patients", label: "বর্তমানে ভর্তি রোগী", value: "০ জন" },
    { key: "beds", label: "খালি বেড", value: "০ / ০" },
    { key: "emergencies", label: "সক্রিয় জরুরি কেস", value: "০টি" },
  ]);

  const [appointmentRequests, setAppointmentRequests] = useState([]);
  const [activeDoctors, setActiveDoctors] = useState([]);
  const [emergencyCases, setEmergencyCases] = useState([]);
  const [admitted, setAdmitted] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);

  const ctrls = useRef([]);

  const fetchAppointmentRequests = async () => {
    if (!token || !HOSPITAL_ID) return;

    try {
      const headers = { Authorization: `Bearer ${token}` };

      const r = await fetch(
        `${API}/api/hospital/appointments/pending?hospital_id=${encodeURIComponent(
          HOSPITAL_ID,
        )}`,
        { headers },
      );

      const j = await r.json();

      if (j?.ok) {
        setAppointmentRequests(j.appointments || []);
      } else {
        setAppointmentRequests([]);
      }
    } catch (e) {
      console.error(e);
      setAppointmentRequests([]);
    }
  };

  const updateAppointmentStatus = async (appointmentId, status) => {
    try {
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      };

      const r = await fetch(
        `${API}/api/hospital/appointments/${appointmentId}/status`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({ status }),
        },
      );

      const j = await r.json();

      if (j?.ok) {
        fetchAppointmentRequests();
        fetchSummary();
      } else {
        alert(j?.error || "Failed to update appointment");
      }
    } catch (e) {
      console.error(e);
      alert("Failed to update appointment");
    }
  };

  useEffect(() => {
    if (!HOSPITAL_ID) return;

    const ac = new AbortController();
    ctrls.current.push(ac);

    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    (async () => {
      try {
        const r = await fetch(`${API}/api/hospital/profile/${HOSPITAL_ID}`, {
          headers,
          signal: ac.signal,
        });

        const j = await r.json();

        if (j?.ok && j.data) {
          setHospitalName(j.data.name || "");
          setAvatarUrl(j.data.avatar_url || "");
          if (j.data.name) setDisplayName(j.data.name);
        } else {
          navigate("/login", { replace: true });
        }
      } catch {}
    })();

    return () => ac.abort();
  }, [HOSPITAL_ID, token, navigate]);

  const fetchSummary = async () => {
    if (!token || !HOSPITAL_ID) return;
    if (recentGuard(`summary:${HOSPITAL_ID}`)) return;

    const ac = new AbortController();
    ctrls.current.push(ac);

    const headers = { Authorization: `Bearer ${token}` };

    try {
      const url = `${API}/api/hospital/dashboard/summary?hospital_id=${encodeURIComponent(
        HOSPITAL_ID,
      )}`;

      const res = await fetch(url, { headers, signal: ac.signal });
      if (!res.ok) return;

      const data = await res.json();

      if (data?.stats) {
        setStats((prev) =>
          prev.map((s) => {
            if (s.key === "doctors" && data.stats.doctors != null) {
              return { ...s, value: `${data.stats.doctors} জন` };
            }

            if (s.key === "patients" && data.stats.patients != null) {
              return { ...s, value: `${data.stats.patients} জন` };
            }

            if (s.key === "beds" && data.stats.beds_free) {
              return { ...s, value: data.stats.beds_free };
            }

            if (s.key === "emergencies" && data.stats.emergencies != null) {
              return { ...s, value: `${data.stats.emergencies} টি` };
            }

            return s;
          }),
        );
      }

      setEmergencyCases(
        Array.isArray(data?.emergencies)
          ? data.emergencies.map((r, i) => ({
              id: r.id || r.code || `#E-${r?.created_at || i}`,
              patient: r.patient || r.patient_name || "",
              reason: r.reason || "",
              status:
                r.status === "incoming"
                  ? "🚑 অ্যাম্বুলেন্স আসছে"
                  : r.status === "active"
                    ? "🏥 ভর্তি হয়েছে"
                    : r.status || "",
            }))
          : [],
      );

      setPrescriptions(
        Array.isArray(data?.prescriptions)
          ? data.prescriptions
              .map((r, i) => [
                r.id ?? i,
                r.id_display || r.id || i,
                r.patient || r.patient_name || "",
                r.drug || "",
                r.note || "",
              ])
              .map(([_id, id, patient, drug, note]) => ({
                _id,
                id,
                patient,
                drug,
                note,
              }))
          : [],
      );
    } catch {}
  };

  const fetchActiveDoctors = async () => {
    if (!token || !HOSPITAL_ID) return;
    if (recentGuard(`doctors:${HOSPITAL_ID}`)) return;

    const ac = new AbortController();
    ctrls.current.push(ac);

    const headers = { Authorization: `Bearer ${token}` };

    const params = new URLSearchParams({
      hospital_id: String(HOSPITAL_ID),
      active: "active",
      page: "1",
      pageSize: "5",
      sortBy: "name",
    });

    try {
      const r = await fetch(
        `${API}/api/hospital/doctors?${params.toString()}`,
        {
          headers,
          signal: ac.signal,
        },
      );

      const j = await r.json();

      if (j?.ok && Array.isArray(j.data)) {
        setActiveDoctors(j.data);

        const totalActive =
          typeof j.total === "number" ? j.total : j.data.length;

        setStats((prev) =>
          prev.map((s) =>
            s.key === "doctors" ? { ...s, value: `${totalActive} জন` } : s,
          ),
        );
      } else {
        setActiveDoctors([]);
        setStats((prev) =>
          prev.map((s) => (s.key === "doctors" ? { ...s, value: "০ জন" } : s)),
        );
      }
    } catch {
      setActiveDoctors([]);
      setStats((prev) =>
        prev.map((s) => (s.key === "doctors" ? { ...s, value: "০ জন" } : s)),
      );
    }
  };

  useEffect(() => {
    fetchSummary();
    fetchActiveDoctors();
    fetchAppointmentRequests();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [HOSPITAL_ID, token]);

  useEffect(() => {
    if (!HOSPITAL_ID) return;

    const onConnect = () =>
      socket.emit("auth", { type: "hospital", id: HOSPITAL_ID });

    const onAccepted = () => {
      fetchActiveDoctors();
      fetchSummary();
    };

    const onDeclined = () => {
      fetchSummary();
    };

    const onAppointmentNew = () => {
      fetchAppointmentRequests();
      fetchSummary();
    };

    socket.on("connect", onConnect);
    socket.on("invite:accepted", onAccepted);
    socket.on("invite:declined", onDeclined);
    socket.on("appointment:new", onAppointmentNew);

    if (socket.connected) onConnect();

    return () => {
      socket.off("connect", onConnect);
      socket.off("invite:accepted", onAccepted);
      socket.off("invite:declined", onDeclined);
      socket.off("appointment:new", onAppointmentNew);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [HOSPITAL_ID, token]);

  useEffect(() => {
    if (!token || !HOSPITAL_ID) return;
    if (recentGuard(`admits:${HOSPITAL_ID}`)) return;

    const ac = new AbortController();
    ctrls.current.push(ac);

    const headers = { Authorization: `Bearer ${token}` };

    const params = new URLSearchParams({
      hospital_id: String(HOSPITAL_ID),
      active: "1",
      page: "1",
      pageSize: "8",
    });

    (async () => {
      try {
        const r = await fetch(
          `${API}/api/hospital/admissions?${params.toString()}`,
          {
            headers,
            signal: ac.signal,
          },
        );

        const j = await r.json();

        if (j?.ok && Array.isArray(j.data)) {
          setAdmitted(
            j.data
              .map((row) => [
                row.id,
                row.name || row.patient_name || "",
                row.ward || "",
                row.bed_no || row.bed || "",
                row.admitted_at?.slice?.(0, 10) || row.admitted_date_fmt || "",
              ])
              .map(([id, name, ward, bed, date]) => ({
                id,
                name,
                ward,
                bed,
                date,
              })),
          );
        } else {
          setAdmitted([]);
        }
      } catch {
        setAdmitted([]);
      }
    })();

    return () => ac.abort();
  }, [HOSPITAL_ID, token]);

  const handleLogout = () => {
    try {
      localStorage.removeItem("auth");
      localStorage.removeItem("token");
      sessionStorage.removeItem("auth");
      sessionStorage.removeItem("token");
    } catch {}

    navigate("/", { replace: true });
  };

  const routeMap = {
    doctors: "/manage/doctors",
    patients: "/manage/admissions",
    beds: "/manage/beds",
    emergencies: "/manage/emergencies",
  };

  const go = (key) => navigate(routeMap[key] || "/hospital/dashboard");

  return (
    <div className="font-sans text-gray-800 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4]">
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
            {HOSPITAL_ID && token && (
              <HospitalNotificationBell
                hospitalId={HOSPITAL_ID}
                token={token}
              />
            )}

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
              onClick={() =>
                HOSPITAL_ID &&
                navigate(`/hospital/profile/${HOSPITAL_ID}`, {
                  state: { from: "/hospital/dashboard" },
                })
              }
              onKeyDown={(e) =>
                e.key === "Enter" &&
                HOSPITAL_ID &&
                navigate(`/hospital/profile/${HOSPITAL_ID}`, {
                  state: { from: "/hospital/dashboard" },
                })
              }
              className="w-9 h-9 rounded-full ring-2 ring-blue-400 overflow-hidden cursor-pointer shadow-sm shadow-black/10"
              title={displayName || "প্রোফাইল"}
            >
              <img
                className="w-9 h-9 object-cover"
                src={avatarSrc}
                alt="profile"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </div>
      </header>

      <div className="w-full bg-[#E6EAEE]/70 py-3 md:py-4">
        <div className="flex-1 mx-auto max-w-8xl px-24">
          <section className="rounded-3xl px-6 py-8 md:px-10 md:py-10 text-white bg-[#0E5F85] ring-1 ring-white/10 shadow-lg shadow-black/20 text-center">
            <h1 className="text-4xl md:text-4xl font-extrabold leading-tight">
              {hospitalName || "হাসপাতাল"}
            </h1>
          </section>

          <section className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map((s) => (
              <div
                key={s.key}
                className="rounded-2xl p-5 border border-gray-100 text-center bg-[#0E5F85] text-white ring-1 ring-white/10 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20 transition-shadow"
              >
                <div className="text-sm text-gray-200">{s.label}</div>
                <div className="text-2xl font-semibold mt-1 text-white">
                  {s.value}
                </div>
              </div>
            ))}
          </section>
        </div>
      </div>

      <main className="flex-1 mx-auto max-w-8xl px-24 py-6">
        <section className="mt-6 grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="xl:col-span-2 bg-[#E6EAEE]/70 rounded-2xl p-5 border border-gray-100 ring-1 ring-black/5 shadow-md shadow-black/10">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">📅 অ্যাপয়েন্টমেন্ট রিকোয়েস্ট</h3>

              <button
                className="text-sm px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200"
                onClick={fetchAppointmentRequests}
              >
                রিফ্রেশ
              </button>
            </div>

            <ul className="mt-3 space-y-3">
              {appointmentRequests.map((a, idx) => (
                <li
                  key={a.id}
                  className="p-4 rounded-xl border bg-white hover:bg-gray-50 shadow-sm"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <div className="font-bold text-[#0E5F85]">
                        {idx + 1}.{" "}
                        {a.patient_name || a.patient_real_name || "রোগী"}
                      </div>

                      <div className="text-sm text-gray-700">
                        বয়স: {a.age || "—"}
                      </div>

                      <div className="text-sm text-gray-700">
                        জেন্ডার: {a.gender || "—"}
                      </div>

                      <div className="text-sm text-gray-700">
                        ব্লাড গ্রুপ: {a.blood_group || "—"}
                      </div>

                      <div className="text-sm text-gray-700">
                        ফোন: {a.phone || "—"}
                      </div>

                      <div className="text-sm text-gray-700">
                        ইমেইল: {a.email || "—"}
                      </div>
                    </div>

                    <div>
                      <div className="text-sm text-gray-700">
                        ডাক্তার: {a.doctor_name || "—"}
                      </div>

                      <div className="text-sm text-gray-700">
                        বিভাগ: {a.specialization || "—"}
                      </div>

                      <div className="text-sm text-gray-700">
                        ধরন: {a.appointment_type || "—"}
                      </div>

                      <div className="text-sm text-gray-700">
                        তারিখ: {a.appointment_date || "—"}
                      </div>

                      <div className="text-sm text-gray-700">
                        সময়: {a.appointment_time || "—"}
                      </div>

                      <div className="text-sm text-gray-700">
                        লক্ষণ: {a.symptoms || "—"}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3 mt-4">
                    <button
                      onClick={() => updateAppointmentStatus(a.id, "Accepted")}
                      className="px-4 py-2 rounded-xl bg-green-600 text-white hover:bg-green-700"
                    >
                      গ্রহণ করুন
                    </button>

                    <button
                      onClick={() => updateAppointmentStatus(a.id, "Declined")}
                      className="px-4 py-2 rounded-xl bg-red-600 text-white hover:bg-red-700"
                    >
                      বাতিল করুন
                    </button>
                  </div>
                </li>
              ))}

              {appointmentRequests.length === 0 && (
                <li className="p-6 rounded-xl border text-center text-gray-500">
                  কোনো অ্যাপয়েন্টমেন্ট রিকোয়েস্ট নেই।
                </li>
              )}
            </ul>
          </div>

          <div className="xl:col-span-2 bg-[#E6EAEE]/70 rounded-2xl p-5 border border-gray-100 ring-1 ring-black/5 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20 transition-shadow">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">🩺 সক্রিয় ডাক্তার</h3>

              <button
                className="px-3 py-1.5 rounded-full bg-[#0E5F85] text-white hover:bg-[#0C5071] text-sm"
                onClick={() => navigate("/hospital/assign-doctor")}
              >
                ডাক্তার অ্যাসাইন
              </button>
            </div>

            <ul className="mt-3 space-y-3">
              {activeDoctors.map((d, idx) => {
                const doctorUserId = d.doctor_user_id;

                const removeLink = async () => {
                  if (!doctorUserId) {
                    return alert("doctor_user_id missing for this row");
                  }

                  const headers = token
                    ? { Authorization: `Bearer ${token}` }
                    : {};

                  const r = await fetch(
                    `${API}/api/hospital/links/${encodeURIComponent(
                      HOSPITAL_ID,
                    )}/${encodeURIComponent(doctorUserId)}`,
                    { method: "DELETE", headers },
                  );

                  const j = await r.json();

                  if (j?.ok) {
                    setActiveDoctors((xs) =>
                      xs.filter((x) => x.doctor_user_id !== doctorUserId),
                    );
                    fetchSummary();
                  } else {
                    alert(j?.error || "Failed to remove");
                  }
                };

                return (
                  <li
                    key={d.id ?? `${doctorUserId}-${idx}`}
                    className="p-4 rounded-xl border hover:bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm shadow-black/5 hover:shadow-md hover:shadow-black/10 transition-shadow"
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={d.avatar_url || "/image/avatar-doctor.png"}
                        alt={d.name || "Doctor"}
                        className="w-12 h-12 rounded-full object-cover ring-2 ring-blue-200"
                        referrerPolicy="no-referrer"
                      />

                      <div className="text-left">
                        <div className="text-sm sm:text-base font-semibold">
                          {idx + 1}. {d.name || "অজানা"}
                        </div>

                        <div className="text-xs sm:text-sm text-gray-700">
                          {d.specialization
                            ? d.specialization
                            : "বিশেষজ্ঞ তথ্য নেই"}
                          {d.registration_no
                            ? ` · Reg: ${d.registration_no}`
                            : ""}
                        </div>

                        <div className="text-xs sm:text-sm text-gray-600 mt-0.5">
                          {d.phone || "-"} · {d.email || "-"}
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        className="px-3 py-1.5 rounded-full bg-[#0E5F85] text-white hover:bg-[#0C5071] text-sm"
                        onClick={() =>
                          doctorUserId &&
                          navigate(
                            `/manage/doctors/${encodeURIComponent(
                              doctorUserId,
                            )}`,
                          )
                        }
                        disabled={!doctorUserId}
                      >
                        প্রোফাইল
                      </button>

                      <button
                        className="px-3 py-1.5 rounded-full bg-[#0E5F85] text-white hover:bg-[#0C5071] text-sm"
                        onClick={removeLink}
                        disabled={!doctorUserId}
                        title="হাসপাতাল থেকে ডাক্তারকে সরান"
                      >
                        সরিয়ে দিন
                      </button>
                    </div>
                  </li>
                );
              })}

              {activeDoctors.length === 0 && (
                <li className="p-6 rounded-xl border text-center text-gray-500 shadow-sm shadow-black/5">
                  কোনো সক্রিয় ডাক্তার তালিকায় নেই।
                </li>
              )}
            </ul>
          </div>

          <div className="xl:col-span-2 bg-[#E6EAEE]/70 rounded-2xl p-5 border border-gray-100 ring-1 ring-black/5 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20 transition-shadow">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">🚑 চলমান জরুরি কেস</h3>

              <button
                className="text-sm px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200"
                onClick={() => go("emergencies")}
              >
                সব দেখুন
              </button>
            </div>

            <ul className="mt-3 space-y-3">
              {emergencyCases.map((c, idx) => (
                <li
                  key={c.id ?? idx}
                  className="p-4 rounded-xl border hover:bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm shadow-black/5 hover:shadow-md hover:shadow-black/10 transition-shadow"
                >
                  <button
                    className="text-left text-sm sm:text-base"
                    onClick={() =>
                      navigate(
                        `/manage/emergencies/${encodeURIComponent(c.id ?? idx)}`,
                      )
                    }
                  >
                    <span className="font-semibold">
                      {idx + 1}. {c.id}
                    </span>{" "}
                    — {c.patient} — {c.reason} — {c.status}
                  </button>

                  <div className="flex gap-2">
                    <button
                      className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-sm"
                      onClick={() =>
                        navigate(
                          `/manage/emergencies/${encodeURIComponent(
                            c.id ?? idx,
                          )}`,
                        )
                      }
                    >
                      বিস্তারিত
                    </button>

                    <button
                      className="px-3 py-1.5 rounded-full bg-blue-700 text-white hover:bg-blue-800 text-sm"
                      onClick={() => navigate("/hospital/assign-doctor")}
                    >
                      ডাক্তার অ্যাসাইন
                    </button>
                  </div>
                </li>
              ))}

              {emergencyCases.length === 0 && (
                <li className="p-6 rounded-xl border text-center text-gray-500 shadow-sm shadow-black/5">
                  কোনো জরুরি কেস পাওয়া যায়নি।
                </li>
              )}
            </ul>
          </div>

          <div className="xl:col-span-2 bg-[#E6EAEE]/70 rounded-2xl p-5 border border-gray-100 ring-1 ring-black/5 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20 transition-shadow">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">🏥 ভর্তিকৃত রোগী</h3>

              <button
                className="text-sm px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200"
                onClick={() => go("patients")}
              >
                নতুন ভর্তি
              </button>
            </div>

            <ul className="mt-3 space-y-3">
              {admitted.map((r, idx) => (
                <li
                  key={r.id ?? idx}
                  className="p-4 rounded-xl border hover:bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm shadow-black/5 hover:shadow-md hover:shadow-black/10 transition-shadow"
                >
                  <button
                    className="text-left text-sm sm:text-base"
                    onClick={() =>
                      navigate(
                        `/manage/admissions/${encodeURIComponent(r.id ?? idx)}`,
                      )
                    }
                  >
                    <span className="font-semibold">
                      {idx + 1}. {r.name}
                    </span>{" "}
                    — ওয়ার্ড: {r.ward} — বেড: {r.bed} — ভর্তি তারিখ: {r.date}
                  </button>

                  <button
                    className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-sm"
                    onClick={() =>
                      navigate(
                        `/manage/admissions/${encodeURIComponent(r.id ?? idx)}`,
                      )
                    }
                  >
                    বিস্তারিত
                  </button>
                </li>
              ))}

              {admitted.length === 0 && (
                <li className="p-6 rounded-xl border text-center text-gray-500 shadow-sm shadow-black/5">
                  কোনো ভর্তিকৃত রোগী নেই।
                </li>
              )}
            </ul>
          </div>

          <div className="xl:col-span-2 bg-[#E6EAEE]/70 rounded-2xl p-5 border border-gray-100 ring-1 ring-black/5 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20 transition-shadow">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">💊 ফার্মেসি ও প্রেসক্রিপশন</h3>

              <button
                className="text-sm px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200"
                onClick={() => navigate("/manage/prescriptions")}
              >
                ইতিহাস
              </button>
            </div>

            <ul className="mt-3 space-y-3">
              {prescriptions.map((p, idx) => (
                <li
                  key={p._id ?? idx}
                  className="p-4 rounded-xl border hover:bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm shadow-black/5 hover:shadow-md hover:shadow-black/10 transition-shadow"
                >
                  <button
                    className="text-left text-sm sm:text-base"
                    onClick={() =>
                      navigate(
                        `/manage/prescriptions/${encodeURIComponent(
                          p._id ?? idx,
                        )}`,
                      )
                    }
                  >
                    <span className="font-semibold">
                      {idx + 1}. প্রেসক্রিপশন {p.id}
                    </span>{" "}
                    — {p.patient} — {p.drug} — {p.note}
                  </button>

                  <button
                    className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-sm"
                    onClick={() =>
                      navigate(
                        `/manage/prescriptions/${encodeURIComponent(
                          p._id ?? idx,
                        )}`,
                      )
                    }
                  >
                    বিস্তারিত
                  </button>
                </li>
              ))}

              {prescriptions.length === 0 && (
                <li className="p-6 rounded-xl border text-center text-gray-500 shadow-sm shadow-black/5">
                  কোনো প্রেসক্রিপশন পাওয়া যায়নি।
                </li>
              )}
            </ul>
          </div>
        </section>
      </main>

      <footer className="bg-[#0E5F85] text-white text-center text-sm py-4 px-4">
        © ২০২৫ স্বাস্থ্যসহায় | সব তথ্য কেবল সহায়ক হিসেবে প্রদান করা হয়। সঠিক
        চিকিৎসার জন্য সর্বদা নিবন্ধিত চিকিৎসকের পরামর্শ নিন।
      </footer>

      <div className="fixed bottom-6 right-6 flex flex-col gap-3">
        <button
          onClick={() => navigate("/patient/emergencies")}
          className="shadow-xl rounded-full px-5 py-3 bg-red-600 text-white font-semibold hover:bg-red-700"
        >
          🚨 জরুরি
        </button>

        <button
          onClick={() => navigate("/admissions")}
          className="shadow-xl rounded-full px-5 py-3 bg-blue-700 text-white font-semibold hover:bg-blue-800"
        >
          ➕ নতুন ভর্তি
        </button>
      </div>

      {assignModal && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setAssignModal(false)}
        >
          <div
            className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl shadow-black/30"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-semibold mb-3">ডাক্তার অ্যাসাইন</h4>

            <div className="space-y-3">
              <input
                className="w-full border rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#1878A9] shadow-inner"
                placeholder="ডাক্তারের নাম/আইডি"
              />

              <button
                className="w-full px-4 py-2 rounded-xl bg-blue-700 text-white hover:bg-blue-800 shadow-md shadow-black/15"
                onClick={() => setAssignModal(false)}
              >
                অ্যাসাইন করুন
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
