import React from 'react';
import { useDialogStore } from '../store/useDialogStore';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';

export const GlobalDialog: React.FC = () => {
  const {
    isOpen,
    type,
    variant,
    title,
    message,
    placeholder,
    confirmText,
    cancelText,
    inputValue,
    setInputValue,
    closeWithResult,
  } = useDialogStore();

  if (!isOpen) return null;

  const iconMap = {
    success: <CheckCircle2 className="w-7 h-7 text-emerald-600" />,
    warning: <AlertTriangle className="w-7 h-7 text-amber-600" />,
    danger: <XCircle className="w-7 h-7 text-red-600" />,
    info: <Info className="w-7 h-7 text-blue-600" />,
  };

  const bgMap = {
    success: 'bg-emerald-50 border-emerald-200',
    warning: 'bg-amber-50 border-amber-200',
    danger: 'bg-red-50 border-red-200',
    info: 'bg-blue-50 border-blue-200',
  };

  const btnMap = {
    success: 'bg-emerald-600 hover:bg-emerald-700',
    warning: 'bg-amber-600 hover:bg-amber-700',
    danger: 'bg-red-600 hover:bg-red-700',
    info: 'bg-slate-900 hover:bg-slate-800',
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (type === 'prompt') {
      closeWithResult(inputValue.trim() || null);
    } else if (type === 'confirm') {
      closeWithResult(true);
    } else {
      closeWithResult(undefined);
    }
  };

  const handleCancel = () => {
    if (type === 'prompt') {
      closeWithResult(null);
    } else if (type === 'confirm') {
      closeWithResult(false);
    } else {
      closeWithResult(undefined);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
      <form
        onSubmit={handleConfirm}
        className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 relative space-y-5"
      >
        <button
          type="button"
          onClick={handleCancel}
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-start space-x-4">
          <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center flex-shrink-0 ${bgMap[variant]}`}>
            {iconMap[variant]}
          </div>
          <div className="space-y-1 pt-0.5 pr-4">
            <h3 className="text-base font-black text-slate-900">{title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{message}</p>
          </div>
        </div>

        {type === 'prompt' && (
          <input
            type="text"
            autoFocus
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={placeholder}
            className="w-full px-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-party-red"
          />
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          {type !== 'alert' && (
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors"
            >
              {cancelText}
            </button>
          )}
          <button
            type="submit"
            className={`px-5 py-2.5 text-white text-xs font-bold rounded-xl shadow-md transition-all ${btnMap[variant]}`}
          >
            {confirmText}
          </button>
        </div>
      </form>
    </div>
  );
};
