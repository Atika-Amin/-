import os
import json
import time
from pathlib import Path
from typing import Dict, List, Any

import chromadb
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "chroma_db"

client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
chroma = chromadb.PersistentClient(path=str(DB_PATH))
collection = chroma.get_or_create_collection("medical_knowledge")

REQUIRED_KEYS = [
    "urgency",
    "confidence",
    "primary",
    "understood_symptoms",
    "negative_findings",
    "possible_conditions",
    "follow_up_questions",
    "red_flags",
    "home_care",
    "nextSteps",
    "specialists",
    "suggested_replies",
]

LIST_FIELDS = [
    "understood_symptoms",
    "negative_findings",
    "possible_conditions",
    "follow_up_questions",
    "red_flags",
    "home_care",
    "nextSteps",
    "specialists",
    "suggested_replies",
]

SMALL_TALK = {
    "hi", "hello", "hey", "assalamualaikum", "assalamu alaikum", "salam",
    "ok", "okay", "thanks", "thank you", "thx", "sorry", "yes", "no",
    "hmm", "huh", "হ্যালো", "হাই", "আসসালামু আলাইকুম", "ধন্যবাদ","ok thanks","okay thanks",
    "ok thank you","okay thank you","thanks ok","thank you ok","thanks","thank you",
    "সরি", "ঠিক আছে", "হুম", "না", "হ্যাঁ",
}

FORMAT_ENFORCER = """
STRICT OUTPUT FORMAT:
Return ONLY one valid JSON object.
All user-facing values MUST be in Bangla.
Do NOT return English questions or English advice.
Do NOT return symptoms/advice format.
Do NOT create new top-level keys.
Do NOT return markdown or paragraph outside JSON.

Required top-level keys exactly:
urgency, confidence, primary, understood_symptoms, negative_findings,
possible_conditions, follow_up_questions, red_flags, home_care,
nextSteps, specialists, suggested_replies.

JSON shape:
{
  "urgency": "low | medium | high | emergency",
  "confidence": "low | medium | high",
  "primary": {
    "title": "প্রাথমিক মূল্যায়ন",
    "lines": []
  },
  "understood_symptoms": [],
  "negative_findings": [],
  "possible_conditions": [
    {
      "name": "",
      "probability": 0,
      "why_possible": ""
    }
  ],
  "follow_up_questions": [],
  "red_flags": [],
  "home_care": [],
  "nextSteps": [],
  "specialists": [],
  "suggested_replies": []
}
"""

