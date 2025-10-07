// server/routes/doctor.routes.js
import express from "express";
import { pool } from "../db.js";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import bcrypt from "bcryptjs";


const router = express.Router();

/* ------------------------- Multer (avatar upload) ------------------------- */
// Use the same folder that app.js exposes: /uploads
const UPLOADS_ROOT = path.join(process.cwd(), "server", "uploads");
fs.mkdirSync(UPLOADS_ROOT, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_ROOT),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase() || ".jpg";
    cb(null, `doc_${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 3 * 1024 * 1024 }, // 3MB
  fileFilter: (_req, file, cb) => {
    const ok = /^image\/(png|jpe?g|webp|gif|bmp)$/i.test(file.mimetype);
    cb(ok ? null : new Error("Only image files (png/jpg/webp/gif/bmp) allowed"), ok);
  },
});

/* ------------------------------ SEARCH API ------------------------------- */
/**
 * GET /api/doctors/search?name=&registration_no=&specialization=&page=&pageSize=
 * - All filters optional; if none provided returns paginated list ordered by name.
 */
router.get("/doctors/search", async (req, res) => {
  try {
    const name = (req.query.name || "").trim();
    const reg = (req.query.registration_no || "").trim();
    const spec = (req.query.specialization || "").trim();
    const page = Math.max(1, parseInt(req.query.page || "1", 10));
    const pageSize = Math.min(50, Math.max(1, parseInt(req.query.pageSize || "10", 10)));

    const where = [];
    const params = [];

    if (name) { where.push("name LIKE ?"); params.push(`%${name}%`); }
    if (reg)  { where.push("registration_no LIKE ?"); params.push(`%${reg}%`); }
    if (spec) { where.push("specialization LIKE ?"); params.push(`%${spec}%`); }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM doctor_users ${whereSql}`,
      params
    );

    const offset = (page - 1) * pageSize;
    const [rows] = await pool.query(
      `SELECT id, name, email, phone, specialization, registration_no, avatar_url, active
       FROM doctor_users
       ${whereSql}
       ORDER BY name ASC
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
    res.status(500).json({ ok: false, error: "Search failed" });
  }
});

/* ------------------------------ PROFILE API ------------------------------ */

// GET /api/doctor/profile/:id
router.get("/doctor/profile/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT id, name, phone, email, address,
              degree, specialization, registration_no,
              avatar_url, visiting_hours, active, rating, rating_count,
              created_at, updated_at
       FROM doctor_users WHERE id = ?`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ ok:false, error:"Not found" });
    res.json({ ok:true, data: rows[0] });
  } catch {
    res.status(500).json({ ok:false, error:"Failed to load profile" });
  }
});

// PUT /api/doctor/profile/:id
router.put("/doctor/profile/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const updatable = [
      "name","phone","email","address",
      "degree","specialization","registration_no",
      "avatar_url","visiting_hours","active"
    ];
    const sets = [];
    const vals = [];
    for (const k of updatable) {
      if (req.body[k] !== undefined) { sets.push(`${k} = ?`); vals.push(req.body[k]); }
    }
    if (!sets.length) return res.status(400).json({ ok:false, error:"No fields to update" });
    vals.push(id);
    await pool.query(
      `UPDATE doctor_users SET ${sets.join(", ")}, updated_at = NOW() WHERE id = ?`,
      vals
    );
    res.json({ ok:true });
  } catch {
    res.status(500).json({ ok:false, error:"Failed to update profile" });
  }
});

