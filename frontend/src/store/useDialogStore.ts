import { create } from 'zustand';

export type DialogType = 'alert' | 'confirm' | 'prompt';
export type DialogVariant = 'info' | 'success' | 'warning' | 'danger';

interface DialogState {
  isOpen: boolean;
  type: DialogType;
  variant: DialogVariant;
  title: string;
  message: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
  inputValue: string;
  resolveFn: ((value: any) => void) | null;

  showAlert: (title: string, message: string, variant?: DialogVariant) => Promise<void>;
  showConfirm: (title: string, message: string, variant?: DialogVariant, confirmText?: string) => Promise<boolean>;
  showPrompt: (title: string, message: string, placeholder?: string) => Promise<string | null>;
  setInputValue: (val: string) => void;
  closeWithResult: (result: any) => void;
}

export const useDialogStore = create<DialogState>((set, get) => ({
  isOpen: false,
  type: 'alert',
  variant: 'info',
  title: '',
  message: '',
  placeholder: '',
  confirmText: 'Xác nhận',
  cancelText: 'Hủy bỏ',
  inputValue: '',
  resolveFn: null,

  showAlert: (title, message, variant = 'info') =>
    new Promise((resolve) => {
      set({
        isOpen: true,
        type: 'alert',
        variant,
        title,
        message,
        confirmText: 'Đã hiểu',
        inputValue: '',
        resolveFn: () => resolve(),
      });
    }),

  showConfirm: (title, message, variant = 'warning', confirmText = 'Xác nhận') =>
    new Promise((resolve) => {
      set({
        isOpen: true,
        type: 'confirm',
        variant,
        title,
        message,
        confirmText,
        cancelText: 'Hủy bỏ',
        inputValue: '',
        resolveFn: (val: boolean) => resolve(val),
      });
    }),

  showPrompt: (title, message, placeholder = 'Nhập nội dung...') =>
    new Promise((resolve) => {
      set({
        isOpen: true,
        type: 'prompt',
        variant: 'info',
        title,
        message,
        placeholder,
        confirmText: 'Lưu thay đổi',
        cancelText: 'Hủy bỏ',
        inputValue: '',
        resolveFn: (val: string | null) => resolve(val),
      });
    }),

  setInputValue: (val) => set({ inputValue: val }),

  closeWithResult: (result) => {
    const fn = get().resolveFn;
    set({ isOpen: false, resolveFn: null, inputValue: '' });
    if (fn) fn(result);
  },
}));