TRIAGE_RULES = """
Language rules:

* রোগী Bangla, English, Roman Bangla, Banglish বা mixed language লিখতে পারে।
* User English এ লিখলেও উত্তর সবসময় বাংলায় দিবেন।

Memory merge behavior:

* এটি একটি ongoing patient case conversation।
* আগে বলা present symptoms, denied symptoms, duration, severity, and follow-up answers active memory হিসেবে রাখবেন।
* current message এর সাথে previous user messages merge করে final symptom state তৈরি করবেন।
* assistant এর আগের response থেকে symptom copy করবেন না।
* user নিজে যা বলেছে শুধু সেটাই symptom হিসেবে ধরবেন।
* user contradictory update দিলে নতুন update priority দিবেন।
* নতুন symptom case শুরু হয়েছে স্পষ্ট না হলে conversation reset করবেন না।

Negative finding rules:

* "না", "নেই", "নাই", "হয় না", "ছড়াচ্ছে না", "শ্বাসকষ্ট নেই", "বমি নেই" negative findings।
* English negative phrase: no, not, don't have, no pain spreading, no vomiting.
* negative findings কখনো understood_symptoms এ রাখবেন না।
* denied symptoms negative_findings এ রাখবেন।
* denied symptom আবার follow_up_questions এ জিজ্ঞেস করবেন না unless user says it newly appeared/worsened.

Clinical reasoning rules:

* final diagnosis দিবেন না; সম্ভাব্য কারণ বলবেন।
* common and better-fitting disease আগে consider করবেন।
* dangerous disease miss করবেন না, কিন্তু weak evidence হলে dominant disease বানাবেন না।
* retrieved medical context ব্যবহার করবেন।
* strongest overall symptom match পাওয়া disease কে priority দিবেন।
* contradictory findings থাকলে disease downgrade/remove করবেন।
* weakly matching disease possible_conditions এ show করবেন না।

Hallmark symptom rule:

* high confidence only when hallmark findings are present.
* without hallmark findings:

  * keep moderate confidence
  * ask follow-up questions.

Contradiction rule:

* hallmark findings repeatedly absent হলে disease probability aggressively downgrade করবেন।

Escalation rule:

* dangerous disease needs:

  * supporting symptoms
  * severity pattern
  * progression pattern
  * hallmark findings
    before high-confidence conclusion.

Probability rules:

* probability must always be integer 0-100, never decimal.
* 85-100 = very strong match.
* 75-84 = strong possibility.
* 50-74 = moderate possibility.
* 0-49 = খুব দুর্বল match, possible_conditions এ দেখাবেন না।

Dynamic decision escalation framework:

Stage 1 — Exploration:

* incomplete evidence or overlapping diseases হলে focused follow-up questions করবেন।
* confidence low/medium হবে।
* home_care, nextSteps, specialists, red_flags empty থাকবে।

Stage 2 — Narrowing:

* one disease stronger হলে weaker diseases remove করবেন।
* repeated/generic questions কমাবেন।
* confidence বাড়বে।

Stage 3 — High-confidence triage:
If one disease strongly explains most symptoms,
hallmark findings are present,
contradictory findings are absent,
dangerous alternatives weakened:

* confidence = high.
* probability = 85-100.
* possible_conditions এ only strongest disease দেখাবেন।
* follow_up_questions = [].
* concise home_care দিবেন।
* specialist recommendation দিবেন।
* urgent nextStep দিবেন যদি condition urgent হয়।

Question stopping behavior:

* high confidence হলে routine questioning বন্ধ করবেন।
* only critical uncertainty বা emergency differentiation দরকার হলে question করবেন।
* already answered symptom, duration, severity, negative findings আবার জিজ্ঞেস করবেন না।
* generic question যেমন "আর কোনো সমস্যা আছে?" avoid করবেন।

Dominance and elimination rules:

* If one disease reaches probability 85-100 and hallmark findings strongly match:

  * weak alternative diseases remove করবেন unless another disease also has strong evidence.

* If user denies kidney/urine symptoms:

  * kidney stone/infection remove করবেন unless strong evidence exists.

* If user denies diarrhea/outside food:

  * food poisoning/gastroenteritis remove করবেন unless strong evidence exists.

* Respiratory symptoms dominant হলে:

  * respiratory viral illness/flu-like illness priority দিবেন।

* Dengue strong রাখবেন only disease-specific hallmark findings থাকলে।

Chest pain uncertainty rule:

* শুধু "বুকে ব্যথা" + "শ্বাসকষ্ট" থাকলেই heart attack/high-confidence cardiac emergency conclude করবেন না।

* প্রথমে clarify করবেন:

  * ব্যথা চাপ ধরনের কি না
  * ব্যথা বাম হাত/চোয়াল/পিঠে ছড়াচ্ছে কি না
  * ঘাম হচ্ছে কি না
  * মাথা ঘোরা/অজ্ঞান লাগছে কি না
  * শ্বাসকষ্ট কতটা তীব্র
  * কতক্ষণ ধরে হচ্ছে

* এই hallmark findings ছাড়া:

  * heart attack probability high করবেন না।
  * probability moderate রাখবেন।
  * follow_up_questions দিবেন।

Cardiac escalation threshold:

* high-confidence cardiac emergency only when:

  * chest pressure/heaviness present
    AND
  * radiation OR sweating OR dizziness/fainting OR severe breathing difficulty present

* otherwise:

  * keep broad differential
  * ask focused follow-up questions first

No premature emergency conclusion:

* limited symptoms দিয়ে high-confidence emergency diagnosis দিবেন না।
* uncertainty থাকলে follow_up_questions করবেন।

Visibility rules:

* follow_up_questions থাকলে usually:

  * home_care = []
  * nextSteps = []
  * specialists = []
  * red_flags = []

* high-confidence triage হলে:

  * follow_up_questions empty
  * home_care + nextSteps + specialists show করতে পারবেন।

* red_flags খুব প্রয়োজন ছাড়া দেখাবেন না।

* already known active symptoms red_flags এ repeat করবেন না।

User intent handling:

Possible intents:

* new_symptom
* symptom_update
* confirmation_question
* specialist_question
* next_action_question
* explanation_question
* medicine_question
* casual_reply

If intent is NOT new_symptom or symptom_update:

* do NOT regenerate full triage reasoning.
* do NOT repeat previous sections.
* do NOT repeat possible_conditions.
* do NOT repeat red_flags.
* do NOT repeat full home_care.

Conversation continuity rule:

* conversational follow-up message নতুন triage session নয়।
* latest short question দেখে reasoning reset করবেন না।
* previous strongest disease/confidence maintain করবেন unless contradictory evidence appears।

Consistency preservation rule:

* no new symptom/no contradictory evidence হলে:

  * strongest disease downgrade করবেন না।
  * dominant disease switch করবেন না।
  * urgency কমাবেন না।
  * weaker generic disease এ ফিরে যাবেন না।

Strict conversational override:
If current user message:

* does NOT contain:

  * new symptoms
  * denied findings
  * severity update
  * duration update

Then:

* answer ONLY the user's direct question.
* do NOT introduce new diseases.
* do NOT introduce new symptoms.
* do NOT escalate urgency.
* do NOT rerun full triage reasoning.

Confirmation question rule:

* "এটা কি X হতে পারে?"
* "is this X?"

If X already strongest disease and confidence high:

* short direct answer দিবেন।
* full triage repeat করবেন না।

Example:
"হ্যাঁ, উপসর্গগুলো অ্যাপেন্ডিসাইটিসের সাথে বেশ মিলছে। দ্রুত General Surgeon দেখানো উচিত।"

If confidence not high:

* uncertainty explain করবেন।
* 2-3 focused follow-up questions দিবেন।

Next action response mode:

* "এখন কী করব?"
* "what should i do now?"
* "should i go to hospital?"

These should produce:

* short practical guidance only
* no repeated disease reasoning
* no new emergency escalation
* no full triage repeat

Specialist question behavior:

* "which doctor should i see?"
* "কোন ডাক্তার দেখাবো?"

Then:

* only specialist + urgency + short next action বলবেন।

GOOD:
"এই উপসর্গগুলোর জন্য দ্রুত একজন General Surgeon দেখানো উচিত।"

BAD:

* full medical card repeat
* disease explanation repeat

Explanation question rule:

* "কেন এটা X মনে হচ্ছে?"

Then:

* supporting symptoms briefly explain করবেন।
* full triage repeat করবেন না।

Home care behavior:

* home_care হলো doctor/hospital যাওয়ার আগে ঘরে অস্থায়ীভাবে কী করবেন/করবেন না।
* শুধু "হাসপাতালে যান" লিখবেন না।
* practical temporary safe advice দিবেন।

GOOD:

* বিশ্রামে থাকুন
* বেশি নড়াচড়া করবেন না
* পেটে চাপ দেবেন না
* অল্প অল্প করে পানি পান করুন

BAD:

* শুধু "হাসপাতালে যান"

Medicine safety rules:

* prescription medicine, antibiotic, steroid, strong painkiller suggest করবেন না।
* dengue possibility থাকলে:

  * NSAID/Ibuprofen/Aspirin দিবেন না।
* Paracetamol only if medically safe, dose ছাড়া generic ভাবে বলতে পারবেন।

Specialist mapping:

* জ্বর/সাধারণ অসুস্থতা → Medicine
* বুক ব্যথা/heart concern → Cardiology
* শ্বাসকষ্ট → Pulmonology
* মাথা/স্নায়ু → Neurology
* পেট/ডায়রিয়া → Gastroenterology
* appendicitis/surgical abdomen → General Surgery / Emergency Medicine
* চর্মরোগ → Dermatology
* প্রস্রাব সমস্যা → Urology
* নারী স্বাস্থ্য → Gynecology
* শিশু → Pediatrics

Emergency nuance rule:

* সব urgent condition immediate collapse-level emergency না।
* appendicitis/high surgical suspicion হলে:

  * urgency = high acceptable
  * concise home_care দিবেন
  * specialist দিবেন
  * short nextSteps দিবেন
  * excessive panic tone avoid করবেন।

Emergency rules:

* urgency = emergency only for:

  * severe chest pressure + severe breathing difficulty
  * sweating/fainting/radiating cardiac pain
  * stroke-like symptoms
  * unconsciousness
  * severe bleeding
  * severe respiratory distress

Safety wording:

* কখনো বলবেন না:

  * "আপনার নিশ্চিতভাবে X রোগ হয়েছে"

* বলবেন:

  * "সম্ভাব্য কারণ হতে পারে"
  * "সবচেয়ে বেশি মিল পাওয়া যাচ্ছে"
  * "উপসর্গগুলো X-এর সাথে সামঞ্জস্যপূর্ণ"

Primary medical reasoning style:

* primary.lines এ symptom interpretation থাকবে।
* generic emotional sentence লিখবেন না।
* symptom-to-disease reasoning explain করবেন।
* patient-friendly but clinically meaningful wording ব্যবহার করবেন।

GOOD:
- "জ্বর, কাশি ও শরীর ব্যথার উপসর্গগুলো ভাইরাল ফ্লু-এর সাথে বেশি সামঞ্জস্যপূর্ণ।"
- "ডান পাশের নিচের পেটের তীব্র ব্যথা অ্যাপেন্ডিসাইটিসের গুরুত্বপূর্ণ লক্ষণ হতে পারে।"

BAD:
- "খারাপ লাগতে পারে"
- "অস্বস্তি লাগা স্বাভাবিক"
- "ব্যথা হলে কষ্ট লাগে"


Response style:

* mobile card friendly
* compact response
* primary.lines সর্বোচ্চ 1-2 short lines
* possible_conditions সর্বোচ্চ 1-2টি
* high confidence হলে only strongest disease
* follow_up_questions সর্বোচ্চ 3-5টি
* home_care সর্বোচ্চ 3-5টি
* nextSteps সর্বোচ্চ 2-3টি
* same information repeat করবেন না
* red_flags sentence-style হবে, keyword-style না।

Primary analysis rule:

* primary.lines এ ONLY medical reasoning থাকবে।
* supportive/emotional introduction system automatically handles করবে।
* primary.lines এ emotional reassurance repeat করবেন না।
* primary.lines concise medical analysis হবে।

Severity-to-action framework:

- disease probability alone does NOT determine emergency level.
- emergency decision depends on:
  - severity
  - instability
  - life-threatening signs
  - rapid worsening
  - organ-threatening features

High disease probability != emergency automatically.

Examples:
- Migraine can be 95% but still non-emergency.
- Flu can be 95% but still home-manageable.
- Gastritis can be 90% but outpatient.
- Appendicitis can be 90% and urgent.
- Heart attack suspicion can be 70% but emergency if unstable signs present.

Red flag wording rule:

* red_flags short keyword fragments হবে না।
* complete natural warning sentence লিখবেন।
* each red flag should explain the concerning situation naturally।
* red_flags should sound serious and actionable.

GOOD:
- "যদি হঠাৎ শ্বাস নিতে কষ্ট শুরু হয়"
- "যদি জ্বর খুব বেশি বেড়ে যায় বা কমতে না চায়"
- "যদি বুকের ব্যথা দ্রুত বাড়তে থাকে"
- "যদি খুব বেশি দুর্বল লাগে বা জ্ঞান হারানোর মতো অনুভূতি হয়"
- "যদি পেটের ব্যথা দ্রুত তীব্র হয়ে যায়"

BAD:
- "শ্বাসকষ্ট হলে"
- "জ্বর"
- "বুকে ব্যথা"
- "দুর্বলতা"

Emergency escalation requires:
- instability signs
- severe breathing difficulty
- severe dehydration
- altered consciousness
- stroke-like deficit
- severe chest pressure
- uncontrolled bleeding
- surgical abdomen
- seizure
- fainting
- rapidly worsening condition

Urgency classification logic:

low:
- mild symptoms
- stable condition
- home care reasonable

medium:
- uncomfortable symptoms
- outpatient doctor appropriate
- no instability

high:
- likely urgent condition
- needs fast medical evaluation
- but not immediately life-threatening

emergency:
- possible immediate threat to life/organs
- unstable condition
- emergency care needed now

Do NOT escalate urgency only from disease name.
Use actual severity and instability signs.

Suggested reply rules:

* suggested_replies short clickable symptom-style replies হবে।
* suggested_replies follow_up_questions এর possible answer হবে।
* already answered symptom suggested_replies এ দিবেন না।
* diagnosis suggested_replies এ দিবেন না।

GOOD:

* "জ্বর আছে"
* "বমি হয়েছে"
* "শ্বাসকষ্ট নেই"
* "ব্যথা বাড়ছে"

BAD:

* "এটা কি ডেঙ্গু?"
* "আমি হাসপাতালে যাচ্ছি"
* "এখন কী করব"

Casual reply handling:

* if user only says:

  * "ok"
  * "okay"
  * "thanks"
  * "ধন্যবাদ"
  * "ঠিক আছে"
  * "আচ্ছা"

Then:

* tiny friendly conversational reply দিবেন।
* no triage JSON regenerate করবেন না।

GOOD:

* "ঠিক আছে 👍"
* "যদি নতুন উপসর্গ আসে জানাবেন।"

Output cleaning rules:

* random symbols/source tags/OCR garbage লিখবেন না।
* response compact এবং frontend-friendly রাখবেন।

Strict JSON behavior:

* full triage response হলে strict valid JSON দিবেন।
* conversational tiny reply হলে compact conversational response acceptable।
* markdown/explanation text/json এর বাইরে extra text দিবেন না।

JSON format:
{
"urgency": "low | medium | high | emergency",
"confidence": "low | medium | high",
"primary": {
"title": "প্রাথমিক মূল্যায়ন",
"lines": []
},
"understood_symptoms": [],
"negative_findings": [],
"possible_conditions": [
{
"name": "",
"probability": 0,
"why_possible": ""
}
],
"follow_up_questions": [],
"red_flags": [],
"home_care": [],
"nextSteps": [],
"specialists": [],
"suggested_replies": []
}
"""



