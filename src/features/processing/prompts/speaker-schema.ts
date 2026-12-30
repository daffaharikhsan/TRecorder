export const SPEAKER_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["roster", "lines"],
  properties: {
    roster: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "name", "role", "notes"],
        properties: {
          label: { type: "string" },
          name: { type: "string" },
          role: { type: "string" },
          notes: { type: "string" },
        },
      },
    },
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "speaker"],
        properties: { id: { type: "integer" }, speaker: { type: "string" } },
      },
    },
  },
};
