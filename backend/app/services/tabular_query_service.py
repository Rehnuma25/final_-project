"""
TabularQueryService
-------------------
Exact, rule-based answers for Excel / CSV documents (English + Bangla questions).

Every answer is computed with pandas over the FULL file, never by an LLM.

Public API (same as before, chat_service.py does not need to change):

    TabularQueryService.answer(question, documents) -> dict | None
        {"answer": str, "snippets": {document_id: str}}

    TabularQueryService.columns_hint(documents) -> str | None
    TabularQueryService.all_tabular(documents) -> bool

Supported question types
  - count / how many          (with any mix of filters)
  - average / sum / min / max of a numeric column
  - percentage
  - group-by ("by gender", "each semester", "প্রতিটি প্রোগ্রাম")
  - unique values of a column
  - list rows, top N / bottom N
Filters: categorical values (Male, Online...), Yes/No columns (with negation),
numbers with operators (=, >, >=, <, <=, between ... and ...).
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import pandas as pd


# ----------------------------------------------------------------------
# Column specs: (regex on lower-cased header, short label, aliases)
# Aliases are what the user may type (English + Bangla).
# First matching spec wins, so order matters.
# ----------------------------------------------------------------------
SPECS: list[tuple[str, str, list[str]]] = [
    (r"admission year", "Admission year",
     ["admission year", "admitted", "admission", "ভর্তির বছর", "ভর্তি"]),
    (r"^gender|^sex$", "Gender", ["gender", "sex", "লিঙ্গ"]),
    (r"^age$", "Age", ["age", "years old", "year old", "বছর বয়সী", "বয়স"]),
    (r"h\.?s\.?c|passing year", "H.S.C passing year",
     ["hsc passing year", "hsc year", "hsc", "passing year", "passed", "passing",
      "এইচএসসি", "পাশের বছর", "পাসের বছর"]),
    (r"^program", "Program", ["program", "programme", "department", "প্রোগ্রাম", "বিভাগ"]),
    (r"semester", "Current semester", ["semester", "সেমিস্টার", "সেমিষ্টার"]),
    (r"scholarship", "Meritorious scholarship",
     ["scholarship", "meritorious", "স্কলারশিপ", "বৃত্তি"]),
    (r"transportation", "University transportation",
     ["university transportation", "transportation", "transport", "university bus",
      "bus", "ট্রান্সপোর্ট", "বাস"]),
    (r"hour do you study", "Daily study hours",
     ["study hours", "study hour", "hours of study", "study daily", "daily study",
      "hours study", "study per day", "study time", "study", "পড়ার সময়", "পড়াশোনার সময়"]),
    (r"times do you seat", "Study sittings per day",
     ["seat for study", "sit for study", "times seat", "times sit", "study sessions",
      "sittings", "sessions", "বার পড়তে বসে"]),
    (r"learning mode", "Preferred learning mode",
     ["learning mode", "preferable learning", "learning mode", "লার্নিং মোড"]),
    (r"smart ?phone", "Smart phone",
     ["smart phone", "smartphone", "phone", "স্মার্টফোন", "ফোন"]),
    (r"personal computer", "Personal computer",
     ["personal computer", "computer", "laptop", "pc", "কম্পিউটার", "ল্যাপটপ"]),
    (r"social media", "Daily social media hours",
     ["social media", "সোশ্যাল মিডিয়া", "সোশ্যাল মিডিয়াতে"]),
    (r"english", "English proficiency",
     ["english proficiency", "english", "proficiency", "ইংরেজি"]),
    (r"attendance", "Attendance",
     ["average attendance", "attendance", "উপস্থিতি", "এটেনডেন্স", "অ্যাটেনডেন্স"]),
    (r"probation", "Probation", ["probation", "প্রবেশন", "প্রবেশনে"]),
    (r"suspension", "Suspension",
     ["suspension", "suspended", "সাসপেনশন", "সাসপেন্ড"]),
    (r"consultancy", "Teacher consultancy",
     ["teacher consultancy", "consultancy", "consultation", "কনসালটেন্সি"]),
    (r"skill development", "Daily skill development hours",
     ["skill development", "skill dev", "স্কিল ডেভেলপমেন্ট"]),
    (r"skills do you have", "Skills", ["skills", "skill", "দক্ষতা", "স্কিল"]),
    (r"interested area", "Interested area",
     ["interested area", "interest area", "interested in", "interest", "আগ্রহ"]),
    (r"relationship status", "Relationship status",
     ["relationship status", "marital status", "রিলেশনশিপ স্ট্যাটাস"]),
    (r"co-?curriculum", "Co-curricular activities",
     ["co-curriculum", "co curriculum", "co-curricular", "cocurricular",
      "extracurricular", "extra curricular", "activities", "কো-কারিকুলাম"]),
    (r"living with", "Living with", ["living with", "lives with", "living", "থাকে"]),
    (r"health issue", "Health issues",
     ["health issues", "health issue", "health problem", "health", "স্বাস্থ্য"]),
    (r"sgpa", "Previous SGPA",
     ["previous sgpa", "previous gpa", "sgpa", "আগের sgpa", "এসজিপিএ"]),
    (r"disabilit", "Physical disabilities",
     ["physical disabilities", "disabilities", "disability", "disabled", "প্রতিবন্ধী"]),
    (r"cgpa", "Current CGPA",
     ["current cgpa", "cgpa", "gpa", "সিজিপিএ", "জিপিএ"]),
    (r"credit", "Completed credits",
     ["completed credit", "credits", "credit", "ক্রেডিট"]),
    (r"family income|income", "Monthly family income",
     ["family income", "monthly income", "monthly family income", "income", "আয়"]),
]

# user word -> value (casefolded) that exists in the data
VALUE_SYNONYMS = {
    "boy": "male", "boys": "male", "men": "male", "man": "male",
    "ছেলে": "male", "ছেলেদের": "male", "পুরুষ": "male",
    "girl": "female", "girls": "female", "women": "female", "woman": "female",
    "মেয়ে": "female", "মেয়েদের": "female", "নারী": "female",
    "অনলাইন": "online", "অফলাইন": "offline",
    "বিবাহিত": "married",
}

STOP = {
    "do", "you", "your", "have", "what", "is", "how", "many", "much", "the", "of",
    "in", "any", "with", "whom", "are", "did", "ever", "got", "for", "on", "a", "an",
    "to", "use", "was", "were", "which", "who", "does", "has", "per", "and", "or",
    "id", "no",
}

NEG_EN = {
    "no", "not", "without", "never", "dont", "don't", "doesnt", "doesn't", "didnt",
    "didn't", "havent", "haven't", "hasnt", "hasn't", "isnt", "isn't", "arent",
    "aren't", "cant", "can't", "cannot", "non",
}
CONJ = {"and", "or", "but", "whose", "who", "that", "which", "ও", "এবং", "আর"}

BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")

NUM_RE = r"\d+(?:\.\d+)?"

COUNT_RE = re.compile(
    r"how many|\bcount\b|number of|no\. of|কতজন|কত জন|কয়জন|কয় জন|কতটি|কতটা|কতগুলো|কতগুলি|সংখ্যা|গণনা")
AVG_RE = re.compile(r"\baverage\b|\bmean\b|\bavg\b|গড়")
MAX_RE = re.compile(
    r"\bhighest\b|\bmaximum\b|\bmax\b|\blargest\b|\bbiggest\b|\bgreatest\b|সর্বোচ্চ|সবচেয়ে বেশি|সবচেয়ে বেশী")
MIN_RE = re.compile(
    r"\blowest\b|\bminimum\b|\bmin\b|\bsmallest\b|\bleast\b|সর্বনিম্ন|সবচেয়ে কম")
SUM_RE = re.compile(r"\bsum\b|\btotal\b(?!\s+number)|মোট")
PCT_RE = re.compile(r"percent|percentage|%|শতাংশ|শতকরা|\bratio\b|proportion")
LIST_RE = re.compile(r"\blist\b|\bshow\b|\bwho\b|\bnames?\b|দেখাও|তালিকা|কারা")
UNIQUE_RE = re.compile(r"unique|distinct|different|কী কী|কি কি|কোন কোন")
TOPN_RE = re.compile(r"\b(top|first|best|highest|bottom|lowest|last|worst)\s+(\d+)\b")
TOTAL_WORDS_RE = re.compile(r"students?|rows?|records?|entries|people|persons?|জন|ছাত্র|সারি")

GROUP_BEFORE = re.compile(
    r"(?:\bby|\bper|\beach|\bevery|\bacross|\bgrouped by|\bgroup by|distribution of|"
    r"breakdown of|split of|প্রতিটি|প্রত্যেক(?:টি)?)\s*(?:the\s+)?$")
GROUP_AFTER = re.compile(
    r"^\s*(?:wise|distribution|breakdown|অনুযায়ী|ভিত্তিক|ভিত্তিতে|হিসেবে|হিসাবে|অনুসারে)")

OP_BEFORE = [
    ("ge", re.compile(r"(?:at least|minimum of|minimum|not less than|greater than or equal to|>=|≥)\s*$")),
    ("le", re.compile(r"(?:at most|maximum of|maximum|not more than|up to|less than or equal to|<=|≤)\s*$")),
    ("gt", re.compile(r"(?:more than|greater than|bigger than|higher than|above|over|exceeding|exceeds|beyond|>)\s*$")),
    ("lt", re.compile(r"(?:less than|fewer than|lower than|smaller than|below|under|<)\s*$")),
]
OP_AFTER = [
    ("ge", re.compile(r"^\s*(?:or more|or above|and above|and more|or higher|\+|বা তার বেশি)")),
    ("le", re.compile(r"^\s*(?:or less|or below|and below|or lower|বা তার কম)")),
    ("gt", re.compile(r"^\s*(?:এর\s*|টার\s*)?(?:চেয়ে\s*)?(?:বেশি|উপরে|ঊর্ধ্বে)")),
    ("lt", re.compile(r"^\s*(?:এর\s*)?(?:চেয়ে\s*)?(?:কম|নিচে|নীচে)")),
]
OP_SYMBOL = {"eq": "=", "gt": ">", "ge": ">=", "lt": "<", "le": "<="}
# splits "A, how many B" / "A? B" / "A and how many B" into separate questions
SPLIT_RE = re.compile(
    r"[?؟।;\n]+"
    r"|,\s*(?=(?:and\s+)?(?:how many|count|number of|what|average|avg|mean|sum|total|list|show|"
    r"highest|lowest|maximum|minimum|কতজন|কত জন|কয়জন|কয় জন|গড়|মোট|সর্বোচ্চ|সর্বনিম্ন))"
    r"|\s+(?:and|also|then|আর|এবং|আবার)\s+(?=(?:how many|count|number of|what is|what are|"
    r"average|list|show|কতজন|কত জন|কয়জন))",
    re.IGNORECASE,
)
JUNK_RE = re.compile(
    r"\bans(?:wer)?\s+(?:the\s+)?(?:each|every|all)(?:\s+question)?s?\b"
    r"|\beach\s+question\b|প্রতিটি\s*প্রশ্নের\s*উত্তর\s*দাও",
    re.IGNORECASE,
)


@dataclass
class Col:
    name: str
    label: str
    kind: str                      # num | yesno | cat | text
    aliases: list[str]
    raw: pd.Series
    num: pd.Series | None = None   # numeric values (kind == num)
    norm: pd.Series | None = None  # casefolded text (other kinds)
    display: dict[str, str] = field(default_factory=dict)
    nunique: int = 0
    multi: bool = False


@dataclass
class Mention:
    start: int
    end: int
    col: Col
    group: bool = False


class _Clarify(Exception):
    pass


class TabularQueryService:
    TABULAR_EXT = {".xlsx", ".xls", ".csv"}
    MAX_LIST_ROWS = 20
    MAX_GROUPS = 40
    _cache: dict[tuple[str, float], list[tuple[str, list[Col], pd.DataFrame]]] = {}

    # ------------------------------------------------------------------
    # public
    # ------------------------------------------------------------------
    @classmethod
    def is_tabular(cls, document: Any) -> bool:
        name = str(getattr(document, "filename", "") or "")
        return Path(name).suffix.lower() in cls.TABULAR_EXT

    @classmethod
    def all_tabular(cls, documents: list[Any]) -> bool:
        return bool(documents) and all(cls.is_tabular(d) for d in documents)

    @classmethod
    def columns_hint(cls, documents: list[Any]) -> str | None:
        lines: list[str] = []
        for doc in documents or []:
            if not cls.is_tabular(doc):
                continue
            for sheet, cols, df in cls._load(doc):
                title = f"{doc.filename}" + (f" / {sheet}" if sheet else "")
                lines.append(f"{title}: {len(df)} rows")
                lines.extend(f"- {c.label}" for c in cols)
        return "\n".join(lines) if lines else None

    @classmethod
    def answer(cls, question: str, documents: list[Any]) -> dict[str, Any] | None:
        tabular_docs = [d for d in (documents or []) if cls.is_tabular(d)]
        if not tabular_docs:
            return None

        raw_q = str(question or "")
        bangla = bool(re.search(r"[\u0980-\u09ff]", raw_q))
        parts = cls._split_questions(raw_q)
        multi = len(parts) > 1

        blocks: list[str] = []
        items: list[dict[str, str]] = []
        snippets: dict[int, str] = {}
        first_clarify: str | None = None
        answered = 0

        for number, part in enumerate(parts, start=1):
            q = cls._norm_q(part)
            sections: list[tuple[str, list[str]]] = []
            clarify: str | None = None

            for doc in tabular_docs:
                for sheet, cols, df in cls._load(doc):
                    try:
                        out = cls._answer_table(q, cols, df, bangla)
                    except _Clarify as exc:
                        clarify = clarify or str(exc)
                        continue
                    except Exception as exc:
                        print("[TABULAR] failed:", repr(exc))
                        continue
                    if out is None:
                        continue
                    lines, snippet = out
                    title = str(doc.filename) + (f" / {sheet}" if sheet else "")
                    sections.append((title, lines))
                    key = int(doc.id)
                    snippets[key] = (snippets.get(key, "") + "\n" + snippet).strip()

            if not sections:
                first_clarify = first_clarify or clarify
                if multi:
                    msg = clarify or "- Could not understand this question. Please mention the column name."
                    blocks.append(f"{number}. {part}:\n{msg}")
                    items.append({"title": part, "value": "n/a"})
                continue

            answered += 1
            if len(sections) == 1 and len(tabular_docs) == 1:
                body = "\n".join(sections[0][1])
            else:
                body = "\n\n".join(f"{t}:\n" + "\n".join(l) for t, l in sections)
            blocks.append(f"{number}. {part}:\n{body}" if multi else body)
            items.append(cls._table_item(part, sections[0][1]))

        if answered == 0:
            return {"answer": first_clarify, "snippets": {}} if first_clarify else None

        return {"answer": "\n\n".join(blocks), "snippets": snippets, "items": items}

    @classmethod
    def _split_questions(cls, raw: str) -> list[str]:
        text = JUNK_RE.sub(" ", raw or "")
        pieces = [p.strip(" .,") for p in SPLIT_RE.split(text) if p and p.strip(" .,")]
        pieces = [p for p in pieces if re.search(r"[A-Za-z\u0980-\u09ff0-9]{2,}", p)]
        return pieces or [str(raw or "").strip()]

    @staticmethod
    def _table_item(part: str, lines: list[str]) -> dict[str, str]:
        title = (part[:1].upper() + part[1:]).strip(" .?।")
        for line in lines:
            if line.startswith("- Filter: "):
                title = line[len("- Filter: "):]
                break
        first = lines[0].lstrip("- ").strip() if lines else ""
        m = re.match(r"^(?:Count|মোট সংখ্যা)\s*:\s*(.+)$", first)
        if m:
            value = m.group(1).strip()
        else:
            value = "\n".join(l.lstrip("- ").strip() for l in lines[:15])
        return {"title": title, "value": value}

    # ------------------------------------------------------------------
    # loading
    # ------------------------------------------------------------------
    @classmethod
    def _load(cls, doc: Any) -> list[tuple[str, list[Col], pd.DataFrame]]:
        path = Path(str(getattr(doc, "storage_path", "") or ""))
        if not path.is_file():
            return []
        key = (str(path), path.stat().st_mtime)
        if key in cls._cache:
            return cls._cache[key]

        frames: list[tuple[str, pd.DataFrame]] = []
        if path.suffix.lower() == ".csv":
            try:
                frames.append(("", pd.read_csv(path)))
            except UnicodeDecodeError:
                frames.append(("", pd.read_csv(path, encoding="latin-1")))
        else:
            sheets = pd.read_excel(path, sheet_name=None)
            multi = len(sheets) > 1
            for name, frame in sheets.items():
                frames.append((str(name) if multi else "", frame))

        result = []
        for sheet, frame in frames:
            frame = frame.dropna(how="all")
            frame.columns = [str(c).strip() for c in frame.columns]
            if frame.empty:
                continue
            result.append((sheet, cls._build_cols(frame), frame))
        if len(cls._cache) > 20:
            cls._cache.clear()
        cls._cache[key] = result
        return result

    @classmethod
    def _build_cols(cls, df: pd.DataFrame) -> list[Col]:
        cols: list[Col] = []
        for name in df.columns:
            series = df[name]
            lower = str(name).lower()

            label, aliases = None, None
            for pattern, spec_label, spec_aliases in SPECS:
                if re.search(pattern, lower):
                    label, aliases = spec_label, list(spec_aliases)
                    break
            if aliases is None:
                label = re.sub(r"\s+", " ", str(name).replace("?", "")).strip()
                aliases = cls._auto_aliases(str(name))

            numeric = pd.to_numeric(series, errors="coerce")
            non_null = series.notna().sum()
            if non_null and (
                pd.api.types.is_numeric_dtype(series)
                or numeric.notna().sum() >= 0.9 * non_null
            ):
                cols.append(Col(name, label, "num", aliases, series, num=numeric,
                                nunique=int(numeric.nunique())))
                continue

            text = series.fillna("").astype(str).str.strip()
            norm = text.str.casefold().replace({"n": "no", "y": "yes"})
            values = set(norm[norm != ""].unique())
            display: dict[str, str] = {}
            for nv in values:
                display[nv] = text[norm == nv].value_counts().index[0]

            parts = {
                t.strip() for v in values
                for t in re.split(r"\s*[,;|]\s*", v) if t.strip()
            }
            multi = (
                not (values and values <= {"yes", "no"})
                and any(re.search(r"[,;|]", v) for v in values)
                and 0 < len(parts) <= 80
            )

            if multi:
                kind = "cat"
                display = {}
                for tok in parts:
                    hit = text[text.str.casefold().str.contains(re.escape(tok))]
                    display[tok] = tok.title()
                nunique = len(parts)
            elif values and values <= {"yes", "no"}:
                kind, nunique = "yesno", len(values)
            elif len(values) <= 80:
                kind, nunique = "cat", len(values)
            else:
                kind, nunique = "text", len(values)

            cols.append(Col(name, label, kind, aliases, series, norm=norm,
                            display=display, nunique=nunique, multi=multi))
        return cols

    @staticmethod
    def _auto_aliases(header: str) -> list[str]:
        clean = re.sub(r"[^a-z0-9\u0980-\u09ff ]+", " ", header.lower())
        tokens = [t for t in clean.split() if t not in STOP]
        aliases = []
        if tokens:
            aliases.append(" ".join(tokens))
        aliases.extend(t for t in tokens if len(t) >= 3)
        return list(dict.fromkeys(aliases))

    # ------------------------------------------------------------------
    # question helpers
    # ------------------------------------------------------------------
    @staticmethod
    def _norm_q(question: str) -> str:
        q = question.translate(BN_DIGITS).lower()
        q = re.sub(r"(?<=\d),(?=\d{3}\b)", "", q)
        q = re.sub(r"\bh\.?\s?s\.?\s?c\.?", "hsc", q)
        q = re.sub(r"\bc\.?g\.?p\.?a\.?", "cgpa", q)
        q = re.sub(r"\bs\.?g\.?p\.?a\.?", "sgpa", q)
        return q

    @staticmethod
    def _phrase_iter(q: str, phrase: str):
        phrase = phrase.lower()
        if phrase.isascii():
            pattern = r"(?<![a-z0-9])" + re.escape(phrase) + r"s?(?![a-z0-9])"
        else:
            pattern = re.escape(phrase)
        return re.finditer(pattern, q)

    @classmethod
    def _mentions(cls, q: str, cols: list[Col]) -> list[Mention]:
        cands = []
        for col in cols:
            for alias in col.aliases:
                for m in cls._phrase_iter(q, alias):
                    cands.append((m.start(), m.end(), col))
        cands.sort(key=lambda c: (-(c[1] - c[0]), c[0]))
        taken: list[tuple[int, int]] = []
        out: list[Mention] = []
        for s, e, col in cands:
            if any(s < te and e > ts for ts, te in taken):
                continue
            taken.append((s, e))
            out.append(Mention(s, e, col))
        out.sort(key=lambda m: m.start)
        return out

    @staticmethod
    def _is_negated(q: str, m: Mention) -> bool:
        before = re.findall(r"[^\s,;:()?]+", q[: m.start])[-4:]
        cut = 0
        for i, word in enumerate(before):
            if word in CONJ:
                cut = i + 1
        if any(w in NEG_EN for w in before[cut:]):
            return True
        after = q[m.end: m.end + 18]
        after = re.split(r"\s(?:এবং|ও|আর|and|or)\s|,", after)[0]
        return bool(re.search(r"নেই|নাই|ছাড়া|নয়|\sনা(?:\s|$|\?|।)", after + " "))

    # ------------------------------------------------------------------
    # core
    # ------------------------------------------------------------------
    @classmethod
    def _answer_table(cls, q: str, cols: list[Col], df: pd.DataFrame, bangla: bool):
        mentions = cls._mentions(q, cols)

        # ---- top / bottom N -------------------------------------------------
        top_n, top_dir, q_numbers = None, None, q
        t = TOPN_RE.search(q)
        if t and any(m.col.kind == "num" for m in mentions):
            top_n = int(t.group(2))
            top_dir = "asc" if t.group(1) in {"bottom", "lowest", "last", "worst"} else "desc"
            q_numbers = q[: t.start()] + " " * (t.end() - t.start()) + q[t.end():]

        # ---- group-by columns ----------------------------------------------
        for m in mentions:
            if top_n:
                break
            before = q[max(0, m.start - 30): m.start]
            after = q[m.end: m.end + 25]
            if GROUP_BEFORE.search(before) or GROUP_AFTER.search(after):
                m.group = True

        # ---- numeric filters ------------------------------------------------
        filters: list[tuple[Col, str, Any]] = []   # (col, op, value)
        numeric_mentions = [m for m in mentions if m.col.kind == "num" and not m.group]
        used_mentions: set[int] = set()
        unmatched: list[str] = []

        spans = cls._number_spans(q_numbers)
        for s, e, lo, hi, op in spans:
            target = cls._nearest(numeric_mentions, s, e)
            if target is None:
                unmatched.append(q_numbers[s:e].strip())
                continue
            used_mentions.add(id(target))
            if op == "between":
                filters.append((target.col, "ge", lo))
                filters.append((target.col, "le", hi))
            else:
                filters.append((target.col, op, lo))

        if unmatched:
            names = ", ".join(c.label for c in cols if c.kind == "num")
            raise _Clarify(
                f"- I could not tell which column the number {', '.join(unmatched)} refers to.\n"
                f"- Please mention the column, for example: \"HSC passing year {unmatched[0]}\".\n"
                f"- Numeric columns: {names}."
            )

        # ---- categorical / yes-no filters -----------------------------------
        value_hits = cls._value_hits(q, cols, mentions)
        group_cols = [m.col for m in mentions if m.group]
        yesno_mentions = [
            m for m in mentions if m.col.kind == "yesno" and not m.group
        ]
        seen_yn: set[str] = set()
        for m in yesno_mentions:
            used_mentions.add(id(m))
            if m.col.name in seen_yn:
                continue
            seen_yn.add(m.col.name)
            want = "no" if cls._is_negated(q, m) else "yes"
            filters.append((m.col, "yn", want))

        by_col: dict[str, list[str]] = {}
        for col, nv, _ in value_hits:
            by_col.setdefault(col.name, []).append(nv)
        restricted_group: Col | None = None
        for col_name, values in by_col.items():
            col = next(c for c in cols if c.name == col_name)
            values = list(dict.fromkeys(values))
            if len(values) > 1:
                restricted_group = col
                filters.append((col, "in", values))
            else:
                filters.append((col, "val", values[0]))
        if restricted_group is not None and restricted_group not in group_cols:
            group_cols.append(restricted_group)

        # ---- intent ---------------------------------------------------------
        filter_col_ids = {f[0].name for f in filters}
        target = None
        for m in mentions:
            if (
                m.col.kind == "num"
                and not m.group
                and id(m) not in used_mentions
            ):
                target = m.col
                break

        agg = None
        if target is not None:
            if AVG_RE.search(q):
                agg = "avg"
            elif MAX_RE.search(q):
                agg = "max"
            elif MIN_RE.search(q):
                agg = "min"
            elif SUM_RE.search(q) and not COUNT_RE.search(q):
                agg = "sum"
        is_pct = bool(PCT_RE.search(q))
        is_count = bool(COUNT_RE.search(q))
        is_list = bool(LIST_RE.search(q)) and not is_count
        is_unique = bool(UNIQUE_RE.search(q)) and bool(mentions) and not is_count

        mask = cls._mask(df, filters)
        sub = df[mask]
        total = len(df)
        n = len(sub)
        desc = cls._describe_filters(filters, cols)

        group_cols = [g for g in group_cols]
        lines: list[str] = []
        snippet_head = ([f"Filter: {d}" for d in desc] if desc else ["No filter"])

        # ---- unique values --------------------------------------------------
        if is_unique and not agg:
            col = (group_cols[0] if group_cols else mentions[0].col)
            counts = cls._value_counts(sub, col)
            lines.append(f"- Unique values of {col.label}: {len(counts)}")
            for key, cnt in counts[: cls.MAX_GROUPS]:
                lines.append(f"- {key}: {cnt}")
            return lines, "\n".join(snippet_head + lines)

        # ---- top / bottom N --------------------------------------------------
        if top_n and target is not None:
            data = sub.assign(_v=cls._series(sub, target)).dropna(subset=["_v"])
            data = data.sort_values("_v", ascending=(top_dir == "asc")).head(top_n)
            lines.append(
                f"- {'Top' if top_dir == 'desc' else 'Bottom'} {len(data)} by {target.label}"
                + (f" ({'; '.join(desc)})" if desc else "")
            )
            lines.extend(cls._row_lines(data.drop(columns="_v"), cols, mentions, filters))
            return lines, "\n".join(snippet_head + lines)

        # ---- aggregate (avg / sum / min / max) ------------------------------
        if agg and target is not None:
            lines.extend(cls._aggregate(sub, target, agg, group_cols, cols, desc, bangla))
            return lines, "\n".join(snippet_head + lines)

        # ---- percentage ------------------------------------------------------
        if is_pct and (filters or group_cols):
            if group_cols:
                g = group_cols[0]
                lines.append(f"- Percentage by {g.label}" + (f" ({'; '.join(desc)})" if desc else ""))
                counts = cls._value_counts(sub, g)
                denom = max(n, 1)
                for key, cnt in counts[: cls.MAX_GROUPS]:
                    lines.append(f"- {key}: {cnt / denom * 100:.2f}% ({cnt} of {n})")
            else:
                pct = n / total * 100 if total else 0
                lines.append(f"- Percentage: {pct:.2f}% ({n} of {total} students)")
                lines.append(f"- Filter: {'; '.join(desc)}")
            return lines, "\n".join(snippet_head + lines)

        # ---- group count ----------------------------------------------------
        if group_cols:
            g = group_cols[0]
            counts = cls._value_counts(sub, g)
            if restricted_group is not None and g is restricted_group:
                allowed = {
                    cls._display(g, v) for v in by_col.get(g.name, [])
                }
                counts = [(k, c) for k, c in counts if k in allowed] or counts
            other = [f for f in desc if not f.startswith(g.label)]
            lines.append(
                f"- Count by {g.label}" + (f" ({'; '.join(other)})" if other else "") + ":"
            )
            for key, cnt in counts[: cls.MAX_GROUPS]:
                lines.append(f"- {key}: {cnt}")
            if len(counts) > cls.MAX_GROUPS:
                lines.append(f"- (showing first {cls.MAX_GROUPS} of {len(counts)} groups)")
            lines.append(f"- Total: {sum(c for _, c in counts)}")
            return lines, "\n".join(snippet_head + lines)

        # ---- list rows -------------------------------------------------------
        if is_list and (filters or mentions):
            lines.append(
                f"- Matching rows: {n}" + (f" ({'; '.join(desc)})" if desc else "")
            )
            lines.extend(cls._row_lines(sub.head(cls.MAX_LIST_ROWS), cols, mentions, filters))
            if n > cls.MAX_LIST_ROWS:
                lines.append(f"- Showing first {cls.MAX_LIST_ROWS} of {n} rows.")
            return lines, "\n".join(snippet_head + lines)

        # ---- plain count -----------------------------------------------------
        if filters:
            lines.append(f"- {'মোট সংখ্যা' if bangla else 'Count'}: {n}")
            lines.append(f"- Filter: {'; '.join(desc)}")
            lines.append(f"- Total rows in file: {total}")
            return lines, "\n".join(snippet_head + lines)

        if is_count and TOTAL_WORDS_RE.search(q):
            lines.append(f"- {'মোট সংখ্যা' if bangla else 'Total rows'}: {total}")
            return lines, "\n".join(lines)

        return None

    # ------------------------------------------------------------------
    # filters
    # ------------------------------------------------------------------
    @classmethod
    def _number_spans(cls, q: str):
        """Return (start, end, lo, hi, op) for each numeric condition."""
        spans = []
        taken: list[tuple[int, int]] = []

        for m in re.finditer(
            rf"between\s+({NUM_RE})\s+(?:and|to)\s+({NUM_RE})|"
            rf"({NUM_RE})\s*(?:to|থেকে)\s*({NUM_RE})", q):
            a = m.group(1) or m.group(3)
            b = m.group(2) or m.group(4)
            lo, hi = sorted((float(a), float(b)))
            spans.append((m.start(), m.end(), lo, hi, "between"))
            taken.append((m.start(), m.end()))

        for m in re.finditer(rf"(?<![a-z0-9.]){NUM_RE}(?![a-z0-9])", q):
            if any(m.start() >= ts and m.end() <= te for ts, te in taken):
                continue
            before = q[max(0, m.start() - 30): m.start()]
            after = q[m.end(): m.end() + 25]
            op = "eq"
            for name, rx in OP_BEFORE:
                if rx.search(before):
                    op = name
                    break
            else:
                for name, rx in OP_AFTER:
                    if rx.search(after):
                        op = name
                        break
            spans.append((m.start(), m.end(), float(m.group(0)), None, op))
        spans.sort(key=lambda s: s[0])
        return spans

    @staticmethod
    def _nearest(mentions: list[Mention], s: int, e: int) -> Mention | None:
        best, best_d = None, 46
        for m in mentions:
            d = s - m.end if m.end <= s else (m.start - e if m.start >= e else 0)
            # prefer a mention on the left when distances tie
            if d < best_d or (d == best_d and best is not None and m.end <= s):
                best, best_d = m, d
        return best

    @classmethod
    def _value_hits(cls, q: str, cols: list[Col], mentions: list[Mention]):
        mention_spans = [(m.start, m.end) for m in mentions]
        mentioned = {m.col.name for m in mentions}
        candidates = []  # (start, end, col, norm_value)

        for col in cols:
            if col.kind not in {"cat"}:
                continue
            for nv in col.display:
                if len(nv) < 3 and col.name not in mentioned:
                    continue
                for m in cls._phrase_iter(q, nv):
                    candidates.append((m.start(), m.end(), col, nv))
        for word, nv in VALUE_SYNONYMS.items():
            for col in cols:
                if col.kind == "cat" and nv in col.display:
                    for m in cls._phrase_iter(q, word):
                        candidates.append((m.start(), m.end(), col, nv))

        candidates.sort(key=lambda c: (-(c[1] - c[0]), c[0]))
        taken: list[tuple[int, int]] = []
        chosen: list[tuple[int, int, Col, str]] = []
        for s, e, col, nv in candidates:
            if any(s < te and e > ts for ts, te in taken):
                continue
            if any(s < me and e > ms for ms, me in mention_spans):
                continue
            taken.append((s, e))
            chosen.append((s, e, col, nv))

        # a value found in several columns needs a column mention
        by_span: dict[tuple[int, int], list[tuple[Col, str]]] = {}
        for s, e, col, nv in candidates:
            if (s, e) in {(c[0], c[1]) for c in chosen}:
                by_span.setdefault((s, e), []).append((col, nv))

        hits = []
        for s, e, col, nv in chosen:
            options = by_span.get((s, e), [(col, nv)])
            if len({o[0].name for o in options}) > 1:
                pick = [o for o in options if o[0].name in mentioned]
                if len(pick) != 1:
                    names = ", ".join(sorted({o[0].label for o in options}))
                    raise _Clarify(
                        f"- \"{q[s:e]}\" appears in more than one column ({names}).\n"
                        f"- Please name the column, for example: \"skills {q[s:e]}\"."
                    )
                col, nv = pick[0]
            hits.append((col, nv, (s, e)))

        seen = set()
        unique_hits = []
        for col, nv, span in hits:
            if (col.name, nv) in seen:
                continue
            seen.add((col.name, nv))
            unique_hits.append((col, nv, span))
        return unique_hits

    @classmethod
    def _mask(cls, df: pd.DataFrame, filters) -> pd.Series:
        mask = pd.Series(True, index=df.index)
        for col, op, value in filters:
            if col.kind == "num":
                s = col.num
                if op == "eq":
                    mask &= s == value
                elif op == "gt":
                    mask &= s > value
                elif op == "ge":
                    mask &= s >= value
                elif op == "lt":
                    mask &= s < value
                elif op == "le":
                    mask &= s <= value
            elif op == "yn":
                mask &= col.norm == value
            elif op == "in":
                mask &= cls._text_match(col, value)
            else:  # val
                mask &= cls._text_match(col, [value])
        return mask

    @staticmethod
    def _text_match(col: Col, values: list[str]) -> pd.Series:
        if col.multi:
            out = pd.Series(False, index=col.norm.index)
            for v in values:
                out |= col.norm.str.contains(
                    r"(?:^|[,;|]\s*)" + re.escape(v) + r"\s*(?:[,;|]|$)", regex=True)
            return out
        if col.nunique <= 12:
            return col.norm.isin(values)
        out = pd.Series(False, index=col.norm.index)
        for v in values:
            out |= col.norm.str.contains(re.escape(v), regex=True)
        return out

    @classmethod
    def _describe_filters(cls, filters, cols) -> list[str]:
        out = []
        for col, op, value in filters:
            if col.kind == "num":
                v = int(value) if float(value).is_integer() else value
                out.append(f"{col.label} {OP_SYMBOL[op]} {v}")
            elif op == "yn":
                out.append(f"{col.label} = {'Yes' if value == 'yes' else 'No'}")
            elif op == "in":
                out.append(f"{col.label} = " + " / ".join(cls._display(col, v) for v in value))
            else:
                out.append(f"{col.label} = {cls._display(col, value)}")
        return out

    @staticmethod
    def _display(col: Col, norm_value: str) -> str:
        return col.display.get(norm_value, norm_value.title())

    # ------------------------------------------------------------------
    # output helpers
    # ------------------------------------------------------------------
    @staticmethod
    def _series(df: pd.DataFrame, col: Col) -> pd.Series:
        return col.num.loc[df.index]

    @classmethod
    def _value_counts(cls, df: pd.DataFrame, col: Col) -> list[tuple[str, int]]:
        if col.multi:
            s = (
                col.norm.loc[df.index]
                .str.split(r"\s*[,;|]\s*", regex=True)
                .explode()
                .str.strip()
            )
            counts = s[s != ""].value_counts()
            return [(cls._display(col, k), int(v)) for k, v in counts.items()]

        if col.kind == "num":
            counts = col.num.loc[df.index].value_counts().sort_index()
            return [
                (str(int(k)) if float(k).is_integer() else str(k), int(v))
                for k, v in counts.items()
            ]
        counts = col.norm.loc[df.index].value_counts()
        return [
            (cls._display(col, k) if k else "(blank)", int(v)) for k, v in counts.items()
        ]

    @classmethod
    def _aggregate(cls, sub, target: Col, agg: str, group_cols, cols, desc, bangla):
        names = {"avg": "Average", "sum": "Sum", "min": "Lowest", "max": "Highest"}
        fn = {"avg": "mean", "sum": "sum", "min": "min", "max": "max"}[agg]
        lines: list[str] = []
        suffix = f" ({'; '.join(desc)})" if desc else ""

        def fmt(x) -> str:
            if pd.isna(x):
                return "n/a"
            x = float(x)
            return str(int(x)) if x.is_integer() else f"{x:.2f}"

        if group_cols:
            g = group_cols[0]
            keys = g.num if g.kind == "num" else g.norm
            data = pd.DataFrame({"k": keys.loc[sub.index], "v": target.num.loc[sub.index]})
            data = data.dropna(subset=["v"])
            res = data.groupby("k")["v"].agg([fn, "count"]).sort_values("count", ascending=False)
            lines.append(f"- {names[agg]} {target.label} by {g.label}{suffix}:")
            for key, row in res.head(cls.MAX_GROUPS).iterrows():
                label = cls._display(g, key) if g.kind != "num" else (
                    str(int(key)) if float(key).is_integer() else str(key))
                lines.append(f"- {label}: {fmt(row[fn])} (n={int(row['count'])})")
            return lines

        values = target.num.loc[sub.index].dropna()
        if values.empty:
            return [f"- No {target.label} values found{suffix}."]
        result = getattr(values, fn)()
        lines.append(f"- {names[agg]} {target.label}: {fmt(result)}{suffix}")
        if agg in {"min", "max"}:
            lines.append(f"- Students with this value: {int((values == result).sum())}")
        lines.append(f"- Rows used: {len(values)}")
        return lines

    @classmethod
    def _row_lines(cls, data: pd.DataFrame, cols: list[Col], mentions, filters) -> list[str]:
        chosen: list[Col] = []
        for col, *_ in filters:
            if col not in chosen:
                chosen.append(col)
        for m in mentions:
            if m.col not in chosen:
                chosen.append(m.col)
        for col in cols:
            if len(chosen) >= 6:
                break
            if col not in chosen:
                chosen.append(col)
        chosen = chosen[:8]

        lines = []
        for idx, row in data.iterrows():
            parts = []
            for col in chosen:
                value = row[col.name]
                if isinstance(value, float) and value.is_integer():
                    value = int(value)
                parts.append(f"{col.label}: {value}")
            lines.append(f"- Row {int(idx) + 2}: " + "; ".join(parts))
        return lines