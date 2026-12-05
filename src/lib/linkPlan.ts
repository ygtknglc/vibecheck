export type Idea = { title: string; why: string; duration: string; budget: '$' | '$$' | '$$$'; area: string; mapsQuery: string };
export type PlanStatus = 'open' | 'final' | 'closed';
export type Activity = { id: number; idea: Idea };
export type TimeOption = { id: number; at: number };
export type Voter = { name: string; optionIds: number[] };
export type Final = { activityId: number; timeId: number };
export type OwnerPlan = { id: string; token: string; prompt: string; status: PlanStatus; revision: number; expiresAt: number; activities: Activity[]; times: TimeOption[]; voters: Voter[]; final?: Final };
export type PublicPlanView = { ownerName: string; status: 'open' | 'final'; activities: Activity[]; times: TimeOption[]; voters?: Voter[]; mine?: Voter; final?: Final };

export type IdeaRequest = { prompt: string; area: string; people?: number; budget?: Idea['budget']; day?: string; note?: string };
export type IdeaResult = { source: 'ai' | 'catalog'; ideas: Idea[] };

const limits = { title: 80, why: 300, duration: 40, area: 80, mapsQuery: 120 } as const;
export function isIdea(value: unknown): value is Idea {
  if (!value || typeof value !== 'object') return false;
  const idea = value as Record<string, unknown>;
  return Object.entries(limits).every(([key, max]) => {
    const text = idea[key];
    return typeof text === 'string' && text.trim().length > 0 && text.length <= max;
  }) && ['$', '$$', '$$$'].includes(idea.budget as string);
}
/** Keeps only the known fields, so extra input never reaches storage. */
export const cleanIdea = ({ title, why, duration, budget, area, mapsQuery }: Idea): Idea => ({ title, why, duration, budget, area, mapsQuery });
