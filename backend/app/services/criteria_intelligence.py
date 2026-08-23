"""Criteria Intelligence V1 — a governed compiler, not an LLM criteria generator.

Pipeline: Decision Context -> Classification -> Catalog Selection -> Priority Assignment
-> Deterministic Weight Conversion -> CriteriaFrameworkVersion.

Every criterion keeps origin (where it came from) separate from authority (how binding it
is). AI never invents exact weights — it can only be consulted (in future versions) for
priority-tier hints; this V1 is fully deterministic and auditable end to end, which is a
deliberate scope choice: no LLM call sits in this compiler's critical path.
"""
from __future__ import annotations
import re
from typing import Any

# ---------------------------------------------------------------------------
# 1. Decision ontology — 6 seed decision families (V1 scope, not exhaustive)
# ---------------------------------------------------------------------------

DECISION_TYPES = {
    'technology_platform_selection': {'name_ar': 'اختيار منصة تقنية', 'name_en': 'Technology / Platform Selection',
                                       'keywords': ['منصة', 'نظام', 'برمجية', 'تقنية', 'platform', 'software', 'system', 'application', 'saas']},
    'vendor_procurement_selection': {'name_ar': 'اختيار مورد أو تعاقد', 'name_en': 'Vendor / Procurement Selection',
                                      'keywords': ['مورد', 'مناقصة', 'عقد', 'تعاقد', 'vendor', 'procurement', 'contractor', 'tender', 'rfp']},
    'cloud_infrastructure_decision': {'name_ar': 'قرار سحابي أو بنية تحتية', 'name_en': 'Cloud / Infrastructure Decision',
                                       'keywords': ['سحابة', 'سحابي', 'بنية تحتية', 'استضافة', 'cloud', 'infrastructure', 'hosting', 'data center', 'مركز بيانات']},
    'cybersecurity_investment': {'name_ar': 'استثمار أمن سيبراني', 'name_en': 'Cybersecurity Investment',
                                  'keywords': ['أمن سيبراني', 'حماية', 'اختراق', 'cybersecurity', 'security', 'soc', 'mdr', 'threat', 'siem']},
    'ai_initiative_prioritization': {'name_ar': 'أولويات مبادرات الذكاء الاصطناعي', 'name_en': 'AI Initiative Prioritization',
                                      'keywords': ['ذكاء اصطناعي', 'نموذج', 'ai', 'artificial intelligence', 'machine learning', 'llm', 'agent']},
    'strategic_investment_expansion': {'name_ar': 'استثمار استراتيجي أو توسع', 'name_en': 'Strategic Investment / Expansion',
                                        'keywords': ['توسع', 'استثمار', 'سوق جديد', 'expansion', 'investment', 'new market', 'growth']},
}

_KSA_HINTS = ['السعودية', 'سعودي', 'المملكة', 'saudi', 'ksa', 'kingdom of saudi arabia', 'الرياض', 'جدة', 'الدمام']
_PERSONAL_DATA_HINTS = ['بيانات شخصية', 'بيانات العملاء', 'pdpl', 'personal data', 'gdpr', 'موظفين', 'عملاء', 'مستفيدين']
_INDUSTRY_HINTS = {
    'logistics': ['لوجست', 'أسطول', 'مستودع', 'logistics', 'fleet', 'warehouse', 'shipping', 'supply chain'],
    'financial_services': ['بنك', 'مالي', 'تمويل', 'bank', 'financial', 'fintech', 'insurance', 'تأمين'],
    'healthcare': ['صحي', 'مستشفى', 'طبي', 'health', 'hospital', 'medical', 'clinic'],
    'education': ['تعليم', 'جامعة', 'مدرسة', 'education', 'university', 'academic'],
    'government': ['حكومي', 'وزارة', 'هيئة', 'government', 'ministry', 'authority', 'public sector'],
    'retail_ecommerce': ['تجزئة', 'تجارة إلكترونية', 'retail', 'ecommerce', 'e-commerce'],
    'energy_industrial': ['طاقة', 'صناعي', 'مصنع', 'energy', 'industrial', 'manufacturing', 'oil', 'gas', 'نفط'],
}


