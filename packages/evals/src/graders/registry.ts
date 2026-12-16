import { conceptGraders } from "./concepts.ts";
import { discoveryGraders } from "./discovery.ts";
import { fileGraders } from "./files.ts";
import { gradingGraders } from "./grading.ts";
import { invariantGraders } from "./invariants.ts";
import { languageGraders } from "./language.ts";
import { lessonGraders } from "./lesson.ts";
import { replyGraders } from "./reply.ts";
import { sessionGraders } from "./session.ts";
import { toolGraders } from "./tools.ts";

const all = [...conceptGraders, ...invariantGraders, ...fileGraders, ...discoveryGraders, ...gradingGraders, ...languageGraders, ...lessonGraders, ...sessionGraders, ...replyGraders, ...toolGraders];

export const graders = Object.fromEntries(all.map((grader) => [grader.name, grader]));

export const invariantNames = invariantGraders.map((grader) => grader.name);
