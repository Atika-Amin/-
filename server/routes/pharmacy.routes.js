// server/routes/pharmacy.routes.js
import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";
import multer from "multer";
import path from "path";
import fs from "fs";
import csvParser from "csv-parser";

const router = Router();

const storage = multer.diskStorage({
  destination: "uploads/pharmacy",
  filename: (_, file, cb) => {
    cb(
      null,
      `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(
        file.originalname
      )}`
    );
  },
});

const upload = multer({ storage });

function requirePharmacist(req, res) {
  if (req.user.role !== "pharmacist") {
    res.status(403).json({ error: "Forbidden" });
    return false;
  }
  return true;
}
const csvUpload = multer({
  storage: multer.diskStorage({
    destination: "uploads/csv",
    filename: (_, file, cb) => {
      cb(
        null,
        `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(
          file.originalname
        )}`
      );
    },
  }),
});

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

router.post(
  "/pharmacy/me/avatar",
  requireAuth,
  upload.single("avatar"),
  async (req, res) => {
    try {
      if (!requirePharmacist(req, res)) return;

      if (!req.file) {
        return res.status(400).json({
          error: "No image uploaded",
        });
      }

      const avatarUrl = `/uploads/pharmacy/${req.file.filename}`;

      await pool.query(
        `UPDATE pharmacist_users
         SET avatar_url = ?
         WHERE id = ?`,
        [avatarUrl, req.user.sub]
      );

      res.json({
        avatar_url: avatarUrl,
      });
    } catch (error) {
      console.error(error);
      res.status(500).json({
        error: "Failed to upload avatar",
      });
    }
  }
);

router.get("/pharmacy/notifications", requireAuth, async (req, res) => {
  try {
    if (!requirePharmacist(req, res)) return;

    const [rows] = await pool.query(
      `SELECT *
       FROM notifications
       WHERE user_type = 'pharmacy'
         AND user_id = ?
       ORDER BY created_at DESC`,
      [req.user.sub]
    );

    res.json({
      notifications: rows,
      unread: rows.filter((n) => !n.is_read).length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "Failed to load notifications",
    });
  }
});

router.patch(
  "/pharmacy/notifications/read",
  requireAuth,
  async (req, res) => {
    try {
      if (!requirePharmacist(req, res)) return;

      await pool.query(
        `UPDATE notifications
         SET is_read = 1
         WHERE user_type = 'pharmacy'
           AND user_id = ?`,
        [req.user.sub]
      );

      res.json({ success: true });
    } catch (err) {
      console.error(err);
      res.status(500).json({
        error: "Failed to mark notifications",
      });
    }
  }
);

router.post(
  "/pharmacy/upload-csv",
  requireAuth,
  csvUpload.single("csv"),
  async (req, res) => {
    try {
      if (!requirePharmacist(req, res)) return;

      if (!req.file) {
        return res.status(400).json({ error: "CSV file required" });
      }

      const stockRows = [];
      const masterRows = [];

      const masterCsvPath = "server/data/medicine_master.csv";

      const readCsv = (filePath, targetArray) =>
        new Promise((resolve, reject) => {
          fs.createReadStream(filePath)
            .pipe(csvParser())
            .on("data", (row) => targetArray.push(row))
            .on("end", resolve)
            .on("error", reject);
        });

      await readCsv(req.file.path, stockRows);
      await readCsv(masterCsvPath, masterRows);

      let added = 0;
      let updated = 0;
      let failed = 0;

      const normalize = (v) =>
        String(v || "").trim().toLowerCase();

      // ✅ MUST be declared BEFORE use
      const extractPrice = (packageText) => {
        const text = String(packageText || "");

        // 1. ALWAYS prioritize Unit Price
        const unitMatch = text.match(
          /Unit\s*Price\s*:\s*৳\s*([\d.]+)/i
        );

        if (unitMatch) {
          return Number(unitMatch[1]);
        }

        // 2. Pack price fallback (optional)
        const packMatch = text.match(
          /\(?\s*(\d+)\s*['"]?s?\s*pack.*?৳\s*([\d.]+)/i
        );

        if (packMatch) {
          const qty = Number(packMatch[1]);
          const total = Number(packMatch[2]);

          if (qty > 0) {
            return +(total / qty).toFixed(2);
          }

          return total;
        }

        // 3. Generic fallback
        const priceMatch = text.match(/৳\s*([\d.]+)/);
        return priceMatch ? Number(priceMatch[1]) : 0;
      };

      for (const row of stockRows) {
        try {
          const medicineName = String(
            row["brand name"] || row["brand_name"] || row.name || ""
          ).trim();

          const stock = Number(row.stock || row.Stock || 0);

          const image = String(row.image || row.Image || "").trim() || null;

          if (!medicineName) {
            failed++;
            continue;
          }

          if (!Number.isFinite(stock) || stock < 0) {
            failed++;
            continue;
          }

          const master = masterRows.find(
            (m) =>
              normalize(m["brand name"]) === normalize(medicineName)
          );

          if (!master) {
            console.log("Not found:", medicineName);
            failed++;
            continue;
          }

          const brandName = master["brand name"]?.trim();
          const manufacturer = master["manufacturer"]?.trim();

          // ✅ FIXED: correct field source
          const packageText =
            master["Package Container"] ||
            master["package container"] ||
            "";

          const price = extractPrice(packageText);

          if (!brandName || !manufacturer || !price) {
            console.log("Missing master data:", master);
            failed++;
            continue;
          }

          const [[existing]] = await pool.query(
            `SELECT id FROM medicines WHERE pharmacy_id = ? AND name = ? LIMIT 1`,
            [req.user.sub, brandName]
          );

          if (existing) {
            await pool.query(
              `UPDATE medicines SET stock=?, image=COALESCE(?, image) WHERE id=? AND pharmacy_id=?`,
              [stock, image, existing.id, req.user.sub]
            );
            updated++;
          } else {
            await pool.query(
              `INSERT INTO medicines
               (pharmacy_id, name, company_name, price_per_piece, stock, image)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [
                req.user.sub,
                brandName,
                manufacturer,
                price,
                stock,
                image,
              ]
            );
            added++;
          }
        } catch (err) {
          console.error(err);
          failed++;
        }
      }

      res.json({
        success: true,
        summary: { added, updated, failed },
      });
    } catch (error) {
      console.error("UPLOAD ERROR:", error);
      res.status(500).json({ error: error.message });
    }
  }
);

export default router;