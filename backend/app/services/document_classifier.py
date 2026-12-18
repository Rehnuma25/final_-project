from __future__ import annotations

import os
import re
from typing import Any


class DocumentClassifier:
    """Rule-based document classification with an optional local-LLM fallback."""

    LABELS = {
        "financial": "Financial Document",
        "academic_result": "Academic / Student Result Document",
        "news": "News / Article",
        "legal": "Legal Document",
        "medical": "Medical Document",
        "resume": "Resume / CV",
        "general": "General Document",
    }

    KEYWORDS: dict[str, tuple[str, ...]] = {
        "financial": (
            "bank statement", "account number", "account holder", "opening balance",
            "closing balance", "transaction", "debit", "credit", "invoice", "balance",
            "payment", "txn", "amount", "bdt", "usd", "tk", "vendor", "ledger",
            "৳", "ব্যাংক", "লেনদেন", "ব্যালেন্স", "টাকা", "হিসাব",
        ),
        "academic_result": (
            "gpa", "cgpa", "grade", "marks", "roll", "subject", "semester", "result",
            "student", "exam", "transcript", "pass", "fail", "school", "college",
            "university", "teacher", "attendance", "class",
            "ফলাফল", "শিক্ষার্থী", "নম্বর", "রোল", "পরীক্ষা", "বিষয়", "গ্রেড", "ছাত্র", "ছাত্রী",
        ),
        "news": (
            "reported", "according to", "said", "police", "government", "minister",
            "officials", "breaking", "news", "correspondent", "published", "reuters",
            "spokesperson", "told reporters",
            "সংবাদ", "প্রতিবেদন", "জানিয়েছেন", "বলেছেন", "পুলিশ", "সরকার", "প্রতিনিধি",
        ),
        "legal": (
            "agreement", "contract", "clause", "hereby", "party", "court", "plaintiff",
            "defendant", "section", "act", "law", "witness", "jurisdiction",
            "আদালত", "চুক্তি", "ধারা", "আইন", "মামলা",
        ),
        "medical": (
            "patient", "diagnosis", "prescription", "dosage", "doctor", "hospital",
            "symptoms", "treatment", "blood pressure", "lab report",
            "রোগী", "চিকিৎসা", "ওষুধ", "হাসপাতাল", "ডাক্তার",
        ),
        "resume": (
            "curriculum vitae", "resume", "work experience", "skills", "objective",
            "references", "employment", "career summary", "certifications",
        ),
    }

    MIN_HITS = 2
    USE_LLM = os.getenv("CLASSIFIER_USE_LLM", "1") == "1"

    @classmethod
    def _hits(cls, text: str, keywords: tuple[str, ...]) -> int:
        count = 0
        for word in keywords:
            if word.isascii():
                if re.search(rf"\b{re.escape(word)}\b", text):
                    count += 1
            elif word in text:
                count += 1
        return count

    @classmethod
    def _llm_classify(cls, sample: str) -> str | None:
        try:
            from app.services.ollama import OllamaService

            answer = OllamaService.chat(
                system_prompt=(
                    "Classify the document into exactly one label from: "
                    + ", ".join(cls.LABELS)
                    + ". Reply with the label only."
                ),
                user_prompt=sample[:1500],
            )
        except Exception as exc:
            print("[CLASSIFIER] LLM fallback failed:", repr(exc))
            return None

        answer = re.sub(
            r"<think\b[^>]*>.*?</think>", "", str(answer or ""),
            flags=re.IGNORECASE | re.DOTALL,
        ).lower()
        for label in cls.LABELS:
            if label in answer:
                return label
        return None

    @classmethod
    def classify(cls, text: str, filename: str = "") -> dict[str, Any]:
        text = str(text or "").strip()
        if not text:
            return {"type": "general", "label": cls.LABELS["general"],
                    "confidence": 0.0, "method": "empty"}

        hint = re.sub(r"[_\-.]+", " ", str(filename or "")).lower()
        blob = (hint + "\n" + text[:6000]).lower()

        scores = {
            name: cls._hits(blob, words) for name, words in cls.KEYWORDS.items()
        }
        if re.search(r"\bTXN[-\s]?\d+\b", text, re.I):
            scores["financial"] += 2

        ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
        best_name, best = ranked[0]
        second = ranked[1][1] if len(ranked) > 1 else 0

        confident = best >= cls.MIN_HITS and second < best * 0.8
        if confident:
            return {
                "type": best_name,
                "label": cls.LABELS[best_name],
                "confidence": round(best / (best + second + 1), 2),
                "method": "rules",
            }

        if cls.USE_LLM and len(text) > 80:
            label = cls._llm_classify(text)
            if label:
                return {"type": label, "label": cls.LABELS[label],
                        "confidence": 0.6, "method": "llm"}

        if best >= cls.MIN_HITS:
            return {
                "type": best_name,
                "label": cls.LABELS[best_name],
                "confidence": round(best / (best + second + 1), 2),
                "method": "rules_low_confidence",
            }

        return {"type": "general", "label": cls.LABELS["general"],
                "confidence": 0.0, "method": "default"}