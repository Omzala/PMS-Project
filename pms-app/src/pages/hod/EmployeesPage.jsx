import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Users,
  Mail,
  Phone,
  Briefcase,
  Calendar,
  ArrowLeft,
  Loader,
  Search,
  Plus,
  ChevronDown,
} from 'lucide-react';
import api from '../../services/api';
import AddEmployeeModal from '../../components/modals/Addemployeemodal';
import HodPageShell, { HodSection } from '../../components/shared/HodPageShell';

export const EmployeesPage = ({ onNavigate, navigationParams, user }) => {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [isDepartmentPanelOpen, setIsDepartmentPanelOpen] = useState(false);
  const [departmentSearch, setDepartmentSearch] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const { departmentId, departmentName } = navigationParams || {};

  // Get user role
  const userRole = user?.role || user?.roleId?.name || 'Employee';
  const userDepartmentId = user?.departmentId?._id || user?.departmentId;
  const userDepartmentName =
    user?.department?.name ||
    user?.departmentId?.name ||
    user?.departmentName ||
    '';

  // Only Admin can add employees (HODs view only)
  const canAddEmployee = userRole === 'Admin';

  const fetchEmployees = useCallback(async () => {
    try {
      setLoading(true);

      const employeeRequest = departmentId
        ? api.get(`/users/department/${departmentId}`)
        : api.get('/users');

      const [response, departmentsResponse] = await Promise.all([
        employeeRequest,
        api.get('/departments'),
      ]);

      const departmentList = departmentsResponse.data?.success
        ? departmentsResponse.data.departments || []
        : [];

      console.log('Employees API response:', response.data);

      if (response.data.success) {
        const normalizeDepartments = (employee) => {
          const baseDepartments = employee.departments?.length
            ? employee.departments
            : employee.department
              ? [employee.department]
              : [];

          const managedDepartments = departmentList
            .filter((dept) => String(dept.hodId) === String(employee._id))
            .map((dept) => dept.name)
            .filter(Boolean);

          const combined = [...baseDepartments];
          managedDepartments.forEach((deptName) => {
            if (!combined.includes(deptName)) {
              combined.push(deptName);
            }
          });

          if (departmentId && (departmentName || baseDepartments.length === 0)) {
            const specificName = departmentName || managedDepartments.find((name) => name);
            if (specificName && !combined.includes(specificName)) {
              combined.push(specificName);
            }
          }

          return combined;
        };

        const withDepartments = (response.data.users || []).map((employee) => ({
          ...employee,
          normalizedDepartments: normalizeDepartments(employee),
        }));

        const sorted = [...withDepartments].sort((a, b) => {
          const rank = (employee) => {
            const role = (employee.role || '').toLowerCase();
            if (role.includes('super admin') || role === 'admin') return 0;
            if (role === 'hod' || role.includes('head of department')) return 1;
            if (role.includes('associate hod')) return 2;
            return 3;
          };
          const rankDiff = rank(a) - rank(b);
          if (rankDiff !== 0) return rankDiff;
          return (a.fullName || '').localeCompare(b.fullName || '');
        });
        setEmployees(sorted);
      }
    } catch (err) {
      console.error('Error fetching employees:', err);
      setError(err.response?.data?.message || 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  }, [departmentId, departmentName]);

  useEffect(() => {
    fetchEmployees();
  }, [fetchEmployees]);

  const handleAddEmployeeSuccess = (newEmployee) => {
    console.log('New employee added:', newEmployee);
    fetchEmployees(); // Refresh the list
  };

  const departmentPanelRef = useRef(null);

  useEffect(() => {
    if (!isDepartmentPanelOpen) return undefined;
    const handleClickOutside = (event) => {
      if (
        departmentPanelRef.current &&
        !departmentPanelRef.current.contains(event.target)
      ) {
        setIsDepartmentPanelOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isDepartmentPanelOpen]);

  useEffect(() => {
    if (!isDepartmentPanelOpen) {
      setDepartmentSearch('');
    }
  }, [isDepartmentPanelOpen]);

  const departmentOptions = useMemo(() => {
    const names = new Set();
    employees.forEach((employee) => {
      (employee.normalizedDepartments || []).forEach((deptName) => {
        if (deptName) {
          names.add(deptName);
        }
      });
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [employees]);
  const departmentMeta = useMemo(() => {
    const counts = {};
    employees.forEach((employee) => {
      (employee.normalizedDepartments || []).forEach((dept) => {
        if (!dept) return;
        counts[dept] = (counts[dept] || 0) + 1;
      });
    });
    return departmentOptions.map((dept) => ({
      name: dept,
      count: counts[dept] || 0,
    }));
  }, [departmentOptions, employees]);
  const filteredDepartmentOptions = useMemo(() => {
    const search = departmentSearch.trim().toLowerCase();
    if (!search) return departmentMeta;
    return departmentMeta.filter(({ name }) =>
      name.toLowerCase().includes(search)
    );
  }, [departmentMeta, departmentSearch]);

  const filteredEmployees = employees.filter(employee => {
    const matchesSearch =
      employee.fullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      employee.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      employee.employeeCode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      employee.designation?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'All' || employee.status === statusFilter;
    const matchesDepartment =
      !!departmentId ||
      departmentFilter === 'All' ||
      (employee.normalizedDepartments || []).some(
        (dept) => dept?.toLowerCase() === departmentFilter.toLowerCase()
      );

    return matchesSearch && matchesStatus && matchesDepartment;
  });

  const getStatusBadge = (status) => {
    const styles = {
      Active: 'bg-green-100 text-green-700 border-green-200',
      Inactive: 'bg-red-100 text-red-700 border-red-200',
      'On Leave': 'bg-amber-100 text-amber-700 border-amber-200'
    };
    return styles[status] || 'bg-gray-100 text-gray-700 border-gray-200';
  };

  const getRoleColor = (role) => {
    const colors = {
      'HOD': 'bg-purple-100 text-purple-700',
      'Associate HOD': 'bg-blue-100 text-blue-700',
      'Team Leader': 'bg-green-100 text-green-700',
      'Manager': 'bg-blue-100 text-blue-700',
      'Assistant': 'bg-cyan-100 text-cyan-700',
      'Specialist': 'bg-teal-100 text-teal-700',
      'Executive': 'bg-gray-100 text-gray-700',
    };

    for (const key in colors) {
      if (role?.includes(key)) {
        return colors[key];
      }
    }
    return 'bg-gray-100 text-gray-700';
  };

  const peopleLabel = `${filteredEmployees.length} ${filteredEmployees.length === 1 ? 'person' : 'people'
    } found`;

  const actions = canAddEmployee ? (
    <button
      onClick={() => setIsAddModalOpen(true)}
      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
    >
      <Plus size={18} />
      Add team member
    </button>
  ) : null;

  const shellProps = {
    title: departmentName ? `${departmentName} team members` : 'All team members',
    subtitle: 'HOD PORTAL',
    description: peopleLabel,
    icon: Users,
    onBack: departmentId ? () => onNavigate('departments') : undefined,
    actions: actions,
  };

  if (loading) {
    return (
      <HodPageShell {...shellProps}>
        <HodSection>
          <div className="flex h-48 items-center justify-center gap-3 text-gray-600">
            <Loader className="h-6 w-6 animate-spin text-blue-600" />
            Loading team members...
          </div>
        </HodSection>
      </HodPageShell>
    );
  }

  if (error) {
    return (
      <HodPageShell {...shellProps}>
        <HodSection>
          <div className="rounded-3xl border border-rose-200 bg-rose-50 p-5 text-rose-700">
            <p className="text-base font-semibold">Unable to load team members</p>
            <p className="mt-1 text-sm">{error}</p>
            <button
              onClick={fetchEmployees}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
            >
              Try again
            </button>
          </div>
        </HodSection>
      </HodPageShell>
    );
  }

  return (
    <>
      <HodPageShell {...shellProps}>
        <HodSection className="space-y-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex flex-1 flex-col gap-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by name, email, code, or designation..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full rounded-2xl border border-gray-200 bg-white py-2.5 pl-10 pr-4 text-sm text-gray-800 focus:border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {['All', 'Active', 'Inactive', 'On Leave'].map((status) => (
                  <button
                    key={status}
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${statusFilter === status
                      ? 'border-blue-200 bg-blue-50 text-blue-600'
                      : 'border-transparent bg-gray-100 text-gray-600 hover:border-gray-200'
                      }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Department</p>
                <button
                  type="button"
                  onClick={() => setIsDepartmentPanelOpen((prev) => !prev)}
                  className="mt-1 inline-flex w-full items-center justify-between rounded-2xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:border-blue-200 lg:w-64"
                >
                  <span>{departmentFilter === 'All' ? 'All departments' : departmentFilter}</span>
                  <ChevronDown
                    size={16}
                    className={`text-gray-400 transition-transform ${isDepartmentPanelOpen ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>
              {isDepartmentPanelOpen && (
                <div
                  ref={departmentPanelRef}
                  className="rounded-2xl border border-gray-200 bg-white shadow-lg"
                >
                  <div className="border-b border-gray-100 px-4 py-3 flex items-center gap-2">
                    <Search className="h-4 w-4 text-gray-400" />
                    <input
                      type="text"
                      value={departmentSearch}
                      onChange={(e) => setDepartmentSearch(e.target.value)}
                      placeholder="Search departments..."
                      className="flex-1 border-none bg-transparent text-sm text-gray-700 focus:outline-none"
                    />
                    {departmentFilter !== 'All' && (
                      <button
                        className="text-xs font-semibold text-blue-600"
                        onClick={() => {
                          setDepartmentFilter('All');
                          setIsDepartmentPanelOpen(false);
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto p-3 space-y-1">
                    <button
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm ${departmentFilter === 'All'
                        ? 'bg-blue-600 text-white'
                        : 'text-gray-800 hover:bg-gray-50'
                        }`}
                      onClick={() => {
                        setDepartmentFilter('All');
                        setIsDepartmentPanelOpen(false);
                      }}
                    >
                      <span>All departments</span>
                      <span className="text-xs text-inherit">{employees.length}</span>
                    </button>
                    {filteredDepartmentOptions.length === 0 ? (
                      <p className="px-2 py-4 text-center text-sm text-gray-500">No matches</p>
                    ) : (
                      filteredDepartmentOptions.map(({ name, count }) => (
                        <button
                          key={name}
                          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm ${departmentFilter === name
                            ? 'bg-blue-600 text-white'
                            : 'text-gray-800 hover:bg-gray-50'
                            }`}
                          onClick={() => {
                            setDepartmentFilter(name);
                            setIsDepartmentPanelOpen(false);
                          }}
                        >
                          <span className="truncate">{name}</span>
                          <span className="text-xs text-inherit">{count}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </HodSection>

        <HodSection>
          {filteredEmployees.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {filteredEmployees.map((employee) => (
                <div
                  key={employee._id}
                  className="bg-white rounded-2xl border border-gray-200 hover:shadow-md transition-all duration-300 overflow-hidden flex flex-col h-full"
                >
                  <div className="p-6 flex flex-col flex-1">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-start gap-3 flex-1">
                        <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white font-bold text-lg flex-shrink-0">
                          {employee.firstName?.charAt(0)}
                          {employee.lastName?.charAt(0)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-bold text-gray-900 text-lg truncate">{employee.fullName}</h3>
                          <p className="text-sm text-gray-500">{employee.employeeCode}</p>
                          {(employee.normalizedDepartments || []).length > 0 && (
                            <div className="text-xs text-blue-600 font-medium space-y-0.5">
                              {employee.normalizedDepartments.map((dept) => (
                                <p key={dept} className="truncate">
                                  {dept}
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <span className={`px-2 py-1 text-xs font-medium rounded-full border ${getStatusBadge(employee.status)}`}>
                        {employee.status}
                      </span>
                    </div>
                    <div className="mb-4">
                      <span className={`inline-block px-3 py-1 text-sm font-medium rounded-full ${getRoleColor(employee.role)}`}>
                        {employee.role || 'No Role'}
                      </span>
                      {/* Display Rating */}
                      <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 border border-amber-100 ml-2">
                        <span className="text-amber-500">★</span>
                        <span>{employee.averageRating ? Number(employee.averageRating).toFixed(2) : 'N/A'}</span>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <Briefcase size={16} className="flex-shrink-0" />
                        <span className="truncate">{employee.designation || 'No designation'}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <Mail size={16} className="flex-shrink-0" />
                        <span className="truncate">{employee.email}</span>
                      </div>
                      {employee.phone && (
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Phone size={16} className="flex-shrink-0" />
                          <span>{employee.phone}</span>
                        </div>
                      )}
                      {employee.joinedAt && (
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Calendar size={16} className="flex-shrink-0" />
                          <span>
                            Joined{' '}
                            {new Date(employee.joinedAt).toLocaleDateString('en-US', {
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                      )}
                    </div>
                    {employee.manager && (
                      <div className="mt-4 pt-4 border-t border-gray-200">
                        <p className="text-xs text-gray-500">
                          Reports to: <span className="font-medium text-gray-700">{employee.manager}</span>
                        </p>
                      </div>
                    )}
                    <div className="mt-auto" />
                  </div>
                  <div className="px-6 py-3 bg-gray-50 border-t border-gray-200">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">{employee.workType || 'Full-time'}</span>
                      {!departmentName && employee.normalizedDepartments?.length > 0 && (
                        <span className="text-blue-600 font-medium truncate">
                          {employee.normalizedDepartments[0]}
                          {employee.normalizedDepartments.length > 1 && ' +'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-16 text-center text-gray-600">
              <Users size={48} className="text-gray-300" />
              <div>
                <h3 className="text-lg font-semibold text-gray-900">No team members found</h3>
                <p className="text-sm text-gray-500">
                  {searchTerm || statusFilter !== 'All' || departmentFilter !== 'All'
                    ? 'Try adjusting your search or filters.'
                    : departmentName
                      ? `No team members found in ${departmentName}.`
                      : 'Add team members to see them listed here.'}
                </p>
              </div>
              {canAddEmployee && (
                <button
                  onClick={() => setIsAddModalOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  <Plus size={16} />
                  Add team member
                </button>
              )}
            </div>
          )}
        </HodSection>

        <HodSection className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { label: 'Total', value: employees.length },
            { label: 'Active', value: employees.filter((emp) => emp.status === 'Active').length },
            { label: 'Inactive', value: employees.filter((emp) => emp.status === 'Inactive').length },
            { label: 'On leave', value: employees.filter((emp) => emp.status === 'On Leave').length },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-gray-100 bg-white p-4">
              <p className="text-sm text-gray-500">{item.label}</p>
              <p className="text-2xl font-semibold text-gray-900">{item.value}</p>
            </div>
          ))}
        </HodSection>
      </HodPageShell>

      {canAddEmployee && (
        <AddEmployeeModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onSuccess={handleAddEmployeeSuccess}
          userRole={userRole}
          userDepartmentId={userDepartmentId}
          userDepartmentName={userDepartmentName}
        />
      )}
    </>
  );
};
