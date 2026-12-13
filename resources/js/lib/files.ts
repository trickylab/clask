import { xsrfToken } from './api';
import type { Attachment } from '../types';

export const MAX_BYTES = 10 * 1024 * 1024;
export const MAX_FILES = 10;

export function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;

    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Why a file cannot be added, or null. The server checks again; this only saves a pointless upload.
export function refuse(file: { name: string; size: number }, already: number): string | null {
    if (already >= MAX_FILES) return `At most ${MAX_FILES} files per message.`;
    if (file.size === 0) return `${file.name} is empty.`;
    if (file.size > MAX_BYTES) return `${file.name} is larger than ${formatSize(MAX_BYTES)}.`;

    return null;
}

export function upload(url: string, file: File, onProgress: (percent: number) => void): Promise<Attachment> {
    return new Promise((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open('POST', url);
        request.setRequestHeader('Accept', 'application/json');
        request.setRequestHeader('X-XSRF-TOKEN', xsrfToken());
        request.upload.onprogress = (event) => {
            if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
        };
        request.onerror = () => reject(new Error('Upload failed. Check your connection.'));
        request.onload = () => {
            let detail: { message?: string } | null = null;
            try {
                detail = JSON.parse(request.responseText);
            } catch {
                // Not JSON: a proxy error page, say.
            }
            if (request.status >= 200 && request.status < 300 && detail)
                return resolve(detail as unknown as Attachment);
            reject(new Error(request.status === 413 ? 'File is too large.' : (detail?.message ?? 'Upload failed.')));
        };

        const form = new FormData();
        form.append('file', file);
        request.send(form);
    });
}
