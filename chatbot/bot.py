from __future__ import annotations

import argparse
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

# -----------------------------
# Helpers
# -----------------------------

def normalize(text: str) -> str:
    return re.sub(r"\s+", " ", str(text).strip().lower())

def split_list(cell: Optional[str]) -> List[str]:
    if cell is None:
        return []
    parts = re.split(r"[,|;]", str(cell))  # allow ',', '|' or ';'
    return [normalize(p) for p in parts if normalize(p)]

def truthy(cell: Optional[str]) -> bool:
    if cell is None:
        return False
    return normalize(cell) in {"1", "true", "yes", "y", "t"}

# -----------------------------
# Data Models
# -----------------------------

# TEXT: Bangla only (logic unchanged)
INTRO = "হ্যালো! 👋 আমি আপনার উপসর্গ সহায়ক। আজ আপনি কেমন আছেন?\n"
CLARIFY = "আপনার কী ধরনের সমস্যা হচ্ছে—যেমন জ্বর, কাশি, পেটব্যথা—সহজ ভাষায় বলবেন?"
NOT_READY = "দুঃখিত, আমি এখনো এই ধরনের অনুরোধ বুঝতে শিখছি। আপাতত উপসর্গ নিয়ে সাহায্য করতে পারি। 😊"


@dataclass
class Condition:
    name: str
    core_symptoms: List[str]
    is_single: bool = False
    synonyms: Dict[str, str] = field(default_factory=dict)
    description: str = ""
    first_aid: str = ""
    when_to_see_doctor: str = ""
    doctor_type: str = ""
    only_set: Set[str] = field(default_factory=set)

    # NEW (optional CSV columns)
    discriminator_symptoms: List[str] = field(default_factory=list)
    red_flags: List[str] = field(default_factory=list)
    must_not: List[str] = field(default_factory=list)
    weights: Dict[str, float] = field(default_factory=dict)  # optional per-condition weights


@dataclass
class TriageState:
    confirmed: Set[str] = field(default_factory=set)
    denied: Set[str] = field(default_factory=set)

    focus: Optional[str] = None
    asked: Set[str] = field(default_factory=set)
    ruled_out: Set[str] = field(default_factory=set)

    pending_batch: List[str] = field(default_factory=list)
    overview_shown: bool = False

    # NEW: track "maybe" answers
    maybe: Set[str] = field(default_factory=set)

# -----------------------------
# CSV Loading
# -----------------------------

CONDITION_ALIASES = ["disease", "condition", "diagnosis", "name"]
SYMPTOMS_ALIASES = ["core_symptoms", "symptoms", "key_symptoms", "must_have", "critical_symptoms"]
SINGLE_ALIASES = ["single", "single_symptom", "is_single"]
SYNONYMS_ALIASES = ["synonyms"]
DESCRIPTION_ALIASES = ["description"]
FIRST_AID_ALIASES = ["first_aid", "first aid"]
WHEN_TO_SEE_ALIASES = ["when_to_see_doctor", "when to see doctor"]
DOCTOR_TYPE_ALIASES = ["doctor_type", "doctor type"]
DISCRIM_ALIASES = ["discriminator_symptoms", "discriminators", "unique_symptoms"]
REDFLAG_ALIASES = ["red_flags", "red flags", "danger_signs"]
MUSTNOT_ALIASES = ["must_not", "must not", "rule_out", "exclude"]
WEIGHTS_ALIASES = ["weights", "symptom_weights"]

