import { z } from "zod";

// Common
export const loginSchema = z.object({
  role: z.enum(["patient","doctor","hospital","pharmacist"]),
  identifier: z.string().min(3),        // email or phone
  password: z.string().min(6)
});

// Per-role payloads (mirror your placeholders)
export const patientReg = z.object({
  name: z.string().min(2),
  phone: z.string().min(6).regex(/^[0-9+\-()\s]+$/, "Invalid phone"),
  email: z.string().email(),
  address: z.string().min(2),
  blood_group: z.enum(["A+","A-","B+","B-","AB+","AB-","O+","O-"]),
  // 👇 new, all optional (safe for existing clients/rows)
  gender: z.enum(["male","female","other"]).optional(),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date (YYYY-MM-DD)").optional(),
  nid: z.string().regex(/^[0-9]{8,25}$/, "Invalid NID (8–25 digits)").optional(),

  password: z.string().min(6),
  confirm_password: z.string().min(6)
}).refine(d=>d.password===d.confirm_password,{path:["confirm_password"],message:"Passwords do not match"});


export const doctorReg = z.object({
  name: z.string().min(2),
  phone: z.string().min(6).regex(/^[0-9+\-()\s]+$/, "Invalid phone"),
  email: z.string().email(),
  address: z.string().min(2),
  degree: z.string().min(2),
  specialization: z.string().min(2),
  registration_no: z.string().min(2),
  blood_group: z.enum(["A+","A-","B+","B-","AB+","AB-","O+","O-"]).optional(),
  password: z.string().min(6),
  confirm_password: z.string().min(6)
}).refine(d=>d.password===d.confirm_password,{path:["confirm_password"],message:"Passwords do not match"});


export const hospitalReg = z.object({
  name: z.string().min(2),
  phone: z.string().min(6).regex(/^[0-9+\-()\s]+$/, "Invalid phone"),
  email: z.string().email(),
  address: z.string().min(2),
  hospital_type: z.enum(["Private","Govt","Clinic"]),
  registration_no: z.string().min(2).optional(),
  password: z.string().min(6),
  confirm_password: z.string().min(6),
}).refine(d => d.password === d.confirm_password, {
  path: ["confirm_password"],
  message: "Passwords do not match",
});



export const pharmacistReg = z.object({
  name: z.string().min(2),
  phone: z.string().min(6),
  email: z.string().email(),
  address: z.string().min(2),
  license_no: z.string().min(2),
  incharge_name: z.string().min(2).optional(), // optional UI field
  password: z.string().min(6),
  confirm_password: z.string().min(6)
}).refine(d => d.password === d.confirm_password, {
  path: ["confirm_password"],
  message: "Passwords do not match"
});

export const healthSnapshot = z.object({
  age: z.number().int().min(0).max(150).nullable().optional(),
  height_cm: z.number().min(0).max(300).nullable().optional(),
  weight_kg: z.number().min(0).max(700).nullable().optional(),
  bp_sys: z.number().int().min(0).max(300).nullable().optional(),
  bp_dia: z.number().int().min(0).max(200).nullable().optional(),
}).refine(
  (vals) => Object.values(vals).some((v) => v !== null && v !== undefined),
  { message: "At least one field is required" }
);

export const bimaUpsert = z.object({
  provider: z.string().min(1),
  policy_no: z.string().min(1),
  status: z.enum(["Active", "Pending", "Expired"]),
  valid_till: z.string().date().nullable().optional().or(z.literal("")),
});