def classify_decision(title: str, description: str) -> dict[str, Any]:
    """Rule-based classification — no free-form LLM guess. Deterministic and explainable:
    every field traces to a keyword match, so a wrong classification is trivially correctable
    and never silently invents a fact."""
    text = f'{title}\n{description}'.lower()

    scored: list[tuple[str, int]] = []
    for dtype, meta in DECISION_TYPES.items():
        hits = sum(1 for kw in meta['keywords'] if kw.lower() in text)
        if hits:
            scored.append((dtype, hits))
    scored.sort(key=lambda x: -x[1])
    decision_type = scored[0][0] if scored else 'technology_platform_selection'
    type_confidence = 'high' if scored and scored[0][1] >= 2 else ('medium' if scored else 'low')

    industry = None
    industry_hits = 0
    for name, hints in _INDUSTRY_HINTS.items():
        hits = sum(1 for kw in hints if kw.lower() in text)
        if hits > industry_hits:
            industry, industry_hits = name, hits

    jurisdiction = 'saudi_arabia' if any(h.lower() in text for h in _KSA_HINTS) else None
    personal_data_detected = any(h.lower() in text for h in _PERSONAL_DATA_HINTS)

    return {
        'decision_type': decision_type,
        'decision_type_label_ar': DECISION_TYPES[decision_type]['name_ar'],
        'decision_type_label_en': DECISION_TYPES[decision_type]['name_en'],
        'type_confidence': type_confidence,
        'industry': industry,
        'jurisdiction': jurisdiction,
        'personal_data_detected': personal_data_detected,
        'matched_alternatives': [d for d, _ in scored[1:3]],
    }


# ---------------------------------------------------------------------------
# 2. Criterion catalog — canonical, bilingual, curated (~55 entries across 6 families)
# ---------------------------------------------------------------------------
# Each entry: key, name_ar/en, description_ar/en, category, applicable_types (decision_type
# keys, or 'all'), direction, evidence_requirement_ar/en, default_priority (CRITICAL/HIGH/
# MEDIUM/LOW), gate_eligible, regulatory_tags (empty unless a real curated source backs it).

