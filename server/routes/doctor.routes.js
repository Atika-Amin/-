// server/routes/doctor.routes.js
import express from "express";
import { pool } from "../db.js";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import bcrypt from "bcryptjs";
import { requireAuth } from "../auth.js";

const router = express.Router();

/* ------------------------- Multer avatar upload ------------------------- */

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
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /^image\/(png|jpe?g|webp|gif|bmp)$/i.test(file.mimetype);
    cb(
      ok ? null : new Error("Only image files allowed"),
      ok
    );
  },
});

/* ------------------------------ Search API ------------------------------ */

router.get("/doctors/search", async (req, res) => {
  try {
    const name = (req.query.name || "").trim();
    const reg = (req.query.registration_no || "").trim();
    const spec = (req.query.specialization || "").trim();

    const page = Math.max(1, parseInt(req.query.page || "1", 10));
    const pageSize = Math.min(
      50,
      Math.max(1, parseInt(req.query.pageSize || "10", 10))
    );

    const where = [];
    const params = [];

    if (name) {
      where.push("name LIKE ?");
      params.push(`%${name}%`);
    }

    if (reg) {
      where.push("registration_no LIKE ?");
      params.push(`%${reg}%`);
    }

    if (spec) {
      where.push("specialization LIKE ?");
      params.push(`%${spec}%`);
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM doctor_users ${whereSql}`,
      params
    );

    const offset = (page - 1) * pageSize;

    const [rows] = await pool.query(
      `SELECT 
         id, name, email, phone, specialization, registration_no,
         avatar_url, active, working_hospital_name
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

/* ------------------------------ Profile API ----------------------------- */

router.get("/doctor/profile/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);

    const [rows] = await pool.query(
      `SELECT 
         id,
         name,
         phone,
         email,
         address,
         degree,
         specialization,
         registration_no,
         avatar_url,
         visiting_hours,
         working_hospital_name,
         active,
         rating,
         rating_count,
         created_at,
         updated_at
       FROM doctor_users
       WHERE id = ?
       LIMIT 1`,
      [id]
    );

    if (!rows.length) {
      return res.status(404).json({ ok: false, error: "Not found" });
    }

    res.json({ ok: true, data: rows[0] });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to load profile" });
  }
});

router.put("/doctor/profile/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);

    const updatable = [
      "name",
      "phone",
      "email",
      "address",
      "degree",
      "specialization",
      "registration_no",
      "avatar_url",
      "visiting_hours",
      "working_hospital_name",
      "active",
    ];

    const sets = [];
    const vals = [];

    for (const key of updatable) {
      if (req.body[key] !== undefined) {
        sets.push(`${key} = ?`);
        vals.push(req.body[key]);
      }
    }

    if (!sets.length) {
      return res.status(400).json({ ok: false, error: "No fields to update" });
    }

    vals.push(id);

    const [result] = await pool.query(
      `UPDATE doctor_users
       SET ${sets.join(", ")}, updated_at = NOW()
       WHERE id = ?`,
      vals
    );

    if (!result.affectedRows) {
      return res.status(404).json({ ok: false, error: "Doctor not found" });
    }

    res.json({ ok: true, message: "Profile updated" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to update profile" });
  }
});

/* ------------------------------ Avatar API ------------------------------ */

router.post(
  "/doctor/profile/:id/avatar",
  requireAuth,
  upload.single("avatar"),
  async (req, res) => {
    try {
      const id = Number(req.params.id);

      if (!req.file) {
        return res.status(400).json({ ok: false, error: "No file uploaded" });
      }

      const fileRel = `/uploads/${req.file.filename}`;

      await pool.query(
        `UPDATE doctor_users
         SET avatar_url = ?, updated_at = NOW()
         WHERE id = ?`,
        [fileRel, id]
      );

      res.json({ ok: true, avatar_url: fileRel });
    } catch (e) {
      console.error(e);
      res.status(500).json({ ok: false, error: "Failed to upload avatar" });
    }
  }
);

/* ------------------------------ Invites API ------------------------------ */

router.get("/doctor/invites", requireAuth, async (req, res) => {
  try {
    const doctor_user_id = Number(req.query.doctor_user_id || 0);

    if (!doctor_user_id) {
      return res
        .status(400)
        .json({ ok: false, error: "doctor_user_id required" });
    }

    const qStatusLower = (req.query.status || "pending").toLowerCase();
    const qStatusCaps =
      qStatusLower.charAt(0).toUpperCase() + qStatusLower.slice(1);

    const [rowsCaps] = await pool.query(
      `SELECT 
         i.id,
         i.hospital_id,
         i.doctor_user_id,
         i.status,
         i.message,
         i.created_at,
         i.responded_at,
         h.name AS hospital_name,
         'doctor_hospital_invites' AS _src
       FROM doctor_hospital_invites i
       LEFT JOIN hospital_users h ON h.id = i.hospital_id
       WHERE i.doctor_user_id = ?
         AND i.status = ?
       ORDER BY i.created_at DESC
       LIMIT 100`,
      [doctor_user_id, qStatusCaps]
    );

    const [rowsLower] = await pool.query(
      `SELECT 
         i.id,
         i.hospital_id,
         i.doctor_user_id,
         i.status,
         i.message,
         i.created_at,
         i.updated_at AS responded_at,
         h.name AS hospital_name,
         'hospital_doctor_invites' AS _src
       FROM hospital_doctor_invites i
       LEFT JOIN hospital_users h ON h.id = i.hospital_id
       WHERE i.doctor_user_id = ?
         AND i.status = ?
       ORDER BY i.created_at DESC
       LIMIT 100`,
      [doctor_user_id, qStatusLower]
    );

    const normalized = [
      ...rowsCaps.map((r) => ({
        ...r,
        status: r.status,
        src: "doctor_hospital_invites",
      })),
      ...rowsLower.map((r) => ({
        ...r,
        status: r.status.charAt(0).toUpperCase() + r.status.slice(1),
        src: "hospital_doctor_invites",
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

router.get("/doctor/invites/count", requireAuth, async (req, res) => {
  try {
    const doctor_user_id = Number(req.query.doctor_user_id || 0);

    if (!doctor_user_id) {
      return res
        .status(400)
        .json({ ok: false, error: "doctor_user_id required" });
    }

    const [[row]] = await pool.query(
      `SELECT COUNT(*) AS c
       FROM doctor_hospital_invites
       WHERE doctor_user_id = ?
         AND status = 'Pending'`,
      [doctor_user_id]
    );

    res.json({ ok: true, pending: row?.c ?? 0 });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to count invites" });
  }
});

router.patch("/doctor/invites/:id/respond", requireAuth, async (req, res) => {
  const conn = await pool.getConnection();

  try {
    const id = Number(req.params.id);
    const { action } = req.body || {};

    if (!["Accepted", "Declined"].includes(action)) {
      conn.release();
      return res.status(400).json({ ok: false, error: "Invalid action" });
    }

    await conn.beginTransaction();

    let invite = null;
    let srcTable = null;

    const [[capsInvite]] = await conn.query(
      `SELECT id, hospital_id, doctor_user_id, status
       FROM doctor_hospital_invites
       WHERE id = ?
       FOR UPDATE`,
      [id]
    );

    if (capsInvite) {
      invite = capsInvite;
      srcTable = "doctor_hospital_invites";
    }

    if (!invite) {
      const [[lowerInvite]] = await conn.query(
        `SELECT id, hospital_id, doctor_user_id, status
         FROM hospital_doctor_invites
         WHERE id = ?
         FOR UPDATE`,
        [id]
      );

      if (lowerInvite) {
        invite = lowerInvite;
        srcTable = "hospital_doctor_invites";
      }
    }

    if (!invite) {
      await conn.rollback();
      conn.release();
      return res.status(404).json({ ok: false, error: "Invite not found" });
    }

    const isPending =
      (srcTable === "doctor_hospital_invites" &&
        invite.status === "Pending") ||
      (srcTable === "hospital_doctor_invites" &&
        invite.status === "pending");

    if (!isPending) {
      await conn.rollback();
      conn.release();
      return res
        .status(400)
        .json({ ok: false, error: "Invite already responded" });
    }

    const hospital_id = invite.hospital_id;
    const doctor_user_id = invite.doctor_user_id;

    if (srcTable === "doctor_hospital_invites") {
      await conn.query(
        `UPDATE doctor_hospital_invites
         SET status = ?, responded_at = NOW()
         WHERE id = ?`,
        [action, id]
      );
    } else {
      await conn.query(
        `UPDATE hospital_doctor_invites
         SET status = ?, updated_at = NOW()
         WHERE id = ?`,
        [action.toLowerCase(), id]
      );
    }

    if (action === "Accepted") {
      const [[doc]] = await conn.query(
        `SELECT name, phone, email
         FROM doctor_users
         WHERE id = ?`,
        [doctor_user_id]
      );

      const name = doc?.name || "";
      const phone = doc?.phone || null;
      const email = doc?.email || null;

      let existing = null;

      if (email && phone) {
        const [rows] = await conn.query(
          `SELECT id
           FROM hospital_doctors
           WHERE hospital_id = ?
             AND (email = ? OR phone = ?)
           LIMIT 1`,
          [hospital_id, email, phone]
        );

        existing = rows[0] || null;
      } else if (email) {
        const [rows] = await conn.query(
          `SELECT id
           FROM hospital_doctors
           WHERE hospital_id = ?
             AND email = ?
           LIMIT 1`,
          [hospital_id, email]
        );

        existing = rows[0] || null;
      } else if (phone) {
        const [rows] = await conn.query(
          `SELECT id
           FROM hospital_doctors
           WHERE hospital_id = ?
             AND phone = ?
           LIMIT 1`,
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
          `INSERT INTO hospital_doctors
           (hospital_id, name, phone, email, active, created_at)
           VALUES (?, ?, ?, ?, 1, NOW())`,
          [hospital_id, name, phone, email]
        );
      }

      await conn.query(
        `INSERT INTO hospital_doctor_links
         (hospital_id, doctor_user_id, status, created_at, updated_at)
         VALUES (?, ?, 'accepted', NOW(), NOW())
         ON DUPLICATE KEY UPDATE
           status = 'accepted',
           updated_at = NOW()`,
        [hospital_id, doctor_user_id]
      );
    }

    await conn.commit();
    conn.release();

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
    } catch { }

    res.json({ ok: true });
  } catch (e) {
    try {
      await conn.rollback();
    } catch { }

    conn.release();

    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to respond to invite" });
  }
});

/* --------------------------- Dashboard Summary --------------------------- */

router.get("/doctor/dashboard/summary", async (req, res) => {
  try {
    const doctor_id = Number(req.query.doctor_id || 0);

    if (!doctor_id) {
      return res
        .status(400)
        .json({ ok: false, error: "doctor_id required" });
    }

    const [s1] = await pool.query("SELECT CURDATE() AS s");
    const [s2] = await pool.query(
      "SELECT DATE_ADD(CURDATE(), INTERVAL 1 DAY) AS e"
    );

    const dayStart = s1[0].s;
    const dayEnd = s2[0].e;

    const [r1] = await pool.query(
      `SELECT COUNT(DISTINCT patient_user_id) AS cnt
       FROM doctor_appointments
       WHERE doctor_id = ?
         AND scheduled_at >= ?
         AND scheduled_at < ?
         AND status IN ('Accepted','Completed')`,
      [doctor_id, dayStart, dayEnd]
    );

    const [r2] = await pool.query(
      `SELECT COUNT(*) AS cnt
       FROM doctor_reports
       WHERE doctor_id = ?
         AND status = 'Pending'`,
      [doctor_id]
    );

    const [r3] = await pool.query(
      `SELECT COUNT(*) AS cnt
       FROM doctor_prescriptions
       WHERE doctor_id = ?
         AND status = 'Ongoing'`,
      [doctor_id]
    );

    const [r4] = await pool.query(
      `SELECT COUNT(*) AS cnt
       FROM doctor_emergencies
       WHERE doctor_id = ?
         AND YEARWEEK(handled_at, 1) = YEARWEEK(CURDATE(), 1)`,
      [doctor_id]
    );

    const [dx] = await pool.query(
      `SELECT diagnosis, COUNT(*) c
       FROM doctor_prescriptions
       WHERE doctor_id = ?
         AND YEARWEEK(created_at, 1) = YEARWEEK(CURDATE(), 1)
         AND diagnosis IS NOT NULL
         AND diagnosis <> ''
       GROUP BY diagnosis
       ORDER BY c DESC
       LIMIT 5`,
      [doctor_id]
    );

    const totalDx = dx.reduce((s, r) => s + r.c, 0) || 1;

    const top_diagnoses = dx.map((r) => ({
      diagnosis: r.diagnosis,
      percent: Math.round((r.c * 100) / totalDx),
    }));

    const [appts] = await pool.query(
      `SELECT 
     a.id,
     a.scheduled_at,
     a.status,
     a.appointment_type,

     a.meeting_room,
     a.meeting_url,
     a.meeting_started_at,

     pu.name AS patient_name,
     pu.avatar_url AS patient_avatar,

     a.age,
     a.gender,
     a.blood_group,
     a.phone,
     a.email,
     a.symptoms

   FROM doctor_appointments a
   JOIN patient_users pu ON pu.id = a.patient_user_id
   LEFT JOIN doctor_prescriptions dp
     ON dp.appointment_id = a.id
   WHERE a.doctor_id = ?
     AND a.scheduled_at >= ?
     AND a.scheduled_at < ?
     AND a.status IN ('Accepted', 'Completed')
     AND dp.id IS NULL
   ORDER BY a.scheduled_at ASC`,
      [doctor_id, dayStart, dayEnd]
    );

    res.json({
      ok: true,
      summary: {
        todays_patients: r1[0]?.cnt ?? 0,
        pending_reports: r2[0]?.cnt ?? 0,
        ongoing_rx: r3[0]?.cnt ?? 0,
        emergencies_week: r4[0]?.cnt ?? 0,
        top_diagnoses,
      },
      appointments_today: appts,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to load summary" });
  }
});

/* -------------------------- Appointment Status --------------------------- */

router.patch("/doctor/appointments/:id/status", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { status } = req.body || {};

    const allowed = [
      "Pending",
      "Accepted",
      "Declined",
      "Completed",
      "Cancelled",
    ];

    if (!allowed.includes(status)) {
      return res.status(400).json({ ok: false, error: "Invalid status" });
    }

    let meetingRoom = null;
    let meetingUrl = null;

    if (status === "Accepted") {
      meetingRoom = `shashthosohay-${id}-${Date.now()}`;
      meetingUrl = `https://meet.jit.si/${meetingRoom}`;
    }

    await pool.query(
      `UPDATE doctor_appointments
   SET 
     status = ?,
     meeting_room = COALESCE(meeting_room, ?),
     meeting_url = COALESCE(meeting_url, ?),
     updated_at = NOW()
   WHERE id = ?`,
      [status, meetingRoom, meetingUrl, id]
    );

    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to update status" });
  }
});

/* ----------------------------- Notifications ----------------------------- */

router.get("/doctor/notifications", async (req, res) => {
  try {
    const doctor_user_id = Number(req.query.doctor_user_id || 0);
    const unreadOnly = req.query.unread === "1";

    if (!doctor_user_id) {
      return res
        .status(400)
        .json({ ok: false, error: "doctor_user_id required" });
    }

    const where = ["user_type = 'doctor'", "user_id = ?"];
    const args = [doctor_user_id];

    if (unreadOnly) {
      where.push("is_read = 0");
    }

    const [rows] = await pool.query(
      `SELECT id, title, body, is_read, created_at
       FROM notifications
       WHERE ${where.join(" AND ")}
       ORDER BY created_at DESC
       LIMIT 50`,
      args
    );

    res.json({ ok: true, data: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to load notifications" });
  }
});

/* ----------------------------- Password API ------------------------------ */

router.patch("/doctor/profile/:id/password", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { new_password } = req.body || {};

    if (!id) {
      return res.status(400).json({ ok: false, error: "Invalid id" });
    }

    if (!new_password || String(new_password).length < 6) {
      return res.status(400).json({
        ok: false,
        error: "Password must be at least 6 characters",
      });
    }

    const hash = await bcrypt.hash(String(new_password), 12);

    const [result] = await pool.query(
      `UPDATE doctor_users
       SET password_hash = ?, updated_at = NOW()
       WHERE id = ?`,
      [hash, id]
    );

    if (!result?.affectedRows) {
      return res.status(404).json({ ok: false, error: "Doctor not found" });
    }

    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to change password" });
  }
});

router.post("/doctor/profile/:id/password", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { new_password } = req.body || {};

    if (!id) {
      return res.status(400).json({ ok: false, error: "Invalid id" });
    }

    if (!new_password || String(new_password).length < 6) {
      return res.status(400).json({
        ok: false,
        error: "Password must be at least 6 characters",
      });
    }

    const hash = await bcrypt.hash(String(new_password), 12);

    const [result] = await pool.query(
      `UPDATE doctor_users
       SET password_hash = ?, updated_at = NOW()
       WHERE id = ?`,
      [hash, id]
    );

    if (!result?.affectedRows) {
      return res.status(404).json({ ok: false, error: "Doctor not found" });
    }

    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to change password" });
  }
});

/* -------------------------- Assigned Hospitals --------------------------- */

router.get("/doctor/assigned-hospitals", async (req, res) => {
  try {
    const doctor_id = Number(req.query.doctor_id || 0);

    if (!doctor_id) {
      return res
        .status(400)
        .json({ ok: false, error: "doctor_id required" });
    }

    const [rows] = await pool.query(
      `SELECT
         h.id,
         h.name,
         h.phone,
         h.email,
         h.address,
         h.hospital_type,
         h.avatar_url,
         l.status,
         l.updated_at
       FROM hospital_doctor_links l
       JOIN hospital_users h ON h.id = l.hospital_id
       WHERE l.doctor_user_id = ?
         AND l.status = 'accepted'
       ORDER BY l.updated_at DESC`,
      [doctor_id]
    );

    res.json({ ok: true, data: rows });
  } catch (e) {
    console.error(e);
    res
      .status(500)
      .json({ ok: false, error: "Failed to load assigned hospitals" });
  }
});

router.get("/doctor/appointments/pending", async (req, res) => {
  try {
    const doctor_id = Number(req.query.doctor_id || 0);

    if (!doctor_id) {
      return res.status(400).json({
        ok: false,
        error: "doctor_id required",
      });
    }

    const [rows] = await pool.query(
      `SELECT
         id,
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
         created_at
       FROM doctor_appointments
       WHERE doctor_id = ?
         AND status = 'Pending'
         AND approval_owner = 'doctor'
       ORDER BY created_at DESC`,
      [doctor_id]
    );

    res.json({
      ok: true,
      appointments: rows,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({
      ok: false,
      error: "Failed to load pending appointments",
    });
  }
});

/* ---------------------- AI Doctor Recommendation ---------------------- */

router.get("/doctors/recommend", async (req, res) => {
  try {
    const dept = String(req.query.dept || "").trim();

    const patientLat = Number(req.query.lat);
    const patientLng = Number(req.query.lng);

    const limit = Number(req.query.limit || 2);

    if (!dept) {
      return res.status(400).json({
        ok: false,
        error: "Department required",
      });
    }

    const hasLocation =
      Number.isFinite(patientLat) &&
      Number.isFinite(patientLng);

    let query = `
      SELECT
        d.id,
        d.name,
        d.specialization,
        d.avatar_url,
        d.rating,
        d.rating_count,

        h.id AS hospital_id,
        h.name AS working_hospital_name,
        h.address AS hospital_address,
        h.latitude,
        h.longitude
    `;

    if (hasLocation) {
      query += `
        ,
        (
          6371 * ACOS(
            COS(RADIANS(?))
            * COS(RADIANS(h.latitude))
            * COS(RADIANS(h.longitude) - RADIANS(?))
            + SIN(RADIANS(?))
            * SIN(RADIANS(h.latitude))
          )
        ) AS distance_km
      `;
    }

    query += `
      FROM doctor_users d

      JOIN hospital_doctor_links hdl
        ON hdl.doctor_user_id = d.id
       AND hdl.status = 'accepted'

      JOIN hospital_users h
        ON h.id = hdl.hospital_id

      WHERE d.active = 1
        AND d.specialization LIKE ?
        AND h.latitude IS NOT NULL
        AND h.longitude IS NOT NULL
    `;

    const params = [];

    if (hasLocation) {
      params.push(patientLat);
      params.push(patientLng);
      params.push(patientLat);
    }

    params.push(`%${dept}%`);

    if (hasLocation) {
      query += `
        HAVING distance_km <= 3
      `;
    }

    query += `
      ORDER BY
        d.rating DESC,
        d.rating_count DESC
    `;

    query += `
      LIMIT ?
    `;

    params.push(limit);

    const [rows] = await pool.query(query, params);

    res.json({
      ok: true,
      items: rows,
    });
  } catch (e) {
    console.error(e);

    res.status(500).json({
      ok: false,
      error: "Failed to recommend doctors",
    });
  }
});

// GET /api/doctor/activities/:doctor_id
router.get("/doctor/activities/:doctor_id", async (req, res) => {
  try {
    const doctor_id = Number(req.params.doctor_id || 0);

    if (!doctor_id) {
      return res.status(400).json({
        ok: false,
        error: "doctor_id required",
      });
    }

    const [todayAppointments] = await pool.query(
      `
      SELECT COUNT(*) AS total
      FROM doctor_appointments
      WHERE doctor_id = ?
        AND DATE(created_at) = CURDATE()
        AND status IN ('Accepted', 'Completed')
      `,
      [doctor_id]
    );

    const [assignedPatients] = await pool.query(
      `
      SELECT
        hp.id,
        hp.name,
        hp.ward,
        hp.bed_no,
        hp.created_at
      FROM hospital_patients hp
      JOIN hospital_doctor_links hdl
        ON hdl.hospital_id = hp.hospital_id
      WHERE hdl.doctor_user_id = ?
      ORDER BY hp.created_at DESC
      LIMIT 10
      `,
      [doctor_id]
    );

    const [emergencies] = await pool.query(
      `
      SELECT
        id,
        created_at
      FROM doctor_emergencies
      WHERE doctor_id = ?
      ORDER BY created_at DESC
      LIMIT 5
      `,
      [doctor_id]
    );

    const activities = [];

    // appointment summary
    if ((todayAppointments[0]?.total || 0) > 0) {
      activities.push({
        id: `appt-${doctor_id}`,
        title: `আজ ${todayAppointments[0].total}টি অ্যাপয়েন্টমেন্ট সম্পন্ন করেছেন`,
        created_at: new Date(),
      });
    }

    // admitted/assigned patients
    assignedPatients.forEach((p) => {
      activities.push({
        id: `patient-${p.id}`,
        title: `${p.name} কে Ward ${p.ward || "--"}, Bed ${p.bed_no || "--"}-এ অ্যাসাইন করা হয়েছে`,
        created_at: p.created_at,
      });
    });

    // emergency cases
    emergencies.forEach((e) => {
      activities.push({
        id: `emergency-${e.id}`,
        title: "জরুরি রোগী অ্যাটেন্ড করেছেন",
        created_at: e.created_at,
      });
    });

    activities.sort(
      (a, b) =>
        new Date(b.created_at) - new Date(a.created_at)
    );

    res.json({
      ok: true,
      data: activities.slice(0, 15),
    });
  } catch (e) {
    console.error(e);

    res.status(500).json({
      ok: false,
      error: "Failed to load doctor activities",
    });
  }
});

export default router;