type ShowAlertOptions = {
  title: string;
  message?: string;
  onClose?: () => void | Promise<void>;
  variant?: 'success' | 'error' | 'warning';
  buttonText?: string;
};

type ShowConfirmOptions = {
  title: string;
  message?: string;
  onConfirm?: () => void | Promise<void>;
  onCancel?: () => void | Promise<void>;
  confirmText?: string;
  cancelText?: string;
  variant?: 'warning' | 'error';
};

type Handlers = {
  showAlert?: (opts: ShowAlertOptions) => void;
  showConfirm?: (opts: ShowConfirmOptions & { _resolve?: (v: boolean) => void }) => void;
};

let handlers: Handlers = {};

export const registerAlertHandlers = (h: Handlers) => {
  handlers = h;
};

export const unregisterAlertHandlers = () => {
  handlers = {};
};

export const showAlert = (opts: ShowAlertOptions) => {
  handlers.showAlert?.(opts);
};

export const showConfirm = (opts: ShowConfirmOptions): Promise<boolean> => {
  return new Promise<boolean>((resolve) => {
    if (!handlers.showConfirm) {
      // if no handler registered, resolve false
      resolve(false);
      return;
    }
    handlers.showConfirm!({ ...opts, _resolve: resolve });
  });
};

export type { ShowAlertOptions, ShowConfirmOptions };
