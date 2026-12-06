import { useQuery } from "@tanstack/react-query";
import { calibrationResponseSchema } from "@tino/core/api/response.schema.ts";
import { getJson } from "../api/client.ts";
import { queryKeys } from "../api/query-keys.ts";

export function useCalibration(courseId: string) {
  return useQuery({
    queryKey: [...queryKeys.calibration, courseId],
    queryFn: () => getJson(`/api/courses/${courseId}/calibration`, calibrationResponseSchema),
  });
}
