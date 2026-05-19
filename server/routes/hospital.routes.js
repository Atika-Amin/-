// server/routes/hospital.routes.js
import express from "express";
import { pool } from "../db.js";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import bcrypt from "bcryptjs";


const router = express.Router();

// ---- helpers for invites/notifications/doctors ----
async function addNotificationForHospital(connOrPool, hospitalId, title, body = "") {
  await connOrPool.query(
    `INSERT INTO notifications (user_type, user_id, title, body, is_read, created_at)
     VALUES ('hospital', ?, ?, ?, 0, NOW())`,
    [hospitalId, title || "", body || ""]
  );
}



async function addNotificationForDoctor(connOrPool, doctorUserId, title, body = "") {
  await connOrPool.query(
    `INSERT INTO notifications (user_type, user_id, title, body, is_read, created_at)
     VALUES ('doctor', ?, ?, ?, 0, NOW())`,
    [doctorUserId, title || "", body || ""]
  );
}


// upsert doctor into hospital_doctors using (email OR phone) match
async function upsertHospitalDoctor(conn, hospitalId, doc) {
  // Normalize values
  const name = doc?.name || "";
  const email = doc?.email || null;
  const phone = doc?.phone || null;

  // Try to find an existing row for this hospital by (email OR phone)
  let existing = null;

  if (email && phone) {
    const [rows] = await conn.query(
      `SELECT id FROM hospital_doctors
       WHERE hospital_id = ? AND (email = ? OR phone = ?)
       LIMIT 1`,
      [hospitalId, email, phone]
    );
    existing = rows[0] || null;
  } else if (email) {
    const [rows] = await conn.query(
      `SELECT id FROM hospital_doctors
       WHERE hospital_id = ? AND email = ?
       LIMIT 1`,
      [hospitalId, email]
    );
    existing = rows[0] || null;
  } else if (phone) {
    const [rows] = await conn.query(
      `SELECT id FROM hospital_doctors
       WHERE hospital_id = ? AND phone = ?
       LIMIT 1`,
      [hospitalId, phone]
    );
    existing = rows[0] || null;
  }

  if (existing) {
    await conn.query(
      `UPDATE hospital_doctors
       SET name = ?, phone = ?, email = ?, active = 1
       WHERE id = ?`,
      [name, phone, email, existing.id]
    );
    return existing.id;
  }

  const [ins] = await conn.query(
    `INSERT INTO hospital_doctors (hospital_id, name, phone, email, active, created_at)
     VALUES (?, ?, ?, ?, 1, NOW())`,
    [hospitalId, name, phone, email]
  );
  return ins.insertId;
}





/* =========================
   Multer for avatar uploads
   ========================= */
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Same uploads dir as app.js: server/uploads
const UPLOADS_ROOT = path.join(__dirname, "..", "uploads");

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_ROOT),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `hospital_${Date.now()}${ext}`);
  },
});

const fileFilter = (_req, file, cb) => {
  if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.mimetype)) {
    return cb(new Error("Only PNG, JPG, JPEG, WEBP, GIF allowed"), false);
  }
  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 3 * 1024 * 1024 }, // 3MB
});

/* ======================
   HOSPITAL PROFILE CRUD
   ====================== */

