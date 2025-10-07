// server/routes/pharmacy.routes.js
import express from "express";
import { pool } from "../db.js";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcryptjs";

const router = express.Router();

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
    cb(null, `pharmacy_${Date.now()}${ext}`);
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
   PHARMACY PROFILE CRUD
   (backed by pharmacist_users)
   ====================== */

// GET /api/pharmacy/profile/:id
router.get("/pharmacy/profile/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [rows] = await pool.query(
      `SELECT id, name, phone, email, address,
              incharge_name, license_no,
              avatar_url, active, created_at, updated_at
       FROM pharmacist_users
       WHERE id = ?`,
      [id]
    );
    if (!rows.length) return res.status(404).json({ ok: false, error: "Not found" });
    res.json({ ok: true, data: rows[0] });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to load profile" });
  }
});

// PUT /api/pharmacy/profile/:id
router.put("/pharmacy/profile/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    // only columns that exist in pharmacist_users
    const updatable = [
      "name",
      "phone",
      "email",
      "address",
      "incharge_name",
      "license_no",
      "avatar_url",
      "active",
    ];
    const sets = [];
    const vals = [];
    for (const k of updatable) {
      if (req.body[k] !== undefined) {
        sets.push(`${k} = ?`);
        vals.push(k === "active" ? (req.body[k] ? 1 : 0) : req.body[k]);
      }
    }
    if (!sets.length) return res.status(400).json({ ok: false, error: "No fields to update" });
    vals.push(id);
    await pool.query(
      `UPDATE pharmacist_users SET ${sets.join(", ")}, updated_at = NOW() WHERE id = ?`,
      vals
    );
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to update profile" });
  }
});

