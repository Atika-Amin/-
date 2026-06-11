from pathlib import Path

import chromadb
from sentence_transformers import SentenceTransformer

BASE_DIR = Path(__file__).resolve().parent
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


def search_emergency_context(query: str, top_k: int = 5):
    embedding = embed_text(query)

    results = collection.query(
        query_embeddings=[embedding],
        n_results=top_k,
    )

    docs = results.get("documents", [[]])[0]

    return "\n\n".join(docs[:top_k])