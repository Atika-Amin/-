import React from "react";
import { Link } from "react-router-dom";
export default function AdmissionList() {
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-4">ভর্তিকৃত রোগীর তালিকা</h1>
      <p className="text-gray-600 mb-4">এখানে ভর্তি তালিকা দেখানো হবে।</p>
      <Link className="text-blue-700 underline" to="/HospitalDashboard">← ড্যাশবোর্ডে ফিরে যান</Link>
    </div>
  );
}
