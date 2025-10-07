import React from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";

import LandingPage from "./Landingpage";
import LoginPage from "./LoginPage";
import RegisterPage from "./RegisterPage";
import PatientRegister from "./PatientRegister";
import DoctorRegister from "./DoctorRegister";
import HospitalRegister from "./HospitalRegister";
import PharmacyRegister from "./PharmacyRegister";

import PatientDashboard from "./dashboard/PatientDashboard.jsx";
import AISuggestionChatPanel from "./dashboard/AISuggestionChatPanel.jsx";
import PrescriptionChatPanel from "./dashboard/PrescriptionChatPanel.jsx";
import PatientProfile from "./pages/PatientProfile.jsx";

import HospitalDashboard from "./dashboard/HospitalDashboard.jsx";
import DoctorDashboard from "./dashboard/DoctorDashboard.jsx";

// Manage pages
import EmergencyList from "./manage/EmergencyList.jsx";
import EmergencyDetail from "./manage/EmergencyDetail.jsx";
import AdmissionList from "./manage/AdmissionList.jsx";
import AdmissionDetail from "./manage/AdmissionDetail.jsx";
import PrescriptionList from "./manage/PrescriptionList.jsx";
import PrescriptionDetail from "./manage/PrescriptionDetail.jsx";
import DoctorDirectory from "./manage/DoctorDirectory.jsx";
import BedManager from "./manage/BedManager.jsx";

// Pages
import DoctorProfile from "./pages/DoctorProfile.jsx";
import HospitalProfile from "./pages/HospitalProfile.jsx";

// ✅ New Pages
import HospitalAssignDoctor from "./pages/HospitalAssignDoctor.jsx";
import DoctorInvites from "./pages/DoctorInvites.jsx";
import HospitalDoctorProfileView from "./pages/HospitalDoctorProfile.jsx";

function App() {
  return (
    <Router>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/patientRegister" element={<PatientRegister />} />
        <Route path="/doctorRegister" element={<DoctorRegister />} />
        <Route path="/hospitalRegister" element={<HospitalRegister />} />
        <Route path="/pharmacyRegister" element={<PharmacyRegister />} />

        {/* Dashboards */}
        <Route path="/PatientDashboard" element={<PatientDashboard />} />
        <Route path="/HospitalDashboard" element={<HospitalDashboard />} />
        <Route path="/DoctorDashboard" element={<DoctorDashboard />} />

        {/* Profiles */}
        <Route path="/patientprofile" element={<PatientProfile />} />
        <Route path="/doctor/profile/:id" element={<DoctorProfile />} />
        <Route path="/hospital/profile/:id" element={<HospitalProfile />} />

        {/* Manage pages */}
        <Route path="/manage/emergencies" element={<EmergencyList />} />
        <Route path="/manage/emergencies/:eid" element={<EmergencyDetail />} />
        <Route path="/manage/admissions" element={<AdmissionList />} />
        <Route path="/manage/admissions/:aid" element={<AdmissionDetail />} />
        <Route path="/manage/prescriptions" element={<PrescriptionList />} />
        <Route
          path="/manage/prescriptions/:pid"
          element={<PrescriptionDetail />}
        />
        <Route path="/manage/doctors" element={<DoctorDirectory />} />
        <Route
          path="/manage/doctors/:doctorUserId"
          element={<HospitalDoctorProfileView />}
        />
        <Route path="/manage/beds" element={<BedManager />} />

        {/* New features */}
        <Route
          path="/hospital/assign-doctor"
          element={<HospitalAssignDoctor />}
        />
        <Route path="/doctor/invites" element={<DoctorInvites />} />

        {/* AI Symptom Chat */}
        <Route
          path="/AISuggestionChatPanel"
          element={<AISuggestionChatPanel />}
        />
        <Route path="/PrescriptionChat" element={<PrescriptionChatPanel />} />
      </Routes>
    </Router>
  );
}

export default App;
