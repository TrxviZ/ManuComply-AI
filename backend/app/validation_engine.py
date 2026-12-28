"""
Deterministic Specification Validation Engine for ManuComply AI.

CRITICAL GOVERNANCE RULE:
All pass/fail checks, tolerance deltas, borderline warnings, missing data checks,
and severity classifications are computed strictly via deterministic arithmetic.
No LLM is ever permitted to calculate pass/fail status or alter specification limits.
"""
from typing import Dict, List, Optional, Any

SEVERITY_ORDER = {"NONE": 0, "LOW": 1, "MEDIUM": 2, "HIGH": 3, "CRITICAL": 4}


def format_expected_spec(spec: Dict[str, Any]) -> tuple[str, str]:
    unit = f" {spec['unit']}" if spec.get("unit") else ""
    rtype = spec["rule_type"]
    if rtype == "nominal_tolerance":
        nom = spec["nominal_value"]
        tol = spec["tolerance"]
        low = round(nom - tol, 4)
        high = round(nom + tol, 4)
        return f"{nom:g} ± {tol:g}{unit}", f"[{low:g} to {high:g}{unit}]"
    if rtype == "range":
        return f"{spec['min_value']:g} – {spec['max_value']:g}{unit}", f"Range span {round(spec['max_value'] - spec['min_value'], 4):g}{unit}"
    if rtype == "max_limit":
        return f"Max {spec['max_value']:g}{unit}", f"≤ {spec['max_value']:g}{unit}"
    if rtype == "min_limit":
        return f"Min {spec['min_value']:g}{unit}", f"≥ {spec['min_value']:g}{unit}"
    return "Unspecified", "N/A"


def _compute_fail_severity(overshoot_ratio: float, criticality: str) -> str:
    crit = (criticality or "Major").lower()
    if crit == "critical":
        return "CRITICAL" if overshoot_ratio >= 0.25 else "HIGH"
    if crit == "major":
        if overshoot_ratio >= 1.0:
            return "CRITICAL"
        if overshoot_ratio >= 0.4:
            return "HIGH"
        return "MEDIUM"
    # Minor
    return "MEDIUM" if overshoot_ratio >= 1.0 else "LOW"


