// server/routes/linking.routes.js
import express from "express";
import { pool } from "../db.js";

const router = express.Router();

/* -----------------------------------------
   Search doctors (by name / reg / specialization)
   GET /api/linking/doctors/search?q=cardio
----------------------------------------- */
router.get("/linking/doctors/search", async (req, res) => {
  try {
    const q = (req.query.q || "").trim();
    if (!q) return res.json({ ok: true, data: [] });

    const like = `%${q}%`;
    const [rows] = await pool.query(
      `SELECT id, name, phone, email, registration_no, specialization, avatar_url, active
       FROM doctor_users
       WHERE name LIKE ? OR registration_no LIKE ? OR specialization LIKE ?
       ORDER BY name ASC
       LIMIT 20`,
      [like, like, like]
    );
    res.json({ ok: true, data: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Search failed" });
  }
});

/* -----------------------------------------
   Hospital sends invite → doctor
   POST /api/linking/invite
   body: { hospital_id, doctor_user_id, message? }
----------------------------------------- */
router.post("/linking/invite", async (req, res) => {
  try {
    const { hospital_id, doctor_user_id, message = "" } = req.body || {};
    if (!hospital_id || !doctor_user_id) {
      return res.status(400).json({ ok: false, error: "hospital_id and doctor_user_id required" });
    }

    // prevent duplicate pending
    const [[dup]] = await pool.query(
      `SELECT id FROM hospital_doctor_invites
       WHERE hospital_id = ? AND doctor_user_id = ? AND status = 'pending' LIMIT 1`,
      [hospital_id, doctor_user_id]
    );
    if (dup) {
      return res.status(409).json({ ok: false, error: "Invite already pending" });
    }

    const [ins] = await pool.query(
      `INSERT INTO hospital_doctor_invites (hospital_id, doctor_user_id, message, status, created_at, updated_at)
       VALUES (?, ?, ?, 'pending', NOW(), NOW())`,
      [hospital_id, doctor_user_id, message || ""]
    );

    // realtime notify doctor
    if (global._emitTo) {
      global._emitTo("doctor", Number(doctor_user_id), "invite:new", {
        id: ins.insertId,
        hospital_id,
        doctor_user_id,
        message,
        status: "pending",
      });
    }

    res.status(201).json({ ok: true, id: ins.insertId });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to create invite" });
  }
});

/* -----------------------------------------
   Doctor loads pending invites
   GET /api/linking/invites?doctor_user_id=123
----------------------------------------- */
router.get("/linking/invites", async (req, res) => {
  try {
    const doctor_user_id = Number(req.query.doctor_user_id || 0);
    if (!doctor_user_id) {
      return res.status(400).json({ ok: false, error: "doctor_user_id required" });
    }

    const [rows] = await pool.query(
      `SELECT i.id, i.hospital_id, i.doctor_user_id, i.message, i.status, i.created_at, i.updated_at,
              h.name AS hospital_name, h.email AS hospital_email, h.phone AS hospital_phone
       FROM hospital_doctor_invites i
       LEFT JOIN hospital_users h ON h.id = i.hospital_id
       WHERE i.doctor_user_id = ?
       ORDER BY i.created_at DESC`,
      [doctor_user_id]
    );

    res.json({ ok: true, data: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to load invites" });
  }
});

/* -----------------------------------------
   Doctor responds to invite (accept/decline)
   POST /api/linking/respond
   body: { invite_id, action: "accept" | "decline" }
----------------------------------------- */
router.post("/linking/respond", async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { invite_id, action } = req.body || {};
    if (!invite_id || !["accept", "decline"].includes(action)) {
      conn.release();
      return res.status(400).json({ ok: false, error: "Invalid request" });
    }

    await conn.beginTransaction();

    const [[inv]] = await conn.query(
      `SELECT * FROM hospital_doctor_invites WHERE id = ? FOR UPDATE`,
      [invite_id]
    );
    if (!inv) {
      await conn.rollback(); conn.release();
      return res.status(404).json({ ok: false, error: "Invite not found" });
    }
    if (inv.status !== "pending") {
      await conn.rollback(); conn.release();
      return res.status(409).json({ ok: false, error: "Invite already handled" });
    }

    const newStatus = action === "accept" ? "accepted" : "declined";
    await conn.query(
      `UPDATE hospital_doctor_invites
       SET status = ?, updated_at = NOW()
       WHERE id = ?`,
      [newStatus, invite_id]
    );

if (action === "accept") {
  const [[link]] = await conn.query(
    `SELECT id, status FROM hospital_doctor_links
     WHERE hospital_id = ? AND doctor_user_id = ? LIMIT 1`,
    [inv.hospital_id, inv.doctor_user_id]
  );

  if (!link) {
    await conn.query(
      `INSERT INTO hospital_doctor_links
       (hospital_id, doctor_user_id, status, created_at, updated_at)
       VALUES (?, ?, 'accepted', NOW(), NOW())`,
      [inv.hospital_id, inv.doctor_user_id]
    );
  } else {
    await conn.query(
      `UPDATE hospital_doctor_links
       SET status = 'accepted', updated_at = NOW()
       WHERE id = ?`,
      [link.id]
    );
  }

  const [[doc]] = await conn.query(
    `SELECT name, phone, email
     FROM doctor_users
     WHERE id = ? LIMIT 1`,
    [inv.doctor_user_id]
  );

  if (doc) {
    const [existingRows] = await conn.query(
      `SELECT id FROM hospital_doctors
       WHERE hospital_id = ?
       AND (
         (email IS NOT NULL AND email = ?)
         OR (phone IS NOT NULL AND phone = ?)
       )
       LIMIT 1`,
      [inv.hospital_id, doc.email || "", doc.phone || ""]
    );

    const existing = existingRows[0];

    if (existing) {
      await conn.query(
        `UPDATE hospital_doctors
         SET name = ?, phone = ?, email = ?, active = 1
         WHERE id = ?`,
        [doc.name || "", doc.phone || null, doc.email || null, existing.id]
      );
    } else {
      await conn.query(
        `INSERT INTO hospital_doctors
         (hospital_id, name, phone, email, active, created_at)
         VALUES (?, ?, ?, ?, 1, NOW())`,
        [inv.hospital_id, doc.name || "", doc.phone || null, doc.email || null]
      );
    }
  }
}

    await conn.commit();
    conn.release();

    // realtime notify hospital
    if (global._emitTo) {
      global._emitTo(
        "hospital",
        Number(inv.hospital_id),
        action === "accept" ? "invite:accepted" : "invite:declined",
        { invite_id, hospital_id: inv.hospital_id, doctor_user_id: inv.doctor_user_id }
      );
    }

    res.json({ ok: true, status: newStatus });
  } catch (e) {
    await pool.query("ROLLBACK"); // safety
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to respond to invite" });
  }
});

export default router;