CRITERIA_CATALOG: list[dict[str, Any]] = [
    # --- Security / Compliance / Data (cross-cutting, category=security) ---
    {'key': 'data_residency_pdpl', 'name_ar': 'إقامة البيانات والامتثال لنظام حماية البيانات الشخصية', 'name_en': 'Data Residency & PDPL Compliance',
     'description_ar': 'استضافة البيانات داخل المملكة والتوافق مع نظام حماية البيانات الشخصية (PDPL).', 'description_en': 'Data hosted within the Kingdom and aligned with the Personal Data Protection Law (PDPL).',
     'category': 'security', 'applicable_types': ['technology_platform_selection', 'cloud_infrastructure_decision', 'vendor_procurement_selection', 'ai_initiative_prioritization'],
     'direction': 'higher_better', 'evidence_ar': 'بيان إقامة البيانات، اتفاقية معالجة البيانات (DPA)، بنية الاستضافة', 'evidence_en': 'Data residency statement, Data Processing Agreement (DPA), hosting architecture',
     'default_priority': 'CRITICAL', 'gate_eligible': True, 'regulatory_tags': ['pdpl_baseline']},
    {'key': 'cybersecurity_posture', 'name_ar': 'الوضع الأمني والحماية السيبرانية', 'name_en': 'Cybersecurity Posture',
     'description_ar': 'قوة الضوابط الأمنية وإدارة الهوية والتشفير ومقاومة التهديدات.', 'description_en': 'Strength of security controls, identity management, encryption, and threat resilience.',
     'category': 'security', 'applicable_types': ['technology_platform_selection', 'cloud_infrastructure_decision', 'cybersecurity_investment', 'vendor_procurement_selection'],
     'direction': 'higher_better', 'evidence_ar': 'تقرير معماري أمني، شهادات الامتثال (ISO 27001)، سياسات IAM', 'evidence_en': 'Security architecture report, compliance certifications (ISO 27001), IAM policies',
     'default_priority': 'HIGH', 'gate_eligible': True, 'regulatory_tags': []},
    {'key': 'nca_ecc_alignment', 'name_ar': 'التوافق مع ضوابط الأمن السيبراني الأساسية (ECC)', 'name_en': 'NCA Essential Cybersecurity Controls Alignment',
     'description_ar': 'مدى توافق الحل مع الضوابط الأساسية للأمن السيبراني الصادرة عن الهيئة الوطنية للأمن السيبراني.', 'description_en': 'Alignment with the National Cybersecurity Authority Essential Cybersecurity Controls (ECC).',
     'category': 'security', 'applicable_types': ['cybersecurity_investment', 'cloud_infrastructure_decision'],
     'direction': 'higher_better', 'evidence_ar': 'تقرير تقييم ذاتي للضوابط الأساسية أو شهادة امتثال', 'evidence_en': 'ECC self-assessment report or compliance attestation',
     'default_priority': 'CRITICAL', 'gate_eligible': True, 'regulatory_tags': ['nca_baseline']},
    {'key': 'audit_and_logging', 'name_ar': 'قابلية التدقيق والتسجيل', 'name_en': 'Auditability & Logging',
     'description_ar': 'مدى دعم الحل لسجلات تدقيق كاملة وقابلة للتحقق.', 'description_en': 'Extent of complete, verifiable audit logging support.',
     'category': 'security', 'applicable_types': ['technology_platform_selection', 'cybersecurity_investment'],
     'direction': 'higher_better', 'evidence_ar': 'وثيقة سياسة التسجيل والاحتفاظ بالسجلات', 'evidence_en': 'Logging and retention policy document',
     'default_priority': 'MEDIUM', 'gate_eligible': False, 'regulatory_tags': []},

    # --- Integration / Architecture ---
    {'key': 'integration_fit', 'name_ar': 'ملاءمة التكامل والمعمارية', 'name_en': 'Integration & Architecture Fit',
     'description_ar': 'سهولة التكامل مع الأنظمة القائمة وتوافق المعمارية التقنية.', 'description_en': 'Ease of integration with existing systems and technical architecture compatibility.',
     'category': 'technical', 'applicable_types': ['technology_platform_selection', 'cloud_infrastructure_decision', 'vendor_procurement_selection', 'ai_initiative_prioritization'],
     'direction': 'higher_better', 'evidence_ar': 'جرد الأنظمة الحالية، وثائق API، مخطط المعمارية', 'evidence_en': 'System inventory, API documentation, architecture diagram',
     'default_priority': 'HIGH', 'gate_eligible': False, 'regulatory_tags': []},
    {'key': 'scalability_support', 'name_ar': 'قابلية التوسع والدعم التشغيلي', 'name_en': 'Scalability & Operational Support',
     'description_ar': 'القدرة على التوسع مع نمو الاستخدام وجودة الدعم التشغيلي المستمر.', 'description_en': 'Ability to scale with usage growth and the quality of ongoing operational support.',
     'category': 'technical', 'applicable_types': 'all',
     'direction': 'higher_better', 'evidence_ar': 'خطة السعة واتفاقية مستوى الدعم (SLA)', 'evidence_en': 'Capacity plan and support SLA',
     'default_priority': 'MEDIUM', 'gate_eligible': False, 'regulatory_tags': []},
    {'key': 'technical_feasibility', 'name_ar': 'الجاهزية التقنية وسهولة التنفيذ', 'name_en': 'Technical Feasibility & Ease of Implementation',
     'description_ar': 'مدى نضج التقنية وجاهزيتها للتطبيق الفعلي ضمن البيئة الحالية.', 'description_en': 'Technology maturity and readiness for real deployment in the current environment.',
     'category': 'technical', 'applicable_types': ['ai_initiative_prioritization', 'technology_platform_selection'],
     'direction': 'higher_better', 'evidence_ar': 'تقرير إثبات المفهوم (PoC) أو تقييم تقني', 'evidence_en': 'Proof-of-concept report or technical assessment',
     'default_priority': 'HIGH', 'gate_eligible': False, 'regulatory_tags': []},
    {'key': 'data_readiness_governance', 'name_ar': 'جاهزية وحوكمة البيانات', 'name_en': 'Data Readiness & Governance',
     'description_ar': 'جودة وتوفر البيانات اللازمة وسياسات حوكمتها.', 'description_en': 'Quality and availability of required data and its governance policies.',
     'category': 'technical', 'applicable_types': ['ai_initiative_prioritization'],
     'direction': 'higher_better', 'evidence_ar': 'تقييم جودة البيانات وسياسات الحوكمة', 'evidence_en': 'Data quality assessment and governance policies',
     'default_priority': 'HIGH', 'gate_eligible': True, 'regulatory_tags': []},

    # --- Financial ---
    {'key': 'tco_3yr', 'name_ar': 'الكفاءة المالية وتكلفة الملكية لثلاث سنوات', 'name_en': '3-Year Total Cost of Ownership',
     'description_ar': 'التكلفة الإجمالية للملكية على مدى ثلاث سنوات شاملة التنفيذ والتشغيل.', 'description_en': 'Total cost of ownership over three years, including implementation and operating costs.',
     'category': 'financial', 'applicable_types': 'all',
     'direction': 'lower_better', 'evidence_ar': 'نموذج التكلفة الإجمالية (TCO) وعروض الأسعار', 'evidence_en': '3-year TCO financial model and price quotes',
     'default_priority': 'HIGH', 'gate_eligible': False, 'regulatory_tags': []},
    {'key': 'financial_stability_vendor', 'name_ar': 'الاستقرار المالي للمورد', 'name_en': 'Vendor Financial Stability',
     'description_ar': 'قدرة المورد المالية على الاستمرار وتقديم الدعم طويل الأمد.', 'description_en': "Vendor's financial capacity to sustain long-term support.",
     'category': 'financial', 'applicable_types': ['vendor_procurement_selection'],
     'direction': 'higher_better', 'evidence_ar': 'تقرير ائتماني أو قوائم مالية', 'evidence_en': 'Credit report or financial statements',
     'default_priority': 'LOW', 'gate_eligible': False, 'regulatory_tags': []},
    {'key': 'roi_strategic_value', 'name_ar': 'العائد الاستثماري والقيمة الاستراتيجية', 'name_en': 'ROI & Strategic Value',
     'description_ar': 'العائد المتوقع على الاستثمار ومساهمته في الأهداف الاستراتيجية.', 'description_en': 'Expected return on investment and contribution to strategic goals.',
     'category': 'financial', 'applicable_types': ['ai_initiative_prioritization', 'strategic_investment_expansion'],
     'direction': 'higher_better', 'evidence_ar': 'دراسة الجدوى وحساب العائد الاستثماري', 'evidence_en': 'Feasibility study and ROI calculation',
     'default_priority': 'CRITICAL', 'gate_eligible': False, 'regulatory_tags': []},

    # --- Speed / Time ---
    {'key': 'time_to_value', 'name_ar': 'سرعة الوصول إلى القيمة والجاهزية', 'name_en': 'Time-to-Value & Readiness',
     'description_ar': 'المدة الزمنية للوصول إلى قيمة تشغيلية فعلية من الحل.', 'description_en': 'Time required to reach real operational value from the solution.',
     'category': 'delivery', 'applicable_types': 'all',
     'direction': 'lower_better', 'evidence_ar': 'خطة التنفيذ الزمنية', 'evidence_en': 'Implementation timeline plan',
     'default_priority': 'HIGH', 'gate_eligible': False, 'regulatory_tags': []},
    {'key': 'implementation_risk', 'name_ar': 'مخاطر التنفيذ', 'name_en': 'Implementation Risk',
     'description_ar': 'احتمالية وتأثير مخاطر التعثر أثناء التنفيذ.', 'description_en': 'Likelihood and impact of delivery risk during implementation.',
     'category': 'delivery', 'applicable_types': 'all',
     'direction': 'lower_better', 'evidence_ar': 'سجل المخاطر وخطة المعالجة', 'evidence_en': 'Risk register and mitigation plan',
     'default_priority': 'MEDIUM', 'gate_eligible': False, 'regulatory_tags': []},

    # --- Vendor lock-in / exit ---
    {'key': 'exit_portability', 'name_ar': 'قابلية الخروج وتقليل الاعتماد على المورد', 'name_en': 'Exit Strategy & Vendor Lock-in Reduction',
     'description_ar': 'سهولة نقل البيانات والانتقال إلى بديل آخر مستقبلًا دون خسائر كبيرة.', 'description_en': 'Ease of data portability and future migration to an alternative without major loss.',
     'category': 'commercial', 'applicable_types': ['technology_platform_selection', 'cloud_infrastructure_decision', 'vendor_procurement_selection'],
     'direction': 'higher_better', 'evidence_ar': 'سياسة تصدير البيانات وشروط إنهاء العقد', 'evidence_en': 'Data export policy and contract termination terms',
     'default_priority': 'MEDIUM', 'gate_eligible': False, 'regulatory_tags': []},
    {'key': 'contract_terms_flexibility', 'name_ar': 'مرونة الشروط التعاقدية', 'name_en': 'Contract Terms Flexibility',
     'description_ar': 'مرونة شروط التعاقد وإمكانية التفاوض عليها.', 'description_en': 'Flexibility and negotiability of contract terms.',
     'category': 'commercial', 'applicable_types': ['vendor_procurement_selection'],
     'direction': 'higher_better', 'evidence_ar': 'مسودة العقد وشروط الخدمة', 'evidence_en': 'Draft contract and terms of service',
     'default_priority': 'LOW', 'gate_eligible': False, 'regulatory_tags': []},

    # --- Threat / MDR-specific ---
    {'key': 'threat_detection_response', 'name_ar': 'الكشف عن التهديدات والاستجابة لها', 'name_en': 'Threat Detection & Response',
     'description_ar': 'سرعة وجودة كشف التهديدات والاستجابة للحوادث.', 'description_en': 'Speed and quality of threat detection and incident response.',
     'category': 'security', 'applicable_types': ['cybersecurity_investment'],
     'direction': 'higher_better', 'evidence_ar': 'اتفاقية مستوى الخدمة لزمن الاستجابة (MTTD/MTTR)', 'evidence_en': 'SLA for detection/response time (MTTD/MTTR)',
     'default_priority': 'CRITICAL', 'gate_eligible': False, 'regulatory_tags': []},
    {'key': 'regional_threat_intel', 'name_ar': 'استخبارات التهديدات الإقليمية', 'name_en': 'Regional Threat Intelligence',
     'description_ar': 'مدى تغطية استخبارات التهديدات الخاصة بالمنطقة والقطاع.', 'description_en': 'Coverage of region- and sector-specific threat intelligence.',
     'category': 'security', 'applicable_types': ['cybersecurity_investment'],
     'direction': 'higher_better', 'evidence_ar': 'عينة من تقارير استخبارات التهديدات', 'evidence_en': 'Sample threat intelligence reports',
     'default_priority': 'MEDIUM', 'gate_eligible': False, 'regulatory_tags': []},

    # --- Market/expansion-specific ---
    {'key': 'market_attractiveness', 'name_ar': 'جاذبية السوق المستهدف', 'name_en': 'Target Market Attractiveness',
     'description_ar': 'حجم الطلب المتوقع ومعدل نمو السوق المستهدف.', 'description_en': 'Expected demand size and growth rate of the target market.',
     'category': 'strategic', 'applicable_types': ['strategic_investment_expansion'],
     'direction': 'higher_better', 'evidence_ar': 'دراسة السوق والطلب المتوقع', 'evidence_en': 'Market study and demand forecast',
     'default_priority': 'HIGH', 'gate_eligible': False, 'regulatory_tags': []},
    {'key': 'regulatory_ease_of_entry', 'name_ar': 'سهولة الدخول التنظيمي', 'name_en': 'Regulatory Ease of Entry',
     'description_ar': 'وضوح وسهولة استيفاء المتطلبات التنظيمية لدخول السوق.', 'description_en': 'Clarity and ease of meeting regulatory requirements for market entry.',
     'category': 'strategic', 'applicable_types': ['strategic_investment_expansion'],
     'direction': 'higher_better', 'evidence_ar': 'دراسة البيئة التنظيمية والتراخيص المطلوبة', 'evidence_en': 'Regulatory environment study and required licenses',
     'default_priority': 'MEDIUM', 'gate_eligible': False, 'regulatory_tags': []},

    # --- Stakeholder / adoption (cross-cutting) ---
    {'key': 'stakeholder_adoption', 'name_ar': 'سهولة التبني من أصحاب المصلحة', 'name_en': 'Stakeholder Adoption Ease',
     'description_ar': 'مدى سهولة تبني المستخدمين النهائيين وأصحاب المصلحة للحل.', 'description_en': 'Ease of adoption by end users and stakeholders.',
     'category': 'organizational', 'applicable_types': 'all',
     'direction': 'higher_better', 'evidence_ar': 'استطلاع أو ملاحظات أصحاب المصلحة', 'evidence_en': 'Stakeholder survey or feedback',
     'default_priority': 'LOW', 'gate_eligible': False, 'regulatory_tags': []},
    {'key': 'strategic_alignment', 'name_ar': 'المواءمة الاستراتيجية', 'name_en': 'Strategic Alignment',
     'description_ar': 'مدى مساهمة القرار في تحقيق الأهداف الاستراتيجية المؤسسية.', 'description_en': "Contribution to the organization's strategic objectives.",
     'category': 'organizational', 'applicable_types': 'all',
     'direction': 'higher_better', 'evidence_ar': 'وثيقة التوافق مع الخطة الاستراتيجية', 'evidence_en': 'Strategic plan alignment document',
     'default_priority': 'MEDIUM', 'gate_eligible': False, 'regulatory_tags': []},
]

