import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { Search, Target, CheckCircle, Clock, ChevronRight, Milestone, ListChecks } from 'lucide-react';
import EmployeePageShell, { EmployeeSection } from '../../components/shared/EmployeePageShell';
import { assignmentAPI } from '../../services/api';




const formatFullName = (user) => {

  if (!user) return '';

  if (typeof user === 'string') return '';

  if (user.fullName) return user.fullName;

  const first = user.firstName || '';

  const last = user.lastName || '';

  const full = `${first} ${last}`.trim();

  return full || user.email || '';

};



const formatDateLabel = (value) => {

  if (!value) return null;

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return null;

  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

};



const formatTimelineLabel = (start, end, fallback) => {

  const startLabel = formatDateLabel(start || fallback);

  const endLabel = formatDateLabel(end);

  if (startLabel && endLabel) return `${startLabel} - ${endLabel}`;

  if (startLabel) return `${startLabel} -> ongoing`;

  return 'Ongoing';

};



const formatRelativeTime = (value) => {

  if (!value) return 'Unknown';

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) return 'Unknown';

  const diffMs = Date.now() - parsed.getTime();

  if (diffMs < 0) return 'Just now';

  const diffMinutes = Math.floor(diffMs / 60000);

  if (diffMinutes < 1) return 'Just now';

  if (diffMinutes < 60) return `${diffMinutes} min${diffMinutes === 1 ? '' : 's'} ago`;

  const diffHours = Math.floor(diffMinutes / 60);

  if (diffHours < 24) return `${diffHours} hr${diffHours === 1 ? '' : 's'} ago`;

  const diffDays = Math.floor(diffHours / 24);

  if (diffDays < 30) return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;

  const diffMonths = Math.floor(diffDays / 30);

  if (diffMonths < 12) return `${diffMonths} mo${diffMonths === 1 ? '' : 's'} ago`;

  const diffYears = Math.floor(diffMonths / 12);

  return `${diffYears} yr${diffYears === 1 ? '' : 's'} ago`;

};



const derivePriorityFromWeight = (weight = 0) => {

  if (weight >= 30) return 'high';

  if (weight >= 15) return 'medium';

  return 'low';

};



const normalizeKpiStatus = (value) => {

  if (!value) return 'pending';

  const normalized = value.toString().trim().toLowerCase();

  if (!normalized) return 'pending';

  if (normalized.includes('complete')) return 'completed';

  if (normalized.includes('progress') || normalized.includes('active')) return 'active';

  if (normalized.includes('not') && normalized.includes('start')) return 'not_started';

  if (normalized.includes('draft')) return 'not_started';

  return normalized;

};



const formatKpiStatusLabel = (status) => {

  switch (status) {

    case 'completed':

      return 'Completed';

    case 'active':

      return 'Active';

    case 'not_started':

      return 'Not Started';

    default:

      return 'Pending';

  }

};



const deriveStatusFromKpis = (kpis = [], fallbackStatus = 'Active') => {

  if (!kpis.length) return fallbackStatus || 'Assigned';

  const statuses = kpis.map((item) =>

    normalizeKpiStatus(item?.kpiId?.status || item?.status || 'pending')

  );

  if (statuses.every((status) => status === 'completed')) return 'Completed';

  if (statuses.some((status) => status === 'active')) return 'Active';

  if (statuses.every((status) => status === 'not_started' || status === 'pending')) return 'Draft';



  return fallbackStatus || 'Active';

};



