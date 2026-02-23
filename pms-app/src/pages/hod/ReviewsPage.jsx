import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  CheckCircle2,
  FileText,
  Loader2,
  Search,
  Shield,
  ShieldCheck,
  UserSquare,
  MessageSquare,
  Zap,
  Star,
} from 'lucide-react';
import api, { departmentAPI, handleAPIError, reviewAPI, userAPI } from '../../services/api';
import HodPageShell, { HodSection } from '../../components/shared/HodPageShell';
import StartCycleModal from '../../components/shared/StartCycleModal';

const STAGE_OPTIONS = [
  {
    key: 'department_hod',
    label: 'Department HOD',
    description: 'Validate team member responses and add departmental insights.',
    accent: 'text-blue-600',
    icon: ShieldCheck,
  },
  {
    key: 'vigilance',
    label: 'Vigilance',
    description: 'Audit compliance and capture clearance notes.',
    accent: 'text-amber-600',
    icon: Shield,
  },
  {
    key: 'hr',
    label: 'HR Review',
    description: 'Finalize the review and generate the merged PDF.',
    accent: 'text-purple-600',
    icon: FileText,
  },
];

const getEmployeeDisplayName = (employee) => {
  if (!employee) return 'Team Member';
  const composed = [employee.firstName, employee.lastName].filter(Boolean).join(' ').trim();
  if (composed) return composed;
  if (employee.fullName) return employee.fullName;
  if (employee.email) return employee.email;
  return 'Team Member';
};

const deriveEmployeeDepartmentNames = (employee) => {
  const names = new Set();
  if (Array.isArray(employee?.departments)) {
    employee.departments.filter(Boolean).forEach((name) => names.add(name));
  }
  if (employee?.department) {
    if (typeof employee.department === 'string') {
      names.add(employee.department);
    } else if (employee.department?.name) {
      names.add(employee.department.name);
    }
  }
  if (employee?.departmentName) {
    names.add(employee.departmentName);
  }
  if (employee?.departmentId?.name) {
    names.add(employee.departmentId.name);
  }
  return names.size ? Array.from(names) : ['Unassigned'];
};

const determineInitialStage = (user) => {
  const deptName = user?.departmentId?.name || user?.department || '';
  if (deptName.toLowerCase().includes('vigilance')) return 'vigilance';
  if (deptName.toLowerCase().includes('hr')) return 'hr';
  return 'department_hod';
};

