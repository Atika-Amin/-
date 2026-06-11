// server/routes/patient.routes.js
import { Router } from "express";
import bcrypt from "bcrypt";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "url";

import { pool } from "../db.js";
import { requireAuth } from "../auth.js";
import { patientReg, bimaUpsert, healthSnapshot } from "../validators.js";

const router = Router();

/* ---------- Paths for uploads ---------- */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_ROOT = path.join(__dirname, "..", "uploads");
const AVATAR_DIR = path.join(UPLOADS_ROOT, "avatars");
fs.mkdirSync(AVATAR_DIR, { recursive: true });
const REPORT_DIR = path.join(UPLOADS_ROOT, "appointment_reports");
fs.mkdirSync(REPORT_DIR, { recursive: true });

/* ---------- Helpers ---------- */
const byEmailOrPhone = (table) =>
  `SELECT * FROM ${table} WHERE email = ? OR phone = ? LIMIT 1`;

const toNumOrNull = (v) => {
  if (v === undefined || v === null) return null;
  if (typeof v === "string" && v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const requirePatient = (req, res) => {
  if (req.user.role !== "patient") {
    res.status(403).json({ error: "Forbidden" });
    return false;
  }
  return true;
};

/* ---------- Multer ---------- */
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, AVATAR_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || ".jpg");
    const uid = req.user?.sub || "anon";
    cb(null, `patient-${uid}-${Date.now()}${ext}`);
  },
});

const fileFilter = (_req, file, cb) => {
  const t = (file.mimetype || "").toLowerCase();
  const ok = ["image/png", "image/jpeg", "image/jpg", "image/webp"].includes(t);
  cb(ok ? null : new Error("Only PNG/JPEG/WebP allowed"), ok);
};

const uploadAvatar = multer({
  storage,
  fileFilter,
  limits: { fileSize: 3 * 1024 * 1024 },
});

const reportStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, REPORT_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "");
    const uid = req.user?.sub || "anon";
    cb(null, `report-${uid}-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const reportUpload = multer({
  storage: reportStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const t = (file.mimetype || "").toLowerCase();
    const ok =
      t.startsWith("image/") ||
      t === "application/pdf";

    cb(ok ? null : new Error("Only image/PDF allowed"), ok);
  },
});

/* ====================================================================
   Patient Register + Profile
   ==================================================================== */

router.post("/patient/register", async (req, res) => {
  const parsed = patientReg.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const {
    name,
    phone,
    email,
    address,
    blood_group,
    gender,
    dob,
    nid,
    password,
  } = parsed.data;

  try {
    const [exists] = await pool.query(byEmailOrPhone("patient_users"), [
      email,
      phone,
    ]);

    if (exists.length) {
      return res.status(409).json({ error: "Email or phone already exists" });
    }

    const hash = await bcrypt.hash(password, 10);

    await pool.query(
      `INSERT INTO patient_users 
       (name, gender, dob, phone, nid, email, address, blood_group, password_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        gender || null,
        dob || null,
        phone,
        nid || null,
        email,
        address,
        blood_group,
        hash,
      ]
    );

    res.status(201).json({ message: "Patient registered" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/patient/me", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const [rows] = await pool.query(
      `SELECT 
         id, name, gender, dob, phone, nid, email, address, blood_group, avatar_url
       FROM patient_users 
       WHERE id = ? 
       LIMIT 1`,
      [req.user.sub]
    );

    if (!rows.length) return res.status(404).json({ error: "Not found" });

    res.json({ profile: rows[0] });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

router.put("/patient/me", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const { name, phone, email, address, blood_group, gender, dob, nid } =
      req.body || {};

    if (email || phone || nid) {
      const [dupe] = await pool.query(
        `SELECT id 
         FROM patient_users 
         WHERE (email = ? OR phone = ? OR nid = ?) 
           AND id <> ? 
         LIMIT 1`,
        [email || "", phone || "", nid || "", req.user.sub]
      );

      if (dupe.length) {
        return res
          .status(409)
          .json({ error: "Email, phone or NID already in use" });
      }
    }

    await pool.query(
      `UPDATE patient_users
       SET name = COALESCE(?, name),
           gender = COALESCE(?, gender),
           dob = COALESCE(?, dob),
           phone = COALESCE(?, phone),
           nid = COALESCE(?, nid),
           email = COALESCE(?, email),
           address = COALESCE(?, address),
           blood_group = COALESCE(?, blood_group)
       WHERE id = ?`,
      [
        name,
        gender,
        dob,
        phone,
        nid,
        email,
        address,
        blood_group,
        req.user.sub,
      ]
    );

    const [rows] = await pool.query(
      `SELECT 
         id, name, gender, dob, phone, nid, email, address, blood_group, avatar_url
       FROM patient_users 
       WHERE id = ? 
       LIMIT 1`,
      [req.user.sub]
    );

    res.json({ profile: rows[0], message: "Profile updated" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

router.post(
  "/patient/me/avatar",
  requireAuth,
  uploadAvatar.single("avatar"),
  async (req, res) => {
    try {
      if (!requirePatient(req, res)) return;

      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      const publicPath = `/uploads/avatars/${req.file.filename}`;

      await pool.query(
        `UPDATE patient_users SET avatar_url = ? WHERE id = ?`,
        [publicPath, req.user.sub]
      );

      res.json({ avatar_url: publicPath, message: "Avatar updated" });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: "Server error" });
    }
  }
);

router.put("/patient/me/password", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const { current_password, new_password } = req.body || {};

    if (!current_password || !new_password) {
      return res.status(400).json({ error: "Missing fields" });
    }

    const [rows] = await pool.query(
      `SELECT password_hash FROM patient_users WHERE id = ?`,
      [req.user.sub]
    );

    if (!rows.length) return res.status(404).json({ error: "Not found" });

    const ok = await bcrypt.compare(current_password, rows[0].password_hash);

    if (!ok) {
      return res.status(401).json({ error: "Current password wrong" });
    }

    const hash = await bcrypt.hash(new_password, 10);

    await pool.query(
      `UPDATE patient_users SET password_hash = ? WHERE id = ?`,
      [hash, req.user.sub]
    );

    res.json({ message: "Password changed" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

/* ====================================================================
   Bima Insurance
   ==================================================================== */

router.get("/patient/bima", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const [rows] = await pool.query(
      `SELECT 
         id, provider, policy_no, status,
         DATE_FORMAT(valid_till, '%Y-%m-%d') AS valid_till
       FROM patient_bima 
       WHERE patient_id = ? 
       LIMIT 1`,
      [req.user.sub]
    );

    res.json({ bima: rows[0] || null });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

router.put("/patient/bima", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const parsed = bimaUpsert.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    let { provider, policy_no, status, valid_till } = parsed.data;

    // Your DB enum is lowercase.
    status = status.toLowerCase();

    const [exists] = await pool.query(
      `SELECT id FROM patient_bima WHERE patient_id = ? LIMIT 1`,
      [req.user.sub]
    );

    if (exists.length) {
      await pool.query(
        `UPDATE patient_bima 
         SET provider = ?, policy_no = ?, status = ?, valid_till = ? 
         WHERE patient_id = ?`,
        [provider, policy_no, status, valid_till || null, req.user.sub]
      );
    } else {
      await pool.query(
        `INSERT INTO patient_bima 
         (patient_id, provider, policy_no, status, valid_till)
         VALUES (?, ?, ?, ?, ?)`,
        [req.user.sub, provider, policy_no, status, valid_till || null]
      );
    }

    const [rows] = await pool.query(
      `SELECT 
         id, provider, policy_no, status,
         DATE_FORMAT(valid_till, '%Y-%m-%d') AS valid_till
       FROM patient_bima 
       WHERE patient_id = ? 
       LIMIT 1`,
      [req.user.sub]
    );

    res.json({ bima: rows[0], message: "Bima saved" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

/* ====================================================================
   Health History
   ==================================================================== */

router.get("/patient/health/history", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const limit = Math.min(
      Math.max(parseInt(req.query.limit || "50", 10), 1),
      200
    );

    const [rows] = await pool.query(
      `SELECT 
         id, patient_id, age, height_cm, weight_kg, bp_sys, bp_dia, bmi, recorded_at
       FROM patient_health_history
       WHERE patient_id = ?
       ORDER BY recorded_at DESC, id DESC
       LIMIT ?`,
      [req.user.sub, limit]
    );

    res.json({ history: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/patient/health/snapshot", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const payload = {
      age: toNumOrNull(req.body.age),
      height_cm: toNumOrNull(req.body.height_cm),
      weight_kg: toNumOrNull(req.body.weight_kg),
      bp_sys: toNumOrNull(req.body.bp_sys),
      bp_dia: toNumOrNull(req.body.bp_dia),
    };

    const parsed = healthSnapshot.safeParse(payload);

    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const { age, height_cm, weight_kg, bp_sys, bp_dia } = parsed.data;

    let bmi = null;

    if (
      height_cm != null &&
      weight_kg != null &&
      Number(height_cm) > 0 &&
      Number(weight_kg) > 0
    ) {
      const m = Number(height_cm) / 100;
      bmi = Math.round((Number(weight_kg) / (m * m)) * 10) / 10;
    }

    const [ins] = await pool.query(
      `INSERT INTO patient_health_history
       (patient_id, age, height_cm, weight_kg, bp_sys, bp_dia, bmi)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.user.sub, age, height_cm, weight_kg, bp_sys, bp_dia, bmi]
    );

    const [rows] = await pool.query(
      `SELECT 
         id, patient_id, age, height_cm, weight_kg, bp_sys, bp_dia, bmi, recorded_at
       FROM patient_health_history 
       WHERE id = ? 
       LIMIT 1`,
      [ins.insertId]
    );

    return res.status(201).json({ snapshot: rows[0] });
  } catch (e) {
    console.error("Health snapshot insert failed:", e?.sqlMessage || e?.message);
    return res
      .status(500)
      .json({ error: e?.sqlMessage || e?.message || "Server error" });
  }
});

router.delete("/patient/health/snapshot/:id", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const id = Number(req.params.id);

    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: "Invalid id" });
    }

    const [del] = await pool.query(
      `DELETE FROM patient_health_history 
       WHERE id = ? AND patient_id = ?`,
      [id, req.user.sub]
    );

    if (del.affectedRows === 0) {
      return res.status(404).json({ error: "Not found" });
    }

    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

/* ====================================================================
   Patient Dashboard Real Data
   ==================================================================== */

router.get("/patient/dashboard/stats", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const patientId = req.user.sub;

    const [[prescriptions]] = await pool.query(
      `SELECT COUNT(*) AS count
       FROM doctor_prescriptions
       WHERE patient_user_id = ?`,
      [patientId]
    );

    const [[appointments]] = await pool.query(
      `SELECT COUNT(*) AS count
       FROM doctor_appointments
       WHERE patient_user_id = ? 
         AND status IN ('Pending', 'Accepted')`,
      [patientId]
    );

    const [[lastAppointment]] = await pool.query(
      `SELECT DATE_FORMAT(scheduled_at, '%d %M %Y') AS last_doctor_visit
   FROM doctor_appointments
   WHERE patient_user_id = ?
     AND status IN ('Accepted', 'Completed')
   ORDER BY scheduled_at DESC, id DESC
   LIMIT 1`,
      [patientId]
    );

    res.json({
      active_prescriptions: prescriptions.count || 0,
      booked_appointments: appointments.count || 0,
      last_health_check: lastAppointment?.last_doctor_visit || "—",
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to load dashboard stats" });
  }
});

router.get("/patient/doctors/recommended", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const [rows] = await pool.query(
      `SELECT 
         du.id,
         du.name,
         du.degree,
         du.specialization AS specialty,
         du.avatar_url,
         du.rating,
         du.rating_count,
         du.visiting_hours,
         du.working_hospital_name,
         du.address AS hospital,

         hu.id AS hospital_id,
         hu.name AS hospital_name,
         hu.address AS hospital_address

       FROM doctor_users du

       LEFT JOIN hospital_doctor_links hdl
         ON hdl.doctor_user_id = du.id
        AND hdl.status = 'accepted'

       LEFT JOIN hospital_users hu
         ON hu.id = hdl.hospital_id

       WHERE du.active = 1

       ORDER BY
         du.rating DESC,
         du.rating_count DESC,
         du.id DESC

       LIMIT 3`
    );

    res.json({
      doctors: rows.map((d) => ({
        ...d,
        distance_km: null,
      })),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to load doctors" });
  }
});

router.get("/patient/prescriptions", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const [rows] = await pool.query(
      `SELECT 
         dp.id,
         dp.diagnosis,
         dp.status,
         dp.created_at,
         du.name AS doctor_name,
         du.specialization
       FROM doctor_prescriptions dp
       LEFT JOIN doctor_users du ON du.id = dp.doctor_id
       WHERE dp.patient_user_id = ?
       ORDER BY dp.created_at DESC
       LIMIT 6`,
      [req.user.sub]
    );

    const prescriptions = rows.map((p) => ({
      id: p.id,
      medicine_name: p.diagnosis || "প্রেসক্রিপশন",
      alternatives: [],
      min_price: null,
      max_price: null,
      nearest_pharmacy_distance_km: null,
      doctor_name: p.doctor_name,
      specialization: p.specialization,
      status: p.status,
      created_at: p.created_at,
    }));

    res.json({ prescriptions });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to load prescriptions" });
  }
});




router.get("/patient/medical-records", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const patientId = req.user.sub;

    const [healthRows] = await pool.query(
      `SELECT 
         id,
         CONCAT('Health Snapshot #', id) AS title,
         NULL AS file_url,
         DATE_FORMAT(recorded_at, '%d %M %Y') AS date,
         'health' AS type
       FROM patient_health_history
       WHERE patient_id = ?
       ORDER BY recorded_at DESC, id DESC
       LIMIT 5`,
      [patientId]
    );

    const [prescriptionRows] = await pool.query(
      `SELECT
         id,
         diagnosis AS title,
         NULL AS file_url,
         DATE_FORMAT(created_at, '%d %M %Y') AS date,
         'prescription' AS type
       FROM doctor_prescriptions
       WHERE patient_user_id = ?
       ORDER BY created_at DESC
       LIMIT 5`,
      [patientId]
    );

    res.json({
      records: [
        ...prescriptionRows,
        ...healthRows,
      ],
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to load medical records" });
  }
});

router.get("/health-tips", requireAuth, async (_req, res) => {
  try {
    const tips = [
      { id: 1, text: "প্রতিদিন পর্যাপ্ত পানি পান করুন।" },
      { id: 2, text: "দিনে অন্তত ২০–৩০ মিনিট হাঁটার চেষ্টা করুন।" },
      { id: 3, text: "ফল ও সবজি বেশি খান, অতিরিক্ত তেল-চর্বি কমান।" },
      { id: 4, text: "রাতে ৭–৮ ঘণ্টা ঘুম নিশ্চিত করুন।" },
      { id: 5, text: "নিয়মিত রক্তচাপ ও ওজন পরীক্ষা করুন।" },
    ];

    res.json({ tips });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to load health tips" });
  }
});

router.get("/patient/activities", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const [appointments] = await pool.query(
      `SELECT 
     da.id,
     CONCAT('ডাক্তারের অ্যাপয়েন্টমেন্ট ', da.status) AS title,
     DATE_FORMAT(COALESCE(da.updated_at, da.created_at), '%d %M %Y') AS date,
     DATE_FORMAT(COALESCE(da.updated_at, da.created_at), '%h:%i %p') AS time,
     COALESCE(da.updated_at, da.created_at) AS created_at,
     da.status,
     da.appointment_type,
     da.meeting_room,
     da.meeting_url,
     da.meeting_started_at
   FROM doctor_appointments da
   WHERE da.patient_user_id = ?
   ORDER BY COALESCE(da.updated_at, da.created_at) DESC
   LIMIT 3`,
      [req.user.sub]
    );

    const [prescriptions] = await pool.query(
      `SELECT 
         dp.id,
         CONCAT('প্রেসক্রিপশন তৈরি হয়েছে: ', COALESCE(dp.diagnosis, 'নতুন প্রেসক্রিপশন')) AS title,
         DATE_FORMAT(dp.created_at, '%d %M %Y') AS date,
         DATE_FORMAT(dp.created_at, '%h:%i %p') AS time,
         dp.created_at
       FROM doctor_prescriptions dp
       WHERE dp.patient_user_id = ?
       ORDER BY dp.created_at DESC
       LIMIT 3`,
      [req.user.sub]
    );

    const activities = [...appointments, ...prescriptions]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 5);

    res.json({ activities });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to load activities" });
  }
});

router.get("/patient/notifications", requireAuth, async (req, res) => {
  try {
    if (req.user.role !== "patient") {
      return res.status(403).json({ error: "Forbidden" });
    }

    const [rows] = await pool.query(
      `SELECT 
         id,
         title,
         body,
         is_read,
         DATE_FORMAT(created_at, '%d %M %Y') AS date,
         DATE_FORMAT(created_at, '%h:%i %p') AS time
       FROM notifications
       WHERE user_id = ?
         AND user_type = 'patient'
       ORDER BY created_at DESC
       LIMIT 10`,
      [req.user.sub]
    );

    res.json({ notifications: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to load notifications" });
  }
});

router.get("/patient/doctors/:doctorId", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const [rows] = await pool.query(
      `SELECT 
         du.id,
         du.name,
         du.degree,
         du.specialization AS specialty,
         du.avatar_url,
         du.rating,
         du.rating_count,
         du.visiting_hours,
         du.working_hospital_name,
         du.address AS hospital,

         hu.id AS hospital_id,
         hu.name AS hospital_name,
         hu.address AS hospital_address

       FROM doctor_users du

       LEFT JOIN hospital_doctor_links hdl
         ON hdl.doctor_user_id = du.id
        AND hdl.status = 'accepted'

       LEFT JOIN hospital_users hu
         ON hu.id = hdl.hospital_id

       WHERE du.id = ?
         AND du.active = 1

       LIMIT 1`,
      [req.params.doctorId]
    );

    if (!rows.length) {
      return res.status(404).json({
        error: "Doctor not found",
      });
    }

    res.json({
      doctor: rows[0],
    });
  } catch (e) {
    console.error(e);

    res.status(500).json({
      error: "Failed to load doctor",
    });
  }
});

router.post(
  "/patient/appointments/request",
  requireAuth,
  reportUpload.array("reports", 10),
  async (req, res) => {
    const conn = await pool.getConnection();

    try {
      if (!requirePatient(req, res)) {
        conn.release();
        return;
      }

      const {
        doctor_id,
        patient_name,
        age,
        gender,
        blood_group,
        email,
        phone,
        symptoms,
        appointment_type,
        appointment_date,
        appointment_time,
      } = req.body;

      const uploadedReports =
        req.files?.map((f) => `/uploads/appointment_reports/${f.filename}`) ||
        [];

      await conn.beginTransaction();

      const [[doctor]] = await conn.query(
        `SELECT id, name
         FROM doctor_users
         WHERE id = ?
         LIMIT 1`,
        [doctor_id]
      );

      if (!doctor) {
        await conn.rollback();
        conn.release();
        return res.status(404).json({ error: "Doctor not found" });
      }

      const [hospitals] = await conn.query(
        `SELECT hdl.hospital_id, hu.name AS hospital_name
         FROM hospital_doctor_links hdl
         JOIN hospital_users hu ON hu.id = hdl.hospital_id
         WHERE hdl.doctor_user_id = ?
           AND hdl.status = 'accepted'`,
        [doctor_id]
      );

      const approvalOwner = hospitals.length > 0 ? "hospital" : "doctor";
      const scheduledAt = `${appointment_date} ${appointment_time}`;

      const [result] = await conn.query(
        `INSERT INTO doctor_appointments
         (
           doctor_id,
           patient_user_id,
           patient_name,
           age,
           gender,
           blood_group,
           email,
           phone,
           symptoms,
           appointment_type,
           appointment_date,
           appointment_time,
           scheduled_at,
           status,
           approval_owner,
           reports_json
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`,
        [
          doctor_id,
          req.user.sub,
          patient_name,
          age,
          gender,
          blood_group,
          email,
          phone,
          symptoms,
          appointment_type,
          appointment_date,
          appointment_time,
          scheduledAt,
          approvalOwner,
          JSON.stringify(uploadedReports),
        ]
      );

      const appointmentId = result.insertId;

      if (hospitals.length > 0) {
        for (const hospital of hospitals) {
          await conn.query(
            `INSERT INTO notifications
             (user_type, user_id, title, body, is_read, created_at)
             VALUES ('hospital', ?, ?, ?, 0, NOW())`,
            [
              hospital.hospital_id,
              "নতুন অ্যাপয়েন্টমেন্ট রিকোয়েস্ট",
              `${patient_name} ডা. ${doctor.name}-এর জন্য অ্যাপয়েন্টমেন্ট রিকোয়েস্ট করেছেন।`,
            ]
          );

          try {
            global._emitTo?.(
              "hospital",
              Number(hospital.hospital_id),
              "appointment:new",
              {
                appointment_id: appointmentId,
                doctor_id,
                patient_name,
                approval_owner: "hospital",
                reports: uploadedReports,
                created_at: new Date().toISOString(),
              }
            );
          } catch { }
        }
      } else {
        await conn.query(
          `INSERT INTO notifications
           (user_type, user_id, title, body, is_read, created_at)
           VALUES ('doctor', ?, ?, ?, 0, NOW())`,
          [
            doctor_id,
            "নতুন অ্যাপয়েন্টমেন্ট রিকোয়েস্ট",
            `${patient_name} আপনার জন্য অ্যাপয়েন্টমেন্ট রিকোয়েস্ট করেছেন।`,
          ]
        );

        try {
          global._emitTo?.("doctor", Number(doctor_id), "appointment:new", {
            appointment_id: appointmentId,
            doctor_id,
            patient_name,
            approval_owner: "doctor",
            reports: uploadedReports,
            created_at: new Date().toISOString(),
          });
        } catch { }
      }

      await conn.commit();
      conn.release();

      res.status(201).json({
        ok: true,
        appointment_id: appointmentId,
        approval_owner: approvalOwner,
        reports: uploadedReports,
        message:
          approvalOwner === "hospital"
            ? "Appointment sent to hospital"
            : "Appointment sent to doctor",
      });
    } catch (e) {
      try {
        await conn.rollback();
      } catch { }

      conn.release();
      console.error(e);

      res.status(500).json({
        ok: false,
        error: "Failed to request appointment",
      });
    }
  }
);

router.get("/patient/notifications/count", requireAuth, async (req, res) => {
  try {
    if (!requirePatient(req, res)) return;

    const [[doctorNotifications]] = await pool.query(
      `SELECT COUNT(*) AS count
       FROM notifications
       WHERE user_id = ?
         AND user_type = 'patient'
         AND is_read = 0`,
      [req.user.sub]
    );

    res.json({ count: doctorNotifications?.count || 0 });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to load notifications" });
  }
});

export default router;