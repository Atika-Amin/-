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
  const [unitModal, setUnitModal] = useState(false);
  const [selectedAdmission, setSelectedAdmission] = useState(null);
  const [selectedEmergency, setSelectedEmergency] = useState(null);
  const [emergencyFiles, setEmergencyFiles] = useState([]);

  const [unitForm, setUnitForm] = useState({
    name: "",
    code: "",
    total_beds: "",
  });

  const [admitModal, setAdmitModal] = useState(false);
  const [admitLoading, setAdmitLoading] = useState(false);

 const [assignAmbulanceCard, setAssignAmbulanceCard] = useState(null);
 const [availableAmbulances, setAvailableAmbulances] = useState([]);
 const [assigningAmbulance, setAssigningAmbulance] = useState(false);

  const [admitForm, setAdmitForm] = useState({
    patient_name: "",
    patient_age: "",
    patient_gender: "",
    patient_phone: "",
    emergency_contact: "",
    address: "",
    ward: "",
    bed_no: "",
    unit_id: "",
    admission_type: "General",
    reason: "",
    doctor_name: "",
    doctor_id: "",
    notes: "",
    emergency_id: null,
  });

  const handleAdmitChange = (e) => {
    const { name, value } = e.target;
    setAdmitForm((prev) => ({ ...prev, [name]: value }));
  };
  const openEmergencyAdmission = (emergency) => {
    setAdmitForm((prev) => ({
      ...prev,
      emergency_id: emergency.id,
      patient_name: emergency.patient_name || "",
      patient_phone: emergency.phone || "",
      reason: emergency.description || "",
    }));

    setAdmitModal(true);
  };
  const submitAdmission = async (e) => {
    e.preventDefault();

    if (
      !admitForm.patient_name ||
      !admitForm.patient_age ||
      !admitForm.patient_gender ||
      !admitForm.unit_id ||
      !admitForm.ward ||
      !admitForm.bed_no ||
      !admitForm.reason
    ) {
      alert("প্রয়োজনীয় তথ্যগুলো পূরণ করুন");
      return;
    }

    setAdmitLoading(true);

    try {
      const r = await fetch(`${API}/api/hospital/admissions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          hospital_id: HOSPITAL_ID,
          emergency_id: admitForm.emergency_id || null,
          ward: admitForm.ward,
          bed_no: admitForm.bed_no,
          phone: admitForm.patient_phone || null,
          assigned_doctor_id: admitForm.doctor_id || null,
          reason: admitForm.reason || null,
          patient: {
            name: admitForm.patient_name,
            phone: admitForm.patient_phone || null,
            address: admitForm.address || null,
          },
        }),
      });

      const text = await r.text();

      let j;
      try {
        j = JSON.parse(text);
      } catch {
        console.error("Server returned non-JSON:", text);
        alert("API route ভুল হয়েছে বা server HTML return করছে");
        return;
      }

      alert("রোগী সফলভাবে ভর্তি হয়েছে");

      alert("রোগী সফলভাবে ভর্তি হয়েছে");

      await fetchAdmitted();
      await fetchSummary();
      await fetchEmergencyCases();
      await fetchAmbulances();

      setAdmitModal(false);

      setAdmitModal(false);
      setAdmitForm({
        patient_name: "",
        patient_age: "",
        patient_gender: "",
        patient_phone: "",
        emergency_contact: "",
        address: "",
        ward: "",
        bed_no: "",
        unit_id: "",
        admission_type: "General",
        reason: "",
        doctor_name: "",
        doctor_id: "",
        notes: "",
      });
    } catch (e) {
      console.error(e);

      const msg =
        e?.response?.data?.error || e?.message || "রোগী ভর্তি করা যায়নি";

      alert(msg);
    } finally {
      setAdmitLoading(false);
    }
  };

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
  const [ambulances, setAmbulances] = useState([]);
  const [admitted, setAdmitted] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [doctorSearch, setDoctorSearch] = useState("");
  const [doctorResults, setDoctorResults] = useState([]);
  const [doctorSearchLoading, setDoctorSearchLoading] = useState(false);
  const [ambulanceModal, setAmbulanceModal] = useState(false);
  const [admissionListModal, setAdmissionListModal] = useState(false);
  const [releasedPatients, setReleasedPatients] = useState([]);

  const [ambulanceForm, setAmbulanceForm] = useState({
    vehicle_no: "",
    tracking_number: "",
    type: "Basic Ambulance",
    driver_name: "",
    driver_phone: "",
    driver_license_no: "",
  });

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

  const fetchEmergencyCases = async () => {
    if (!token || !HOSPITAL_ID) return;

    try {
      const headers = {
        Authorization: `Bearer ${token}`,
      };

      const r = await fetch(
        `${API}/api/hospital/emergencies?hospital_id=${encodeURIComponent(
          HOSPITAL_ID,
        )}`,
        { headers },
      );

      const j = await r.json();

      if (j?.ok && Array.isArray(j.data)) {
        setEmergencyCases(j.data);

        setStats((prev) =>
          prev.map((s) =>
            s.key === "emergencies"
              ? {
                  ...s,
                  value: `${j.data.length} টি`,
                }
              : s,
          ),
        );
      } else {
        setEmergencyCases([]);
      }
    } catch (e) {
      console.error(e);
      setEmergencyCases([]);
    }
  };

  const fetchEmergencyDetails = async (id) => {
    try {
      const r = await fetch(
        `${API}/api/hospital/emergencies/${id}?hospital_id=${HOSPITAL_ID}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const j = await r.json();

      if (j?.ok) {
        setEmergencyFiles(j.files || []);
        setAvailableAmbulances(j.ambulances || []);
      } else {
        setEmergencyFiles([]);
      }
    } catch (e) {
      console.error(e);
      setEmergencyFiles([]);
    }
  };

  


  const openAssignAmbulanceCard = async (emergency) => {
    setAssignAmbulanceCard(emergency);

    try {
      const r = await fetch(
        `${API}/api/hospital/emergencies/${emergency.id}?hospital_id=${HOSPITAL_ID}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const j = await r.json();

      if (j?.ok) {
        setAvailableAmbulances(j.ambulances || []);
      } else {
        setAvailableAmbulances([]);
      }
    } catch (e) {
      console.error(e);
      setAvailableAmbulances([]);
    }
  };

  const assignExistingAmbulance = async (ambulanceId) => {
    if (!assignAmbulanceCard?.alert_id) return;

    setAssigningAmbulance(true);

    try {
      const r = await fetch(
        `${API}/api/hospital/emergencies/${assignAmbulanceCard.alert_id}/assign-ambulance`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            ambulance_id: ambulanceId,
          }),
        },
      );

      const j = await r.json();

      if (!j?.ok) {
        alert(j?.error || "অ্যাম্বুলেন্স অ্যাসাইন করা যায়নি");
        return;
      }

      alert("অ্যাম্বুলেন্স অ্যাসাইন করা হয়েছে");

      setAssignAmbulanceCard(null);
      setAvailableAmbulances([]);

      await fetchEmergencyCases();
      await fetchAmbulances();
    } catch (e) {
      console.error(e);
      alert("অ্যাম্বুলেন্স অ্যাসাইন করা যায়নি");
    } finally {
      setAssigningAmbulance(false);
    }
  };

  const updateEmergencyStatus = async (alertId, status) => {
    try {
      const r = await fetch(
        `${API}/api/hospital/emergencies/${alertId}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status }),
        },
      );

      const j = await r.json();

      if (j?.ok) {
        if (status === "rejected") {
          setEmergencyCases((prev) => {
            const next = prev.filter((e) => e.alert_id !== alertId);

            setStats((stats) =>
              stats.map((s) =>
                s.key === "emergencies"
                  ? { ...s, value: `${next.length} টি` }
                  : s,
              ),
            );

            return next;
          });

          setSelectedEmergency((prev) =>
            prev && prev.alert_id === alertId ? null : prev,
          );

          setEmergencyFiles([]);
          return;
        }

        setEmergencyCases((prev) =>
          prev.map((e) =>
            e.alert_id === alertId
              ? {
                  ...e,
                  alert_status: status,
                }
              : e,
          ),
        );

        setSelectedEmergency((prev) =>
          prev && prev.alert_id === alertId
            ? {
                ...prev,
                alert_status: status,
              }
            : prev,
        );
      } else {
        alert(j?.error || "স্ট্যাটাস আপডেট করা যায়নি");
      }
    } catch {
      alert("স্ট্যাটাস আপডেট করা যায়নি");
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

  const [units, setUnits] = useState([]);
  const fetchUnits = async () => {
    if (!token || !HOSPITAL_ID) return;

    try {
      const headers = {
        Authorization: `Bearer ${token}`,
      };

      const r = await fetch(
        `${API}/api/hospital/units?hospital_id=${HOSPITAL_ID}`,
        { headers },
      );

      const j = await r.json();

      if (j?.ok) {
        setUnits(j.data || []);
        const totalBeds = (j.data || []).reduce(
          (sum, unit) => sum + Number(unit.total_beds || 0),
          0,
        );

        setStats((prev) =>
          prev.map((s) =>
            s.key === "beds"
              ? {
                  ...s,
                  value: `${Math.max(totalBeds - admitted.length, 0)} / ${totalBeds}`,
                }
              : s,
          ),
        );
      } else {
        setUnits([]);
      }
    } catch (e) {
      console.error(e);
      setUnits([]);
    }
  };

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
            if (s.key === "emergencies" && data.stats.emergencies != null) {
              return { ...s, value: `${data.stats.emergencies} টি` };
            }

            return s;
          }),
        );
      }

      setEmergencyCases(
        Array.isArray(data?.emergencies) ? data.emergencies : [],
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
      pageSize: "100",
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

  const fetchAdmitted = async () => {
    if (!token || !HOSPITAL_ID) return;

    try {
      const headers = { Authorization: `Bearer ${token}` };

      const params = new URLSearchParams({
        hospital_id: String(HOSPITAL_ID),
        active: "1",
        page: "1",
        pageSize: "8",
      });

      const r = await fetch(
        `${API}/api/hospital/admissions?${params.toString()}`,
        {
          headers,
        },
      );

      const j = await r.json();

      if (j?.ok && Array.isArray(j.data)) {
        const admittedRows = j.data || [];
        const unitRes = await fetch(
          `${API}/api/hospital/units?hospital_id=${HOSPITAL_ID}`,
          { headers },
        );

        const unitJson = await unitRes.json();
        const unitRows = unitJson?.ok ? unitJson.data || [] : [];

        const totalBeds = unitRows.reduce(
          (sum, unit) => sum + Number(unit.total_beds || 0),
          0,
        );

        setUnits(unitRows);

        setAdmitted(
          admittedRows.map((row) => ({
            id: row.id,
            name: row.name || row.patient_name || "",
            phone: row.phone || row.patient_phone || row.patient?.phone || "",
            ward: row.ward || "",
            bed_no: row.bed_no || row.bed || "",
            admitted_at: row.admitted_at,
            discharged_at: row.discharged_at,
            date: row.admitted_at?.slice?.(0, 10) || "",
          })),
        );

        setStats((prev) =>
          prev.map((s) => {
            if (s.key === "patients") {
              return {
                ...s,
                value: `${admittedRows.length} জন`,
              };
            }

            if (s.key === "beds") {
              return {
                ...s,
                value: `${Math.max(totalBeds - admittedRows.length, 0)} / ${totalBeds}`,
              };
            }

            return s;
          }),
        );
      } else {
        setAdmitted([]);
      }
    } catch (e) {
      console.error(e);
      setAdmitted([]);
    }
  };

  const dischargePatient = async (id) => {
    if (!window.confirm("রোগী ডিসচার্জ করতে চান?")) return;

    try {
      const r = await fetch(`${API}/api/hospital/admissions/${id}/discharge`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const j = await r.json();

      if (!j?.ok) {
        alert(j?.error || "ডিসচার্জ করা যায়নি");
        return;
      }

      await fetchAdmitted();
      await fetchSummary();

      alert("রোগী ডিসচার্জ করা হয়েছে");
    } catch (e) {
      console.error(e);
      alert("ডিসচার্জ করা যায়নি");
    }
  };

  useEffect(() => {
    fetchSummary();
    fetchActiveDoctors();
    fetchAppointmentRequests();
    fetchAmbulances();
    fetchUnits();
    fetchAdmitted();
    fetchEmergencyCases();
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

    const onEmergencyNew = () => {
      fetchEmergencyCases();
      fetchSummary();
    };

    socket.on("connect", onConnect);
    socket.on("invite:accepted", onAccepted);
    socket.on("invite:declined", onDeclined);
    socket.on("appointment:new", onAppointmentNew);
    socket.on("emergency:new", onEmergencyNew);

    if (socket.connected) onConnect();

    return () => {
      socket.off("connect", onConnect);
      socket.off("invite:accepted", onAccepted);
      socket.off("invite:declined", onDeclined);
      socket.off("appointment:new", onAppointmentNew);
      socket.off("emergency:new", onEmergencyNew);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [HOSPITAL_ID, token]);

  const fetchAmbulances = async () => {
    if (!token || !HOSPITAL_ID) return;

    try {
      const headers = { Authorization: `Bearer ${token}` };

      const r = await fetch(
        `${API}/api/hospital/ambulances?hospital_id=${encodeURIComponent(HOSPITAL_ID)}`,
        { headers },
      );

      const j = await r.json();

      if (j?.ok) {
        setAmbulances(j.data || []);
      } else {
        setAmbulances([]);
      }
    } catch {
      setAmbulances([]);
    }
  };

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

  const searchDoctorsForInvite = async (keyword) => {
    setDoctorSearch(keyword);

    if (!keyword.trim()) {
      setDoctorResults([]);
      return;
    }

    setDoctorSearchLoading(true);

    try {
      const r = await fetch(
        `${API}/api/linking/doctors/search?q=${encodeURIComponent(keyword)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      const j = await r.json();

      if (j?.ok) {
        setDoctorResults(j.data || []);
      } else {
        setDoctorResults([]);
      }
    } catch {
      setDoctorResults([]);
    } finally {
      setDoctorSearchLoading(false);
    }
  };

  const sendDoctorInvite = async (doctor_user_id) => {
    try {
      const r = await fetch(`${API}/api/linking/invite`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          hospital_id: HOSPITAL_ID,
          doctor_user_id,
        }),
      });

      const j = await r.json();

      if (!j?.ok) {
        alert(j?.error || "ইনভাইট পাঠানো যায়নি");
        return;
      }

      setDoctorResults((prev) =>
        prev.map((d) =>
          d.id === doctor_user_id ? { ...d, invite_status: "Pending" } : d,
        ),
      );
    } catch {
      alert("ইনভাইট পাঠানো যায়নি");
    }
  };

  const saveUnit = async (e) => {
    e.preventDefault();

    if (!unitForm.name.trim()) {
      alert("ইউনিট নাম দিন");
      return;
    }

    try {
      const r = await fetch(`${API}/api/hospital/units`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          hospital_id: HOSPITAL_ID,
          name: unitForm.name,
          code: unitForm.code,
          total_beds: Number(unitForm.total_beds || 0),
        }),
      });

      const j = await r.json();

      if (!j?.ok) {
        alert(j?.error || "ইউনিট সংরক্ষণ করা যায়নি");
        return;
      }

      setUnits((prev) => [
        ...prev,
        {
          id: j.id,
          name: unitForm.name,
          code: unitForm.code,
          total_beds: unitForm.total_beds,
        },
      ]);

      setUnitForm({
        name: "",
        code: "",
        total_beds: "",
      });

      alert("ইউনিট যোগ হয়েছে");
    } catch (e) {
      console.error(e);
      alert("ইউনিট সংরক্ষণ করা যায়নি");
    }
  };

  const saveAmbulance = async (e) => {
    e.preventDefault();

    if (
      !ambulanceForm.vehicle_no ||
      !ambulanceForm.tracking_number ||
      !ambulanceForm.driver_name
    ) {
      alert("অ্যাম্বুলেন্স নম্বর, ট্র্যাকিং নম্বর এবং ড্রাইভারের নাম দিন");
      return;
    }

    const fd = new FormData();
    fd.append("hospital_id", HOSPITAL_ID);
    fd.append("vehicle_no", ambulanceForm.vehicle_no);
    fd.append("tracking_number", ambulanceForm.tracking_number);
    fd.append("driver_name", ambulanceForm.driver_name);
    fd.append("driver_phone", ambulanceForm.driver_phone);
    fd.append("driver_license_no", ambulanceForm.driver_license_no);

    try {
      const r = await fetch(`${API}/api/hospital/ambulances`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: fd,
      });

      const j = await r.json();

      if (!j?.ok) {
        alert(j?.error || "অ্যাম্বুলেন্স যোগ করা যায়নি");
        return;
      }

      setAmbulances((prev) => [
        ...prev,
        {
          id: j.id,
          ...ambulanceForm,
        },
      ]);

      setAmbulanceForm({
        vehicle_no: "",
        tracking_number: "",
        type: "Basic Ambulance",
        driver_name: "",
        driver_phone: "",
        driver_license_no: "",
      });

      setAmbulanceModal(false);
    } catch {
      alert("অ্যাম্বুলেন্স যোগ করা যায়নি");
    }
  };

  const toggleAmbulanceStatus = async (ambulance) => {
    const isOnDuty = ambulance.status === "On Duty";

    const url = isOnDuty
      ? `${API}/api/hospital/ambulances/${ambulance.id}/arrived`
      : `${API}/api/hospital/ambulances/${ambulance.id}/release`;

    try {
      const r = await fetch(url, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const j = await r.json();

      if (!j?.ok) {
        alert(j?.error || "Failed to update ambulance");
        return;
      }

      setAmbulances((prev) =>
        prev.map((a) =>
          a.id === ambulance.id ? { ...a, status: j.status } : a,
        ),
      );
    } catch (err) {
      console.error(err);
      alert("Failed to update ambulance");
    }
  };

  const fetchAllAdmissions = async () => {
    const headers = { Authorization: `Bearer ${token}` };

    const activeRes = await fetch(
      `${API}/api/hospital/admissions?hospital_id=${HOSPITAL_ID}&active=1&page=1&pageSize=100`,
      { headers },
    );

    const releasedRes = await fetch(
      `${API}/api/hospital/admissions?hospital_id=${HOSPITAL_ID}&active=0&page=1&pageSize=100`,
      { headers },
    );

    const activeJson = await activeRes.json();
    const releasedJson = await releasedRes.json();

    if (activeJson?.ok) {
      setAdmitted(
        (activeJson.data || []).map((row) => ({
          id: row.id,
          name: row.name || row.patient_name || "",
          phone: row.phone || row.patient_phone || row.patient?.phone || "",
          ward: row.ward || "",
          bed_no: row.bed_no || row.bed || "",
          admitted_at: row.admitted_at,
          discharged_at: row.discharged_at,
          date: row.admitted_at?.slice?.(0, 10) || "",
        })),
      );
    }

    if (releasedJson?.ok) setReleasedPatients(releasedJson.data || []);

    setAdmissionListModal(true);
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
                className="px-4 py-2 rounded-full bg-[#0E5F85] text-white text-sm hover:bg-[#0C5071]"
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
                onClick={() => setAssignModal(true)}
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
                            `/hospital/doctors/${encodeURIComponent(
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

          {/* Special Units */}
          <div className="xl:col-span-2 bg-[#E6EAEE]/70 rounded-2xl p-5 border border-gray-100 ring-1 ring-black/5 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20 transition-shadow">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-[#0B2B3A]">
                🏥 বিশেষ ইউনিটসমূহ
              </h3>

              <button
                onClick={() => setUnitModal(true)}
                className="px-4 py-2 rounded-full bg-[#0E5F85] text-white text-sm hover:bg-[#0C5071]"
              >
                নতুন ইউনিট যোগ করুন
              </button>
            </div>

            <div className="space-y-3 max-h-[285px] overflow-y-auto pr-2 custom-scroll">
              {units.length === 0 ? (
                <div className="p-6 rounded-xl border text-center text-gray-500 shadow-sm shadow-black/5">
                  কোনো বিশেষ ইউনিট পাওয়া যায়নি।
                </div>
              ) : (
                units.map((unit, index) => (
                  <div
                    key={unit.id}
                    className="p-4 rounded-xl border hover:bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm shadow-black/5 hover:shadow-md hover:shadow-black/10 transition-shadow"
                  >
                    <div>
                      <div className="font-bold text-[#0B2B3A]">
                        {index + 1}. {unit.name}
                      </div>

                      <div className="text-sm text-[#2C4D5F] mt-1">
                        ইউনিট কোড: {unit.code || "—"} · মোট বেড:{" "}
                        {unit.total_beds ?? "—"}
                      </div>
                    </div>

                    <span className="px-4 py-2 rounded-full bg-[#0E5F85] text-white text-sm">
                      সক্রিয়
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="xl:col-span-2 bg-[#E6EAEE]/70 rounded-2xl p-5 border border-gray-100 ring-1 ring-black/5 shadow-md shadow-black/10 hover:shadow-lg hover:shadow-black/20 transition-shadow">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">🚑 চলমান জরুরি কেস</h3>

              <button
                className="px-4 py-2 rounded-full bg-[#0E5F85] text-white text-sm hover:bg-[#0C5071]"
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
                  <div className="text-left text-sm sm:text-base flex-1">
                    <div className="space-y-1">
                      <div className="font-semibold text-[#0E5F85]">
                        {idx + 1}. জরুরি কেস #{c.id}
                      </div>

                      <div className="text-sm text-gray-700">
                        ধরন: {c.emergency_type || "—"}
                      </div>

                      <div className="text-sm text-gray-700">
                        ফোন: {c.phone || "—"}
                      </div>

                      <div className="text-sm text-gray-700 line-clamp-2">
                        {c.description || "—"}
                      </div>

                      <div className="text-sm font-medium text-red-600">
                        {c.alert_status || c.status || "Pending"}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      className="px-3 py-1.5 rounded-full bg-[#0E5F85] hover:bg-[#0C5071] text-white text-sm transition"
                      onClick={() => {
                        setSelectedEmergency(c);
                        fetchEmergencyDetails(c.id);
                      }}
                    >
                      বিস্তারিত
                    </button>

                    {![
                      "accepted",
                      "ambulance_assigned",
                      "completed",
                      "rejected",
                    ].includes(c.alert_status) && (
                      <>
                        <button
                          onClick={() =>
                            updateEmergencyStatus(c.alert_id, "accepted")
                          }
                          className="px-3 py-1.5 rounded-full bg-green-600 hover:bg-green-700 text-white text-sm transition"
                        >
                          গ্রহণ করুন
                        </button>

                        <button
                          onClick={() =>
                            updateEmergencyStatus(c.alert_id, "rejected")
                          }
                          className="px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-sm transition"
                        >
                          বাতিল করুন
                        </button>
                      </>
                    )}

                    {c.alert_status === "accepted" && (
                      <div className="relative">
                        <button
                          onClick={() => openAssignAmbulanceCard(c)}
                          className="px-3 py-1.5 rounded-full bg-blue-700 hover:bg-blue-800 text-white text-sm"
                        >
                          অ্যাম্বুলেন্স অ্যাসাইন
                        </button>

                        {assignAmbulanceCard?.alert_id === c.alert_id && (
                          <div className="absolute right-0 top-10 z-50 w-[330px] bg-white border border-[#0E5F85]/20 rounded-2xl shadow-2xl p-4">
                            <div className="flex items-center justify-between mb-3">
                              <h4 className="font-bold text-[#0E5F85]">
                                🚑 অ্যাম্বুলেন্স নির্বাচন করুন
                              </h4>

                              <button
                                onClick={() => {
                                  setAssignAmbulanceCard(null);
                                  setAvailableAmbulances([]);
                                }}
                                className="text-red-600 font-bold"
                              >
                                ✕
                              </button>
                            </div>

                            {availableAmbulances.length === 0 ? (
                              <p className="text-sm text-gray-500">
                                কোনো Available অ্যাম্বুলেন্স নেই।
                              </p>
                            ) : (
                              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                                {availableAmbulances.map((a) => (
                                  <button
                                    key={a.id}
                                    disabled={assigningAmbulance}
                                    onClick={() =>
                                      assignExistingAmbulance(a.id)
                                    }
                                    className="w-full text-left p-3 rounded-xl border hover:bg-[#E6EAEE] disabled:opacity-60"
                                  >
                                    <div className="font-bold text-[#0E5F85]">
                                      🚑 {a.vehicle_no}
                                    </div>

                                    <div className="text-sm text-gray-700">
                                      ড্রাইভার: {a.driver_name || "—"}
                                    </div>

                                    <div className="text-sm text-gray-700">
                                      ফোন: {a.driver_phone || "—"}
                                    </div>

                                    <div className="text-xs text-green-700 font-bold mt-1">
                                      {a.status || "Available"}
                                    </div>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {c.alert_status === "ambulance_assigned" && (
                      <button
                        onClick={() => openEmergencyAdmission(c)}
                        className="px-3 py-1.5 rounded-full bg-green-600 hover:bg-green-700 text-white text-sm"
                      >
                        ভর্তি করুন
                      </button>
                    )}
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
                onClick={fetchAllAdmissions}
                className="px-4 py-2 rounded-full bg-[#0E5F85] text-white text-sm hover:bg-[#0C5071]"
              >
                সব দেখুন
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
                    — ওয়ার্ড: {r.ward} — বেড: {r.bed_no || r.bed || "—"} — ভর্তি
                    তারিখ: {r.date}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      className="px-3 py-1.5 rounded-full bg-[#0E5F85] hover:bg-[#0C5071] text-white text-sm transition"
                      onClick={() => setSelectedAdmission(r)}
                    >
                      বিস্তারিত
                    </button>

                    <button
                      className="px-3 py-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-sm transition"
                      onClick={() => dischargePatient(r.id)}
                    >
                      ডিসচার্জ
                    </button>
                  </div>
                </li>
              ))}

              {admitted.length === 0 && (
                <li className="p-6 rounded-xl border text-center text-gray-500 shadow-sm shadow-black/5">
                  কোনো ভর্তিকৃত রোগী নেই।
                </li>
              )}
            </ul>
          </div>

          <div className="xl:col-span-2 bg-[#E6EAEE]/70 rounded-2xl p-5 border border-gray-100 ring-1 ring-black/5 shadow-md shadow-black/10">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">🚑 অ্যাম্বুলেন্স সার্ভিস</h3>

              <button
                className="px-3 py-1.5 rounded-full bg-[#0E5F85] text-white hover:bg-[#0C5071] text-sm"
                onClick={() => setAmbulanceModal(true)}
              >
                অ্যাম্বুলেন্স যোগ করুন
              </button>
            </div>

            <ul className="mt-3 space-y-3">
              {ambulances.map((a, idx) => (
                <li
                  key={a.id ?? idx}
                  className="p-4 rounded-xl border hover:bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
                >
                  <div>
                    <div className="font-semibold text-[#0E5F85]">
                      {idx + 1}. {a.vehicle_no || "অ্যাম্বুলেন্স"}
                    </div>

                    <div className="text-sm text-gray-700">
                      ট্র্যাকিং নম্বর: {a.tracking_number || "—"}
                    </div>

                    <div className="text-sm text-gray-700">
                      অপারেটর: {a.driver_name || a.operator_name || "—"}
                    </div>

                    <div className="text-sm text-gray-700">
                      ফোন: {a.driver_phone || a.operator_phone || "—"}
                    </div>

                    <div className="text-sm text-gray-700">
                      স্ট্যাটাস: {a.status || "Available"}
                    </div>
                  </div>

                  <button
                    className={`px-3 py-1.5 rounded-full text-white text-sm ${
                      a.status === "On Duty"
                        ? "bg-[#0E5F85] hover:bg-[#0C5071]"
                        : "bg-red-600 hover:bg-red-700"
                    }`}
                    onClick={() => toggleAmbulanceStatus(a)}
                  >
                    {a.status === "On Duty"
                      ? "অ্যাম্বুলেন্স পৌঁছেছে"
                      : "রিলিজ করুন"}
                  </button>
                </li>
              ))}

              {ambulances.length === 0 && (
                <li className="p-6 rounded-xl border text-center text-gray-500">
                  কোনো অ্যাম্বুলেন্স যোগ করা হয়নি।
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
          onClick={() => setAdmitModal(true)}
          className="shadow-xl rounded-full px-5 py-3 bg-[#0E5F85] text-white font-semibold hover:bg-[#0C5071]"
        >
          ➕ নতুন ভর্তি
        </button>
      </div>

      {assignModal && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => setAssignModal(false)}
        >
          <div
            className="bg-[#E6EAEE] rounded-3xl p-6 w-full max-w-2xl shadow-2xl border border-[#C7D7E2]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-xl font-bold text-[#0B3D56]">
                ডাক্তার অ্যাসাইন
              </h3>

              <button
                onClick={() => setAssignModal(false)}
                className="text-[#0E5F85] font-bold hover:text-red-600"
              >
                ✕
              </button>
            </div>

            <input
              value={doctorSearch}
              onChange={(e) => searchDoctorsForInvite(e.target.value)}
              placeholder="ডাক্তারের নাম, স্পেশালিটি বা ইমেইল দিয়ে খুঁজুন"
              className="w-full rounded-xl border px-4 py-3 bg-white/70 outline-none focus:ring-2 focus:ring-[#0E5F85]"
            />

            <div className="mt-4 space-y-3 max-h-[360px] overflow-y-auto custom-scroll">
              {doctorSearchLoading ? (
                <div className="p-5 text-center text-[#0E5F85] font-semibold">
                  খোঁজা হচ্ছে...
                </div>
              ) : doctorResults.length === 0 ? (
                <div className="p-5 rounded-xl bg-white/70 text-center text-[#607584]">
                  কোনো ডাক্তার পাওয়া যায়নি।
                </div>
              ) : (
                doctorResults.map((doctor) => {
                  const doctorUserId = doctor.id;
                  const alreadySent = doctor.invite_status === "Pending";

                  return (
                    <div
                      key={doctorUserId}
                      className="rounded-xl border border-[#C7D7E2] bg-white/80 p-4 flex items-center justify-between gap-4"
                    >
                      <div>
                        <div className="font-bold text-[#0B3D56]">
                          {doctor.name}
                        </div>

                        <div className="text-sm text-[#2C4D5F]">
                          {doctor.specialization ||
                            doctor.speciality ||
                            "ডাক্তার"}
                        </div>

                        <div className="text-xs text-[#607584] mt-1">
                          {doctor.phone || "—"} · {doctor.email || "—"}
                        </div>
                      </div>

                      <button
                        disabled={alreadySent}
                        onClick={() => sendDoctorInvite(doctorUserId)}
                        className={`px-4 py-2 rounded-full text-sm font-bold text-white ${
                          alreadySent
                            ? "bg-gray-400 cursor-not-allowed"
                            : "bg-[#0E5F85] hover:bg-[#0C5071]"
                        }`}
                      >
                        {alreadySent ? "ইনভাইট পাঠানো হয়েছে" : "ইনভাইট পাঠান"}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {unitModal && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => setUnitModal(false)}
        >
          <div
            className="bg-[#E6EAEE] rounded-3xl p-6 w-full max-w-2xl shadow-2xl border border-[#C7D7E2]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-xl font-bold text-[#0B3D56]">
                বিশেষ ইউনিট পরিচালনা
              </h3>

              <button
                onClick={() => setUnitModal(false)}
                className="text-[#0E5F85] font-bold hover:text-red-600"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={saveUnit}
              className="grid grid-cols-1 md:grid-cols-3 gap-3"
            >
              <input
                value={unitForm.name}
                onChange={(e) =>
                  setUnitForm({ ...unitForm, name: e.target.value })
                }
                placeholder="ইউনিটের নাম"
                className="rounded-xl border px-4 py-2 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <input
                value={unitForm.code}
                onChange={(e) =>
                  setUnitForm({ ...unitForm, code: e.target.value })
                }
                placeholder="ইউনিট কোড"
                className="rounded-xl border px-4 py-2 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <input
                value={unitForm.total_beds}
                onChange={(e) =>
                  setUnitForm({ ...unitForm, total_beds: e.target.value })
                }
                placeholder="মোট বেড"
                type="number"
                className="rounded-xl border px-4 py-2 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <button
                type="submit"
                className="md:col-span-3 rounded-xl bg-[#0E5F85] text-white font-bold py-3 hover:bg-[#0C5071]"
              >
                ইউনিট যোগ করুন
              </button>
            </form>

            <div className="mt-5 space-y-3 max-h-[300px] overflow-y-auto custom-scroll">
              {units.length === 0 ? (
                <div className="p-5 rounded-xl bg-white/70 text-center text-[#607584]">
                  কোনো বিশেষ ইউনিট পাওয়া যায়নি।
                </div>
              ) : (
                units.map((unit) => (
                  <div
                    key={unit.id}
                    className="rounded-xl border border-[#C7D7E2] bg-white/80 p-4 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-[#0B3D56]">
                        {unit.name}
                      </div>
                      <div className="text-sm text-[#2C4D5F]">
                        কোড: {unit.code || "—"} · মোট বেড:{" "}
                        {unit.total_beds || "—"}
                      </div>
                    </div>

                    <span className="px-4 py-2 rounded-full bg-[#0E5F85] text-white text-sm">
                      সক্রিয়
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* keep your admitModal code below this exactly as it is */}

      {admitModal && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => setAdmitModal(false)}
        >
          <div
            className="bg-[#E6EAEE] rounded-3xl p-6 w-full max-w-3xl shadow-2xl border border-[#C7D7E2]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-xl font-bold text-[#0B3D56]">
                নতুন রোগী ভর্তি
              </h3>

              <button
                onClick={() => setAdmitModal(false)}
                className="text-[#0E5F85] font-bold hover:text-red-600"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={submitAdmission}
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <input
                name="patient_name"
                value={admitForm.patient_name}
                onChange={handleAdmitChange}
                placeholder="রোগীর নাম *"
                className="rounded-xl border px-4 py-2 focus:ring-2 focus:ring-[#0E5F85] outline-none"
              />

              <input
                name="patient_age"
                value={admitForm.patient_age}
                onChange={handleAdmitChange}
                placeholder="বয়স *"
                type="number"
                className="rounded-xl border px-4 py-2 focus:ring-2 focus:ring-[#0E5F85] outline-none"
              />

              <select
                name="patient_gender"
                value={admitForm.patient_gender}
                onChange={handleAdmitChange}
                className="rounded-xl border px-4 py-2 focus:ring-2 focus:ring-[#0E5F85] outline-none"
              >
                <option value="">লিঙ্গ নির্বাচন করুন *</option>
                <option value="Male">পুরুষ</option>
                <option value="Female">নারী</option>
                <option value="Other">অন্যান্য</option>
              </select>

              <input
                name="patient_phone"
                value={admitForm.patient_phone}
                onChange={handleAdmitChange}
                placeholder="রোগীর ফোন নম্বর"
                className="rounded-xl border px-4 py-2 focus:ring-2 focus:ring-[#0E5F85] outline-none"
              />

              <input
                name="emergency_contact"
                value={admitForm.emergency_contact}
                onChange={handleAdmitChange}
                placeholder="জরুরি যোগাযোগ নম্বর"
                className="rounded-xl border px-4 py-2 focus:ring-2 focus:ring-[#0E5F85] outline-none"
              />

              <select
                value={admitForm.unit_id || ""}
                onChange={(e) =>
                  setAdmitForm({
                    ...admitForm,
                    unit_id: e.target.value,
                  })
                }
                className="rounded-2xl border border-[#607D8B] bg-[#E6EAEE] px-4 py-3 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              >
                <option value="">ইউনিট নির্বাচন করুন *</option>

                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name}
                    {unit.code ? ` (${unit.code})` : ""}
                  </option>
                ))}
              </select>

              <input
                name="ward"
                value={admitForm.ward}
                onChange={handleAdmitChange}
                placeholder="ওয়ার্ড *"
                className="rounded-xl border px-4 py-2 focus:ring-2 focus:ring-[#0E5F85] outline-none"
              />

              <input
                name="bed_no"
                value={admitForm.bed_no}
                onChange={handleAdmitChange}
                placeholder="বেড নম্বর *"
                className="rounded-xl border px-4 py-2 focus:ring-2 focus:ring-[#0E5F85] outline-none"
              />

              <select
                name="doctor_id"
                value={admitForm.doctor_id}
                onChange={(e) => {
                  const selected = activeDoctors.find(
                    (d) => String(d.doctor_user_id || d.id) === e.target.value,
                  );

                  setAdmitForm({
                    ...admitForm,
                    doctor_id: e.target.value,
                    doctor_name: selected?.name || "",
                  });
                }}
                className="rounded-xl border px-4 py-2 focus:ring-2 focus:ring-[#0E5F85] outline-none md:col-span-2"
              >
                <option value="">দায়িত্বপ্রাপ্ত ডাক্তার নির্বাচন করুন</option>

                {activeDoctors.map((doctor) => (
                  <option
                    key={doctor.doctor_user_id || doctor.id}
                    value={doctor.doctor_user_id || doctor.id}
                  >
                    {doctor.name} —{" "}
                    {doctor.specialization ||
                      doctor.speciality ||
                      doctor.specialty ||
                      "ডাক্তার"}
                  </option>
                ))}
              </select>

              <textarea
                name="address"
                value={admitForm.address}
                onChange={handleAdmitChange}
                placeholder="ঠিকানা"
                className="rounded-xl border px-4 py-2 focus:ring-2 focus:ring-[#0E5F85] outline-none md:col-span-2"
              />

              <textarea
                name="reason"
                value={admitForm.reason}
                onChange={handleAdmitChange}
                placeholder="ভর্তির কারণ / প্রধান সমস্যা *"
                className="rounded-xl border px-4 py-2 focus:ring-2 focus:ring-[#0E5F85] outline-none md:col-span-2"
              />

              <textarea
                name="notes"
                value={admitForm.notes}
                onChange={handleAdmitChange}
                placeholder="অতিরিক্ত নোট"
                className="rounded-xl border px-4 py-2 focus:ring-2 focus:ring-[#0E5F85] outline-none md:col-span-2"
              />

              <button
                type="submit"
                disabled={admitLoading}
                className="md:col-span-2 rounded-xl bg-[#0E5F85] text-white font-bold py-3 hover:bg-[#0C5071] disabled:opacity-60"
              >
                {admitLoading ? "ভর্তি করা হচ্ছে..." : "রোগী ভর্তি করুন"}
              </button>
            </form>
          </div>
        </div>
      )}

      {ambulanceModal && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => setAmbulanceModal(false)}
        >
          <div
            className="bg-[#E6EAEE] rounded-3xl p-6 w-full max-w-2xl shadow-2xl border border-[#C7D7E2]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-xl font-bold text-[#0B3D56]">
                অ্যাম্বুলেন্স যোগ করুন
              </h3>

              <button
                onClick={() => setAmbulanceModal(false)}
                className="text-[#0E5F85] font-bold hover:text-red-600"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={saveAmbulance}
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              <input
                value={ambulanceForm.vehicle_no}
                onChange={(e) =>
                  setAmbulanceForm({
                    ...ambulanceForm,
                    vehicle_no: e.target.value,
                  })
                }
                placeholder="গাড়ির নম্বর"
                className="rounded-xl border px-4 py-3 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />
              <input
                value={ambulanceForm.driver_phone}
                onChange={(e) =>
                  setAmbulanceForm({
                    ...ambulanceForm,
                    driver_phone: e.target.value,
                  })
                }
                placeholder="ড্রাইভারের ফোন"
                className="rounded-xl border px-4 py-3 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <select
                value={ambulanceForm.type}
                onChange={(e) =>
                  setAmbulanceForm({
                    ...ambulanceForm,
                    type: e.target.value,
                  })
                }
                className="rounded-xl border px-4 py-3 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              >
                <option value="Basic">Basic Ambulance</option>
                <option value="ICU">ICU Ambulance</option>
                <option value="Freezing">Freezing Ambulance</option>
              </select>

              <input
                value={ambulanceForm.driver_name}
                onChange={(e) =>
                  setAmbulanceForm({
                    ...ambulanceForm,
                    driver_name: e.target.value,
                  })
                }
                placeholder="ড্রাইভারের নাম"
                className="rounded-xl border px-4 py-3 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <input
                value={ambulanceForm.tracking_number}
                onChange={(e) =>
                  setAmbulanceForm({
                    ...ambulanceForm,
                    tracking_number: e.target.value,
                  })
                }
                placeholder="ট্র্যাকিং নম্বর"
                className="md:col-span-2 rounded-xl border px-4 py-3 outline-none focus:ring-2 focus:ring-[#0E5F85]"
              />

              <button
                type="submit"
                className="md:col-span-2 rounded-xl bg-[#0E5F85] text-white font-bold py-3 hover:bg-[#0C5071]"
              >
                অ্যাম্বুলেন্স সংরক্ষণ
              </button>
            </form>

            <div className="mt-5 space-y-3 max-h-[300px] overflow-y-auto custom-scroll">
              {ambulances.length === 0 ? (
                <div className="p-5 rounded-xl bg-white/70 text-center text-[#607584]">
                  কোনো অ্যাম্বুলেন্স যোগ করা হয়নি।
                </div>
              ) : (
                ambulances.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-[#C7D7E2] bg-white/80 p-4 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-bold text-[#0B3D56]">
                        {a.vehicle_no}
                      </div>

                      <div className="text-sm text-[#2C4D5F]">
                        {a.type} · {a.driver_name}
                      </div>

                      <div className="text-xs text-[#607584] mt-1">
                        {a.driver_phone}
                      </div>
                    </div>

                    <span className="px-4 py-2 rounded-full bg-green-600 text-white text-sm">
                      সক্রিয়
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {admissionListModal && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => setAdmissionListModal(false)}
        >
          <div
            className="bg-[#E6EAEE] rounded-3xl p-6 w-full max-w-4xl shadow-2xl border border-[#C7D7E2]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-xl font-bold text-[#0B3D56]">
                ভর্তি রোগীর তালিকা
              </h3>

              <button
                onClick={() => setAdmissionListModal(false)}
                className="text-[#0E5F85] font-bold hover:text-red-600"
              >
                ✕
              </button>
            </div>

            <h4 className="font-bold text-[#0B3D56] mb-2">
              বর্তমানে ভর্তি রোগী
            </h4>

            <div className="space-y-2 mb-6">
              {admitted.length === 0 ? (
                <div className="p-4 bg-white/70 rounded-xl text-center text-[#607584]">
                  কোনো ভর্তি রোগী নেই।
                </div>
              ) : (
                admitted.map((p) => (
                  <div key={p.id} className="p-4 rounded-xl border bg-white/80">
                    {p.name} — ওয়ার্ড: {p.ward || "—"} — বেড:{" "}
                    {p.bed_no || p.bed || "—"}
                  </div>
                ))
              )}
            </div>

            <h4 className="font-bold text-[#0B3D56] mb-2">ডিসচার্জ রোগী</h4>

            <div className="space-y-2 max-h-[300px] overflow-y-auto custom-scroll">
              {releasedPatients.length === 0 ? (
                <div className="p-4 bg-white/70 rounded-xl text-center text-[#607584]">
                  কোনো ডিসচার্জ রোগী নেই।
                </div>
              ) : (
                releasedPatients.map((p) => (
                  <div key={p.id} className="p-4 rounded-xl border bg-white/80">
                    {p.name} — ওয়ার্ড: {p.ward || "—"} — বেড: {p.bed_no || "—"}{" "}
                    — ডিসচার্জ: {p.discharged_at?.slice?.(0, 10) || "—"}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {selectedEmergency && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => {
            setSelectedEmergency(null);
            setEmergencyFiles([]);
          }}
        >
          <div
            className="w-full max-w-2xl bg-[#E6EAEE] rounded-3xl shadow-2xl border border-white/50 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0E5F85] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-2xl font-extrabold">
                  🚨 জরুরি কেস #{selectedEmergency.id}
                </h3>

                <p className="text-sm text-white/80 mt-1">
                  {selectedEmergency.emergency_type || "জরুরি অবস্থা"}
                </p>
              </div>

              <button
                onClick={() => {
                  setSelectedEmergency(null);
                  setEmergencyFiles([]);
                }}
                className="text-3xl font-bold hover:text-red-300"
              >
                ×
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white rounded-2xl p-4 shadow-sm">
                  <div className="text-sm text-gray-500">যোগাযোগ নম্বর</div>

                  <div className="font-bold text-lg text-[#0E5F85]">
                    {selectedEmergency.phone || "—"}
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-4 shadow-sm">
                  <div className="text-sm text-gray-500">বর্তমান অবস্থা</div>

                  <div className="font-bold text-lg text-red-600">
                    {selectedEmergency.alert_status || "Pending"}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-5 shadow-sm">
                <div className="font-bold text-[#0E5F85] mb-2">বিস্তারিত</div>

                <p className="text-gray-700 leading-relaxed">
                  {selectedEmergency.description || "কোনো বিস্তারিত নেই"}
                </p>
              </div>

              {emergencyFiles.length > 0 && (
                <div className="bg-white rounded-2xl p-5 shadow-sm">
                  <div className="font-bold text-[#0E5F85] mb-3">
                    ছবি / ভিডিও
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {emergencyFiles.map((f) => (
                      <div
                        key={f.id}
                        className="overflow-hidden rounded-2xl border bg-gray-100"
                      >
                        {f.file_type?.startsWith("image") ? (
                          <img
                            src={`${API}${f.file_url}`}
                            alt=""
                            className="w-full h-56 object-cover"
                          />
                        ) : (
                          <video controls className="w-full h-56 object-cover">
                            <source
                              src={`${API}${f.file_url}`}
                              type={f.file_type}
                            />
                          </video>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-2">
                <a
                  href={`tel:${selectedEmergency.phone}`}
                  className="px-5 py-3 rounded-2xl bg-[#0E5F85] text-white font-semibold hover:bg-[#0C5071]"
                >
                  📞 কল করুন
                </a>

                {selectedEmergency.alert_status !== "accepted" && (
                  <>
                    <button
                      onClick={() => {
                        updateEmergencyStatus(
                          selectedEmergency.alert_id,
                          "accepted",
                        );

                        setSelectedEmergency((s) =>
                          s
                            ? {
                                ...s,
                                alert_status: "accepted",
                              }
                            : s,
                        );
                      }}
                      className="px-5 py-3 rounded-2xl bg-green-600 text-white font-semibold hover:bg-green-700"
                    >
                      ✅ গ্রহণ করুন
                    </button>

                    <button
                      onClick={() => {
                        updateEmergencyStatus(
                          selectedEmergency.alert_id,
                          "rejected",
                        );

                        setSelectedEmergency(null);
                        setEmergencyFiles([]);
                      }}
                      className="px-5 py-3 rounded-2xl bg-red-600 text-white font-semibold hover:bg-red-700"
                    >
                      ❌ বাতিল করুন
                    </button>
                  </>
                )}

                {selectedEmergency.alert_status === "accepted" && (
                  <button
                    onClick={() =>
                      navigate(`/hospital/emergencies/${selectedEmergency.id}`)
                    }
                    className="px-5 py-3 rounded-2xl bg-blue-700 text-white font-semibold hover:bg-blue-800"
                  >
                    🚑 অ্যাম্বুলেন্স অ্যাসাইন
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedAdmission && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          onClick={() => setSelectedAdmission(null)}
        >
          <div
            className="bg-[#E6EAEE] rounded-3xl p-6 w-full max-w-xl shadow-2xl border border-[#C7D7E2]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-xl font-bold text-[#0B3D56]">
                রোগীর বিস্তারিত
              </h3>
              <button
                onClick={() => setSelectedAdmission(null)}
                className="text-[#0E5F85] font-bold hover:text-red-600"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-[#0B2B3A]">
              <p>
                <b>নাম:</b> {selectedAdmission.name || "—"}
              </p>
              <p>
                <b>ফোন:</b> {selectedAdmission.phone || "—"}
              </p>
              <p>
                <b>ওয়ার্ড:</b> {selectedAdmission.ward || "—"}
              </p>
              <p>
                <b>বেড:</b>{" "}
                {selectedAdmission.bed_no || selectedAdmission.bed || "—"}
              </p>
              <p>
                <b>ভর্তি তারিখ:</b>{" "}
                {selectedAdmission.admitted_at?.slice?.(0, 10) ||
                  selectedAdmission.date ||
                  "—"}
              </p>
              <p>
                <b>ডিসচার্জ:</b>{" "}
                {selectedAdmission.discharged_at?.slice?.(0, 10) ||
                  "এখনো ভর্তি আছে"}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
