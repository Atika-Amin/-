# 🏥 ShasthyoShohay — AI-powered Healthcare Support System

A web app where **patients, doctors, hospitals, and pharmacies** connect in one place.  
বাংলায় সহজ অভিজ্ঞতা — **উপসর্গ বিশ্লেষণ, ডাক্তার খোঁজ, জরুরি সহায়তা, প্রেসক্রিপশন ম্যানেজমেন্ট**—সব এক প্ল্যাটফর্মে।

---

## 🚀 Features

### 👤 Patient
- AI Symptom Checker (chat + analysis)  
- Doctor search (filters + map)  
- Upload prescriptions & compare medicine prices  
- Daily medicine reminders  
- Medical records vault  
- Personalized health tips

### 👨‍⚕️ Doctor
- Today’s appointments  
- Live emergency support (video call)  
- Access patient reports/prescriptions  
- Create & manage prescriptions  
- Analytics (patient count, follow-ups)

### 🏥 Hospital
- Overview (doctors, patients, beds)  
- Emergency case monitoring  
- Admissions & bed management  
- Doctor schedules & availability  
- Pharmacy + prescription integration  
- Reports (inflow, response time)

### 💊 Pharmacy
- Detect medicines from uploaded prescriptions  
- Brand price comparison  
- Alternative brand suggestions  
- Nearest pharmacy locations

### 🚨 Emergency
- Heart attack/stroke: first-aid guidance, CPR simulation  
- Accident: nearby hospitals with bed/ICU availability  
- Ambulance notifications & tracking  
- On-call doctor video/audio

---

## 🛠️ Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router v7  
- **Backend:** Node.js (Express 5), Zod (validation), bcrypt, JWT  
- **Database:** MySQL (mysql2)  
- **AI:** Custom service (symptom/prescription analysis)  
- **Maps:** Google Maps API (planned)  
- **RTC:** WebRTC / Twilio (planned)

---

## 📂 Project Structure

```
ShasthyoShohay/
├─ public/                   # static assets
├─ src/                      # React app (only frontend code here)
│  ├─ components/
│  ├─ pages/
│  ├─ chatbot/
│  ├─ main.jsx
│  └─ App.jsx
├─ server/                   # backend (Express + API)
│  ├─ index.js               # Express + Vite middleware (single-port)
│  ├─ db.js                  # MySQL pool
│  ├─ auth.js                # JWT helpers, requireAuth middleware
│  └─ validators.js          # Zod schemas
├─ index.html                # Vite entry
├─ vite.config.js
├─ package.json
├─ .env
└─ README.md
```

---

## ⚡ Quick Start (TL;DR)
Minimal things you need to run **UI + API on one port (4000)** with MySQL.

### 1) `.env` (root)
```bash
PORT=4000
JWT_SECRET=super_secret_for_local

DB_HOST=localhost
DB_USER=root
DB_PASS=yourdbpassword
DB_NAME=shasthyo
```

### 2) MySQL bootstrap (very small)
```sql
-- Create database (adjust name if you like)
CREATE DATABASE IF NOT EXISTS shasthyo
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE shasthyo;
```
---

## 🗄️ Database Schema (MySQL)

> Run this after you’ve created the database with the small bootstrap above.