// GET /api/doctor/invites?doctor_user_id=123&status=pending|accepted|declined (default: pending)
// GET /api/doctor/invites?doctor_user_id=123&status=pending|accepted|declined (default: pending)
router.get("/doctor/invites", async (req, res) => {
  try {
    const doctor_user_id = Number(req.query.doctor_user_id || 0);
    if (!doctor_user_id) return res.status(400).json({ ok: false, error: "doctor_user_id required" });

    // We normalize status so we can query both tables:
    // doctor_hospital_invites        -> enum('Pending','Accepted','Declined')
    // hospital_doctor_invites        -> enum('pending','accepted','declined')
    const qStatusLower = (req.query.status || "pending").toLowerCase();
    const qStatusCaps  = qStatusLower.charAt(0).toUpperCase() + qStatusLower.slice(1);

    // From doctor_hospital_invites (Caps)
    const [rowsCaps] = await pool.query(
      `SELECT i.id, i.hospital_id, i.doctor_user_id, i.status, i.message,
              i.created_at, i.responded_at,
              h.name AS hospital_name,
              'doctor_hospital_invites' AS _src
       FROM doctor_hospital_invites i
       LEFT JOIN hospital_users h ON h.id = i.hospital_id
       WHERE i.doctor_user_id = ? AND i.status = ?
       ORDER BY i.created_at DESC
       LIMIT 100`,
      [doctor_user_id, qStatusCaps]
    );

    // From hospital_doctor_invites (lowercase)
    const [rowsLower] = await pool.query(
      `SELECT i.id, i.hospital_id, i.doctor_user_id, i.status, i.message,
              i.created_at, i.updated_at AS responded_at,
              h.name AS hospital_name,
              'hospital_doctor_invites' AS _src
       FROM hospital_doctor_invites i
       LEFT JOIN hospital_users h ON h.id = i.hospital_id
       WHERE i.doctor_user_id = ? AND i.status = ?
       ORDER BY i.created_at DESC
       LIMIT 100`,
      [doctor_user_id, qStatusLower]
    );

    // Normalize the shape + status casing
    const normalized = [
      ...rowsCaps.map(r => ({
        ...r,
        status: r.status, // already Caps
        src: 'doctor_hospital_invites'
      })),
      ...rowsLower.map(r => ({
        ...r,
        status: r.status.charAt(0).toUpperCase() + r.status.slice(1), // lower -> Caps
        src: 'hospital_doctor_invites'
      })),
    ]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
    .slice(0, 50);

    res.json({ ok: true, data: normalized });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to load invites" });
  }
});

// GET /api/doctor/invites/count?doctor_user_id=123
router.get("/doctor/invites/count", async (req, res) => {
  try {
    const doctor_user_id = Number(req.query.doctor_user_id || 0);
    if (!doctor_user_id) return res.status(400).json({ ok: false, error: "doctor_user_id required" });
    const [[row]] = await pool.query(
      `SELECT COUNT(*) AS c FROM doctor_hospital_invites WHERE doctor_user_id = ? AND status = 'Pending'`,
      [doctor_user_id]
    );
    res.json({ ok: true, pending: row?.c ?? 0 });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to count invites" });
  }
});



// POST /api/doctor/profile/:id/avatar   (form-data: avatar=<file>)
router.post("/doctor/profile/:id/avatar", upload.single("avatar"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!req.file) return res.status(400).json({ ok: false, error: "No file uploaded" });

    // URL that matches app.use("/uploads", express.static(...)) in app.js
    const fileRel = `/uploads/${req.file.filename}`;

    await pool.query(
      `UPDATE doctor_users SET avatar_url = ?, updated_at = NOW() WHERE id = ?`,
      [fileRel, id]
    );

    res.json({ ok: true, avatar_url: fileRel });
  } catch {
    res.status(500).json({ ok: false, error: "Failed to upload avatar" });
  }
});

/* --------------------------- DASHBOARD SUMMARY --------------------------- */

// GET /api/doctor/dashboard/summary?doctor_id=123
router.get("/doctor/dashboard/summary", async (req, res) => {
  try {
    const doctor_id = Number(req.query.doctor_id || 0);
    if (!doctor_id) return res.status(400).json({ ok:false, error:"doctor_id required" });

    const [s1] = await pool.query("SELECT CURDATE() AS s");
    const [s2] = await pool.query("SELECT DATE_ADD(CURDATE(), INTERVAL 1 DAY) AS e");
    const dayStart = s1[0].s, dayEnd = s2[0].e;

    const [r1] = await pool.query(
      `SELECT COUNT(DISTINCT patient_user_id) AS cnt
       FROM doctor_appointments
       WHERE doctor_id = ? AND scheduled_at >= ? AND scheduled_at < ?
         AND status IN ('Accepted','Completed')`,
      [doctor_id, dayStart, dayEnd]
    );
    const todays_patients = r1[0]?.cnt ?? 0;

    const [r2] = await pool.query(
      `SELECT COUNT(*) AS cnt FROM doctor_reports WHERE doctor_id = ? AND status = 'Pending'`,
      [doctor_id]
    );
    const pending_reports = r2[0]?.cnt ?? 0;

    const [r3] = await pool.query(
      `SELECT COUNT(*) AS cnt FROM doctor_prescriptions WHERE doctor_id = ? AND status = 'Ongoing'`,
      [doctor_id]
    );
    const ongoing_rx = r3[0]?.cnt ?? 0;

    const [r4] = await pool.query(
      `SELECT COUNT(*) AS cnt
       FROM doctor_emergencies
       WHERE doctor_id = ? AND YEARWEEK(handled_at, 1) = YEARWEEK(CURDATE(), 1)`,
      [doctor_id]
    );
    const emergencies_week = r4[0]?.cnt ?? 0;

    const [dx] = await pool.query(
      `SELECT diagnosis, COUNT(*) c
       FROM doctor_prescriptions
       WHERE doctor_id = ?
         AND YEARWEEK(created_at, 1) = YEARWEEK(CURDATE(), 1)
         AND diagnosis IS NOT NULL AND diagnosis <> ''
       GROUP BY diagnosis
       ORDER BY c DESC
       LIMIT 5`,
      [doctor_id]
    );
    const totalDx = dx.reduce((s, r) => s + r.c, 0) || 1;
    const top_diagnoses = dx.map(r => ({ diagnosis: r.diagnosis, percent: Math.round(r.c*100/totalDx) }));

    const [appts] = await pool.query(
      `SELECT a.id, a.scheduled_at, a.status, pu.name AS patient_name
       FROM doctor_appointments a
       JOIN patient_users pu ON pu.id = a.patient_user_id
       WHERE a.doctor_id = ? AND a.scheduled_at >= ? AND a.scheduled_at < ?
       ORDER BY a.scheduled_at ASC`,
      [doctor_id, dayStart, dayEnd]
    );

    res.json({
      ok:true,
      summary: { todays_patients, pending_reports, ongoing_rx, emergencies_week, top_diagnoses },
      appointments_today: appts
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok:false, error:"Failed to load summary" });
  }
});