// GET /api/hospital/profile/:id
router.get("/hospital/profile/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT id, name, phone, email, address,
              hospital_type, bed_number,
              avatar_url, active, created_at, updated_at
       FROM hospital_users
       WHERE id = ?`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ ok: false, error: "Not found" });
    res.json({ ok: true, data: rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: "Failed to load profile" });
  }
});

// PUT /api/hospital/profile/:id
router.put("/hospital/profile/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const updatable = [
      "name",
      "phone",
      "email",
      "address",
      "hospital_type",
      "bed_number",
      "avatar_url",
      "active",
    ];
    const sets = [];
    const vals = [];
    for (const k of updatable) {
      if (req.body[k] !== undefined) {
        sets.push(`${k} = ?`);
        vals.push(req.body[k]);
      }
    }
    if (!sets.length) return res.status(400).json({ ok: false, error: "No fields to update" });
    vals.push(id);
    await pool.query(
      `UPDATE hospital_users SET ${sets.join(", ")}, updated_at = NOW() WHERE id = ?`,
      vals
    );
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: "Failed to update profile" });
  }
});

// PATCH /api/hospital/profile/:id/password   { new_password: "..." }
router.patch("/hospital/profile/:id/password", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { new_password } = req.body || {};

    if (!new_password || new_password.length < 6) {
      return res.status(400).json({ ok: false, error: "পাসওয়ার্ড কমপক্ষে ৬ অক্ষর হতে হবে" });
    }

    // hash the password (10 salt rounds is a good default)
    const hash = await bcrypt.hash(new_password, 10);

    await pool.query(
      `UPDATE hospital_users
       SET password_hash = ?, updated_at = NOW()
       WHERE id = ?`,
      [hash, id]
    );

    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to update password" });
  }
});


// POST /api/hospital/profile/:id/avatar   form-data: avatar=<file>
router.post("/hospital/profile/:id/avatar", upload.single("avatar"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!req.file) return res.status(400).json({ ok: false, error: "No file uploaded" });
    const fileRel = `/uploads/${req.file.filename}`;
    await pool.query(
      `UPDATE hospital_users SET avatar_url = ?, updated_at = NOW() WHERE id = ?`,
      [fileRel, id]
    );
    res.json({ ok: true, avatar_url: fileRel });
  } catch (e) {
    res.status(500).json({ ok: false, error: "Failed to upload avatar" });
  }
});

/* ======================
   DOCTORS (listing CRUD)
   ====================== */

/**
 * GET /api/hospital/doctors
 * Query:
 *  - hospital_id (optional)
 *  - q (optional)
 *  - active: "active" | "inactive" | "all" (default "active")
 *  - page (default 1)
 *  - pageSize (default 10)
 *  - sortBy: "name" | "created" (default "name")
 */
// GET /api/hospital/doctors
router.get("/hospital/doctors", async (req, res) => {
  try {
    const hospital_id = req.query.hospital_id ? Number(req.query.hospital_id) : null;
    const q = (req.query.q || "").trim();
    const active = req.query.active || "active";
    const page = Math.max(1, parseInt(req.query.page || "1", 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize || "10", 10)));
    const sortBy = req.query.sortBy || "name"; // name | created

    const orderMap = { name: "hd.name ASC", created: "hd.created_at DESC" };
    const orderBy = orderMap[sortBy] || orderMap.name;

    const where = [];
    const params = [];

    if (hospital_id) {
      where.push("hd.hospital_id = ?");
      params.push(hospital_id);
    }
    if (active !== "all") {
      where.push("hd.active = ?");
      params.push(active === "active" ? 1 : 0);
    }
    if (q) {
      where.push("(hd.name LIKE ? OR hd.phone LIKE ? OR hd.email LIKE ? OR d.specialization LIKE ? OR d.registration_no LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    // total
    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM hospital_doctors hd
       LEFT JOIN doctor_users d
         ON ( (d.email IS NOT NULL AND d.email = hd.email)
           OR (d.phone IS NOT NULL AND d.phone = hd.phone) )
       ${whereSql}`,
      params
    );

    // page data
    const offset = (page - 1) * pageSize;
        const [rows] = await pool.query(
      `SELECT
         hd.id,
         hd.hospital_id,
         hd.name,
         hd.phone,
         hd.email,
         hd.active,
         hd.created_at,
         d.id          AS doctor_user_id,     -- ✅ add this
         d.specialization,
         d.registration_no,
         d.avatar_url,
         l.status      AS link_status         -- ✅ optional, useful for UI
       FROM hospital_doctors hd
       LEFT JOIN doctor_users d
         ON ( (d.email IS NOT NULL AND d.email = hd.email)
           OR (d.phone IS NOT NULL AND d.phone = hd.phone) )
       LEFT JOIN hospital_doctor_links l      -- ✅ optional
         ON l.hospital_id = hd.hospital_id
        AND d.id IS NOT NULL
        AND l.doctor_user_id = d.id
       ${whereSql}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    res.json({
      ok: true,
      data: rows,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to fetch doctors" });
  }
});


// GET /api/hospital/doctors/:id
router.get("/hospital/doctors/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      "SELECT id, hospital_id, name, phone, email, active, created_at FROM hospital_doctors WHERE id = ?",
      [id]
    );
    if (!rows.length) return res.status(404).json({ ok: false, error: "Not found" });
    res.json({ ok: true, data: rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: "Failed to fetch doctor" });
  }
});

// POST /api/hospital/doctors
router.post("/hospital/doctors", async (req, res) => {
  try {
    const { hospital_id, name, phone, email, active = 1 } = req.body;
    if (!hospital_id || !name) {
      return res.status(400).json({ ok: false, error: "hospital_id and name required" });
    }
    const [result] = await pool.query(
      `INSERT INTO hospital_doctors (hospital_id, name, phone, email, active, created_at)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [hospital_id, name, phone || null, email || null, active ? 1 : 0]
    );
    res.status(201).json({ ok: true, id: result.insertId });
  } catch (e) {
    res.status(500).json({ ok: false, error: "Failed to create doctor" });
  }
});

