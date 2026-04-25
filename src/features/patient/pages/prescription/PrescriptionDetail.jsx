import React from "react";
import { useParams, Link } from "react-router-dom";
export default function PrescriptionDetail() {
  const { pid } = useParams();
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-4">প্রেসক্রিপশন বিস্তারিত: {pid}</h1>
      <p className="text-gray-600 mb-4">এখানে এডিট/সরবরাহ অবস্থা আপডেট করুন।</p>
      <Link className="text-blue-700 underline" to="/manage/prescriptions">← তালিকায় ফিরে যান</Link>
    </div>
  );
}