/* -------------------------- APPOINTMENT ACTION --------------------------- */

// PATCH /api/doctor/appointments/:id/status
router.patch("/doctor/appointments/:id/status", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body || {};
    const allowed = ['Pending','Accepted','Declined','Completed','Cancelled'];
    if (!allowed.includes(status)) return res.status(400).json({ ok:false, error:"Invalid status" });
    await pool.query(`UPDATE doctor_appointments SET status = ? WHERE id = ?`, [status, id]);
    res.json({ ok:true });
  } catch {
    res.status(500).json({ ok:false, error:"Failed to update status" });
  }
});

// PATCH /api/doctor/invites/:id/respond  { action: "Accepted" | "Declined" }
router.patch("/doctor/invites/:id/respond", async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const id = Number(req.params.id);
    const { action } = req.body || {};
    if (!["Accepted", "Declined"].includes(action)) {
      conn.release();
      return res.status(400).json({ ok: false, error: "Invalid action" });
    }

    await conn.beginTransaction();

    // --- Load invite from either table, lock row ---
    let invite = null;
    let srcTable = null;

    // doctor_hospital_invites (Status: 'Pending'|'Accepted'|'Declined')
    {
      const [[row]] = await conn.query(
        "SELECT id, hospital_id, doctor_user_id, status FROM doctor_hospital_invites WHERE id = ? FOR UPDATE",
        [id]
      );
      if (row) { invite = row; srcTable = "doctor_hospital_invites"; }
    }

    // hospital_doctor_invites (Status: 'pending'|'accepted'|'declined')
    if (!invite) {
      const [[row]] = await conn.query(
        "SELECT id, hospital_id, doctor_user_id, status FROM hospital_doctor_invites WHERE id = ? FOR UPDATE",
        [id]
      );
      if (row) { invite = row; srcTable = "hospital_doctor_invites"; }
    }

    if (!invite) {
      await conn.rollback(); conn.release();
      return res.status(404).json({ ok: false, error: "Invite not found" });
    }

    const isPending =
      (srcTable === "doctor_hospital_invites"  && invite.status === "Pending") ||
      (srcTable === "hospital_doctor_invites" && invite.status === "pending");

    if (!isPending) {
      await conn.rollback(); conn.release();
      return res.status(400).json({ ok: false, error: "Invite already responded" });
    }

    const hospital_id   = invite.hospital_id;
    const doctor_user_id = invite.doctor_user_id;

    // --- Update invite status in its source table ---
    if (srcTable === "doctor_hospital_invites") {
      await conn.query(
        "UPDATE doctor_hospital_invites SET status = ?, responded_at = NOW() WHERE id = ?",
        [action, id] // keep Caps in this table
      );
    } else {
      await conn.query(
        "UPDATE hospital_doctor_invites SET status = ?, updated_at = NOW() WHERE id = ?",
        [action.toLowerCase(), id] // use lower in this table
      );
    }

    // --- If accepted: upsert into hospital_doctors (active=1) ---
    if (action === "Accepted") {
      // get doctor profile basics for snapshot
      const [[doc]] = await conn.query(
        "SELECT name, phone, email FROM doctor_users WHERE id = ?",
        [doctor_user_id]
      );

      const name  = doc?.name  || "";
      const phone = doc?.phone || null;
      const email = doc?.email || null;

      // find by (email OR phone) for this hospital, then upsert
      let existing = null;

      if (email && phone) {
        const [rows] = await conn.query(
          `SELECT id FROM hospital_doctors
           WHERE hospital_id = ? AND (email = ? OR phone = ?) LIMIT 1`,
          [hospital_id, email, phone]
        );
        existing = rows[0] || null;
      } else if (email) {
        const [rows] = await conn.query(
          `SELECT id FROM hospital_doctors
           WHERE hospital_id = ? AND email = ? LIMIT 1`,
          [hospital_id, email]
        );
        existing = rows[0] || null;
      } else if (phone) {
        const [rows] = await conn.query(
          `SELECT id FROM hospital_doctors
           WHERE hospital_id = ? AND phone = ? LIMIT 1`,
          [hospital_id, phone]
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
      } else {
        await conn.query(
          `INSERT INTO hospital_doctors (hospital_id, name, phone, email, active, created_at)
           VALUES (?, ?, ?, ?, 1, NOW())`,
          [hospital_id, name, phone, email]
        );
      }

      // (Optional) also ensure hospital_doctor_links mirrors acceptance
      await conn.query(
        `INSERT INTO hospital_doctor_links (hospital_id, doctor_user_id, status, created_at, updated_at)
         VALUES (?, ?, 'accepted', NOW(), NOW())
         ON DUPLICATE KEY UPDATE status='accepted', updated_at=NOW()`,
        [hospital_id, doctor_user_id]
      );
    }

    await conn.commit(); conn.release();

    // --- Realtime notify the hospital so dashboard/list refreshes ---
    try {
      global._emitTo?.(
        "hospital",
        Number(hospital_id),
        action === "Accepted" ? "invite:accepted" : "invite:declined",
        {
          invite_id: id,
          hospital_id,
          doctor_user_id,
          status: action,
          updated_at: new Date().toISOString(),
        }
      );
    } catch (_) {}

    return res.json({ ok: true });
  } catch (e) {
    try { await conn.rollback(); } catch {}
    conn.release();
    console.error(e);
    return res.status(500).json({ ok: false, error: "Failed to respond to invite" });
  }
});



