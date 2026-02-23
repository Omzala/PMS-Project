import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';

const StartCycleModal = ({ isOpen, onClose, departments, onInitiate, isInitiating }) => {
    const [form, setForm] = useState({ scope: 'all', targetId: '', periodLabel: new Date().getFullYear().toString() });

    useEffect(() => {
        if (isOpen) {
            setForm({ scope: 'all', targetId: '', periodLabel: new Date().getFullYear().toString() });
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleSubmit = (e) => {
        e.preventDefault();
        onInitiate(form);
    };

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
                <h3 className="text-xl font-bold text-gray-900">Start Review Cycle</h3>
                <p className="text-sm text-gray-500 mb-4">Initiate reviews for employees.</p>
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-semibold text-gray-700">Scope</label>
                        <select
                            className="mt-1 w-full rounded-xl border border-gray-200 p-2 text-sm"
                            value={form.scope}
                            onChange={e => setForm({ ...form, scope: e.target.value })}
                        >
                            <option value="all">All Team Members</option>
                            <option value="department">Specific Department</option>
                        </select>
                    </div>
                    {form.scope === 'department' && (
                        <div>
                            <label className="block text-sm font-semibold text-gray-700">Department</label>
                            <select
                                className="mt-1 w-full rounded-xl border border-gray-200 p-2 text-sm"
                                value={form.targetId}
                                onChange={e => setForm({ ...form, targetId: e.target.value })}
                                required
                            >
                                <option value="">Select Department...</option>
                                {departments.map(d => (
                                    <option key={d._id} value={d._id}>{d.name}</option>
                                ))}
                            </select>
                        </div>
                    )}
                    <div>
                        <label className="block text-sm font-semibold text-gray-700">Period Label</label>
                        <input
                            type="text"
                            className="mt-1 w-full rounded-xl border border-gray-200 p-2 text-sm"
                            value={form.periodLabel}
                            onChange={e => setForm({ ...form, periodLabel: e.target.value })}
                            required
                            placeholder="e.g. 2024, Q1 2025"
                        />
                    </div>
                    <div className="flex justify-end gap-2 mt-6">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50 rounded-lg">Cancel</button>
                        <button
                            type="submit"
                            disabled={isInitiating}
                            className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50"
                        >
                            {isInitiating ? 'Starting...' : 'Start Cycle'}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
};

export default StartCycleModal;
