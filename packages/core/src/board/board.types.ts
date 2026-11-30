import type { LessonRef } from "../lesson/lesson.types.ts";

export type BoardCard = {
  id: string;
  kind: "lesson" | "planned" | "recall";
  title: string;
  minutes: number | null;
  lessonRef: LessonRef | null;
  scheduledFor: string | null;
  completedAt: string | null;
};

export type BoardLane = {
  courseId: string;
  title: string;
  done: number;
  total: number;
  idleDays: number | null;
  columns: { saved: BoardCard[]; todo: BoardCard[]; week: BoardCard[]; done: BoardCard[] };
};

export type Board = { pending: number; lanes: BoardLane[] };