def load_conditions(csv_path: Path) -> List[Condition]:
    import pandas as pd
    df = pd.read_csv(csv_path)

    def pick(colnames: List[str], aliases: List[str]) -> Optional[str]:
        for a in aliases:
            for c in colnames:
                if normalize(c) == a:
                    return c
        return None

    cols = list(df.columns)
    cond_col = pick(cols, CONDITION_ALIASES)
    symp_col = pick(cols, SYMPTOMS_ALIASES)
    single_col = pick(cols, SINGLE_ALIASES)
    syn_col = pick(cols, SYNONYMS_ALIASES)
    desc_col = pick(cols, DESCRIPTION_ALIASES)
    fa_col = pick(cols, FIRST_AID_ALIASES)
    when_col = pick(cols, WHEN_TO_SEE_ALIASES)
    doc_col = pick(cols, DOCTOR_TYPE_ALIASES)

    # NEW
    discr_col = pick(cols, DISCRIM_ALIASES)
    red_col = pick(cols, REDFLAG_ALIASES)
    mustnot_col = pick(cols, MUSTNOT_ALIASES)
    weights_col = pick(cols, WEIGHTS_ALIASES)

    if not cond_col or not symp_col:
        raise ValueError("CSV needs a condition column and a symptoms column.")

    out: List[Condition] = []
    for _, row in df.iterrows():
        name = str(row[cond_col]).strip()
        core = split_list(row[symp_col])
        is_single = truthy(row[single_col]) if single_col in df.columns else (len(core) == 1)

        only_set: Set[str] = set()
        clean_core: List[str] = []
        for s in core:
            if s.startswith("only "):
                base = s.replace("only ", "", 1)
                only_set.add(base)
                clean_core.append(base)
            else:
                clean_core.append(s)

        synonyms: Dict[str, str] = {}
        if syn_col and syn_col in df.columns and not pd.isna(row[syn_col]):
            for pair in re.split(r"[|;]", str(row[syn_col])):
                pair = pair.strip()
                if pair and "=" in pair:
                    k, v = pair.split("=", 1)
                    synonyms[normalize(k)] = normalize(v)

        description = str(row[desc_col]).strip() if desc_col and not pd.isna(row[desc_col]) else ""
        first_aid = str(row[fa_col]).strip() if fa_col and not pd.isna(row[fa_col]) else ""
        when_to = str(row[when_col]).strip() if when_col and not pd.isna(row[when_col]) else ""
        doctor_type = str(row[doc_col]).strip() if doc_col and not pd.isna(row[doc_col]) else ""

        # NEW: parse discriminator/red_flags/must_not
        discr = split_list(row[discr_col]) if discr_col and not pd.isna(row[discr_col]) else []
        red_flags = split_list(row[red_col]) if red_col and not pd.isna(row[red_col]) else []
        must_not = split_list(row[mustnot_col]) if mustnot_col and not pd.isna(row[mustnot_col]) else []

        # NEW: optional per-condition weights "sym=1.5;other=2"
        weights: Dict[str, float] = {}
        if weights_col and not pd.isna(row[weights_col]):
            for pair in re.split(r"[|;]", str(row[weights_col])):
                pair = pair.strip()
                if pair and "=" in pair:
                    k, v = pair.split("=", 1)
                    try:
                        weights[normalize(k)] = float(v)
                    except ValueError:
                        pass

        out.append(Condition(
            name=name,
            core_symptoms=clean_core,
            is_single=is_single,
            synonyms=synonyms,
            description=description,
            first_aid=first_aid,
            when_to_see_doctor=when_to,
            doctor_type=doctor_type,
            only_set=only_set,
            discriminator_symptoms=discr,
            red_flags=red_flags,
            must_not=must_not,
            weights=weights,
        ))
    return out

# -----------------------------
# Engine (batch-mode)
# -----------------------------

FRIENDLY = {
    "mosquito": "মশার কামড়/সংস্পর্শ",
    "shortness of breath": "শ্বাসকষ্ট",
    "loss of smell": "গন্ধ না পাওয়া",
}

FRIENDLY.update({
    "fever": "জ্বর",
    "cough": "কাশি",
    "sore throat": "গলা ব্যথা",
    "runny nose": "নাক দিয়ে পানি পড়া",
    "fatigue": "অস্বাভাবিক ক্লান্তি",
    "headache": "মাথাব্যথা",
    "joint pain": "জয়েন্ট ব্যথা",
    "body pain": "শরীর ব্যথা",
    "nausea": "বমি বমি ভাব",
    "vomiting": "বমি",
    "diarrhea": "ডায়রিয়া",
    "abdominal pain": "পেট ব্যথা",
    "rash": "ফুসকুড়ি",
    "mosquito": "সাম্প্রতিক মশার কামড়/সংস্পর্শ",
    "shortness of breath": "শ্বাসকষ্ট",
    "loss of smell": "ঘ্রাণশক্তি কমে যাওয়া",
    # add others you use
})

ALIASES = {
    # snake bite variants
    "snakebite": "snake bite",
    "snake-bite": "snake bite",
    "snake": "snake bite",
    "bitten by snake": "snake bite",
    "bitten by a snake": "snake bite",

    # burn variants
    "burnt": "burn",
    "burned": "burn",
    "burn injury": "burn",
    "hand burn": "burn",
    "burn on hand": "burn",

    # joint pain variants (EN + BN) -> canonical BN from CSV
    "joint pain": "জয়েন্টে ব্যথা",
    "joint-pain": "জয়েন্টে ব্যথা",
    "jointpain": "জয়েন্টে ব্যথা",
    "জয়েন্ট ব্যথা": "জয়েন্টে ব্যথা",
    "জয়েন্টের ব্যথা": "জয়েন্টে ব্যথা",
    "জয়েন্ট ব্যথা": "জয়েন্টে ব্যথা",  # common spelling
}

