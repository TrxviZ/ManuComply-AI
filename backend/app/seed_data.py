"""
Database seeding script with realistic Indian/industrial manufacturing demo records.
All demo records are explicitly flagged (is_demo=True) so analytics can clearly label them.
"""
import json
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from app.models import (
    User,
    Product,
    SpecificationParameter,
    Inspection,
    InspectionMeasurement,
    ApprovalLog,
    AuditLog,
)
from app.auth import hash_password
from app.validation_engine import validate_inspection
from app.ai_service import _build_demo_deviation_analysis

DEMO_USERS = [
    {
        "full_name": "Karthik Subramanian",
        "email": "inspector@manucomply.ai",
        "password": "Password@123",
        "role": "Quality Inspector",
        "department": "Shop-Floor Metrology Lab",
    },
    {
        "full_name": "Priya Nair",
        "email": "manager@manucomply.ai",
        "password": "Password@123",
        "role": "Quality Manager",
        "department": "Quality Assurance & Compliance",
    },
    {
        "full_name": "Rajeshwar Menon",
        "email": "admin@manucomply.ai",
        "password": "Password@123",
        "role": "Administrator",
        "department": "Plant Operations & IT",
    },
]

DEMO_PRODUCTS = [
    {
        "product_code": "ISS-2026",
        "name": "Industrial Steel Shaft",
        "category": "Precision Machining",
        "description": "Hardened EN24 alloy steel drive shaft for heavy industrial pumps and motors.",
        "drawing_revision": "Rev 3.2",
        "specs": [
            {"parameter_name": "Diameter", "unit": "mm", "rule_type": "nominal_tolerance", "nominal_value": 20.00, "tolerance": 0.10, "defect_category": "Dimensional", "criticality": "Critical"},
            {"parameter_name": "Length", "unit": "mm", "rule_type": "nominal_tolerance", "nominal_value": 150.00, "tolerance": 0.50, "defect_category": "Dimensional", "criticality": "Major"},
            {"parameter_name": "Hardness", "unit": "HRC", "rule_type": "range", "min_value": 60.0, "max_value": 65.0, "defect_category": "Material Property", "criticality": "Critical"},
            {"parameter_name": "Surface Roughness", "unit": "μm", "rule_type": "max_limit", "max_value": 1.6, "defect_category": "Surface Finish", "criticality": "Major"},
        ],
    },
    {
        "product_code": "ABC-410",
        "name": "Automotive Brake Caliper Housing",
        "category": "Automotive Components",
        "description": "High-pressure cast ductile iron brake caliper housing for commercial EVs.",
        "drawing_revision": "Rev 2.4",
        "specs": [
            {"parameter_name": "Piston Bore Diameter", "unit": "mm", "rule_type": "nominal_tolerance", "nominal_value": 48.00, "tolerance": 0.05, "defect_category": "Dimensional", "criticality": "Critical"},
            {"parameter_name": "Mounting Hole Pitch", "unit": "mm", "rule_type": "nominal_tolerance", "nominal_value": 120.00, "tolerance": 0.15, "defect_category": "Dimensional", "criticality": "Major"},
            {"parameter_name": "Pressure Test Hold", "unit": "bar", "rule_type": "min_limit", "min_value": 160.0, "defect_category": "Structural", "criticality": "Critical"},
            {"parameter_name": "Surface Roughness", "unit": "μm", "rule_type": "max_limit", "max_value": 0.8, "defect_category": "Surface Finish", "criticality": "Major"},
        ],
    },
    {
        "product_code": "ECB-900",
        "name": "Electronic Control Circuit Board",
        "category": "Electronics Assembly",
        "description": "4-layer industrial PLC motor controller PCB assembly with conformal coating.",
        "drawing_revision": "Rev 5.0",
        "specs": [
            {"parameter_name": "Board Thickness", "unit": "mm", "rule_type": "nominal_tolerance", "nominal_value": 1.60, "tolerance": 0.10, "defect_category": "Dimensional", "criticality": "Major"},
            {"parameter_name": "Insulation Resistance", "unit": "MΩ", "rule_type": "min_limit", "min_value": 100.0, "defect_category": "Electrical", "criticality": "Critical"},
            {"parameter_name": "Solder Joint Void Ratio", "unit": "%", "rule_type": "max_limit", "max_value": 15.0, "defect_category": "Electrical", "criticality": "Critical"},
            {"parameter_name": "Output Voltage Regulation", "unit": "V", "rule_type": "range", "min_value": 23.5, "max_value": 24.5, "defect_category": "Electrical", "criticality": "Major"},
        ],
    },
    {
        "product_code": "ISP-304",
        "name": "Industrial Seamless Pipe",
        "category": "Fluid Systems",
        "description": "SS304 high-pressure seamless hydraulic pipe for smart water & plant lines.",
        "drawing_revision": "Rev 1.8",
        "specs": [
            {"parameter_name": "Outer Diameter", "unit": "mm", "rule_type": "nominal_tolerance", "nominal_value": 60.30, "tolerance": 0.40, "defect_category": "Dimensional", "criticality": "Major"},
            {"parameter_name": "Wall Thickness", "unit": "mm", "rule_type": "range", "min_value": 3.50, "max_value": 4.20, "defect_category": "Structural", "criticality": "Critical"},
            {"parameter_name": "Hydrostatic Pressure", "unit": "bar", "rule_type": "min_limit", "min_value": 120.0, "defect_category": "Structural", "criticality": "Critical"},
            {"parameter_name": "Tensile Strength", "unit": "MPa", "rule_type": "min_limit", "min_value": 515.0, "defect_category": "Material Property", "criticality": "Major"},
        ],
    },
    {
        "product_code": "MPB-6208",
        "name": "Mechanical Precision Bearing",
        "category": "Rotating Equipment",
        "description": "Deep-groove high-RPM precision ball bearing for CNC spindle assemblies.",
        "drawing_revision": "Rev 4.1",
        "specs": [
            {"parameter_name": "Inner Bore Diameter", "unit": "mm", "rule_type": "nominal_tolerance", "nominal_value": 40.00, "tolerance": 0.015, "defect_category": "Dimensional", "criticality": "Critical"},
            {"parameter_name": "Outer Diameter", "unit": "mm", "rule_type": "nominal_tolerance", "nominal_value": 80.00, "tolerance": 0.020, "defect_category": "Dimensional", "criticality": "Critical"},
            {"parameter_name": "Radial Clearance", "unit": "μm", "rule_type": "range", "min_value": 6.0, "max_value": 20.0, "defect_category": "Dimensional", "criticality": "Major"},
            {"parameter_name": "Vibration Level", "unit": "mm/s", "rule_type": "max_limit", "max_value": 1.2, "defect_category": "Surface Finish", "criticality": "Major"},
        ],
    },
]


