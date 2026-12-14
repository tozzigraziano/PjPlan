import { describe, expect, it } from 'vitest';
import type { AttachmentsConfig } from '../api/types';
import { attachmentFormData, attachmentOutcome, exceedsLimit, formatBytes, isWebUrl } from './attachments';

const config = (overrides: Partial<AttachmentsConfig> = {}): AttachmentsConfig => ({
  mode: 'link',
  copy_enabled: false,
  max_mb: 25,
  storage_dir: null,
  ...overrides,
});

describe('attachmentOutcome', () => {
  it('always uploads a picked file, whatever the mode', () => {
    expect(attachmentOutcome({ hasFile: true, fileUrl: 'C:\\x.pdf', config: config() })).toEqual({ kind: 'upload' });
    expect(attachmentOutcome({ hasFile: true, fileUrl: '', config: null })).toEqual({ kind: 'upload' });
  });

  it('keeps web URLs and empty values as they are', () => {
    expect(attachmentOutcome({ hasFile: false, fileUrl: ' https://example.com/a.pdf ', config: config({ mode: 'copy', copy_enabled: true }) })).toEqual({ kind: 'web' });
    expect(attachmentOutcome({ hasFile: false, fileUrl: '  ', config: config() })).toEqual({ kind: 'none' });
  });

  it('copies typed local paths only in copy mode with allowed source folders', () => {
    const local = { hasFile: false, fileUrl: '\\\\server\\docs\\a.pdf' };
    expect(attachmentOutcome({ ...local, config: config() })).toEqual({ kind: 'link' });
    expect(attachmentOutcome({ ...local, config: null })).toEqual({ kind: 'link' });
    expect(attachmentOutcome({ ...local, config: config({ mode: 'copy', copy_enabled: true }) })).toEqual({ kind: 'copy' });
    expect(attachmentOutcome({ ...local, config: config({ mode: 'copy', copy_enabled: false }) })).toEqual({ kind: 'link-no-roots' });
  });
});

describe('file helpers', () => {
  it('formats sizes and detects the size limit', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5 MB');
    expect(exceedsLimit({ size: 26 * 1024 * 1024 }, 25)).toBe(true);
    expect(exceedsLimit({ size: 25 * 1024 * 1024 }, 25)).toBe(false);
  });

  it('recognizes web URLs', () => {
    expect(isWebUrl('HTTP://example.com')).toBe(true);
    expect(isWebUrl('file:///C:/a.pdf')).toBe(false);
  });

  it('builds the multipart body: empty file name omitted, project level as an empty task_id', () => {
    const file = new File(['abc'], 'a.txt', { type: 'text/plain' });
    const form = attachmentFormData({ title: ' Doc ', fileName: ' ', notes: '', taskId: null }, file);
    expect(form.get('title')).toBe('Doc');
    expect(form.has('file_name')).toBe(false);
    expect(form.get('notes')).toBe('');
    expect(form.get('task_id')).toBe('');
    expect((form.get('file') as File).name).toBe('a.txt');

    const withTask = attachmentFormData({ title: 'T', fileName: 'x.pdf', notes: 'n', taskId: 7 }, file);
    expect(withTask.get('file_name')).toBe('x.pdf');
    expect(withTask.get('task_id')).toBe('7');
  });
});
