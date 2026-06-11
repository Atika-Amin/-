from __future__ import annotations

from typing import List, Dict
import time
import json
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from medicine import router as medicine_router
from rag.rag_engine import ask_medical_ai
from fastapi import WebSocket, WebSocketDisconnect
from rag.rag_engine import safe_generate

from emergency_rag.emergency_guidance import router as emergency_router

chat_history: List[Dict[str, str]] = []

app = FastAPI(title="HealthAI RAG Symptom Chatbot API")


@app.middleware("http")
async def log_requests(request: Request, call_next):
    start = time.time()
    body_preview = ""

    try:
        ct = request.headers.get("content-type", "")

        if ct.startswith("multipart/"):
            body_preview = "multipart"
        else:
            raw = await request.body()
            body_preview = raw[:300].decode("utf-8", errors="ignore")

    except Exception:
        body_preview = "<unreadable>"

    print(
        f"[FASTAPI] {request.method} {request.url.path} "
        f"ct={request.headers.get('content-type')} body={body_preview}"
    )

    response = await call_next(request)

    dt_ms = (time.time() - start) * 1000
    print(f"[FASTAPI] -> {response.status_code} in {dt_ms:.1f}ms")

    return response



app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:4000",
        "http://127.0.0.1:4000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.websocket("/bot")
async def websocket_bot(websocket: WebSocket):
    await websocket.accept()

    try:
        while True:
            data = await websocket.receive_text()

            history_for_ai = [
                msg for msg in chat_history[-8:]
                if msg.get("role") == "user"
            ]

            reply = ask_medical_ai(
                user_input=data,
                history=history_for_ai
            )

            chat_history.append({
                "role": "user",
                "text": data
            })

            chat_history.append({
                "role": "assistant",
                "text": reply
            })

            await websocket.send_text(reply)

    except WebSocketDisconnect:
        print("WebSocket disconnected")





class ChatIn(BaseModel):
    message: str


class ChatOut(BaseModel):
    reply: str


@app.get("/")
def root():
    return {
        "ok": True,
        "message": "হ্যালো! 👋 কেমন আছেন"
    }


@app.get("/bot")
def bot_alias():
    return root()


@app.post("/chat", response_model=ChatOut)
def chat(body: ChatIn):

    text = (body.message or "").strip()

    # -----------------------------
    # Small talk / casual replies
    # -----------------------------
    msg = text.lower().strip()

    simple_map = {
        "hi": "হ্যালো! 👋 কেমন আছেন?",
        "hello": "হ্যালো! 👋 কেমন আছেন?",
        "hey": "হ্যালো! 👋 কেমন আছেন?",
        "thanks": "আপনাকে স্বাগতম 🌸",
        "thank you": "আপনাকে স্বাগতম 🌸",
        "ok": "ঠিক আছে 👍",
        "okay": "ঠিক আছে 👍",
        "bye": "ভালো থাকবেন 👋",
        "goodbye": "ভালো থাকবেন 👋"
    }

    if msg in simple_map:
        return ChatOut(
            reply=json.dumps({
                "urgency": "low",
                "confidence": "low",
                "primary": {
                    "title": "",
                    "lines": [simple_map[msg]]
                },
                "understood_symptoms": [],
                "negative_findings": [],
                "possible_conditions": [],
                "follow_up_questions": [],
                "red_flags": [],
                "home_care": [],
                "nextSteps": [],
                "specialists": [],
                "suggested_replies": [
                    "জ্বর ৩ দিন, গলা ব্যথা",
                    "বুকে ব্যথা ও শ্বাসকষ্ট",
                    "পেট ব্যথা ও ডায়রিয়া",
                    "মাথা ঘোরা ও বমিভাব"
                ]
            }, ensure_ascii=False)
        )

    # -----------------------------
    # Empty / unclear input handler
    # -----------------------------
    if len(text.split()) < 2:
        return ChatOut(
            reply=json.dumps({
                "urgency": "low",
                "confidence": "low",
                "primary": {
                    "title": "আরও তথ্য প্রয়োজন",
                    "lines": [
                        "দয়া করে আপনার উপসর্গ একটু বিস্তারিত লিখুন।"
                    ]
                },
                "understood_symptoms": [],
                "negative_findings": [],
                "possible_conditions": [],
                "follow_up_questions": [],
                "red_flags": [],
                "home_care": [],
                "nextSteps": [],
                "specialists": [],
                "suggested_replies": [
                    "জ্বর ৩ দিন, গলা ব্যথা",
                    "বুকে ব্যথা ও শ্বাসকষ্ট",
                    "পেট ব্যথা ও ডায়রিয়া",
                    "মাথা ঘোরা ও বমিভাব"
                ]
            }, ensure_ascii=False)
        )

    # -----------------------------
    # Existing medical AI logic
    # -----------------------------
    try:
        history_for_ai = [
            msg for msg in chat_history[-8:]
            if msg.get("role") == "user"
        ]

        reply = ask_medical_ai(
            user_input=text,
            history=history_for_ai
        )

        chat_history.append({
            "role": "user",
            "text": text
        })

        chat_history.append({
            "role": "assistant",
            "text": reply
        })


        return ChatOut(
            reply=reply
        )

    except Exception:
        fallback = {
            "urgency": "low",
            "confidence": "low",
            "primary": {
                "title": "AI সার্ভার ব্যস্ত",
                "lines": [
                    "বর্তমানে AI সার্ভার ব্যস্ত আছে। একটু পরে আবার চেষ্টা করুন।"
                ]
            },
            "understood_symptoms": [],
            "negative_findings": [],
            "possible_conditions": [],
            "follow_up_questions": [],
            "red_flags": [],
            "home_care": [],
            "nextSteps": [],
            "specialists": [],
            "suggested_replies": [
                "জ্বর ৩ দিন, গলা ব্যথা",
                "বুকে ব্যথা ও শ্বাসকষ্ট",
                "পেট ব্যথা ও ডায়রিয়া",
                "মাথা ঘোরা ও বমিভাব"
            ]
        }

        return ChatOut(
            reply=json.dumps(fallback, ensure_ascii=False)
        )



@app.get("/history")
def get_history():
    return {
        "messages": chat_history
    }


@app.post("/reset")
def reset():
    chat_history.clear()

    return {
        "ok": True
    }

@app.post("/api/chat", response_model=ChatOut)
def api_chat(body: ChatIn):
    return chat(body)

@app.post("/api/reset")
def api_reset():
    return reset()

app.include_router(
    medicine_router,
    prefix="/api"
)

app.include_router(emergency_router)