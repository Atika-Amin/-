import fitz
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

SOURCE_DIR = BASE_DIR / "emergency_source_books"
OUTPUT_DIR = BASE_DIR / "emergency_extracted_text"

SOURCE_DIR.mkdir(exist_ok=True)
OUTPUT_DIR.mkdir(exist_ok=True)

for pdf_file in SOURCE_DIR.glob("*.pdf"):
    book_name = pdf_file.stem.lower().replace(" ", "_")

    book_output_dir = OUTPUT_DIR / book_name
    book_output_dir.mkdir(exist_ok=True)

    print(f"Processing: {book_name}")

    doc = fitz.open(pdf_file)

    for page_num, page in enumerate(doc, start=1):
        text = page.get_text("text").strip()

        if len(text) < 80:
            print(f"Skipped page {page_num}")
            continue

        output_file = book_output_dir / f"page_{page_num}.txt"

        output_file.write_text(
            f"Book: {book_name}\nPage: {page_num}\n\n{text}",
            encoding="utf-8",
        )

        print(f"Saved page {page_num}")

print("Emergency books extracted successfully.")