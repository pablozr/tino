import { invariantGraders } from "./invariants.ts";

export const graders = Object.fromEntries(invariantGraders.map((grader) => [grader.name, grader]));

export const invariantNames = invariantGraders.map((grader) => grader.name);
