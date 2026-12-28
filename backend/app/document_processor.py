"""
Document Processing & Extraction Engine for ManuComply AI.
Supports:
- CSV (.csv)
- Excel (.xlsx, .xls via openpyxl)
- PDF (.pdf via pypdf)
- Images (.jpg, .jpeg, .png via pytesseract if installed, Gemini Vision if API key set, or labelled Demo OCR fallback)
"""
import csv
import io
import re
from datetime import date
from pathlib import Path
from typing import Any, Dict, List, Optional
import openpyxl
from pypdf import PdfReader
from PIL import Image
from app.config import is_gemini_configured
from app.ai_service import extract_document_with_gemini_vision


def _extract_number(raw: Any) -> Optional[float]:
    if raw is None:
        return None
    if isinstance(raw, (int, float)):
        return float(raw)
    s = str(raw).strip()
    if not s or s.lower() in {"n/a", "na", "null", "none", "-", "missing", "tbd"}:
        return None
    m = re.search(r"-?\d+(?:\.\d+)?", s.replace(",", ""))
    return float(m.group(0)) if m else None


def _match_product(text: str, products: List[Dict[str, Any]], hint_product_id: Optional[int] = None) -> Optional[Dict[str, Any]]:
    if hint_product_id:
        for p in products:
            if p["id"] == hint_product_id:
                return p
    low = text.lower()
    best = None
    best_score = 0
    for p in products:
        score = 0
        if p["product_code"].lower() in low:
            score += 10
        if p["name"].lower() in low:
            score += 8
        for word in p["name"].lower().split():
            if len(word) > 3 and word in low:
                score += 2
        for sp in p["specs"]:
            if sp["parameter_name"].lower() in low:
                score += 3
        if score > best_score:
            best_score = score
            best = p
    return best if best_score > 0 else (products[0] if products else None)


def _extract_metadata_from_text(text: str) -> Dict[str, Optional[str]]:
    meta: Dict[str, Optional[str]] = {
        "batch_number": None,
        "inspection_date": None,
        "inspector_name": None,
    }
    batch_m = re.search(r"(?:batch(?:\s*(?:no|number|id))?|lot(?:\s*(?:no|number|id))?)\s*[:=#-]?\s*([A-Za-z0-9_-]{3,40})", text, re.IGNORECASE)
    if batch_m:
        meta["batch_number"] = batch_m.group(1).strip()

    date_m = re.search(r"(?:inspection\s*date|date)\s*[:=#-]?\s*(\d{4}-\d{2}-\d{2}|\d{2}/\d{2}/\d{4})", text, re.IGNORECASE)
    if date_m:
        raw_d = date_m.group(1).strip()
        if "/" in raw_d:
            d, m, y = raw_d.split("/")
            meta["inspection_date"] = f"{y}-{m}-{d}"
        else:
            meta["inspection_date"] = raw_d
    else:
        iso_m = re.search(r"\b(20\d{2}-\d{2}-\d{2})\b", text)
        if iso_m:
            meta["inspection_date"] = iso_m.group(1)

    insp_m = re.search(r"(?:inspector(?:\s*name)?|checked\s*by|tested\s*by)\s*[:=-]\s*([A-Za-z .]{3,50})", text, re.IGNORECASE)
    if insp_m:
        meta["inspector_name"] = insp_m.group(1).strip().splitlines()[0].strip()

    return meta


