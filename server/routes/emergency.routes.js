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

// --- Add demo video mapping ---
function getEmergencyDemoVideo(emergencyType) {
  const VIDEO_MAP = {
    heart_attack: { title: "CPR এবং হার্ট অ্যাটাকের প্রাথমিক সহায়তা", url: "/videos/emergency/cpr.mp4" },
    accident: { title: "দুর্ঘটনার প্রাথমিক সহায়তা", url: "/videos/emergency/accident.mp4" },
    breathing: { title: "শ্বাসকষ্টের প্রাথমিক সহায়তা", url: "/videos/emergency/breathing.mp4" },
    stroke: { title: "স্ট্রোকের প্রাথমিক সহায়তা", url: "/videos/emergency/stroke.mp4" },
    bleeding: { title: "রক্তপাতের প্রাথমিক সহায়তা", url: "/videos/emergency/bleeding.mp4" },
    burn: { title: "বার্নের প্রাথমিক সহায়তা", url: "/videos/emergency/burn.mp4" },
    choking: { title: "শ্বাসনালীতে কিছু আটকে গেলে করণীয়", url: "/videos/emergency/choking.mp4" },
    seizure: { title: "খিঁচুনির প্রাথমিক সহায়তা", url: "/videos/emergency/seizure.mp4" },
    poisoning: { title: "বিষক্রিয়া বা সাপে কামড়ের প্রাথমিক সহায়তা", url: "/videos/emergency/poisoning.mp4" },
    electric_shock: { title: "বিদ্যুৎস্পৃষ্ট হলে প্রাথমিক সহায়তা", url: "/videos/emergency/electricShock.mp4" },
    drowning: { title: "পানিতে ডুবে গেলে করণীয়", url: "/videos/emergency/general.mp4" },
    pregnancy: { title: "প্রেগনেন্সি ইমার্জেন্সির প্রাথমিক সহায়তা", url: "/videos/emergency/general.mp4" },
    unconscious: { title: "অজ্ঞান রোগীর প্রাথমিক সহায়তা", url: "/videos/emergency/general.mp4" },
    other: { title: "সাধারণ জরুরি প্রাথমিক সহায়তা", url: "/videos/emergency/general.mp4" },
  };
  return VIDEO_MAP[emergencyType] || VIDEO_MAP.other;
}

async function generateEmergencyGuidance({ emergency_type, description }) {
  try {
    // Call your AI guidance service
    const res = await fetch("http://localhost:8001/emergency-guidance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ emergency_type, description: description || "" }),
    });

    const data = await res.json();

    if (!res.ok) throw new Error(data?.error || "AI guidance failed");

    // Map emergency type to correct video
    const VIDEO_MAP = {
      heart_attack: "/videos/emergency/cpr.mp4",
      accident: "/videos/emergency/accident.mp4",
      bleeding: "/videos/emergency/bleeding.mp4",
      burn: "/videos/emergency/burn.mp4",
      breathing: "/videos/emergency/breathing.mp4",
      poisoning: "/videos/emergency/poisoning.mp4",
      stroke: "/videos/emergency/stroke.mp4",
      seizure: "/videos/emergency/seizure.mp4",
      drowning: "/videos/emergency/general.mp4", // no specific drowning video
      electric_shock: "/videos/emergency/electricShock.mp4",
      choking: "/videos/emergency/choking.mp4",
      other: "/videos/emergency/general.mp4",
    };

    const videoUrl = VIDEO_MAP[emergency_type] || "/videos/emergency/general.mp4";

    return { ...data, demo_video: { title: "প্রাথমিক সহায়তার ভিডিও", url: videoUrl } };
  } catch (e) {
    console.error("Emergency RAG failed:", e);

    // Fallback guidance with demo video
    const VIDEO_MAP = {
      heart_attack: "/videos/emergency/cpr.mp4",
      accident: "/videos/emergency/accident.mp4",
      bleeding: "/videos/emergency/bleeding.mp4",
      burn: "/videos/emergency/burn.mp4",
      breathing: "/videos/emergency/breathing.mp4",
      poisoning: "/videos/emergency/poisoning.mp4",
      stroke: "/videos/emergency/stroke.mp4",
      seizure: "/videos/emergency/seizure.mp4",
      drowning: "/videos/emergency/general.mp4",
      electric_shock: "/videos/emergency/electricShock.mp4",
      choking: "/videos/emergency/choking.mp4",
      other: "/videos/emergency/general.mp4",
    };
    const videoUrl = VIDEO_MAP[emergency_type] || "/videos/emergency/general.mp4";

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
      demo_video: { title: "প্রাথমিক সহায়তার ভিডিও", url: videoUrl },
    };
  }
}

