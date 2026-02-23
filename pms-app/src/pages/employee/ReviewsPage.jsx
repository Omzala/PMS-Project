import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  CheckCircle2,
  FileText,
  Loader2,
  MessageSquare,
  PlusCircle,
  ShieldCheck,
  Star,
} from 'lucide-react';
import EmployeePageShell, { EmployeeSection } from '../../components/shared/EmployeePageShell';
import api, { handleAPIError, reviewAPI } from '../../services/api';

const STAGE_LABELS = {
  employee: 'Employee',
  department_hod: 'Department HOD',
  vigilance: 'Vigilance',
  hr: 'HR',
};

const StagePill = ({ stage }) => {
  const status = stage.status || 'locked';
  const label = STAGE_LABELS[stage.key] || stage.label;
  return (
    <div className="flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium bg-white shadow-sm">
      <span className={`inline-flex h-2 w-2 rounded-full ${status === 'completed'
        ? 'bg-emerald-500'
        : status === 'in_progress'
          ? 'bg-blue-500'
          : 'bg-gray-300'
        }`}
      />
      <span>{label}</span>
      <span className="text-[var(--text-muted)]">
        {status === 'completed'
          ? 'Submitted'
          : status === 'in_progress'
            ? 'Drafting'
            : 'Pending'}
      </span>
    </div>
  );
};