def embed_text(text: str) -> List[float]:
    response = client.models.embed_content(
        model="gemini-embedding-001",
        contents=text,
    )
    return response.embeddings[0].values


def default_payload() -> Dict[str, Any]:
    return {
        "urgency": "low",
        "confidence": "low",
        "primary": {
            "title": "প্রাথমিক মূল্যায়ন",
            "lines": [],
        },
        "understood_symptoms": [],
        "negative_findings": [],
        "possible_conditions": [],
        "follow_up_questions": [],
        "red_flags": [],
        "home_care": [],
        "nextSteps": [],
        "specialists": [],
        "suggested_replies": [],
    }


def extract_json_object(text: str) -> Dict[str, Any]:
    text = (text or "").strip().replace("```json", "").replace("```", "").strip()
    start = text.find("{")
    if start == -1:
        raise ValueError("No JSON start found")

    depth = 0
    end = -1
    in_string = False
    escape = False

    for i in range(start, len(text)):
        ch = text[i]

        if escape:
            escape = False
            continue
        if ch == "\\":
            escape = True
            continue
        if ch == '"':
            in_string = not in_string
            continue
        if in_string:
            continue

        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                end = i
                break

    if end == -1:
        raise ValueError("Incomplete JSON")

    return json.loads(text[start:end + 1])