const QuestionField = ({ question, value, error, onChange }) => {
  const baseClasses =
    'w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:ring-blue-100';

  if (question.type === 'textarea') {
    return (
      <textarea
        rows={4}
        className={`${baseClasses} resize-none`}
        placeholder={question.placeholder}
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }

  if (question.type === 'rating' || question.type === 'number') {
    const { min = 0, max = 5, step = 0.5 } = question.ratingScale || {};
    return (
      <div className="flex items-center gap-2">
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          className="w-24 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-900 focus:border-blue-500 focus:ring-blue-100"
          placeholder={`${min}-${max}`}
          value={value ?? ''}
          onChange={(event) => {
            const val = event.target.value === '' ? '' : Number(event.target.value);
            onChange(val);
          }}
        />
        <span className="text-xs text-gray-500">/ {max}</span>
      </div>
    );
  }

  if (question.type === 'select') {
    return (
      <select
        className={baseClasses}
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Select</option>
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
          <span className="text-sm text-gray-700">Yes</span>
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="radio"
            name={question.questionId}
            checked={value === false}
            onChange={() => onChange(false)}
            className="h-4 w-4 border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          <span className="text-sm text-gray-700">No</span>
        </label>
      </div>
    );
  }

  return (
    <input
      type="text"
      className={baseClasses}
      placeholder={question.placeholder}
      value={value || ''}
      onChange={(event) => onChange(event.target.value)}
    />
  );
};

const StageReviewModal = ({
  review,
  values,
  errors,
  note,
  onChange,
  onNoteChange,
  isSubmitting,
  onSubmit,
  onClose,
  backendBaseUrl,
  assignmentOptions,
  assignmentSelection,
  onAssignmentChange,
  onAssignReviewer,
  isAssigning,
  assignmentLoading,
  isHr,
  currentUserId,
  viewingAsStageKey,
}) => {
  // PARALLEL BLIND: backend sanitizes stages. We find ours.
  // Fallback to first stage if specific key not found (likely the only stage present).
  const currentStage = review?.stages?.find((stage) => stage.key === viewingAsStageKey) || review?.stages?.[0];

  const historyStages = review?.stages || [];

  const assignmentUnchanged =
    !currentStage ||
    assignmentSelection === (currentStage.assignedUser ? currentStage.assignedUser.toString() : '');

  // VISIBILITY CHECK:
  // - HR sees all.
  // - Employee (Owner) sees all (transparency).
  // - Managers/Others: STRICTLY see only their own submissions.
  const visibleHistory = historyStages.filter((stage) => {
    if (isHr) return true;

    const employeeId = review.employee?._id || review.employee;
    const isOwner = employeeId && currentUserId && String(employeeId) === String(currentUserId);

    // Transparency: Owner sees everything (feedback from all depts)
    if (isOwner) return true;

    // Explicitly hide 'employee' stage from non-owners (e.g. HODs viewing their team's reviews)
    if (stage.key === 'employee' && !isOwner && !isHr) return false;

    // Strict Privacy for Managers: Only see what YOU submitted.
    // No context, no other depts, no HR.
    const submitterId = stage.submittedBy?._id || stage.submittedBy;
    return submitterId && currentUserId && String(submitterId) === String(currentUserId);
  });

  const showCurrentStage = useMemo(() => {
    // HR is all-seeing
    if (isHr) return true;

    // If there is no current stage, obviously nothing to show
    if (!currentStage) return false;

    // Direct assignment check: If I am the assigned user for this specific stage, I see it.
    if (currentStage.assignedUser && currentUserId && currentStage.assignedUser.toString() === currentUserId.toString()) {
      return true;
    }

    // Role-based check: If the review's current stage matches the portal view (e.g. HOD portal viewing 'department_hod' stage), I see it.
    if (viewingAsStageKey && currentStage.key === viewingAsStageKey) {
      return true;
    }

    // Otherwise, I am likely taking a peek at a review that has moved past me (e.g. Vigilance stage), so hide the current form.
    return false;
  }, [currentStage, isHr, currentUserId, viewingAsStageKey]);

  if (!review) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="overflow-y-auto p-6">
          <div className="flex flex-col gap-2 border-b border-gray-100 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">Review workflow</p>
                <h2 className="text-2xl font-bold text-gray-900">{review.title}</h2>
                <p className="text-sm text-gray-500">Parallel Review Process</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-gray-200 px-4 py-1 text-sm font-semibold text-gray-600 hover:bg-gray-50"
              >
                Close
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
              <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1">
                <UserSquare className="h-3 w-3" />
                {review.employeeSnapshot?.fullName}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1">
                <Building2 className="h-3 w-3" />
                {review.employeeSnapshot?.departmentName}
              </span>
              {review.status === 'completed' && review.finalRating !== undefined && (
                <span className="inline-flex items-center gap-1 rounded-full bg-yellow-100 px-3 py-1 font-bold text-yellow-800">
                  <Star className="h-3 w-3 fill-yellow-800" />
                  Final Rating: {review.finalRating.toFixed(1)}/5
                </span>
              )}
              {review.pdf?.url && (
                <a
                  href={`${backendBaseUrl}${review.pdf.url}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 font-medium text-blue-600 hover:bg-blue-100"
                >
                  <FileText className="h-3 w-3" />
                  View merged PDF
                </a>
              )}
            </div>
          </div>

          <div className="mt-6 space-y-6">
            {visibleHistory.map((stage) => (
              <div key={stage.key} className="rounded-2xl border border-gray-100 bg-gray-50/80 p-4">
                <div className="flex flex-wrap items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{stage.label}</p>
                    <p className="text-xs text-gray-500">Status: {stage.status}</p>
                  </div>
                  {stage.submittedByName ? (
                    <p className="text-xs text-gray-500">
                      Submitted by {stage.submittedByName} on{' '}
                      {stage.submittedAt ? new Date(stage.submittedAt).toLocaleString() : '-'}
                    </p>
                  ) : (
                    <p className="text-xs text-gray-500">Status: {stage.status}</p>
                  )}
                </div>

                {stage.answers && stage.answers.length > 0 ? (
                  <div className="mt-4 space-y-4 rounded-xl bg-white p-4 shadow-sm">
                    {stage.answers.map((answer, index) => {
                      const question = stage.questions?.find((q) => q.questionId === answer.questionId);
                      const label = question ? question.label : answer.questionId;

                      return (
                        <div key={index} className="border-b border-gray-100 pb-4 last:border-0 last:pb-0">
                          <p className="text-sm font-medium text-gray-900">{label}</p>
                          <div className="mt-1 text-sm text-gray-600">
                            {question?.type === 'rating' ? (
                              <div className="flex items-center gap-1">
                                {[...Array(5)].map((_, i) => (
                                  <Star
                                    key={i}
                                    size={14}
                                    className={
                                      i < Number(answer.value)
                                        ? 'fill-yellow-400 text-yellow-400'
                                        : 'text-gray-300'
                                    }
                                  />
                                ))}
                                <span className="ml-2 font-medium text-gray-900">{answer.value}/5</span>
                              </div>
                            ) : question?.type === 'boolean' ? (
                              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${String(answer.value) === 'true'
                                ? 'bg-green-100 text-green-800'
                                : 'bg-gray-100 text-gray-800'
                                }`}>
                                {String(answer.value) === 'true' ? 'Yes' : 'No'}
                              </span>
                            ) : (
                              <p className="whitespace-pre-wrap">
                                {typeof answer.value === 'boolean'
                                  ? (answer.value ? 'Yes' : 'No')
                                  : answer.value}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-gray-500">No responses recorded.</p>
                )}
              </div>
            ))}

            {showCurrentStage && currentStage && currentStage.status !== 'completed' && (
              <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5">
                <div className="space-y-4">
                  <div className="flex items-center justify-between border-b border-blue-200 pb-3">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{currentStage.label}</p>
                      <p className="text-xs text-blue-600">
                        Submitted by {currentStage.submittedByName} on{' '}
                        {currentStage.submittedAt ? new Date(currentStage.submittedAt).toLocaleString() : '-'}
                      </p>
                      <p className="text-xs text-gray-600">{currentStage.instructions || currentStage.description}</p>
                    </div>
                  </div>

                  {(assignmentOptions?.length || currentStage.assignedUserName) && (
                    <div className="mt-4 rounded-xl border border-blue-200 bg-white/90 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Stage owner</p>
                          <p className="text-sm font-medium text-gray-900">
                            {currentStage.assignedUserName || 'Unassigned'}
                          </p>
                          <p className="text-xs text-gray-500">
                            Department: {currentStage.assignedDepartmentName || review.employeeSnapshot?.departmentName}
                          </p>
                        </div>
                        {assignmentOptions?.length > 0 && (
                          <div className="flex flex-col gap-2 w-full sm:w-auto sm:min-w-[240px]">
                            <select
                              className="rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:ring-blue-100"
                              value={assignmentSelection}
                              disabled={assignmentLoading}
                              onChange={(event) => onAssignmentChange(event.target.value)}
                            >
                              <option value="">Select reviewer</option>
                              {assignmentOptions.map((user) => (
                                <option key={user._id} value={user._id}>
                                  {user.fullName || `${user.firstName || ''} ${user.lastName || ''}`.trim() || user.email}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={onAssignReviewer}
                              disabled={!assignmentSelection || assignmentUnchanged || isAssigning}
                              className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:opacity-60"
                            >
                              {isAssigning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                              {isAssigning ? 'Assigning...' : 'Assign reviewer'}
                            </button>
                          </div>
                        )}
                      </div>
                      {assignmentLoading && (
                        <p className="mt-2 text-xs text-gray-500 flex items-center gap-1">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Loading department roster...
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mt-4 space-y-4">
                    {currentStage.questions?.map((question) => (
                      <div key={question.questionId}>
                        <div className="flex items-center justify-between">
                          <p className="text-sm font-medium text-gray-900">
                            {question.label}
                            {question.required && <span className="ml-1 text-rose-500">*</span>}
                          </p>
                          {question.helperText && (
                            <p className="text-xs text-gray-500">{question.helperText}</p>
                          )}
                        </div>
                        <div className="mt-2">
                          <QuestionField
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
                      <p className="text-sm font-medium text-gray-900">Stage note (optional)</p>
                      <textarea
                        className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:ring-blue-100"
                        rows={3}
                        value={note}
                        onChange={(event) => onNoteChange(event.target.value)}
                        placeholder="Add any context for the next department..."
                      />
                    </div>

                    <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:justify-end">
                      <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-white"
                        disabled={isSubmitting}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={onSubmit}
                        disabled={isSubmitting}
                        className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-blue-700 disabled:opacity-60"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Submitting
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="mr-2 h-4 w-4" />
                            Submit & move forward
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export const ReviewsPage = ({ user }) => {
  const userDepartmentId = useMemo(
    () => user?.departmentId?._id || user?.departmentId || '',
    [user]
  );
  const initialStageKey = determineInitialStage(user);
  const isSpecialHod = useMemo(() => {
    const deptName = (user?.departmentId?.name || user?.department || '').toLowerCase();
    return deptName.includes('vigilance') || deptName.includes('hr');
  }, [user]);
  const [stageKey] = useState(initialStageKey);
  const [departments, setDepartments] = useState([]);
  const [alert, setAlert] = useState(null);
  const [activeReview, setActiveReview] = useState(null);
  const [stageValues, setStageValues] = useState({});
  const [stageErrors, setStageErrors] = useState({});
  const [stageNote, setStageNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [assignmentOptions, setAssignmentOptions] = useState([]);
  const [assignmentLoading, setAssignmentLoading] = useState(false);
  const [assignmentSelection, setAssignmentSelection] = useState('');
  const [assignmentSaving, setAssignmentSaving] = useState(false);
  const [departmentSearch, setDepartmentSearch] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [reviewSearch, setReviewSearch] = useState('');
  const [activeSpecialDepartment, setActiveSpecialDepartment] = useState(null);
  const [activeSpecialEmployee, setActiveSpecialEmployee] = useState(null);
  const [specialEmployees, setSpecialEmployees] = useState([]);
  const [specialEmployeesLoading, setSpecialEmployeesLoading] = useState(false);
  const [specialDirectoryReviews, setSpecialDirectoryReviews] = useState([]);
  const [specialDirectoryLoading, setSpecialDirectoryLoading] = useState(false);
  const [isReviewLoading, setIsReviewLoading] = useState(false);

  // Initiation State
  const [isInitiateModalOpen, setIsInitiateModalOpen] = useState(false);
  const [isInitiating, setIsInitiating] = useState(false);

  /* TABS: 'pending' | 'completed' */
  const [activeTab, setActiveTab] = useState('pending');

  const isHr = initialStageKey === 'hr' || (user?.departmentId?.name && user.departmentId.name.toLowerCase() === 'hr');

  const handleInitiateCycle = async (data) => {
    try {
      setIsInitiating(true);
      await reviewAPI.initiateReviewCycle(data);
      setAlert({ type: 'success', message: 'Review cycle initiated by HR.' });
      setIsInitiateModalOpen(false);
      // Refresh
      loadSpecialDirectory();
    } catch (error) {
      setAlert({ type: 'error', message: handleAPIError(error) });
    } finally {
      setIsInitiating(false);
    }
  };

  const normalizedUserDeptId = useMemo(
    () => (userDepartmentId ? String(userDepartmentId) : ''),
    [userDepartmentId]
  );
  const normalizedUserDeptName = useMemo(
    () => (user?.departmentId?.name || user?.department || '').trim().toLowerCase(),
    [user]
  );
  const backendBaseUrl = useMemo(() => {
    const baseURL = api.defaults.baseURL || '';
    return baseURL.replace(/\/api\/?$/, '');
  }, []);

  const loadDepartments = useCallback(async () => {
    try {
      const response = await departmentAPI.list();
      setDepartments(response.data?.departments || []);
    } catch (error) {
      setAlert({ type: 'error', message: handleAPIError(error) });
    }
  }, []);

  useEffect(() => {
    setActiveSpecialDepartment(null);
    setActiveSpecialEmployee(null);
    setDepartmentSearch('');
    setEmployeeSearch('');
    setReviewSearch('');
  }, [stageKey, normalizedUserDeptId]);

  const loadSpecialDirectory = useCallback(async () => {
    try {
      setSpecialDirectoryLoading(true);
      const scopedFilters = {};
      if (!isSpecialHod && normalizedUserDeptId) {
        scopedFilters.departmentId = normalizedUserDeptId;
      }
      const completedPromise = isSpecialHod
        ? reviewAPI.listCompleted({ limit: 500, ...scopedFilters })
        : Promise.resolve({ data: { reviews: [] } });
      const stagePromise = stageKey
        ? reviewAPI.listByStage(stageKey, { stageStatus: 'any', ...scopedFilters })
        : Promise.resolve({ data: { reviews: [] } });

      const [completedResponse, stageResponse] = await Promise.all([completedPromise, stagePromise]);

      const completedReviews = completedResponse.data?.reviews || [];
      const stageReviews = stageResponse.data?.reviews || [];

      const merged = new Map();
      [...stageReviews, ...completedReviews].forEach((review) => {
        if (!review?._id) return;
        merged.set(String(review._id), review);
      });

      const scoped = Array.from(merged.values()).filter((review) => {
        if (isSpecialHod || !normalizedUserDeptId) return true;
        const deptIdentifier =
          review.department?._id ||
          review.department ||
          review.departmentId?._id ||
          (typeof review.departmentId === 'string' ? review.departmentId : '');
        if (!deptIdentifier) return false;
        return String(deptIdentifier) === normalizedUserDeptId;
      });

      setSpecialDirectoryReviews(scoped);
    } catch (error) {
      setSpecialDirectoryReviews([]);
      setAlert((prev) => prev || { type: 'error', message: handleAPIError(error) });
    } finally {
      setSpecialDirectoryLoading(false);
    }
  }, [isSpecialHod, stageKey, normalizedUserDeptId, handleAPIError]);

  useEffect(() => {
    loadSpecialDirectory();
  }, [loadSpecialDirectory]);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  useEffect(() => {
    let cancelled = false;
    const loadDirectoryEmployees = async () => {
      if (!isSpecialHod && !normalizedUserDeptId) {
        setSpecialEmployees([]);
        setSpecialEmployeesLoading(false);
        return;
      }
      setSpecialEmployeesLoading(true);
      try {
        const response = isSpecialHod
          ? await userAPI.list()
          : await userAPI.getByDepartment(normalizedUserDeptId);
        if (!cancelled) {
          setSpecialEmployees(response.data?.users || []);
        }
      } catch (error) {
        if (!cancelled) {
          setSpecialEmployees([]);
          setAlert((prev) => prev || { type: 'error', message: handleAPIError(error) });
        }
      } finally {
        if (!cancelled) {
          setSpecialEmployeesLoading(false);
        }
      }
    };

    loadDirectoryEmployees();
    return () => {
      cancelled = true;
    };
  }, [isSpecialHod, normalizedUserDeptId, handleAPIError]);
  useEffect(() => {
    if (!activeReview) {
      setStageValues({});
      setStageErrors({});
      setStageNote('');
      setAssignmentOptions([]);
      setAssignmentSelection('');
      return;
    }
    const currentStage = activeReview.stages.find(
      (stage) => stage.key === activeReview.currentStageKey
    );
    if (!currentStage) return;
    const initialValues = {};
    currentStage.questions?.forEach((question) => {
      const existing = currentStage.answers?.find(
        (answer) => answer.questionId === question.questionId
      );
      if (existing) {
        initialValues[question.questionId] = existing.value;
      }
    });
    setStageValues(initialValues);
    setStageErrors({});
    setStageNote(currentStage.submissionNote || '');
  }, [activeReview]);

  const handleAssignStageReviewer = useCallback(() => { }, []);

  const specialNormalizedReviews = useMemo(() => {
    if (!specialDirectoryReviews.length) return [];
    return specialDirectoryReviews
      .map((review) => {
        const departmentId =
          review.department?._id ||
          review.department ||
          review.departmentId?._id ||
          (typeof review.departmentId === 'string' ? review.departmentId : null);
        const departmentName =
          review.employeeSnapshot?.departmentName ||
          review.department?.name ||
          review.departmentId?.name ||
          'Department';
        const employeeId =
          review.employeeSnapshot?._id ||
          review.employeeSnapshot?.employeeId ||
          review.employee ||
          null;
        const employeeName =
          review.employeeSnapshot?.fullName ||
          [review.employeeSnapshot?.firstName, review.employeeSnapshot?.lastName].filter(Boolean).join(' ') ||
          review.employeeSnapshot?.email ||
          'Team Member';
        const departmentKey = departmentId ? `id:${departmentId}` : `name:${departmentName}`;
        const employeeKey = employeeId ? `id:${employeeId}` : `name:${employeeName}`;
        const stageEntry = review.stages?.find((stage) => stage.key === stageKey);
        const stageStatus = stageEntry?.status || 'pending';
        return {
          ...review,
          departmentName,
          departmentId: departmentId || null,
          departmentKey,
          employeeName,
          employeeId: employeeId || null,
          employeeKey,
          stageStatus,
          stageSubmittedAt: stageEntry?.submittedAt || null,
        };
      })
      .filter((review) => {
        if (isSpecialHod || !normalizedUserDeptId) return true;
        if (review.departmentId) {
          return String(review.departmentId) === normalizedUserDeptId;
        }
        if (!normalizedUserDeptName) return true;
        return review.departmentName?.toLowerCase() === normalizedUserDeptName;
      });
  }, [specialDirectoryReviews, stageKey, isSpecialHod, normalizedUserDeptId, normalizedUserDeptName]);

  const specialDepartments = useMemo(() => {
    const map = new Map();

    const isDeptAccessible = (id, name) => {
      if (isSpecialHod) return true;
      if (normalizedUserDeptId) {
        if (!id) return false;
        return String(id) === normalizedUserDeptId;
      }
      if (normalizedUserDeptName && name) {
        return name.trim().toLowerCase() === normalizedUserDeptName;
      }
      return true;
    };

    const ensureDept = (id, name) => {
      const label = name || 'Department';
      if (!isDeptAccessible(id, label)) return null;
      const key = id ? `id:${id}` : `name:${label}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          id: id || null,
          name: label,
          completed: 0,
          pending: 0,
          employees: new Map(),
        });
      }
      return map.get(key);
    };

    departments.forEach((dept) => {
      ensureDept(dept?._id || dept?.id || null, dept?.name || dept?.departmentName || 'Department');
    });

    const defaultDepartmentName =
      user?.departmentId?.name || user?.department || 'Department';
    const fallbackDeptId = !isSpecialHod && normalizedUserDeptId ? normalizedUserDeptId : null;

    specialEmployees.forEach((employee) => {
      const employeeName = getEmployeeDisplayName(employee);
      const employeeKey = employee._id ? `id:${employee._id}` : `name:${employeeName}`;
      const departmentNames = deriveEmployeeDepartmentNames(employee);
      const ensuredNames =
        departmentNames && departmentNames.length > 0 ? departmentNames : [defaultDepartmentName];

      ensuredNames.forEach((deptName) => {
        const deptId =
          employee.departmentId?._id ||
          (typeof employee.departmentId === 'string' ? employee.departmentId : null) ||
          fallbackDeptId;
        const dept = ensureDept(deptId, deptName);
        if (!dept) return;
        if (!dept.employees.has(employeeKey)) {
          dept.employees.set(employeeKey, {
            key: employeeKey,
            id: employee._id || null,
            name: employeeName,
            completed: 0,
            pending: 0,
          });
        }
      });
    });

    specialNormalizedReviews.forEach((review) => {
      const dept = ensureDept(review.departmentId, review.departmentName);
      if (!dept) return;
      if (!dept.employees.has(review.employeeKey)) {
        dept.employees.set(review.employeeKey, {
          key: review.employeeKey,
          id: review.employeeId,
          name: review.employeeName,
          completed: 0,
          pending: 0,
        });
      }
      const employee = dept.employees.get(review.employeeKey);
      if (review.stageStatus === 'completed') {
        dept.completed += 1;
        employee.completed += 1;
      } else {
        dept.pending += 1;
        employee.pending += 1;
      }
    });

    return Array.from(map.values()).map((dept) => ({
      ...dept,
      employees: Array.from(dept.employees.values()),
    }));
  }, [
    departments,
    specialEmployees,
    specialNormalizedReviews,
    isSpecialHod,
    normalizedUserDeptId,
    normalizedUserDeptName,
    user,
  ]);

  const filteredSpecialDepartments = useMemo(() => {
    if (!departmentSearch) return specialDepartments;
    const lower = departmentSearch.toLowerCase();
    return specialDepartments.filter((dept) => dept.name.toLowerCase().includes(lower));
  }, [specialDepartments, departmentSearch]);

  const activeSpecialDepartmentEntry = useMemo(() => {
    if (!activeSpecialDepartment) return null;
    return specialDepartments.find((dept) => dept.key === activeSpecialDepartment) || null;
  }, [specialDepartments, activeSpecialDepartment]);

  const filteredSpecialEmployees = useMemo(() => {
    if (!activeSpecialDepartmentEntry) return [];
    if (!employeeSearch) return activeSpecialDepartmentEntry.employees;
    const lower = employeeSearch.toLowerCase();
    return activeSpecialDepartmentEntry.employees.filter((employee) =>
      employee.name.toLowerCase().includes(lower)
    );
  }, [activeSpecialDepartmentEntry, employeeSearch]);

  const filteredSpecialReviews = useMemo(() => {
    return specialNormalizedReviews.filter((review) => {
      if (activeSpecialDepartment && review.departmentKey !== activeSpecialDepartment) {
        return false;
      }
      if (activeSpecialEmployee && review.employeeKey !== activeSpecialEmployee) {
        return false;
      }
      if (reviewSearch) {
        const lower = reviewSearch.toLowerCase();
        const match =
          (review.employeeName || '').toLowerCase().includes(lower) ||
          (review.title || '').toLowerCase().includes(lower) ||
          (review.departmentName || '').toLowerCase().includes(lower);
        if (!match) return false;
      }
      return true;
    });
  }, [specialNormalizedReviews, activeSpecialDepartment, activeSpecialEmployee, reviewSearch]);

  useEffect(() => {
    if (isSpecialHod) return;
    if (!activeSpecialDepartment && filteredSpecialDepartments.length === 1) {
      setActiveSpecialDepartment(filteredSpecialDepartments[0].key);
    }
  }, [isSpecialHod, filteredSpecialDepartments, activeSpecialDepartment]);

  useEffect(() => {
    if (isSpecialHod) return;
    if (
      activeSpecialDepartmentEntry &&
      !activeSpecialEmployee &&
      activeSpecialDepartmentEntry.employees.length === 1
    ) {
      setActiveSpecialEmployee(activeSpecialDepartmentEntry.employees[0].key);
    }
  }, [isSpecialHod, activeSpecialDepartmentEntry, activeSpecialEmployee]);

  const specialPendingReviews = useMemo(
    () => filteredSpecialReviews.filter((review) => review.stageStatus !== 'completed'),
    [filteredSpecialReviews]
  );

  const specialCompletedReviews = useMemo(
    () => filteredSpecialReviews.filter((review) => review.stageStatus === 'completed'),
    [filteredSpecialReviews]
  );

  const handleOpenReview = useCallback(
    async (reviewId) => {
      if (!reviewId) return;
      try {
        setIsReviewLoading(true);
        const response = await reviewAPI.getById(reviewId);
        setActiveReview(response.data?.review || null);
      } catch (error) {
        setAlert({ type: 'error', message: handleAPIError(error) });
        setActiveReview(null);
      } finally {
        setIsReviewLoading(false);
      }
    },
    [handleAPIError]
  );

  const handleStageValueChange = (questionId, value) => {
    setStageValues((prev) => ({ ...prev, [questionId]: value }));
    setStageErrors((prev) => {
      const clone = { ...prev };
      delete clone[questionId];
      return clone;
    });
  };

  const handleStageSubmit = async () => {
    if (!activeReview) return;

    // PARALLEL FLOW FIX: Use the stageKey from the current view (e.g. 'hr', 'department_hod')
    // instead of the review's current pointer, which might be different in parallel mode.
    const targetStageKey = stageKey;
    const currentStage = activeReview.stages.find((stage) => stage.key === targetStageKey);

    if (!currentStage) return;

    const errors = {};
    currentStage.questions.forEach((question) => {
      const value = stageValues[question.questionId];
      if (question.required && (value === undefined || value === null || value === '')) {
        errors[question.questionId] = 'Required';
      } else if ((question.type === 'rating' || question.type === 'number') && value !== undefined && value !== null && value !== '') {
        const numVal = Number(value);
        if (numVal < 1 || numVal > 5) {
          errors[question.questionId] = 'Rating must be between 1 and 5';
        }
      }
    });
    if (Object.keys(errors).length) {
      setStageErrors(errors);
      return;
    }

    const answers = currentStage.questions.map((question) => ({
      questionId: question.questionId,
      value: stageValues[question.questionId] ?? '',
    }));

    try {
      setIsSubmitting(true);
      await reviewAPI.submitStage(activeReview._id, {
        stageKey: targetStageKey,
        answers,
        submissionNote: stageNote,
      });
      setAlert({
        type: 'success',
        message: `${currentStage.label} submitted.`,
      });
      setActiveReview(null);
      await loadSpecialDirectory();
    } catch (error) {
      setAlert({ type: 'error', message: handleAPIError(error) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const stageMeta = STAGE_OPTIONS.find((option) => option.key === stageKey);
  const specialDepartmentsLoading = specialDirectoryLoading || specialEmployeesLoading;
  const specialEmployeesListLoading =
    !!activeSpecialDepartmentEntry && (specialEmployeesLoading || specialDirectoryLoading);

  const renderSpecialView = () => {
    const specialStep = activeSpecialEmployee
      ? 'reviews'
      : activeSpecialDepartmentEntry
        ? 'employees'
        : 'departments';

    return (
      <>
        <HodPageShell
          title="Performance reviews"
          subtitle={`${stageMeta?.label?.toUpperCase() || 'HOD'} PORTAL`}
          description="Navigate departments and employees just like admin, then open a review to answer your stage questions."
          icon={MessageSquare}
          actions={
            isHr && (
              <button
                type="button"
                onClick={() => setIsInitiateModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 transition"
              >
                <Zap className="h-4 w-4" />
                Start Review Cycle
              </button>
            )
          }
        >
          {alert && (
            <HodSection>
              <div
                className={`rounded-3xl border px-4 py-3 text-sm ${alert.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
              >
                {alert.message}
              </div>
            </HodSection>
          )}

          {specialStep === 'departments' && (
            <HodSection className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                    Department overview
                  </p>
                  <p className="text-lg font-semibold text-gray-900">Review status by department</p>
                  <p className="text-sm text-gray-500">
                    Choose a department to drill down into reviewers.
                  </p>
                </div>
                <div className="flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-3 py-2">
                  <Search className="h-4 w-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search departments..."
                    className="w-full border-none bg-transparent text-sm text-gray-900 outline-none"
                    value={departmentSearch}
                    onChange={(event) => setDepartmentSearch(event.target.value)}
                  />
                </div>
              </div>
              <div className="mt-4 grid gap-3">
                {specialDepartmentsLoading ? (
                  <div className="rounded-2xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">
                    Loading departments...
                  </div>
                ) : filteredSpecialDepartments.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                    No departments match your search.
                  </div>
                ) : (
                  filteredSpecialDepartments.map((dept) => (
                    <button
                      key={dept.key}
                      type="button"
                      onClick={() => {
                        setActiveSpecialDepartment(dept.key);
                        setActiveSpecialEmployee(null);
                        setDepartmentSearch('');
                      }}
                      className={`w-full rounded-2xl border px-4 py-4 text-left transition ${activeSpecialDepartment === dept.key
                        ? 'border-blue-200 bg-blue-50/80'
                        : 'border-gray-100 bg-white hover:-translate-y-0.5'
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-base font-semibold text-gray-900">{dept.name}</p>
                          <p className="text-xs text-gray-500">Select to view employees</p>
                        </div>
                        <div className="flex gap-2 text-xs font-semibold">
                          <span className="rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1 text-emerald-700">
                            {dept.completed} Completed
                          </span>
                          <span className="rounded-full border border-amber-100 bg-amber-50 px-3 py-1 text-amber-700">
                            {dept.pending} Pending
                          </span>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </HodSection>
          )}

          {specialStep === 'employees' && activeSpecialDepartmentEntry && (
            <HodSection className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Employees</p>
                  <p className="text-lg font-semibold text-gray-900">
                    Team members in {activeSpecialDepartmentEntry.name}
                  </p>
                  <p className="text-sm text-gray-500">
                    Choose an employee to view pending and completed reviews.
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  {isSpecialHod && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSpecialDepartment(null);
                        setActiveSpecialEmployee(null);
                        setDepartmentSearch('');
                        setEmployeeSearch('');
                        setReviewSearch('');
                      }}
                      className="inline-flex items-center justify-center rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      Back to departments
                    </button>
                  )}
                  <div className="flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-3 py-2">
                    <Search className="h-4 w-4 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search team members..."
                      className="w-full border-none bg-transparent text-sm text-gray-900 outline-none"
                      value={employeeSearch}
                      onChange={(event) => setEmployeeSearch(event.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="grid gap-3">
                {specialEmployeesListLoading ? (
                  <div className="rounded-2xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">
                    Loading employees...
                  </div>
                ) : filteredSpecialEmployees.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                    No employees match your search.
                  </div>
                ) : (
                  filteredSpecialEmployees.map((employee) => (
                    <button
                      key={employee.key}
                      type="button"
                      onClick={() => {
                        setActiveSpecialEmployee(employee.key);
                        setEmployeeSearch('');
                      }}
                      className={`w-full rounded-2xl border px-4 py-3 text-left transition ${activeSpecialEmployee === employee.key
                        ? 'border-blue-200 bg-blue-50/80'
                        : 'border-gray-100 bg-white hover:-translate-y-0.5'
                        }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-base font-semibold text-gray-900">{employee.name}</p>
                          <p className="text-xs text-gray-500">
                            Employee in {activeSpecialDepartmentEntry.name}
                          </p>
                        </div>
                        <div className="flex gap-2 text-xs font-semibold">
                          <span className="rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1 text-emerald-700">
                            {employee.completed} Completed
                          </span>
                          <span className="rounded-full border border-amber-100 bg-amber-50 px-3 py-1 text-amber-700">
                            {employee.pending} Pending
                          </span>
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </HodSection>
          )}

          {specialStep === 'reviews' && activeSpecialEmployee && (
            <HodSection className="space-y-6">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">
                    {activeSpecialEmployee
                      ? `Reviews for ${filteredSpecialEmployees.find((emp) => emp.key === activeSpecialEmployee)?.name ||
                      'Employee'
                      }`
                      : `Reviews in ${activeSpecialDepartmentEntry?.name || 'Department'}`}
                  </h2>
                  <p className="text-sm text-gray-500">
                    {filteredSpecialReviews.length} result
                    {filteredSpecialReviews.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSpecialEmployee(null);
                      setReviewSearch('');
                    }}
                    className="inline-flex items-center justify-center rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                  >
                    Back to employees
                  </button>
                  <div className="flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-3 py-2">
                    <Search className="h-4 w-4 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search within reviews..."
                      className="w-full border-none bg-transparent text-sm text-gray-900 outline-none"
                      value={reviewSearch}
                      onChange={(event) => setReviewSearch(event.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="mb-4 flex space-x-1 rounded-xl bg-gray-100 p-1 max-w-md">
                <button
                  onClick={() => setActiveTab('pending')}
                  className={`w-full rounded-lg py-2.5 text-sm font-medium leading-5 ring-white ring-opacity-60 ring-offset-2 ring-offset-blue-400 focus:outline-none focus:ring-2 ${activeTab === 'pending'
                    ? 'bg-white text-gray-900 shadow'
                    : 'text-gray-700 hover:bg-white/[0.12] hover:text-gray-800'
                    }`}
                >
                  Pending Action ({specialPendingReviews.length})
                </button>
                <button
                  onClick={() => setActiveTab('completed')}
                  className={`w-full rounded-lg py-2.5 text-sm font-medium leading-5 ring-white ring-opacity-60 ring-offset-2 ring-offset-blue-400 focus:outline-none focus:ring-2 ${activeTab === 'completed'
                    ? 'bg-white text-gray-900 shadow'
                    : 'text-gray-700 hover:bg-white/[0.12] hover:text-gray-800'
                    }`}
                >
                  Completed History ({specialCompletedReviews.length})
                </button>
              </div>

              {activeTab === 'pending' && (
                <div className="space-y-3 rounded-3xl border border-gray-200 bg-white p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-amber-600">
                        Pending reviews
                      </p>
                      <p className="text-sm text-gray-500">
                        Reviews awaiting {stageMeta?.label?.toLowerCase()} action.
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-700">
                      {specialPendingReviews.length}
                    </span>
                  </div>
                  {specialPendingReviews.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">
                      No pending reviews for this selection.
                    </div>
                  ) : (
                    specialPendingReviews.map((review) => (
                      <div
                        key={review._id}
                        className="rounded-2xl border border-amber-100 bg-amber-50/50 p-4 shadow-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-base font-semibold text-gray-900">
                              {review.title || review.employeeName}
                            </p>
                            <p className="text-xs text-gray-500">
                              {review.departmentName} &middot; {review.periodLabel || 'Current cycle'}
                            </p>
                          </div>
                          <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
                            {review.stageStatus}
                          </span>
                        </div>
                        <div className="mt-3 grid gap-2 md:grid-cols-2">
                          {review.stages.map((stage) => (
                            <div
                              key={stage.key}
                              className="rounded-xl border border-amber-100 bg-white p-3 text-xs text-gray-600"
                            >
                              <div className="flex items-center justify-between">
                                <p className="font-semibold text-gray-900">{stage.label}</p>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${stage.status === 'completed'
                                    ? 'bg-emerald-50 text-emerald-600'
                                    : 'bg-amber-50 text-amber-600'
                                    }`}
                                >
                                  {stage.status === 'locked' ? 'pending' : stage.status}
                                </span>
                              </div>
                              {stage.submittedAt && (
                                <p className="mt-1 text-[10px] text-gray-500">
                                  Submitted {new Date(stage.submittedAt).toLocaleDateString()}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                        <div className="mt-3 flex items-center justify-between">
                          <p className="text-xs text-gray-500">
                            Updated {new Date(review.updatedAt || review.createdAt).toLocaleDateString()}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleOpenReview(review._id)}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                          >
                            View details
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'completed' && (
                <>
                  {specialCompletedReviews.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
                      No completed reviews yet.
                    </div>
                  ) : (
                    specialCompletedReviews.map((review) => (
                      <div
                        key={review._id}
                        className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm transition hover:shadow-md"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-base font-semibold text-gray-900">{review.employeeName}</p>
                            <p className="text-xs text-gray-500">
                              {review.departmentName} &middot; {review.periodLabel}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
                            Completed{' '}
                            {review.stageSubmittedAt
                              ? new Date(review.stageSubmittedAt).toLocaleDateString()
                              : ''}
                          </span>
                        </div>
                        <div className="mt-4 grid gap-3 md:grid-cols-2">
                          {review.stages.map((stage) => (
                            <div key={stage.key} className="rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                              <div className="flex items-center justify-between text-xs text-gray-500">
                                <p className="font-semibold text-gray-700">{stage.label}</p>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${stage.status === 'completed'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : 'bg-amber-50 text-amber-600'
                                    }`}
                                >
                                  {stage.status === 'locked' ? 'pending' : stage.status}
                                </span>
                              </div>
                              {stage.submittedAt && (
                                <p className="mt-1 text-[11px] text-gray-500">
                                  Submitted {new Date(stage.submittedAt).toLocaleDateString()}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-gray-500">{review.timeline?.length || 0} events logged</p>
                          <button
                            type="button"
                            onClick={() => handleOpenReview(review._id)}
                            className="inline-flex items-center rounded-full border border-gray-200 px-4 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                          >
                            View details
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </>
              )}
            </HodSection>
          )}
        </HodPageShell >

        {isReviewLoading && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/10">
            <div className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow">
              Loading review...
            </div>
          </div>
        )
        }

        <StageReviewModal
          review={activeReview}
          values={stageValues}
          errors={stageErrors}
          note={stageNote}
          onChange={handleStageValueChange}
          onNoteChange={setStageNote}
          isSubmitting={isSubmitting}
          onSubmit={handleStageSubmit}
          onClose={() => setActiveReview(null)}
          backendBaseUrl={backendBaseUrl}
          assignmentOptions={assignmentOptions}
          assignmentSelection={assignmentSelection}
          onAssignmentChange={setAssignmentSelection}
          onAssignReviewer={handleAssignStageReviewer}
          isAssigning={assignmentSaving}
          assignmentLoading={assignmentLoading}
          isHr={isSpecialHod && (user?.departmentId?.name || user?.department || '').toLowerCase().includes('hr')}
          currentUserId={user?._id}
          viewingAsStageKey={stageKey}
        />

        {
          isHr && (
            <StartCycleModal
              isOpen={isInitiateModalOpen}
              onClose={() => setIsInitiateModalOpen(false)}
              departments={departments}
              onInitiate={handleInitiateCycle}
              isInitiating={isInitiating}
            />
          )
        }
      </>
    );
  };

  return renderSpecialView();
};
