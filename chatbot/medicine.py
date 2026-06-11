# medicine.py
from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Tuple
import io
import os
import re
import math

import pandas as pd
from fastapi import APIRouter, File, Form, Query, UploadFile
from fastapi.responses import JSONResponse

# ---------- Optional deps (OCR + fuzzy) ----------
try:
    import pytesseract
    from PIL import Image
    TESSERACT_CMD = os.getenv("TESSERACT_CMD")
    if TESSERACT_CMD:
        pytesseract.pytesseract.tesseract_cmd = TESSERACT_CMD
except Exception:  # pragma: no cover
    pytesseract = None  # type: ignore
    Image = None  # type: ignore

try:
    from pdf2image import convert_from_bytes
except Exception:  # pragma: no cover
    convert_from_bytes = None  # type: ignore

try:
    from rapidfuzz import fuzz, process
except Exception:  # pragma: no cover
    fuzz = None  # type: ignore
    process = None  # type: ignore

# Optional: numpy (for robust type/NaN handling)
try:
    import numpy as np
except Exception:  # pragma: no cover
    np = None  # type: ignore

POPPLER_PATH = os.getenv("POPPLER_PATH")
router = APIRouter()

# =========================================================
# =====================   CONFIG   ========================
# =========================================================
# CSV with headers like:
# brand id,brand name,type,slug,dosage form,generic,strength,manufacturer,package container,Package Size
CATALOG_PATH = Path(__file__).parent / "medicine.csv"

# Regex to pick numbers like 40.12, 142.15 after ৳ or $
BDT_RX = re.compile(r"[৳$]\s*([\d][\d,]*\.?\d*)")


# =========================================================
# ===============   NaN / numpy sanitizers   ==============
# =========================================================
def _is_nan(v: Any) -> bool:
    try:
        if isinstance(v, float) and math.isnan(v):
            return True
        if np is not None:
            if v is getattr(np, "nan", object()):
                return True
            if isinstance(v, np.floating) and math.isnan(float(v)):
                return True
    except Exception:
        pass
    return False


def _py(v: Any) -> Any:
    """Convert numpy/pandas scalars to builtin Python & turn NaN -> None."""
    if _is_nan(v):
        return None
    if np is not None:
        if isinstance(v, np.integer):
            return int(v)
        if isinstance(v, np.floating):
            f = float(v)
            return None if math.isnan(f) else f
        if isinstance(v, np.bool_):
            return bool(v)
    return v


