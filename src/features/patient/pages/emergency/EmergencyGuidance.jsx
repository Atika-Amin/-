import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  GoogleMap,
  MarkerF,
  useLoadScript,
  DirectionsRenderer,
} from "@react-google-maps/api";

const MAP_THEME = [
  { elementType: "geometry", stylers: [{ color: "#e6e6e6" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#0B3D56" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#ffffff" }] },
  {
    featureType: "poi",
    elementType: "geometry",
    stylers: [{ color: "#c0d6e4" }],
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [{ color: "#a8d5ba" }],
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#ffffff" }],
  },
  {
    featureType: "road",
    elementType: "labels.text.fill",
    stylers: [{ color: "#0B3D56" }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#b3d4e0" }],
  },
];

const LIBRARIES = ["places"];

export default function EmergencyGuidance() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [mapModalHospital, setMapModalHospital] = useState(null);
  const [directions, setDirections] = useState(null);

  const { isLoaded } = useLoadScript({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: LIBRARIES,
  });

  const getToken = () => {
    const raw = localStorage.getItem("auth") || sessionStorage.getItem("auth");
    const parsed = raw ? JSON.parse(raw) : null;
    return (
      localStorage.getItem("token") ||
      sessionStorage.getItem("token") ||
      parsed?.token ||
      ""
    );
  };

  const [ambulance, setAmbulance] = useState(null);

  useEffect(() => {
    if (!id) return;

    const token = getToken();

    Promise.all([
      fetch(`/api/patient/emergencies/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }).then((r) => r.json()),

      fetch(`/api/patient/emergencies/${id}/ambulance`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }).then((r) => r.json()),
    ])
      .then(([emergencyData, ambulanceData]) => {
        setData(emergencyData);

        if (ambulanceData?.ok) {
          setAmbulance(ambulanceData.ambulance);
        }
      })
      .catch(console.error);
  }, [id]);

  if (!id)
    return (
      <div className="text-center mt-10 text-red-600">Emergency ID missing</div>
    );
  if (!data)
    return (
      <div className="h-screen flex items-center justify-center text-2xl font-bold text-[#0E5F85] bg-[#E6EAEE]">
        Loading...
      </div>
    );

  const guidance = data.guidance || {};
  const userLat = Number(data.emergency?.latitude) || 23.8103;
  const userLng = Number(data.emergency?.longitude) || 90.4125;

  const openDirections = (hospital) => {
    if (!window.google) return;
    const hospitalLat = Number(hospital.latitude) || 23.8103;
    const hospitalLng = Number(hospital.longitude) || 90.4125;
    const directionsService = new window.google.maps.DirectionsService();
    directionsService.route(
      {
        origin: { lat: userLat, lng: userLng },
        destination: { lat: hospitalLat, lng: hospitalLng },
        travelMode: window.google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status === "OK") setDirections(result);
      },
    );
    setMapModalHospital(hospital);
  };
  const cancelEmergency = async () => {
    if (!window.confirm("আপনি কি জরুরি কলটি বাতিল করতে চান?")) return;

    const token = getToken();

    const r = await fetch(`/api/patient/emergencies/${id}/cancel`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const j = await r.json();

    if (!j?.ok) {
      alert(j?.error || "জরুরি কল বাতিল করা যায়নি");
      return;
    }

    alert("জরুরি কল বাতিল করা হয়েছে");
    navigate("/patient/dashboard");
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-gradient-to-r from-[#1878A9] via-[#005076] to-[#6B92A4] overflow-hidden">
      {/* Header */}
      <header className="h-20 flex items-center justify-between px-12 md:px-20 text-white">
        <div className="flex items-center gap-3">
          <img src="/image/logo1.png" className="w-12 h-12" alt="logo" />
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight">
            স্বাস্থ্যসহায়
          </h1>
        </div>
        <div className="flex gap-4">
          {["unverified", "hospital_notified"].includes(
            data.emergency?.status,
          ) && (
            <button
              onClick={cancelEmergency}
              className="bg-red-600 text-white rounded-full px-5 py-2 md:px-6 md:py-3 font-bold text-base md:text-xl shadow hover:bg-red-700 transition"
            >
              জরুরি কল বাতিল করুন
            </button>
          )}
          <button
            onClick={() => navigate("/patient/dashboard")}
            className="bg-white text-[#0B3D56] rounded-full px-5 py-2 md:px-6 md:py-3 font-bold text-base md:text-xl shadow hover:shadow-lg transition"
          >
            ← ড্যাশবোর্ড
          </button>
        </div>
      </header>

      {/* Main */}
      <main className="flex flex-1 overflow-hidden px-4 md:px-20 py-2 gap-4">
        {/* Left: Guidance card (fits in screen) */}
        <section className="bg-white/80 border border-[#E0312D] rounded-2xl p-4 md:p-6 w-1/2 flex-shrink-0">
          <h3 className="text-2xl md:text-3xl font-extrabold mb-4">
            {guidance.title || "প্রাথমিক করণীয়"}
          </h3>

          {/* Summary */}
          <p className="text-lg md:text-xl font-medium text-[#E0312D] mb-4">
            {guidance.summary}
          </p>

          {/* Sections */}
          {guidance.sections?.slice(0, 3).map((section, i) => (
            <div key={i} className="mb-3">
              <h4 className="text-lg md:text-2xl font-bold mb-1">
                {section.heading}
              </h4>
              <ul className="list-disc pl-5 space-y-2 text-lg md:text-xl">
                {section.items?.slice(0, 3).map((item, j) => (
                  <li key={j}>{item}</li>
                ))}
              </ul>
            </div>
          ))}

          {/* Avoid */}
          {guidance.avoid?.slice(0, 2).length > 0 && (
            <div className="mt-2">
              <h4 className="text-xl font-bold text-[#E0312D] mb-1">
                যা করবেন না
              </h4>
              <ul className="list-disc pl-5 space-y-2 text-lg md:text-xl">
                {guidance.avoid.slice(0, 2).map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        {/* Right: Demo video + hospitals */}
        <section className="flex-1 flex flex-col gap-4 min-h-0 overflow-hidden">
          {guidance.demo_video && (
            <div className="bg-white/80 p-3 md:p-4 rounded-2xl shadow-md border border-[#E0312D] flex-shrink-0">
              <h3 className="text-xl md:text-2xl font-bold mb-2">
                {guidance.demo_video.title}
              </h3>
              <video
                src={guidance.demo_video.url}
                controls
                className="w-full max-h-[260px] rounded-xl bg-black border border-[#E0312D] aspect-video object-contain"
              />
            </div>
          )}
          {ambulance ? (
            <div className="bg-green-50 p-4 md:p-5 rounded-2xl shadow-md border-2 border-green-500 flex-shrink-0">
              <h3 className="text-xl md:text-2xl font-extrabold text-green-700 mb-3">
                🚑 অ্যাম্বুলেন্স রওনা দিয়েছে
              </h3>

              <div className="space-y-1 text-sm md:text-base font-semibold">
                <div>
                  <span className="font-bold">গাড়ি:</span>{" "}
                  {ambulance.vehicle_no || "—"}
                </div>

                <div>
                  <span className="font-bold">ড্রাইভার:</span>{" "}
                  {ambulance.driver_name || "—"}
                </div>

                <div>
                  <span className="font-bold">ফোন:</span>{" "}
                  {ambulance.driver_phone || "—"}
                </div>
              </div>

              {ambulance.driver_phone && (
                <a
                  href={`tel:${ambulance.driver_phone}`}
                  className="inline-block mt-3 px-4 py-2 rounded-xl bg-green-600 text-white font-bold"
                >
                  📞 ড্রাইভারকে কল করুন
                </a>
              )}
            </div>
          ) : (
            <div className="bg-white/80 p-4 md:p-5 rounded-2xl shadow-md border border-[#E0312D] flex-shrink-0">
              <h3 className="text-xl md:text-2xl font-bold mb-2">
                জরুরি সহায়তার অবস্থা
              </h3>

              <div className="flex flex-col gap-1 text-sm md:text-base font-semibold">
                <span>
                  অ্যাম্বুলেন্স প্রয়োজন:{" "}
                  {guidance.ambulance_needed ? "হ্যাঁ" : "না"}
                </span>
                <span>
                  হাসপাতাল প্রয়োজন: {guidance.hospital_needed ? "হ্যাঁ" : "না"}
                </span>
                <span>জরুরিতা: {guidance.urgency || "high"}</span>
              </div>
            </div>
          )}
          <div className="bg-white/80 p-4 md:p-5 rounded-2xl shadow-md border border-[#E0312D] flex-1 overflow-y-auto">
            <h3 className="text-xl md:text-2xl font-bold mb-3">
              নিকটস্থ হাসপাতাল
            </h3>
            {data.hospitals?.length ? (
              data.hospitals.slice(0, 2).map((h) => (
                <div
                  key={h.id}
                  className=" bg-white mb-3 p-2 rounded-lg border border-gray-200 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-sm md:text-base">
                      {h.name}
                    </div>
                    <div className="text-xs md:text-sm text-gray-600">
                      {h.address || "ঠিকানা পাওয়া যায়নি"}
                    </div>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    <span className="bg-green-600 text-white px-2 py-1 rounded text-xs md:text-sm">
                      {{
                        notified: "জানানো হয়েছে",
                        accepted: "গৃহীত",
                        rejected: "বাতিল",
                        ambulance_assigned: "অ্যাম্বুলেন্স পাঠানো হয়েছে",
                        completed: "সম্পন্ন",
                        cancelled: "বাতিল করা হয়েছে",
                        hospital_notified: "হাসপাতালকে জানানো হয়েছে",
                        unverified: "যাচাই চলছে",
                      }[h.status] || h.status}
                    </span>
                    {h.phone && (
                      <a
                        href={`tel:${h.phone}`}
                        className="bg-[#E0312D] text-white px-3 py-1 rounded text-xs md:text-sm"
                      >
                        কল করুন
                      </a>
                    )}
                    <button
                      className="bg-blue-600 text-white px-3 py-1 rounded text-xs md:text-sm"
                      onClick={() => openDirections(h)}
                    >
                      Map
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm md:text-base">
                নিকটস্থ হাসপাতাল খোঁজা হচ্ছে...
              </p>
            )}
          </div>
        </section>
      </main>

      {/* Modal map */}
      {mapModalHospital && isLoaded && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-white w-[90%] md:w-[700px] h-[450px] md:h-[500px] rounded-2xl shadow-lg overflow-hidden relative">
            <button
              className="absolute top-3 right-3 text-white bg-red-600 px-3 py-1 rounded-xl font-bold z-10"
              onClick={() => {
                setMapModalHospital(null);
                setDirections(null);
              }}
            >
              Close
            </button>
            <h3 className="text-lg md:text-xl font-bold text-center mt-3">
              {mapModalHospital.name}
            </h3>
            <p className="text-xs md:text-sm text-center text-gray-600 mb-2">
              {mapModalHospital.address || "ঠিকানা পাওয়া যায়নি"}
            </p>

            <div className="w-full h-full rounded-2xl overflow-hidden">
              <GoogleMap
                zoom={14}
                center={{
                  lat: Number(mapModalHospital.latitude) || 23.8103,
                  lng: Number(mapModalHospital.longitude) || 90.4125,
                }}
                mapContainerStyle={{ width: "100%", height: "100%" }}
                options={{ styles: MAP_THEME }}
              >
                <MarkerF position={{ lat: userLat, lng: userLng }} />
                <MarkerF
                  position={{
                    lat: Number(mapModalHospital.latitude) || 23.8103,
                    lng: Number(mapModalHospital.longitude) || 90.4125,
                  }}
                />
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
            </div>
          </div>
        </div>
      )}

      <footer className="bg-[#0B3D56] text-white text-center text-sm py-4 px-4">
        © ২০২৬ স্বাস্থ্যসহায় — সব তথ্য কেবল সহায়ক। সঠিক চিকিৎসার জন্য নিবন্ধিত
        চিকিৎসকের পরামর্শ নিন.
      </footer>
    </div>
  );
}