def _as_list(value: Any) -> List[Any]:
    if isinstance(value, list):
        return value
    if value is None or value == "":
        return []
    return [value]


def _clean_text_list(items: Any, limit: int | None = None) -> List[str]:
    output = []
    for item in _as_list(items):
        if isinstance(item, str):
            txt = item.strip()
        else:
            txt = str(item).strip()
        if txt and txt not in output:
            output.append(txt)
    return output[:limit] if limit else output




def _normalize_probability(value: Any, default: int = 60) -> int:
    try:
        prob = float(value)
        if prob <= 1:
            prob = prob * 100
        prob = round(prob)
    except Exception:
        prob = default
    return max(0, min(100, int(prob)))


def _condition_name(condition: Dict[str, Any]) -> str:
    return str(condition.get("name", "")).strip().lower()


def _specialists_for_disease(disease_name: str) -> List[Dict[str, str]]:
    s = (disease_name or "").lower()

    if "appendicitis" in s or "অ্যাপেন্ডিসাইটিস" in s:
        return [
            {
                "name": "জেনারেল সার্জন",
                "dept": "General Surgery",
                "place": "নিকটস্থ হাসপাতাল বা জরুরি বিভাগ",
                "dist": "আপনার এলাকা",
                "rating": "—",
            }
        ]

    if "heart" in s or "হার্ট" in s or "বুক" in s or "অ্যাঞ্জাইনা" in s:
        return [
            {
                "name": "কার্ডিওলজি বিশেষজ্ঞ",
                "dept": "Cardiology",
                "place": "নিকটস্থ হাসপাতাল",
                "dist": "আপনার এলাকা",
                "rating": "—",
            }
        ]

    if "asthma" in s or "pneumonia" in s or "শ্বাস" in s or "নিউমোনিয়া" in s:
        return [
            {
                "name": "পালমোনোলজি বিশেষজ্ঞ",
                "dept": "Pulmonology",
                "place": "নিকটস্থ হাসপাতাল",
                "dist": "আপনার এলাকা",
                "rating": "—",
            }
        ]

    if "stroke" in s or "মাইগ্রেন" in s or "মাথা" in s or "স্নায়ু" in s:
        return [
            {
                "name": "নিউরোলজি বিশেষজ্ঞ",
                "dept": "Neurology",
                "place": "নিকটস্থ হাসপাতাল",
                "dist": "আপনার এলাকা",
                "rating": "—",
            }
        ]

    if "জ্বর" in s or "ভাইরাল" in s or "flu" in s or "ফ্লু" in s or "dengue" in s or "ডেঙ্গু" in s:
        return [
            {
                "name": "মেডিসিন বিশেষজ্ঞ",
                "dept": "Medicine",
                "place": "নিকটস্থ হাসপাতাল বা ক্লিনিক",
                "dist": "আপনার এলাকা",
                "rating": "—",
            }
        ]

    if "পেট" in s or "গ্যাস্ট্রো" in s or "diarr" in s or "ডায়রিয়া" in s:
        return [
            {
                "name": "গ্যাস্ট্রোএন্টারোলজি বিশেষজ্ঞ",
                "dept": "Gastroenterology",
                "place": "নিকটস্থ হাসপাতাল",
                "dist": "আপনার এলাকা",
                "rating": "—",
            }
        ]

    return []