def sanitize(obj: Any) -> Any:
    """Recursively replace NaN with None and numpy scalars with Python types."""
    if isinstance(obj, dict):
        return {str(k): sanitize(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [sanitize(v) for v in obj]
    return _py(obj)


# =========================================================
# ================   LOAD + NORMALIZE CSV  ================
# =========================================================
def _to_s(x: Any) -> str:
    return ("" if x is None else str(x)).strip()

def _to_lc(x: Any) -> str:
    return _to_s(x).lower()

def _prices_from_package(pkg_text: str) -> Tuple[float | None, float | None]:
    """
    Extract all prices found in 'Package Size' column.
    Example:
      '500 mg vial: ৳ 28.43,(5\'s pack: ৳ 142.15),'
      '100 ml bottle: ৳ 100.00'
    Returns (min_price, max_price)
    """
    if not pkg_text:
        return None, None
    nums: List[float] = []
    for m in BDT_RX.finditer(pkg_text):
        try:
            n = float(m.group(1).replace(",", ""))
            nums.append(n)
        except Exception:
            pass
    if not nums:
        return None, None
    return (min(nums), max(nums))

def load_catalog(path: Path) -> pd.DataFrame:
    if not path.exists():
        raise FileNotFoundError(f"CSV not found at {path.resolve()}")

    df = pd.read_csv(path)

    # Map your headers -> canonical columns
    header_map = {
        "brand name": "brand",
        "Brand Name": "brand",
        "brand id": "brand_id",
        "dosage form": "form",
        "Dosage Form": "form",
        "generic": "generic",
        "Generic": "generic",
        "strength": "strength",
        "Strength": "strength",
        "manufacturer": "company",
        "Manufacturer": "company",
        "package container": "package",
        "Package Size": "package_size",
        # passthroughs (optional)
        "type": "type",
        "slug": "slug",
    }

    rename = {}
    for col in df.columns:
        key = col.strip()
        if key in header_map:
            rename[col] = header_map[key]
    df = df.rename(columns=rename)

    # Ensure canonical columns exist
    for c in ["brand", "generic", "strength", "form", "company", "package", "package_size"]:
        if c not in df.columns:
            df[c] = ""

    # Normalize strings
    for c in ["brand", "generic", "strength", "form", "company", "package", "package_size"]:
        df[c] = df[c].astype(str).fillna("").str.strip()

    # Extract prices from "package_size"
    mins, maxs = [], []
    for pkg in df["package_size"].fillna(""):
        pmin, pmax = _prices_from_package(str(pkg))
        mins.append(pmin)
        maxs.append(pmax)
    df["price_min"] = mins
    df["price_max"] = maxs

    # For sorting when both are present
    def _sort_price(row):
        if row["price_min"] is not None:
            return row["price_min"]
        if row["price_max"] is not None:
            return row["price_max"]
        return float("inf")
    df["price_value"] = df.apply(_sort_price, axis=1)

    # Filter out empty brand rows
    df = df[df["brand"].astype(str).str.strip() != ""].reset_index(drop=True)
    print(f"[CATALOG] Loaded {len(df)} rows from {path.name}")
    return df

DF: pd.DataFrame = load_catalog(CATALOG_PATH)
BRANDS: List[str] = DF["brand"].dropna().astype(str).unique().tolist()

# =========================================================
# ==================   FUZZY HELPERS   ====================
# =========================================================
DEFAULT_SCORE_CUTOFF = 70

def fuzzy_best(q: str, pool: List[str], limit: int = 5, score_cutoff: int = DEFAULT_SCORE_CUTOFF) -> List[Tuple[str, int]]:
    q = (q or "").strip()
    if not q:
        return []
    if process and fuzz:
        try:
            res = process.extract(q, pool, scorer=fuzz.WRatio, limit=limit, score_cutoff=score_cutoff)
            return [(r[0], int(r[1])) for r in res]
        except Exception:
            pass
    ql = q.lower()
    hits = [p for p in pool if ql in p.lower()]
    return [(h, 100) for h in hits[:limit]]

def token_guesses(line: str, pool: List[str], limit: int = 3) -> List[str]:
    toks = re.findall(r"[A-Za-zঅ-ঔা-ৗক-হ়-ৠ]+", line)  # EN + rough BN coverage
    seen = set()
    picks: List[str] = []
    for t in toks:
        tt = t.strip()
        if len(tt) < 2 or len(tt) > 20:
            continue
        key = tt.lower()
        if key in seen:
            continue
        seen.add(key)
        fb = fuzzy_best(tt, pool, limit=1, score_cutoff=DEFAULT_SCORE_CUTOFF)
        if fb:
            picks.append(fb[0][0])
        if len(picks) >= limit:
            break
    return picks

# =========================================================
# ==================   SEARCH PRIMITIVES   ================
# =========================================================
def find_by_brand(brand: str) -> pd.DataFrame:
    if not brand:
        return DF.iloc[0:0]
    exact = DF[DF["brand"].str.lower() == brand.lower()]
    if len(exact):
        return exact
    fb = fuzzy_best(brand, BRANDS, limit=1)
    if fb:
        return DF[DF["brand"] == fb[0][0]]
    return DF.iloc[0:0]

def alts_by_generic(generic: str, strength_hint: str = "") -> pd.DataFrame:
    if not generic:
        return DF.iloc[0:0]
    alts = DF[DF["generic"].str.lower() == str(generic).lower()].copy()
    if strength_hint:
        same = alts[alts["strength"].str.contains(re.escape(strength_hint), case=False, na=False)]
        if len(same):
            return same
    return alts

# =========================================================
# ======================   OCR   ==========================
# =========================================================
def _ocr_lang() -> str:
    return "ben+eng" if os.getenv("USE_BEN", "1") == "1" else "eng"

def ocr_image_bytes(b: bytes) -> str:
    if not (pytesseract and Image):
        return ""
    try:
        img = Image.open(io.BytesIO(b)).convert("RGB")
        return pytesseract.image_to_string(img, lang=_ocr_lang())
    except Exception:
        return ""

def ocr_pdf_bytes(b: bytes) -> str:
    if not (pytesseract and convert_from_bytes):
        return ""
    try:
        kwargs = {"dpi": 200}
        if POPPLER_PATH:
            kwargs["poppler_path"] = POPPLER_PATH
        pages = convert_from_bytes(b, **kwargs)
        return "\n".join(pytesseract.image_to_string(p, lang=_ocr_lang()) for p in pages)
    except Exception:
        return ""

# =========================================================
# ===========   Extract likely medicine lines   ===========
# =========================================================
SIG = ("mg", "mcg", "g", "ml", "tab", "tablet", "cap", "capsule", "syr", "syrup", "susp", "drops")

def candidate_lines(text: str) -> List[str]:
    out: List[str] = []
    for raw in (text or "").splitlines():
        s = raw.strip()
        if not s:
            continue
        low = s.lower()
        if any(tok in low for tok in SIG) or re.search(r"\d+\s?(?:mg|mcg|g|ml)", low):
            out.append(s)
    longs = sorted([ln for ln in (text or "").splitlines() if ln.strip()], key=len, reverse=True)[:5]
    for ln in longs:
        if ln not in out:
            out.append(ln)
    return out[:40]

def guess_brand_strength(line: str) -> Tuple[str, str]:
    m = re.search(r"(\d+\s?(?:mcg|mg|g|ml))", line, re.I)
    strength = m.group(1) if m else ""
    before = line
    if "," in before:
        before = before.split(",")[0]
    if strength:
        before = before.split(strength)[0]
    brand = " ".join(before.strip().split()[:3]).strip(" -–—")
    return brand, strength

# =========================================================
# ================   MARSHAL TO UI SHAPE   ================
# =========================================================
def row_to_item(row: pd.Series, include_alts: bool = True) -> Dict[str, Any]:
    gen = row.get("generic", "")
    strength = row.get("strength", "")
    alts: List[Dict[str, Any]] = []

    if include_alts and gen:
        alt_df = alts_by_generic(gen, strength_hint=strength)
        alt_df = alt_df[alt_df["brand"].str.lower() != _to_lc(row.get("brand", ""))]
        alt_df = alt_df.sort_values(by="price_value", ascending=True, na_position="last")
        for _, r in alt_df.head(6).iterrows():
            alts.append(
                {
                    "brand": r.get("brand", ""),
                    "strength": r.get("strength", ""),
                    "form": r.get("form", ""),
                    "price_min": _py(r.get("price_min")),
                    "price_max": _py(r.get("price_max")),
                    "company": r.get("company", ""),
                }
            )

    return {
        "brand": row.get("brand", ""),
        "generic": gen,
        "strength": strength,
        "form": row.get("form", ""),
        "company": row.get("company", ""),
        "package": row.get("package", ""),
        "package_size": row.get("package_size", ""),
        "price_min": _py(row.get("price_min")),
        "price_max": _py(row.get("price_max")),
        "price_value": _py(row.get("price_value")),
        "alternatives": alts,
    }

# =========================================================
# ========================   API   ========================
# =========================================================
@router.post("/prescription/upload")
async def prescription_upload(
    file: UploadFile | None = File(default=None),
    text: str | None = Form(default=None),
):
    """
    Accepts: multipart with `file` (image/pdf) OR `text` (already-OCRed).
    Returns (JSON):
      {
        ok: true,
        summary: "...",
        items: [{ brand, generic, strength, form, price_min, price_max, ... }],
        raw: "<ocr excerpt>"
      }
    """
    print("[FASTAPI] /api/prescription/upload hit")
    print("  has_file:", bool(file), "has_text:", bool(text))
    if file:
        print("  filename:", file.filename, "content_type:", getattr(file, "content_type", None))

    if not file and not text:
        return JSONResponse({"ok": False, "error": "No file or text provided"}, status_code=400)

    extracted = ""
    if text and text.strip():
        extracted = text.strip()
    elif file:
        b = await file.read()
        fname = (file.filename or "").lower()
        if fname.endswith(".pdf"):
            extracted = ocr_pdf_bytes(b)
        else:
            extracted = ocr_image_bytes(b)
        # last resort: use the file name as a weak hint
        if not extracted and file.filename:
            extracted = file.filename.replace("_", " ").replace("-", " ")

    if not extracted:
        return JSONResponse(
            {"ok": True, "summary": "কোনো লেখা পড়া যায়নি।", "items": [], "raw": ""},
            status_code=200,
        )

    lines = candidate_lines(extracted)
    results: List[Dict[str, Any]] = []
    seen: set[str] = set()

    for ln in lines:
        brand_guess, strength_guess = guess_brand_strength(ln)

        if not brand_guess:
            fb = fuzzy_best(ln, BRANDS, limit=1)
            if fb:
                brand_guess = fb[0][0]

        if not brand_guess:
            picks = token_guesses(ln, BRANDS, limit=2)
            if picks:
                brand_guess = picks[0]

        if not brand_guess:
            continue

        key = brand_guess.lower()
        if key in seen:
            continue
        seen.add(key)

        df = find_by_brand(brand_guess)
        if len(df) == 0:
            continue

        if strength_guess:
            near = df[df["strength"].str.contains(re.escape(strength_guess), case=False, na=False)]
            if len(near):
                df = near

        df = df.sort_values(by="price_value", ascending=True, na_position="last")
        item = row_to_item(df.iloc[0], include_alts=True)
        item["query_line"] = ln  # debug
        results.append(item)

        if len(results) >= 12:
            break

    payload = {
        "ok": True,
        "summary": "প্রেসক্রিপশন থেকে সম্ভাব্য ব্র্যান্ড ও বিকল্প:",
        "items": results,
        "raw": extracted[:2000],
    }
    return JSONResponse(sanitize(payload), status_code=200)


@router.get("/med/search")
def med_search(q: str = Query(default="", description="Brand / generic / strength text")):
    query = (q or "").strip()
    if not query:
        return JSONResponse(sanitize({"ok": True, "summary": "খালি কুয়েরি", "items": []}), status_code=200)

    df = DF.copy()

    def norm(s: str) -> str:
        s = str(s or "")
        s = re.sub(r"\s+", " ", s)
        return s.strip()

    # one searchable blob per row
    blob = (
        df["brand"].fillna("").astype(str) + " " +
        df["generic"].fillna("").astype(str) + " " +
        df["strength"].fillna("").astype(str) + " " +
        df["form"].fillna("").astype(str)
    ).map(norm)

    # tokens from the query
    raw_tokens = [t for t in re.split(r"[,\s]+", query) if t]
    IGNORE = {
        "mg", "mcg", "g", "ml", "tab", "tablet", "tabs", "cap", "capsule", "caps",
        "syr", "syrup", "susp", "dr", "delayed", "release", "enteric", "coated"
    }
    tokens = [t for t in raw_tokens if t.lower() not in IGNORE]

    # if everything got ignored, keep 1–2 key tokens anyway
    if not tokens and raw_tokens:
        tokens = raw_tokens[:2]

    # require at least K tokens to match (softer than "all")
    K = 2 if len(tokens) >= 2 else len(tokens)

    # build a per-row “how many tokens matched” counter
    counts = pd.Series(0, index=df.index)
    for t in tokens:
        counts = counts + blob.str.contains(re.escape(t), case=False, na=False)

    mask = counts >= K
    hits = df[mask].sort_values(by="price_value", ascending=True, na_position="last").head(50)

    # fuzzy fallback on brand if still empty
    if hits.empty:
        fb = fuzzy_best(query, BRANDS, limit=12)
        names = [b for (b, _s) in fb]
        if names:
            hits = df[df["brand"].isin(names)].sort_values(
                by="price_value", ascending=True, na_position="last"
            )

    items = [row_to_item(r, include_alts=True) for _, r in hits.iterrows()]
    return JSONResponse(
        sanitize({"ok": True, "summary": f"“{query}” ভিত্তিতে মিল পাওয়া ব্র্যান্ড ও বিকল্প:", "items": items}),
        status_code=200,
    )

