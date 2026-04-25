import React from "react";
import { useParams, Link } from "react-router-dom";
export default function EmergencyDetail() {
  const { eid } = useParams();
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-4">জরুরি কেস বিস্তারিত: {eid}</h1>
      <p className="text-gray-600 mb-4">এখানে ফর্ম/এডিট অপশন যোগ করুন।</p>
      <Link className="text-blue-700 underline" to="/manage/emergencies">← তালিকায় ফিরে যান</Link>
    </div>
  );
}
