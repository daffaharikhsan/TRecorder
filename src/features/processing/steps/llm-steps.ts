export const LLM_STEPS = ["speakers", "tidy", "minutes", "translate"] as const;
export type LlmStep = (typeof LLM_STEPS)[number];