// PATCH /api/pharmacy/profile/:id/password   { new_password: "..." }
router.patch("/pharmacy/profile/:id/password", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { new_password } = req.body || {};

    if (!new_password || new_password.length < 6) {
      return res.status(400).json({ ok: false, error: "পাসওয়ার্ড কমপক্ষে ৬ অক্ষর হতে হবে" });
    }

    const hash = await bcrypt.hash(new_password, 10);
    await pool.query(
      `UPDATE pharmacist_users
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

// POST /api/pharmacy/profile/:id/avatar   form-data: avatar=<file>
router.post("/pharmacy/profile/:id/avatar", upload.single("avatar"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!req.file) return res.status(400).json({ ok: false, error: "No file uploaded" });

    const fileRel = `/uploads/${req.file.filename}`;
    await pool.query(
      `UPDATE pharmacist_users SET avatar_url = ?, updated_at = NOW() WHERE id = ?`,
      [fileRel, id]
    );
    res.json({ ok: true, avatar_url: fileRel });
  } catch (e) {
    // If avatar_url column doesn't exist you would get ER_BAD_FIELD_ERROR - but you said it's already there.
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to upload avatar" });
  }
});

/* ==========================
   DASHBOARD SUMMARY (basic)
   ========================== */
// GET /api/pharmacy/dashboard/summary?pharmacy_id=123
router.get("/pharmacy/dashboard/summary", async (req, res) => {
  try {
    const pharmacy_id = req.query.pharmacy_id ? Number(req.query.pharmacy_id) : null;

    const [[p1]] = await pool.query(
      `SELECT COUNT(*) AS c
       FROM pharmacy_prescriptions
       WHERE (? IS NULL OR pharmacy_id = ?)
         AND status IN ('incoming','pending')`,
      [pharmacy_id, pharmacy_id]
    );
    const [[p2]] = await pool.query(
      `SELECT COUNT(*) AS c
       FROM pharmacy_prescriptions
       WHERE (? IS NULL OR pharmacy_id = ?)
         AND status IN ('ready','notified')`,
      [pharmacy_id, pharmacy_id]
    );
    const [[p3]] = await pool.query(
      `SELECT COUNT(*) AS c
       FROM pharmacy_inventory
       WHERE (? IS NULL OR pharmacy_id = ?)
         AND CAST(stock AS SIGNED) <= CAST(min AS SIGNED)`,
      [pharmacy_id, pharmacy_id]
    );
    const [[p4]] = await pool.query(
      `SELECT COALESCE(SUM(total_amount),0) AS amt
       FROM pharmacy_prescriptions
       WHERE (? IS NULL OR pharmacy_id = ?)
         AND status = 'sold'
         AND DATE(updated_at) = CURDATE()`,
      [pharmacy_id, pharmacy_id]
    );

    const [alerts] = await pool.query(
      `SELECT id, title, body, is_read, created_at
       FROM notifications
       WHERE user_type='pharmacy' AND (? IS NULL OR user_id = ?)
       ORDER BY created_at DESC
       LIMIT 10`,
      [pharmacy_id, pharmacy_id]
    );

    res.json({
      ok: true,
      stats: {
        pending: p1?.c ?? 0,
        ready: p2?.c ?? 0,
        lowstock: p3?.c ?? 0,
        revenue_today: Number(p4?.amt ?? 0),
      },
      alerts,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to load summary" });
  }
});

/* ==========================
   PRESCRIPTIONS (list+actions)
   ========================== */
router.get("/pharmacy/prescriptions", async (req, res) => {
  try {
    const pharmacy_id = Number(req.query.pharmacy_id || 0);
    if (!pharmacy_id) return res.status(400).json({ ok: false, error: "pharmacy_id required" });

    const status = (req.query.status || "incoming").toLowerCase();
    const page = Math.max(1, parseInt(req.query.page || "1", 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize || "10", 10)));

    const where = ["p.pharmacy_id = ?"];
    const args = [pharmacy_id];
    if (status !== "all") {
      const map = {
        incoming: "IN ('incoming','pending')",
        pending: "IN ('incoming','pending')",
        ready: "= 'ready'",
        sold: "= 'sold'",
        rejected: "= 'rejected'",
        notified: "= 'notified'",
      };
      where.push(`p.status ${map[status] || "= p.status"}`);
    }
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM pharmacy_prescriptions p ${whereSql}`,
      args
    );

    const offset = (page - 1) * pageSize;
    const [rows] = await pool.query(
      `SELECT
         p.id, p.pharmacy_id, p.patient_user_id, p.doctor_user_id,
         p.display_id, p.status, p.total_amount, p.created_at, p.updated_at,
         JSON_EXTRACT(p.meta,'$.items') AS items,
         pu.name  AS patient_name,
         du.name  AS doctor_name
       FROM pharmacy_prescriptions p
       LEFT JOIN patient_users pu ON pu.id = p.patient_user_id
       LEFT JOIN doctor_users  du ON du.id = p.doctor_user_id
       ${whereSql}
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [...args, pageSize, offset]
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
    res.status(500).json({ ok: false, error: "Failed to fetch prescriptions" });
  }
});

router.post("/pharmacy/prescriptions/:id/verify", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [r] = await pool.query(
      `UPDATE pharmacy_prescriptions
       SET status='ready', updated_at=NOW()
       WHERE id=? AND status IN ('incoming','pending')`,
      [id]
    );
    if (!r.affectedRows) return res.status(400).json({ ok: false, error: "Already processed or not found" });

    // (Optional) Add notifications here like your hospital flows
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to verify" });
  }
});

router.post("/pharmacy/prescriptions/:id/reject", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [r] = await pool.query(
      `UPDATE pharmacy_prescriptions
       SET status='rejected', updated_at=NOW()
       WHERE id=? AND status NOT IN ('sold','rejected')`,
      [id]
    );
    if (!r.affectedRows) return res.status(400).json({ ok: false, error: "Not found or already rejected" });
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to reject" });
  }
});

router.post("/pharmacy/prescriptions/:id/notify", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const [r] = await pool.query(
      `UPDATE pharmacy_prescriptions
       SET status='notified', updated_at=NOW()
       WHERE id=? AND status='ready'`,
      [id]
    );
    if (!r.affectedRows) return res.status(400).json({ ok: false, error: "Not ready or not found" });
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: "Failed to notify" });
  }
});

/* ==========================
   INVENTORY (listing)
   ========================== */
router.get("/pharmacy/inventory", async (req, res) => {
  try {
    const pharmacy_id = Number(req.query.pharmacy_id || 0);
    if (!pharmacy_id) return res.status(400).json({ ok: false, error: "pharmacy_id required" });

    const page = Math.max(1, parseInt(req.query.page || "1", 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize || "10", 10)));
    const sortBy = req.query.sortBy || "name";
    const orderMap = {
      name: "name ASC",
      created: "created_at DESC",
      stock: "CAST(stock AS SIGNED) ASC",
    };
    const orderBy = orderMap[sortBy] || orderMap.name;

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM pharmacy_inventory WHERE pharmacy_id=?`,
      [pharmacy_id]
    );

    const offset = (page - 1) * pageSize;
    const [rows] = await pool.query(
      `SELECT id, pharmacy_id, name, strength, stock, min, expiry_date, created_at
       FROM pharmacy_inventory
       WHERE pharmacy_id=?
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [pharmacy_id, pageSize, offset]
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
    res.status(500).json({ ok: false, error: "Failed to fetch inventory" });
  }
});

/* ==========================
   NOTIFICATIONS
   ========================== */
router.get("/pharmacy/notifications", async (req, res) => {
  try {
    const pharmacy_id = Number(req.query.pharmacy_id || 0);
    if (!pharmacy_id) return res.status(400).json({ ok:false, error:"pharmacy_id required" });

    const unreadOnly = req.query.unread === "1";
    const where = ["user_type='pharmacy'", "user_id=?"];
    const args = [pharmacy_id];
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

router.patch("/pharmacy/notifications/:id/read", async (req, res) => {
  try {
    const id = Number(req.params.id || 0);
    await pool.query(
      `UPDATE notifications SET is_read=1 WHERE id=? AND user_type='pharmacy'`,
      [id]
    );
    res.json({ ok:true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok:false, error:"Failed to mark read" });
  }
});

export default router;
