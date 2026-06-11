import re
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

EXTRACTED_DIR = BASE_DIR / "emergency_extracted_text"
DOCS_DIR = BASE_DIR / "emergency_docs"

DOCS_DIR.mkdir(exist_ok=True)

TOPICS = {
    "cpr": [
        "cpr", "cardiopulmonary resuscitation", "chest compression",
        "rescue breathing", "cardiac arrest", "unresponsive", "no breathing"
    ],
    "heart_attack": [
        "heart attack", "myocardial infarction", "chest pain",
        "chest pressure", "angina", "sweating", "shortness of breath"
    ],
    "stroke": [
        "stroke", "face drooping", "arm weakness", "speech difficulty",
        "sudden weakness", "hemiplegia", "FAST"
    ],
    "bleeding": [
        "bleeding", "severe bleeding", "haemorrhage", "hemorrhage",
        "direct pressure", "wound", "shock"
    ],
    "burn": [
        "burn", "thermal burn", "chemical burn", "electrical burn",
        "cool water", "blister"
    ],
    "fracture_trauma": [
        "fracture", "trauma", "road traffic accident", "spinal injury",
        "head injury", "immobilize", "neck injury"
    ],
    "choking": [
        "choking", "airway obstruction", "heimlich", "abdominal thrust",
        "cannot breathe", "foreign body"
    ],
    "seizure": [
        "seizure", "convulsion", "epileptic fit", "unconscious",
        "recovery position"
    ],
    "poisoning": [
        "poisoning", "overdose", "toxic", "snake bite",
        "chemical ingestion", "do not induce vomiting"
    ],
    "breathing_emergency": [
        "breathing difficulty", "shortness of breath", "asthma attack",
        "respiratory distress", "wheezing", "cyanosis"
    ],
}


def normalize(text: str) -> str:
    text = text.lower()
    text = re.sub(r"\s+", " ", text)
    return text


def count_hits(text: str, keywords: list[str]) -> int:
    text = normalize(text)
    return sum(1 for k in keywords if k.lower() in text)


def is_useful_page(text: str) -> bool:
    t = normalize(text)

    if len(t) < 700:
        return False

    bad = [
        "contents", "index", "references", "bibliography",
        "chapter objectives", "preface"
    ]

    if any(x in t[:1500] for x in bad):
        return False

    useful = [
        "first aid", "emergency", "treatment", "management",
        "symptoms", "signs", "resuscitation", "airway",
        "breathing", "circulation", "bleeding", "shock"
    ]

    return any(x in t for x in useful)


def main():
    if not EXTRACTED_DIR.exists():
        print("emergency_extracted_text folder not found")
        return

    for old in DOCS_DIR.glob("*.txt"):
        old.unlink()

    for topic, keywords in TOPICS.items():
        collected = ""

        print(f"\nBuilding topic: {topic}")

        for book_dir in EXTRACTED_DIR.iterdir():
            if not book_dir.is_dir():
                continue

            for txt_file in book_dir.glob("*.txt"):
                text = txt_file.read_text(encoding="utf-8", errors="ignore")

                if not is_useful_page(text):
                    continue

                hits = count_hits(text, keywords)

                if hits < 2:
                    continue

                collected += (
                    "\n\n==============================\n"
                    f"BOOK: {book_dir.name}\n"
                    f"SOURCE FILE: {txt_file.name}\n"
                    f"TOPIC: {topic}\n"
                    f"KEYWORD HITS: {hits}\n"
                    "==============================\n\n"
                )

                collected += text

        output_file = DOCS_DIR / f"{topic}.txt"

        if collected.strip():
            output_file.write_text(collected, encoding="utf-8")
            print(f"Created: {output_file}")
        else:
            output_file.write_text(
                f"Topic: {topic}\n\nNo relevant emergency text found.",
                encoding="utf-8",
            )
            print(f"Created empty file: {output_file}")

    print("\nEmergency topic files created.")


if __name__ == "__main__":
    main()