def _parse_rows_into_kv(rows: List[List[Any]]) -> tuple[Dict[str, str], Dict[str, Optional[float]], str]:
    """Parses tabular rows from CSV or Excel into metadata pairs and parameter measurements."""
    meta_kv: Dict[str, str] = {}
    meas_kv: Dict[str, Optional[float]] = {}
    preview_lines: List[str] = []

    header_idx = None
    param_col = 0
    actual_col = 1

    for idx, row in enumerate(rows):
        cells = [str(c).strip() if c is not None else "" for c in row]
        if not any(cells):
            continue
        preview_lines.append(" | ".join(cells[:6]))
        low_cells = [c.lower() for c in cells]

        if any("parameter" in c or "characteristic" in c or "metric" in c for c in low_cells) and any(
            "actual" in c or "measured" in c or "value" in c or "reading" in c for c in low_cells
        ):
            header_idx = idx
            for ci, c in enumerate(low_cells):
                if "parameter" in c or "characteristic" in c or "metric" in c:
                    param_col = ci
                if "actual" in c or "measured" in c or "reading" in c:
                    actual_col = ci
            continue

        if header_idx is not None and idx > header_idx:
            pname = cells[param_col] if param_col < len(cells) else ""
            aval = cells[actual_col] if actual_col < len(cells) else ""
            if pname:
                meas_kv[pname.lower()] = _extract_number(aval)
        elif len(cells) >= 2 and cells[0]:
            k = cells[0].lower().rstrip(":").strip()
            v = cells[1].strip()
            meta_kv[k] = v
            num = _extract_number(v)
            if num is not None and k not in {"batch", "batch number", "product id", "inspection date", "date"}:
                meas_kv[k] = num

    return meta_kv, meas_kv, "\n".join(preview_lines[:25])


def _extract_measurements_from_free_text(text: str, specs: List[Dict[str, Any]]) -> Dict[str, Optional[float]]:
    found: Dict[str, Optional[float]] = {}
    lines = text.splitlines()
    for sp in specs:
        pname = sp["parameter_name"]
        pattern = re.compile(re.escape(pname) + r"[^\n\r\d-]{0,35}(-?\d+(?:\.\d+)?)", re.IGNORECASE)
        val = None
        for line in lines:
            if pname.lower() in line.lower():
                actual_m = re.search(r"(?:actual|measured|reading)\s*[:=-]?\s*(-?\d+(?:\.\d+)?)", line, re.IGNORECASE)
                if actual_m:
                    val = float(actual_m.group(1))
                    break
                if "|" in line:
                    parts = [p.strip() for p in line.split("|")]
                    if len(parts) >= 3:
                        val = _extract_number(parts[2])
                        if val is not None:
                            break
                m = pattern.search(line)
                if m:
                    val = float(m.group(1))
                    break
        found[pname.lower()] = val
    return found


