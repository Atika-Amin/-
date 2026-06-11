import express from "express";
import { pool } from "../db.js";
import { requireAuth } from "../auth.js";

const router = express.Router();

router.post("/doctor/prescriptions", async (req, res) => {
    try {
        const {
            appointment_id,
            doctor_id,
            diagnosis,
            medicines,
            advice,
            tests,
            follow_up_date,
        } = req.body;

        const [appt] = await pool.query(
            `
      SELECT patient_user_id
      FROM doctor_appointments
      WHERE id=? AND doctor_id=?
      `,
            [appointment_id, doctor_id]
        );

        if (!appt.length) {
            return res.status(404).json({
                ok: false,
                error: "Appointment not found",
            });
        }

        const patient_user_id = appt[0].patient_user_id;

        await pool.query(
            `
      INSERT INTO doctor_prescriptions
      (
        appointment_id,
        doctor_id,
        patient_user_id,
        diagnosis,
        medicines,
        advice,
        tests,
        follow_up_date,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Completed')
      `,
            [
                appointment_id,
                doctor_id,
                patient_user_id,
                diagnosis,
                medicines,
                advice,
                tests,
                follow_up_date || null,
            ]
        );

        await pool.query(
            `
      UPDATE doctor_appointments
      SET status='Completed'
      WHERE id=?
      `,
            [appointment_id]
        );

        res.json({
            ok: true,
            message: "Prescription created",
        });
    } catch (err) {
        console.error(err);

        res.status(500).json({
            ok: false,
            error: "Server error",
        });
    }
});

router.get("/patient/prescriptions", requireAuth, async (req, res) => {
  try {
    const patient_user_id = req.user.sub;

    const [rows] = await pool.query(
      `
      SELECT
        p.*,
        d.name AS doctor_name,
        d.specialization
      FROM doctor_prescriptions p
      LEFT JOIN doctor_users d
      ON p.doctor_id = d.id
      WHERE p.patient_user_id = ?
      ORDER BY p.created_at DESC
      `,
      [patient_user_id]
    );

    res.json({
      ok: true,
      prescriptions: rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      ok: false,
      error: "Server error",
    });
  }
});

router.get("/patient/prescriptions/:id", async (req, res) => {
    try {
        const [rows] = await pool.query(
            `
      SELECT
        p.*,
        d.name AS doctor_name,
        d.specialization
      FROM doctor_prescriptions p
      LEFT JOIN doctor_users d
      ON p.doctor_id = d.id
      WHERE p.id = ?
      `,
            [req.params.id]
        );

        if (!rows.length) {
            return res.status(404).json({
                ok: false,
                error: "Prescription not found",
            });
        }

        res.json({
            ok: true,
            data: rows[0],
        });
    } catch (err) {
        console.error(err);

        res.status(500).json({
            ok: false,
            error: "Server error",
        });
    }
});

export default router;