def _spec_model_to_dict(sp: SpecificationParameter) -> dict:
    return {
        "parameter_name": sp.parameter_name,
        "unit": sp.unit,
        "rule_type": sp.rule_type,
        "nominal_value": sp.nominal_value,
        "tolerance": sp.tolerance,
        "min_value": sp.min_value,
        "max_value": sp.max_value,
        "defect_category": sp.defect_category,
        "criticality": sp.criticality,
    }


def seed_database(db: Session, force_reset: bool = False):
    if force_reset:
        db.query(AuditLog).delete()
        db.query(ApprovalLog).delete()
        db.query(InspectionMeasurement).delete()
        db.query(Inspection).delete()
        db.query(SpecificationParameter).delete()
        db.query(Product).delete()
        db.query(User).delete()
        db.commit()

    if db.query(User).count() > 0:
        return

    # 1. Users
    users_by_role = {}
    for u in DEMO_USERS:
        user = User(
            full_name=u["full_name"],
            email=u["email"],
            password_hash=hash_password(u["password"]),
            role=u["role"],
            department=u["department"],
        )
        db.add(user)
        db.flush()
        users_by_role[u["role"]] = user

    # 2. Products & Specs
    products_by_code = {}
    for pdata in DEMO_PRODUCTS:
        prod = Product(
            product_code=pdata["product_code"],
            name=pdata["name"],
            category=pdata["category"],
            description=pdata["description"],
            drawing_revision=pdata["drawing_revision"],
            is_demo=True,
        )
        db.add(prod)
        db.flush()
        for sp in pdata["specs"]:
            db.add(SpecificationParameter(product_id=prod.id, **sp))
        db.flush()
        db.refresh(prod)
        products_by_code[prod.product_code] = prod

    # 3. Sample Inspections (Covering PASS, FAIL, BORDERLINE WARNING, MISSING DATA, APPROVED, PENDING, REJECTED)
    now = datetime.now(timezone.utc)
    sample_runs = [
        # Exact reference example from Master Prompt!
        {
            "code": "INSP-2026-1001",
            "product_code": "ISS-2026",
            "batch": "BATCH-ISS-2401",
            "days_ago": 1,
            "inspector": "Karthik Subramanian",
            "source": "industrial_steel_shaft_inspection.csv",
            "actuals": {"Diameter": 20.18, "Length": 150.20, "Hardness": 62.0, "Surface Roughness": 1.2},
            "approval": "PENDING_APPROVAL",
            "notes": "CNC Lathe Line 2 — oversize diameter noticed during post-grinding audit.",
        },
        {
            "code": "INSP-2026-1002",
            "product_code": "ISS-2026",
            "batch": "BATCH-ISS-2398",
            "days_ago": 6,
            "inspector": "Karthik Subramanian",
            "source": "shaft_lot_2398.xlsx",
            "actuals": {"Diameter": 20.02, "Length": 149.90, "Hardness": 63.0, "Surface Roughness": 1.1},
            "approval": "APPROVED",
            "reviewer": "Priya Nair",
            "comment": "All parameters comfortably inside specification limits. Released for dispatch.",
            "notes": "Standard lot verification after fresh CBN insert changeover.",
        },
        {
            "code": "INSP-2026-1003",
            "product_code": "ABC-410",
            "batch": "BATCH-ABC-881",
            "days_ago": 2,
            "inspector": "Karthik Subramanian",
            "source": "automotive_brake_caliper_inspection.csv",
            "actuals": {"Piston Bore Diameter": 48.09, "Mounting Hole Pitch": 120.04, "Pressure Test Hold": 152.0, "Surface Roughness": 0.72},
            "approval": "REJECTED",
            "reviewer": "Priya Nair",
            "comment": "Rejected due to critical piston bore oversize and pressure hold failure. Lot quarantined.",
            "notes": "Pressure bench flagged minor seepage at 154 bar.",
        },
        {
            "code": "INSP-2026-1004",
            "product_code": "ABC-410",
            "batch": "BATCH-ABC-885",
            "days_ago": 5,
            "inspector": "Karthik Subramanian",
            "source": "caliper_batch_885.pdf",
            "actuals": {"Piston Bore Diameter": 48.01, "Mounting Hole Pitch": 120.13, "Pressure Test Hold": 168.0, "Surface Roughness": 0.76},
            "approval": "APPROVED",
            "reviewer": "Priya Nair",
            "comment": "Passed all limits. Noted borderline pitch & roughness — maintenance scheduled.",
            "notes": "Borderline monitoring batch.",
        },
        {
            "code": "INSP-2026-1005",
            "product_code": "ECB-900",
            "batch": "BATCH-PCB-509",
            "days_ago": 3,
            "inspector": "Karthik Subramanian",
            "source": "pcb_assembly_inspection.csv",
            "actuals": {"Board Thickness": 1.61, "Insulation Resistance": 145.0, "Solder Joint Void Ratio": 19.4, "Output Voltage Regulation": 24.1},
            "approval": "PENDING_APPROVAL",
            "notes": "X-ray inspection detected elevated BGA solder voiding on Reflow Zone 3.",
        },
        {
            "code": "INSP-2026-1006",
            "product_code": "ECB-900",
            "batch": "BATCH-PCB-504",
            "days_ago": 9,
            "inspector": "Karthik Subramanian",
            "source": "pcb_lot_504.xlsx",
            "actuals": {"Board Thickness": 1.58, "Insulation Resistance": 182.0, "Solder Joint Void Ratio": 8.5, "Output Voltage Regulation": 24.0},
            "approval": "APPROVED",
            "reviewer": "Priya Nair",
            "comment": "Clean AOI and electrical validation. Approved.",
            "notes": "Full functional pass.",
        },
        {
            "code": "INSP-2026-1007",
            "product_code": "ISP-304",
            "batch": "BATCH-PIPE-112",
            "days_ago": 4,
            "inspector": "Karthik Subramanian",
            "source": "industrial_pipe_inspection.csv",
            "actuals": {"Outer Diameter": 60.35, "Wall Thickness": 3.38, "Hydrostatic Pressure": 124.0, "Tensile Strength": None},
            "approval": "DRAFT",
            "notes": "Wall thickness below minimum; tensile lab coupon test still pending upload.",
        },
        {
            "code": "INSP-2026-1008",
            "product_code": "ISP-304",
            "batch": "BATCH-PIPE-108",
            "days_ago": 11,
            "inspector": "Karthik Subramanian",
            "source": "pipe_lot_108.pdf",
            "actuals": {"Outer Diameter": 60.22, "Wall Thickness": 3.85, "Hydrostatic Pressure": 135.0, "Tensile Strength": 548.0},
            "approval": "APPROVED",
            "reviewer": "Priya Nair",
            "comment": "Verified against hydro and tensile test sheets. Approved.",
            "notes": "Conforming seamless lot.",
        },
        {
            "code": "INSP-2026-1009",
            "product_code": "MPB-6208",
            "batch": "BATCH-BRG-702",
            "days_ago": 0,
            "inspector": "Karthik Subramanian",
            "source": "bearing_lot_702.csv",
            "actuals": {"Inner Bore Diameter": 40.014, "Outer Diameter": 80.005, "Radial Clearance": 13.0, "Vibration Level": 1.15},
            "approval": "PENDING_APPROVAL",
            "notes": "Borderline inner bore & vibration readings; awaiting QA Manager review.",
        },
        {
            "code": "INSP-2026-1010",
            "product_code": "MPB-6208",
            "batch": "BATCH-BRG-695",
            "days_ago": 14,
            "inspector": "Karthik Subramanian",
            "source": "bearing_lot_695.xlsx",
            "actuals": {"Inner Bore Diameter": 40.003, "Outer Diameter": 79.998, "Radial Clearance": 12.0, "Vibration Level": 0.78},
            "approval": "APPROVED",
            "reviewer": "Priya Nair",
            "comment": "Precision spindle grade verified. Approved.",
            "notes": "Zero anomalies.",
        },
    ]

    inspector_user = users_by_role["Quality Inspector"]

    for run in sample_runs:
        prod = products_by_code[run["product_code"]]
        specs_dicts = [_spec_model_to_dict(s) for s in prod.specs]
        val_res = validate_inspection(specs_dicts, run["actuals"])
        insp_dt = now - timedelta(days=run["days_ago"])
        insp_date_str = insp_dt.strftime("%Y-%m-%d")

        ai_ctx = {
            "inspection_code": run["code"],
            "product_name": prod.name,
            "product_code": prod.product_code,
            "batch_number": run["batch"],
            "inspection_date": insp_date_str,
            "inspector_name": run["inspector"],
            "overall_status": val_res["overall_status"],
            "approval_status": run["approval"],
            "measurements": val_res["measurements"],
        }
        ai_out = _build_demo_deviation_analysis(ai_ctx)

        insp = Inspection(
            inspection_code=run["code"],
            product_id=prod.id,
            batch_number=run["batch"],
            inspection_date=insp_date_str,
            inspector_name=run["inspector"],
            inspector_user_id=inspector_user.id,
            source_filename=run["source"],
            notes=run["notes"],
            overall_status=val_res["overall_status"],
            highest_severity=val_res["highest_severity"],
            pass_count=val_res["pass_count"],
            fail_count=val_res["fail_count"],
            warning_count=val_res["warning_count"],
            missing_count=val_res["missing_count"],
            primary_defect_category=val_res["primary_defect_category"],
            ai_mode=ai_out["ai_mode"],
            ai_summary=ai_out["summary"],
            ai_root_causes=json.dumps(ai_out["root_causes"]),
            ai_recommendations=json.dumps(ai_out["recommendations"]),
            ai_deviation_notes=ai_out["deviation_notes"],
            approval_status=run["approval"],
            submitted_by=run["inspector"] if run["approval"] != "DRAFT" else None,
            submitted_at=insp_dt + timedelta(hours=1) if run["approval"] != "DRAFT" else None,
            reviewed_by=run.get("reviewer"),
            reviewed_role="Quality Manager" if run.get("reviewer") else None,
            reviewed_at=insp_dt + timedelta(hours=3) if run.get("reviewer") else None,
            approval_comment=run.get("comment", ""),
            report_generated=True,
            report_generated_at=insp_dt + timedelta(minutes=15),
            is_demo=True,
            created_at=insp_dt,
        )
        db.add(insp)
        db.flush()

        for m in val_res["measurements"]:
            db.add(InspectionMeasurement(inspection_id=insp.id, **m))

        db.add(ApprovalLog(
            inspection_id=insp.id,
            action="CREATED",
            actor_name=run["inspector"],
            actor_role="Quality Inspector",
            comment="Uploaded inspection data and ran deterministic validation.",
            timestamp=insp_dt,
        ))
        if run["approval"] != "DRAFT":
            db.add(ApprovalLog(
                inspection_id=insp.id,
                action="SUBMITTED",
                actor_name=run["inspector"],
                actor_role="Quality Inspector",
                comment="Submitted inspection record for Quality Manager disposition.",
                timestamp=insp_dt + timedelta(hours=1),
            ))
        if run["approval"] in ("APPROVED", "REJECTED"):
            db.add(ApprovalLog(
                inspection_id=insp.id,
                action=run["approval"],
                actor_name=run["reviewer"],
                actor_role="Quality Manager",
                comment=run["comment"],
                timestamp=insp_dt + timedelta(hours=3),
            ))

    db.add(AuditLog(
        actor_email="system@manucomply.ai",
        actor_role="Administrator",
        action="DEMO_DATA_SEEDED",
        entity_type="System",
        entity_id="init",
        details="Initialized 5 industrial product specifications and 10 demo inspection records.",
        created_at=now - timedelta(days=14),
    ))
    db.commit()