# your greeting helper (kept) — just added a few Bangla words
GREETINGS = {
    "hi", "hello", "hey", "yo", "hola", "hi there", "hello there",
    "assalamualaikum", "as-salamu alaykum", "salam", "good morning",
    "good afternoon", "good evening", "start", "start again", "restart",
    # Bangla
    "হাই", "হেলো", "সালাম", "আসসালামু আলাইকুম", "শুভ সকাল", "শুভ অপরাহ্ন", "শুভ সন্ধ্যা",
}

def _is_greeting(text: str) -> bool:
    t = normalize(text)
    return t in GREETINGS or re.fullmatch(r"(hi|hello|hey|yo)[!. ]*", t or "") is not None

class Engine:
    # Added Bangla synonyms to Yes/No/Maybe
    YES = {
        "yes", "y", "yeah", "yep", "sure", "correct", "right", "i do", "i have", "affirmative",
        "হ্যাঁ", "হ্যা", "জি", "জ্বী", "ঠিক", "আছে", "আমার আছে"
    }
    NO = {
        "no", "n", "nope", "nah", "negative", "i don't", "i do not", "i havent", "haven't",
        "না", "নাই", "নেই", "আমার নেই",
        # support "none" chips/phrases
        "কিছু নেই", "কিছুই নেই", "কোনোটি নেই", "কোনোটাই নেই", "কোনোটাই না", "কোনোটা নেই",
        "একটাও না", "একটাও নেই",
        "none", "nothing", "none of these", "neither"
    }
    MAYBE = {
        "maybe", "not sure", "unsure", "idk", "dont know", "don't know",
        "হয়তো", "হয়তো", "সম্ভবত", "নিশ্চিত নই", "জানি না"
    }

    def __init__(self, conditions: List[Condition]):
        self.conditions = conditions

        # Build known symptoms from ALL relevant columns (core + discriminator + red_flags + must_not)
        self.known: Set[str] = set()
        self.by_name: Dict[str, Condition] = {c.name: c for c in conditions}
        self.sym2cond: Dict[str, Set[str]] = {}

        for c in conditions:
            all_syms = set(c.core_symptoms)
            all_syms.update(getattr(c, "discriminator_symptoms", []) or [])
            all_syms.update(getattr(c, "red_flags", []) or [])
            all_syms.update(getattr(c, "must_not", []) or [])

            for s in all_syms:
                s_norm = normalize(s)
                if s_norm:
                    self.known.add(s_norm)
                    self.sym2cond.setdefault(s_norm, set()).add(c.name)

        # Collect symptom-level synonyms from CSV (k=v pairs)
        self.sym_aliases: Dict[str, str] = {}
        for c in conditions:
            for k, v in (c.synonyms or {}).items():
                self.sym_aliases[normalize(k)] = normalize(v)

        # Negation lexicon (BN + EN) — removed the accidental positive "হচ্ছে"
        self.NEGATIONS: Set[str] = {
            "না", "নেই", "হয়নি", "হয়নি", "করিনি", "করছি না",
            "হচ্ছে না", "হচ্ছেনা", "নাই",
            "no", "not", "dont", "don't", "didnt", "didn't", "havent", "haven't", "without",
        }

    def _canon(self, s: str) -> str:
        """Map a symptom through CSV-provided synonyms to a canonical form."""
        s = normalize(s)
        return self.sym_aliases.get(s, s)

    def _has_negation_near(self, tokens: List[str], idx: int, window: int = 3) -> bool:
        start = max(0, idx - window)
        end = min(len(tokens), idx + window + 1)
        win = set(tokens[start:end])
        return any(neg in win for neg in self.NEGATIONS)

    def extract_with_polarity(self, text: str) -> Tuple[Set[str], Set[str]]:
        """
        Returns (positives, negatives) for symptoms detected in `text`,
        using a small window-based negation detection around matched tokens.
        Robust for multi-word phrases (uses regex span -> token index).
        """
        t = normalize(text)
        tokens = t.split()

        # 1) Alias hits (manual ALIASES -> canonical)
        alias_hits: Set[Tuple[str, Tuple[int, int]]] = set()
        for k, v in ALIASES.items():
            for m in re.finditer(rf"(?<!\w){re.escape(k)}(?!\w)", t):
                alias_hits.add((self._canon(v), m.span()))

        # 2) Exact symptom hits (from CSV-known)
        exact_hits: Set[Tuple[str, Tuple[int, int]]] = set()
        for s in sorted(self.known, key=len, reverse=True):
            for m in re.finditer(rf"(?<!\w){re.escape(s)}(?!\w)", t):
                exact_hits.add((self._canon(s), m.span()))

        # 3) First occurrence token index per candidate
        first_pos: Dict[str, int] = {}
        for cand, (start, _) in (alias_hits | exact_hits):
            idx = t[:start].count(" ")
            if cand in first_pos:
                first_pos[cand] = min(first_pos[cand], idx)
            else:
                first_pos[cand] = idx

        positives: Set[str] = set()
        negatives: Set[str] = set()
        for cand, idx in first_pos.items():
            if self._has_negation_near(tokens, idx):
                negatives.add(cand)
            else:
                positives.add(cand)

        return positives, negatives

    def label(self, s: str) -> str:
        return FRIENDLY.get(s, s)

    def extract(self, text: str) -> Set[str]:
        t = normalize(text)
        out: Set[str] = set()

        # 1) Alias hits (manual ALIASES -> canonical)
        for k, v in ALIASES.items():
            if re.search(rf"(?<!\w){re.escape(k)}(?!\w)", t):
                out.add(self._canon(v))

        # 2) Exact symptom hits (CSV-known)
        for s in sorted(self.known, key=len, reverse=True):
            if s and re.search(rf"(?<!\w){re.escape(s)}(?!\w)", t):
                out.add(self._canon(s))

        return out

    def is_yes(self, text: str) -> bool:
        t = normalize(text)
        return any(x in t for x in self.YES)

    def is_no(self, text: str) -> bool:
        t = normalize(text)
        return any(x in t for x in self.NO)

    def is_maybe(self, text: str) -> bool:
        t = normalize(text)
        return any(x in t for x in self.MAYBE)

    def score(self, confirmed, ruled_out, maybe):
        scores = []
        for c in self.conditions:
            if c.name in ruled_out or not c.core_symptoms:
                continue
            if c.only_set:
                if any(sym not in c.only_set for sym in confirmed):
                    continue

            core = set(c.core_symptoms)
            conf = core & confirmed
            mayb = core & maybe

            # base weights: 1.0 each (can be overridden by per-condition weights)
            def w(sym: str) -> float:
                return c.weights.get(sym, 1.0)

            conf_w = sum(w(s) for s in conf)
            mayb_w = sum(w(s) for s in mayb)

            # discriminator bonus / must_not penalty (and hard rule-out)
            discr_set = set(getattr(c, "discriminator_symptoms", []) or [])
            mustnot_set = set(getattr(c, "must_not", []) or [])

            # HARD RULE-OUT: if any must_not is confirmed, skip this condition
            if mustnot_set & confirmed:
                continue

            discr_conf = len(discr_set & confirmed)
            discr_mayb = len(discr_set & maybe)

            score = 0.0
            if conf_w > 0:
                score += conf_w
                score += 0.5 * mayb_w
                score += 2.0 * discr_conf
                score += 0.5 * discr_mayb

                # tiny stability boost if any discriminator matched
                if discr_conf > 0:
                    score += 0.05

                scores.append((c.name, score))

        # deterministic tie-break: score → discr_conf → coverage → shorter core → name
        def _tb(item):
            name, sc = item
            cond = self.by_name[name]
            coverage = len(set(cond.core_symptoms) & confirmed) / max(1, len(cond.core_symptoms))
            discr_hit = len(set(getattr(cond, "discriminator_symptoms", []) or []) & confirmed)
            return (sc, discr_hit, coverage, -len(cond.core_symptoms), name)

        scores.sort(key=_tb, reverse=True)
        return scores

    # NEW in your version (kept as-is)
    def matching_conditions(self, seed: Set[str]) -> List[str]:
        if not seed:
            return [c.name for c in self.conditions]
        out: List[str] = []
        for c in self.conditions:
            if seed.issubset(set(c.core_symptoms)):
                out.append(c.name)
        return out

    # UPDATED: allow k=None to return ALL remaining candidate symptoms
    def next_batch(self, state: TriageState, k: Optional[int] = 3) -> List[str]:
        seed = state.confirmed or set()
        candidates = self.matching_conditions(seed)
        if not candidates:
            return []

        # collect discriminators and red flags across current candidates
        discr_pool: Set[str] = set()
        red_pool: Set[str] = set()
        for name in candidates:
            c = self.by_name[name]
            for s in getattr(c, "discriminator_symptoms", []) or []:
                discr_pool.add(s)
            for s in getattr(c, "red_flags", []) or []:
                red_pool.add(s)

        freq: Dict[str, int] = {}
        for name in candidates:
            c = self.by_name[name]
            for s in c.core_symptoms:
                if (
                    s not in state.confirmed
                    and s not in state.denied
                    and s not in state.asked
                    and s not in state.maybe
                ):
                    base = 1
                    if s in discr_pool:
                        base += 1
                    if s in red_pool:
                        base += 2
                    freq[s] = freq.get(s, 0) + base

        if not freq:
            return []

        remaining = sorted(freq.items(), key=lambda kv: (-kv[1], len(kv[0]), kv[0]))
        if k is None:
            return [sym for sym, _ in remaining]
        return [sym for sym, _ in remaining[:k]]


