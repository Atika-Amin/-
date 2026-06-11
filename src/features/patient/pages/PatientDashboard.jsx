// src/dashborad/PatientDashboard.jsx
import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  GoogleMap,
  Marker,
  OverlayView,
  DirectionsRenderer,
  useLoadScript,
} from "@react-google-maps/api";

export default function PatientDashboard() {
  const navigate = useNavigate();

  const { isLoaded } = useLoadScript({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: ["places"],
  });

  const defaultCenter = {
    lat: 23.8103,
    lng: 90.4125,
  };

  const [userLocation, setUserLocation] = useState(null);
  const [mapInstance, setMapInstance] = useState(null);
  const [nearbyHospitals, setNearbyHospitals] = useState([]);
  const [hoveredHospital, setHoveredHospital] = useState(null);
  const [selectedHospital, setSelectedHospital] = useState(null);
  const [directions, setDirections] = useState(null);
  const [hoverTimeout, setHoverTimeout] = useState(null);
  const [fileBarFile, setFileBarFile] = useState(null);

  const [avatarUrl, setAvatarUrl] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [symptomInput, setSymptomInput] = useState("");
  const [doctorSearch, setDoctorSearch] = useState("");

  const [bimaStatus, setBimaStatus] = useState("");
  const [bimaProvider, setBimaProvider] = useState("");
  const [bimaValidTill, setBimaValidTill] = useState("");

  const [stats, setStats] = useState({
    active_prescriptions: 0,
    booked_appointments: 0,
    last_health_check: "—",
  });

  const [doctors, setDoctors] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [records, setRecords] = useState([]);
  const [tips, setTips] = useState([]);
  const [activities, setActivities] = useState([]);

  const [notifications, setNotifications] = useState(0);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationList, setNotificationList] = useState([]);

  const mapTheme = [
    {
      elementType: "geometry",
      stylers: [{ color: "#dbeafe" }],
    },
    {
      elementType: "labels.text.fill",
      stylers: [{ color: "#0E5F85" }],
    },
    {
      featureType: "road",
      elementType: "geometry",
      stylers: [{ color: "#ffffff" }],
    },
    {
      featureType: "water",
      elementType: "geometry",
      stylers: [{ color: "#93c5fd" }],
    },
    {
      featureType: "poi.medical",
      elementType: "geometry",
      stylers: [{ color: "#fecaca" }],
    },
  ];

  const getToken = () => {
    const rawAuth =
      localStorage.getItem("auth") || sessionStorage.getItem("auth");
    const parsed = rawAuth ? JSON.parse(rawAuth) : null;

    return (
      localStorage.getItem("token") ||
      sessionStorage.getItem("token") ||
      parsed?.token ||
      ""
    );
  };

  const loadNotifications = async () => {
    const token = getToken();
    if (!token) return;

    try {
      const res = await fetch("/api/patient/notifications", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const data = await res.json();
        setNotificationList(data.notifications || []);
      }
    } catch (error) {
      console.error("Failed to load notifications:", error);
    }
  };

  useEffect(() => {
    if (!navigator.geolocation) {
      setUserLocation(defaultCenter);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      (err) => {
        console.error("Location error:", err);
        setUserLocation(defaultCenter);
      },
    );
  }, []);

  const getDistanceKm = (a, b) => {
    const R = 6371;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLng = ((b.lng - a.lng) * Math.PI) / 180;

    const lat1 = (a.lat * Math.PI) / 180;
    const lat2 = (b.lat * Math.PI) / 180;

    const x =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);

    return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  };

  const loadNearbyHospitals = (map) => {
    if (!userLocation || !window.google || !map) return;

    const service = new window.google.maps.places.PlacesService(map);

    service.nearbySearch(
      {
        location: userLocation,
        radius: 3000,
        keyword: "hospital",
      },
      (results, status) => {
        console.log("Places status:", status, results);

        if (status === window.google.maps.places.PlacesServiceStatus.OK) {
          const onlyWithin5Km = (results || []).filter((hospital) => {
            if (!hospital.geometry?.location) return false;

            const hospitalLocation = {
              lat: hospital.geometry.location.lat(),
              lng: hospital.geometry.location.lng(),
            };

            return getDistanceKm(userLocation, hospitalLocation) <= 5;
          });

          setNearbyHospitals(onlyWithin5Km);
        } else {
          setNearbyHospitals([]);
        }
      },
    );
  };

  const openHospitalRoute = (hospital) => {
    if (!window.google || !userLocation || !hospital.geometry?.location) return;

    const directionsService = new window.google.maps.DirectionsService();

    const hospitalPosition = {
      lat: hospital.geometry.location.lat(),
      lng: hospital.geometry.location.lng(),
    };

    directionsService.route(
      {
        origin: userLocation,
        destination: hospitalPosition,
        travelMode: window.google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status === "OK") {
          setDirections(result);
          setSelectedHospital(hospital);
        } else {
          console.error("Directions error:", status);
        }
      },
    );
  };

  useEffect(() => {
    if (mapInstance && userLocation) {
      loadNearbyHospitals(mapInstance);
    }
  }, [mapInstance, userLocation]);

  useEffect(() => {
    const rawAuth =
      localStorage.getItem("auth") || sessionStorage.getItem("auth");
    const parsed = rawAuth ? JSON.parse(rawAuth) : null;
    const token = getToken();

    if (parsed?.user?.name) setDisplayName(parsed.user.name);

    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    const headers = { Authorization: `Bearer ${token}` };

    async function loadDashboard() {
      try {
        const [
          profileRes,
          bimaRes,
          statsRes,
          doctorsRes,
          prescriptionsRes,
          recordsRes,
          tipsRes,
          activitiesRes,
          notificationsRes,
        ] = await Promise.all([
          fetch("/api/patient/me", { headers }),
          fetch("/api/patient/bima", { headers }),
          fetch("/api/patient/dashboard/stats", { headers }),
          fetch("/api/patient/doctors/recommended", { headers }),
          fetch("/api/patient/prescriptions", { headers }),
          fetch("/api/patient/medical-records", { headers }),
          fetch("/api/health-tips", { headers }),
          fetch("/api/patient/activities", { headers }),
          fetch("/api/patient/notifications/count", { headers }),
        ]);

        if (profileRes.ok) {
          const data = await profileRes.json();
          setAvatarUrl(data?.profile?.avatar_url || "");
          setDisplayName(data?.profile?.name || "");
        }

        if (bimaRes.ok) {
          const data = await bimaRes.json();
          const b = data?.bima;

          if (b) {
            setBimaStatus(b.status || "");
            setBimaProvider(b.provider || "");
            setBimaValidTill(b.valid_till || "");
          }
        }

        if (statsRes.ok) setStats(await statsRes.json());

        if (doctorsRes.ok) {
          const data = await doctorsRes.json();
          setDoctors(data?.doctors || []);
        }

        if (prescriptionsRes.ok) {
          const data = await prescriptionsRes.json();
          setPrescriptions(data?.prescriptions || []);
        }

        if (recordsRes.ok) {
          const data = await recordsRes.json();
          setRecords(data?.records || []);
        }

        if (tipsRes.ok) {
          const data = await tipsRes.json();
          setTips(data?.tips || []);
        }

        if (activitiesRes.ok) {
          const data = await activitiesRes.json();
          setActivities(data?.activities || []);
        }

        if (notificationsRes.ok) {
          const data = await notificationsRes.json();
          setNotifications(data?.count || 0);
        }
      } catch (error) {
        console.error("Dashboard load failed:", error);
      }
    }

    loadDashboard();
  }, [navigate]);

  const avatarSrc = avatarUrl || "/image/avatar-patient.png";

  const handleLogout = () => {
    try {
      localStorage.removeItem("auth");
      localStorage.removeItem("token");
      sessionStorage.removeItem("auth");
      sessionStorage.removeItem("token");
    } catch {}

    navigate("/", { replace: true });
  };

  const bimaStatusBn = useMemo(() => {
    switch ((bimaStatus || "").toLowerCase()) {
      case "active":
        return "সক্রিয়";
      case "pending":
        return "অপেক্ষমান";
      case "expired":
        return "মেয়াদোত্তীর্ণ";
      case "inactive":
        return "নিষ্ক্রিয়";
      case "suspended":
        return "স্থগিত";
      default:
        return "—";
    }
  }, [bimaStatus]);

  const filteredDoctors = useMemo(() => {
    const q = doctorSearch.toLowerCase().trim();

    if (!q) return doctors;

    return doctors.filter((doctor) => {
      const text = `
        ${doctor.name || ""}
        ${doctor.specialty || ""}
        ${doctor.specialization || ""}
        ${doctor.hospital || ""}
        ${doctor.hospital_name || ""}
        ${doctor.working_hospital_name || ""}
      `.toLowerCase();

      return text.includes(q);
    });
  }, [doctorSearch, doctors]);

  const openEmergency = async () => {
    try {
      const token = getToken();

      const res = await fetch("/api/patient/emergencies/active/current", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await res.json();

      if (data?.emergency?.id) {
        navigate(`/patient/emergencies/${data.emergency.id}`);
        return;
      }

      navigate("/patient/emergencies");
    } catch (e) {
      console.error(e);
      navigate("/patient/emergencies");
    }
  };

  return (
    <div className="font-sans text-gray-800 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4]">
      <header className="sticky top-0 z-40 bg-gradient-to-r from-[#1878A9] via-[#306C8E] via-[#005076] to-[#6B92A4] text-white border-b border-white/20 shadow-md">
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
            <div className="relative">
              <button
                onClick={() => {
                  setNotificationOpen((prev) => {
                    const next = !prev;

                    if (next) {
                      setNotifications(0);
                    }

                    return next;
                  });

                  loadNotifications();
                }}
                className="relative p-2 rounded-full hover:bg-white/10"
                aria-label="Notifications"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-6 h-6"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path d="M12 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 006 14h12a1 1 0 00.707-1.707L18 11.586V8a6 6 0 00-6-6z" />
                  <path d="M8 15a4 4 0 008 0H8z" />
                </svg>

                {notifications > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 px-1.5 py-0.5 text-[10px] font-medium bg-red-600 text-white rounded-full">
                    {notifications}
                  </span>
                )}
              </button>

              {notificationOpen && (
                <div className="absolute right-0 mt-3 w-96 bg-white text-gray-800 rounded-2xl shadow-2xl ring-1 ring-black/10 overflow-hidden z-50">
                  <div className="px-4 py-3 border-b bg-[#F8FAFB]">
                    <h3 className="font-bold text-[#0E5F85]">নোটিফিকেশন</h3>
                  </div>

                  <div className="max-h-96 overflow-y-auto">
                    {notificationList.length === 0 ? (
                      <div className="p-4 text-sm text-gray-500">
                        কোনো নোটিফিকেশন নেই
                      </div>
                    ) : (
                      notificationList.map((item) => (
                        <div
                          key={item.id}
                          className={`p-4 border-b hover:bg-[#F2F6F8] ${
                            item.is_read ? "bg-white" : "bg-blue-50"
                          }`}
                        >
                          <div className="font-semibold text-sm">
                            {item.title}
                          </div>

                          {item.body && (
                            <div className="text-sm text-gray-600 mt-1">
                              {item.body}
                            </div>
                          )}

                          <div className="text-xs text-gray-400 mt-2">
                            {item.date} • {item.time}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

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
                navigate("/patient/profile", {
                  state: { from: "/patient/dashboard" },
                })
              }
              onKeyDown={(e) =>
                e.key === "Enter" &&
                navigate("/patient/profile", {
                  state: { from: "/patient/dashboard" },
                })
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

      <div className="w-full bg-[#E6EAEE]/70 py-3 md:py-4">
        <div className="flex-1 mx-auto max-w-8xl px-24">
          <section className="rounded-3xl px-6 py-8 md:px-10 md:py-10 text-white bg-[#0E5F85] ring-1 ring-white/10 text-center shadow-xl">
            <h1 className="text-5xl font-extrabold leading-tight">
              স্বাস্থ্যসহায়ে আপনাকে স্বাগতম, {displayName || "বন্ধু"}{" "}
              <span className="align-middle">👋</span>
            </h1>

            <p className="mt-2 text-lg text-white/90">
              আপনার স্বাস্থ্যের জন্য আজকে কীভাবে সাহায্য করতে পারি?
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-10">
              <button
                onClick={() => navigate("/patient/ai-chat")}
                className="px-10 py-4 text-lg rounded-2xl bg-[#0B3D56] hover:bg-[#082e41] shadow-md"
              >
                AI উপসর্গ পরীক্ষা
              </button>

              <button
                onClick={() => navigate("/doctors")}
                className="px-10 py-4 text-lg rounded-2xl bg-[#1E7AF2] hover:bg-[#1667cf] shadow-md"
              >
                ডাক্তার খুঁজুন
              </button>

              <button
                onClick={openEmergency}
                className="px-10 py-4 text-lg rounded-2xl bg-[#E0312D] hover:bg-[#c02825] shadow-md"
              >
                জরুরি সাহায্যতা
              </button>
            </div>
          </section>
        </div>
      </div>

      <main className="flex-1 mx-auto max-w-8xl px-24 py-6">
        <section className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              label: "সক্রিয় প্রেসক্রিপশন",
              value: stats.active_prescriptions ?? 0,
            },
            {
              label: "বুকড অ্যাপয়েন্টমেন্ট",
              value: stats.booked_appointments ?? 0,
            },
            {
              label: "শেষ স্বাস্থ্য পরীক্ষা",
              value: stats.last_health_check || "—",
            },
            {
              label: "বিমা স্ট্যাটাস",
              value: bimaStatusBn,
            },
          ].map((k, i) => (
            <div
              key={i}
              className="bg-[#CAD3D2] rounded-2xl p-5 text-center shadow ring-1 ring-black/5"
            >
              <div className="text-[#2C4D5F] text-xl">{k.label}</div>
              <div className="text-2xl font-extrabold mt-1 text-[#0E5F85]">
                {k.value}
              </div>
            </div>
          ))}
        </section>

        <section className="mt-6">
          <div className="bg-[#CAD3D2] rounded-3xl p-5 md:p-6 shadow ring-1 ring-black/5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-bold text-[#0E5F85]">
                ০৩ কিমির মধ্যে কাছাকাছি হাসপাতাল
              </h3>

              <div className="flex items-center gap-3">
                <span className="text-sm px-4 py-1.5 rounded-full bg-white text-[#0E5F85] ring-1 ring-[#0E5F85]/20">
                  {nearbyHospitals.length} টি পাওয়া গেছে
                </span>

                <button
                  onClick={() => navigate("/patient/full-map")}
                  className="px-4 py-1.5 rounded-full bg-[#0E5F85] text-white hover:bg-[#0B3D56] transition shadow"
                >
                  পূর্ণ ম্যাপ দেখুন
                </button>
              </div>
            </div>

            {!isLoaded ? (
              <div className="h-[500px] rounded-3xl bg-white flex items-center justify-center text-[#0E5F85] font-semibold">
                ম্যাপ লোড হচ্ছে...
              </div>
            ) : (
              <>
                <GoogleMap
                  zoom={14}
                  center={userLocation || defaultCenter}
                  onLoad={(map) => setMapInstance(map)}
                  mapContainerClassName="w-full h-[500px] rounded-3xl overflow-hidden"
                  options={{
                    styles: mapTheme,
                    streetViewControl: false,
                    fullscreenControl: false,
                    mapTypeControl: false,
                  }}
                >
                  {userLocation && (
                    <Marker
                      position={userLocation}
                      icon={{
                        url: "http://maps.google.com/mapfiles/ms/icons/blue-dot.png",
                      }}
                    />
                  )}

                  {nearbyHospitals.map((hospital) => {
                    const hospitalPosition = {
                      lat: hospital.geometry.location.lat(),
                      lng: hospital.geometry.location.lng(),
                    };

                    const distance = userLocation
                      ? getDistanceKm(userLocation, hospitalPosition).toFixed(2)
                      : "—";

                    return (
                      <React.Fragment key={hospital.place_id}>
                        <Marker
                          position={hospitalPosition}
                          icon={{
                            url: "http://maps.google.com/mapfiles/ms/icons/red-dot.png",
                          }}
                          title={hospital.name}
                          onMouseOver={() =>
                            setHoveredHospital({
                              ...hospital,
                              position: hospitalPosition,
                              distance,
                            })
                          }
                          onMouseOut={() => setHoveredHospital(null)}
                          onClick={() => openHospitalRoute(hospital)}
                        />

                        {hoveredHospital?.place_id === hospital.place_id && (
                          <OverlayView
                            position={hospitalPosition}
                            mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
                          >
                            <div className="bg-white rounded-2xl shadow-2xl border border-[#0E5F85]/20 p-3 min-w-[220px] translate-x-4 -translate-y-20 pointer-events-none">
                              <h4 className="font-bold text-[#0E5F85] text-sm">
                                {hospital.name}
                              </h4>

                              <p className="text-xs text-[#2C4D5F] mt-1">
                                দূরত্ব: {distance} km
                              </p>

                              <p className="text-xs text-[#2C4D5F] mt-1">
                                ⭐ {hospital.rating || "N/A"}
                              </p>

                              <p className="text-xs text-red-500 mt-2">
                                মার্কারে ক্লিক করলে লাইভ রুট দেখাবে
                              </p>
                            </div>
                          </OverlayView>
                        )}
                      </React.Fragment>
                    );
                  })}

                  {directions && (
                    <DirectionsRenderer
                      directions={directions}
                      options={{
                        polylineOptions: {
                          strokeColor: "#0E5F85",
                          strokeWeight: 5,
                        },
                      }}
                    />
                  )}
                </GoogleMap>

                {selectedHospital && (
                  <div className="mt-5 bg-white rounded-3xl p-5 shadow-lg border border-[#0E5F85]/20">
                    <h3 className="text-2xl font-bold text-[#0E5F85]">
                      {selectedHospital.name}
                    </h3>

                    <p className="mt-2 text-[#2C4D5F]">
                      {selectedHospital.vicinity || "ঠিকানা পাওয়া যায়নি"}
                    </p>

                    <div className="mt-2 font-semibold text-[#0E5F85]">
                      ⭐ {selectedHospital.rating || "N/A"}
                    </div>

                    <div className="mt-4 text-sm text-[#2C4D5F]">
                      আপনার বর্তমান লোকেশন থেকে লাইভ রুট দেখানো হচ্ছে।
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        <section className="mt-6">
          <div className="bg-[#CAD3D2] rounded-3xl p-5 md:p-6 shadow ring-1 ring-black/5">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#0E5F85]">
                AI উপসর্গ পরীক্ষা
              </h3>

              <button
                onClick={() => navigate("/patient/ai-chat")}
                className="text-sm px-4 py-1.5 rounded-full bg-white text-[#0E5F85] ring-1 ring-[#0E5F85]/20 hover:bg-[#eef6fb]"
              >
                ইতিহাস
              </button>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row gap-3">
              <input
                className="flex-1 h-14 rounded-2xl border border-[#0E5F85] bg-white px-4 focus:outline-none focus:ring-2 focus:ring-[#0E5F85]"
                placeholder="আপনার উপসর্গ লিখুন (যেমন: বুকে ব্যথা, মাথা ঘোরা)"
                aria-label="উপসর্গ"
                value={symptomInput}
                onChange={(e) => setSymptomInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const q = encodeURIComponent((symptomInput || "").trim());
                    navigate(`/patient/ai-chat${q ? `?q=${q}` : ""}`);
                  }
                }}
              />

              <button
                onClick={() => {
                  const q = encodeURIComponent((symptomInput || "").trim());
                  navigate(`/patient/ai-chat${q ? `?q=${q}` : ""}`);
                }}
                className="px-5 h-14 rounded-2xl bg-[#0B3D56] text-white hover:bg-[#082e41]"
              >
                বিশ্লেষণ করুন
              </button>
            </div>
          </div>
        </section>

        <section className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#CAD3D2] rounded-3xl p-5 shadow ring-1 ring-black/5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0E5F85]">
                ডাক্তার খুঁজুন
              </h3>

              <div className="flex items-center gap-2"></div>
            </div>

            <div className="mt-3 flex gap-2">
              <input
                className="flex-1 rounded-xl border border-[#0E5F85] bg-[#F8FAFB] px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#306C8E]"
                placeholder="ডাক্তার নাম / বিশেষজ্ঞ / হাসপাতাল"
                value={doctorSearch}
                onChange={(e) => setDoctorSearch(e.target.value)}
              />

              <button className="px-4 py-2 rounded-xl bg-[#1E7AF2] text-white hover:bg-[#1667cf]">
                খুঁজুন
              </button>
            </div>

            <ul className="mt-4 space-y-3 text-sm">
              {filteredDoctors.length === 0 ? (
                <li className="text-[#2C4D5F]">কোনো ডাক্তার পাওয়া যায়নি</li>
              ) : (
                filteredDoctors
                  .sort((a, b) => Number(b.rating || 0) - Number(a.rating || 0))
                  .slice(0, 3)
                  .map((doctor) => (
                    <li
                      key={doctor.id}
                      className="p-4 rounded-3xl border border-[#0E5F85] bg-white hover:bg-[#F8FAFB] transition"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={doctor.avatar_url || "/image/default-doctor.png"}
                          className="w-12 h-12 rounded-full object-cover"
                          alt={doctor.name}
                        />

                        <div className="flex-1">
                          <div className="font-semibold">
                            {doctor.name} • {doctor.specialty}
                          </div>

                          <div className="text-[#2C4D5F]">
                            {doctor.hospital_name ||
                              doctor.working_hospital_name ||
                              doctor.hospital ||
                              "—"}{" "}
                            • ⭐ {doctor.rating || 0}
                          </div>
                        </div>

                        <button
                          onClick={() =>
                            navigate(`/book-appointment/${doctor.id}`)
                          }
                          className="px-4 py-2 rounded-xl bg-[#0B3D56] text-white text-sm font-medium hover:bg-[#082e41] transition"
                        >
                          অ্যাপয়েন্টমেন্ট
                        </button>
                      </div>
                    </li>
                  ))
              )}
            </ul>
          </div>

          <div className="bg-[#CAD3D2] rounded-3xl p-5 shadow ring-1 ring-black/5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#0E5F85]">
                প্রেসক্রিপশন ও ওষুধ
              </h3>

              <button
                className="text-sm px-3 py-1 rounded-full bg-[#EBEFF2] hover:bg-[#E1E7EC]"
                onClick={() => navigate("/patient/prescription-chat")}
              >
                ইতিহাস
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-2 border-2 border-dashed rounded-2xl p-4 text-sm text-center cursor-pointer hover:bg-[#F8FAFB]">
                <input
                  type="file"
                  className="hidden"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    const file = e.target.files[0];
                    if (!file) return;

                    setFileBarFile(file);

                    // Add a temporary entry to the prescriptions array
                    setPrescriptions((prev) => [
                      {
                        id: `temp-${Date.now()}`, // temporary unique ID
                        medicine_name: file.name,
                        doctor_name: "আপলোড করা ফাইল",
                        status: "অপেক্ষা করছে",
                      },
                      ...prev,
                    ]);
                  }}
                />
                <div className="font-medium">প্রেসক্রিপশন আপলোড করুন</div>
                <div className="text-[#2C4D5F]">
                  {fileBarFile ? fileBarFile.name : "ছবি / PDF"}
                </div>
              </label>

              <button
                onClick={() => {
                  if (!fileBarFile) return alert("প্রথমে ফাইল আপলোড করুন।");
                  navigate("/patient/prescription-chat", {
                    state: { file: fileBarFile },
                  });
                }}
                className="px-4 py-2 rounded-xl bg-[#0B3D56] text-white hover:bg-[#082e41]"
              >
                দাম তুলনা
              </button>
            </div>

            <div className="mt-4 text-sm text-[#2C4D5F] grid grid-cols-1 md:grid-cols-2 gap-3">
              {prescriptions.length === 0 ? (
                <div>কোনো প্রেসক্রিপশন পাওয়া যায়নি</div>
              ) : (
                prescriptions.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 rounded-3xl border border-[#0E5F85] bg-white"
                  >
                    <div className="font-semibold mb-1">
                      {p.medicine_name || p.diagnosis || "প্রেসক্রিপশন"}
                    </div>
                    <div>ডাক্তার: {p.doctor_name || "—"}</div>
                    <div>স্ট্যাটাস: {p.status || "—"}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>

        <section className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-[#CAD3D2] rounded-3xl p-5 shadow ring-1 ring-black/5">
            <h3 className="text-lg font-bold text-[#0E5F85]">
              মেডিক্যাল রেকর্ডস
            </h3>

            <ul className="mt-3 space-y-3 text-sm">
              {records.length === 0 ? (
                <li className="text-[#2C4D5F]">কোনো রেকর্ড পাওয়া যায়নি</li>
              ) : (
                records.map((r) => (
                  <li
                    key={r.id}
                    className="p-4 rounded-3xl border border-[#0E5F85] bg-white flex items-center justify-between"
                  >
                    <div>
                      <div className="font-medium">{r.title}</div>
                      <div className="text-[#2C4D5F]">{r.date}</div>
                    </div>

                    {r.file_url && (
                      <a
                        href={r.file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#0E5F85] text-xl font-bold"
                        title="Download"
                      >
                        ⬇
                      </a>
                    )}
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="bg-[#CAD3D2] rounded-3xl p-5 shadow ring-1 ring-black/5">
            <h3 className="text-lg font-bold text-[#0E5F85]">স্বাস্থ্য টিপস</h3>

            <ul className="mt-3 list-disc list-inside text-sm text-[#2C4D5F] space-y-1">
              {tips.length === 0 ? (
                <li>কোনো স্বাস্থ্য টিপস পাওয়া যায়নি</li>
              ) : (
                tips.map((tip) => <li key={tip.id}>{tip.text}</li>)
              )}
            </ul>
          </div>

          <div className="bg-[#CAD3D2] rounded-3xl p-5 shadow ring-1 ring-black/5">
            <h3 className="text-lg font-bold text-[#0E5F85]">
              সাম্প্রতিক কার্যকলাপ
            </h3>

            <ul className="mt-3 text-sm text-[#2C4D5F] space-y-3">
              {activities.length === 0 ? (
                <li className="p-3 rounded-2xl border bg-[#F8FAFB]">
                  কোনো সাম্প্রতিক কার্যকলাপ নেই
                </li>
              ) : (
                activities.map((a) => (
                  <li
                    key={a.id}
                    className="p-3 rounded-2xl border bg-[#F8FAFB]"
                  >
                    {a.title} • {a.date} • {a.time}
                  </li>
                ))
              )}
            </ul>
          </div>
        </section>
      </main>

      <footer className="bg-[#0B3D56] text-white text-center text-sm py-4 px-4">
        © ২০২৬ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত
        চিকিৎসকের পরামর্শ নিন।
      </footer>

      <button
        onClick={openEmergency}
        className="fixed bottom-6 right-6 shadow-xl rounded-full px-5 py-3 bg-[#E0312D] text-white font-semibold hover:bg-[#c02825]"
        aria-label="জরুরি সাহায্য"
      >
        🚨 জরুরি সাহায্যতা
      </button>
    </div>
  );
}