def validate_single_parameter(spec: Dict[str, Any], actual_value: Optional[float]) -> Dict[str, Any]:
    expected_str, tol_str = format_expected_spec(spec)
    unit = spec.get("unit", "")
    unit_sp = f" {unit}" if unit else ""
    param_name = spec["parameter_name"]
    defect_cat = spec.get("defect_category", "Dimensional")
    criticality = spec.get("criticality", "Major")

    if actual_value is None:
        sev = "HIGH" if criticality.lower() == "critical" else "MEDIUM"
        return {
            "parameter_name": param_name,
            "unit": unit,
            "expected_spec": expected_str,
            "acceptable_tolerance": tol_str,
            "actual_value": None,
            "difference": None,
            "status": "MISSING",
            "severity": sev,
            "defect_category": "Missing Documentation",
            "explanation": f"Measured value for {param_name} is missing. Complete measurement is required before compliance clearance.",
        }

    val = float(actual_value)
    rtype = spec["rule_type"]

    if rtype == "nominal_tolerance":
        nom = float(spec["nominal_value"])
        tol = float(spec["tolerance"])
        low = nom - tol
        high = nom + tol
        diff = round(val - nom, 4)

        if val < low or val > high:
            excess = abs(val - high) if val > high else abs(low - val)
            overshoot_ratio = excess / tol if tol > 0 else 1.0
            severity = _compute_fail_severity(overshoot_ratio, criticality)
            direction = "above upper limit" if val > high else "below lower limit"
            return {
                "parameter_name": param_name,
                "unit": unit,
                "expected_spec": expected_str,
                "acceptable_tolerance": tol_str,
                "actual_value": round(val, 4),
                "difference": diff,
                "status": "FAIL",
                "severity": severity,
                "defect_category": defect_cat,
                "explanation": (
                    f"{param_name} measured {val:g}{unit_sp}, which is {round(excess, 4):g}{unit_sp} {direction} "
                    f"({low:g}–{high:g}{unit_sp}; deviation from nominal: {diff:+g}{unit_sp})."
                ),
            }

        margin = min(abs(val - low), abs(high - val))
        if tol > 0 and (margin / tol) <= 0.15:
            return {
                "parameter_name": param_name,
                "unit": unit,
                "expected_spec": expected_str,
                "acceptable_tolerance": tol_str,
                "actual_value": round(val, 4),
                "difference": diff,
                "status": "WARNING",
                "severity": "LOW",
                "defect_category": defect_cat,
                "explanation": (
                    f"{param_name} is within limits ({val:g}{unit_sp}) but borderline — only {round(margin, 4):g}{unit_sp} "
                    f"from specification boundary. Monitor process drift."
                ),
            }

        return {
            "parameter_name": param_name,
            "unit": unit,
            "expected_spec": expected_str,
            "acceptable_tolerance": tol_str,
            "actual_value": round(val, 4),
            "difference": diff,
            "status": "PASS",
            "severity": "NONE",
            "defect_category": defect_cat,
            "explanation": f"{param_name} ({val:g}{unit_sp}) is comfortably within specification ({expected_str}).",
        }

    elif rtype == "range":
        low = float(spec["min_value"])
        high = float(spec["max_value"])
        midpoint = (low + high) / 2.0
        span = high - low
        diff = round(val - midpoint, 4)

        if val < low or val > high:
            excess = (val - high) if val > high else (low - val)
            overshoot_ratio = excess / (span / 2.0) if span > 0 else 1.0
            severity = _compute_fail_severity(overshoot_ratio, criticality)
            direction = "exceeds maximum" if val > high else "falls below minimum"
            return {
                "parameter_name": param_name,
                "unit": unit,
                "expected_spec": expected_str,
                "acceptable_tolerance": tol_str,
                "actual_value": round(val, 4),
                "difference": round(excess if val > high else -excess, 4),
                "status": "FAIL",
                "severity": severity,
                "defect_category": defect_cat,
                "explanation": f"{param_name} ({val:g}{unit_sp}) {direction} acceptable range {low:g}–{high:g}{unit_sp} by {round(excess, 4):g}{unit_sp}.",
            }

        margin = min(val - low, high - val)
        if span > 0 and (margin / span) <= 0.10:
            return {
                "parameter_name": param_name,
                "unit": unit,
                "expected_spec": expected_str,
                "acceptable_tolerance": tol_str,
                "actual_value": round(val, 4),
                "difference": diff,
                "status": "WARNING",
                "severity": "LOW",
                "defect_category": defect_cat,
                "explanation": f"{param_name} ({val:g}{unit_sp}) passes but sits within 10% of the range limit ({low:g}–{high:g}{unit_sp}).",
            }

        return {
            "parameter_name": param_name,
            "unit": unit,
            "expected_spec": expected_str,
            "acceptable_tolerance": tol_str,
            "actual_value": round(val, 4),
            "difference": diff,
            "status": "PASS",
            "severity": "NONE",
            "defect_category": defect_cat,
            "explanation": f"{param_name} ({val:g}{unit_sp}) is within the required range ({low:g}–{high:g}{unit_sp}).",
        }

    elif rtype == "max_limit":
        high = float(spec["max_value"])
        diff = round(val - high, 4)
        if val > high:
            excess = val - high
            overshoot_ratio = excess / high if high > 0 else 1.0
            severity = _compute_fail_severity(overshoot_ratio, criticality)
            return {
                "parameter_name": param_name,
                "unit": unit,
                "expected_spec": expected_str,
                "acceptable_tolerance": tol_str,
                "actual_value": round(val, 4),
                "difference": diff,
                "status": "FAIL",
                "severity": severity,
                "defect_category": defect_cat,
                "explanation": f"{param_name} ({val:g}{unit_sp}) exceeds maximum allowable limit of {high:g}{unit_sp} by +{round(excess, 4):g}{unit_sp}.",
            }
        margin = high - val
        if high > 0 and (margin / high) <= 0.08:
            return {
                "parameter_name": param_name,
                "unit": unit,
                "expected_spec": expected_str,
                "acceptable_tolerance": tol_str,
                "actual_value": round(val, 4),
                "difference": diff,
                "status": "WARNING",
                "severity": "LOW",
                "defect_category": defect_cat,
                "explanation": f"{param_name} ({val:g}{unit_sp}) is within max limit ({high:g}{unit_sp}) but close to threshold (margin: {round(margin, 4):g}{unit_sp}).",
            }
        return {
            "parameter_name": param_name,
            "unit": unit,
            "expected_spec": expected_str,
            "acceptable_tolerance": tol_str,
            "actual_value": round(val, 4),
            "difference": diff,
            "status": "PASS",
            "severity": "NONE",
            "defect_category": defect_cat,
            "explanation": f"{param_name} ({val:g}{unit_sp}) meets maximum threshold requirement (≤ {high:g}{unit_sp}).",
        }

    elif rtype == "min_limit":
        low = float(spec["min_value"])
        diff = round(val - low, 4)
        if val < low:
            shortfall = low - val
            overshoot_ratio = shortfall / low if low > 0 else 1.0
            severity = _compute_fail_severity(overshoot_ratio, criticality)
            return {
                "parameter_name": param_name,
                "unit": unit,
                "expected_spec": expected_str,
                "acceptable_tolerance": tol_str,
                "actual_value": round(val, 4),
                "difference": diff,
                "status": "FAIL",
                "severity": severity,
                "defect_category": defect_cat,
                "explanation": f"{param_name} ({val:g}{unit_sp}) is below minimum required limit of {low:g}{unit_sp} by -{round(shortfall, 4):g}{unit_sp}.",
            }
        margin = val - low
        if low > 0 and (margin / low) <= 0.08:
            return {
                "parameter_name": param_name,
                "unit": unit,
                "expected_spec": expected_str,
                "acceptable_tolerance": tol_str,
                "actual_value": round(val, 4),
                "difference": diff,
                "status": "WARNING",
                "severity": "LOW",
                "defect_category": defect_cat,
                "explanation": f"{param_name} ({val:g}{unit_sp}) meets minimum ({low:g}{unit_sp}) with narrow margin ({round(margin, 4):g}{unit_sp}).",
            }
        return {
            "parameter_name": param_name,
            "unit": unit,
            "expected_spec": expected_str,
            "acceptable_tolerance": tol_str,
            "actual_value": round(val, 4),
            "difference": diff,
            "status": "PASS",
            "severity": "NONE",
            "defect_category": defect_cat,
            "explanation": f"{param_name} ({val:g}{unit_sp}) meets minimum threshold requirement (≥ {low:g}{unit_sp}).",
        }

    raise ValueError(f"Unsupported rule_type: {rtype}")