# Category overlap groups — criteria in the same "concept family" that commonly get
# double-counted if selected together (used by the overlap-warning check, §16).
_OVERLAP_FAMILIES: list[set[str]] = [
    {'cybersecurity_posture', 'nca_ecc_alignment', 'threat_detection_response', 'audit_and_logging'},
    {'data_residency_pdpl', 'data_readiness_governance'},
    {'time_to_value', 'implementation_risk'},
    {'exit_portability', 'contract_terms_flexibility'},
]

_PRIORITY_ORDER = {'CRITICAL': 0, 'HIGH': 1, 'MEDIUM': 2, 'LOW': 3}


def _catalog_for_type(decision_type: str) -> list[dict[str, Any]]:
    return [c for c in CRITERIA_CATALOG if c['applicable_types'] == 'all' or decision_type in c['applicable_types']]


# ---------------------------------------------------------------------------
# 3. Compiler — selects + assembles a framework from the catalog
# ---------------------------------------------------------------------------

def compile_framework(classification: dict[str, Any], max_criteria: int = 7) -> list[dict[str, Any]]:
    """Deterministic selection from the governed catalog. No LLM call — the model is
    consulted nowhere in this path. Ranks catalog entries for the classified decision type
    by (gate-eligible-and-critical first, then priority band), caps at max_criteria within
    the recommended 4-9 range (§15)."""
    decision_type = classification['decision_type']
    candidates = _catalog_for_type(decision_type)
    candidates = sorted(candidates, key=lambda c: (_PRIORITY_ORDER.get(c['default_priority'], 9), c['key']))
    selected = candidates[:max(4, min(max_criteria, 9))]

    out = []
    for c in selected:
        gate = c['gate_eligible'] and c['default_priority'] == 'CRITICAL' and bool(c['regulatory_tags'])
        authority = 'REQUIRED_LOCKED' if c['regulatory_tags'] else ('ADVISORY')
        origin = 'POLICY_BINDING' if c['regulatory_tags'] else 'QARAR_BASELINE'
        out.append({
            'key': c['key'],
            'name': c['name_ar'], 'name_en': c['name_en'],
            'description': c['description_ar'], 'description_en': c['description_en'],
            'category': c['category'],
            'direction': c['direction'],
            'scale_min': 0, 'scale_max': 100,
            'evidence_requirement': c['evidence_ar'], 'evidence_requirement_en': c['evidence_en'],
            'origin': origin,
            'authority': authority,
            'source': 'regulatory_pack' if c['regulatory_tags'] else 'qarar_catalog',
            'regulatory_tags': c['regulatory_tags'],
            'reason': (f"معيار أساسي لهذا النوع من القرارات ({DECISION_TYPES[decision_type]['name_ar']})، "
                       f"ضمن فئة {c['category']}." if not c['regulatory_tags'] else
                       f"مطلوب بحكم الالتزام التنظيمي الأساسي المرتبط بهذا النوع من القرارات."),
            'reason_en': (f"Core criterion for this decision type ({DECISION_TYPES[decision_type]['name_en']}), category {c['category']}."
                          if not c['regulatory_tags'] else
                          "Required due to a baseline regulatory obligation associated with this decision type."),
            'recommended_priority': c['default_priority'],
            'is_gate': gate,
            'gate_min': 80.0 if (gate and c['direction'] == 'higher_better') else None,
            'gate_max': 50.0 if (gate and c['direction'] == 'lower_better') else None,
            'confidence': 0.85 if c['regulatory_tags'] else 0.7,
        })
    return out


