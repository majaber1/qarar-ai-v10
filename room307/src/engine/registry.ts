/**
 * Case registry: loads authored cases, deep-freezes them (the Case Truth is
 * immutable at runtime) and builds lookup indexes.
 */
import type { CaseDefinition, Character, ClaimDef, EvidenceDef, LocationDef, Secret, TopicDef } from "./types";
import { case001 } from "../cases/case001";

export interface CaseIndex {
  def: CaseDefinition;
  characters: Map<string, Character>;
  evidence: Map<string, EvidenceDef>;
  claims: Map<string, ClaimDef>;
  locations: Map<string, LocationDef>;
  topics: Map<string, TopicDef>;
  secrets: Map<string, { secret: Secret; character: Character }>;
}

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === "object" && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const v of Object.values(obj as Record<string, unknown>)) deepFreeze(v);
  }
  return obj;
}

export function buildIndex(def: CaseDefinition): CaseIndex {
  const secrets = new Map<string, { secret: Secret; character: Character }>();
  for (const c of def.characters) for (const s of c.secrets) secrets.set(s.id, { secret: s, character: c });
  return {
    def,
    characters: new Map(def.characters.map((c) => [c.id, c])),
    evidence: new Map(def.evidence.map((e) => [e.id, e])),
    claims: new Map(def.claims.map((c) => [c.id, c])),
    locations: new Map(def.locations.map((l) => [l.id, l])),
    topics: new Map(def.topics.map((t) => [t.id, t])),
    secrets,
  };
}

const registry = new Map<string, CaseIndex>();

export function registerCase(def: CaseDefinition): CaseIndex {
  const idx = buildIndex(deepFreeze(def));
  registry.set(def.id, idx);
  return idx;
}

registerCase(case001);

export function getCase(id: string): CaseIndex {
  const c = registry.get(id);
  if (!c) throw new Error(`Unknown case: ${id}`);
  return c;
}

export function listCases(): CaseIndex[] {
  return [...registry.values()];
}