const ReviewDetailModal = ({ review, onClose }) => {
  if (!review) return null;
  // RESTRICTION: Employees should only see their own submission. 
  // Future stages (HOD, Vigilance, HR) are hidden to simulate "Direct to HR".
  // UNLESS the review is completed, then they see the full record.
  // UPDATE: User requirement - Employees should NEVER see other stages' answers.
  const visibleStages = review.stages.filter(s => s.key === 'employee');

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="overflow-y-auto p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-[var(--text-strong)]">{review.title}</h2>
              <p className="text-sm text-[var(--text-muted)]">
                {review.periodLabel} ·{' '}
                {review.status === 'completed' ? 'Completed' : 'Submitted to HR'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-gray-100 px-3 py-1 text-sm text-[var(--text-muted)] hover:bg-gray-200"
            >
              Close
            </button>
          </div>

          <div className="mt-6 space-y-6">
            {visibleStages.map((stage) => (
              <div key={stage.key} className="rounded-2xl border border-gray-100 bg-gray-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-base font-semibold text-[var(--text-strong)]">{stage.label}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {stage.instructions || stage.description}
                    </p>
                  </div>
                  <StagePill stage={stage} />
                </div>
                {stage.answers?.length ? (
                  <div className="mt-4 space-y-4 rounded-xl bg-white p-4 shadow-sm">
                    {stage.answers.map((answer) => {
                      const question = stage.questions?.find(
                        (item) => item.questionId === answer.questionId,
                      );
                      return (
                        <div key={answer.questionId}>
                          <p className="text-sm font-medium text-[var(--text-strong)]">
                            {question?.label || answer.questionId}
                          </p>
                          <div className="mt-1">
                            {question?.type === 'rating' ? (
                              <div className="flex items-center gap-1">
                                {[1, 2, 3, 4, 5].map((star) => (
                                  <Star
                                    key={star}
                                    className={`h-4 w-4 ${(Number(answer.value) || 0) >= star
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-gray-300'
                                      }`}
                                  />
                                ))}
                                <span className="ml-2 text-sm font-medium text-[var(--text-strong)]">
                                  {answer.value || 0}/5
                                </span>
                              </div>
                            ) : (
                              <p className="text-sm text-[var(--text-strong)] whitespace-pre-wrap">
                                {typeof answer.value === 'boolean'
                                  ? (answer.value ? 'Yes' : 'No')
                                  : (answer.value ?? 'N/A')}
                              </p>
                            )}
                          </div>
                          {answer.comment && (
                            <p className="mt-1 text-xs text-[var(--text-muted)]">Comment: {answer.comment}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-4 rounded-xl border border-dashed border-gray-200 bg-white/80 p-4 text-sm text-[var(--text-muted)]">
                    No responses recorded yet.
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

const QuestionInput = ({ question, value, error, onChange }) => {
  const common = 'w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-[var(--text-strong)] focus:border-blue-500 focus:ring-blue-200';
  if (question.type === 'textarea') {
    return (
      <textarea
        rows={4}
        className={`${common} resize-none`}
        placeholder={question.placeholder}
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }

  if (question.type === 'select') {
    return (
      <select
        className={common}
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Select an option</option>
        {question.options?.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }

  if (question.type === 'boolean') {
    return (
      <div className="flex gap-6 py-2">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="radio"
            name={question.questionId}
            checked={value === true}
            onChange={() => onChange(true)}
            className="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          <span className="text-sm text-[var(--text-strong)]">Yes</span>
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="radio"
            name={question.questionId}
            checked={value === false}
            onChange={() => onChange(false)}
            className="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          <span className="text-sm text-[var(--text-strong)]">No</span>
        </label>
      </div>
    );
  }

  if (question.type === 'rating') {
    const { min = 1, max = 5, step = 1 } = question.ratingScale || {};
    return (
      <input
        type="number"
        className={common}
        min={min}
        max={max}
        step={step}
        value={value ?? ''}
        placeholder={`${min}-${max}`}
        onChange={(event) => onChange(event.target.value === '' ? '' : Number(event.target.value))}
      />
    );
  }

  return (
    <input
      type="text"
      className={common}
      placeholder={question.placeholder}
      value={value || ''}
      onChange={(event) => onChange(event.target.value)}
    />
  );
};

const ReviewSubmissionModal = ({
  isOpen,
  review,
  values,
  errors,
  submissionNote,
  isSubmitting,
  onChange,
  onClose,
  onSubmit,
  onNoteChange,
}) => {
  if (!isOpen || !review) return null;

  const employeeStage = review.stages.find(s => s.key === 'employee');
  if (!employeeStage) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="overflow-y-auto p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-[var(--text-strong)]">Complete Your Review</h2>
              <p className="text-sm text-[var(--text-muted)]">Please answer the following questions for {review.periodLabel}.</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-gray-100 px-3 py-1 text-sm text-[var(--text-muted)] hover:bg-gray-200"
            >
              Close
            </button>
          </div>

          <div className="mt-6 space-y-5">
            {employeeStage.questions.map((question) => (
              <div key={question.questionId}>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-[var(--text-strong)]">
                    {question.label}
                    {question.required && <span className="ml-1 text-rose-500">*</span>}
                  </p>
                  {question.helperText && (
                    <p className="text-xs text-[var(--text-muted)]">{question.helperText}</p>
                  )}
                </div>
                <div className="mt-2">
                  <QuestionInput
                    question={question}
                    value={values[question.questionId]}
                    error={errors[question.questionId]}
                    onChange={(val) => onChange(question.questionId, val)}
                  />
                  {errors[question.questionId] && (
                    <p className="mt-1 text-xs text-rose-500">{errors[question.questionId]}</p>
                  )}
                </div>
              </div>
            ))}

            <div>
              <p className="text-sm font-medium text-[var(--text-strong)]">Additional note (optional)</p>
              <textarea
                className="mt-2 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm text-[var(--text-strong)] focus:border-blue-500 focus:ring-blue-200"
                rows={3}
                placeholder="Provide any context for your manager..."
                value={submissionNote}
                onChange={(event) => onNoteChange(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-3 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-[var(--text-strong)] hover:bg-gray-50"
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onSubmit}
                disabled={isSubmitting}
                className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-blue-700 disabled:opacity-70"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Submit Review
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export const ReviewsPage = ({ user }) => {
  const [templates, setTemplates] = useState([]);

  const [alert, setAlert] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formValues, setFormValues] = useState({});
  const [formErrors, setFormErrors] = useState({});
  const [submissionNote, setSubmissionNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [detailReview, setDetailReview] = useState(null);
  const [submissionReview, setSubmissionReview] = useState(null); // The review being filled

  const employeeTemplate = useMemo(
    () => templates.find((stage) => stage.key === 'employee'),
    [templates],
  );

  /* TABS: 'pending' | 'completed' */
  const [activeTab, setActiveTab] = useState('pending');

  const [reviews, setReviews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch reviews function
  const fetchReviews = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await reviewAPI.listMine();
      setReviews(response.data.reviews || []);
    } catch (error) {
      setAlert({ type: 'error', message: 'Failed to load reviews.' });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  // Alias refetch for compatibility
  const refetch = fetchReviews;


  const normalizedRole = useMemo(() => {
    const rawRole =
      user?.role ??
      (typeof user?.roleId === 'object' ? user?.roleId?.name : user?.roleId) ??
      '';
    return rawRole ? rawRole.toString().toLowerCase() : '';
  }, [user]);

  const canViewReviewArtifacts = normalizedRole === 'admin' || normalizedRole === 'hod';

  const summary = useMemo(() => {
    const total = reviews?.length || 0;
    const completed = reviews?.filter((review) => review.status === 'completed').length || 0;
    const active = total - completed;
    const awaitingDepartment = reviews?.filter(
      (review) => review.currentStageKey === 'department_hod',
    ).length || 0;
    const withPdf = reviews?.filter((review) => review.pdf?.path).length || 0;

    const tiles = [
      { label: 'Active Reviews', value: active, icon: Calendar, color: 'text-blue-600' },
      { label: 'Completed', value: completed, icon: CheckCircle2, color: 'text-emerald-600' },
      { label: 'Awaiting HOD', value: awaitingDepartment, icon: ShieldCheck, color: 'text-amber-600' },
    ];

    if (canViewReviewArtifacts) {
      tiles.push({ label: 'PDF Ready', value: withPdf, icon: FileText, color: 'text-purple-600' });
    }

    return tiles;
  }, [reviews, canViewReviewArtifacts]);

  const handleChange = (questionId, value) => {
    setFormValues((prev) => ({ ...prev, [questionId]: value }));
    setFormErrors((prev) => {
      const clone = { ...prev };
      delete clone[questionId];
      return clone;
    });
  };

  const resetForm = () => {
    setFormValues({});
    setFormErrors({});
    setSubmissionNote('');
  };

  const handleSubmit = async () => {
    if (!submissionReview) return;
    const employeeStage = submissionReview.stages.find(s => s.key === 'employee');
    if (!employeeStage) return;

    const errors = {};
    employeeStage.questions.forEach((question) => {
      const value = formValues[question.questionId];
      if (question.required && (value === undefined || value === null || value === '')) {
        errors[question.questionId] = 'Required';
      } else if (question.type === 'rating' && value !== undefined && value !== null && value !== '') {
        const numVal = Number(value);
        if (numVal < 1 || numVal > 5) {
          errors[question.questionId] = 'Rating must be between 1 and 5';
        }
      }
    });

    if (Object.keys(errors).length) {
      setFormErrors(errors);
      return;
    }

    const answers = employeeStage.questions.map((question) => ({
      questionId: question.questionId,
      value: formValues[question.questionId] ?? '',
    }));

    try {
      setIsSubmitting(true);
      // Use existing review ID and submit stage
      await reviewAPI.submitStage(submissionReview._id, {
        answers,
        submissionNote,
        stageKey: 'employee'
      });
      setAlert({
        type: 'success',
        message: 'Review submitted successfully.',
      });
      setIsModalOpen(false);
      setSubmissionReview(null);
      resetForm();
      await refetch(); // Use refetch from useQuery
    } catch (error) {
      setAlert({ type: 'error', message: handleAPIError(error) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const backendBaseUrl = useMemo(() => {
    const baseURL = api.defaults.baseURL || '';
    return baseURL.replace(/\/api\/?$/, '');
  }, []);

  const activeReviews = reviews?.filter((review) => review.status !== 'completed') || [];
  const completedReviews = reviews?.filter((review) => review.status === 'completed') || [];

  return (
    <EmployeePageShell
      title="Self Feedback"
      subtitle="Performance reviews"
      description="Complete your self-assessment and track how it moves through department HOD, Vigilance, and HR."
      icon={MessageSquare}
      actions={null}
    >
      <div>

        {alert && (
          <div
            className={`mt-4 rounded-2xl border px-4 py-3 text-sm ${alert.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
          >
            {alert.message}
          </div>
        )}

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {summary.map((item) => (
            <div key={item.label} className="neo-card tall p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-[var(--text-muted)]">{item.label}</p>
                <item.icon className={`h-4 w-4 ${item.color}`} />
              </div>
              <p className="mt-3 text-2xl font-semibold text-[var(--text-strong)]">{item.value}</p>
            </div>
          ))}
        </div>

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 text-sm text-[var(--text-muted)]">
            <Loader2 className="mb-3 h-6 w-6 animate-spin text-blue-500" />
            Loading reviews...
          </div>
        ) : (
          <>
            <div className="mt-6 flex space-x-1 rounded-xl bg-gray-100 p-1 mb-6 max-w-md">
              <button
                onClick={() => setActiveTab('pending')}
                className={`w-full rounded-lg py-2.5 text-sm font-medium leading-5 ring-white ring-opacity-60 ring-offset-2 ring-offset-blue-400 focus:outline-none focus:ring-2 ${activeTab === 'pending'
                  ? 'bg-white text-[var(--text-strong)] shadow'
                  : 'text-[var(--text-muted)] hover:bg-white/[0.12] hover:text-[var(--text-strong)]'
                  }`}
              >
                Active Reviews ({activeReviews.length})
              </button>
              <button
                onClick={() => setActiveTab('completed')}
                className={`w-full rounded-lg py-2.5 text-sm font-medium leading-5 ring-white ring-opacity-60 ring-offset-2 ring-offset-blue-400 focus:outline-none focus:ring-2 ${activeTab === 'completed'
                  ? 'bg-white text-[var(--text-strong)] shadow'
                  : 'text-[var(--text-muted)] hover:bg-white/[0.12] hover:text-[var(--text-strong)]'
                  }`}
              >
                Completed ({completedReviews.length})
              </button>
            </div>

            {activeTab === 'pending' && (
              <section className="mt-4 space-y-4">
                {activeReviews.length === 0 ? (
                  <div className="neo-card tall border border-dashed border-[var(--border)] text-center text-sm text-[var(--text-muted)] p-8">
                    No active reviews yet. Start a new review to begin the workflow.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {activeReviews.map((review) => (
                      <div key={review._id} className="neo-card tall p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-base font-semibold text-[var(--text-strong)]">{review.title}</p>
                            <p className="text-xs text-[var(--text-muted)]">{review.periodLabel}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                              Awaiting {STAGE_LABELS[review.currentStageKey] || 'Next stage'}
                            </span>
                            <button
                              type="button"
                              className="rounded-full border border-gray-200 px-3 py-1 text-xs font-semibold text-[var(--text-strong)] hover:bg-gray-50"
                              onClick={() => {
                                const myStage = review.stages.find(s => s.key === 'employee');
                                if (myStage && myStage.status !== 'completed') {
                                  setSubmissionReview(review);
                                  setIsModalOpen(true);
                                } else {
                                  setDetailReview(review);
                                }
                              }}
                            >
                              {review.stages.find(s => s.key === 'employee' && s.status !== 'completed') ? 'Complete Review' : 'View journey'}
                            </button>
                          </div>
                        </div>
                        <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                          {/* Only show the employee stage pill to the employee */}
                          {review.stages
                            .filter((s) => s.key === 'employee')
                            .map((stage) => (
                              <StagePill key={stage.key} stage={stage} />
                            ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {activeTab === 'completed' && (
              <section className="mt-4 space-y-4">
                {completedReviews.length === 0 ? (
                  <div className="neo-card tall border border-dashed border-[var(--border)] text-center text-sm text-[var(--text-muted)] p-8">
                    Completed reviews will appear here.
                  </div>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {completedReviews.map((review) => (
                      <div key={review._id} className="neo-card tall p-5">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-base font-semibold text-[var(--text-strong)]">{review.title}</p>
                            <p className="text-xs text-[var(--text-muted)]">
                              Completed {review.completedAt ? new Date(review.completedAt).toLocaleDateString() : ''}
                            </p>
                            {review.finalRating > 0 && (
                              <p className="mt-1 text-sm font-bold text-blue-600">
                                Final Rating: {review.finalRating} / 5
                              </p>
                            )}
                          </div>
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                            Completed
                          </span>
                        </div>
                        {canViewReviewArtifacts && (
                          <div className="mt-4 flex flex-wrap gap-2 text-xs text-[var(--text-muted)]">
                            <div className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1">
                              <FileText className="h-3 w-3" />
                              Synced with Vector DB
                            </div>
                          </div>
                        )}
                        <div className="mt-4 flex items-center justify-end">
                          <button
                            type="button"
                            onClick={() => setDetailReview(review)}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                          >
                            View details
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}

        <ReviewSubmissionModal
          isOpen={isModalOpen}
          review={submissionReview}
          values={formValues}
          errors={formErrors}
          submissionNote={submissionNote}
          isSubmitting={isSubmitting}
          onChange={handleChange}
          onClose={() => {
            setIsModalOpen(false);
            setSubmissionReview(null);
            resetForm();
          }}
          onSubmit={handleSubmit}
          onNoteChange={setSubmissionNote}
        />

        <ReviewDetailModal review={detailReview} onClose={() => setDetailReview(null)} />
      </div>
    </EmployeePageShell >
  );
};
