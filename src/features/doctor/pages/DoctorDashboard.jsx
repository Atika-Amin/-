import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { socket } from "../../../rtm/socket";
import DoctorInvitesBell from "../components/DoctorInvitesBell";
import { LogOut } from "lucide-react";

const API = import.meta.env.VITE_API_BASE || "";

export default function DoctorDashboard() {
  const navigate = useNavigate();
  const [apptPage, setApptPage] = useState(0);

  const auth =
    JSON.parse(
      localStorage.getItem("auth") || sessionStorage.getItem("auth") || "null",
    ) || null;

  const token = localStorage.getItem("token") || auth?.token || "";

  const DOCTOR_ID =
    auth?.user?.role === "doctor"
      ? auth?.user?.id || auth?.doctor_id || auth?.profile?.doctor_id || null
      : auth?.doctor_id || auth?.profile?.doctor_id || null;

  const [avatarUrl, setAvatarUrl] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [profile, setProfile] = useState(null);


  const [summary, setSummary] = useState({
    todays_patients: 0,
    pending_reports: 0,
    ongoing_rx: 0,
    emergencies_week: 0,
    top_diagnoses: [],
  });

  const [todayAppts, setTodayAppts] = useState([]);
  const [privateAppointmentRequests, setPrivateAppointmentRequests] = useState(
    [],
  );
  const [assignedHospitals, setAssignedHospitals] = useState([]);
  const [onlineList, setOnlineList] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);

  useEffect(() => {
    if (!token || !DOCTOR_ID) navigate("/login", { replace: true });
  }, [token, DOCTOR_ID, navigate]);

  const loadDashboard = useCallback(async () => {
    if (!DOCTOR_ID) return;

    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    try {
      const p = await fetch(`${API}/api/doctor/profile/${DOCTOR_ID}`, {
        headers,
      });
      const pj = await p.json();

      if (pj.ok) {
        setProfile(pj.data);
        setAvatarUrl(pj.data?.avatar_url || "");
        setDisplayName(pj.data?.name || "");
      }

      const s = await fetch(
        `${API}/api/doctor/dashboard/summary?doctor_id=${DOCTOR_ID}`,
        { headers },
      );
      const sj = await s.json();

      if (sj.ok) {
        setSummary(sj.summary);
        setTodayAppts(sj.appointments_today || []);
      }

      const pr = await fetch(
        `${API}/api/doctor/appointments/pending?doctor_id=${DOCTOR_ID}`,
        { headers },
      );
      const prj = await pr.json();

      if (prj.ok) {
        setPrivateAppointmentRequests(prj.appointments || []);
      }

      const ah = await fetch(
        `${API}/api/doctor/assigned-hospitals?doctor_id=${DOCTOR_ID}`,
        { headers },
      );
      const ahj = await ah.json();

      if (ahj.ok) {
        setAssignedHospitals(ahj.data || []);
      }

      const rv = await fetch(
        `${API}/api/doctor/reviews?doctor_id=${DOCTOR_ID}`,
        { headers },
      );
      const rvj = await rv.json();

      if (rvj.ok) {
        setReviews(rvj.data || []);
      }
    } catch (e) {
      console.warn(e);
    }
  }, [DOCTOR_ID, token]);

  useEffect(() => {
    if (!DOCTOR_ID) return;

    const onConnect = () =>
      socket.emit("auth", { type: "doctor", id: DOCTOR_ID });

    const onAppointmentNew = () => {
      loadDashboard();
    };

    socket.on("connect", onConnect);
    socket.on("appointment:new", onAppointmentNew);

    if (socket.connected) onConnect();

    return () => {
      socket.off("connect", onConnect);
      socket.off("appointment:new", onAppointmentNew);
    };
  }, [DOCTOR_ID, loadDashboard]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const avatarSrc = avatarUrl || "/image/placeholder-doctor.png";

  const handleLogout = () => {
    localStorage.removeItem("auth");
    localStorage.removeItem("token");
    sessionStorage.removeItem("auth");
    sessionStorage.removeItem("token");
    navigate("/", { replace: true });
  };

  const setStatus = async (id, status) => {
    try {
      const r = await fetch(`${API}/api/doctor/appointments/${id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ status }),
      });

      const j = await r.json();

      if (j.ok) {
        await loadDashboard();
      }
    } catch (e) {
      console.warn(e);
    }
  };

  const apptPageSize = 4;
  const getApptType = (a) =>
    String(
      a.appointment_type ||
      a.consultation_type ||
      a.type ||
      ""
    )
      .trim()
      .toLowerCase();

  const offlineTodayAppts = todayAppts.filter((a) => {
    const type = getApptType(a);
    return type !== "online" && type !== "video" && type !== "online consultation";
  });

  const onlineTodayAppts = todayAppts.filter((a) => {
    const type = getApptType(a);
    return type === "online" || type === "video" || type === "online consultation";
  });

  const apptTotalPages = Math.max(
    1,
    Math.ceil(offlineTodayAppts.length / apptPageSize),
  );

  const visibleAppts = offlineTodayAppts.slice(
    apptPage * apptPageSize,
    apptPage * apptPageSize + apptPageSize,
  );

  const nextApptPage = () => {
    setApptPage((p) => (p + 1) % apptTotalPages);
  };

  const prevApptPage = () => {
    setApptPage((p) => (p - 1 + apptTotalPages) % apptTotalPages);
  };

  const avgReviewRating =
    reviews.length > 0
      ? (
        reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
        reviews.length
      ).toFixed(1)
      : "0.0";


  const completeAppointment = async (appointmentId) => {
    try {
      const r = await fetch(
        `${API}/api/doctor/appointments/${appointmentId}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: "Completed",
          }),
        }
      );

      const j = await r.json();

      if (!j?.ok) {
        alert(j?.error || "স্ট্যাটাস আপডেট করা যায়নি");
        return;
      }

      loadDashboard();
    } catch (e) {
      console.error(e);
      alert("স্ট্যাটাস আপডেট করা যায়নি");
    }
  };

  return (
    <div className="font-sans text-[#0E5F85] bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] min-h-screen overflow-x-hidden">
      <header className="fixed top-0 left-0 right-0 z-50 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] text-white">
        <div className="mx-auto max-w-8xl px-6 md:px-10 lg:px-16 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <img
              src="/image/logo1.png"
              alt="স্বাস্থ্যসহায়"
              className="h-10 w-9"
            />
            <span className="font-bold text-3xl">স্বাস্থ্যসহায়</span>
          </div>

          <div className="flex items-center gap-4">
            {DOCTOR_ID && token && (
              <div className="translate-y-[4px]">
                <DoctorInvitesBell doctorId={DOCTOR_ID} token={token} />
              </div>
            )}

            <button
              onClick={handleLogout}
              className="p-2 rounded-full hover:bg-white/10 flex items-center justify-center text-white"
              title="লগ আউট"
            >
              <LogOut size={24} strokeWidth={2.5} />
            </button>

            <div
              role="button"
              tabIndex={0}
              onClick={() => navigate(`/doctor/profile/${DOCTOR_ID}`)}
              className="w-10 h-10 rounded-full ring-2 ring-blue-300 overflow-hidden cursor-pointer"
              title={displayName || "প্রোফাইল"}
            >
              <img
                src={avatarSrc}
                alt="profile"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-8xl px-6 md:px-10 lg:px-16 pt-24 pb-6">
        <section className="bg-[#D9E2E6]/80 rounded-[28px] p-6 md:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.85fr] gap-6">
            <div className="bg-[#0E5F85] text-white rounded-[24px] p-5 md:p-6 shadow-lg">
              <div className="flex flex-col md:flex-row gap-6 items-center md:items-start">
                <img
                  src={profile?.avatar_url || "/image/placeholder-doctor.png"}
                  alt=""
                  className="w-52 h-64 rounded-[20px] object-cover bg-white"
                />

                <div className="flex-1 text-center md:text-left">
                  <h2 className="text-3xl md:text-4xl font-extrabold mb-5">
                    {profile?.name || "ডা."}
                  </h2>

                  <div className="space-y-3 text-xl leading-relaxed">
                    <p>
                      <b>স্পেশালিটি:</b> {profile?.specialization || "—"}
                    </p>
                    <p>
                      <b>অ্যাভেইলেবিলিটি:</b>{" "}
                      {profile?.active ? "সক্রিয়" : "নিষ্ক্রিয়"}
                    </p>
                    <p>
                      <b>রেজিস্ট্রেশন নং:</b> {profile?.registration_no || "—"}
                    </p>
                    <p>
                      <b>চেম্বার:</b> {profile?.address || "—"}
                    </p>
                    <p>
                      <b>ভিজিটিং আওয়ার:</b> {profile?.visiting_hours || "—"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-[#0E5F85] text-white rounded-[24px] p-6 shadow-lg">
              <h3 className="text-3xl md:text-4xl font-extrabold mb-6">
                ইনসাইটস / অ্যানালিটিক্স
              </h3>

              <ul className="space-y-4 text-xl">
                <li>• সম্পন্ন ভিজিট: {summary.todays_patients}</li>
                <li>• অপেক্ষমাণ রিপোর্ট: {summary.pending_reports}টি</li>
                <li>• চলমান প্রেসক্রিপশন: {summary.ongoing_rx}টি</li>
                <li>• নতুন রিকোয়েস্ট: {summary.emergencies_week}</li>
                <li>
                  • শীর্ষ রোগনির্ণয়:{" "}
                  {summary.top_diagnoses?.length
                    ? summary.top_diagnoses
                      .map((d) => `${d.diagnosis} (${d.percent}%)`)
                      .join(", ")
                    : "—"}
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section className="mt-8 grid grid-cols-1 md:grid-cols-4 gap-6">
          <KpiCard title="আজকের রোগী" value={summary.todays_patients} />
          <KpiCard title="আজকের জরুরি কেস" value={summary.emergencies_week} />
          <KpiCard title="অনলাইন কনসালটেশন" value={onlineTodayAppts.length} />
          <KpiCard title="আপনার রেটিং" value={`${avgReviewRating}/5`} />
        </section>

        <section className="mt-8 bg-[#CAD3D2]/90 rounded-[24px] px-8 py-5 shadow-lg">
          <h3 className="text-3xl font-extrabold text-[#0E5F85] text-center mb-6">
            নতুন অ্যাপয়েন্টমেন্ট রিকোয়েস্ট
          </h3>

          {privateAppointmentRequests.length === 0 ? (
            <div className="p-6 rounded-2xl bg-white/80 text-center font-semibold text-[#0E5F85]">
              কোনো নতুন অ্যাপয়েন্টমেন্ট রিকোয়েস্ট নেই
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              {privateAppointmentRequests.map((a) => (
                <div
                  key={a.id}
                  className="bg-white rounded-[18px] p-4 shadow-md text-[#0E5F85]"
                >
                  <h4 className="font-extrabold text-xl">
                    {a.patient_name || "রোগী"}
                  </h4>

                  <p className="font-bold mt-2">বয়স: {a.age || "—"}</p>
                  <p className="font-bold">জেন্ডার: {a.gender || "—"}</p>
                  <p className="font-bold">
                    ব্লাড গ্রুপ: {a.blood_group || "—"}
                  </p>
                  <p className="font-bold">ফোন: {a.phone || "—"}</p>
                  <p className="font-bold">ইমেইল: {a.email || "—"}</p>
                  <p className="font-bold">লক্ষণ: {a.symptoms || "—"}</p>
                  <p className="font-bold">ধরন: {a.appointment_type || "—"}</p>
                  <p className="font-bold">
                    তারিখ: {a.appointment_date || "—"}
                  </p>
                  <p className="font-bold">সময়: {a.appointment_time || "—"}</p>

                  <div className="mt-3 flex gap-2">
                    <button
                      onClick={() => setStatus(a.id, "Accepted")}
                      className="px-3 py-1 rounded-lg bg-green-600 text-white text-sm font-bold"
                    >
                      গ্রহণ
                    </button>

                    <button
                      onClick={() => setStatus(a.id, "Declined")}
                      className="px-3 py-1 rounded-lg bg-red-500 text-white text-sm font-bold"
                    >
                      বাতিল
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="mt-8 bg-[#CAD3D2]/90 rounded-[24px] px-8 py-5 shadow-lg relative">
          <div className="flex items-center justify-center relative mb-6">
            <h3 className="text-3xl font-extrabold text-[#0E5F85]">
              আজকের অ্যাপয়েন্টমেন্ট
            </h3>

            {/* <button className="absolute right-0 px-6 py-2 rounded-xl bg-[#0E5F85] text-white font-semibold">
              আরও দেখুন
            </button> */}
          </div>

          {offlineTodayAppts.length === 0 ? (
            <div className="p-6 rounded-2xl bg-white/80 text-center font-semibold text-[#0E5F85]">
              আজ কোনো অ্যাপয়েন্টমেন্ট নেই
            </div>
          ) : (
            <div className="relative px-8">
              <button
                type="button"
                onClick={prevApptPage}
                className="absolute left-0 top-1/2 -translate-y-1/2 text-[#0E5F85] text-6xl font-bold z-10"
              >
                ‹
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                {visibleAppts.map((a) => {
                  const time = a.scheduled_at
                    ? new Date(a.scheduled_at).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })
                    : "—";

                  return (
                    <div
                      key={a.id}
                      className="bg-white rounded-[18px] p-3 shadow-md flex gap-3 items-center min-h-[130px]"
                    >
                      <img
                        src={
                          a.patient_avatar
                            ? `http://localhost:4000${a.patient_avatar}`
                            : "/image/avatar-patient.png"
                        }
                        alt=""
                        className="w-24 h-24 rounded-2xl object-cover"
                      />

                      <div className="flex-1 text-[#0E5F85] min-w-0">
                        <h4 className="font-extrabold text-xl leading-tight truncate">
                          {a.patient_name || "রোগী"}
                        </h4>

                        <p className="font-bold text-base">সময় : {time}</p>

                        <p className="font-bold text-base">
                          স্ট্যাটাস :{" "}
                          {a.status === "Pending"
                            ? "অপেক্ষমাণ"
                            : a.status === "Accepted"
                              ? "গৃহীত"
                              : a.status === "Completed"
                                ? "সম্পন্ন"
                                : a.status === "Declined"
                                  ? "বাতিল"
                                  : a.status || "—"}
                        </p>

                        <div className="mt-2 flex gap-2 flex-wrap">
                          <button
                            onClick={() => setSelectedPatient(a)}
                            className="px-3 py-1 rounded-lg bg-[#0E5F85] text-white text-sm font-bold"
                          >
                            বিস্তারিত
                          </button>

                          {a.status === "Pending" && (
                            <>
                              <button
                                onClick={() => setStatus(a.id, "Accepted")}
                                className="px-3 py-1 rounded-lg bg-green-600 text-white text-sm font-bold"
                              >
                                ✓
                              </button>

                              <button
                                onClick={() => setStatus(a.id, "Declined")}
                                className="px-3 py-1 rounded-lg bg-red-500 text-white text-sm font-bold"
                              >
                                🗑
                              </button>
                            </>
                          )}

                          {a.status === "Completed" ? (
                            <button
                              onClick={() =>
                                navigate("/doctor/create-prescription", {
                                  state: {
                                    appointment: a,
                                    doctorId: DOCTOR_ID,
                                  },
                                })
                              }
                              className="px-3 py-1 rounded-lg bg-[#0E5F85] text-white text-sm font-bold hover:bg-[#0C5071] transition"
                            >
                              প্রেসক্রিপশন দিন
                            </button>
                          ) : (
                            <button
                              onClick={() => completeAppointment(a.id)}
                              className="px-3 py-1 rounded-lg bg-[#0E5F85] hover:bg-[#0C5071] text-white text-sm font-bold transition"
                            >
                              সম্পন্ন করুন
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={nextApptPage}
                className="absolute right-0 top-1/2 -translate-y-1/2 text-[#0E5F85] text-6xl font-bold z-10"
              >
                ›
              </button>

              <div className="flex justify-center gap-1 mt-4">
                {Array.from({ length: apptTotalPages }).map((_, i) => (
                  <span
                    key={i}
                    className={`w-2 h-2 rounded-full ${i === apptPage ? "bg-[#0E5F85]" : "bg-white"
                      }`}
                  />
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#CAD3D2]/90 rounded-[24px] px-7 py-5 shadow-lg">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-3xl font-extrabold text-[#0E5F85]">
                অনলাইন কনসালটেশন
              </h3>
              {/* <button className="px-6 py-2 rounded-xl bg-[#0E5F85] text-white font-semibold">
                আরও দেখুন
              </button> */}
            </div>

            <div className="space-y-3 max-h-[320px] overflow-y-auto pr-2">
              {onlineTodayAppts.length === 0 ? (
                <div className="p-4 rounded-2xl bg-white text-[#0E5F85] text-center font-bold">
                  কোনো অনলাইন কনসালটেশন নেই
                </div>
              ) : (
                onlineTodayAppts.map((c) => {
                  const time = c.scheduled_at
                    ? new Date(c.scheduled_at).toLocaleTimeString([], {
                      hour: "numeric",
                      minute: "2-digit",
                    })
                    : "—";

                  return (
                    <div
                      key={c.id}
                      className="p-3 bg-white rounded-xl flex items-center gap-3 shadow"
                    >
                      <img
                        src={c.patient_avatar || "/image/avatar-patient.png"}
                        alt=""
                        className="w-20 h-16 rounded-lg object-cover"
                      />

                      <div className="flex-1 text-[#0E5F85]">
                        <div className="font-extrabold text-xl">
                          {c.patient_name || "রোগী"}
                        </div>

                        <div className="font-bold">সময় : {time}</div>

                        <div className="font-bold">
                          স্ট্যাটাস :{" "}
                          {c.status === "Pending"
                            ? "অপেক্ষমাণ"
                            : c.status === "Accepted"
                              ? "গৃহীত"
                              : c.status === "Completed"
                                ? "সম্পন্ন"
                                : c.status === "Cancelled"
                                  ? "বাতিল"
                                  : c.status || "—"}
                        </div>
                      </div>

                      <div className="flex flex-col gap-2">

                        {c.status === "Accepted" && c.meeting_room && (
                          <>
                            <button
                              onClick={() =>
                                window.open(`https://meet.jit.si/${c.meeting_room}`, "_blank")
                              }
                              className="bg-green-700 hover:bg-green-800 text-white px-5 py-1 rounded-lg font-bold transition"
                            >
                              🎥 শুরু করুন
                            </button>

                            <button
                              onClick={() => completeAppointment(c.id)}
                              className="bg-[#0E5F85] hover:bg-[#0C5071] text-white px-5 py-1 rounded-lg font-bold transition"
                            >
                              মিটিং শেষ
                            </button>
                          </>
                        )}

                        {c.status === "Completed" && (
                          <button
                            onClick={() =>
                              navigate("/doctor/create-prescription", {
                                state: {
                                  appointment: c,
                                  doctorId: DOCTOR_ID,
                                },
                              })
                            }
                            className="bg-[#0E5F85] hover:bg-[#0C5071] text-white px-5 py-1 rounded-lg font-bold transition"
                          >
                            প্রেসক্রিপশন দিন
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedPatient(c)}
                          className="bg-[#0E5F85] hover:bg-[#0C5071] text-white px-5 py-1 rounded-lg font-bold transition"
                        >
                          বিস্তারিত দেখুন
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="bg-[#CAD3D2]/90 rounded-[24px] px-7 py-5 shadow-lg">
            <h3 className="text-3xl font-extrabold text-[#0E5F85] mb-5">
              রোগীর রিভিউ
            </h3>

            {reviews.length === 0 ? (
              <div className="bg-white rounded-[22px] p-6 shadow-md text-[#0E5F85] text-center font-bold">
                কোনো রিভিউ নেই
              </div>
            ) : (
              <div className="space-y-3">
                {reviews.map((r) => (
                  <div
                    key={r.id}
                    className="bg-white rounded-[22px] p-5 shadow-md text-[#0E5F85]"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={r.avatar_url || "/image/avatar-patient.png"}
                        alt=""
                        className="w-12 h-12 rounded-full object-cover"
                      />
                      <div className="font-extrabold text-xl">
                        ⭐ {r.rating}/5 — {r.patient_name || "রোগী"}
                      </div>
                    </div>

                    <p className="mt-3 text-lg font-semibold">
                      “{r.comment || "—"}”
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="mt-8 bg-[#D9E2E6]/90 rounded-[28px] px-6 py-6 shadow-lg">
          <h3 className="text-3xl md:text-4xl font-extrabold text-[#0E5F85] mb-5">
            সংযুক্ত হাসপাতাল
          </h3>

          {assignedHospitals.length === 0 ? (
            <div className="p-6 rounded-2xl bg-white/80 text-center font-semibold">
              এখনো কোনো হাসপাতালে সংযুক্ত নন
            </div>
          ) : (
            <div className="space-y-3">
              {assignedHospitals.map((h, i) => (
                <div
                  key={h.id}
                  className="bg-white rounded-2xl p-4 flex items-center justify-between shadow"
                >
                  <div>
                    <h4 className="text-xl font-extrabold text-[#0E5F85]">
                      {i + 1}. {h.name}
                    </h4>
                    <p>
                      {h.hospital_type || "—"} • {h.phone || "—"} •{" "}
                      {h.email || "—"}
                    </p>
                    <p>{h.address || "—"}</p>
                  </div>

                  <span className="px-4 py-1 rounded-full bg-green-600 text-white font-bold">
                    Assigned
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {selectedPatient && (
        <div
          className="fixed inset-0 bg-black/45 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedPatient(null)}
        >
          <div
            className="w-full max-w-lg bg-[#D9E2E6] rounded-[28px] shadow-2xl border border-white/60 p-6 text-[#0E5F85]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-2xl font-extrabold">রোগীর বিস্তারিত</h3>
              <button
                onClick={() => setSelectedPatient(null)}
                className="text-2xl font-bold hover:text-red-600"
              >
                ×
              </button>
            </div>

            <div className="space-y-2 font-semibold">
              <p><b>রোগীর নাম:</b> {selectedPatient.patient_name || "—"}</p>
              <p><b>বয়স:</b> {selectedPatient.age || "—"}</p>
              <p><b>জেন্ডার:</b> {selectedPatient.gender || "—"}</p>
              <p><b>ব্লাড গ্রুপ:</b> {selectedPatient.blood_group || "—"}</p>
              <p><b>ফোন:</b> {selectedPatient.phone || "—"}</p>
              <p><b>ইমেইল:</b> {selectedPatient.email || "—"}</p>
              <p><b>লক্ষণ:</b> {selectedPatient.symptoms || "—"}</p>
            </div>
          </div>
        </div>
      )}

      <footer className="bg-[#0B3D56] text-white text-center text-sm py-4 px-4">
        © ২০২৫ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত
        চিকিৎসকের পরামর্শ নিন।
      </footer>
    </div>
  );
}

function KpiCard({ title, value }) {
  return (
    <div className="bg-[#D9E2E6] rounded-[24px] py-6 px-4 text-center shadow-md">
      <div className="text-lg md:text-xl font-bold text-[#0E5F85]">{title}</div>

      <div className="text-lg md:text-2xl font-extrabold text-[#0E5F85] mt-2">
        {value}
      </div>
    </div>
  );
}
