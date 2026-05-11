import express from "express";
import { getBanglaMedicalSuggestion } from "../rag/rag.service.js";

const router = express.Router();

router.post("/suggestion", async (req, res) => {
  try {
    const { symptoms } = req.body;

    if (!symptoms) {
      return res.status(400).json({
        message: "লক্ষণ লিখুন",
      });
    }

    const result = await getBanglaMedicalSuggestion(symptoms);

    res.json({
      success: true,
      result,
    });
  } catch (error) {
    console.error("AI Error:", error);
    res.status(500).json({
      success: false,
      message: "AI suggestion আনতে সমস্যা হয়েছে",
    });
  }
});

export default router;