// PUT /api/hospital/doctors/:id
router.put("/hospital/doctors/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, phone, email, active } = req.body;

    const fields = [];
    const params = [];

    if (name !== undefined)  { fields.push("name = ?");  params.push(name); }
    if (phone !== undefined) { fields.push("phone = ?"); params.push(phone); }
    if (email !== undefined) { fields.push("email = ?"); params.push(email); }
    if (active !== undefined){ fields.push("active = ?");params.push(active ? 1 : 0); }

    if (!fields.length) return res.status(400).json({ ok: false, error: "No fields to update" });

    params.push(id);
    await pool.query(`UPDATE hospital_doctors SET ${fields.join(", ")} WHERE id = ?`, params);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: "Failed to update doctor" });
  }
});

// PATCH /api/hospital/doctors/:id/active
router.patch("/hospital/doctors/:id/active", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [[row]] = await pool.query("SELECT active FROM hospital_doctors WHERE id = ?", [id]);
    if (!row) return res.status(404).json({ ok: false, error: "Not found" });

    const next = row.active ? 0 : 1;
    await pool.query("UPDATE hospital_doctors SET active = ? WHERE id = ?", [next, id]);
    res.json({ ok: true, active: next });
  } catch (e) {
    res.status(500).json({ ok: false, error: "Failed to toggle active" });
  }
});

/* ==========================
   DASHBOARD SUMMARY (basic)
   ========================== */