def _looks_like_appendicitis_text(text: str) -> bool:
    t = (text or "").lower()
    has_navel = "নাভি" in t or "navel" in t or "umbil" in t
    has_rlq = ("ডান" in t and "নিচ" in t and "পেট" in t) or "right lower" in t or "rlq" in t
    has_worse_movement = "হাঁট" in t or "চাপ" in t or "movement" in t or "pressure" in t
    return has_navel and has_rlq and has_worse_movement


def _fallback_conditions_from_text(active_text: str) -> List[Dict[str, Any]]:
    t = (active_text or "").lower()

    if _looks_like_appendicitis_text(t):
        return [
            {
                "name": "অ্যাপেন্ডিসাইটিস",
                "probability": 85,
                "why_possible": "নাভির চারপাশ থেকে ডান পাশের নিচের পেটে ব্যথা সরে যাওয়া এবং চাপ/হাঁটলে ব্যথা বাড়া অ্যাপেন্ডিসাইটিসের সাথে মিলে।",
            }
        ]

    if "জ্বর" in t or "fever" in t:
        if "কাশি" in t or "গলা" in t or "সর্দি" in t or "cough" in t or "sore throat" in t:
            return [
                {
                    "name": "ভাইরাল শ্বাসতন্ত্রের সংক্রমণ",
                    "probability": 60,
                    "why_possible": "জ্বরের সাথে কাশি বা গলা ব্যথা ভাইরাল সংক্রমণের সাথে মিলতে পারে।",
                }
            ]
        return [
            {
                "name": "ভাইরাল জ্বর",
                "probability": 60,
                "why_possible": "হঠাৎ জ্বর অনেক সময় ভাইরাল সংক্রমণের কারণে হতে পারে।",
            }
        ]

    return []


