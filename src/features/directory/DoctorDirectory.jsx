import React from "react";
import { Link } from "react-router-dom";
export default function DoctorDirectory() {
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-4">ডাক্তার ডিরেক্টরি</h1>
      <p className="text-gray-600 mb-4">এখানে ডাক্তার যুক্ত/সম্পাদনা করুন।</p>
      <Link className="text-blue-700 underline" to="/HospitalDashboard">← ড্যাশবোর্ডে ফিরে যান</Link>
    </div>
  );
}
