import { useState } from 'react';
import { useI18n } from '../i18n';
import { useConfirmStore } from '../lib/confirm';
import { Modal } from './Modal';

export function ConfirmHost() {
  const request = useConfirmStore((state) => state.request);
  const { t } = useI18n();
  const [value, setValue] = useState('');
  if (!request) return null;

  const close = (confirmed: boolean) => {
    request.resolve({ confirmed, value: value.trim() });
    setValue('');
    useConfirmStore.setState({ request: null });
  };

  return (
    <Modal
      title={request.title}
      size="sm"
      onClose={() => close(false)}
      footer={
        <>
          <button type="button" className="btn" onClick={() => close(false)}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className={request.danger ? 'btn btn-danger' : 'btn btn-primary'}
            onClick={() => close(true)}
            data-autofocus={request.inputLabel ? undefined : true}
          >
            {request.confirmLabel ?? t('common.confirm')}
          </button>
        </>
      }
    >
      <p>{request.message}</p>
      {request.inputLabel && (
        <label className="field">
          <span className="field-label">{request.inputLabel}</span>
          <textarea value={value} onChange={(event) => setValue(event.target.value)} rows={3} data-autofocus />
        </label>
      )}
    </Modal>
  );
}