// --- POST /patient/emergencies ---
router.post("/patient/emergencies", requireAuth, upload.array("files", 5), async (req, res) => {
  const conn = await pool.getConnection();

  try {
    if (req.user.role !== "patient") {
      conn.release();
      return res.status(403).json({ error: "Forbidden" });
    }

    const { phone, emergency_type, description, latitude, longitude } = req.body;
    if (!phone || !emergency_type) return res.status(400).json({ error: "phone and emergency_type required" });

    await conn.beginTransaction();

    const [active] = await conn.query(
      `SELECT id FROM emergency_cases
       WHERE patient_user_id = ? AND status IN ('unverified','hospital_notified','accepted','ambulance_assigned') LIMIT 1`,
      [req.user.sub]
    );

    if (active.length) {
      await conn.rollback();
      conn.release();
      return res.status(409).json({ error: "You already have an active emergency case", emergency_id: active[0].id });
    }

    const guidance = await generateEmergencyGuidance({ emergency_type, description });

    const [result] = await conn.query(
      `INSERT INTO emergency_cases
       (patient_user_id, phone, emergency_type, description, latitude, longitude, severity, status, ai_guidance, created_at, updated_at)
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
        `INSERT INTO emergency_files (emergency_id, file_url, file_type, created_at) VALUES (?, ?, ?, NOW())`,
        [emergencyId, fileUrl, file.mimetype]
      );
    }

    // --- Hospital logic (same as original) ---
    let hospitals = [];
    if (latitude && longitude) {
      const EMERGENCY_UNIT_MAP = {
        burn: ["Burn Unit"],
        fire_accident: ["Burn Unit"],
        accident: ["Emergency Unit", "Trauma Unit", "ICU"],
        heart_attack: ["Emergency Unit", "CCU", "ICU"],
        stroke: ["Emergency Unit", "ICU", "Neurology Unit"],
        pregnancy: ["Maternity Unit", "Emergency Unit"],
        breathing: ["Emergency Unit", "ICU"],
        bleeding: ["Emergency Unit", "Trauma Unit"],
        unconscious: ["Emergency Unit", "ICU"],
        seizure: ["Emergency Unit", "ICU"],
        drowning: ["Emergency Unit", "ICU"],
        poisoning: ["Emergency Unit", "ICU"],
        choking: ["Emergency Unit", "ICU"],
        electric_shock: ["Emergency Unit", "ICU"],
      };

      const neededUnits = EMERGENCY_UNIT_MAP[emergency_type] || ["Emergency Unit"];
      const placeholders = neededUnits.map(() => "?").join(",");

      const [nearby] = await conn.query(
        `
        SELECT h.id, h.name, h.phone, h.address, h.latitude, h.longitude, hu.name AS matched_unit, hu.total_beds,
          COUNT(hp.id) AS admitted_count,
          (hu.total_beds - COUNT(hp.id)) AS available_beds,
          (6371 * ACOS(
            COS(RADIANS(?)) * COS(RADIANS(h.latitude)) * COS(RADIANS(h.longitude) - RADIANS(?))
            + SIN(RADIANS(?)) * SIN(RADIANS(h.latitude))
          )) AS distance_km
        FROM hospital_users h
        JOIN hospital_units hu ON hu.hospital_id = h.id
        LEFT JOIN hospital_patients hp ON hp.hospital_id = h.id
          AND hp.ward COLLATE utf8mb4_unicode_ci = hu.name COLLATE utf8mb4_unicode_ci
          AND hp.discharged_at IS NULL
        WHERE h.active = 1 AND h.latitude IS NOT NULL AND h.longitude IS NOT NULL
          AND hu.name IN (${placeholders})
        GROUP BY h.id, hu.id
        HAVING distance_km <= 5 AND available_beds > 0
        ORDER BY distance_km ASC, available_beds DESC
        LIMIT 5
        `,
        [latitude, longitude, latitude, ...neededUnits]
      );

      hospitals = nearby;

      for (const hospital of hospitals) {
        await conn.query(
          `INSERT INTO emergency_hospital_alerts (emergency_id, hospital_id, status, sent_at) VALUES (?, ?, 'notified', NOW())`,
          [emergencyId, hospital.id]
        );

        await conn.query(
          `INSERT INTO notifications
            (user_type, user_id, title, body, type, related_id, is_read, created_at)
           VALUES ('hospital', ?, ?, ?, 'emergency', ?, 0, NOW())`,
          [
            hospital.id,
            "🚨 নতুন জরুরি কেস",
            `${emergency_type} — ${description?.slice(0, 100) || "জরুরি সহায়তা প্রয়োজন"}`,
            emergencyId,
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
        await conn.query(`UPDATE emergency_cases SET status = 'hospital_notified' WHERE id = ?`, [emergencyId]);
      }
    }

    await conn.commit();
    conn.release();

    return res.status(201).json({ ok: true, emergency_id: emergencyId, guidance, hospitals });
  } catch (e) {
    try { await conn.rollback(); } catch {}
    conn.release();
    console.error(e);
    return res.status(500).json({ error: "Failed to create emergency" });
  }
});
router.get(
  "/patient/emergencies/:id/ambulance",
  requireAuth,
  async (req, res) => {
    try {
      if (req.user.role !== "patient") {
        return res.status(403).json({ error: "Forbidden" });
      }

      const emergencyId = Number(req.params.id);

      const [[ambulance]] = await pool.query(
        `
        SELECT
          ha.id,
          ha.vehicle_no,
          ha.tracking_number,
          ha.driver_name,
          ha.driver_phone,
          ha.type,
          eha.status
        FROM emergency_hospital_alerts eha
        JOIN hospital_ambulances ha
          ON ha.id = eha.ambulance_id
        WHERE eha.emergency_id = ?
          AND eha.ambulance_id IS NOT NULL
        LIMIT 1
        `,
        [emergencyId]
      );

      return res.json({
        ok: true,
        ambulance: ambulance || null,
      });
    } catch (e) {
      console.error(e);
      return res.status(500).json({
        ok: false,
        error: "Failed to load ambulance",
      });
    }
  }
);

router.get("/patient/emergencies/active/current", requireAuth, async (req, res) => {
  try {
    if (req.user.role !== "patient") {
      return res.status(403).json({ error: "Forbidden" });
    }

    const [[active]] = await pool.query(
      `
      SELECT id, status
      FROM emergency_cases
      WHERE patient_user_id = ?
        AND status IN ('unverified','hospital_notified','accepted','ambulance_assigned')
      ORDER BY created_at DESC
      LIMIT 1
      `,
      [req.user.sub]
    );

    return res.json({
      ok: true,
      emergency: active || null,
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: "Failed to check active emergency" });
  }
});

// --- GET /patient/emergencies/:id ---
// --- GET /patient/emergencies/:id ---
router.get("/patient/emergencies/:id", requireAuth, async (req, res) => {
  try {
    if (req.user.role !== "patient") return res.status(403).json({ error: "Forbidden" });

    const id = Number(req.params.id);

    const [[emergency]] = await pool.query(
      `SELECT * FROM emergency_cases WHERE id = ? AND patient_user_id = ? LIMIT 1`,
      [id, req.user.sub]
    );

    if (!emergency) return res.status(404).json({ error: "Emergency not found" });

    // Convert latitude/longitude to numbers
    emergency.latitude = Number(emergency.latitude) || null;
    emergency.longitude = Number(emergency.longitude) || null;

    let guidance = {};
    try { guidance = JSON.parse(emergency.ai_guidance || "{}"); } 
    catch { guidance = { demo_video: getEmergencyDemoVideo(emergency.emergency_type) }; }

    if (!guidance.demo_video) guidance.demo_video = getEmergencyDemoVideo(emergency.emergency_type);

    const [files] = await pool.query(
      `SELECT id, file_url, file_type, created_at FROM emergency_files WHERE emergency_id = ? ORDER BY created_at ASC`,
      [id]
    );

    const [hospitals] = await pool.query(
      `SELECT h.id, h.name, h.phone, h.address, h.latitude, h.longitude, eha.status, eha.sent_at, eha.accepted_at
       FROM emergency_hospital_alerts eha
       JOIN hospital_users h ON h.id = eha.hospital_id
       WHERE eha.emergency_id = ?
       ORDER BY eha.sent_at ASC`,
      [id]
    );

    // Convert hospital coordinates to numbers
    hospitals.forEach(h => {
      h.latitude = Number(h.latitude) || null;
      h.longitude = Number(h.longitude) || null;
    });

    return res.json({ ok: true, emergency, guidance, files, hospitals });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: "Failed to load emergency" });
  }
});
router.patch("/patient/emergencies/:id/cancel", requireAuth, async (req, res) => {
  try {
    if (req.user.role !== "patient") {
      return res.status(403).json({ error: "Forbidden" });
    }

    const id = Number(req.params.id);

    const [[emergency]] = await pool.query(
      `
      SELECT id, status
      FROM emergency_cases
      WHERE id = ? AND patient_user_id = ?
      LIMIT 1
      `,
      [id, req.user.sub]
    );

    if (!emergency) {
      return res.status(404).json({ ok: false, error: "Emergency not found" });
    }

    if (!["unverified", "hospital_notified"].includes(emergency.status)) {
      return res.status(400).json({
        ok: false,
        error: "Hospital already accepted. You cannot cancel now.",
      });
    }

    await pool.query(
      `
      UPDATE emergency_cases
      SET status = 'cancelled',
          updated_at = NOW()
      WHERE id = ?
      `,
      [id]
    );

    await pool.query(
      `
      UPDATE emergency_hospital_alerts
      SET status = 'cancelled'
      WHERE emergency_id = ?
        AND status = 'notified'
      `,
      [id]
    );

    return res.json({ ok: true });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: "Failed to cancel emergency" });
  }
});

export default router;