def process_uploaded_document(
    filename: str,
    file_bytes: bytes,
    products: List[Dict[str, Any]],
    hint_product_id: Optional[int] = None,
) -> Dict[str, Any]:
    ext = Path(filename).suffix.lower()
    raw_text = ""
    meta_kv: Dict[str, str] = {}
    meas_kv: Dict[str, Optional[float]] = {}
    warnings: List[str] = []
    ai_mode = "DETERMINISTIC_PARSER"

    if ext == ".csv":
        decoded = file_bytes.decode("utf-8-sig", errors="replace")
        reader = csv.reader(io.StringIO(decoded))
        rows = list(reader)
        meta_kv, meas_kv, raw_text = _parse_rows_into_kv(rows)
        raw_text = decoded[:2000]

    elif ext in {".xlsx", ".xls"}:
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
        sheet = wb.active
        rows = [list(r) for r in sheet.iter_rows(values_only=True)]
        meta_kv, meas_kv, raw_text = _parse_rows_into_kv(rows)

    elif ext == ".pdf":
        reader = PdfReader(io.BytesIO(file_bytes))
        pages_text = []
        for page in reader.pages:
            pages_text.append(page.extract_text() or "")
        raw_text = "\n".join(pages_text).strip()
        if not raw_text:
            warnings.append("PDF contained no selectable text layer (scanned PDF). Please verify or enter fields manually.")

    elif ext in {".jpg", ".jpeg", ".png"}:
        img = Image.open(io.BytesIO(file_bytes))
        w, h = img.size
        mime = "image/png" if ext == ".png" else "image/jpeg"
        ocr_success = False

        try:
            import pytesseract  # type: ignore
            raw_text = pytesseract.image_to_string(img).strip()
            if raw_text:
                ocr_success = True
                ai_mode = "LOCAL_TESSERACT_OCR"
        except Exception:
            pass

        if not ocr_success and is_gemini_configured():
            vision_data = extract_document_with_gemini_vision(file_bytes, mime, products)
            if vision_data:
                ocr_success = True
                ai_mode = "LIVE_GEMINI_VISION"
                raw_text = vision_data.get("raw_text_summary") or f"Gemini Vision extracted image ({w}x{h}px)"
                if vision_data.get("batch_number"):
                    meta_kv["batch number"] = str(vision_data["batch_number"])
                if vision_data.get("inspection_date"):
                    meta_kv["inspection date"] = str(vision_data["inspection_date"])
                if vision_data.get("inspector_name"):
                    meta_kv["inspector"] = str(vision_data["inspector_name"])
                if vision_data.get("product_name"):
                    meta_kv["product name"] = str(vision_data["product_name"])
                for item in vision_data.get("measurements", []):
                    if item.get("parameter_name"):
                        meas_kv[str(item["parameter_name"]).lower()] = _extract_number(item.get("actual_value"))

        if not ocr_success:
            ai_mode = "DEMO_MODE_OCR"
            warnings.append(
                f"Image received ({w}x{h}px). Local Tesseract OCR and GEMINI_API_KEY are not configured, "
                "so DEMO MODE OCR pre-filled a sample inspection template for verification."
            )
            raw_text = (
                f"[DEMO MODE OCR — Image {filename} ({w}x{h}px)]\n"
                "Product: Industrial Steel Shaft (ISS-2026)\n"
                "Batch Number: BATCH-SHAFT-IMG01\n"
                f"Inspection Date: {date.today().isoformat()}\n"
                "Inspector: Karthik Subramanian\n"
                "Diameter: 20.18 mm | Length: 150.20 mm | Hardness: 62 HRC | Surface Roughness: 1.2 μm"
            )
    else:
        raise ValueError(f"Unsupported file type: {ext}")

    combined_search_text = raw_text + "\n" + "\n".join(f"{k}: {v}" for k, v in meta_kv.items())
    matched_product = _match_product(combined_search_text, products, hint_product_id)

    text_meta = _extract_metadata_from_text(combined_search_text)
    batch_number = (
        meta_kv.get("batch number")
        or meta_kv.get("batch no")
        or meta_kv.get("batch")
        or meta_kv.get("lot number")
        or text_meta["batch_number"]
        or ""
    )
    inspection_date = (
        meta_kv.get("inspection date")
        or meta_kv.get("date")
        or text_meta["inspection_date"]
        or date.today().isoformat()
    )
    inspector_name = (
        meta_kv.get("inspector")
        or meta_kv.get("inspector name")
        or meta_kv.get("checked by")
        or text_meta["inspector_name"]
        or ""
    )

    measurements_out = []
    missing_fields = []
    if not batch_number:
        missing_fields.append("Batch Number")
    if not inspector_name:
        missing_fields.append("Inspector Name")

    if matched_product:
        text_meas = _extract_measurements_from_free_text(raw_text, matched_product["specs"])
        for sp in matched_product["specs"]:
            pname = sp["parameter_name"]
            pkey = pname.lower()
            actual = meas_kv.get(pkey)
            if actual is None:
                for mk, mv in meas_kv.items():
                    if pkey in mk or mk in pkey:
                        actual = mv
                        break
            if actual is None:
                actual = text_meas.get(pkey)

            if actual is None:
                missing_fields.append(pname)

            measurements_out.append({
                "parameter_name": pname,
                "actual_value": actual,
                "unit": sp["unit"],
                "expected_spec": sp["expected_spec_display"],
            })

    return {
        "filename": filename,
        "file_type": ext.lstrip(".").upper(),
        "extraction_status": "EXTRACTED_WITH_WARNINGS" if (missing_fields or warnings) else "EXTRACTED",
        "ai_mode": ai_mode,
        "raw_preview": raw_text[:1500],
        "extracted": {
            "product_id": matched_product["id"] if matched_product else None,
            "product_code": matched_product["product_code"] if matched_product else "",
            "product_name": matched_product["name"] if matched_product else "",
            "batch_number": batch_number,
            "inspection_date": inspection_date,
            "inspector_name": inspector_name,
            "notes": f"Extracted from uploaded file: {filename}",
            "measurements": measurements_out,
        },
        "missing_fields": missing_fields,
        "warnings": warnings,
    }
