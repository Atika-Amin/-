// server/routes/medicine.routes.js
import { Router } from "express";
import multer from "multer";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import { pool } from "../db.js";
import { requireAuth } from "../auth.js";

const router = Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPLOADS_ROOT = path.join(__dirname, "..", "uploads");
const MEDICINE_DIR = path.join(UPLOADS_ROOT, "medicines");

fs.mkdirSync(MEDICINE_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, MEDICINE_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || ".jpg");
    cb(null, `medicine-${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /^image\/(png|jpe?g|webp|gif)$/i.test(file.mimetype);
    cb(ok ? null : new Error("Only image files allowed"), ok);
  },
});

function requirePharmacist(req, res) {
  if (req.user.role !== "pharmacist") {
    res.status(403).json({ error: "Forbidden" });
    return false;
  }

  return true;
}

router.post(
  "/medicine/add",
  requireAuth,
  upload.single("image"),
  async (req, res) => {
    try {
      if (!requirePharmacist(req, res)) return;

      const { name, company_name, price_per_piece, stock } = req.body || {};

      if (!name || !company_name || !price_per_piece) {
        return res.status(400).json({
          error: "Medicine name, company name and price are required",
        });
      }

      const image = req.file
        ? `/uploads/medicines/${req.file.filename}`
        : null;

      await pool.query(
        `INSERT INTO medicines
         (pharmacy_id, name, company_name, price_per_piece, stock, image)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          req.user.sub,
          name,
          company_name,
          Number(price_per_piece),
          Number(stock || 0),
          image,
        ]
      );

      res.status(201).json({
        message: "Medicine added successfully",
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to add medicine" });
    }
  }
);

router.put(
  "/medicine/:id",
  requireAuth,
  upload.single("image"),
  async (req, res) => {
    try {
      if (!requirePharmacist(req, res)) return;

      const id = Number(req.params.id);

      const { name, company_name, price_per_piece, stock } = req.body || {};

      if (!name || !company_name || !price_per_piece) {
        return res.status(400).json({
          error: "Medicine name, company name and price are required",
        });
      }

      let imageUpdate = "";
      const values = [
        name,
        company_name,
        Number(price_per_piece),
        Number(stock || 0),
      ];

      let image = null;

      if (req.file) {
        image = `/uploads/medicines/${req.file.filename}`;
        imageUpdate = ", image = ?";
        values.push(image);
      }

      values.push(id);
      values.push(req.user.sub);

      const [result] = await pool.query(
        `UPDATE medicines
         SET name = ?,
             company_name = ?,
             price_per_piece = ?,
             stock = ?
             ${imageUpdate}
         WHERE id = ? AND pharmacy_id = ?`,
        values
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({
          error: "Medicine not found",
        });
      }

      res.json({
        message: "Medicine updated",
        image,
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({
        error: "Failed to update medicine",
      });
    }
  }
);

router.delete("/medicine/:id", requireAuth, async (req, res) => {
  try {
    if (!requirePharmacist(req, res)) return;

    const id = Number(req.params.id);

    const [result] = await pool.query(
      `DELETE FROM medicines
       WHERE id = ? AND pharmacy_id = ?`,
      [id, req.user.sub]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        error: "Medicine not found",
      });
    }

    res.json({
      message: "Medicine deleted",
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      error: "Failed to delete medicine",
    });
  }
});

router.get("/medicines/public", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT 
        m.id,
        m.name,
        m.company_name,
        m.price_per_piece,
        m.stock,
        m.image,
        p.name AS pharmacy_name,
        p.phone AS pharmacy_phone,
        p.address AS pharmacy_address,
        p.latitude,
        p.longitude
       FROM medicines m
       JOIN pharmacist_users p ON p.id = m.pharmacy_id
       WHERE m.stock > 0
       ORDER BY m.created_at DESC`
    );

    res.json({ medicines: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to load public medicines" });
  }
});

export default router;