// GET /api/hospital/dashboard/summary?hospital_id=123
router.get("/hospital/dashboard/summary", async (req, res) => {
  try {
    const hospital_id = req.query.hospital_id ? Number(req.query.hospital_id) : null;

    let doctors = 0;
    if (hospital_id) {
      const [[row]] = await pool.query(
        `SELECT COUNT(*) AS c FROM hospital_doctors WHERE hospital_id = ? AND active = 1`,
        [hospital_id]
      );
      doctors = row?.c ?? 0;
    } else {
      const [[row]] = await pool.query(
        `SELECT COUNT(*) AS c FROM hospital_doctors WHERE active = 1`
      );
      doctors = row?.c ?? 0;
    }

    // Fill the rest with your own stats later:
    const patients = 0;
    const beds_free = "০ / ০";
    const emergencies = 0;

    res.json({
      ok: true,
      stats: { doctors, patients, beds_free, emergencies },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to load summary" });
  }
});

/* ==========================
   PATIENT SEARCH (quick)
   ========================== */

// GET /api/patients/search?q=
router.get("/patients/search", async (req, res) => {
  try {
    const q = (req.query.q || "").trim();
    if (!q) return res.json({ ok: true, data: [] });

    const like = `%${q}%`;
    const [rows] = await pool.query(
      `SELECT id, name, phone, email, address, blood_group, created_at
       FROM patient_users
       WHERE name LIKE ? OR phone LIKE ? OR email LIKE ?
       ORDER BY name ASC
       LIMIT 20`,
      [like, like, like]
    );
    res.json({ ok: true, data: rows });
  } catch (e) {
    res.status(500).json({ ok: false, error: "Search failed" });
  }
});

/* ==========================
   ADMISSIONS (list/create)
   ========================== */

// GET /api/hospital/admissions?hospital_id=1&active=1&page=1&pageSize=10
router.get("/hospital/admissions", async (req, res) => {
  try {
    const hospital_id = Number(req.query.hospital_id || 0);
    if (!hospital_id) return res.status(400).json({ ok: false, error: "hospital_id required" });

    const active = req.query.active === "0" ? 0 : 1;
    const page = Math.max(1, parseInt(req.query.page || "1", 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize || "10", 10)));

    const where = ["hp.hospital_id = ?"];
    const params = [hospital_id];
    if (active === 1) where.push("hp.discharged_at IS NULL");

    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM hospital_patients hp
       LEFT JOIN patient_users pu ON pu.id = hp.patient_user_id
       ${whereSql}`,
      params
    );
    const total = countRows[0]?.total ?? 0;

    const offset = (page - 1) * pageSize;
    const [rows] = await pool.query(
      `SELECT
         hp.id,
         hp.hospital_id,
         hp.patient_user_id,
         COALESCE(pu.name, hp.name)            AS name,
         pu.phone, pu.email, pu.blood_group,
         hp.ward, hp.bed_no,
         hp.admitted_at, hp.discharged_at, hp.created_at
       FROM hospital_patients hp
       LEFT JOIN patient_users pu ON pu.id = hp.patient_user_id
       ${whereSql}
       ORDER BY hp.admitted_at DESC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    res.json({
      ok: true,
      data: rows,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to fetch admissions" });
  }
});

// POST /api/hospital/admissions
router.post("/hospital/admissions", async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const {
      hospital_id,
      ward,
      bed_no,
      admitted_at,
      patient_user_id,
      phone,
      email,
      patient, // { name, phone?, email?, address?, blood_group? }
    } = req.body;

    if (!hospital_id || !ward || !bed_no) {
      conn.release();
      return res.status(400).json({ ok: false, error: "hospital_id, ward, bed_no are required" });
    }

    await conn.beginTransaction();

    let puId = patient_user_id ? Number(patient_user_id) : null;

    if (!puId && (phone || email)) {
      const conds = [];
      const args = [];
      if (phone) { conds.push("phone = ?"); args.push(phone); }
      if (email) { conds.push("email = ?"); args.push(email); }
      const [found] = await conn.query(
        `SELECT id FROM patient_users WHERE ${conds.join(" OR ")} LIMIT 1`,
        args
      );
      if (found.length) puId = found[0].id;
    }

    if (!puId && patient?.name) {
      const { name, phone: pPhone = null, email: pEmail = null, address = null, blood_group = null } = patient;
      const [ins] = await conn.query(
        `INSERT INTO patient_users (name, phone, email, address, blood_group, password_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, '', NOW(), NOW())`,
        [name, pPhone, pEmail, address, blood_group]
      );
      puId = ins.insertId;
    }

    let snapshotName = null;
    if (puId) {
      const [[p]] = await conn.query(`SELECT name FROM patient_users WHERE id = ?`, [puId]);
      snapshotName = p?.name || null;
    } else if (patient?.name) {
      snapshotName = patient.name;
    }

    const [result] = await conn.query(
      `INSERT INTO hospital_patients
       (hospital_id, patient_user_id, name, ward, bed_no, admitted_at, created_at)
       VALUES (?, ?, ?, ?, ?, COALESCE(?, NOW()), NOW())`,
      [Number(hospital_id), puId, snapshotName, ward, bed_no, admitted_at || null]
    );

    await conn.commit();
    conn.release();

    res.status(201).json({ ok: true, id: result.insertId, patient_user_id: puId });
  } catch (e) {
    await conn.rollback();
    conn.release();
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to create admission" });
  }
});

// PATCH /api/hospital/admissions/:id/discharge
router.patch("/hospital/admissions/:id/discharge", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [r] = await pool.query(
      `UPDATE hospital_patients
       SET discharged_at = NOW()
       WHERE id = ? AND discharged_at IS NULL`,
      [id]
    );
    if (r.affectedRows === 0) {
      return res.status(404).json({ ok: false, error: "Not found or already discharged" });
    }
    res.json({ ok: true, discharged_at: new Date().toISOString() });
  } catch (e) {
    res.status(500).json({ ok: false, error: "Failed to discharge" });
  }
});

