import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
});

export async function getBanglaMedicalSuggestion(symptoms) {
    const prompt = `
আপনি একজন বাংলা মেডিকেল ট্রায়াজ সহকারী।

রোগীর লক্ষণ:
${symptoms}

নিয়ম:
- আপনি ডাক্তার নন।
- চূড়ান্ত রোগ নির্ণয় করবেন না।
- বাংলায় সহজ ভাষায় উত্তর দেবেন।
- সম্ভাব্য কারণ বলবেন।
- জরুরি সতর্ক লক্ষণ বলবেন।
- কোন ধরনের ডাক্তার দেখানো উচিত বলবেন।
- বিপদজনক লক্ষণ থাকলে emergency যেতে বলবেন।

উত্তর JSON ফরম্যাটে দিন:
{
  "জরুরিতা": "",
  "সম্ভাব্য_কারণ": [],
  "প্রস্তাবিত_ডাক্তার": "",
  "সতর্ক_লক্ষণ": [],
  "পরবর্তী_পদক্ষেপ": "",
  "ডিসক্লেইমার": ""
}
`;

    const response = await ai.models.generateContent({
        model: "gemini-3-flash",
        contents: prompt,
    });

    return response.text;
}