export const KRAsPage = ({ onNavigate, user, navigationParams }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [kras, setKRAs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [expandedKraRows, setExpandedKraRows] = useState({});
  const [highlightedKpiId, setHighlightedKpiId] = useState('');
  const kraFilterAppliedRef = useRef(null);


  const employeeName = useMemo(() => {

    if (!user) return 'You';

    return formatFullName(user) || user.name || user.email || 'You';

  }, [user]);



  const employeeDepartment = useMemo(() => {

    if (!user) return '';

    if (typeof user.departmentId === 'string') return '';

    return user.departmentId?.name || user.department || '';

  }, [user]);

  useEffect(() => {
    if (navigationParams?.focusKpiId) {
      setHighlightedKpiId(String(navigationParams.focusKpiId));
    }
  }, [navigationParams?.focusKpiId]);

  useEffect(() => {
    const targetKraId = navigationParams?.kraId;
    if (!targetKraId || kraFilterAppliedRef.current === targetKraId) return;
    const matchedKra = kras.find((kra) => {
      const kraId = kra?.raw?.kraId?._id || kra?.raw?.kraId || kra?.id;
      return kraId && String(kraId) === String(targetKraId);
    });
    const kraName = navigationParams?.kraName || matchedKra?.title;
    if (!kraName) return;
    setSearchQuery(kraName);
    kraFilterAppliedRef.current = targetKraId;
  }, [kras, navigationParams?.kraId, navigationParams?.kraName]);



  const mapAssignmentToKra = useCallback(

    (assignment) => {

      const kpiBranches = assignment?.kpis || [];

      const totalKpiCount = kpiBranches.length;

      const completedKpiCount = kpiBranches.filter(

        (item) => normalizeKpiStatus(item?.kpiId?.status || item?.status) === 'completed'

      ).length;

      const progress = totalKpiCount > 0 ? Math.round((completedKpiCount / totalKpiCount) * 100) : 0;



      return {

        id: assignment._id,

        title: assignment?.kraId?.title || assignment?.kraId?.name || 'Key Result Area',

        description: assignment?.kraId?.description || 'No description provided yet.',

        owner: employeeName,

        department: assignment?.departmentId?.name || employeeDepartment || 'My Department',

        weightage: assignment?.kraWeightage || 0,

        progress,

        status: deriveStatusFromKpis(kpiBranches, assignment?.kraId?.status),

        priority: assignment?.kraId?.priority || derivePriorityFromWeight(assignment?.kraWeightage),

        timeline: formatTimelineLabel(

          assignment?.kraId?.startDate,

          assignment?.kraId?.endDate,

          assignment?.createdAt

        ),

        completedKpiCount,

        totalKpiCount,

        completionLabel: `${completedKpiCount}/${totalKpiCount || 0}`,

        associatedKPIs: totalKpiCount,

        lastUpdated: formatRelativeTime(assignment?.updatedAt),

        raw: assignment,

      };

    },

    [employeeDepartment, employeeName]

  );



  const fetchAssignedKras = useCallback(async () => {

    if (!user) return;

    setLoading(true);

    setLoadError('');

    try {

      const response = await assignmentAPI.listMine();

      const assignments = response?.data?.assignments || [];

      setKRAs(assignments.map(mapAssignmentToKra));

    } catch (error) {

      console.error('Failed to load employee KRAs', error);

      setLoadError('Unable to load your KRAs right now. Please try again.');

      setKRAs([]);

    } finally {

      setLoading(false);

    }

  }, [mapAssignmentToKra, user]);



  useEffect(() => {
    fetchAssignedKras();
  }, [fetchAssignedKras]);

  useEffect(() => {
    if (!highlightedKpiId) return;

    const targetKra = kras.find((kra) =>
      (kra.raw?.kpis || []).some((kpi) => {
        const kpiId = kpi?.kpiId?._id || kpi?.kpiId;
        return kpiId && String(kpiId) === String(highlightedKpiId);
      })
    );

    if (targetKra) {
      setExpandedKraRows((prev) => ({
        ...prev,
        [targetKra.id]: true,
      }));
    }
  }, [highlightedKpiId, kras]);

  const toggleKraRow = (kraId) => {
    setExpandedKraRows((prev) => ({
      ...prev,
      [kraId]: !prev[kraId],
    }));
  };

  const handleCreateTaskFromKpi = useCallback(
    (kraEntry, kpiEntry) => {
      if (!onNavigate) return;
      const kraId = kraEntry?.raw?.kraId?._id || kraEntry?.raw?.kraId || kraEntry?.id;
      const kpiId = kpiEntry?.kpiId?._id || kpiEntry?.kpiId;
      if (!kraId || !kpiId) return;

      onNavigate?.('tasks', {
        createTaskFromKpi: {
          kraId: String(kraId),
          kpiId: String(kpiId),
          kraName: kraEntry?.title,
          kpiName: kpiEntry?.kpiId?.title || kpiEntry?.kpiId?.name || kpiEntry?.name || 'KPI',
        },
      });
    },
    [onNavigate]
  );

  const handleViewKpiTasks = useCallback(
    (kraEntry, kpiEntry) => {
      if (!onNavigate) return;
      const kpiId = kpiEntry?.kpiId?._id || kpiEntry?.kpiId;
      if (!kpiId) return;

      onNavigate('tasks', {
        kpiId: String(kpiId),
        kpiName: kpiEntry?.kpiId?.title || kpiEntry?.kpiId?.name || kpiEntry?.name || 'KPI',
      });
    },
    [onNavigate]
  );


  // Calculate summary statistics for the employee

  const summaryStats = {
    total: kras.length,
    overallProgress:
      kras.length > 0
        ? Math.round(kras.reduce((acc, kra) => acc + (kra.progress || 0), 0) / kras.length)
        : 0,
    totalKPIs: kras.reduce((acc, kra) => acc + (kra.associatedKPIs || 0), 0),
    completedKPIs: kras.reduce((acc, kra) => acc + (kra.completedKpiCount || 0), 0),
  };



  const remainingKpis = Math.max(summaryStats.totalKPIs - summaryStats.completedKPIs, 0);



  const summaryTiles = [
    {
      key: 'total',
      label: 'Total KRAs',
      value: summaryStats.total,
      helper: summaryStats.total ? `${summaryStats.totalKPIs} KPIs tracked` : 'Awaiting assignment',
      icon: Target,
      iconClasses: 'from-blue-50 to-blue-100 text-blue-700',
      cardClasses: 'border-blue-100 bg-blue-50/80',
    },

  ];

  const filteredKRAs = useMemo(
    () =>
      kras.filter((kra) => {
        const title = kra.title || '';
        if (searchQuery && !title.toLowerCase().includes(searchQuery.toLowerCase())) {
          return false;
        }
        return true;
      }),
    [kras, searchQuery]
  );

  return (
    <EmployeePageShell
      title="My Key Result Areas"
      subtitle="KRA SNAPSHOT"
      description="Track your strategic goals and performance objectives from one place."
      icon={Target}
      actions={
        <div className="text-sm border-l pl-4 border-gray-200">
          <p className="font-semibold text-gray-700">Assignments</p>
          <p className="text-gray-500">{summaryStats.total || 0} KRAs assigned</p>
        </div>
      }
    >
      <div className="space-y-6">



        {loadError && (

          <div className="rounded-2xl border border-red-200/70 bg-red-50/90 px-4 py-3 text-sm text-red-800">

            <div className="flex flex-wrap items-center justify-between gap-3">

              <span>{loadError}</span>

              <button

                type="button"

                onClick={fetchAssignedKras}

                disabled={loading}

                className="rounded-full bg-red-600 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white hover:bg-red-700 disabled:opacity-60"

              >

                Retry

              </button>

            </div>

          </div>

        )}



        <EmployeeSection className="p-4 sm:p-6">

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">

            {summaryTiles.map((tile) => {

              const Icon = tile.icon;
              const iconAccentClasses = [
                'flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br text-base font-semibold',
                tile.iconClasses || ''
              ]
                .filter(Boolean)
                .join(' ');

              return (

                <article
                  key={tile.key}
                  className={`flex h-full w-full flex-col gap-4 rounded-3xl border bg-white/90 p-5 text-left transition hover:border-slate-300 ${tile.cardClasses || ''}`}
                >

                  <div className="flex items-center justify-between gap-4">

                    <span className={iconAccentClasses}>

                      <Icon size={20} />

                    </span>

                    <div className="text-right">

                      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-gray-400">

                        {tile.label}

                      </p>

                      <p className="text-xs font-medium text-gray-500">{tile.helper}</p>

                    </div>

                  </div>

                  <div>

                    <span className="text-3xl font-semibold text-gray-900">{tile.value}</span>

                  </div>

                </article>

              );

            })}

          </div>

        </EmployeeSection>



        <EmployeeSection className="p-4 sm:p-6">

          <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

            <div>

              <h2 className="text-lg font-semibold text-gray-900 lg:text-xl">My KRA List</h2>

              <p className="text-sm text-gray-500">Search and filter to focus on what matters right now.</p>

            </div>

            <div className="relative w-full max-w-sm">

              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

              <input

                type="text"

                placeholder="Search my KRAs..."

                value={searchQuery}

                onChange={(e) => setSearchQuery(e.target.value)}

                className="w-full rounded-2xl border border-gray-100 bg-white/90 py-2 pl-9 pr-3 text-sm focus:border-blue-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"

              />

            </div>

          </div>



          <div className="mb-4"></div>



          {loading ? (

            <div className="py-10 text-center text-sm text-gray-500">Loading assigned KRAs...</div>

          ) : filteredKRAs.length === 0 ? (

            <div className="py-10 text-center text-sm text-gray-500">

              {loadError ||

                'No KRAs match your filters yet. Your manager will assign goals here once they are ready.'}

            </div>

          ) : (

            <div className="mt-4 space-y-4">

              {filteredKRAs.map((kra) => {

                const isExpanded = !!expandedKraRows[kra.id];

                const kpis = kra.raw?.kpis || [];

                return (

                  <article

                    key={kra.id}

                    className="group overflow-hidden rounded-3xl border border-blue-50 bg-white/95 shadow-[0_15px_35px_rgba(15,23,42,0.05)] transition-all duration-300 hover:border-blue-200/80"

                  >

                    <div className="flex flex-col gap-5 p-5">

                      <button

                        type="button"

                        onClick={() => toggleKraRow(kra.id)}

                        className="flex flex-1 flex-col gap-4 rounded-2xl border border-transparent p-2 text-left transition-all duration-300 hover:border-blue-100/80 lg:flex-row lg:items-center"

                      >

                        <div className="flex flex-1 items-start gap-4">

                          <div

                            className={`flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-50 to-blue-100 text-blue-700 shadow-inner ${isExpanded ? 'from-blue-100 to-blue-200 text-blue-800' : ''

                              }`}

                          >

                            <Target className="h-5 w-5" />

                          </div>

                          <div className="flex-1 space-y-3">

                            <div className="flex flex-wrap items-center gap-2">

                              <h3 className="text-lg font-semibold text-slate-900">{kra.title}</h3>

                            </div>

                            <p className="text-sm leading-relaxed text-slate-600">{kra.description}</p>

                            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-wide text-slate-500">

                              <span className="normal-case text-slate-600">

                                Assigned by{' '}

                                <span className="text-slate-900">{formatFullName(kra.assignedBy) || 'Manager'}</span>

                              </span>

                              <span className="h-1 w-1 rounded-full bg-slate-300" />

                              <span className="normal-case">Due {kra.dueDateLabel}</span>

                              <span className="h-1 w-1 rounded-full bg-slate-300" />

                              <span className="normal-case">Updated {kra.lastUpdated}</span>

                            </div>

                          </div>

                        </div>

                        <div className="flex items-center justify-end">

                          <div

                            className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-blue-500 text-white shadow-lg transition-all duration-300 ${isExpanded ? 'translate-x-1 rotate-90' : ''

                              }`}

                          >

                            <ChevronRight className="h-5 w-5" />

                          </div>

                        </div>

                      </button>

                    </div>
                    {isExpanded && (

                      <div className="border-t border-blue-50 bg-gradient-to-b from-white via-blue-50/50 to-white px-4 pb-5 pt-3 transition-all duration-300 sm:px-6">

                        <div className="mb-5 grid gap-3 text-xs text-slate-500 sm:grid-cols-2 lg:grid-cols-4">

                          <div className="rounded-2xl border border-blue-100 bg-white/90 p-4 shadow-sm">

                            <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-slate-400">

                              Department

                            </p>

                            <p className="mt-1 text-base font-semibold text-slate-900">{kra.department || '--'}</p>

                          </div>

                          <div className="rounded-2xl border border-blue-100 bg-white/90 p-4 shadow-sm">

                            <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-slate-400">Assigned by</p>

                            <p className="mt-1 text-base font-semibold text-slate-900">

                              {formatFullName(kra.assignedBy) || 'Manager'}

                            </p>

                          </div>

                          <div className="rounded-2xl border border-blue-100 bg-white/90 p-4 shadow-sm">

                            <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-slate-400">

                              Weightage

                            </p>

                            <p className="mt-1 text-base font-semibold text-slate-900">
                              {kra.weightage || kra.weightage === 0 ? `${kra.weightage}%` : '--'}
                            </p>

                          </div>

                          <div className="rounded-2xl border border-blue-100 bg-white/90 p-4 shadow-sm">

                            <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-slate-400">

                              Due date

                            </p>

                            <p className="mt-1 text-base font-semibold text-slate-900">{kra.dueDateLabel}</p>

                          </div>

                        </div>

                        <div className="mb-4 flex flex-wrap gap-2 text-[0.65rem] font-semibold uppercase tracking-wide text-slate-500">

                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-slate-600">

                            Updated {kra.lastUpdated}

                          </span>

                        </div>

                        <p className="mb-3 flex items-center gap-3 text-xs font-semibold uppercase tracking-wide text-slate-500">

                          <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-50 to-amber-100 text-amber-600 shadow-inner">

                            <Milestone className="h-4 w-4" />

                          </span>

                          KPI Milestones

                        </p>

                        {kpis.length === 0 ? (

                          <p className="rounded-2xl border border-dashed border-blue-200 bg-white/70 px-4 py-3 text-sm text-slate-600">

                            This KRA has no linked KPIs yet. Your manager may assign them soon.

                          </p>

                        ) : (

                          <ul className="space-y-3 pl-5 text-sm text-slate-600">

                            {kpis.map((kpi) => {

                              const kpiId = kpi?.kpiId?._id || kpi?.kpiId;

                              const kpiText =

                                kpi?.kpiId?.title ||

                                kpi?.kpiId?.name ||

                                kpi?.name ||

                                kpi?.kpiId?.description ||

                                kpi?.description ||

                                '';

                              const kpiWeightage = kpi?.weightage;

                              return (

                                <li

                                  key={kpiId}

                                  className="list-disc rounded-2xl border border-blue-50 bg-white/95 p-4 text-slate-700 shadow-sm transition-all duration-300 hover:border-blue-100/80"

                                >

                                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

                                    <div className="flex-1">

                                      <span className="font-medium text-slate-900">{kpiText}</span>

                                      {kpiWeightage !== undefined && kpiWeightage !== null && (

                                        <span className="ml-2 inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">

                                          Weightage: {kpiWeightage}%

                                        </span>

                                      )}

                                    </div>

                                    <button

                                      type="button"

                                      onClick={() => handleViewKpiTasks(kra, kpi)}

                                      className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-all hover:bg-blue-100 hover:border-blue-300"

                                    >

                                      <ListChecks size={14} />

                                      View Tasks

                                    </button>

                                  </div>

                                </li>

                              );

                            })}

                          </ul>

                        )}

                      </div>

                    )}

                  </article>

                );

              })}

            </div>

          )}

        </EmployeeSection>
      </div>
    </EmployeePageShell>
  );


};
