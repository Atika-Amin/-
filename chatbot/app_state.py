# app_state.py
from typing import List, Dict
from dataclasses import dataclass, field
from uuid import uuid4

@dataclass
class Thread:
    id: str
    messages: List[Dict] = field(default_factory=list)

THREADS: Dict[str, Thread] = {}  # in-memory demo; swap to SQLite later

def new_thread() -> Thread:
    tid = str(uuid4())
    THREADS[tid] = Thread(id=tid)
    return THREADS[tid]
