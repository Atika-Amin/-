import { Router } from "express";
import { pool } from "../db.js";

const router = Router();

/**
 * POST /api/pharmacy/nearest
 * Body: { medicines: [ "Napa", "Paracetamol" ], latitude: xx, longitude: xx }
 * Returns 2 nearest pharmacies that have ALL medicines in stock
 */
router.post("/nearest", async (req, res) => {
  try {
    const { medicines = [], latitude, longitude } = req.body;

    if (!medicines.length)
      return res.status(400).json({ ok: false, error: "medicines required" });

    if (typeof latitude !== "number" || typeof longitude !== "number") {
      return res
        .status(400)
        .json({ ok: false, error: "latitude and longitude required" });
    }

    // Step 1: Find pharmacies that have all medicines in stock
    // Using GROUP BY and HAVING COUNT = number of medicines
    const placeholders = medicines.map(() => "?").join(",");
    const [rows] = await pool.query(
      `
      SELECT
        p.id,
        p.name AS pharmacy_name,
        p.phone AS pharmacy_phone,
        p.address AS pharmacy_address,
        p.latitude,
        p.longitude,
        GROUP_CONCAT(m.name) AS medicines_available
      FROM pharmacist_users p
      JOIN medicines m ON m.pharmacy_id = p.id
      WHERE m.name IN (${placeholders}) AND m.stock > 0
      GROUP BY p.id
      HAVING COUNT(DISTINCT m.name) = ?
      `,
      [...medicines, medicines.length],
    );

    if (!rows.length) {
      return res.json({ ok: true, pharmacies: [] });
    }

    // Step 2: Compute distance for each pharmacy and sort
    const pharmaciesWithDistance = rows.map((p) => {
      const latDiff =
        (latitude - parseFloat(p.latitude || 0)) * (Math.PI / 180);
      const lngDiff =
        (longitude - parseFloat(p.longitude || 0)) * (Math.PI / 180);
      const a =
        Math.sin(latDiff / 2) ** 2 +
        Math.cos(latitude * (Math.PI / 180)) *
          Math.cos(parseFloat(p.latitude) * (Math.PI / 180)) *
          Math.sin(lngDiff / 2) ** 2;
      const distance = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)); // km
      return { ...p, distance: distance.toFixed(2) };
    });

    // Step 3: Return top 2 nearest pharmacies
    pharmaciesWithDistance.sort((a, b) => a.distance - b.distance);
    const nearestTwo = pharmaciesWithDistance.slice(0, 2);

    res.json({ ok: true, pharmacies: nearestTwo });
  } catch (err) {
    console.error("[Pharmacy Nearest Error]", err);
    res
      .status(500)
      .json({ ok: false, error: "Failed to find nearest pharmacies" });
  }
});

export default router;
