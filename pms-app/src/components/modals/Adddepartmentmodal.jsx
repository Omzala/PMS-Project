// src/components/modals/AddDepartmentModal.jsx
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Building2, FileText, User } from 'lucide-react';
import api from '../../services/api';

const AddDepartmentModal = ({ isOpen, onClose, onSuccess, userRole = 'Admin', user }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hodUsers, setHodUsers] = useState([]);
  const isAdmin = userRole === 'Admin';
  const isHod = userRole === 'HOD';
  const userId = user?._id || user?.id || '';
  const userDisplayName =
    user?.fullName ||
    [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
    user?.name ||
    'You';

  const [formData, setFormData] = useState({
    name: '',
    code: '',
    description: '',
    hodId: isHod ? userId : ''
  });

  useEffect(() => {
    if (!isOpen) return;
    if (isAdmin) {
      fetchHODUsers();
    }
    if (isHod) {
      setFormData(prev => ({
        ...prev,
        hodId: userId
      }));
    }
  }, [isOpen, isAdmin, isHod, userId]);

  const fetchHODUsers = async () => {
    try {
      const response = await api.get('/users?role=HOD');
      if (response.data.success) {
        const hodCandidates = response.data.users.filter(
          user => user.role === 'HOD'
        );
        setHodUsers(hodCandidates);
      }
    } catch (err) {
      console.error('Error fetching HOD users:', err);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
    setError('');
  };

  const validateForm = () => {
    if (!formData.name.trim()) return 'Department name is required';
    if (formData.name.trim().length < 2) return 'Department name must be at least 2 characters';
    if (formData.code && !/^[A-Z0-9]{2,10}$/.test(formData.code)) {
      return 'Department code must be 2-10 uppercase letters or numbers';
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const submitData = {
        ...formData,
        code: formData.code?.trim() ? formData.code.trim().toUpperCase() : undefined,
        hodId: isAdmin ? (formData.hodId || undefined) : userId
      };

      const response = await api.post('/departments', submitData);

      if (response.data.success) {
        onSuccess(response.data.department);
        handleClose();
      }
    } catch (err) {
      console.error('Error creating department:', err);
      setError(err.response?.data?.message || 'Failed to create department');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFormData({
      name: '',
      code: '',
      description: '',
      hodId: isHod ? userId : ''
    });
    setError('');
    onClose();
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Building2 className="text-blue-600" size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Add New Department</h2>
              <p className="text-sm text-gray-600">Create a new department in the system</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X size={24} className="text-gray-600" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {error}
            </div>
          )}

          <div className="space-y-4">
            {/* Department Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Department Name <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Building2 size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., Canada Department"
                  required
                />
              </div>
            </div>

            {/* Department Code */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Department Code (Optional)
              </label>
              <div className="relative">
                <FileText size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  name="code"
                  value={formData.code}
                  onChange={handleChange}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g., CAN (auto-generated if left empty)"
                  maxLength={10}
                  style={{ textTransform: 'uppercase' }}
                />
              </div>
              <p className="mt-1 text-xs text-gray-500">
                2-10 uppercase letters or numbers. Will be auto-generated if not provided.
              </p>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Description
              </label>
              <div className="relative">
                <FileText size={18} className="absolute left-3 top-3 text-gray-400" />
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  rows={3}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Brief description of the department's responsibilities..."
                />
              </div>
            </div>

            {/* Head of Department */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Head of Department
              </label>
              <div className="relative">
                <User size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                {isAdmin ? (
                  <select
                    name="hodId"
                    value={formData.hodId}
                    onChange={handleChange}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select HOD</option>
                    {hodUsers.map(user => (
                      <option key={user._id} value={user._id}>
                        {user.fullName} - {user.designation} ({user.role})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={userDisplayName || 'Assigned HOD'}
                    readOnly
                    className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-700"
                  />
                )}
              </div>
              <p className="mt-1 text-xs text-gray-500">
                {isAdmin
                  ? 'You can assign or change the HOD later from department settings.'
                  : 'You will automatically be assigned as the HOD for this department.'}
              </p>
            </div>
          </div>

          {/* Info Note */}
          <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <p className="text-sm text-blue-700">
              <strong>Note:</strong> New departments are created with "Active" status by default.
              You can modify department settings anytime from the departments page.
            </p>
          </div>

          {/* Buttons */}
          <div className="flex gap-3 mt-6">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={loading}
            >
              {loading ? 'Creating...' : 'Create Department'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default AddDepartmentModal;
