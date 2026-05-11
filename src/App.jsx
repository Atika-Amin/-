import React from "react";
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

/* ================= PAGES ================= */
import LandingPage from "./pages/LandingPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import RegisterPage from "./pages/RegisterPage.jsx";

/* ================= AUTH ================= */
import PatientRegister from "./pages/auth/PatientRegister.jsx";
import DoctorRegister from "./pages/auth/DoctorRegister.jsx";
import HospitalRegister from "./pages/auth/HospitalRegister.jsx";
import PharmacyRegister from "./pages/auth/PharmacyRegister.jsx";

/* ================= PATIENT ================= */
import PatientDashboard from "./features/patient/pages/PatientDashboard.jsx";
import PatientProfile from "./features/patient/pages/PatientProfile.jsx";
import AISuggestionChatPanel from "./features/patient/components/AISuggestionChatPanel.jsx";
import PrescriptionChatPanel from "./features/patient/components/PrescriptionChatPanel.jsx";
import EmergencyList from "./features/patient/pages/emergency/EmergencyList.jsx";
import EmergencyDetail from "./features/patient/pages/emergency/EmergencyDetail.jsx";
import PrescriptionList from "./features/patient/pages/prescription/PrescriptionList.jsx";
import PrescriptionDetail from "./features/patient/pages/prescription/PrescriptionDetail.jsx";
import BookAppointment from "./features/patient/pages/BookAppointment.jsx";

/* ================= HOSPITAL ================= */
import HospitalDashboard from "./features/hospital/pages/HospitalDashboard.jsx";
import HospitalProfile from "./features/hospital/pages/HospitalProfile.jsx";
import HospitalAssignDoctor from "./features/hospital/pages/HospitalAssignDoctor.jsx";
import HospitalDoctorProfileView from "./features/hospital/pages/HospitalDoctorProfile.jsx";

/* ================= DOCTOR ================= */
import DoctorDashboard from "./features/doctor/pages/DoctorDashboard.jsx";
import DoctorProfile from "./features/doctor/pages/DoctorProfile.jsx";
import DoctorInvites from "./features/doctor/pages/DoctorInvites.jsx";

/* ================= ADMISSIONS ================= */
import AdmissionList from "./features/admissions/pages/AdmissionList.jsx";
import AdmissionDetail from "./features/admissions/pages/AdmissionDetail.jsx";
import BedManager from "./features/admissions/components/BedManager.jsx";

/* ================= Pharmacy ================= */
import PharmacyDashboard from "./features/pharmacy/PharmacyDashboard";
import AddMedicine from "./features/pharmacy/AddMedicine";
import PharmacyProfile from "./features/pharmacy/PharmacyProfile";
import PharmacyMedicineList from "./features/pharmacy/PharmacyMedicineList";

/* ================= DIRECTORY ================= */
import DoctorDirectory from "./features/directory/DoctorDirectory.jsx";

