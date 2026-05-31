import React, { useEffect, useState } from 'react';
import { SuccessAlert, ErrorAlert, WarningAlert, ConfirmationAlert } from './CustomAlerts';
import { registerAlertHandlers, unregisterAlertHandlers, ShowAlertOptions, ShowConfirmOptions } from './alertService';

type InternalState =
  | { mode: 'single'; opts: ShowAlertOptions; visible: boolean }
  | { mode: 'confirm'; opts: ShowConfirmOptions & { _resolve?: (v: boolean) => void }; visible: boolean }
  | null;

export const AlertProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<InternalState>(null);

  useEffect(() => {
    // register handlers
    registerAlertHandlers({
      showAlert: (opts) => {
        setState({ mode: 'single', opts, visible: true });
      },
      showConfirm: (opts) => {
        setState({ mode: 'confirm', opts: opts as any, visible: true });
      },
    });

    return () => {
      unregisterAlertHandlers();
    };
  }, []);

  const closeSingle = async () => {
    if (state && state.mode === 'single') {
      const onClose = state.opts.onClose;
      setState(null);
      try {
        if (onClose) await onClose();
      } catch (e) {
        // swallow
      }
    }
  };

  const handleConfirmCancel = async () => {
    if (state && state.mode === 'confirm') {
      const onCancel = state.opts.onCancel;
      const resolver = state.opts._resolve;
      setState(null);
      try {
        if (onCancel) await onCancel();
      } catch (e) {
        // swallow
      }
      resolver?.(false);
    }
  };

  const handleConfirmOk = async () => {
    if (state && state.mode === 'confirm') {
      const onConfirm = state.opts.onConfirm;
      const resolver = state.opts._resolve;
      setState(null);
      try {
        if (onConfirm) await onConfirm();
      } catch (e) {
        // swallow
      }
      resolver?.(true);
    }
  };

  return (
    <>
      {children}

      {/* Single alerts: choose variant */}
      {state && state.mode === 'single' && (
        (() => {
          const { opts } = state;
          const visible = state.visible;
          const props = {
            visible,
            title: opts.title,
            message: opts.message || '',
            onClose: closeSingle,
            buttonText: opts.buttonText,
          } as any;

          switch (opts.variant) {
            case 'error':
              return <ErrorAlert {...props} />;
            case 'warning':
              return <WarningAlert {...props} />;
            default:
              return <SuccessAlert {...props} />;
          }
        })()
      )}

      {/* Confirmation */}
      {state && state.mode === 'confirm' && (
        <ConfirmationAlert
          visible={state.visible}
          title={state.opts.title}
          message={state.opts.message || ''}
          onCancel={handleConfirmCancel}
          onConfirm={handleConfirmOk}
          cancelText={state.opts.cancelText}
          confirmText={state.opts.confirmText}
          variant={state.opts.variant}
        />
      )}
    </>
  );
};

export default AlertProvider;