```sql
CREATE TABLE patient_users (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name           VARCHAR(100)     NOT NULL,
  phone          VARCHAR(20)      NOT NULL,
  email          VARCHAR(190)     NOT NULL,
  address        VARCHAR(255)     NOT NULL,
  blood_group    ENUM('A+','A-','B+','B-','AB+','AB-','O+','O-') NOT NULL,
  password_hash  VARCHAR(255)     NOT NULL,
  created_at     TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_patient_email (email),
  UNIQUE KEY uq_patient_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE doctor_users (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name             VARCHAR(100)     NOT NULL,
  phone            VARCHAR(20)      NOT NULL,
  email            VARCHAR(190)     NOT NULL,
  address          VARCHAR(255)     NOT NULL,
  degree           VARCHAR(120)     NOT NULL,
  specialization   VARCHAR(120)     NOT NULL,
  registration_no  VARCHAR(120)     NOT NULL,
  password_hash    VARCHAR(255)     NOT NULL,
  created_at       TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                     ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_doctor_email (email),
  UNIQUE KEY uq_doctor_phone (phone),
  UNIQUE KEY uq_doctor_reg (registration_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE hospital_users (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name           VARCHAR(150)     NOT NULL,
  phone          VARCHAR(20)      NOT NULL,
  email          VARCHAR(190)     NOT NULL,
  address        VARCHAR(255)     NOT NULL,
  hospital_type  VARCHAR(50)      NOT NULL,
  bed_number     INT UNSIGNED     NOT NULL,
  password_hash  VARCHAR(255)     NOT NULL,
  created_at     TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  CONSTRAINT chk_beds_nonnegative CHECK (bed_number >= 0),
  UNIQUE KEY uq_hospital_email (email),
  UNIQUE KEY uq_hospital_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pharmacist_users (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  name           VARCHAR(100)     NOT NULL,
  phone          VARCHAR(20)      NOT NULL,
  email          VARCHAR(190)     NOT NULL,
  address        VARCHAR(255)     NOT NULL,
  license_no     VARCHAR(120)     NOT NULL,
  password_hash  VARCHAR(255)     NOT NULL,
  created_at     TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_pharm_email (email),
  UNIQUE KEY uq_pharm_phone (phone),
  UNIQUE KEY uq_pharm_license (license_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE patient_users
  ADD COLUMN avatar_url VARCHAR(255) NULL AFTER blood_group;

ALTER TABLE patient_users
  ADD COLUMN gender ENUM('male','female','other') NULL AFTER name,
  ADD COLUMN dob DATE NULL AFTER gender,
  ADD COLUMN nid VARCHAR(25) NULL AFTER phone,
  ADD UNIQUE KEY uq_patient_nid (nid);

ALTER TABLE doctor_users
  ADD COLUMN blood_group ENUM('A+','A-','B+','B-','AB+','AB-','O+','O-') NULL
  AFTER phone;

ALTER TABLE hospital_users
  ADD COLUMN registration_no VARCHAR(120) NULL AFTER email,
  ADD UNIQUE KEY uq_hospital_reg (registration_no);

ALTER TABLE pharmacist_users
  ADD COLUMN incharge_name VARCHAR(120) NULL AFTER address;



CREATE TABLE IF NOT EXISTS patient_bima (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  patient_id   BIGINT UNSIGNED NOT NULL,
  provider     VARCHAR(120)    NOT NULL,
  policy_no    VARCHAR(120)    NOT NULL,
  status       ENUM('active','inactive','expired','pending','suspended') NOT NULL DEFAULT 'active',
  valid_till   DATE            NULL,
  created_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP
                                 ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_bima_patient (patient_id),
  UNIQUE KEY uq_bima_policy (provider, policy_no),
  KEY idx_bima_valid_till (valid_till),
  CONSTRAINT fk_bima_patient
    FOREIGN KEY (patient_id) REFERENCES patient_users(id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS patient_health_history (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  patient_id  BIGINT UNSIGNED NOT NULL,
  age         TINYINT UNSIGNED      NULL,
  height_cm   SMALLINT UNSIGNED      NULL,   -- e.g., 140..250
  weight_kg   DECIMAL(5,2)           NULL,   -- up to 999.99, plenty
  bp_sys      SMALLINT UNSIGNED      NULL,   -- systolic
  bp_dia      SMALLINT UNSIGNED      NULL,   -- diastolic
  bmi         DECIMAL(4,1)           NULL,   -- e.g., 23.4
  recorded_at TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  KEY idx_phh_patient_time (patient_id, recorded_at DESC),
  KEY idx_phh_patient (patient_id),

  CONSTRAINT fk_phh_patient
    FOREIGN KEY (patient_id) REFERENCES patient_users(id)
    ON DELETE CASCADE ON UPDATE CASCADE,

  /* Optional sanity checks (comment out if on < 8.0.16) */
  CONSTRAINT chk_age_range      CHECK (age IS NULL OR (age BETWEEN 0 AND 130)),
  CONSTRAINT chk_height_range   CHECK (height_cm IS NULL OR (height_cm BETWEEN 30 AND 300)),
  CONSTRAINT chk_weight_range   CHECK (weight_kg IS NULL OR (weight_kg BETWEEN 0 AND 500)),
  CONSTRAINT chk_bp_sys_range   CHECK (bp_sys IS NULL OR (bp_sys BETWEEN 50 AND 300)),
  CONSTRAINT chk_bp_dia_range   CHECK (bp_dia IS NULL OR (bp_dia BETWEEN 30 AND 200)),
  CONSTRAINT chk_bmi_range      CHECK (bmi IS NULL OR (bmi BETWEEN 5.0 AND 90.0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE doctor_users
  ADD COLUMN avatar_url     VARCHAR(255) NULL AFTER registration_no,
  ADD COLUMN visiting_hours VARCHAR(120) NULL AFTER avatar_url,
  ADD COLUMN active         TINYINT(1)  NOT NULL DEFAULT 1 AFTER visiting_hours,
  ADD COLUMN rating         DECIMAL(3,2) NOT NULL DEFAULT 0.00 AFTER active,
  ADD COLUMN rating_count   INT NOT NULL DEFAULT 0 AFTER rating;



-- Appointments a doctor has with patients
CREATE TABLE IF NOT EXISTS doctor_appointments (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  doctor_id       BIGINT UNSIGNED NOT NULL,
  patient_user_id BIGINT UNSIGNED NOT NULL,
  scheduled_at    DATETIME NOT NULL,
  status          ENUM('Pending','Accepted','Declined','Completed','Cancelled') NOT NULL DEFAULT 'Pending',
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (doctor_id), INDEX (patient_user_id), INDEX (scheduled_at)
) ENGINE=InnoDB;

-- Reports assigned to the doctor
CREATE TABLE IF NOT EXISTS doctor_reports (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  doctor_id  BIGINT UNSIGNED NOT NULL,
  title      VARCHAR(150) NOT NULL,
  status     ENUM('Pending','Reviewed','Closed') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (doctor_id), INDEX (status)
) ENGINE=InnoDB;

-- Prescriptions created by doctor
CREATE TABLE IF NOT EXISTS doctor_prescriptions (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  doctor_id   BIGINT UNSIGNED NOT NULL,
  patient_user_id BIGINT UNSIGNED NOT NULL,
  diagnosis   VARCHAR(160),
  status      ENUM('Ongoing','Stopped','Completed') NOT NULL DEFAULT 'Ongoing',
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (doctor_id), INDEX (patient_user_id), INDEX (status)
) ENGINE=InnoDB;

-- Emergencies handled by doctor
CREATE TABLE IF NOT EXISTS doctor_emergencies (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  doctor_id   BIGINT UNSIGNED NOT NULL,
  handled_at  DATETIME NOT NULL,
  notes       VARCHAR(255),
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX (doctor_id), INDEX (handled_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS hospital_doctors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  hospital_id INT NOT NULL,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(20),
  email VARCHAR(100),
  active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS hospital_patients (
  id INT AUTO_INCREMENT PRIMARY KEY,
  hospital_id INT NOT NULL,
  name VARCHAR(100) NOT NULL,
  admitted_at DATETIME,
  discharged_at DATETIME,
  ward VARCHAR(50),
  bed_no VARCHAR(20),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS hospital_emergencies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  hospital_id INT NOT NULL,
  patient_name VARCHAR(100),
  reason VARCHAR(255),
  status ENUM('incoming','active','closed') DEFAULT 'incoming',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS hospital_prescriptions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  hospital_id INT NOT NULL,
  patient_name VARCHAR(100),
  drug VARCHAR(255),
  note TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);



-- Ensure both tables use InnoDB
ALTER TABLE hospital_patients ENGINE=InnoDB;
ALTER TABLE patient_users ENGINE=InnoDB;

-- 1) Add patient_user_id + index + FK (nullable for now)
ALTER TABLE hospital_patients
  ADD COLUMN patient_user_id BIGINT UNSIGNED NULL AFTER hospital_id,
  ADD INDEX idx_hp_patient (patient_user_id),
  ADD CONSTRAINT fk_hp_patient
    FOREIGN KEY (patient_user_id) REFERENCES patient_users(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT;

-- (Optional) If you'd like admitted_at to default to NOW() for new rows:
ALTER TABLE hospital_patients
  MODIFY admitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- (Optional) Useful filters
CREATE INDEX idx_hp_hospital_active ON hospital_patients (hospital_id, discharged_at);
CREATE INDEX idx_hp_admitted_at ON hospital_patients (admitted_at);


ALTER TABLE hospital_doctors
  ADD UNIQUE KEY uniq_hospital_email (hospital_id, email);
-- OR, if you prefer phone:
-- ALTER TABLE hospital_doctors ADD UNIQUE KEY uniq_hospital_phone (hospital_id, phone);

-- 1) Link (invite) table
CREATE TABLE IF NOT EXISTS hospital_doctor_links (
  id INT AUTO_INCREMENT PRIMARY KEY,
  hospital_id INT NOT NULL,
  doctor_user_id INT NOT NULL,
  status ENUM('pending','accepted','declined','cancelled') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_hosp_doc (hospital_id, doctor_user_id)
);

-- 2) Notifications (generic)
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_type ENUM('doctor','hospital') NOT NULL,
  user_id INT NOT NULL,
  title VARCHAR(120) NOT NULL,
  body VARCHAR(500) DEFAULT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);


CREATE TABLE IF NOT EXISTS hospital_doctor_invites (
  id INT AUTO_INCREMENT PRIMARY KEY,
  hospital_id INT NOT NULL,
  doctor_user_id INT NOT NULL,
  message VARCHAR(255) NULL,
  status ENUM('pending','accepted','declined') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT NULL
);

CREATE INDEX idx_hdi_hospital ON hospital_doctor_invites(hospital_id);
CREATE INDEX idx_hdi_doctor ON hospital_doctor_invites(doctor_user_id);
CREATE INDEX idx_hdi_status ON hospital_doctor_invites(status);


-- doctor_hospital_invites: who invited whom and whether accepted
CREATE TABLE IF NOT EXISTS doctor_hospital_invites (
  id INT AUTO_INCREMENT PRIMARY KEY,
  hospital_id INT NOT NULL,
  doctor_user_id INT NOT NULL,
  status ENUM('Pending','Accepted','Declined') DEFAULT 'Pending',
  message VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  responded_at TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY uniq_pending (hospital_id, doctor_user_id, status) -- 1 pending per pair
);


```


