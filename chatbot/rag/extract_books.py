import fitz
import pytesseract
from PIL import Image
from pathlib import Path
import io

BASE_DIR = Path(__file__).resolve().parent

SOURCE_DIR = BASE_DIR / "source_books"
OUTPUT_DIR = BASE_DIR / "extracted_text"

OUTPUT_DIR.mkdir(exist_ok=True)

# If needed, set your Tesseract path
pytesseract.pytesseract.tesseract_cmd = (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)

for pdf_file in SOURCE_DIR.glob("*.pdf"):
    book_name = pdf_file.stem.lower()

    book_output_dir = OUTPUT_DIR / book_name
    book_output_dir.mkdir(exist_ok=True)

    print(f"Processing: {book_name}")

    doc = fitz.open(pdf_file)

    for page_num, page in enumerate(doc, start=1):
        text = page.get_text("text").strip()

        # If normal text extraction fails, use OCR
        if len(text) < 100:
            pix = page.get_pixmap(dpi=200)
            img_data = pix.tobytes("png")
            image = Image.open(io.BytesIO(img_data))

            text = pytesseract.image_to_string(image, lang="eng").strip()

        if len(text) < 100:
            print(f"Skipped page {page_num}: no readable text")
            continue

        output_file = book_output_dir / f"page_{page_num}.txt"

        with open(output_file, "w", encoding="utf-8") as f:
            f.write(f"Book: {book_name}\n")
            f.write(f"Page: {page_num}\n\n")
            f.write(text)

        print(f"Saved page {page_num}")

print("All books extracted successfully.")