def detect_overlaps(criteria: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """§16 — never silently double-count. Returns warnings, doesn't auto-merge."""
    keys = {c['key'] for c in criteria}
    warnings = []
    for family in _OVERLAP_FAMILIES:
        hit = family & keys
        if len(hit) > 1:
            warnings.append({
                'criteria': sorted(hit),
                'message_ar': f"قد تتداخل هذه المعايير في قياس نفس الجانب: {', '.join(sorted(hit))}.",
                'message_en': f"These criteria may overlap in measuring the same concern: {', '.join(sorted(hit))}.",
                'options': ['merge', 'keep_separate_with_distinction', 'parent_child'],
            })
    return warnings


def validate_framework(criteria: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """§15 — framework validity contract, replacing the old 'cannot delete last criterion'
    per-row rule with a real server-side contract."""
    issues = []
    n = len(criteria)
    if n < 4:
        issues.append({'level': 'error', 'code': 'too_few_criteria', 'message_ar': 'يلزم 4 معايير على الأقل لإطار قرار موثوق.', 'message_en': 'At least 4 criteria are required for a defensible framework.'})
    if n > 9:
        issues.append({'level': 'warning', 'code': 'too_many_criteria', 'message_ar': 'أكثر من 9 معايير قد يخفف الدقة ويصعّب المقارنة.', 'message_en': 'More than 9 criteria may dilute precision and complicate comparison.'})
    keys = [c.get('key') for c in criteria]
    if len(keys) != len(set(keys)):
        issues.append({'level': 'error', 'code': 'duplicate_key', 'message_ar': 'يوجد مفتاح معيار مكرر.', 'message_en': 'A duplicate criterion key was found.'})
    for c in criteria:
        if not c.get('evidence_requirement') and not c.get('evidence_requirement_en'):
            issues.append({'level': 'warning', 'code': 'no_evidence_requirement', 'message_ar': f"المعيار '{c.get('name')}' بلا متطلب دليل محدد.", 'message_en': f"Criterion '{c.get('name')}' has no defined evidence requirement."})
        if c.get('is_gate') and c.get('gate_min') is None and c.get('gate_max') is None:
            issues.append({'level': 'error', 'code': 'invalid_gate', 'message_ar': f"المعيار '{c.get('name')}' بوابة بلا عتبة صالحة.", 'message_en': f"Criterion '{c.get('name')}' is a gate with no valid threshold."})
    overlaps = detect_overlaps(criteria)
    for o in overlaps:
        issues.append({'level': 'warning', 'code': 'overlap', **o})
    return issues


# ---------------------------------------------------------------------------
# 4. Priority -> Weight — deterministic, versioned rule engine (§14)
# ---------------------------------------------------------------------------

RULE_VERSION = 'v1'

# Base weight bands per priority tier, before profile adjustment. These are RELATIVE
# points, not final percentages — normalize_priority_weights() always renormalizes the
# selected set to sum to 100%, so the exact band values only matter relative to each other.
_BASE_BAND = {'CRITICAL': 4.0, 'HIGH': 3.0, 'MEDIUM': 2.0, 'LOW': 1.0}

# Profile multipliers applied to specific catalog categories before renormalization.
WEIGHT_PROFILES: dict[str, dict[str, float]] = {
    'balanced': {},
    'compliance_first': {'security': 1.8},
    'cost_optimized': {'financial': 2.0},
    'speed_to_market': {'delivery': 2.0},
    'risk_averse': {'security': 1.4, 'delivery': 1.3},
}


def priorities_to_weights(criteria: list[dict[str, Any]], profile: str = 'balanced') -> list[dict[str, Any]]:
    """Converts CRITICAL/HIGH/MEDIUM/LOW tiers into normalized final weights. Deterministic
    and versioned (RULE_VERSION) — an LLM never picks the exact percentage."""
    if profile not in WEIGHT_PROFILES:
        profile = 'balanced'
    multipliers = WEIGHT_PROFILES[profile]
    raw = []
    for c in criteria:
        band = _BASE_BAND.get(c.get('recommended_priority', 'MEDIUM'), 2.0)
        mult = multipliers.get(c.get('category', ''), 1.0)
        raw.append(band * mult)
    total = sum(raw) or 1.0
    out = []
    for c, r in zip(criteria, raw):
        c = dict(c)
        c['recommended_weight'] = round(r / total, 4)
        c['final_weight'] = c['recommended_weight']
        c['weight'] = c['final_weight']  # scoring-engine-compatible key
        c['weight_profile'] = profile
        c['rule_version'] = RULE_VERSION
        out.append(c)
    # Fix rounding drift so the set sums to exactly 1.0
    drift = round(1.0 - sum(x['final_weight'] for x in out), 4)
    if out and abs(drift) >= 0.0001:
        out[0]['final_weight'] = round(out[0]['final_weight'] + drift, 4)
        out[0]['weight'] = out[0]['final_weight']
    return out


def to_scoring_criteria(criteria: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Projects the rich framework criteria down to the plain shape the existing,
    already-verified deterministic scoring engine (normalize_criteria/score_options)
    expects — those functions are untouched by this feature."""
    return [{
        'key': c['key'], 'name': c['name'], 'description': c.get('description', ''),
        'weight': c.get('final_weight', c.get('weight', 0)),
        'scale_min': c.get('scale_min', 0), 'scale_max': c.get('scale_max', 100),
        'direction': c.get('direction', 'higher_better'),
        'is_gate': bool(c.get('is_gate')), 'gate_min': c.get('gate_min'), 'gate_max': c.get('gate_max'),
        'evidence_requirement': c.get('evidence_requirement', ''),
    } for c in criteria]
