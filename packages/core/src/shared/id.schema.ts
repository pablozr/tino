import { z } from "zod";

export const courseIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id do curso deve usar letras minúsculas, números e hífens");

export const conceptIdSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "id do conceito deve usar letras minúsculas, números e hífens")
  .max(48);

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "data deve estar no formato AAAA-MM-DD");

export const isoDateTimeSchema = z.iso.datetime({ offset: true });
