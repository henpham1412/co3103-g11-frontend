export type QuizQuestionType = "MCQ_SINGLE" | "MCQ_MULTIPLE" | "TRUE_FALSE";
export type QuizAttemptStatus = "IN_PROGRESS" | "SUBMITTED";
export type QuizGradingMethod = "HIGHEST" | "AVERAGE" | "LAST";
export type QuizEligibilityState =
  | "AVAILABLE"
  | "RESUME"
  | "EXPIRED_IN_PROGRESS"
  | "ATTEMPTS_EXHAUSTED"
  | "NOT_OPEN"
  | "DEADLINE_PASSED"
  | "CLASS_ARCHIVED"
  | "UNAVAILABLE";

export interface QuizOption {
  option_id: string;
  content: string;
  order_index?: number;
}

export interface QuizQuestion {
  question_id: string;
  question_type: QuizQuestionType;
  content: string;
  points_awarded: number;
  points_deducted?: number;
  order_index: number;
  options: QuizOption[];
  selected_option_ids?: string[];
}

export interface QuizSettings {
  quiz_id: string;
  activity_id: string;
  time_limit_minutes: number;
  attempts_allowed: number;
  grading_method: QuizGradingMethod;
  opening_time: string | null;
  deadline: string;
  required_score: number | null;
  title?: string;
  description?: string | null;
  attempts_used?: number;
  current_score?: number | null;
  current_attempt?: QuizAttempt | null;
  attempts?: QuizAttemptSummary[];
}

export interface StudentQuizOverview {
  quiz_id: string;
  activity_id: string;
  class_id: string;
  class_status: "ACTIVE" | "ARCHIVED";
  title: string;
  description: string | null;
  time_limit_minutes: number;
  attempts_allowed: number;
  attempts_used: number;
  attempts_remaining: number;
  grading_method: QuizGradingMethod;
  opening_time: string | null;
  deadline: string;
  required_score: number | null;
  final_score: number | null;
  passed: boolean | null;
  has_questions: boolean;
  can_start_or_resume: boolean;
  eligibility_state: QuizEligibilityState;
  in_progress_attempt: {
    attempt_id: string;
    attempt_number: number;
    started_at: string;
    end_at: string;
    remaining_seconds: number;
  } | null;
  attempts: QuizAttemptSummary[];
}

export interface QuizAttemptSummary {
  attempt_id: string;
  attempt_number: number;
  status: QuizAttemptStatus;
  score: number | null;
  submitted_at: string | null;
  started_at: string;
  graded_at?: string | null;
  auto_submitted: boolean;
  passed?: boolean | null;
}

export interface QuizAttempt {
  attempt_id: string;
  quiz_id: string;
  attempt_number: number;
  status: QuizAttemptStatus;
  started_at: string;
  end_at: string;
  remaining_seconds: number;
  questions: QuizQuestion[];
  score?: number | null;
  required_score?: number | null;
  passed?: boolean | null;
  submitted_at?: string | null;
  auto_submitted?: boolean;
}

export interface QuizQuestionResult {
  question_id: string;
  order_index: number;
  question_type: QuizQuestionType;
  content: string;
  points_awarded: number;
  points_deducted: number;
  points_earned: number;
  is_correct: boolean;
  selected_option_ids: string[];
  options: QuizOption[];
}

export interface QuizSubmitResult {
  attempt_id: string;
  status: "SUBMITTED";
  auto_submitted: boolean;
  score: number | null;
  required_score: number | null;
  passed: boolean | null;
  submitted_at: string | null;
  final_score?: number | null;
  grading_method?: QuizGradingMethod | null;
  attempt_number?: number | null;
  started_at?: string | null;
  questions?: QuizQuestionResult[] | null;
}

export interface AssessmentHistoryItem {
  /** For QUIZ rows this is the attempt_id; for ASSIGNMENT rows may be null when submission_id is set. */
  attempt_id: string | null;
  submission_id?: string | null;
  class_id: string;
  class_title?: string | null;
  class_status?: "ACTIVE" | "ARCHIVED" | null;
  lesson_id?: string | null;
  activity_id: string;
  activity_title: string;
  assessment_id?: string | null;
  /** Only present for QUIZ rows. */
  attempt_number?: number | null;
  type: "QUIZ" | "ASSIGNMENT";
  /** QUIZ: IN_PROGRESS | SUBMITTED. ASSIGNMENT: SUBMITTED | GRADED. */
  status: QuizAttemptStatus | "GRADED";
  started_at?: string | null;
  submitted_at: string | null;
  graded_at?: string | null;
  score: number | null;
  final_score?: number | null;
  required_score?: number | null;
  grading_method?: QuizGradingMethod | null;
  passed?: boolean | null;
  auto_submitted?: boolean | null;
  feedback: string | null;
  is_late?: boolean | null;
  file_name?: string | null;
  mime_type?: string | null;
  size_bytes?: number | null;
}

export interface AssessmentHistoryResponse {
  items: AssessmentHistoryItem[];
  page: number;
  size: number;
  total_items: number;
  total_pages: number;
}
