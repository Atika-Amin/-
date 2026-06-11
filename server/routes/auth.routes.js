// server/routes/auth.routes.js
import { Router } from "express";
import bcrypt from "bcrypt";
import { pool } from "../db.js";
import { signToken, requireAuth } from "../auth.js";
import {
  loginSchema,
  patientReg,
  doctorReg,
  hospitalReg,
  pharmacistReg,
} from "../validators.js";

const router = Router();

const TABLES = {
  patient: { name: "patient_users", id: "id", pass: "password_hash" },
  doctor: { name: "doctor_users", id: "id", pass: "password_hash" },
  hospital: { name: "hospital_users", id: "id", pass: "password_hash" },
  pharmacist: { name: "pharmacist_users", id: "id", pass: "password_hash" },
};
const byEmailOrPhone = (table) =>
  `SELECT * FROM ${table} WHERE email = ? OR phone = ? LIMIT 1`;

// Register: Patient
router.post("/patient/register", async (req, res) => {
  const parsed = patientReg.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  // ⬇️ include optional fields that your schema already allows
  const {
    name,
    phone,
    email,
    address,
    blood_group,
    gender = null,   // "male" | "female" | "other" or null
    dob = null,      // "YYYY-MM-DD" or null
    nid = null,      // string or null
    password,
  } = parsed.data;

  try {
    const [exists] = await pool.query(byEmailOrPhone("patient_users"), [email, phone]);
    if (exists.length) {
      return res.status(409).json({ error: "Email or phone already exists" });
    }

    const hash = await bcrypt.hash(password, 10);

    // ⬇️ insert the extra columns
    await pool.query(
      `INSERT INTO patient_users
        (name, phone, email, address, blood_group, gender, dob, nid, password_hash)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [name, phone, email, address, blood_group, gender, dob, nid, hash]
    );

    res.status(201).json({ message: "Patient registered" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});


// Register: Doctor
router.post("/doctor/register", async (req, res) => {
  const parsed = doctorReg.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const {
    name,
    phone,
    email,
    address,
    degree,
    specialization,
    registration_no,
    blood_group, // ← optional
    password,
  } = parsed.data;

  try {
    const [exists] = await pool.query(byEmailOrPhone("doctor_users"), [email, phone]);
    if (exists.length) return res.status(409).json({ error: "Email or phone already exists" });

    const [regExists] = await pool.query(
      `SELECT id FROM doctor_users WHERE registration_no = ? LIMIT 1`,
      [registration_no]
    );
    if (regExists.length)
      return res.status(409).json({ error: "Registration number already exists" });

    const hash = await bcrypt.hash(password, 10);
    await pool.query(
      `INSERT INTO doctor_users
        (name, phone, email, address, degree, specialization, registration_no, blood_group, password_hash)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [name, phone, email, address, degree, specialization, registration_no, blood_group ?? null, hash]
    );

    res.status(201).json({ message: "Doctor registered" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/hospital/register", async (req, res) => {
  // ✅ sanitize: ignore any unexpected numeric fields that could coerce to NaN
  const b = req.body || {};
  const body = {
  name: b.name,
  phone: b.phone,
  email: b.email,
  address: b.address,
  hospital_type: b.hospital_type,
  registration_no: b.registration_no,
  password: b.password,
  confirm_password: b.confirm_password,
};

const google_place_id = b.google_place_id || null;
const formatted_address = b.formatted_address || null;
const latitude = b.latitude || null;
const longitude = b.longitude || null;

  const parsed = hospitalReg.safeParse(body);
  if (!parsed.success) {
    console.log("ZOD ERR (hospital/register):", JSON.stringify(parsed.error.flatten(), null, 2));
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  const { name, phone, email, address, hospital_type, registration_no, password } = parsed.data;

  try {
    const [exists] = await pool.query(byEmailOrPhone("hospital_users"), [email, phone]);
    if (exists.length) return res.status(409).json({ error: "Email or phone already exists" });

    if (registration_no) {
      const [regExists] = await pool.query(
        `SELECT id FROM hospital_users WHERE registration_no = ? LIMIT 1`,
        [registration_no]
      );
      if (regExists.length) return res.status(409).json({ error: "Registration number already exists" });
    }

    const hash = await bcrypt.hash(password, 10);
    await pool.query(
  `INSERT INTO hospital_users
    (
      name,
      phone,
      email,
      registration_no,
      address,
      hospital_type,
      google_place_id,
      formatted_address,
      latitude,
      longitude,
      password_hash
    )
   VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
  [
    name,
    phone,
    email,
    registration_no ?? null,
    address,
    hospital_type,
    google_place_id,
    formatted_address,
    latitude,
    longitude,
    hash,
  ]
);

    res.status(201).json({ message: "Hospital registered" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});


// Register: Pharmacist
router.post("/pharmacist/register", async (req, res) => {
  const parsed = pharmacistReg.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }

  let {
    name,
    phone,
    email,
    address,
    license_no,
    password,
    incharge_name,
    google_place_id = null,
    formatted_address = null,
    latitude = null,
    longitude = null,
  } = parsed.data;

  // Normalize strings
  name = String(name).trim();
  phone = String(phone).trim();
  email = String(email).trim().toLowerCase();
  address = String(address).trim();
  license_no = String(license_no).trim();
  incharge_name = incharge_name ? String(incharge_name).trim() : null;

  
  try {
    // Check for existing email or phone
    const [exists] = await pool.query(
      byEmailOrPhone("pharmacist_users"),
      [email, phone]
    );
    if (exists.length) {
      return res.status(409).json({ error: "Email or phone already exists" });
    }

    // Check license number uniqueness
    const [licExists] = await pool.query(
      `SELECT id FROM pharmacist_users WHERE license_no = ? LIMIT 1`,
      [license_no]
    );
    if (licExists.length) {
      return res.status(409).json({ error: "License already exists" });
    }

    // Hash the password
    const hash = await bcrypt.hash(password, 10);

    // Insert pharmacist with location fields
    await pool.query(
      `INSERT INTO pharmacist_users 
       (name, phone, email, address, incharge_name, license_no, google_place_id, formatted_address, latitude, longitude, password_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        phone,
        email,
        address,
        incharge_name,
        license_no,
        google_place_id,
        formatted_address,
        latitude,
        longitude,
        hash,
      ]
    );

    res.status(201).json({ message: "Pharmacist registered" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});
// Login
router.post("/auth/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const { role, identifier, password } = parsed.data;
  const t = TABLES[role];

  try {
    const [rows] = await pool.query(
      `SELECT * FROM ${t.name} WHERE email = ? OR phone = ? LIMIT 1`,
      [identifier, identifier]
    );
    if (!rows.length) return res.status(401).json({ error: "User not found" });

    const user = rows[0];
    const ok = await bcrypt.compare(password, user[t.pass]);
    if (!ok) return res.status(401).json({ error: "Invalid credentials" });

    const token = signToken({ sub: user.id, role });
    res.json({
      token,
      user: { id: user.id, role, name: user.name, email: user.email, phone: user.phone },
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Server error" });
  }
});

// Protected test (same as /api/me)
router.get("/me", requireAuth, (req, res) => res.json({ me: req.user }));

export default router;
