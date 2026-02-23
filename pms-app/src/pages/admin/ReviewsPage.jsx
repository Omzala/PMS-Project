import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  FileText,
  Loader2,
  Search,
  Send,
  Star,
} from 'lucide-react';
import api, {
  handleAPIError,
  reviewAPI,
  departmentAPI,
  userAPI,
} from '../../services/api';
import AdminPageShell, { AdminSection } from '../../components/shared/AdminPageShell';
import StartCycleModal from '../../components/shared/StartCycleModal';

const ReviewPreviewModal = ({ review, onClose, backendBaseUrl }) => {
  if (!review) return null;
  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden neo-panel bg-white shadow-2xl">
        <div className="overflow-y-auto p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">Finalized Review</p>
              <h2 className="text-2xl font-bold text-[var(--text-strong)] break-words">{review.employeeSnapshot?.fullName}</h2>
              <p className="text-sm text-[var(--text-muted)]">
                {review.employeeSnapshot?.departmentName} · {review.periodLabel}
              </p>
              {review.finalRating > 0 && (
                <p className="mt-1 text-sm font-bold text-blue-600">Final Rating: {review.finalRating} / 5</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-gray-200 px-4 py-1 text-sm font-semibold text-[var(--text-muted)] hover:bg-gray-50"
            >
              Close
            </button>
          </div>

          {review.pdf?.url && (
            <a
              href={`${backendBaseUrl}${review.pdf.url}`}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-blue-700"
            >
              <FileText className="h-4 w-4" />
              View merged PDF
            </a>
          )}

          <div className="mt-6 space-y-6">
            {review.stages.map((stage) => (
              <div key={stage.key} className="rounded-2xl border border-gray-100 bg-gray-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-strong)]">{stage.label}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {stage.submittedByName
                        ? `${stage.submittedByName} · ${stage.submittedAt ? new Date(stage.submittedAt).toLocaleString() : '-'}`
                        : 'Pending record'}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold ${stage.status === 'completed'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-gray-100 text-[var(--text-muted)]'
                      }`}
                  >
                    {stage.status}
                  </span>
                </div>
                {stage.answers && stage.answers.length > 0 ? (
                  <div className="mt-4 space-y-4 rounded-xl bg-white p-4 shadow-sm">
                    {stage.answers.map((answer, index) => {
                      const question = stage.questions?.find(
                        (item) => item.questionId === answer.questionId,
                      );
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
                            ) : question?.type === 'boolean' || typeof answer.value === 'boolean' || answer.value === 'true' || answer.value === 'false' ? (
                              <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${String(answer.value) === 'true'
                                ? 'bg-green-100 text-green-800'
                                : 'bg-gray-100 text-gray-800'
                                }`}>
                                {String(answer.value) === 'true' ? 'Yes' : 'No'}
                              </span>
                            ) : (
                              <p className="whitespace-pre-wrap">{answer.value}</p>
                            )}
                          </div>
                          {answer.comment && (
                            <p className="mt-2 text-xs text-gray-500">Comment: {answer.comment}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-gray-500">No data captured.</p>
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





export const ReviewsPage = ({ navigationParams = {} }) => {
  const [reviews, setReviews] = useState([]);
  const [reviewSearch, setReviewSearch] = useState('');
  const [departmentSearch, setDepartmentSearch] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [hasLoadedReviews, setHasLoadedReviews] = useState(false);
  const [hasSyncedNavigation, setHasSyncedNavigation] = useState(false);
  const [alert, setAlert] = useState(null);
  const [selectedReview, setSelectedReview] = useState(null);
  const [activeDepartment, setActiveDepartment] = useState(null);
  const [activeEmployee, setActiveEmployee] = useState(null);
  const [departmentsList, setDepartmentsList] = useState([]);
  const [employeesList, setEmployeesList] = useState([]);

  const [isDirectoryLoading, setIsDirectoryLoading] = useState(true);
  const activeDepartmentMetaRef = useRef(null);

  const [isInitiateModalOpen, setIsInitiateModalOpen] = useState(false);
  const [isInitiating, setIsInitiating] = useState(false);

  /* TABS: 'pending' | 'completed' */
  const [activeTab, setActiveTab] = useState('pending');

  const handleInitiateCycle = async (data) => {
    try {
      setIsInitiating(true);
      await reviewAPI.initiateReviewCycle(data);
      setAlert({ type: 'success', message: 'Review cycle initiated successfully.' });
      setIsInitiateModalOpen(false);
      loadReviews();
    } catch (error) {
      setAlert({ type: 'error', message: handleAPIError(error) });
    } finally {
      setIsInitiating(false);
    }
  };

  const setDepartmentSelection = useCallback((descriptor) => {
    if (!descriptor) {
      activeDepartmentMetaRef.current = null;
      setActiveDepartment(null);
      return;
    }
    activeDepartmentMetaRef.current = {
      id: descriptor.id || null,
      name: descriptor.name || 'Department',
    };
    setActiveDepartment(descriptor.key);
  }, []);

  const clearDepartmentSelection = useCallback(() => {
    activeDepartmentMetaRef.current = null;
    setActiveDepartment(null);
  }, []);

  const backendBaseUrl = useMemo(() => {
    const baseURL = api.defaults.baseURL || '';
    return baseURL.replace(/\/api\/?$/, '');
  }, []);

  const loadReviews = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await reviewAPI.listCompleted();
      setReviews(response.data?.reviews || []);
    } catch (error) {
      setAlert({ type: 'error', message: handleAPIError(error) });
    } finally {
      setIsLoading(false);
      setHasLoadedReviews(true);
    }
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  const loadDirectory = useCallback(async () => {
    try {
      setIsDirectoryLoading(true);
      const [departmentsRes, usersRes] = await Promise.all([
        departmentAPI.list(),
        userAPI.list(),
      ]);
      setDepartmentsList(departmentsRes.data?.departments || []);
      setEmployeesList(usersRes.data?.users || []);
    } catch (error) {
      console.error('Failed to load directory data', error);
    } finally {
      setIsDirectoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const departmentLookup = useMemo(() => {
    const idMap = new Map();
    const nameMap = new Map();
    departmentsList.forEach((dept) => {
      const id = dept?._id || dept?.id;
      const name = dept?.name || dept?.departmentName || 'Department';
      const descriptor = {
        key: id ? 'id:' + id : 'name:' + name,
        id: id ? id.toString() : null,
        name,
      };
      if (descriptor.id) {
        idMap.set(descriptor.id, descriptor);
      }
      nameMap.set(name.toLowerCase(), descriptor);
    });
    return { idMap, nameMap };
  }, [departmentsList]);

  const deriveDepartmentDescriptor = useCallback(
    (idCandidate, nameCandidate) => {
      if (idCandidate && departmentLookup.idMap.has(idCandidate.toString())) {
        return departmentLookup.idMap.get(idCandidate.toString());
      }
      if (nameCandidate && departmentLookup.nameMap.has(nameCandidate.toLowerCase())) {
        return departmentLookup.nameMap.get(nameCandidate.toLowerCase());
      }
      if (nameCandidate) {
        return { key: 'name:' + nameCandidate, id: null, name: nameCandidate };
      }
      return { key: 'name:Unassigned', id: null, name: 'Unassigned' };
    },
    [departmentLookup]
  );

  const normalizedReviews = useMemo(
    () =>
      reviews.map((review) => {
        const departmentDescriptor = deriveDepartmentDescriptor(
          review.department?._id ||
          review.departmentId?._id ||
          review.departmentId ||
          (typeof review.department === 'string' ? review.department : null),
          review.employeeSnapshot?.departmentName ||
          review.department?.name ||
          review.departmentId?.name ||
          review.departmentName
        );

        const employeeName =
          review.employeeSnapshot?.fullName ||
          [review.employeeSnapshot?.firstName, review.employeeSnapshot?.lastName].filter(Boolean).join(' ') ||
          review.employeeSnapshot?.email ||
          'Team Member';
        const rawEmployeeId =
          review.employeeSnapshot?._id ||
          review.employee ||
          review.employeeSnapshot?.employeeId ||
          null;
        const employeeKey = rawEmployeeId
          ? `id:${rawEmployeeId}`
          : `name:${employeeName}`;

        return {
          ...review,
          departmentName: departmentDescriptor.name,
          departmentKey: departmentDescriptor.key,
          departmentId: departmentDescriptor.id,
          employeeName,
          employeeKey,
          status: (review.status || 'completed').toLowerCase(),
        };
      }),
    [reviews, deriveDepartmentDescriptor]
  );

  const currentStep = activeEmployee ? 'reviews' : activeDepartment ? 'employees' : 'departments';

  const departmentStats = useMemo(() => {
    const map = new Map();

    const ensureDept = (descriptor) => {
      const { key, name, id } = descriptor;
      if (!map.has(key)) {
        map.set(key, {
          key,
          id,
          name,
          completed: 0,
          pending: 0,
          employees: new Map(),
        });
      }
      return map.get(key);
    };

    departmentsList.forEach((dept) => {
      const descriptor = deriveDepartmentDescriptor(dept?._id || dept?.id, dept?.name || dept?.departmentName);
      ensureDept(descriptor);
    });

    const resolveEmployeeName = (employee) =>
      [employee.firstName, employee.lastName].filter(Boolean).join(' ') ||
      employee.fullName ||
      employee.email ||
      'Team Member';

    const deriveEmployeeDepartmentNames = (employee) => {
      const names = new Set();
      if (Array.isArray(employee.departments)) {
        employee.departments.filter(Boolean).forEach((name) => names.add(name));
      }
      if (employee.department) {
        if (typeof employee.department === 'string') {
          names.add(employee.department);
        } else if (typeof employee.department === 'object' && employee.department?.name) {
          names.add(employee.department.name);
        }
      }
      if (employee.departmentName) names.add(employee.departmentName);
      if (employee.departmentId?.name) names.add(employee.departmentId.name);
      return names.size ? Array.from(names) : ['Unassigned'];
    };

    employeesList.forEach((employee) => {
      const deptId =
        employee.departmentId?._id ||
        (typeof employee.departmentId === 'string' ? employee.departmentId : null);
      const employeeName = resolveEmployeeName(employee);
      const employeeKey = employee._id ? `id:${employee._id}` : `name:${employeeName}`;
      const departmentNames = deriveEmployeeDepartmentNames(employee);

      departmentNames.forEach((deptName) => {
        const descriptor = deriveDepartmentDescriptor(deptId, deptName);
        const dept = ensureDept(descriptor);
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

    normalizedReviews.forEach((review) => {
      const departmentDescriptor = deriveDepartmentDescriptor(review.departmentId, review.departmentName);
      const dept = ensureDept(departmentDescriptor);
      if (!dept.employees.has(review.employeeKey)) {
        dept.employees.set(review.employeeKey, {
          key: review.employeeKey,
          id: review.employeeSnapshot?._id || null,
          name: review.employeeName,
          completed: 0,
          pending: 0,
        });
      }
      const employee = dept.employees.get(review.employeeKey);
      if (review.status === 'completed') {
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
  }, [departmentsList, employeesList, normalizedReviews, deriveDepartmentDescriptor]);

  const filteredDepartments = useMemo(() => {
    if (!departmentSearch) return departmentStats;
    const lower = departmentSearch.toLowerCase();
    return departmentStats.filter((dept) => dept.name.toLowerCase().includes(lower));
  }, [departmentStats, departmentSearch]);

  const activeDepartmentEntry = useMemo(
    () => departmentStats.find((dept) => dept.key === activeDepartment) || null,
    [departmentStats, activeDepartment]
  );

  const activeEmployeeEntry = useMemo(() => {
    if (!activeDepartmentEntry || !activeEmployee) return null;
    return activeDepartmentEntry.employees.find((emp) => emp.key === activeEmployee) || null;
  }, [activeDepartmentEntry, activeEmployee]);

  const activeDepartmentEmployees = useMemo(() => {
    if (!activeDepartmentEntry) return [];
    if (!employeeSearch) return activeDepartmentEntry.employees;
    const lower = employeeSearch.toLowerCase();
    return activeDepartmentEntry.employees.filter((employee) =>
      employee.name.toLowerCase().includes(lower)
    );
  }, [activeDepartmentEntry, employeeSearch]);

  const filteredReviews = useMemo(() => {
    let reviewsToFilter = normalizedReviews;
    if (activeDepartment) {
      reviewsToFilter = reviewsToFilter.filter((review) => review.departmentKey === activeDepartment);
    }
    if (activeEmployee) {
      reviewsToFilter = reviewsToFilter.filter((review) => review.employeeKey === activeEmployee);
    }
    if (!reviewSearch) return reviewsToFilter;
    const lower = reviewSearch.toLowerCase();
    return reviewsToFilter.filter(
      (review) =>
        review.employeeSnapshot?.fullName?.toLowerCase().includes(lower) ||
        review.title?.toLowerCase().includes(lower) ||
        review.employeeSnapshot?.departmentName?.toLowerCase().includes(lower),
    );
  }, [normalizedReviews, activeDepartment, activeEmployee, reviewSearch]);

  const pendingReviews = useMemo(
    () => filteredReviews.filter((review) => review.status !== 'completed'),
    [filteredReviews]
  );

  const completedFilteredReviews = useMemo(
    () => filteredReviews.filter((review) => review.status === 'completed'),
    [filteredReviews]
  );

  const navParamsAppliedRef = useRef(null);
  const navigationParamsKey = useMemo(() => {
    if (!navigationParams || Object.keys(navigationParams).length === 0) return '';
    try {
      return JSON.stringify(navigationParams);
    } catch (error) {
      console.error('Failed to stringify navigation params', error);
      return '';
    }
  }, [navigationParams]);

  useEffect(() => {
    navParamsAppliedRef.current = null;
    setHasSyncedNavigation(false);
  }, [navigationParamsKey]);

  useEffect(() => {
    if (!navigationParamsKey) {
      navParamsAppliedRef.current = null;
      setHasSyncedNavigation(false);
      return;
    }
    if (!hasLoadedReviews || !departmentStats.length) return;
    if (navParamsAppliedRef.current === navigationParamsKey && hasSyncedNavigation) return;

    const {
      departmentId,
      departmentName,
      employeeId,
      employeeName,
    } = navigationParams || {};

    const targetDepartmentDescriptor =
      departmentId || departmentName
        ? deriveDepartmentDescriptor(departmentId, departmentName)
        : null;
    const targetDepartmentKey = targetDepartmentDescriptor?.key || null;
    const targetEmployeeKey = employeeId
      ? `id:${employeeId}`
      : employeeName
        ? `name:${employeeName}`
        : null;

    const departmentSatisfied =
      !targetDepartmentKey || activeDepartment === targetDepartmentKey;
    const employeeSatisfied =
      !targetEmployeeKey || activeEmployee === targetEmployeeKey;

    if (!departmentSatisfied && targetDepartmentKey) {
      const matchedDept = departmentStats.find((dept) => dept.key === targetDepartmentKey);
      if (matchedDept) {
        setDepartmentSelection(matchedDept);
        setDepartmentSearch('');
        setEmployeeSearch('');
        setReviewSearch('');
      } else if (targetDepartmentDescriptor) {
        setDepartmentSelection(targetDepartmentDescriptor);
        setDepartmentSearch('');
        setEmployeeSearch('');
        setReviewSearch('');
      }
      return;
    }

    if (!targetDepartmentKey && targetEmployeeKey && !activeDepartment) {
      const reviewMatch = normalizedReviews.find((review) => review.employeeKey === targetEmployeeKey);
      if (reviewMatch) {
        setDepartmentSelection({
          key: reviewMatch.departmentKey,
          id: reviewMatch.departmentId || null,
          name: reviewMatch.departmentName,
        });
        setDepartmentSearch('');
        setEmployeeSearch('');
        setReviewSearch('');
      }
      return;
    }

    if (!employeeSatisfied && targetEmployeeKey) {
      const hasEmployee = normalizedReviews.some((review) => review.employeeKey === targetEmployeeKey);
      if (hasEmployee) {
        setActiveEmployee(targetEmployeeKey);
        setEmployeeSearch('');
        setReviewSearch('');
      }
      return;
    }
    if (departmentSatisfied && employeeSatisfied) {
      navParamsAppliedRef.current = navigationParamsKey;
      setHasSyncedNavigation(true);
    }
  }, [
    navigationParams,
    navigationParamsKey,
    departmentStats,
    normalizedReviews,
    activeDepartment,
    activeEmployee,
    deriveDepartmentDescriptor,
    setDepartmentSelection,
    hasLoadedReviews,
    hasSyncedNavigation,
  ]);

  useEffect(() => {
    const meta = activeDepartmentMetaRef.current;
    if (!meta) return;
    const descriptor = deriveDepartmentDescriptor(meta.id, meta.name);
    if (!descriptor) return;
    if (descriptor.key !== activeDepartment) {
      setDepartmentSelection(descriptor);
    }
  }, [deriveDepartmentDescriptor, activeDepartment, departmentsList, setDepartmentSelection]);

  return (
    <AdminPageShell
      title="Performance reviews"
      subtitle="ADMIN PORTAL"
      description="Navigate departments, drill into employees, then review every stage."
      icon={FileText}
    >
      {alert && (
        <AdminSection>
          <div
            className={`rounded-2xl border px-4 py-3 text-sm ${alert.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-rose-200 bg-rose-50 text-rose-700'
              }`}
          >
            {alert.message}
          </div>
        </AdminSection>
      )}

      {currentStep === 'departments' && (
        <AdminSection className="space-y-4">
          {/* Action Header */}
          <div className="flex items-center justify-between rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 p-6 text-white shadow-lg">
            <div>
              <h3 className="text-lg font-bold">Review Cycles</h3>
              <p className="text-blue-100 text-sm">Manage and initiate new performance review cycles for the organization.</p>
            </div>
            <button
              onClick={() => setIsInitiateModalOpen(true)}
              className="flex items-center gap-2 rounded-xl bg-white/20 px-4 py-2 text-sm font-semibold text-white hover:bg-white/30 transition"
            >
              <Send className="h-4 w-4" />
              Start Review Cycle
            </button>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Department overview</p>
              <p className="text-lg font-semibold text-[var(--text-strong)]">Review status by department</p>
              <p className="text-sm text-[var(--text-muted)]">Choose a department to inspect its reviewers.</p>
            </div>
            <div className="flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-3 py-2">
              <Search className="h-4 w-4 text-[var(--text-soft)]" />
              <input
                type="text"
                placeholder="Search departments..."
                className="w-full border-none bg-transparent text-sm text-[var(--text-strong)] outline-none"
                value={departmentSearch}
                onChange={(event) => setDepartmentSearch(event.target.value)}
              />
            </div>
          </div>
          <div className="mt-4 grid gap-3">
            {isDirectoryLoading ? (
              <div className="rounded-2xl border border-gray-200 bg-white p-6 text-center text-sm text-[var(--text-muted)]">
                Loading departments...
              </div>
            ) : filteredDepartments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-[var(--text-muted)]">
                No departments match your search.
              </div>
            ) : (
              filteredDepartments.map((dept) => (
                <button
                  key={dept.name}
                  type="button"
                  onClick={() => {
                    setDepartmentSelection(dept);
                    setActiveEmployee(null);
                    setDepartmentSearch('');
                    setEmployeeSearch('');
                    setReviewSearch('');
                  }}
                  className="w-full rounded-2xl border border-gray-100 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-base font-semibold text-[var(--text-strong)]">{dept.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">Select to view team members</p>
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
        </AdminSection>
      )}

      {currentStep === 'employees' && (
        <AdminSection className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Team Members</p>
              <p className="text-lg font-semibold text-[var(--text-strong)]">
                Team members in {activeDepartmentEntry?.name || 'Department'}
              </p>
              <p className="text-sm text-[var(--text-muted)]">Choose a team member to view pending and completed reviews.</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => {
                  clearDepartmentSelection();
                  setActiveEmployee(null);
                  setDepartmentSearch('');
                  setEmployeeSearch('');
                  setReviewSearch('');
                }}
                className="inline-flex items-center justify-center rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold text-[var(--text-strong)] hover:bg-gray-50"
              >
                Back to departments
              </button>
              <div className="flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-3 py-2">
                <Search className="h-4 w-4 text-[var(--text-soft)]" />
                <input
                  type="text"
                  placeholder="Search team members..."
                  className="w-full border-none bg-transparent text-sm text-[var(--text-strong)] outline-none"
                  value={employeeSearch}
                  onChange={(event) => setEmployeeSearch(event.target.value)}
                />
              </div>
            </div>
          </div>
          <div className="mt-4 grid gap-3">
            {isDirectoryLoading ? (
              <div className="rounded-2xl border border-gray-200 bg-white p-6 text-center text-sm text-[var(--text-muted)]">
                Loading team members...
              </div>
            ) : activeDepartmentEmployees.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-[var(--text-muted)]">
                No team members match your search.
              </div>
            ) : (
              activeDepartmentEmployees.map((employee) => (
                <button
                  key={employee.id}
                  type="button"
                  onClick={() => {
                    setActiveEmployee(employee.key);
                    setEmployeeSearch('');
                    setReviewSearch('');
                  }}
                  className={`w-full rounded-2xl border px-4 py-3 text-left transition ${activeEmployee === employee.key
                    ? 'border-blue-200 bg-blue-50/80'
                    : 'border-gray-100 bg-white hover:-translate-y-0.5'
                    }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-base font-semibold text-[var(--text-strong)]">{employee.name}</p>
                      <p className="text-xs text-[var(--text-muted)]">Team Member in {activeDepartmentEntry?.name || 'Department'}</p>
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
        </AdminSection>
      )}

      {currentStep === 'employees' && activeDepartmentEntry && !activeEmployee && (
        <AdminSection>
          <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-6 text-center text-sm text-[var(--text-muted)]">
            Select a team member from <span className="font-semibold text-[var(--text-strong)]">{activeDepartmentEntry.name}</span> to view their reviews.
          </div>
        </AdminSection>
      )}

      {activeEmployee && (
        <AdminSection className="space-y-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[var(--text-strong)]">
                {activeEmployeeEntry
                  ? `Reviews for ${activeEmployeeEntry.name}`
                  : activeDepartmentEntry
                    ? `Reviews in ${activeDepartmentEntry.name}`
                    : 'Completed reviews'}
              </h2>
              <p className="text-sm text-[var(--text-muted)]">
                {filteredReviews.length} result{filteredReviews.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => {
                  setActiveEmployee(null);
                  setReviewSearch('');
                }}
                className="inline-flex items-center justify-center rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold text-[var(--text-strong)] hover:bg-gray-50"
              >
                Back to team members
              </button>
              <div className="flex items-center gap-2 rounded-2xl border border-gray-200 bg-white px-3 py-2">
                <Search className="h-4 w-4 text-[var(--text-soft)]" />
                <input
                  type="text"
                  placeholder="Search within reviews..."
                  className="w-full border-none bg-transparent text-sm text-[var(--text-strong)] outline-none"
                  value={reviewSearch}
                  onChange={(event) => setReviewSearch(event.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="mb-6 flex space-x-1 rounded-xl bg-gray-100 p-1 max-w-md">
            <button
              onClick={() => setActiveTab('pending')}
              className={`w-full rounded-lg py-2.5 text-sm font-medium leading-5 ring-white ring-opacity-60 ring-offset-2 ring-offset-blue-400 focus:outline-none focus:ring-2 ${activeTab === 'pending'
                ? 'bg-white text-[var(--text-strong)] shadow'
                : 'text-[var(--text-muted)] hover:bg-white/[0.12] hover:text-[var(--text-strong)]'
                }`}
            >
              Pending Action ({pendingReviews.length})
            </button>
            <button
              onClick={() => setActiveTab('completed')}
              className={`w-full rounded-lg py-2.5 text-sm font-medium leading-5 ring-white ring-opacity-60 ring-offset-2 ring-offset-blue-400 focus:outline-none focus:ring-2 ${activeTab === 'completed'
                ? 'bg-white text-[var(--text-strong)] shadow'
                : 'text-[var(--text-muted)] hover:bg-white/[0.12] hover:text-[var(--text-strong)]'
                }`}
            >
              Completed History ({completedFilteredReviews.length})
            </button>
          </div>

          {activeTab === 'pending' && (
            <section className="space-y-3 rounded-3xl border border-gray-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-600">Pending reviews</p>
                  <p className="text-sm text-[var(--text-muted)]">
                    Reviews still awaiting completion for {activeEmployeeEntry?.name || 'Employee'}.
                  </p>
                </div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-700">
                  {pendingReviews.length}
                </span>
              </div>
              {pendingReviews.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-[var(--text-muted)]">
                  No pending reviews for this employee.
                </div>
              ) : (
                pendingReviews.map((review) => (
                  <div
                    key={review._id}
                    className="rounded-2xl border border-amber-100 bg-amber-50/50 p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-base font-semibold text-[var(--text-strong)]">{review.title || 'Review in progress'}</p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {review.employeeSnapshot?.departmentName} &middot; {review.periodLabel || 'Current cycle'}
                        </p>
                      </div>
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
                        {review.status}
                      </span>
                    </div>
                    <div className="mt-3 grid gap-2 md:grid-cols-2">
                      {review.stages.map((stage) => (
                        <div
                          key={stage.key}
                          className="rounded-xl border border-amber-100 bg-white p-3 text-xs text-[var(--text-muted)]"
                        >
                          <div className="flex items-center justify-between">
                            <p className="font-semibold text-[var(--text-strong)]">{stage.label}</p>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${stage.status === 'completed'
                                ? 'bg-emerald-50 text-emerald-600'
                                : 'bg-amber-50 text-amber-600'
                                }`}
                            >
                              {stage.status}
                            </span>
                          </div>
                          {stage.submittedAt && (
                            <p className="mt-1 text-[10px] text-[var(--text-muted)]">
                              Submitted {new Date(stage.submittedAt).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <p className="text-xs text-[var(--text-muted)]">
                        Updated {new Date(review.updatedAt || review.createdAt).toLocaleDateString()}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedReview(review)}
                        className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                      >
                        View details
                      </button>
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {activeTab === 'completed' && (
            <>
              {isLoading ? (
                <div className="flex flex-col items-center gap-2 rounded-2xl border border-gray-100 bg-white p-12 text-sm text-[var(--text-muted)]">
                  <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
                  Loading completed reviews...
                </div>
              ) : completedFilteredReviews.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center text-sm text-[var(--text-muted)]">
                  No completed reviews available yet.
                </div>
              ) : (
                completedFilteredReviews.map((review) => (
                  <div
                    key={review._id}
                    className="neo-card tall p-5 transition hover:shadow-md"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-base font-semibold text-[var(--text-strong)]">
                          {review.employeeSnapshot?.fullName}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {review.employeeSnapshot?.departmentName} &middot; {review.periodLabel}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1">
                          Completed {review.completedAt ? new Date(review.completedAt).toLocaleDateString() : ''}
                        </span>
                        {review.pdf?.url && (
                          <a
                            href={`${backendBaseUrl}${review.pdf.url}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-600 hover:bg-blue-100"
                          >
                            <Download className="h-3 w-3" />
                            Download PDF
                          </a>
                        )}
                      </div>
                    </div>
                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      {review.stages.map((stage) => (
                        <div key={stage.key} className="rounded-xl border border-gray-100 bg-gray-50/70 p-3">
                          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                            <p className="font-semibold text-[var(--text-strong)]">{stage.label}</p>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${stage.status === 'completed'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-gray-100 text-[var(--text-muted)]'
                                }`}
                            >
                              {stage.status}
                            </span>
                          </div>
                          {stage.submittedAt && (
                            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                              Submitted {new Date(stage.submittedAt).toLocaleDateString()}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs text-[var(--text-muted)]">{review.timeline?.length || 0} events logged</p>
                      <button
                        type="button"
                        onClick={() => setSelectedReview(review)}
                        className="inline-flex items-center rounded-full border border-gray-200 px-4 py-1 text-xs font-semibold text-[var(--text-strong)] hover:bg-gray-50"
                      >
                        View details
                      </button>
                    </div>
                  </div>
                ))
              )}
            </>
          )}
        </AdminSection>
      )}

      <ReviewPreviewModal
        review={selectedReview}
        backendBaseUrl={backendBaseUrl}
        onClose={() => setSelectedReview(null)}
      />

      <StartCycleModal
        isOpen={isInitiateModalOpen}
        onClose={() => setIsInitiateModalOpen(false)}
        departments={departmentsList}
        onInitiate={handleInitiateCycle}
        isInitiating={isInitiating}
      />
    </AdminPageShell>
  );
};
