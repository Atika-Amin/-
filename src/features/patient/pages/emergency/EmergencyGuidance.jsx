import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

export default function EmergencyGuidance() {
  const navigate = useNavigate();
  const { id } = useParams();

  const [data, setData] = useState(null);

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

  useEffect(() => {
    const token = getToken();

    fetch(`/api/patient/emergencies/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json())
      .then(setData)
      .catch(console.error);
  }, [id]);

  const guidance = data?.guidance || {};

  const primarySteps = guidance.primary_steps || [
    "রোগীকে নিরাপদ স্থানে রাখুন।",
    "শ্বাস-প্রশ্বাস ও জ্ঞান আছে কি না দেখুন।",
    "দ্রুত নিকটস্থ হাসপাতালে যোগাযোগ করুন।",
  ];

  const avoid = guidance.avoid || [];
  const warningSigns = guidance.warning_signs || [];

  return (
    <div className="min-h-screen bg-gradient-to-r from-[#1878A9] via-[#005076] to-[#6B92A4] text-black">
      <header className="h-20 flex items-center justify-between px-20 text-white">
        <div className="flex items-center gap-3">
          <img src="/image/logo1.png" className="w-12 h-12" alt="logo" />
          <h1 className="text-4xl font-extrabold">স্বাস্থ্যসহায়</h1>
        </div>

        <button
          onClick={() => navigate("/patient/dashboard")}
          className="bg-white text-[#0B3D56] rounded-full px-6 py-3 font-bold text-xl"
        >
          ← ড্যাশবোর্ড
        </button>
      </header>

      <main className="mx-20 bg-[#CAD3D2] rounded-3xl border border-black p-6">
        <h2 className="text-center text-3xl font-extrabold text-[#E0312D] mb-6">
          তথ্য ভিত্তিক সহায়ক, এটি ডাক্তারের পরামর্শ নয়
        </h2>

        <div className="grid grid-cols-[1.4fr_1fr] gap-6">
          <section className="bg-white/60 border border-[#E0312D] rounded-3xl p-6">
            <h3 className="text-3xl font-extrabold mb-4">
              {guidance.title || "প্রাথমিক করণীয়"}
            </h3>

            {guidance.summary && (
              <p className="text-1xl font-bold text-[#E0312D] mb-5 leading-[1.6]">
                {guidance.summary}
              </p>
            )}

            {(guidance.sections || []).length > 0 ? (
              <div className="space-y-5">
                {guidance.sections.map((section, i) => (
                  <div key={i}>
                    <h4 className="text-2xl font-extrabold mb-3">
                      {section.heading}
                    </h4>

                    <ul className="space-y-3 text-lg leading-[1.7] font-semibold">
                      {(section.items || []).map((item, j) => (
                        <li key={j}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <ul className="space-y-3 text-lg leading-[1.7] font-semibold">
                {primarySteps.map((item, i) => (
                  <li key={i}>• {item}</li>
                ))}
              </ul>
            )}

            {avoid.length > 0 && (
              <div className="mt-8">
                <h4 className="text-2xl font-extrabold text-[#E0312D] mb-3">
                  যা করবেন না
                </h4>

                <ul className="space-y-3 text-lg leading-[1.7] font-semibold">
                  {avoid.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>
            )}

            {warningSigns.length > 0 && (
              <div className="mt-8">
                <h4 className="text-2xl font-extrabold text-[#E0312D] mb-3">
                  সতর্কতার লক্ষণ
                </h4>

                <ul className="space-y-3 text-lg leading-[1.7] font-semibold">
                  {warningSigns.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="space-y-5">
            <div className="bg-white/60 border border-[#E0312D] rounded-3xl p-5">
              <h3 className="text-3xl font-extrabold mb-4">
                CPR দেওয়ার নিয়ম
              </h3>

              <div className="rounded-2xl overflow-hidden bg-black aspect-video flex items-center justify-center text-white text-2xl">
                ▶ Demo Video
              </div>
            </div>

            <div className="bg-white/60 border border-[#E0312D] rounded-3xl p-5">
              <h3 className="text-3xl font-extrabold mb-3">
                জরুরি সহায়তার অবস্থা
              </h3>

              <div className="text-xl font-semibold">
                অ্যাম্বুলেন্স প্রয়োজন:{" "}
                {guidance.ambulance_needed ? "হ্যাঁ" : "না"}
              </div>

              <div className="text-xl font-semibold mt-2">
                হাসপাতাল প্রয়োজন: {guidance.hospital_needed ? "হ্যাঁ" : "না"}
              </div>

              <div className="text-xl font-semibold mt-2">
                জরুরিতা: {guidance.urgency || "high"}
              </div>
            </div>

            <div className="bg-white/60 border border-[#E0312D] rounded-3xl p-5">
              <h3 className="text-3xl font-extrabold mb-3">নিকটস্থ হাসপাতাল</h3>

              {data?.hospitals?.length ? (
                data.hospitals.map((h) => (
                  <div key={h.id} className="mb-4">
                    <div className="text-2xl font-bold">{h.name}</div>

                    <div className="text-xl">
                      {h.address || "ঠিকানা পাওয়া যায়নি"}
                    </div>

                    <div className="mt-2 flex gap-3">
                      <span className="bg-green-600 text-white px-4 py-2 rounded-xl">
                        {h.status === "notified" ? "জানানো হয়েছে" : h.status}
                      </span>

                      {h.phone && (
                        <a
                          href={`tel:${h.phone}`}
                          className="bg-[#E0312D] text-white px-4 py-2 rounded-xl"
                        >
                          কল করুন
                        </a>
                      )}
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-xl">নিকটস্থ হাসপাতাল খোঁজা হচ্ছে...</p>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer className="text-center text-white py-4 text-xl">
        © ২০২৬ স্বাস্থ্যসহায় — সঠিক চিকিৎসার জন্য নিবন্ধিত চিকিৎসকের পরামর্শ
        নিন
      </footer>
    </div>
  );
}
