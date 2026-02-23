import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Building2, FileText, User } from 'lucide-react';
import api from '../../services/api';

const EditDepartmentModal = ({ isOpen, onClose, onSuccess, department }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hodUsers, setHodUsers] = useState([]);

  const defaultForm = useMemo(() => ({
    name: department?.name || '',
    code: department?.code || '',
    description: department?.description || '',
    hodId: department?.hodId?._id || department?.hodId || '',
    status: department?.status || 'Active',
  }), [department]);

  const [formData, setFormData] = useState(defaultForm);

  useEffect(() => {
    if (!isOpen) return;
    setFormData(defaultForm);
    fetchHODUsers();
  }, [isOpen, defaultForm]);

  const fetchHODUsers = async () => {
    try {
      const response = await api.get('/users?role=HOD');
      if (response.data.success) {
        setHodUsers(response.data.users || []);
      }
    } catch (err) {
      console.error('Error fetching HOD users:', err);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    setError('');
  };

  const validateForm = () => {
    if (!formData.name.trim()) return 'Department name is required';
    if (formData.name.trim().length < 2) return 'Department name must be at least 2 characters';
    if (formData.code && !/^[A-Z0-9]{2,10}$/.test(formData.code)) return 'Department code must be 2-10 uppercase letters or numbers';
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
      const payload = {
        ...formData,
        code: formData.code?.trim() ? formData.code.trim().toUpperCase() : undefined,
        hodId: formData.hodId || undefined,
      };
      const response = await api.put(`/departments/${department?._id}`, payload);
      if (response.data.success) {
        onSuccess(response.data.department);
        handleClose();
      }
    } catch (err) {
      console.error('Error updating department:', err);
      setError(err.response?.data?.message || 'Failed to update department');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFormData(defaultForm);
    setError('');
    onClose();
  };

  if (!isOpen || !department) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 rounded-lg">
              <Building2 className="text-amber-600" size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Edit Department</h2>
              <p className="text-sm text-gray-600">Update department details and managed by</p>
            </div>
          </div>
          <button onClick={handleClose} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <X size={24} className="text-gray-600" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Department Name <span className="text-red-500">*</span></label>
              <div className="relative">
                <Building2 size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  placeholder="e.g., Canada Department"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Department Code</label>
              <div className="relative">
                <FileText size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  name="code"
                  value={formData.code}
                  onChange={handleChange}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  placeholder="e.g., CAN"
                  maxLength={10}
                  style={{ textTransform: 'uppercase' }}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
              <div className="relative">
                <FileText size={18} className="absolute left-3 top-3 text-gray-400" />
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  rows={3}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                  placeholder="Brief description of the department"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Managed By (HOD)</label>
              <div className="relative">
                <User size={18} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" />
                <select
                  name="hodId"
                  value={formData.hodId}
                  onChange={handleChange}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="">Unassigned</option>
                  {hodUsers.map(hod => (
                    <option key={hod._id} value={hod._id}>
                      {hod.fullName} - {hod.designation}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
              <select
                name="status"
                value={formData.status}
                onChange={handleChange}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-700">
            Changing the manager will immediately update access for the selected HOD.
          </div>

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
              className="flex-1 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50"
              disabled={loading}
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default EditDepartmentModal;
