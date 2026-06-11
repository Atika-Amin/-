# import os
# from pathlib import Path

# import chromadb
# from google import genai
# from dotenv import load_dotenv

# load_dotenv()

# print("STARTING INGEST...")

# # ---------------------------------------------------
# # Gemini Client
# # ---------------------------------------------------

# client = genai.Client(
#     api_key=os.getenv("GEMINI_API_KEY")
# )

# # ---------------------------------------------------
# # Paths
# # ---------------------------------------------------

# BASE_DIR = Path(__file__).resolve().parent

# DOCS_DIR = BASE_DIR / "structured_docs"

# # ---------------------------------------------------
# # ChromaDB
# # ---------------------------------------------------

# chroma = chromadb.PersistentClient(
#     path=str(BASE_DIR / "chroma_db")
# )

# collection = chroma.get_or_create_collection(
#     "medical_knowledge"
# )

# # ---------------------------------------------------
# # Embedding Function
# # ---------------------------------------------------

# def embed_text(text: str):

#     response = client.models.embed_content(
#         model="gemini-embedding-001",
#         contents=text
#     )

#     return response.embeddings[0].values


# # ---------------------------------------------------
# # Check docs folder
# # ---------------------------------------------------

# print("Checking docs folder...")

# if not DOCS_DIR.exists():
#     print(f"Folder not found: {DOCS_DIR}")
#     exit()

# files = os.listdir(DOCS_DIR)

# print(f"Found {len(files)} files")

# # ---------------------------------------------------
# # Ingest files
# # ---------------------------------------------------

# for file in files:

#     print("FOUND FILE:", file)

#     if not file.endswith(".txt"):
#         continue

#     try:
#         path = DOCS_DIR / file

#         with open(path, "r", encoding="utf-8") as f:
#             text = f.read()

#         if len(text.strip()) < 100:
#             print(f"Skipping empty/small file: {file}")
#             continue

#         print("Embedding:", file)

#         embedding = embed_text(text[:20000])

#         collection.add(
#             ids=[file],
#             documents=[text],
#             embeddings=[embedding]
#         )

#         print(f"Added: {file}")

#     except Exception as e:
#         print(f"Failed on {file}: {e}")

# print("DONE")


import os
from pathlib import Path

import chromadb
from sentence_transformers import SentenceTransformer

print("STARTING INGEST...")

BASE_DIR = Path(__file__).resolve().parent

DOCS_DIR = BASE_DIR / "structured_docs"
DB_PATH = BASE_DIR / "chroma_db"

embedding_model = SentenceTransformer(
    "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
)

chroma = chromadb.PersistentClient(
    path=str(DB_PATH)
)

collection = chroma.get_or_create_collection(
    "medical_knowledge"
)


def embed_text(text: str):
    return embedding_model.encode(text).tolist()


print("Checking docs folder...")

if not DOCS_DIR.exists():
    print(f"Folder not found: {DOCS_DIR}")
    exit()

files = os.listdir(DOCS_DIR)

print(f"Found {len(files)} files")

for file in files:

    print("FOUND FILE:", file)

    if not file.endswith(".txt"):
        continue

    try:
        path = DOCS_DIR / file

        with open(path, "r", encoding="utf-8") as f:
            text = f.read()

        if len(text.strip()) < 100:
            print(f"Skipping empty/small file: {file}")
            continue

        print("Embedding:", file)

        embedding = embed_text(text[:20000])

        collection.upsert(
            ids=[file],
            documents=[text],
            embeddings=[embedding],
            metadatas=[
                {
                    "source": file
                }
            ]
        )

        print(f"Added: {file}")

    except Exception as e:
        print(f"Failed on {file}: {e}")

print("DONE")