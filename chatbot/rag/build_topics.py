import re
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent

EXTRACTED_DIR = BASE_DIR / "extracted_text"
STRUCTURED_DIR = BASE_DIR / "structured_docs"

STRUCTURED_DIR.mkdir(exist_ok=True)


TOPICS = {
    "fever": [
        "fever", "pyrexia", "febrile", "chills", "rigor",
        "high temperature", "febrile illness"
    ],

    "influenza": [
        "influenza", "epidemic influenza", "myxovirus",
        "malaise", "myalgia", "harsh unproductive cough",
        "pyrexia", "chills", "shivering"
    ],

    "gastritis": [
        "gastritis", "biliary gastritis", "gastric",
        "epigastric discomfort", "epigastric pain",
        "heartburn", "vomiting of bile", "dyspepsia"
    ],

    "migraine": [
        "migraine", "vascular headache", "throbbing headache",
        "aura", "photophobia", "nausea", "recurrent headache"
    ],

    "malaria": [
        "malaria", "malarial", "plasmodium", "falciparum",
        "vivax", "malarial parasite", "intermittent fever",
        "rigor", "splenomegaly"
    ],

    "hypertension": [
        "hypertension", "systemic hypertension",
        "high blood pressure", "blood pressure",
        "hypertensive", "left ventricular hypertrophy"
    ],

    "cough": [
        "cough", "sputum", "productive cough", "dry cough",
        "bronchitis", "pneumonia", "respiratory infection",
        "haemoptysis"
    ],

    "shortness_of_breath": [
        "shortness of breath", "breathlessness", "dyspnoea",
        "dyspnea", "difficulty breathing", "respiratory distress",
        "wheezing", "cyanosis"
    ],

    "sore_throat": [
        "sore throat", "throat is dry and sore", "pharyngitis",
        "tonsillitis", "painful swallowing", "difficulty swallowing",
        "epiglottitis", "stridor", "croup"
    ],

    "vomiting": [
        "vomiting", "nausea and vomiting", "persistent vomiting",
        "projectile vomiting", "bilious vomiting",
        "haematemesis", "vomiting with abdominal pain"
    ],

    "rash": [
        "rash", "macular rash", "papular rash", "urticaria",
        "purpura", "petechial", "vesicular", "itchy rash",
        "eczema", "psoriasis", "drug eruption"
    ],

    "swelling": [
        "swelling", "oedema", "edema", "pitting oedema",
        "ankle swelling", "facial swelling", "puffy eyelids",
        "leg swelling", "ascites"
    ],

    "joint_pain": [
        "joint pain", "arthralgia", "arthritis", "joint swelling",
        "migrating polyarthritis", "morning stiffness",
        "swollen joints", "painful joints"
    ],

    "stroke": [
        "stroke", "cerebral infarction", "cerebral haemorrhage",
        "transient ischaemic attack", "hemiplegia",
        "speech disturbance", "facial weakness", "arm weakness"
    ],

    "stroke_warning": [
        "facial weakness", "arm weakness", "speech disturbance",
        "sudden weakness", "hemiplegia",
        "transient ischaemic attack", "loss of consciousness",
        "severe sudden headache"
    ],

    "tuberculosis": [
        "tuberculosis", "pulmonary tuberculosis", "tuberculous",
        "tubercle bacilli", "chronic cough", "haemoptysis",
        "night sweats", "weight loss", "tuberculin"
    ],

    "typhoid": [
        "typhoid fever", "enteric fever", "salmonella typhi",
        "rose spots", "relative bradycardia", "intestinal perforation",
        "widal", "step ladder fever"
    ],

    "urinary_symptoms": [
        "dysuria", "urinary frequency", "urinary urgency",
        "burning micturition", "haematuria", "blood in the urine",
        "suprapubic pain", "flank pain"
    ],

    "urinary_tract_infection": [
        "urinary tract infection", "acute pyelonephritis",
        "cystitis", "urethritis", "dysuria", "urinary frequency",
        "urinary urgency", "pus cells", "urine culture"
    ],

    "red_flags_general": [
        "shock", "loss of consciousness", "central cyanosis",
        "severe respiratory distress", "asphyxia",
        "coma", "persistent vomiting", "severe dehydration"
    ],
}


HARD_REQUIRED = {
    "influenza": ["influenza"],
    "migraine": ["migraine"],
    "malaria": ["malaria", "plasmodium", "malarial"],
    "gastritis": ["gastritis", "gastric", "epigastric"],
    "hypertension": ["hypertension", "hypertensive", "blood pressure"],
    "stroke": ["stroke", "cerebral infarction", "cerebral haemorrhage", "hemiplegia"],
    "stroke_warning": ["stroke", "transient ischaemic attack", "hemiplegia", "cerebral"],
    "tuberculosis": ["tuberculosis", "tuberculous", "tubercle"],
    "typhoid": ["typhoid", "enteric fever", "salmonella typhi"],
    "urinary_tract_infection": ["urinary tract infection", "pyelonephritis", "cystitis", "urethritis"],
    "rash": ["rash", "urticaria", "eczema", "psoriasis", "scabies", "skin conditions", "drug eruption"],
}