def validate_inspection(specs: List[Dict[str, Any]], actuals_by_name: Dict[str, Optional[float]]) -> Dict[str, Any]:
    # Case-insensitive lookup map
    norm_actuals = {k.strip().lower(): v for k, v in actuals_by_name.items()}
    results = []
    pass_count = 0
    fail_count = 0
    warning_count = 0
    missing_count = 0
    highest_severity = "NONE"
    defect_categories = []

    for spec in specs:
        key = spec["parameter_name"].strip().lower()
        val = norm_actuals.get(key)
        res = validate_single_parameter(spec, val)
        results.append(res)

        st = res["status"]
        if st == "PASS":
            pass_count += 1
        elif st == "WARNING":
            warning_count += 1
            pass_count += 1  # Borderline pass still passes specification bounds
        elif st == "FAIL":
            fail_count += 1
            defect_categories.append(res["defect_category"])
        elif st == "MISSING":
            missing_count += 1
            defect_categories.append("Missing Documentation")

        if SEVERITY_ORDER.get(res["severity"], 0) > SEVERITY_ORDER.get(highest_severity, 0):
            highest_severity = res["severity"]

    if fail_count > 0:
        overall_status = "FAIL"
    elif missing_count > 0:
        overall_status = "INCOMPLETE"
    else:
        overall_status = "PASS"

    primary_defect = defect_categories[0] if defect_categories else "None"

    return {
        "overall_status": overall_status,
        "highest_severity": highest_severity,
        "pass_count": pass_count,
        "fail_count": fail_count,
        "warning_count": warning_count,
        "missing_count": missing_count,
        "primary_defect_category": primary_defect,
        "measurements": results,
    }
