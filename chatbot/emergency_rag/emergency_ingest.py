import os
from pathlib import Path

import chromadb
from sentence_transformers import SentenceTransformer

BASE_DIR = Path(__file__).resolve().parent

DOCS_DIR = BASE_DIR / "emergency_docs"
DB_PATH = BASE_DIR / "emergency_chroma_db"

embedding_model = SentenceTransformer(
    "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
)

chroma = chromadb.PersistentClient(path=str(DB_PATH))

collection = chroma.get_or_create_collection(
    "emergency_medical_knowledge"
)


def embed_text(text: str):
    return embedding_model.encode(text).tolist()


def main():
    DOCS_DIR.mkdir(exist_ok=True)

    files = os.listdir(DOCS_DIR)
    print(f"Found {len(files)} emergency docs")

    for file in files:
        if not file.endswith(".txt"):
            continue

        path = DOCS_DIR / file
        text = path.read_text(encoding="utf-8", errors="ignore")

        if len(text.strip()) < 100:
            print(f"Skipping small file: {file}")
            continue

        embedding = embed_text(text[:20000])

        collection.upsert(
            ids=[file],
            documents=[text],
            embeddings=[embedding],
            metadatas=[{"source": file}],
        )

        print(f"Added: {file}")

    print("Emergency RAG ingest done.")


if __name__ == "__main__":
    main()