// GET /api/hospital/admissions/:id
router.get("/hospital/admissions/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT
         hp.id,
         hp.hospital_id,
         hp.patient_user_id,
         COALESCE(pu.name, hp.name) AS name,
         pu.phone, pu.email, pu.address, pu.blood_group,
         hp.ward, hp.bed_no,
         hp.admitted_at, hp.discharged_at, hp.created_at
       FROM hospital_patients hp
       LEFT JOIN patient_users pu ON pu.id = hp.patient_user_id
       WHERE hp.id = ?`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ ok: false, error: "Not found" });
    res.json({ ok: true, data: rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: "Failed to fetch admission" });
  }
});

/**
 * GET /api/hospital/doctor-search?q=
 * Searches the main doctor table (doctor_users) so hospitals can find doctors to invite
 */
router.get("/hospital/doctor-search", async (req, res) => {
  try {
    const q = (req.query.q || "").trim();
    if (!q) return res.json({ ok: true, data: [] });

    const like = `%${q}%`;
    const [rows] = await pool.query(
      `SELECT
         id        AS doctor_user_id,
         name,
         phone,
         email,
         specialization,
         registration_no,
         avatar_url,
         active
       FROM doctor_users
       WHERE name LIKE ? OR registration_no LIKE ? OR specialization LIKE ?
       ORDER BY name ASC
       LIMIT 50`,
      [like, like, like]
    );
    res.json({ ok: true, data: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to search doctors" });
  }
});


// POST /api/hospital/invites
router.post("/hospital/invites", async (req, res) => {
  try {
    const { hospital_id, doctor_user_id, message = "" } = req.body || {};
    if (!hospital_id || !doctor_user_id) {
      return res.status(400).json({ ok: false, error: "hospital_id and doctor_user_id required" });
    }

    // prevent duplicate pending
    const [[dup]] = await pool.query(
      `SELECT id FROM doctor_hospital_invites
       WHERE hospital_id = ? AND doctor_user_id = ? AND status = 'Pending'
       LIMIT 1`,
      [hospital_id, doctor_user_id]
    );
    if (dup) return res.status(409).json({ ok: false, error: "Already invited (pending)" });

    const [ins] = await pool.query(
      `INSERT INTO doctor_hospital_invites
         (hospital_id, doctor_user_id, status, message, created_at)
       VALUES (?, ?, 'Pending', ?, NOW())`,
      [hospital_id, doctor_user_id, message]
    );

    // friendly payload data
    const [[h]] = await pool.query(`SELECT name FROM hospital_users WHERE id = ?`, [hospital_id]);

    // persist a doctor notification
    await addNotificationForDoctor(pool, Number(doctor_user_id),
      "হাসপাতাল থেকে নতুন আমন্ত্রণ",
      `${h?.name || "একটি হাসপাতাল"} আপনাকে আমন্ত্রণ পাঠিয়েছে।`
    );

    // realtime: notify doctor room
    global._emitTo?.("doctor", Number(doctor_user_id), "invite:new", {
      id: ins.insertId,
      hospital_id,
      hospital_name: h?.name || null,
      doctor_user_id,
      message,
      status: "Pending",
      created_at: new Date().toISOString(),
    });

    // optional: also nudge their bell to refetch
    global._emitTo?.("doctor", Number(doctor_user_id), "notification:new", { kind: "invite" });

    res.status(201).json({ ok: true, id: ins.insertId });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to send invite" });
  }
});


/**
 * GET /api/hospital/invites?hospital_id=123&status=pending|all
 */
router.get("/hospital/invites", async (req, res) => {
  try {
    const hospital_id = Number(req.query.hospital_id || 0);
    if (!hospital_id) return res.status(400).json({ ok: false, error: "hospital_id required" });

    const status = (req.query.status || "pending").toLowerCase();
    const where = ["i.hospital_id = ?"];
    const args = [hospital_id];
    if (status !== "all") where.push(`i.status = 'Pending'`);

    const [rows] = await pool.query(
      `SELECT
         i.id, i.hospital_id, i.doctor_user_id, i.status, i.message, i.created_at, i.responded_at,
         d.name AS doctor_name, d.registration_no, d.specialization, d.avatar_url
       FROM doctor_hospital_invites i
       LEFT JOIN doctor_users d ON d.id = i.doctor_user_id
       WHERE ${where.join(" AND ")}
       ORDER BY i.created_at DESC
       LIMIT 200`,
      args
    );

    res.json({ ok: true, data: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to fetch invites" });
  }
});


/**
 * PATCH /api/hospital/invites/:id/cancel
 */
router.patch("/hospital/invites/:id/cancel", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [r] = await pool.query(
      `UPDATE doctor_hospital_invites
       SET status = 'Declined', responded_at = NOW()
       WHERE id = ? AND status = 'Pending'`,
      [id]
    );
    if (r.affectedRows === 0) {
      return res.status(400).json({ ok: false, error: "Invite not pending or not found" });
    }
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to cancel invite" });
  }
});

 // POST /api/hospital/invite-doctor
 router.post("/hospital/invite-doctor", async (req, res) => {
   try {
     const { hospital_id, doctor_user_id, message = "" } = req.body || {};
     if (!hospital_id || !doctor_user_id) {
       return res.status(400).json({ ok: false, error: "hospital_id and doctor_user_id required" });
     }

     const [ins] = await pool.query(
       `INSERT INTO doctor_hospital_invites
          (hospital_id, doctor_user_id, status, message, created_at)
        VALUES (?, ?, 'Pending', ?, NOW())`,
       [hospital_id, doctor_user_id, message || null]
     );

     const [[invite]] = await pool.query(
       `SELECT i.id, i.hospital_id, i.doctor_user_id, i.status, i.message, i.created_at,
               h.name AS hospital_name
        FROM doctor_hospital_invites i
        LEFT JOIN hospital_users h ON h.id = i.hospital_id
        WHERE i.id = ?`,
       [ins.insertId]
     );

    // Persist a doctor notification (match behavior of /hospital/invites)
    try {
      await addNotificationForDoctor(pool, Number(doctor_user_id),
       "হাসপাতাল থেকে নতুন আমন্ত্রণ",
        `${invite?.hospital_name || "একটি হাসপাতাল"} আপনাকে আমন্ত্রণ পাঠিয়েছে।`
      );
    } catch (_) {}

     // Realtime: notify the doctor’s room
     if (global._emitTo) {
       global._emitTo("doctor", Number(doctor_user_id), "invite:new", invite);
      // Also nudge their bell
      global._emitTo("doctor", Number(doctor_user_id), "notification:new", { kind: "invite" });
     }

     res.status(201).json({ ok: true, data: invite });
   } catch (e) {
     console.error(e);
     res.status(500).json({ ok: false, error: "Failed to send invite" });
   }
 });


// GET /api/hospital/notifications?hospital_id=123&unread=1
router.get("/hospital/notifications", async (req, res) => {
  try {
    const hospital_id = Number(req.query.hospital_id || 0);
    if (!hospital_id) return res.status(400).json({ ok:false, error:"hospital_id required" });

    const unreadOnly = req.query.unread === "1";
    const where = ["user_type='hospital'", "user_id=?"];
    const args = [hospital_id];
    if (unreadOnly) where.push("is_read=0");

    const [rows] = await pool.query(
      `SELECT id, title, body, is_read, created_at
       FROM notifications
       WHERE ${where.join(" AND ")}
       ORDER BY created_at DESC
       LIMIT 50`,
      args
    );
    res.json({ ok:true, data: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok:false, error:"Failed to load notifications" });
  }
});

// PATCH /api/hospital/notifications/:id/read
router.patch("/hospital/notifications/:id/read", async (req, res) => {
  try {
    const id = Number(req.params.id || 0);
    await pool.query(
      `UPDATE notifications SET is_read=1 WHERE id=? AND user_type='hospital'`,
      [id]
    );
    res.json({ ok:true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok:false, error:"Failed to mark read" });
  }
});


router.patch("/doctor/invites/:id/accept", async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const id = Number(req.params.id || 0);

    await conn.beginTransaction();

    const [[invite]] = await conn.query(
      `SELECT
         i.*,
         d.name AS doctor_name
       FROM doctor_hospital_invites i
       LEFT JOIN doctor_users d
         ON d.id = i.doctor_user_id
       WHERE i.id = ?`,
      [id]
    );

    if (!invite) {
      await conn.rollback();
      conn.release();

      return res.status(404).json({
        ok: false,
        error: "Invite not found",
      });
    }

    if (invite.status !== "Pending") {
      await conn.rollback();
      conn.release();

      return res.status(400).json({
        ok: false,
        error: "Invite not pending",
      });
    }

    const [[doc]] = await conn.query(
      `SELECT
         id,
         name,
         phone,
         email,
         specialization,
         registration_no,
         avatar_url
       FROM doctor_users
       WHERE id = ?`,
      [invite.doctor_user_id]
    );

    if (!doc) {
      await conn.rollback();
      conn.release();

      return res.status(404).json({
        ok: false,
        error: "Doctor user not found",
      });
    }

    await conn.query(
      `UPDATE doctor_hospital_invites
       SET status = 'Accepted',
           responded_at = NOW()
       WHERE id = ?`,
      [id]
    );

    // create/update hospital doctor row
    await upsertHospitalDoctor(
      conn,
      invite.hospital_id,
      doc
    );

    // create active hospital-doctor link
    await conn.query(
      `INSERT INTO hospital_doctor_links
       (
         hospital_id,
         doctor_user_id,
         status,
         created_at,
         updated_at
       )
       VALUES
       (
         ?,
         ?,
         'accepted',
         NOW(),
         NOW()
       )
       ON DUPLICATE KEY UPDATE
         status = 'accepted',
         updated_at = NOW()`,
      [
        invite.hospital_id,
        invite.doctor_user_id,
      ]
    );

    // notify hospital
    await addNotificationForHospital(
      conn,
      invite.hospital_id,
      "ডাক্তার আমন্ত্রণ গৃহীত",
      `${doc.name || "একজন ডাক্তার"} আপনার আমন্ত্রণ গ্রহণ করেছেন।`
    );

    // notify doctor
    await addNotificationForDoctor(
      conn,
      invite.doctor_user_id,
      "হাসপাতালে সংযুক্ত",
      "আপনি সফলভাবে হাসপাতালে সংযুক্ত হয়েছেন"
    );

    await conn.commit();
    conn.release();

    // realtime hospital
    try {
      global._emitTo?.(
        "hospital",
        invite.hospital_id,
        "invite:accepted",
        {
          id,
          hospital_id: invite.hospital_id,
          doctor_user_id: invite.doctor_user_id,
          status: "Accepted",
          updated_at: new Date().toISOString(),
        }
      );
    } catch {}

    // realtime doctor
    try {
      global._emitTo?.(
        "doctor",
        invite.doctor_user_id,
        "invite:accepted",
        {
          id,
          hospital_id: invite.hospital_id,
          doctor_user_id: invite.doctor_user_id,
          status: "Accepted",
          updated_at: new Date().toISOString(),
        }
      );

      global._emitTo?.(
        "doctor",
        invite.doctor_user_id,
        "notification:new",
        {
          title: "হাসপাতালে সংযুক্ত",
          body: "আপনি সফলভাবে হাসপাতালে সংযুক্ত হয়েছেন",
          created_at: new Date().toISOString(),
        }
      );
    } catch {}

    return res.json({
      ok: true,
    });
  } catch (e) {
    await conn.rollback();
    conn.release();

    console.error(e);

    return res.status(500).json({
      ok: false,
      error: "Failed to accept invite",
    });
  }
});

// PATCH /api/doctor/invites/:id/decline
router.patch("/doctor/invites/:id/decline", async (req, res) => {
  try {
    const id = Number(req.params.id || 0);

    // 1) Mark the invite as Declined (only if still Pending)
    const [r] = await pool.query(
      `UPDATE doctor_hospital_invites
         SET status = 'Declined', responded_at = NOW()
       WHERE id = ? AND status = 'Pending'`,
      [id]
    );
    if (r.affectedRows === 0) {
      return res.status(400).json({ ok: false, error: "Invite not pending or not found" });
    }

    // 2) Load info to build notifications + realtime payloads
    const [[inv]] = await pool.query(
      `SELECT
         i.hospital_id,
         i.doctor_user_id,
         d.name AS doctor_name
       FROM doctor_hospital_invites i
       LEFT JOIN doctor_users d ON d.id = i.doctor_user_id
       WHERE i.id = ?`,
      [id]
    );

    if (inv) {
      // 3) Persist a notification for the hospital
      try {
        await addNotificationForHospital(
          pool,
          inv.hospital_id,
          "ডাক্তার আমন্ত্রণ বাতিল",
          `${inv.doctor_name || "একজন ডাক্তার"} আমন্ত্রণটি প্রত্যাখ্যান করেছেন।`
        );
      } catch (_) { /* ignore persist errors */ }

      // 4) Realtime: tell hospital UI that an invite was declined
      try {
        global._emitTo?.("hospital", inv.hospital_id, "invite:declined", {
          id,
          hospital_id: inv.hospital_id,
          doctor_user_id: inv.doctor_user_id,
          status: "Declined",
          updated_at: new Date().toISOString(),
        });

        // ✅ Also nudge the hospital notification bell to refetch
        global._emitTo?.("hospital", inv.hospital_id, "notification:new", {
          kind: "invite",
          title: "ডাক্তার আমন্ত্রণ বাতিল",
          body: `${inv.doctor_name || "একজন ডাক্তার"} আমন্ত্রণটি প্রত্যাখ্যান করেছেন।`,
          created_at: new Date().toISOString(),
        });
      } catch (_) { /* ignore socket errors */ }
    }

    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: "Failed to decline invite" });
  }
});

// DELETE /api/hospital/links/:hospital_id/:doctor_user_id
// - Sets hospital_doctor_links.status = 'cancelled'
// - Sets hospital_doctors.active = 0 (if exists)
router.delete("/hospital/links/:hospital_id/:doctor_user_id", async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const hospital_id = Number(req.params.hospital_id || 0);
    const doctor_user_id = Number(req.params.doctor_user_id || 0);
    if (!hospital_id || !doctor_user_id) {
      conn.release();
      return res.status(400).json({ ok: false, error: "hospital_id and doctor_user_id required" });
    }

    await conn.beginTransaction();

    // 1) Cancel link (only if currently accepted/pending)
    await conn.query(
      `UPDATE hospital_doctor_links
       SET status='cancelled', updated_at=NOW()
       WHERE hospital_id=? AND doctor_user_id=? AND status IN ('accepted','pending')`,
      [hospital_id, doctor_user_id]
    );

    // 2) Deactivate from hospital_doctors (if present)
    await conn.query(
      `UPDATE hospital_doctors
       SET active = 0
       WHERE hospital_id=? AND (
         email IN (SELECT email FROM doctor_users WHERE id=?)
         OR phone IN (SELECT phone FROM doctor_users WHERE id=?)
       )`,
      [hospital_id, doctor_user_id, doctor_user_id]
    );

    await conn.commit(); conn.release();

    // 3) Realtime nudges (optional)
    try {
      global._emitTo?.("hospital", hospital_id, "doctor:unlinked", {
        hospital_id, doctor_user_id, status: "cancelled", updated_at: new Date().toISOString(),
      });
      global._emitTo?.("doctor", doctor_user_id, "link:removed", {
        hospital_id, doctor_user_id, status: "cancelled", updated_at: new Date().toISOString(),
      });
    } catch (_) {}

    return res.json({ ok: true });
  } catch (e) {
    await conn.rollback(); conn.release();
    console.error(e);
    return res.status(500).json({ ok: false, error: "Failed to unlink doctor" });
  }
});

/* ==========================
   HOSPITAL APPOINTMENTS
========================== */

// GET pending appointments
router.get("/hospital/appointments/pending", async (req, res) => {
  try {
    const hospital_id = Number(req.query.hospital_id || 0);

    if (!hospital_id) {
      return res.status(400).json({
        ok: false,
        error: "hospital_id required",
      });
    }

    const [rows] = await pool.query(
      `SELECT
         da.*,

         du.name AS doctor_name,
         du.specialization,
         du.avatar_url,

         pu.name AS patient_real_name

       FROM doctor_appointments da

       JOIN doctor_users du
         ON du.id = da.doctor_id

       LEFT JOIN patient_users pu
         ON pu.id = da.patient_user_id

       JOIN hospital_doctor_links hdl
         ON hdl.doctor_user_id = da.doctor_id

       WHERE hdl.hospital_id = ?
         AND hdl.status = 'accepted'
         AND da.status = 'Pending'

       ORDER BY da.created_at DESC`,
      [hospital_id]
    );

    res.json({
      ok: true,
      appointments: rows,
    });
  } catch (e) {
    console.error(e);

    res.status(500).json({
      ok: false,
      error: "Failed to load appointments",
    });
  }
});


// ACCEPT / DECLINE APPOINTMENT
router.patch("/hospital/appointments/:id/status", async (req, res) => {
  try {
    const appointmentId = Number(req.params.id);
    const { status } = req.body;

    if (!["Accepted", "Declined"].includes(status)) {
      return res.status(400).json({
        ok: false,
        error: "Invalid status",
      });
    }

    const [[appointment]] = await pool.query(
      `SELECT
         da.*,
         du.name AS doctor_name
       FROM doctor_appointments da
       JOIN doctor_users du
         ON du.id = da.doctor_id
       WHERE da.id = ?
       LIMIT 1`,
      [appointmentId]
    );

    if (!appointment) {
      return res.status(404).json({
        ok: false,
        error: "Appointment not found",
      });
    }

    await pool.query(
      `UPDATE doctor_appointments
       SET status = ?
       WHERE id = ?`,
      [status, appointmentId]
    );

    // patient notification
    await pool.query(
      `INSERT INTO notifications
       (
         user_type,
         user_id,
         title,
         body,
         is_read,
         created_at
       )
       VALUES
       (
         'patient',
         ?,
         ?,
         ?,
         0,
         NOW()
       )`,
      [
        appointment.patient_user_id,

        status === "Accepted"
          ? "অ্যাপয়েন্টমেন্ট গ্রহণ করা হয়েছে"
          : "অ্যাপয়েন্টমেন্ট বাতিল করা হয়েছে",

        `ডা. ${appointment.doctor_name}-এর অ্যাপয়েন্টমেন্ট ${status === "Accepted" ? "গ্রহণ" : "বাতিল"} করা হয়েছে।`,
      ]
    );

    // realtime
    try {
      global._emitTo?.(
        "patient",
        Number(appointment.patient_user_id),
        "appointment:update",
        {
          appointment_id: appointmentId,
          status,
          updated_at: new Date().toISOString(),
        }
      );
    } catch {}

    res.json({
      ok: true,
      message: `Appointment ${status}`,
    });
  } catch (e) {
    console.error(e);

    res.status(500).json({
      ok: false,
      error: "Failed to update appointment",
    });
  }
});

export default router;