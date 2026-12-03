import { useEffect, useState } from "react";
import { Alert, Spin } from "antd";
import { useParams } from "react-router-dom";
import { normalizeApiError } from "@/api/apiError";
import { getClassOutline } from "../api/classApi";
import { useClassLifecycle } from "../hooks/useClassLifecycle";
import ClassLifecycleNotice from "../components/ClassLifecycleNotice";
import type { ClassOutlineActivity } from "../types";
import QuizActivityPage from "./QuizActivityPage";
import AssignmentActivityPage from "./AssignmentActivityPage";
import ClassActivityPlaceholderPage from "./ClassActivityPlaceholderPage";

export default function ClassActivityPage() {
  const { classId = "", lessonId = "", activityId = "" } = useParams();
  return (
    <ClassActivityView
      key={`${classId}:${lessonId}:${activityId}`}
      classId={classId}
      lessonId={lessonId}
      activityId={activityId}
    />
  );
}

function ClassActivityView({
  classId,
  lessonId,
  activityId,
}: {
  classId: string;
  lessonId: string;
  activityId: string;
}) {
  const [activity, setActivity] = useState<ClassOutlineActivity>();
  const lifecycle = useClassLifecycle(classId);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!classId || !lessonId || !activityId) {
      return;
    }
    const controller = new AbortController();
    getClassOutline(classId, controller.signal)
      .then((outline) => {
        if (controller.signal.aborted) return;
        if (outline.class_id !== classId) {
          setError("This activity is not available in the lesson.");
          return;
        }
        const lesson = outline.chapters
          .flatMap((chapter) => chapter.lessons)
          .find((item) => item.lesson_id === lessonId);
        const found = lesson?.activities?.find((item) => item.activity_id === activityId);
        if (found) setActivity(found);
        else setError("This activity is not available in the lesson.");
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(normalizeApiError(cause).message);
      });
    return () => controller.abort();
  }, [classId, lessonId, activityId]);

  if (!classId || !lessonId || !activityId) {
    return (
      <Alert
        type="error"
        title="Could not load activity"
        description="This activity is not available in the lesson."
      />
    );
  }
  if (error) return <Alert type="error" title="Could not load activity" description={error} />;
  if (!activity) return <div role="status"><Spin /> Loading activity…</div>;
  if (activity.activity_type === "QUIZ") {
    return (
      <QuizActivityPage
        activityTitle={activity.title}
        activityDescription={activity.description}
        classStatus={lifecycle.data}
        writeEnabled={lifecycle.canWrite}
        lifecycleNotice={<ClassLifecycleNotice {...lifecycle} />}
      />
    );
  }
  if (activity.activity_type === "ASSIGNMENT") {
    return (
      <AssignmentActivityPage
        activityTitle={activity.title}
        activityDescription={activity.description}
        classStatus={lifecycle.data}
        writeEnabled={lifecycle.canWrite}
        lifecycleNotice={<ClassLifecycleNotice {...lifecycle} />}
      />
    );
  }
  return <ClassActivityPlaceholderPage />;
}
