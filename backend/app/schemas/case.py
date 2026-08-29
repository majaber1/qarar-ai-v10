from datetime import date,datetime
from typing import Any,Literal
from pydantic import BaseModel,ConfigDict,Field,field_validator

class ScoringCriterion(BaseModel):
    key:str=Field(min_length=1,max_length=80,pattern=r'^[a-zA-Z0-9_-]+$')
    name:str=Field(min_length=2,max_length=120)
    description:str=Field(default='',max_length=1000)
    weight:float=Field(ge=0)
    scale_min:float=0
    scale_max:float=100
    direction:Literal['higher_better','lower_better']='higher_better'
    missing_policy:Literal['incomplete','exclude']='incomplete'
    is_gate:bool=False
    gate_min:float|None=None
    gate_max:float|None=None
    evidence_requirement:str|None=None

class DecisionOptionInput(BaseModel):
    id:str=Field(min_length=1,max_length=80)
    title:str=Field(min_length=2,max_length=250)
    description:str=Field(default='',max_length=2000)
    benefits:list[str]|None=None
    risks:list[str]|None=None
    conditions:list[str]|None=None
    criterion_scores:dict[str,float]|None=None
    criterion_provenance:dict[str,Any]|None=None

class CaseCreate(BaseModel):
    project_id:int|None=None
    title:str=Field(min_length=3,max_length=250)
    description:str=Field(min_length=10)
    urgency:Literal['low','medium','high','critical']='medium'
    category:str|None=None
    language:Literal['ar','en']='ar'
    scoring_weights:dict[str,float]|None=None
    scoring_criteria:list[ScoringCriterion]|None=None
    options:list[DecisionOptionInput]|None=None

class CaseUpdate(BaseModel):
    title:str|None=Field(default=None,min_length=3,max_length=250)
    description:str|None=Field(default=None,min_length=10)
    urgency:Literal['low','medium','high','critical']|None=None
    category:str|None=None
    project_id:int|None=None
    scoring_weights:dict[str,float]|None=None
    scoring_criteria:list[ScoringCriterion]|None=None
    options:list[DecisionOptionInput]|None=None

class CaseTransitionRequest(BaseModel):
    status:Literal['draft','open','needs_information','ready_for_analysis','analyzing','recommendation_ready','pending_approval','approved','rejected','deferred','reopened','archived']
    reason:str=Field(min_length=3,max_length=1000)

class ApprovalRequest(BaseModel):
    option_id:str
    decision_owner:str=Field(min_length=2)
    due_date:date|None=None

class ScoreOverrideRequest(BaseModel):
    option_id:str=Field(min_length=1,max_length=80)
    criterion_key:str=Field(min_length=1,max_length=80)
    new_score:float
    reason:str=Field(min_length=3,max_length=1000)

class CaseResponse(BaseModel):
    id:int
    tenant_id:str
    created_by:str
    project_id:int|None
    title:str
    description:str
    urgency:str
    category:str|None
    language:str
    status:str
    selected_agents:list[str]|None
    skipped_agents:list[str]|None
    agent_results:dict[str,Any]|None
    analysis:dict[str,Any]|None
    audit_log:list[dict[str,Any]]|None
    analysis_source:str|None
    approved_option:str|None
    decision_owner:str|None
    due_date:date|None
    pending_clarifications:list[str]|None=None
    clarification_answers:dict[str,Any]|None=None
    scoring_weights:dict[str,float]|None=None
    scoring_criteria:list[dict[str,Any]]|None=None
    calculation_metadata:dict[str,Any]|None=None
    options:list[dict[str,Any]]|None=None
    score_provenance:dict[str,Any]|None=None
    override_history:list[dict[str,Any]]|None=None
    created_at:datetime
    updated_at:datetime
    model_config=ConfigDict(from_attributes=True)

    @field_validator('pending_clarifications',mode='before')
    @classmethod
    def _coerce_pending_clarifications(cls,v):
        # Historical rows may hold LLM-produced objects (e.g. {'item':...,'impact':...})
        # instead of plain strings; never let a shape mismatch 500 a read. Fail open.
        if v is None:
            return None
        if not isinstance(v,list):
            return None
        out=[]
        for item in v:
            if isinstance(item,str):
                out.append(item)
            elif isinstance(item,dict):
                out.append(str(item.get('item') or item.get('description') or item.get('text') or item))
            else:
                out.append(str(item))
        return out
