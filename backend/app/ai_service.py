"""
GenAI Integration Service for ManuComply AI.
- Calls Gemini API via HTTPS when GEMINI_API_KEY is configured.
- Falls back cleanly to a clearly labelled DEMO_MODE when no API key is configured.
- NEVER modifies deterministic pass/fail statuses or fabricates measurement data.
"""
import base64
import json
from typing import Dict, Any, List, Optional
import httpx
from app.config import GEMINI_API_KEY, GEMINI_MODEL, is_gemini_configured

GEMINI_ENDPOINT_TEMPLATE = (
    "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
)


def _call_gemini_rest(
    prompt: str,
    system_instruction: str = "",
    response_mime_type: Optional[str] = None,
    inline_image: Optional[Dict[str, str]] = None,
    timeout: float = 30.0,
) -> Optional[str]:
    if not is_gemini_configured():
        return None

    parts = [{"text": prompt}]
    if inline_image:
        parts.append({"inlineData": inline_image})

    payload: Dict[str, Any] = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"temperature": 0.2},
    }
    if system_instruction:
        payload["systemInstruction"] = {"parts": [{"text": system_instruction}]}
    if response_mime_type:
        payload["generationConfig"]["responseMimeType"] = response_mime_type

    url = GEMINI_ENDPOINT_TEMPLATE.format(model=GEMINI_MODEL)
    try:
        with httpx.Client(timeout=timeout) as client:
            resp = client.post(url, params={"key": GEMINI_API_KEY}, json=payload)
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates", [])
            if not candidates:
                return None
            out_parts = candidates[0].get("content", {}).get("parts", [])
            return "".join(p.get("text", "") for p in out_parts).strip()
    except Exception:
        return None


