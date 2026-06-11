import json

from fastapi import APIRouter
from pydantic import BaseModel

from emergency_rag.emergency_client import client
from emergency_rag.emergency_rag_engine import search_emergency_context
from emergency_rag.emergency_prompts import EMERGENCY_GUIDANCE_PROMPT

router = APIRouter()


class EmergencyGuidanceRequest(BaseModel):
    emergency_type: str
    description: str | None = ""


BANNED_WORDS = [
    "অ্যাসপিরিন",
    "aspirin",
    "প্যারাসিটামল",
    "paracetamol",
    "অ্যান্টিবায়োটিক",
    "antibiotic",
    "ইনজেকশন",
    "injection",
    "ডোজ",
    "dose",
    "অক্সিজেন দিন",
    "oxygen",
    "IV",
    "আইভি",
]

BLOCKED_PHRASES = [
    "জরুরি সাহায্য ডাকুন",
    "অ্যাম্বুলেন্স ডাকুন",
    "EMS",
    "ইএমএস",
    "কল করুন",
    "হাসপাতালে যোগাযোগ করুন",
    "জরুরি চিকিৎসা সেবা ডাকুন",
]


def clean_json(text: str):
    text = (text or "").strip()

    if text.startswith("```json"):
        text = text.replace("```json", "").replace("```", "").strip()

    if text.startswith("```"):
        text = text.replace("```", "").strip()

    return json.loads(text)


def clean_item(text: str) -> str:
    t = str(text or "").strip()

    if not t:
        return ""

    lower = t.lower()

    for word in BANNED_WORDS:
        if word.lower() in lower:
            return ""

    for phrase in BLOCKED_PHRASES:
        if phrase.lower() in lower:
            return ""

    return t


def sanitize_guidance(data: dict) -> dict:
    if not isinstance(data, dict):
        data = {}

    safe = {
        "urgency": data.get("urgency") or "high",
        "title": data.get("title") or "প্রাথমিক করণীয়",
        "summary": data.get("summary") or "হাসপাতালের সহায়তা আসা পর্যন্ত রোগীকে নিরাপদ অবস্থায় রাখুন।",
        "sections": [],
        "avoid": [],
        "warning_signs": [],
        "hospital_needed": bool(data.get("hospital_needed", True)),
        "ambulance_needed": bool(data.get("ambulance_needed", True)),
    }

    sections = data.get("sections", [])

    if not isinstance(sections, list):
        sections = []

    for section in sections:
        if not isinstance(section, dict):
            continue

        heading = str(section.get("heading") or "প্রাথমিক করণীয়").strip()

        items = []
        for item in section.get("items", []):
            cleaned = clean_item(item)
            if cleaned:
                items.append(cleaned)

        if items:
            safe["sections"].append({
                "heading": heading,
                "items": items[:3],
            })

    if not safe["sections"]:
        primary_steps = data.get("primary_steps", [])

        if not isinstance(primary_steps, list):
            primary_steps = []

        fallback_items = []

        for item in primary_steps:
            cleaned = clean_item(item)
            if cleaned:
                fallback_items.append(cleaned)

        if not fallback_items:
            fallback_items = [
                "রোগীকে নিরাপদ ও আরামদায়ক অবস্থায় রাখুন।",
                "শ্বাস-প্রশ্বাস ও জ্ঞান আছে কি না খেয়াল করুন।",
                "হাসপাতালের সহায়তা আসা পর্যন্ত রোগীকে একা রাখবেন না।",
            ]

        safe["sections"] = [
            {
                "heading": "হাসপাতালের সহায়তা আসা পর্যন্ত",
                "items": fallback_items[:3],
            }
        ]

    avoid = data.get("avoid", [])
    if isinstance(avoid, list):
        safe["avoid"] = [
            item
            for item in [clean_item(x) for x in avoid]
            if item
        ][:3]

    if not safe["avoid"]:
        safe["avoid"] = [
            "রোগীকে জোর করে হাঁটাবেন না।",
            "নিজে থেকে কোনো ওষুধ দেবেন না।",
            "রোগীকে একা রেখে যাবেন না।",
        ]

    warning_signs = data.get("warning_signs", [])
    if isinstance(warning_signs, list):
        safe["warning_signs"] = [
            item
            for item in [clean_item(x) for x in warning_signs]
            if item
        ][:4]

    if not safe["warning_signs"]:
        safe["warning_signs"] = [
            "অচেতন হয়ে যাওয়া",
            "শ্বাস বন্ধ বা খুব দুর্বল হয়ে যাওয়া",
            "ব্যথা বা অস্বস্তি দ্রুত বেড়ে যাওয়া",
            "ঠোঁট বা আঙুল নীলচে হয়ে যাওয়া",
        ]

    return safe


@router.post("/emergency-guidance")
async def emergency_guidance(req: EmergencyGuidanceRequest):
    query = f"""
Patient emergency description:
{req.description}

Selected emergency type:
{req.emergency_type}
"""

    context = search_emergency_context(query)

    prompt = EMERGENCY_GUIDANCE_PROMPT.format(
        context=context,
        emergency_type=req.emergency_type,
        description=req.description or "",
    )

    try:
        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt,
        )

        data = clean_json(response.text)

        return sanitize_guidance(data)

    except Exception as e:
        print("Emergency AI Error:", e)

        return sanitize_guidance({
            "urgency": "high",
            "title": "প্রাথমিক করণীয়",
            "summary": "হাসপাতালের সহায়তা আসা পর্যন্ত রোগীকে নিরাপদ অবস্থায় রাখুন।",
            "sections": [
                {
                    "heading": "হাসপাতালের সহায়তা আসা পর্যন্ত",
                    "items": [
                        "রোগীকে নিরাপদ ও আরামদায়ক অবস্থায় রাখুন।",
                        "শ্বাস-প্রশ্বাস ও জ্ঞান আছে কি না খেয়াল করুন।",
                        "রোগীকে একা রাখবেন না।",
                    ],
                }
            ],
            "avoid": [
                "রোগীকে জোর করে হাঁটাবেন না।",
                "নিজে থেকে কোনো ওষুধ দেবেন না।",
                "অপ্রয়োজনীয় নড়াচড়া করাবেন না।",
            ],
            "warning_signs": [
                "অচেতন হয়ে যাওয়া",
                "শ্বাস বন্ধ বা খুব দুর্বল হয়ে যাওয়া",
                "ব্যথা দ্রুত বেড়ে যাওয়া",
                "ঠোঁট বা আঙুল নীলচে হয়ে যাওয়া",
            ],
            "hospital_needed": True,
            "ambulance_needed": True,
        })