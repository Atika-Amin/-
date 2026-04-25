import React from "react";
import { useParams, Link } from "react-router-dom";
export default function AdmissionDetail() {
  const { aid } = useParams();
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-4">ভর্তি বিস্তারিত: {aid}</h1>
      <p className="text-gray-600 mb-4">এখানে এডিট/ডিসচার্জ ফর্ম দিন।</p>
      <Link className="text-blue-700 underline" to="/manage/admissions">← তালিকায় ফিরে যান</Link>
    </div>
  );
}
