// Shared "Report" action. Kept as a plain function (not a component) so any
// screen can wire a Report button to it with one call; the picker itself is
// ReportSheetHost, mounted once at the app root.
import { Alert } from 'react-native';
import { reportApi, ReportContentType, ReportReason } from './api';

export const REASON_LABELS: [ReportReason, string][] = [
  ['spam', 'Spam'],
  ['harassment', 'Pelecehan'],
  ['inappropriate', 'Konten tidak pantas'],
  ['other', 'Lainnya'],
];

export type ReportRequest = { onPick: (reason: ReportReason) => void };

let listener: ((request: ReportRequest) => void) | null = null;

export function setReportListener(next: typeof listener) {
  listener = next;
}

export function promptReport(token: string, contentType: ReportContentType, contentId: number) {
  listener?.({ onPick: (reason) => submit(token, contentType, contentId, reason) });
}

async function submit(token: string, contentType: ReportContentType, contentId: number, reason: ReportReason) {
  try {
    await reportApi.submit(token, contentType, contentId, reason);
    Alert.alert('Terima kasih', 'Laporan Anda telah dikirim ke Pengurus IA Lima.');
  } catch (e: any) {
    Alert.alert('Gagal mengirim laporan', e.message || 'Silakan coba lagi.');
  }
}