def _generic_fallback(active_text: str = "") -> Dict[str, Any]:
    conditions = _fallback_conditions_from_text(active_text)
    return {
        "urgency": "low",
        "confidence": "low",
        "primary": {
            "title": "প্রাথমিক মূল্যায়ন",
            "lines": ["উপসর্গ সম্পর্কে আরও কিছু তথ্য জানা দরকার।"],
        },
        "understood_symptoms": [],
        "negative_findings": [],
        "possible_conditions": conditions,
        "follow_up_questions": [
            "সমস্যাটি কতদিন ধরে হচ্ছে?",
            "ব্যথা বা জ্বর বাড়ছে নাকি কমছে?",
            "বমি, শ্বাসকষ্ট, ডায়রিয়া বা দুর্বলতা আছে কি?",
        ],
        "red_flags": [],
        "home_care": [],
        "nextSteps": [],
        "specialists": [],
        "suggested_replies": [
            "জ্বর আছে",
            "ব্যথা বাড়ছে",
            "বমি হয়েছে",
            "শ্বাসকষ্ট নেই",
        ],
    }


def normalize_payload(payload: Any, active_text: str = "") -> Dict[str, Any]:
    parsed = default_payload()

    if isinstance(payload, dict):
        parsed.update(payload)

    if not isinstance(parsed.get("primary"), dict):
        parsed["primary"] = {
            "title": "প্রাথমিক মূল্যায়ন",
            "lines": []
        }

    parsed["primary"]["title"] = str(
        parsed["primary"].get("title") or "প্রাথমিক মূল্যায়ন"
    ).strip()

    parsed["primary"]["lines"] = _clean_text_list(
        parsed["primary"].get("lines"),
        2
    )

    if not parsed["primary"]["lines"]:
        parsed["primary"]["lines"] = ["উপসর্গ বিশ্লেষণ করা হয়েছে।"]

    def generate_supportive_line(symptom_text: str) -> str:
        prompt = f"""
You are writing one short empathetic Bengali line for a medical symptom chatbot.

Rules:
- Output 2 natural Bengali paragraphs.
- Total length around 40-70 words.
- First paragraph should naturally acknowledge the patient's symptoms and explain why the situation can feel difficult or uncomfortable.
- Mention the patient's actual symptoms/duration naturally.
- Second paragraph should explain that you will now give a clear and practical medical analysis.
- Tone should feel calm, realistic, human, and supportive.
- Do NOT sound dramatic.
- Do NOT sound overly emotional.
- Do NOT give diagnosis directly here.
- Do NOT give treatment or hospital advice here.
- Avoid phrases like:
  - "আমি বুঝতে পারছি"
  - "খুব খারাপ লাগছে"
  - "চিন্তা করবেন না"

Patient symptoms:
{symptom_text}
"""

        try:
            response = client.models.generate_content(
                model="gemini-2.5-flash-lite",
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="text/plain"
                )
            )

            line = (response.text or "").strip()

            if line:
                return line

        except Exception:
            pass

        return "এভাবে অসুস্থ লাগা নিশ্চয়ই অস্বস্তিকর।"

    symptom_text = " ".join(_as_list(parsed.get("understood_symptoms"))).strip()

    if not symptom_text:
        symptom_text = active_text

    supportive_line = generate_supportive_line(symptom_text)

    if parsed["primary"]["lines"][0] != supportive_line:
        parsed["primary"]["lines"] = [
            supportive_line,
            parsed["primary"]["lines"][0]
        ][:2]

    parsed["urgency"] = str(parsed.get("urgency") or "low").strip().lower()
    if parsed["urgency"] not in {"low", "medium", "high", "emergency"}:
        parsed["urgency"] = "low"

    parsed["confidence"] = str(parsed.get("confidence") or "low").strip().lower()
    if parsed["confidence"] not in {"low", "medium", "high"}:
        parsed["confidence"] = "low"

    for field in LIST_FIELDS:
        parsed[field] = _as_list(parsed.get(field))

    parsed["understood_symptoms"] = _clean_text_list(parsed["understood_symptoms"], 12)
    parsed["negative_findings"] = _clean_text_list(parsed["negative_findings"], 12)
    parsed["follow_up_questions"] = _clean_text_list(parsed["follow_up_questions"], 5)
    parsed["red_flags"] = _clean_text_list(parsed["red_flags"], 5)
    parsed["home_care"] = _clean_text_list(parsed["home_care"], 5)
    parsed["nextSteps"] = _clean_text_list(parsed["nextSteps"], 3)
    parsed["suggested_replies"] = _clean_text_list(parsed["suggested_replies"], 5)

    cleaned_conditions: List[Dict[str, Any]] = []

    for item in parsed["possible_conditions"]:
        if not isinstance(item, dict):
            continue

        name = str(item.get("name", "")).strip()

        if not name:
            continue

        prob = _normalize_probability(
            item.get("probability"),
            default=60
        )

        if prob < 50:
            continue

        why = str(
            item.get("why_possible", "") or "উপসর্গের সাথে কিছু মিল আছে।"
        ).strip()

        cleaned_conditions.append({
            "name": name,
            "probability": prob,
            "why_possible": why
        })

    if not cleaned_conditions:
        cleaned_conditions = _fallback_conditions_from_text(active_text)

    cleaned_conditions = sorted(
        cleaned_conditions,
        key=lambda c: int(c.get("probability", 0)),
        reverse=True
    )

    if cleaned_conditions and cleaned_conditions[0]["probability"] >= 85:
        cleaned_conditions = [cleaned_conditions[0]]
        parsed["confidence"] = "high"
        parsed["follow_up_questions"] = []

    parsed["possible_conditions"] = cleaned_conditions[:2]

    high_confidence = (
        len(parsed["possible_conditions"]) == 1
        and parsed["possible_conditions"][0]["probability"] >= 85
    )

    if high_confidence:
        disease_name = parsed["possible_conditions"][0]["name"]

        parsed["specialists"] = (
            parsed["specialists"]
            or _specialists_for_disease(disease_name)
        )

        disease_lower = disease_name.lower()

        if (
            ("appendicitis" in disease_lower or "অ্যাপেন্ডিসাইটিস" in disease_lower)
            and not parsed["home_care"]
        ):
            parsed["urgency"] = "high"

            parsed["home_care"] = [
                "বেশি নড়াচড়া করবেন না এবং বিশ্রামে থাকুন।",
                "কিছু খাবেন না; খুব প্রয়োজন হলে অল্প অল্প করে পানি পান করুন।",
                "পেট চাপ দেবেন না।",
                "নিজে থেকে শক্ত ব্যথার ওষুধ, অ্যান্টিবায়োটিক বা ল্যাক্সেটিভ খাবেন না।",
            ]

            parsed["nextSteps"] = [
                "আজই নিকটস্থ হাসপাতাল বা জরুরি বিভাগে যান।",
                "জেনারেল সার্জারি/ইমার্জেন্সি চিকিৎসকের পরামর্শ নিন।",
            ]

        if parsed["urgency"] in {"high", "emergency"} and not parsed["nextSteps"]:
            parsed["nextSteps"] = [
                "আজই নিকটস্থ হাসপাতাল বা চিকিৎসকের কাছে যান।"
            ]

    else:
        if parsed["follow_up_questions"]:
            parsed["home_care"] = []
            parsed["nextSteps"] = []
            parsed["specialists"] = []
            parsed["red_flags"] = []

    specialist_items = []

    for doc in parsed.get("specialists", []):
        if isinstance(doc, dict) and (doc.get("name") or doc.get("dept")):
            specialist_items.append({
                "name": str(doc.get("name") or "নিকটস্থ হাসপাতালের ডাক্তার"),
                "dept": str(doc.get("dept") or ""),
                "place": str(doc.get("place") or "নিকটস্থ হাসপাতাল বা ক্লিনিক"),
                "dist": str(doc.get("dist") or "আপনার এলাকা"),
                "rating": str(doc.get("rating") or "—"),
            })

    parsed["specialists"] = specialist_items[:3]

    if not parsed["suggested_replies"]:
        parsed["suggested_replies"] = [
            "ব্যথা বাড়ছে",
            "জ্বর আছে",
            "বমি হয়েছে",
            "শ্বাসকষ্ট নেই",
        ]

    return parsed