BLOCK_TERMS = {
    "influenza": [
        "antiarrhythmic", "digoxin", "ventricular tachycardia",
        "heart block", "pacemaker", "mitral stenosis"
    ],

    "migraine": [
        "antiarrhythmic", "digoxin", "ventricular tachycardia",
        "heart block", "pacemaker", "rheumatic fever"
    ],

    "gastritis": [
        "antiarrhythmic", "digoxin", "ventricular tachycardia",
        "heart block", "hypertension", "mitral stenosis"
    ],

    "malaria": [
        "cirrhosis", "hepatocellular carcinoma", "biliary cirrhosis",
        "liver tumour", "portal hypertension"
    ],

    "hypertension": [
        "mitral stenosis", "aortic stenosis", "aortic regurgitation",
        "pacemaker", "ventricular tachycardia"
    ],

    "swelling": [
        "antiarrhythmic", "ventricular ectopic", "pacemaker",
        "aortic stenosis", "mitral stenosis"
    ],

    "vomiting": [
        "antiarrhythmic", "digoxin toxicity", "ventricular tachycardia"
    ],
    "rash": [
        "bronchial asthma",
        "severe acute asthma",
        "wheeze",
        "dyspnoea",
        "respiratory distress",
        "pollen",
        "mites",
        "animal dander"
    ],
}


NOISE_TERMS = [
    "contents",
    "index",
    "appendices",
    "bibliography",
    "references",
    "principles of epidemiology",
    "epidemiologic methods",
    "confounding",
    "causal association",
    "sampling technique",
    "study design",
    "research methodology",
    "questionnaire",
    "biostatistics",
    "statistical significance"
]


STRICT_TOPICS = set(TOPICS.keys())


def normalize_text(text: str) -> str:
    text = text.lower()
    text = text.replace("’", "'")
    text = text.replace("‘", "'")
    text = text.replace("“", '"')
    text = text.replace("”", '"')
    text = re.sub(r"\s+", " ", text)
    return text


def phrase_found(text: str, phrase: str) -> bool:
    phrase = phrase.lower().strip()

    pattern = r"(?<![a-z])" + re.escape(phrase) + r"(?![a-z])"

    return re.search(pattern, text) is not None


def keyword_hits(text: str, keywords: list[str]) -> int:
    text = normalize_text(text)

    hits = 0

    for keyword in keywords:
        if phrase_found(text, keyword):
            hits += 1

    return hits


def has_required_term(topic: str, text: str) -> bool:
    text = normalize_text(text)

    required_terms = HARD_REQUIRED.get(topic)

    if not required_terms:
        return True

    return any(
        phrase_found(text, term)
        for term in required_terms
    )


def has_blocked_term(topic: str, text: str) -> bool:
    text = normalize_text(text)

    blocked_terms = BLOCK_TERMS.get(topic, [])

    return any(
        phrase_found(text, term)
        for term in blocked_terms
    )


def is_noise_page(text: str) -> bool:
    text_clean = normalize_text(text)

    if len(text_clean.strip()) < 1200:
        return True

    first_part = text_clean[:1500]

    if any(term in first_part for term in NOISE_TERMS):
        return True

    if "chapter" in first_part and "clinical features" not in text_clean:
        return True

    return False


def has_clinical_value(text: str) -> bool:
    text = normalize_text(text)

    clinical_terms = [
        "clinical features",
        "symptoms",
        "signs",
        "diagnosis",
        "investigation",
        "treatment",
        "complications",
        "physical examination",
        "history",
        "red flag",
        "emergency",
        "pain",
        "fever",
        "vomiting",
        "diarrhoea",
        "cough",
        "breathlessness",
        "rash",
        "swelling",
        "urine",
        "weakness",
        "headache"
    ]

    return any(term in text for term in clinical_terms)


def required_hit_count(topic: str) -> int:
    very_strict = {
        "influenza",
        "migraine",
        "malaria",
        "gastritis",
        "hypertension",
        "swelling",
        "vomiting"
    }

    if topic in very_strict:
        return 3

    if topic in STRICT_TOPICS:
        return 2

    return 2


def main():
    if not EXTRACTED_DIR.exists():
        print(f"ERROR: extracted_text folder not found: {EXTRACTED_DIR}")
        return

    for old_file in STRUCTURED_DIR.glob("*.txt"):
        old_file.unlink()

    for topic, keywords in TOPICS.items():
        collected_text = ""

        print(f"\nBuilding topic: {topic}")

        for book_dir in EXTRACTED_DIR.iterdir():
            if not book_dir.is_dir():
                continue

            book_name = book_dir.name.lower()

            for txt_file in book_dir.glob("*.txt"):

                try:
                    text = txt_file.read_text(
                        encoding="utf-8",
                        errors="ignore"
                    )

                    text_clean = normalize_text(text)

                    if is_noise_page(text):
                        continue

                    if not has_clinical_value(text):
                        continue

                    if not has_required_term(topic, text):
                        continue

                    if has_blocked_term(topic, text):
                        continue

                    hits = keyword_hits(text, keywords)

                    required_hits = required_hit_count(topic)

                    if hits < required_hits:
                        continue

                    if book_name == "parks":
                        allowed_parks_topics = {
                            "malaria",
                            "typhoid",
                            "urinary_tract_infection",
                            "urinary_symptoms",
                            "red_flags_general"
                        }

                        if topic not in allowed_parks_topics:
                            continue

                    collected_text += (
                        f"\n\n==================================================\n"
                        f"BOOK: {book_name}\n"
                        f"SOURCE FILE: {txt_file.name}\n"
                        f"TOPIC: {topic}\n"
                        f"KEYWORD HITS: {hits}\n"
                        f"==================================================\n\n"
                    )

                    collected_text += text

                except Exception as e:
                    print(f"Could not read {txt_file}: {e}")

        output_file = STRUCTURED_DIR / f"{topic}_raw.txt"

        if collected_text.strip():
            output_file.write_text(
                collected_text,
                encoding="utf-8"
            )

            print(f"Created: {output_file}")

        else:
            output_file.write_text(
                f"Topic: {topic}\n\nNo relevant extracted text found.",
                encoding="utf-8"
            )

            print(f"Created empty topic file: {output_file}")

    print("\nAll topic raw files created.")


if __name__ == "__main__":
    main()