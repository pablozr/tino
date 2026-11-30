import { fileGraders } from "./files.ts";
import { invariantGraders } from "./invariants.ts";
import { lessonGraders } from "./lesson.ts";
import { sessionGraders } from "./session.ts";

export const graders = Object.fromEntries([...invariantGraders, ...fileGraders, ...lessonGraders, ...sessionGraders].map((grader) => [grader.name, grader]));

export const invariantNames = invariantGraders.map((grader) => grader.name);