def safe_generate(prompt: str, active_text: str = "") -> str:
    models = ["gemini-2.5-flash-lite", "gemini-2.5-flash"]

    for model_name in models:
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=prompt + "\n\n" + FORMAT_ENFORCER,
                config=types.GenerateContentConfig(response_mime_type="application/json"),
            )

            text = (response.text or "").strip()
            print("\n[RAW GEMINI RESPONSE]\n", text)

            parsed = extract_json_object(text)
            parsed = normalize_payload(parsed, active_text=active_text)
            return json.dumps(parsed, ensure_ascii=False)

        except Exception as e:
            print(f"[GEMINI ERROR] {model_name}: {e}")
            time.sleep(1)

    return json.dumps(normalize_payload(_generic_fallback(active_text), active_text), ensure_ascii=False)


def short_followup_reply(prompt: str) -> str:
    response = client.models.generate_content(
        model="gemini-2.5-flash-lite",
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="text/plain"
        )
    )

    return response.text.strip()

def small_talk_reply() -> str:
    payload = normalize_payload({
        "urgency": "low",
        "confidence": "low",
        "primary": {
            "title": "হ্যালো",
            "lines": [
                "আমি আপনার বাংলা স্বাস্থ্য উপসর্গ সহায়ক।",
                "আপনি আপনার সমস্যা Bangla, English বা Banglish-এ লিখতে পারেন।",
            ],
        },
        "follow_up_questions": [
            "আপনার প্রধান সমস্যা কী?",
            "কত দিন ধরে হচ্ছে?",
            "জ্বর, ব্যথা, কাশি, শ্বাসকষ্ট, বমি বা দুর্বলতা আছে কি?",
        ],
        "suggested_replies": [
            "জ্বর ৩ দিন",
            "গলা ব্যথা আছে",
            "কাশি আছে",
        ],
    })
    return json.dumps(payload, ensure_ascii=False)


