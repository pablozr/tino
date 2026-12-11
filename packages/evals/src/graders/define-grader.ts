import { z } from "zod";
import type { EvalCase, EvalObservation, GraderResult } from "@tino/core";

type Check = { pass: boolean; detail: string };

/** Um corretor em código: função pura sobre a observação, com o zod dos seus params (estrito, para pegar erro de digitação no YAML). */
export function defineGrader<Shape extends z.ZodRawShape, Observation extends Partial<EvalObservation> = EvalObservation>(spec: {
  name: string;
  invariant?: boolean;
  params: Shape;
  check: (obs: Observation, params: z.infer<z.ZodObject<Shape>>, kase: EvalCase) => Check;
}) {
  const params = z.strictObject(spec.params);
  return {
    name: spec.name,
    params,
    run(obs: Observation, rawParams: unknown, kase: EvalCase): GraderResult {
      const { pass, detail } = spec.check(obs, params.parse(rawParams), kase);
      return { name: spec.name, kind: "code", critical: spec.invariant === true || kase.critical, pass, detail };
    },
  };
}
