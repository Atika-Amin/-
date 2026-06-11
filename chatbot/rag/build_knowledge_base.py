import os
import json
import time
from pathlib import Path

from dotenv import load_dotenv
from google import genai

load_dotenv()
print(os.getenv("GEMINI_API_KEY")[:20])

BASE_DIR = Path(__file__).resolve().parent

INPUT_DIR = BASE_DIR / "structured_docs"
OUTPUT_DIR = BASE_DIR / "knowledge_base"

OUTPUT_DIR.mkdir(exist_ok=True)

client = genai.Client(
    api_key=os.getenv("GEMINI_API_KEY")
)


def safe_json_parse(text: str):
    text = text.strip()

    if text.startswith("```json"):
        text = text.replace("```json", "").replace("```", "").strip()

    if text.startswith("```"):
        text = text.replace("```", "").strip()

    return json.loads(text)


def extract_medical_knowledge(topic_name: str, source_text: str):
    prompt = f"""
You are extracting structured medical knowledge from textbook text.

VERY IMPORTANT RULES:
- Use ONLY the provided source text.
- Do NOT invent diseases, symptoms, red flags, treatments, or specialists.
- If source text does not clearly mention something, use empty list [].
- Output ONLY valid JSON.
- No markdown.
- No explanation outside JSON.
- Extract multiple diseases if the text contains multiple diseases.
- Keep names medically clear.

TOPIC FILE:
{topic_name}

SOURCE TEXT:
{source_text}

Return JSON in this exact format:

{{
  "topic": "{topic_name}",
  "diseases": [
    {{
      "disease_name": "",
      "common_symptoms": [],
      "related_symptoms_to_ask": [],
      "red_flags": [],
      "emergency_signs": [],
      "possible_complications": [],
      "home_care_or_primary_advice": [],
      "recommended_specialist": [],
      "keywords": [],
      "source_book_pages": []
    }}
  ]
}}
"""

    response = client.models.generate_content(
        model="gemini-2.0-flash",
        contents=prompt
    )

    return safe_json_parse(response.text)


def main():
    if not INPUT_DIR.exists():
        print(f"ERROR: structured_docs folder not found: {INPUT_DIR}")
        return

    files = list(INPUT_DIR.glob("*.txt"))

    if not files:
        print("No structured_docs txt files found.")
        return

    print(f"Found {len(files)} topic files.")

    files = [
    INPUT_DIR / "influenza_raw.txt"
    ]

    for file_path in files:
        topic_name = file_path.stem.replace("_raw", "")

        output_file = OUTPUT_DIR / f"{topic_name}.json"

        if output_file.exists():
            print(f"Skipping existing: {output_file.name}")
            continue

        print(f"\nProcessing: {file_path.name}")

        raw_text = file_path.read_text(
            encoding="utf-8",
            errors="ignore"
        )

        # Keep small first to avoid quota/token issues
        raw_text = raw_text[:800]

        try:
            knowledge = extract_medical_knowledge(
                topic_name=topic_name,
                source_text=raw_text
            )

            output_file.write_text(
                json.dumps(knowledge, ensure_ascii=False, indent=2),
                encoding="utf-8"
            )

            print(f"Saved: {output_file.name}")

            time.sleep(15)

        except Exception as e:
            print(f"FAILED: {file_path.name}")
            print(e)

    print("\nKnowledge base build complete.")


if __name__ == "__main__":
    main()