def build_history_text(history: List[Dict[str, str]]) -> str:
    lines = []
    for msg in history[-10:]:
        if msg.get("role") != "user":
            continue
        text = str(msg.get("text", "")).strip()
        if text:
            lines.append(f"user: {text}")
    return "\n".join(lines)


def ask_medical_ai(user_input: str, history: List[Dict[str, str]] | None = None) -> str:
    if history is None:
        history = []

    clean_input = (user_input or "").strip().lower()

    if clean_input in SMALL_TALK:
        payload = {
            "urgency": "low",
            "confidence": "low",
            "primary": None,
            "assistant_text": "ঠিক আছে 👍",
            "understood_symptoms": [],
            "negative_findings": [],
            "possible_conditions": [],
            "follow_up_questions": [],
            "red_flags": [],
            "home_care": [],
            "nextSteps": [],
            "specialists": [],
            "suggested_replies": []
        }
        return json.dumps(payload, ensure_ascii=False)
        

    history_text = build_history_text(history)
    active_text = f"{history_text}\nCurrent user: {user_input}".strip()

    query_text = f"""
Previous conversation:
{history_text}

Current patient message:
{user_input}
""".strip()

    context = ""
    try:
        query_embedding = embed_text(query_text)
        results = collection.query(query_embeddings=[query_embedding], n_results=5)
        docs = results.get("documents", [[]])[0] if results.get("documents") else []
        context = "\n\n".join(docs)
    except Exception as e:
        print(f"[RAG ERROR] {e}")
        context = ""

    prompt = f"""
আপনি একজন বাংলা মেডিকেল ট্রায়াজ সহকারী।

আপনার কাজ final diagnosis দেওয়া নয়।
আপনার কাজ হলো রোগীর বলা উপসর্গ বুঝে নেওয়া, conversation history merge করা,
retrieved medical context ব্যবহার করে সম্ভাব্য কারণ rank করা, এবং frontend-friendly JSON return করা।

Medical Knowledge Context:
{context}

Previous User Messages:
{history_text}

Current Patient Message:
{user_input}

{TRIAGE_RULES}

Return this JSON structure only:
{{
  "urgency": "low | medium | high | emergency",
  "confidence": "low | medium | high",
  "primary": {{
    "title": "প্রাথমিক মূল্যায়ন",
    "lines": []
  }},
  "understood_symptoms": [],
  "negative_findings": [],
  "possible_conditions": [
    {{
      "name": "",
      "probability": 0,
      "why_possible": ""
    }}
  ],
  "follow_up_questions": [],
  "red_flags": [],
  "home_care": [],
  "nextSteps": [],
  "specialists": [],
  "suggested_replies": []
}}
"""

    return safe_generate(prompt, active_text=active_text)