// GET /api/doctor/notifications?doctor_user_id=123&unread=1
router.get("/doctor/notifications", async (req, res) => {
  try {
    const doctor_user_id = Number(req.query.doctor_user_id || 0);
    const unreadOnly = req.query.unread === "1";
    if (!doctor_user_id) return res.status(400).json({ ok:false, error:"doctor_user_id required" });

    const where = ["user_type='doctor'", "user_id=?"];
    const args = [doctor_user_id];
    if (unreadOnly) { where.push("is_read=0"); }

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


// PATCH /api/doctor/profile/:id/password
// (also add a POST alias in case the host/proxy blocks PATCH)
router.patch("/doctor/profile/:id/password", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { new_password } = req.body || {};

    if (!id) return res.status(400).json({ ok: false, error: "Invalid id" });
    if (!new_password || String(new_password).length < 6) {
      return res.status(400).json({ ok: false, error: "Password must be at least 6 characters" });
    }

    const hash = await bcrypt.hash(String(new_password), 12);
    const [result] = await pool.query(
      "UPDATE doctor_users SET password_hash = ?, updated_at = NOW() WHERE id = ?",
      [hash, id]
    );

    if (!result?.affectedRows) {
      return res.status(404).json({ ok: false, error: "Doctor not found" });
    }

    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: "Failed to change password" });
  }
});

// Optional POST alias if your infra blocks PATCH
router.post("/doctor/profile/:id/password", async (req, res) => {
  // Just reuse the same logic by calling the handler above indirectly,
  // or duplicate the exact code — here we duplicate for clarity.
  try {
    const id = Number(req.params.id);
    const { new_password } = req.body || {};

    if (!id) return res.status(400).json({ ok: false, error: "Invalid id" });
    if (!new_password || String(new_password).length < 6) {
      return res.status(400).json({ ok: false, error: "Password must be at least 6 characters" });
    }

    const hash = await bcrypt.hash(String(new_password), 12);
    const [result] = await pool.query(
      "UPDATE doctor_users SET password_hash = ?, updated_at = NOW() WHERE id = ?",
      [hash, id]
    );

    if (!result?.affectedRows) {
      return res.status(404).json({ ok: false, error: "Doctor not found" });
    }

    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: "Failed to change password" });
  }
});



export default router;