def extract_document_with_gemini_vision(image_bytes: bytes, mime_type: str, product_catalog: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Uses Gemini multimodal API to extract inspection fields from scanned JPG/PNG documents."""
    if not is_gemini_configured():
        return None

    catalog_text = json.dumps(
        [{"id": p["id"], "code": p["product_code"], "name": p["name"], "params": [s["parameter_name"] for s in p["specs"]]} for p in product_catalog],
        indent=2,
    )
    prompt = f"""Extract all manufacturing inspection information visible in this scanned document image.
Match against this product catalog if possible:
{catalog_text}

Return strict JSON with keys:
- product_name (string or null)
- product_code (string or null)
- batch_number (string or null)
- inspection_date (YYYY-MM-DD string or null)
- inspector_name (string or null)
- raw_text_summary (string)
- measurements (array of {{"parameter_name": string, "actual_value": number or null}})

Do not invent values that are not visible in the document."""

    b64 = base64.b64encode(image_bytes).decode("ascii")
    raw = _call_gemini_rest(
        prompt=prompt,
        system_instruction="You are a precise industrial OCR extraction engine. Output valid JSON only.",
        response_mime_type="application/json",
        inline_image={"mimeType": mime_type, "data": b64},
    )
    if not raw:
        return None
    try:
        return json.loads(raw)
    except Exception:
        return None


def _build_demo_deviation_analysis(inspection_context: Dict[str, Any]) -> Dict[str, Any]:
    """Deterministic, truthful DEMO MODE advisory generator grounded strictly in verified measurements."""
    product_name = inspection_context["product_name"]
    batch = inspection_context["batch_number"]
    status = inspection_context["overall_status"]
    measurements = inspection_context["measurements"]

    failed = [m for m in measurements if m["status"] == "FAIL"]
    warnings = [m for m in measurements if m["status"] == "WARNING"]
    missing = [m for m in measurements if m["status"] == "MISSING"]

    root_causes: List[str] = []
    recommendations: List[str] = []

    cause_bank = {
        "Dimensional": "Possible CNC tool wear, fixture misalignment, thermal expansion during machining, or improper offset calibration.",
        "Material Property": "Possible heat-treatment furnace temperature drift, quenching medium inconsistency, or raw alloy batch variance.",
        "Surface Finish": "Possible worn cutting insert, incorrect feed rate/spindle speed, or inadequate coolant delivery during finishing.",
        "Electrical": "Possible solder paste volume variance, reflow oven profile drift, or component placement tolerance shift.",
        "Structural": "Possible wall-thickness eccentricity during extrusion/rolling or inconsistent hydro-pressure forming parameters.",
        "Missing Documentation": "Incomplete metrology log transfer or unrecorded gauge reading during shop-floor inspection.",
    }

    action_bank = {
        "Dimensional": "Quarantine affected lot, perform 100% CMM/micrometer verification on adjacent units, and recalibrate CNC tool offsets.",
        "Material Property": "Verify heat-treatment batch logs, re-test Rockwell/tensile coupons on 3 additional samples, and review mill test certificate.",
        "Surface Finish": "Inspect cutting insert edge wear, verify profilometer calibration, and evaluate re-polishing rework feasibility.",
        "Electrical": "Run Automated Optical Inspection (AOI) and X-ray solder joint check on remaining boards in this batch.",
        "Structural": "Perform ultrasonic thickness scan and pressure hold verification across 10% sampling of the production lot.",
        "Missing Documentation": "Hold batch release until the missing parameter is physically measured with calibrated instrumentation and re-validated.",
    }

    if status == "PASS" and not warnings:
        summary = (
            f"[DEMO MODE — Simulated AI Summary] Batch {batch} of {product_name} passed all "
            f"{len(measurements)} verified specification checks with zero out-of-tolerance deviations. "
            f"Data is ready for Quality Manager review."
        )
        root_causes.append("No non-conformities detected across verified specification parameters.")
        recommendations.append("Proceed with standard Quality Manager sign-off and retain calibration traceability logs.")
        deviation_notes = "All measured values fall comfortably inside defined specification bounds."
    elif status == "PASS" and warnings:
        warn_names = ", ".join(w["parameter_name"] for w in warnings)
        summary = (
            f"[DEMO MODE — Simulated AI Summary] Batch {batch} of {product_name} passed all deterministic limits, "
            f"however borderline measurements were detected on: {warn_names}. Proactive process monitoring is advised."
        )
        for w in warnings:
            c = cause_bank.get(w["defect_category"], "Gradual process drift approaching control limits.")
            if c not in root_causes:
                root_causes.append(f"{w['parameter_name']}: {c}")
        recommendations.append(f"Review Statistical Process Control (SPC) trend for {warn_names} before next production shift.")
        recommendations.append("Check gauge zeroing and tool wear status during preventive maintenance.")
        deviation_notes = "Borderline parameters detected near specification edges: " + "; ".join(w["explanation"] for w in warnings)
    else:
        issue_parts = []
        if failed:
            issue_parts.append(f"{len(failed)} failed parameter(s): " + ", ".join(f["parameter_name"] for f in failed))
        if missing:
            issue_parts.append(f"{len(missing)} missing measurement(s): " + ", ".join(m["parameter_name"] for m in missing))
        summary = (
            f"[DEMO MODE — Simulated AI Summary] Batch {batch} of {product_name} returned {status} status "
            f"with {'; '.join(issue_parts)}. Automated release is blocked pending corrective action and Quality Manager disposition."
        )
        seen_cats = set()
        for item in failed + missing:
            cat = item["defect_category"]
            if cat not in seen_cats:
                seen_cats.add(cat)
                root_causes.append(f"[{cat}] {cause_bank.get(cat, 'Process parameter variation outside control window.')}")
                recommendations.append(action_bank.get(cat, "Conduct root-cause investigation and additional sampling inspection."))
        if warnings:
            recommendations.append(
                "Also monitor borderline parameter(s): " + ", ".join(w["parameter_name"] for w in warnings) + "."
            )
        deviation_notes = " | ".join(item["explanation"] for item in (failed + missing))

    return {
        "ai_mode": "DEMO_MODE",
        "summary": summary,
        "root_causes": root_causes,
        "recommendations": recommendations,
        "deviation_notes": deviation_notes,
    }


def generate_deviation_analysis(inspection_context: Dict[str, Any]) -> Dict[str, Any]:
    """Generates plain-language explanation, root causes, and corrective actions using Gemini API or DEMO MODE."""
    if not is_gemini_configured():
        return _build_demo_deviation_analysis(inspection_context)

    system_instruction = (
        "You are ManuComply AI, a senior Manufacturing Quality Assurance Engineer. "
        "You receive DETERMINISTICALLY VALIDATED inspection results. "
        "NEVER alter or contradict the provided pass/fail statuses, NEVER fabricate measurements or regulatory certifications "
        "(such as ISO/BIS compliance), and NEVER approve a failed batch. "
        "Output strict JSON with keys: summary (string), root_causes (array of strings), "
        "recommendations (array of strings), deviation_notes (string)."
    )
    prompt = (
        "Analyze the following verified manufacturing inspection record and explain any deviations in clear, "
        "practical engineering language:\n\n"
        + json.dumps(inspection_context, indent=2)
    )
    raw = _call_gemini_rest(
        prompt=prompt,
        system_instruction=system_instruction,
        response_mime_type="application/json",
    )
    if raw:
        try:
            parsed = json.loads(raw)
            return {
                "ai_mode": "LIVE_GEMINI",
                "summary": str(parsed.get("summary", "")).strip(),
                "root_causes": [str(x) for x in parsed.get("root_causes", [])][:6],
                "recommendations": [str(x) for x in parsed.get("recommendations", [])][:6],
                "deviation_notes": str(parsed.get("deviation_notes", "")).strip(),
            }
        except Exception:
            pass

    fallback = _build_demo_deviation_analysis(inspection_context)
    fallback["summary"] = fallback["summary"].replace(
        "[DEMO MODE — Simulated AI Summary]",
        "[DEMO MODE — Gemini API Unavailable Fallback]",
    )
    return fallback


def answer_quality_question(
    inspection_context: Dict[str, Any],
    user_message: str,
    history: List[Dict[str, str]],
) -> Dict[str, Any]:
    """Answers manufacturing compliance questions grounded strictly in the selected inspection record."""
    disclaimer = (
        "AI advisory output only — verified numerical validation and Quality Manager sign-off govern release decisions."
    )

    if is_gemini_configured():
        system_instruction = (
            "You are the ManuComply AI Quality Inspection Assistant. "
            "Answer the user's question strictly using ONLY the provided verified inspection record. "
            "Do NOT invent measurements, batch numbers, standards, or inspection results. "
            "If requested information is not present in the record, explicitly say that it is unavailable in the inspection record. "
            "Keep responses structured, practical, and concise."
        )
        history_block = "\n".join(f"{h['role'].upper()}: {h['content']}" for h in history[-6:])
        prompt = (
            f"VERIFIED INSPECTION RECORD (JSON):\n{json.dumps(inspection_context, indent=2)}\n\n"
            f"CONVERSATION HISTORY:\n{history_block}\n\n"
            f"USER QUESTION:\n{user_message}"
        )
        reply = _call_gemini_rest(prompt=prompt, system_instruction=system_instruction)
        if reply:
            return {
                "reply": reply,
                "ai_mode": "LIVE_GEMINI",
                "grounded_inspection_code": inspection_context["inspection_code"],
                "disclaimer": disclaimer,
            }

    q = user_message.lower().strip()
    code = inspection_context["inspection_code"]
    product = inspection_context["product_name"]
    batch = inspection_context["batch_number"]
    overall = inspection_context["overall_status"]
    approval = inspection_context["approval_status"]
    ms = inspection_context["measurements"]
    failed = [m for m in ms if m["status"] == "FAIL"]
    warnings = [m for m in ms if m["status"] == "WARNING"]
    missing = [m for m in ms if m["status"] == "MISSING"]
    passed = [m for m in ms if m["status"] == "PASS"]

    prefix = f"**[DEMO MODE — Simulated AI grounded in {code}]**\n\n"

    if any(k in q for k in ["why", "fail", "outside", "tolerance", "deviation"]):
        if not failed and not missing:
            body = (
                f"**{product} (Batch {batch})** did **not** fail inspection. All {len(ms)} parameters are within tolerance "
                f"(Overall Status: **{overall}**)."
            )
            if warnings:
                body += "\n\nBorderline warning(s) noted:\n" + "\n".join(
                    f"- **{w['parameter_name']}**: {w['explanation']}" for w in warnings
                )
        else:
            lines = [f"**{product} (Batch {batch})** has status **{overall}** due to the following verified findings:"]
            for f in failed:
                lines.append(
                    f"- **FAIL ({f['severity']}) — {f['parameter_name']}**: Expected `{f['expected_spec']}`, "
                    f"Measured `{f['actual_value']} {f['unit']}` (Diff: `{f['difference']:+g}`). {f['explanation']}"
                )
            for m in missing:
                lines.append(
                    f"- **MISSING ({m['severity']}) — {m['parameter_name']}**: Expected `{m['expected_spec']}`, Actual value not recorded."
                )
            body = "\n".join(lines)
    elif any(k in q for k in ["cause", "root", "reason"]):
        causes = inspection_context.get("ai_root_causes") or []
        if causes:
            body = f"Likely engineering root causes for **{code} ({product}, Batch {batch})**:\n" + "\n".join(
                f"- {c}" for c in causes
            )
        else:
            body = f"No failure root causes are recorded for {code} because all parameters passed deterministic validation."
    elif any(k in q for k in ["action", "corrective", "recommend", "additional", "next"]):
        recs = inspection_context.get("ai_recommendations") or []
        if recs:
            body = f"Recommended corrective & verification actions for **{code} ({product}, Batch {batch})**:\n" + "\n".join(
                f"- {r}" for r in recs
            )
        else:
            body = f"No corrective rework is required for {code}; proceed with standard Quality Manager approval."
    elif any(k in q for k in ["summary", "summarize", "simple", "explain", "compliance", "status"]):
        lines = [
            f"### Quality Inspection Summary — {code}",
            f"- **Product:** {product} ({inspection_context['product_code']})",
            f"- **Batch:** {batch} | **Inspection Date:** {inspection_context['inspection_date']}",
            f"- **Inspector:** {inspection_context['inspector_name']}",
            f"- **Deterministic Validation Result:** **{overall}** (Passed: {len(passed)}, Borderline: {len(warnings)}, Failed: {len(failed)}, Missing: {len(missing)})",
            f"- **Approval Workflow Status:** **{approval}**",
        ]
        if failed:
            lines.append("- **Out-of-Tolerance Parameters:** " + ", ".join(f"{f['parameter_name']} ({f['actual_value']} {f['unit']})" for f in failed))
        if missing:
            lines.append("- **Missing Fields:** " + ", ".join(m["parameter_name"] for m in missing))
        body = "\n".join(lines)
    elif any(k in q for k in ["iso", "bis", "standard", "certif", "regulatory"]):
        body = (
            f"Regulatory certification claims (such as ISO or BIS compliance) are **unavailable** in record {code}. "
            f"This record validates internal engineering specifications for **{product}** ({inspection_context['product_code']}) only."
        )
    else:
        matched_param = next((m for m in ms if m["parameter_name"].lower() in q), None)
        if matched_param:
            actual_disp = f"{matched_param['actual_value']} {matched_param['unit']}" if matched_param["actual_value"] is not None else "Missing"
            body = (
                f"**Parameter Detail ({matched_param['parameter_name']})** in {code}:\n"
                f"- **Expected Spec:** {matched_param['expected_spec']}\n"
                f"- **Actual Measured:** {actual_disp}\n"
                f"- **Status:** {matched_param['status']} (Severity: {matched_param['severity']})\n"
                f"- **Deterministic Note:** {matched_param['explanation']}"
            )
        else:
            body = (
                f"Here is the verified context available for **{code} ({product}, Batch {batch})**:\n"
                f"- **Overall Result:** {overall} | **Approval Status:** {approval}\n"
                f"- **Parameters Checked:** " + ", ".join(f"{m['parameter_name']} ({m['status']})" for m in ms) + "\n\n"
                f"If you are asking about external data not present in this inspection record, that information is currently unavailable in the uploaded inspection data."
            )

    return {
        "reply": prefix + body,
        "ai_mode": "DEMO_MODE",
        "grounded_inspection_code": code,
        "disclaimer": disclaimer,
    }