class SymptomBot:
    def __init__(self, engine: Engine):
        self.e = engine
        self.s = TriageState()
        self.started = False
        self.finished = False
        self.THANKS = {"thanks", "thank you", "thx", "ty", "appreciate it", "many thanks",
                       "ধন্যবাদ", "ধন্যবাদান্তে", "থম্যাংকস"}
        self.BYES = {"bye", "goodbye", "see you", "take care", "okay bye", "ok bye",
                     "বিদায়", "আবার দেখা হবে", "ঠিক আছে, বিদায়"}

    def reset(self):
        self.s = TriageState()
        self.started = False
        self.finished = False

    def greet(self) -> str:
        return INTRO

    def _is_thanks(self, text: str) -> bool:
        t = normalize(text)
        return any(k in t for k in self.THANKS)

    def _is_bye(self, text: str) -> bool:
        t = normalize(text)
        return any(k in t for k in self.BYES)

    def _closing(self) -> str:
        return "স্বাগতম! 😊 নিজের যত্ন নিন, কোনো উপসর্গ হলে জানাবেন।"

    # --- NEW: make latest message win across confirmed/denied/maybe ---
    def _apply_polarity_updates(self, pos: Set[str], neg: Set[str]) -> None:
        for s in pos:
            self.s.denied.discard(s)
            self.s.maybe.discard(s)
            self.s.confirmed.add(s)
        for s in neg:
            self.s.confirmed.discard(s)
            self.s.maybe.discard(s)
            self.s.denied.add(s)

    # --- NEW: inline (comma-separated) question formatter ---
    def _list_inline(self, syms: List[str]) -> str:
        # show pretty labels, comma-separated, single line
        return ", ".join(self._friendly_q(s).rstrip("?") for s in syms)

    def _is_generic_symptom(self, s: str) -> bool:
        # Expand this list as needed
        generic = {
            "জ্বর", "পেট ব্যথা", "মাথাব্যথা", "শরীর ব্যথা",
            "কাশি", "সর্দি", "গলা ব্যথা"
        }
        return s in generic   

    def handle(self, user_text: str) -> str:
        if not self.started:
            self.started = True

        # If conversation already concluded
        if self.finished:
            if self._is_thanks(user_text) or self._is_bye(user_text):
                return self._closing()
            # your greeting restart (kept)
            if _is_greeting(user_text):
                self.reset()
                self.started = True
                return self.greet()
            found_after = self.e.extract(user_text)
            if found_after:
                self.reset()
                self.started = True
                self.s.confirmed.update(found_after)
                return self._continue()
            return self._closing()

        # greeting up front (kept)
        if _is_greeting(user_text):
            self.reset()
            self.started = True
            return self.greet()

        # Handle pending batch
        if self.s.pending_batch:
            result = self._ingest_answers(user_text, self.s.pending_batch)
            self.s.asked.update(result["resolved"])
            self.s.pending_batch = []
            return self._continue()

        # Free text ingestion (negation-aware) + echo guard; falls back to old path if nothing found
        pos, neg = self.e.extract_with_polarity(user_text)

        def _likely_echo(txt: str, found_syms: Set[str]) -> bool:
            # looks like bot’s own overview/question text
            t = normalize(txt)
            echo_markers = (
                "ধন্যবাদ। আপনার বলা উপসর্গ",
                "বলবেন কি—",
                "আরও জানাবেন কি—",
                "সারাংশ বলার আগে"
            )
            has_markers = any(m in t for m in echo_markers) or ("•" in txt) or ("?" in txt)
            # if many symptoms appear together in a UI-like text, ignore it
            return has_markers and len(found_syms) >= 3

        found_all = pos | neg
        if found_all and _likely_echo(user_text, found_all):
            # ignore bot-echo text entirely
            pass
        elif pos or neg:
            # last-write-wins updates
            self._apply_polarity_updates(pos, neg)
        else:
            # Legacy behavior: try your original extractor
            found = self.e.extract(user_text)
            if found:
                self.s.confirmed.update(found)
            elif not self.s.confirmed:
                if self._is_thanks(user_text) or self._is_bye(user_text):
                    return self._closing()
                # NEW: friendly Bangla fallback for unrecognized / out-of-scope input
                if self._looks_unrecognized(user_text):
                    return NOT_READY
                return CLARIFY

        return self._continue()

    def _ingest_answers(self, text: str, batch: List[str]) -> Dict[str, Set[str]]:
        resolved: Set[str] = set()
        confirmed: Set[str] = set()
        denied: Set[str] = set()
        maybe: Set[str] = set()

        # YES → mark whole batch confirmed
        if self.e.is_yes(text):
            confirmed.update(batch)
            resolved.update(batch)
            for s in batch:
                self.s.denied.discard(s)
                self.s.maybe.discard(s)
            self.s.confirmed.update(batch)
            return {"confirmed": set(confirmed), "denied": set(), "maybe": set(), "resolved": set(resolved)}

        # NO → mark whole batch denied
        if self.e.is_no(text):
            denied.update(batch)
            resolved.update(batch)
            for s in batch:
                self.s.confirmed.discard(s)
                self.s.maybe.discard(s)
            self.s.denied.update(batch)
            return {"confirmed": set(), "denied": set(denied), "maybe": set(), "resolved": set(resolved)}

        # MAYBE → mark whole batch maybe
        if self.e.is_maybe(text):
            maybe.update(batch)
            resolved.update(batch)
            for s in batch:
                self.s.confirmed.discard(s)
                self.s.denied.discard(s)
            self.s.maybe.update(batch)
            return {"confirmed": set(), "denied": set(), "maybe": set(maybe), "resolved": set(resolved)}

        # Parse explicit mentions with polarity (batch-scoped)
        pos, neg = self.e.extract_with_polarity(text)
        for s in batch:
            if s in pos:
                confirmed.add(s)
                resolved.add(s)
            elif s in neg:
                denied.add(s)
                resolved.add(s)
        # enact updates consistently
        self._apply_polarity_updates(confirmed, denied)

        # --- Final fallback for "none / কিছু নেই" phrases ---
        t = normalize(text)
        none_markers = {
            "কিছু নেই", "কিছুই নেই", "কোনোটি নেই", "কোনোটাই নেই", "কোনোটাই না", "কোনোটা নেই",
            "একটাও না", "একটাও নেই", "none", "nothing", "none of these", "neither"
        }
        if not (confirmed or denied or maybe) and any(m in t for m in none_markers):
            denied.update(batch)
            resolved.update(batch)
            for s in batch:
                self.s.confirmed.discard(s)
                self.s.maybe.discard(s)
            self.s.denied.update(batch)
            return {"confirmed": set(), "denied": set(denied), "maybe": set(), "resolved": set(resolved)}

        # Return what we actually processed (don’t silently drop)
        return {"confirmed": set(confirmed), "denied": set(denied), "maybe": set(maybe), "resolved": set(resolved)}

    def _any_red_flags_confirmed(self) -> List[str]:
        """
        Return a sorted list of any red-flag symptoms that the user has already confirmed.
        These come from the `red_flags` column of the CSV (if present).
        """
        confirmed = self.s.confirmed
        flags: Set[str] = set()

        for c in self.e.conditions:
            # get red_flags safely even if not present
            for rf in getattr(c, "red_flags", []) or []:
                if rf in confirmed:
                    flags.add(rf)

        return sorted(flags)



    def _looks_unrecognized(self, text: str) -> bool:
        t = normalize(text)
        no_match = (
            not self.e.extract(text) and
            not any([self.e.is_yes(t), self.e.is_no(t), self.e.is_maybe(t)])
        )

        return (not _is_greeting(text)) and (not self._is_thanks(text)) and (not self._is_bye(text)) and no_match  


    def _overview(self) -> Optional[str]:
        ranked = self.e.score(self.s.confirmed, self.s.ruled_out, self.s.maybe)
        if not ranked:
            return None
        names = [n for n, _ in ranked[:3]]
        bullets = []
        for n in names:
            c = self.e.by_name[n]
            hallmarks = [s for s in c.core_symptoms if s not in self.s.confirmed][:2]
            if hallmarks:
                bullets.append(f"• {c.name} — প্রায়ই থাকে {', '.join(hallmarks)}")
            else:
                bullets.append(f"• {c.name}")
        # ask ALL distinguishing symptoms, inline
        batch = self.e.next_batch(self.s, k=None)
        if batch:
            self.s.pending_batch = batch
            inline = self._list_inline(batch)
            return (
                "ধন্যবাদ। আপনার বলা উপসর্গ অনেক কারণে হতে পারে। সাধারণ কয়েকটি হল:\n"
                + "\n".join(bullets)
                + "\n\nযেগুলো **আছে** সেগুলো নির্বাচন/লিখে পাঠান (একাধিক বাছাই করা যাবে): "
                + inline + "?"
            )
        return "ধন্যবাদ। আপনার বলা উপসর্গ অনেক কারণে হতে পারে। সাধারণ কয়েকটি হল:\n" + "\n".join(bullets)

    def _friendly_q(self, sym: str) -> str:
        label = self.e.label(sym)
        # keep symptom text as-is (CSV-driven), just add Bangla question mark style
        return f"{label[0].upper() + label[1:]}?"

    def _continue(self) -> str:
        # NEW: red-flag notice (non-blocking; we still continue)
        rfs = self._any_red_flags_confirmed()
        redflag_notice = ""
        if rfs:
            redflag_notice = (
                "⚠️ কিছু সতর্কতার লক্ষণ দেখা গেছে: " + ", ".join(rfs) +
                " — দ্রুত চিকিৎসকের পরামর্শ নিন।\n\n"
            )

        if not self.s.overview_shown and self.s.confirmed:
            self.s.overview_shown = True
            ov = self._overview()
            if ov:
                return redflag_notice + ov

        # ask ALL remaining candidate symptoms, inline
        batch = self.e.next_batch(self.s, k=None)
        if batch:
            self.s.pending_batch = batch
            inline = self._list_inline(batch)
            return redflag_notice + "যেগুলো **আছে** সেগুলো নির্বাচন/লিখুন (একাধিক বাছাই করা যাবে): " + inline + "?"

        ranked = self.e.score(self.s.confirmed, self.s.ruled_out, self.s.maybe)

        # --- finalize immediately if any "only" condition is fully satisfied ---
        for cname, cobj in self.e.by_name.items():
            only_set = getattr(cobj, "only_set", set()) or set()
            if only_set and only_set.issubset(self.s.confirmed):
                return redflag_notice + self._finalize(cobj)

        # If nothing confirmed, don't try to predict
        if not self.s.confirmed:
            return redflag_notice + (
                "আপনার কোনো মূল উপসর্গ নিশ্চিত হয়নি, তাই সম্ভাব্য রোগ নির্ধারণ করা যাচ্ছে না। "
                "যে উপসর্গটি সবচেয়ে বেশি বিরক্ত করছে, সেটি লিখে জানান।"
            )

        # --- GUARD: ranked may be empty after denials/none-of-these ---
        if not ranked:
            # keep the conversation open (do NOT finish); ask for a main symptom again
            return redflag_notice + (
                "এখনো সম্ভাব্য অবস্থাটি বের করা যায়নি। যে উপসর্গটি সবচেয়ে বেশি বিরক্ত করছে, "
                "সেটি লিখে জানান (যেমন—'জ্বর', 'কাশি', 'পেট ব্যথা')."
            )

        best_name, best_score = ranked[0]
        best = self.e.by_name[best_name]

        # Emergency override
        emergency = {"Snake Bite", "Burn", "বার্ন", "পোড়া"}
        if best.name in emergency:
            return redflag_notice + self._finalize(best)

        # If there is a close runner-up, ask distinguishing questions first
        alt = ranked[1] if len(ranked) > 1 else None
        if alt and alt[1] > 0:
            alt_name, alt_score = alt
            margin = best_score - alt_score
            MARGIN = 1.0  # tweak threshold

            if margin < MARGIN:
                alt_cond = self.e.by_name[alt_name]
                candidates: List[str] = []
                for sym in alt_cond.core_symptoms:
                    if (
                        sym not in best.core_symptoms
                        and sym not in self.s.confirmed
                        and sym not in self.s.denied
                        and sym not in self.s.asked
                        and sym not in self.s.maybe
                    ):
                        candidates.append(sym)
                    if len(candidates) >= 3:
                        break

                if len(candidates) < 3:
                    for sym in alt_cond.core_symptoms:
                        if (
                            sym not in self.s.confirmed
                            and sym not in self.s.denied
                            and sym not in self.s.asked
                            and sym not in self.s.maybe
                        ):
                            if sym not in candidates:
                                candidates.append(sym)
                        if len(candidates) >= 3:
                            break

                if candidates:
                    self.s.pending_batch = candidates
                    self.s.asked.update(candidates)
                    inline = self._list_inline(candidates)
                    return redflag_notice + "আরও নির্দিষ্ট করতে জানাবেন— " + inline + "?"

        # If we already asked once about its own symptoms, then finalize
        if any(sym in self.s.asked for sym in best.core_symptoms):
            return redflag_notice + self._finalize(best)

        # Optional: quick check from competitors sharing symptoms with best, inline
        compet: Set[str] = set()
        for s in best.core_symptoms:
            compet.update(self.e.sym2cond.get(s, set()))
        compet.discard(best.name)

        candidates = []
        for cname in compet:
            c = self.e.by_name[cname]
            for sym in c.core_symptoms:
                if (
                    sym not in self.s.confirmed
                    and sym not in self.s.denied
                    and sym not in self.s.asked
                    and sym not in self.s.maybe
                    and sym not in best.core_symptoms
                ):
                    candidates.append(sym)
                if len(candidates) >= 3:
                    break
            if len(candidates) >= 3:
                break

        if candidates:
            self.s.pending_batch = candidates
            self.s.asked.update(candidates)
            inline = self._list_inline(candidates)
            return redflag_notice + "সারাংশ বলার আগে একটু চেক করি: " + inline + "?"

        return redflag_notice + self._finalize(best)

    def _finalize(self, cond: Condition) -> str:
        # unchanged logic; only Bangla strings
        crit = getattr(cond, "critical_symptoms", None)
        if isinstance(crit, list):
            crit_len = len(crit)
        elif isinstance(crit, str):
            crit_len = len(split_list(crit))
        else:
            crit_len = len(cond.core_symptoms)

        min_required = 3 if crit_len >= 3 else 1
        confirmed_count = len(set(cond.core_symptoms) & self.s.confirmed)

        # NEW: avoid finalizing on a single generic symptom unless the condition itself is an "only X" single
        if confirmed_count < min_required or (
            len(self.s.confirmed) == 1
            and not cond.only_set
            and any(self._is_generic_symptom(s) for s in self.s.confirmed)
        ):
            extra = self.e.next_batch(self.s, k=3)
            if extra:
                self.s.pending_batch = extra
                inline = self._list_inline(extra)
                return "নিশ্চিত হতে একটু তথ্য আর দরকার। এগুলোর কোনোটা কি আছে? " + inline + "?"
            # If we truly have nothing else to ask, avoid over-confident final
            return (
                "এখনো একটাই সাধারণ উপসর্গ নিশ্চিত হয়েছে, তাই নির্দিষ্ট সিদ্ধান্তে যাওয়া যাচ্ছে না। "
                "আরও উপসর্গ থাকলে জানাবেন।"
            )

        self.finished = True
        return self._summary(cond)

    def _summary(self, cond: Condition) -> str:
        core = ", ".join(cond.core_symptoms) if cond.core_symptoms else "(n/a)"
        lines = [
            f"আপনার দেয়া তথ্য অনুযায়ী **{cond.name}** সম্ভাব্য মনে হচ্ছে।",
        ]
        if cond.description:
            lines.append(f"সংক্ষেপে: {cond.description}")
        lines.append(f"মূল উপসর্গ: {core}।")
        discr_hit = set(cond.discriminator_symptoms or []) & self.s.confirmed
        if discr_hit:
            lines.append("বিশেষ ইঙ্গিত: " + ", ".join(sorted(discr_hit)) + "।")

        if cond.first_aid:
            lines.append(f"প্রাথমিক করণীয়: {cond.first_aid}")
        if cond.when_to_see_doctor:
            lines.append(f"কখন ডাক্তারের কাছে যাবেন: {cond.when_to_see_doctor}")
        if cond.doctor_type:
            lines.append(f"যে ধরনের চিকিৎসক: {cond.doctor_type}")
        lines.append("এটি শুধুই তথ্যগত সহায়তা — সঠিক নির্ণয়/চিকিৎসার জন্য চিকিৎসকের পরামর্শ নিন।")
        return "\n".join(lines)
