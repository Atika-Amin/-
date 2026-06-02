import { Router } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";

const router = Router();

const UPLOAD_DIR = path.join(process.cwd(), "server", "uploads", "emergencies");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "");
    cb(null, `emergency_${Date.now()}_${Math.round(Math.random() * 1e9)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = file.mimetype.startsWith("image/") || file.mimetype.startsWith("video/");
    cb(ok ? null : new Error("Only image/video files allowed"), ok);
  },
});

async function generateEmergencyGuidance({ emergency_type, description }) {
  try {
    const res = await fetch("http://localhost:8001/emergency-guidance", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        emergency_type,
        description: description || "",
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data?.error || "AI guidance failed");
    }

    return data;
  } catch (e) {
    console.error("Emergency RAG failed:", e);

    return {
      urgency: "high",
      summary: "জরুরি চিকিৎসা সহায়তা প্রয়োজন।",
      primary_steps: [
        "রোগীকে নিরাপদ স্থানে রাখুন।",
        "শ্বাস-প্রশ্বাস ও জ্ঞান আছে কি না দেখুন।",
        "দ্রুত নিকটস্থ হাসপাতাল বা জরুরি সেবায় যোগাযোগ করুন।",
      ],
      avoid: ["অপ্রয়োজনীয় নাড়াচাড়া করবেন না।"],
      warning_signs: ["অচেতন হয়ে যাওয়া", "শ্বাসকষ্ট বেড়ে যাওয়া", "অতিরিক্ত রক্তপাত"],
      hospital_needed: true,
      ambulance_needed: true,
    };
  }
}

router.post(
  "/patient/emergencies",
  requireAuth,
  upload.array("files", 5),
  async (req, res) => {
    const conn = await pool.getConnection();

    try {
      if (req.user.role !== "patient") {
        conn.release();
        return res.status(403).json({ error: "Forbidden" });
      }

      const { phone, emergency_type, description, latitude, longitude } = req.body;

      if (!phone || !emergency_type) {
        conn.release();
        return res.status(400).json({
          error: "phone and emergency_type required",
        });
      }

      await conn.beginTransaction();

      const [active] = await conn.query(
        `SELECT id
         FROM emergency_cases
         WHERE patient_user_id = ?
           AND status IN ('unverified','hospital_notified','accepted','ambulance_assigned')
         LIMIT 1`,
        [req.user.sub]
      );

      if (active.length) {
        await conn.rollback();
        conn.release();

        return res.status(409).json({
          error: "You already have an active emergency case",
          emergency_id: active[0].id,
        });
      }

      const guidance = await generateEmergencyGuidance({
        emergency_type,
        description,
      });

      const [result] = await conn.query(
        `INSERT INTO emergency_cases
         (
           patient_user_id,
           phone,
           emergency_type,
           description,
           latitude,
           longitude,
           severity,
           status,
           ai_guidance,
           created_at,
           updated_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, 'unverified', ?, NOW(), NOW())`,
        [
          req.user.sub,
          phone,
          emergency_type,
          description || null,
          latitude || null,
          longitude || null,
          guidance?.urgency === "critical" ? "critical" : "high",
          JSON.stringify(guidance),
        ]
      );

      const emergencyId = result.insertId;

      for (const file of req.files || []) {
        const fileUrl = `/uploads/emergencies/${file.filename}`;

        await conn.query(
          `INSERT INTO emergency_files
           (emergency_id, file_url, file_type, created_at)
           VALUES (?, ?, ?, NOW())`,
          [emergencyId, fileUrl, file.mimetype]
        );
      }

      let hospitals = [];

      if (latitude && longitude) {
        const [nearby] = await conn.query(
          `
          SELECT
            id,
            name,
            phone,
            address,
            latitude,
            longitude,
            emergency_capacity,
            ambulance_available,
            (
              6371 * ACOS(
                COS(RADIANS(?))
                * COS(RADIANS(latitude))
                * COS(RADIANS(longitude) - RADIANS(?))
                + SIN(RADIANS(?))
                * SIN(RADIANS(latitude))
              )
            ) AS distance_km
          FROM hospital_users
          WHERE active = 1
            AND emergency_available = 1
            AND emergency_capacity > 0
            AND latitude IS NOT NULL
            AND longitude IS NOT NULL
          HAVING distance_km <= 3
          ORDER BY distance_km ASC, ambulance_available DESC
          LIMIT 3
          `,
          [latitude, longitude, latitude]
        );

        hospitals = nearby;

        for (const hospital of hospitals) {
          await conn.query(
            `INSERT INTO emergency_hospital_alerts
             (emergency_id, hospital_id, status, sent_at)
             VALUES (?, ?, 'notified', NOW())`,
            [emergencyId, hospital.id]
          );

          await conn.query(
            `INSERT INTO notifications
             (user_type, user_id, title, body, is_read, created_at)
             VALUES ('hospital', ?, ?, ?, 0, NOW())`,
            [
              hospital.id,
              "নতুন জরুরি সাহায্যের অনুরোধ",
              `জরুরি ধরন: ${emergency_type}. রোগীর ফোন: ${phone}`,
            ]
          );

          try {
            global._emitTo?.("hospital", Number(hospital.id), "emergency:new", {
              emergency_id: emergencyId,
              emergency_type,
              phone,
              description,
              latitude,
              longitude,
              distance_km: hospital.distance_km,
              created_at: new Date().toISOString(),
            });
          } catch {}
        }

        if (hospitals.length > 0) {
          await conn.query(
            `UPDATE emergency_cases
             SET status = 'hospital_notified'
             WHERE id = ?`,
            [emergencyId]
          );
        }
      }

      await conn.commit();
      conn.release();

      return res.status(201).json({
        ok: true,
        emergency_id: emergencyId,
        guidance,
        hospitals,
      });
    } catch (e) {
      try {
        await conn.rollback();
      } catch {}

      conn.release();
      console.error(e);

      return res.status(500).json({
        error: "Failed to create emergency",
      });
    }
  }
);

router.get("/patient/emergencies/:id", requireAuth, async (req, res) => {
  try {
    if (req.user.role !== "patient") {
      return res.status(403).json({ error: "Forbidden" });
    }

    const id = Number(req.params.id);

    const [[emergency]] = await pool.query(
      `SELECT *
       FROM emergency_cases
       WHERE id = ?
         AND patient_user_id = ?
       LIMIT 1`,
      [id, req.user.sub]
    );

    if (!emergency) {
      return res.status(404).json({ error: "Emergency not found" });
    }

    let guidance = null;

    try {
      guidance = JSON.parse(emergency.ai_guidance || "{}");
    } catch {
      guidance = {
        urgency: "high",
        summary: emergency.ai_guidance || "",
        primary_steps: [],
        avoid: [],
        warning_signs: [],
        hospital_needed: true,
        ambulance_needed: true,
      };
    }

    const [files] = await pool.query(
      `SELECT id, file_url, file_type, created_at
       FROM emergency_files
       WHERE emergency_id = ?
       ORDER BY created_at ASC`,
      [id]
    );

    const [hospitals] = await pool.query(
      `SELECT
         h.id,
         h.name,
         h.phone,
         h.address,
         h.latitude,
         h.longitude,
         eha.status,
         eha.sent_at,
         eha.accepted_at
       FROM emergency_hospital_alerts eha
       JOIN hospital_users h
         ON h.id = eha.hospital_id
       WHERE eha.emergency_id = ?
       ORDER BY eha.sent_at ASC`,
      [id]
    );

    return res.json({
      ok: true,
      emergency,
      guidance,
      files,
      hospitals,
    });
  } catch (e) {
    console.error(e);

    return res.status(500).json({
      error: "Failed to load emergency",
    });
  }
});

export default router;