import React from "react";
import { Link } from "react-router-dom";
export default function BedManager() {
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-4">বেড ম্যানেজমেন্ট</h1>
      <p className="text-gray-600 mb-4">এখানে বেড বরাদ্দ/খালি করুন।</p>
      <Link className="text-blue-700 underline" to="/HospitalDashboard">← ড্যাশবোর্ডে ফিরে যান</Link>
    </div>
  );
}
