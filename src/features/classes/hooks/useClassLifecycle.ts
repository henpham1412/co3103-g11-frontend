import { useCallback } from "react";
import { getClassDetails } from "../api/classApi";
import { useProgressResource } from "./useProgressResource";

export function useClassLifecycle(classId: string) {
  const load = useCallback(async (signal: AbortSignal) => {
    const details = await getClassDetails(classId, signal);
    if (details.class_id !== classId || (details.status !== "ACTIVE" && details.status !== "ARCHIVED")) {
      throw new Error("The LMS did not verify this class status.");
    }
    return details.status;
  }, [classId]);
  const resource = useProgressResource(classId, load);
  return { ...resource, canWrite: resource.data === "ACTIVE", archived: resource.data === "ARCHIVED" };
}
