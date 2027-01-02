import { authorCourseTool } from "../../tools/author-course.tool.ts";
import { authorLessonTool } from "../../tools/author-lesson.tool.ts";
import { discoverTopicsTool } from "../../tools/discover-topics.tool.ts";
import { fixLessonTool } from "../../tools/fix-lesson.tool.ts";
import { readDiscoveryProposalTool } from "../../tools/read-discovery-proposal.tool.ts";
import { readLessonTool } from "../../tools/read-lesson.tool.ts";
import { readStateTool } from "../../tools/read-state.tool.ts";
import { saveInterestTool } from "../../tools/save-interest.tool.ts";
import { searchVaultTool } from "../../tools/search-vault.tool.ts";
import { updateSavedTool } from "../../tools/update-saved.tool.ts";
import { writePlanTool } from "../../tools/write-plan.tool.ts";
import { writeProfileTool } from "../../tools/write-profile.tool.ts";

export const chatTools = [readStateTool, readLessonTool, searchVaultTool, authorLessonTool, fixLessonTool, authorCourseTool, discoverTopicsTool, readDiscoveryProposalTool, saveInterestTool, updateSavedTool, writeProfileTool, writePlanTool];
export const interviewTools = [readStateTool, writeProfileTool, writePlanTool, authorCourseTool];
