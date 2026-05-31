import React, { useEffect, useState } from "react";
import {
  GoogleMap,
  MarkerF,
  OverlayView,
  DirectionsRenderer,
  useLoadScript,
} from "@react-google-maps/api";
import { useNavigate } from "react-router-dom";

const LIBRARIES = ["places"];
const DEFAULT_CENTER = { lat: 23.8103, lng: 90.4125 };

export default function FullMap() {
  const navigate = useNavigate();

  const { isLoaded } = useLoadScript({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY,
    libraries: LIBRARIES,
  });

  const [userLocation, setUserLocation] = useState(null);
  const [mapInstance, setMapInstance] = useState(null);
  const [hospitals, setHospitals] = useState([]);
  const [hoveredHospital, setHoveredHospital] = useState(null);
  const [selectedHospital, setSelectedHospital] = useState(null);
  const [directions, setDirections] = useState(null);

  useEffect(() => {
    if (!navigator.geolocation) {
      setUserLocation(DEFAULT_CENTER);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        setUserLocation(DEFAULT_CENTER);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      },
    );
  }, []);

  useEffect(() => {
    if (!window.google || !mapInstance || !userLocation) return;
    if (hospitals.length > 0) return;

    const service = new window.google.maps.places.PlacesService(mapInstance);

    service.nearbySearch(
      {
        location: userLocation,
        radius: 5000,
        keyword: "hospital",
      },
      (results, status) => {
        if (status === window.google.maps.places.PlacesServiceStatus.OK) {
          setHospitals(results || []);
        } else {
          setHospitals([]);
        }
      },
    );
  }, [mapInstance, userLocation, hospitals.length]);

  const getDistanceKm = (a, b) => {
    const R = 6371;
    const dLat = ((b.lat - a.lat) * Math.PI) / 180;
    const dLng = ((b.lng - a.lng) * Math.PI) / 180;
    const lat1 = (a.lat * Math.PI) / 180;
    const lat2 = (b.lat * Math.PI) / 180;

    const x =
      Math.sin(dLat / 2) ** 2 +
      Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);

    return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  };

  const openRoute = (hospital) => {
    if (!window.google || !userLocation || !hospital.geometry?.location) return;

    const hospitalPosition = {
      lat: hospital.geometry.location.lat(),
      lng: hospital.geometry.location.lng(),
    };

    const directionsService = new window.google.maps.DirectionsService();

    directionsService.route(
      {
        origin: userLocation,
        destination: hospitalPosition,
        travelMode: window.google.maps.TravelMode.DRIVING,
      },
      (result, status) => {
        if (status === "OK") {
          setDirections(result);
          setSelectedHospital({
            ...hospital,
            distance: getDistanceKm(userLocation, hospitalPosition).toFixed(2),
          });
        }
      },
    );
  };

  if (!isLoaded || !userLocation) {
    return (
      <div className="h-screen flex items-center justify-center text-2xl font-bold text-[#0E5F85] bg-[#E6EAEE]">
        ম্যাপ লোড হচ্ছে...
      </div>
    );
  }

  return (
    <div className="h-screen w-screen relative overflow-hidden">
      <div className="absolute top-4 left-4 z-20 bg-white rounded-2xl shadow-xl px-5 py-4 border border-[#0E5F85]/20">
        <h2 className="text-xl font-extrabold text-[#0E5F85]">
          কাছাকাছি হাসপাতাল
        </h2>

        <p className="text-sm text-gray-600 mt-1">
          {hospitals.length} টি হাসপাতাল পাওয়া গেছে
        </p>

        <button
          onClick={() => navigate("/PatientDashboard")}
          className="mt-3 px-4 py-2 rounded-xl bg-[#0E5F85] text-white text-sm font-bold"
        >
          ← ড্যাশবোর্ড
        </button>
      </div>

      {selectedHospital && (
        <div className="absolute bottom-5 left-5 z-20 bg-white rounded-2xl shadow-xl p-5 border border-[#0E5F85]/20 w-[340px]">
          <h3 className="text-lg font-extrabold text-[#0E5F85]">
            {selectedHospital.name}
          </h3>

          <p className="text-sm text-gray-600 mt-1">
            {selectedHospital.vicinity || "ঠিকানা পাওয়া যায়নি"}
          </p>

          <p className="text-sm font-bold text-[#0E5F85] mt-2">
            দূরত্ব: {selectedHospital.distance} km
          </p>

          <p className="text-sm font-bold text-[#0E5F85]">
            ⭐ {selectedHospital.rating || "N/A"}
          </p>
        </div>
      )}

      <GoogleMap
        zoom={14}
        center={userLocation}
        onLoad={(map) => setMapInstance(map)}
        mapContainerClassName="w-full h-full"
        options={{
          draggable: true,
          scrollwheel: true,
          gestureHandling: "greedy",
          streetViewControl: false,
          mapTypeControl: true,
          fullscreenControl: true,
          zoomControl: true,
        }}
      >
        <MarkerF
          position={userLocation}
          icon={{
            url: "http://maps.google.com/mapfiles/ms/icons/blue-dot.png",
          }}
        />

        {hospitals.map((hospital) => {
          const hospitalPosition = {
            lat: hospital.geometry.location.lat(),
            lng: hospital.geometry.location.lng(),
          };

          const distance = getDistanceKm(
            userLocation,
            hospitalPosition,
          ).toFixed(2);

          return (
            <React.Fragment key={hospital.place_id}>
              <MarkerF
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
                onMouseOut={() =>
                  setTimeout(() => setHoveredHospital(null), 200)
                }
                onClick={() => openRoute(hospital)}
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

                    <p className="text-xs text-red-500 mt-1">
                      ক্লিক করলে রুট দেখাবে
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
    </div>
  );
}