### 3) Install & Run
```bash
npm install
npm i express cors dotenv bcrypt mysql2 zod jsonwebtoken multer
npm i -D nodemon cross-env

npm run dev           # http://localhost:4000  (Express + Vite single port)
# Production-like:
npm run build
npm run preview       # http://localhost:4000  (serves dist/ + API)
```

---

## 🔧 Scripts (package.json)

```json
{
  "scripts": {
    "dev": "nodemon server/index.js",
    "build": "vite build",
    "preview": "cross-env NODE_ENV=production node server/index.js",
    "lint": "eslint ."
  }
}
```
> On macOS/Linux you can replace `cross-env NODE_ENV=production` with `NODE_ENV=production`.

---

## 🔐 API (Auth & Registration)

All endpoints are served from the **same origin & port (4000)**.

| Method | Endpoint                    | Body (JSON)                                                                 | Notes |
|-------:|-----------------------------|------------------------------------------------------------------------------|------|
| POST   | `/api/patient/register`     | `{ name, phone, email, address, blood_group, password }`                    | Unique `email` & `phone` |
| POST   | `/api/doctor/register`      | `{ name, phone, email, address, degree, specialization, registration_no, password }` | Unique `email`, `phone`, `registration_no` |
| POST   | `/api/hospital/register`    | `{ name, phone, email, address, hospital_type, bed_number, password }`      | `bed_number >= 0` |
| POST   | `/api/pharmacist/register`  | `{ name, phone, email, address, license_no, password }`                     | Unique `email`, `phone`, `license_no` |
| POST   | `/api/auth/login`           | `{ role: 'patient'|'doctor'|'hospital'|'pharmacist', identifier, password }`| `identifier = email OR phone` |
| GET    | `/api/me`                   | —                                                                            | Requires `Authorization: Bearer <JWT>` |

**Response (login success):**
```json
{
  "token": "jwt_token_here",
  "user": { "id": 1, "role": "patient", "name": "John", "email": "x@y.z", "phone": "..." }
}
```

---

## 🧩 Frontend Notes

- Call APIs with **relative URLs** (same origin):
  ```js
  await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role, identifier, password })
  });
  ```
- Store `{ token, user }` in `localStorage` (remember me) or `sessionStorage`.  
- Protect routes by checking token existence/expiry (attach `Authorization: Bearer <token>`).

---

## 🧪 Health Check

- Backend: `GET /api/health` → `{ ok: true }`  
- Browser console quick test:
  ```js
  fetch("/api/health").then(r => r.json())
  ```

---

## 🔒 Security

- Passwords: **bcrypt** hashed  
- Auth: **JWT** via `Authorization: Bearer <token>`  
- Validation: **Zod** on all input  
- Add rate limiting & `helmet` for production

---

## 📄 License & Disclaimer

This project is for **educational purposes**.  
**Disclaimer:** This is **not medical advice**. For diagnosis or treatment, **consult a licensed physician**.