function App() {
  return (
    <Router>
      <Routes>

        {/* ================= PUBLIC ================= */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/LoginPage" element={<Navigate to="/login" replace />} />

        <Route path="/register" element={<RegisterPage />} />
        <Route path="/RegisterPage" element={<Navigate to="/register" replace />} />

        {/* ================= REGISTER ================= */}
        <Route path="/register/patient" element={<PatientRegister />} />
        <Route path="/register/doctor" element={<DoctorRegister />} />
        <Route path="/register/hospital" element={<HospitalRegister />} />
        <Route path="/register/pharmacy" element={<PharmacyRegister />} />

        {/* Old register aliases */}
        <Route path="/patientRegister" element={<Navigate to="/register/patient" replace />} />
        <Route path="/doctorRegister" element={<Navigate to="/register/doctor" replace />} />
        <Route path="/hospitalRegister" element={<Navigate to="/register/hospital" replace />} />
        <Route path="/pharmacyRegister" element={<Navigate to="/register/pharmacy" replace />} />
        <Route path="/PatientRegister" element={<Navigate to="/register/patient" replace />} />
        <Route path="/DoctorRegister" element={<Navigate to="/register/doctor" replace />} />
        <Route path="/HospitalRegister" element={<Navigate to="/register/hospital" replace />} />
        <Route path="/PharmacyRegister" element={<Navigate to="/register/pharmacy" replace />} />

        {/* ================= DASHBOARDS ================= */}
        <Route path="/patient/dashboard" element={<PatientDashboard />} />
        <Route path="/hospital/dashboard" element={<HospitalDashboard />} />
        <Route path="/doctor/dashboard" element={<DoctorDashboard />} />

        {/* Old dashboard aliases */}
        <Route path="/PatientDashboard" element={<Navigate to="/patient/dashboard" replace />} />
        <Route path="/HospitalDashboard" element={<Navigate to="/hospital/dashboard" replace />} />
        <Route path="/DoctorDashboard" element={<Navigate to="/doctor/dashboard" replace />} />

        {/* ================= PROFILES ================= */}
        <Route path="/patient/profile" element={<PatientProfile />} />
        <Route path="/doctor/profile/:id" element={<DoctorProfile />} />
        <Route path="/hospital/profile/:id" element={<HospitalProfile />} />

        {/* Old profile aliases */}
        <Route path="/PatientProfile" element={<Navigate to="/patient/profile" replace />} />
        <Route path="/DoctorProfile/:id" element={<Navigate to="/doctor/profile/:id" replace />} />
        <Route path="/HospitalProfile/:id" element={<Navigate to="/hospital/profile/:id" replace />} />

        {/* ================= PATIENT ================= */}
        <Route path="/patient/emergencies" element={<EmergencyList />} />
        <Route path="/patient/emergencies/:eid" element={<EmergencyDetail />} />
        <Route path="/patient/prescriptions" element={<PrescriptionList />} />
        <Route path="/patient/prescriptions/:pid" element={<PrescriptionDetail />} />
        <Route path="/patient/ai-chat" element={<AISuggestionChatPanel />} />
        <Route path="/patient/prescription-chat" element={<PrescriptionChatPanel />} />

        {/* Old patient aliases */}
        <Route path="/EmergencyList" element={<Navigate to="/patient/emergencies" replace />} />
        <Route path="/EmergencyDetail/:eid" element={<Navigate to="/patient/emergencies/:eid" replace />} />
        <Route path="/PrescriptionList" element={<Navigate to="/patient/prescriptions" replace />} />
        <Route path="/PrescriptionDetail/:pid" element={<Navigate to="/patient/prescriptions/:pid" replace />} />
        <Route path="/AISuggestionChatPanel" element={<Navigate to="/patient/ai-chat" replace />} />
        <Route path="/PrescriptionChatPanel" element={<Navigate to="/patient/prescription-chat" replace />} />
        <Route path="/PrescriptionChat" element={<Navigate to="/patient/prescription-chat" replace />} />

        {/* ================= ADMISSIONS ================= */}
        <Route path="/admissions" element={<AdmissionList />} />
        <Route path="/admissions/:aid" element={<AdmissionDetail />} />
        <Route path="/admissions/beds" element={<BedManager />} />

        {/* Old admissions aliases */}
        <Route path="/AdmissionList" element={<Navigate to="/admissions" replace />} />
        <Route path="/AdmissionDetail/:aid" element={<Navigate to="/admissions/:aid" replace />} />
        <Route path="/BedManager" element={<Navigate to="/admissions/beds" replace />} />

        {/* ================= DOCTOR / HOSPITAL ================= */}
        <Route path="/doctor/invites" element={<DoctorInvites />} />
        <Route path="/doctors" element={<DoctorDirectory />} />
        <Route path="/hospital/doctors/:doctorUserId" element={<HospitalDoctorProfileView />} />
        <Route path="/hospital/assign-doctor" element={<HospitalAssignDoctor />} />

        {/* Old aliases */}
        <Route path="/DoctorInvites" element={<Navigate to="/doctor/invites" replace />} />
        <Route path="/DoctorDirectory" element={<Navigate to="/doctors" replace />} />
        <Route path="/HospitalDoctorProfile/:doctorUserId" element={<Navigate to="/hospital/doctors/:doctorUserId" replace />} />
        <Route path="/HospitalAssignDoctor" element={<Navigate to="/hospital/assign-doctor" replace />} />

        {/* ================= APPOINTMENT ================= */}
        <Route path="/book-appointment/:doctorId" element={<BookAppointment />} />


        {/* ================= PHARMACY ================= */}
        <Route path="/pharmacy/dashboard" element={<PharmacyDashboard />} />
        <Route path="/pharmacist/dashboard" element={<PharmacyDashboard />} />

        <Route path="/pharmacy/add-medicine" element={<AddMedicine />} />
        <Route path="/pharmacist/add-medicine" element={<AddMedicine />} />

        <Route path="/pharmacy/profile" element={<PharmacyProfile />} />
        <Route path="/pharmacist/profile" element={<PharmacyProfile />} />

        <Route path="/pharmacy/medicines" element={<PharmacyMedicineList />} />
        <Route path="/pharmacist/medicines" element={<PharmacyMedicineList />} />

        {/* ================= 404 ================= */}
        <Route path="*" element={<div style={{ padding: "20px" }}>404 - Page Not Found</div>} />

      </Routes>
    </Router>
  );
}

export default App;
