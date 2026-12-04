import { useEffect, useState } from "react";
import { Alert, Card, Descriptions, Drawer, Empty, Spin, Tag, Typography } from "antd";
import { CheckCircleOutlined, CloseCircleOutlined } from "@ant-design/icons";
import { normalizeApiError } from "@/api/apiError";
import { getQuizAttemptResult } from "../api/quizApi";
import type { QuizSubmitResult } from "../quiz-types";

interface QuizResultDrawerProps {
  attemptId: string | null;
  title?: string;
  onClose: () => void;
}

export default function QuizResultDrawer({
  attemptId,
  title,
  onClose,
}: QuizResultDrawerProps) {
  const [result, setResult] = useState<QuizSubmitResult | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loading = Boolean(attemptId) && loadedId !== attemptId;

  useEffect(() => {
    if (!attemptId) return;
    const controller = new AbortController();
    getQuizAttemptResult(attemptId, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setResult(data);
        setError(null);
        setLoadedId(attemptId);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setResult(null);
        setError(normalizeApiError(cause).message);
        setLoadedId(attemptId);
      });
    return () => controller.abort();
  }, [attemptId]);

  const effectiveResult = attemptId && loadedId === attemptId ? result : null;
  const effectiveError = attemptId && loadedId === attemptId ? error : null;

  return (
    <Drawer
      open={Boolean(attemptId)}
      onClose={onClose}
      title={title ? `Quiz result · ${title}` : "Quiz attempt result"}
      size="large"
      destroyOnHidden
    >
      {loading ? (
        <div role="status" style={{ padding: 32, textAlign: "center" }}>
          <Spin /> <span style={{ marginLeft: 8 }}>Loading attempt result…</span>
        </div>
      ) : effectiveError ? (
        <Alert
          type="error"
          showIcon
          title="Could not load attempt result"
          description={effectiveError}
        />
      ) : !effectiveResult ? (
        <Empty description="No result available for this attempt." />
      ) : (
        <>
          <Descriptions column={1} bordered size="small">
            {effectiveResult.attempt_number != null && (
              <Descriptions.Item label="Attempt">
                Attempt {effectiveResult.attempt_number}
              </Descriptions.Item>
            )}
            <Descriptions.Item label="Attempt score">
              {effectiveResult.score == null ? "—" : `${effectiveResult.score}%`}
            </Descriptions.Item>
            <Descriptions.Item label="Final quiz grade">
              {effectiveResult.final_score == null
                ? "—"
                : `${effectiveResult.final_score}%`}
              {effectiveResult.grading_method && (
                <Tag style={{ marginLeft: 8 }}>{effectiveResult.grading_method}</Tag>
              )}
            </Descriptions.Item>
            <Descriptions.Item label="Passing threshold">
              {effectiveResult.required_score == null
                ? "Not specified"
                : `${effectiveResult.required_score}%`}
            </Descriptions.Item>
            <Descriptions.Item label="Pass status (final grade)">
              {effectiveResult.passed == null ? (
                "—"
              ) : effectiveResult.passed ? (
                <Tag color="green">Passed</Tag>
              ) : (
                <Tag color="red">Not passed</Tag>
              )}
            </Descriptions.Item>
            <Descriptions.Item label="Submitted">
              {effectiveResult.submitted_at
                ? new Date(effectiveResult.submitted_at).toLocaleString()
                : "—"}
              {effectiveResult.auto_submitted && (
                <Tag color="orange" style={{ marginLeft: 8 }}>
                  Auto-submitted
                </Tag>
              )}
            </Descriptions.Item>
          </Descriptions>

          {effectiveResult.questions && effectiveResult.questions.length > 0 && (
            <div style={{ marginTop: 20 }}>
              <Typography.Title level={5}>Question breakdown</Typography.Title>
              <Typography.Paragraph type="secondary" style={{ fontSize: 12 }}>
                Your selected responses and earned points are shown below. Answer keys are withheld.
              </Typography.Paragraph>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {effectiveResult.questions.map((question, index) => {
                  const selectedSet = new Set(question.selected_option_ids);
                  const selectedLabels = question.options
                    .filter((opt) => selectedSet.has(opt.option_id))
                    .map((opt) => opt.content);
                  return (
                    <Card key={question.question_id} size="small">
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                        <Typography.Text strong>
                          Question {index + 1}: {question.content}
                        </Typography.Text>
                        <Tag
                          color={question.is_correct ? "green" : "red"}
                          icon={question.is_correct ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
                        >
                          {question.is_correct ? "Correct" : "Incorrect"} ({question.points_earned}/{question.points_awarded})
                        </Tag>
                      </div>
                      <div style={{ marginTop: 8 }}>
                        <Typography.Text type="secondary">Your answer: </Typography.Text>
                        <Typography.Text>
                          {selectedLabels.length > 0 ? selectedLabels.join(", ") : "No answer selected"}
                        </Typography.Text>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </Drawer>
  );
}
