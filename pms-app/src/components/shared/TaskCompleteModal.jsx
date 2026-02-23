import React from 'react';
import { CheckCircle, X } from 'lucide-react';

const fallbackPreset = {
  title: 'Task Complete!',
  subtitle: 'Great work keeping the momentum going.',
  accent: '#2563eb',
};

const TaskCompleteModal = ({ isOpen, onClose, preset = fallbackPreset, taskTitle = '' }) => {
  if (!isOpen) return null;

  const { title, subtitle, accent } = { ...fallbackPreset, ...preset };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/30 p-4" style={{ zIndex: 100000 }}>
      <div className="relative bg-white rounded-[32px] shadow-2xl border border-[#e6e9f5] w-full max-w-md p-6 text-center space-y-4">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors"
        >
          <X size={24} />
        </button>
        <div className="flex flex-col items-center gap-3 mt-2">
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center shadow-lg"
            style={{ backgroundColor: `${accent}20`, color: accent }}
          >
            <CheckCircle size={32} />
          </div>
          <div>
            <p className="text-sm uppercase tracking-[0.2em] text-[#8c94ae]">Task Complete</p>
            <h3 className="text-2xl font-black text-[#1c2d59]">{title}</h3>
          </div>
        </div>
        {taskTitle && <p className="text-lg font-semibold text-[#0f1d3b]">{taskTitle}</p>}
        {subtitle && <p className="text-sm text-[#5c6580]">{subtitle}</p>}
        <button
          onClick={onClose}
          className="inline-flex items-center justify-center rounded-full px-6 py-2 font-semibold text-white"
          style={{ background: accent }}
        >
          Keep Going
        </button>
      </div>
    </div>
  );
};

export default TaskCompleteModal;
