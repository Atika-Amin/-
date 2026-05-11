// server/routes/pharmacy.routes.js
import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";

const router = Router();

function requirePharmacist(req, res) {
  if (req.user.role !== "pharmacist") {
    res.status(403).json({ error: "Forbidden" });
    return false;
  }
  return true;
}

router.get("/pharmacy/me", requireAuth, async (req, res) => {
  try {
    if (!requirePharmacist(req, res)) return;

    const [rows] = await pool.query(
      `SELECT 
        id, name, phone, email, address, license_no, avatar_url,
        latitude, longitude
       FROM pharmacist_users
       WHERE id = ?
       LIMIT 1`,
      [req.user.sub]
    );

    if (!rows.length) {
      return res.status(404).json({ error: "Pharmacy not found" });
    }

    res.json({ profile: rows[0] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server error" });
  }
});

router.put("/pharmacy/me", requireAuth, async (req, res) => {
  try {
    if (!requirePharmacist(req, res)) return;

    const {
      name,
      phone,
      email,
      address,
      license_no,
      latitude,
      longitude,
    } = req.body || {};

    await pool.query(
      `UPDATE pharmacist_users
       SET name = COALESCE(?, name),
           phone = COALESCE(?, phone),
           email = COALESCE(?, email),
           address = COALESCE(?, address),
           license_no = COALESCE(?, license_no),
           latitude = COALESCE(?, latitude),
           longitude = COALESCE(?, longitude)
       WHERE id = ?`,
      [
        name,
        phone,
        email,
        address,
        license_no,
        latitude,
        longitude,
        req.user.sub,
      ]
    );

    const [rows] = await pool.query(
      `SELECT 
        id, name, phone, email, address, license_no, avatar_url,
        latitude, longitude
       FROM pharmacist_users
       WHERE id = ?
       LIMIT 1`,
      [req.user.sub]
    );

    res.json({
      message: "Profile updated",
      profile: rows[0],
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/pharmacy/medicines", requireAuth, async (req, res) => {
  try {
    if (!requirePharmacist(req, res)) return;

    const [rows] = await pool.query(
      `SELECT 
        id, pharmacy_id, name, company_name, price_per_piece,
        stock, image, created_at
       FROM medicines
       WHERE pharmacy_id = ?
       ORDER BY created_at DESC`,
      [req.user.sub]
    );

    res.json({ medicines: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to load medicines" });
  }
});

router.get("/pharmacy/dashboard/stats", requireAuth, async (req, res) => {
  try {
    if (!requirePharmacist(req, res)) return;

    const [[total]] = await pool.query(
      `SELECT COUNT(*) AS count
       FROM medicines
       WHERE pharmacy_id = ?`,
      [req.user.sub]
    );

    const [[lowStock]] = await pool.query(
      `SELECT COUNT(*) AS count
       FROM medicines
       WHERE pharmacy_id = ? AND stock <= 10`,
      [req.user.sub]
    );

    res.json({
      total_medicines: total.count || 0,
      low_stock: lowStock.count || 0,
      total_requests: 0,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to load stats" });
  }
});

export default router;