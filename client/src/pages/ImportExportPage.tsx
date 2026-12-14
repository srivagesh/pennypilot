import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  XCircle
} from 'lucide-react';
import React, { useState } from 'react';
import { getErrorMessage } from '../api/client';
import { importExportApi } from '../api/endpoints';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  inputClassName
} from '../components/common/UiPrimitives';
import { useToastStore } from '../store/toastStore';
import { CsvPreviewResponse } from '../types';
import { MONTH_NAMES } from '../utils/format';

const SAMPLE_CSV = [
  'date,type,title,category,amount,paymentMethod,description',
  '2026-12-10,expense,Fresh Organic Groceries,Food,1450.50,upi,Weekly basket',
  '2026-12-11,expense,Airport Cab Ride,Transport,680.00,card,Terminal 2 pickup',
  '2026-12-12,income,Weekend Design Sprint,Freelance,15000.00,bank_transfer,Client invoice #42'
].join('\n');

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function ImportExportPage() {
  const pushToast = useToastStore((s) => s.push);
  const now = new Date();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CsvPreviewResponse | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [committing, setCommitting] = useState(false);

  const [exportMonth, setExportMonth] = useState(now.getUTCMonth() + 1);
  const [exportYear, setExportYear] = useState(now.getUTCFullYear());

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8' });
    triggerBlobDownload(blob, 'pennypilot-sample-import.csv');
  };

  const handlePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    setUploading(true);
    try {
      const res = await importExportApi.previewCsv(selectedFile);
      setPreview(res);
      pushToast({
        title: 'CSV validated',
        description: `${res.validCount} valid, ${res.duplicateCount} duplicate, ${res.invalidCount} invalid row(s).`,
        variant: 'info'
      });
    } catch (err) {
      pushToast({
        title: 'CSV preview failed',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setUploading(false);
    }
  };

  const handleCommit = async () => {
    if (!preview) return;
    const candidateRows = preview.rows
      .filter((r) =>
        skipDuplicates ? r.status === 'valid' : r.status !== 'invalid'
      )
      .map((r) => r.normalized!)
      .filter(Boolean);

    if (candidateRows.length === 0) {
      pushToast({
        title: 'No valid rows to import',
        variant: 'warning'
      });
      return;
    }

    setCommitting(true);
    try {
      const res = await importExportApi.commitCsv(candidateRows, skipDuplicates);
      pushToast({
        title: `Imported ${res.importedCount} transaction(s)`,
        description:
          res.skippedDuplicates > 0
            ? `${res.skippedDuplicates} duplicate(s) skipped.`
            : undefined,
        variant: 'success'
      });
      setPreview(null);
      setSelectedFile(null);
    } catch (err) {
      pushToast({
        title: 'Import commit failed',
        description: getErrorMessage(err),
        variant: 'error'
      });
    } finally {
      setCommitting(false);
    }
  };

  const handleExportTransactions = async () => {
    try {
      const blob = await importExportApi.downloadTransactionsCsv();
      triggerBlobDownload(blob, 'pennypilot-transactions.csv');
      pushToast({ title: 'Transactions CSV downloaded', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Export failed',
        description: getErrorMessage(err),
        variant: 'error'
      });
    }
  };

  const handleExportReport = async () => {
    try {
      const blob = await importExportApi.downloadReportCsv(exportMonth, exportYear);
      triggerBlobDownload(
        blob,
        `pennypilot-report-${exportYear}-${String(exportMonth).padStart(2, '0')}.csv`
      );
      pushToast({ title: 'Financial report CSV downloaded', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Report export failed',
        description: getErrorMessage(err),
        variant: 'error'
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Import & Export"
        subtitle="Validate CSV transaction batches with automatic duplicate detection, and export clean financial reports."
        actions={
          <Button variant="secondary" onClick={handleDownloadSample}>
            <Download className="h-4 w-4" /> Sample CSV Template
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <Upload className="h-5 w-5 text-brand-600" />
            <h2 className="text-base font-bold">Import Transactions via CSV</h2>
          </div>

          <p className="mb-4 text-xs text-slate-500">
            Required columns: <code>date</code>, <code>type</code> (income/expense),{' '}
            <code>title</code>, <code>category</code>, <code>amount</code>,{' '}
            <code>paymentMethod</code> (upi/card/cash/bank_transfer). Max 500 rows / 2 MB.
          </p>

          <form onSubmit={handlePreview} className="space-y-4">
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                setSelectedFile(e.target.files?.[0] || null);
                setPreview(null);
              }}
              className="block w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-brand-600 file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-brand-700 dark:border-slate-700 dark:bg-slatebg-850 dark:text-slate-300"
            />
            <Button type="submit" disabled={!selectedFile} loading={uploading}>
              <FileSpreadsheet className="h-4 w-4" /> Validate &amp; Preview CSV
            </Button>
          </form>
        </Card>

        <Card className="space-y-5 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Download className="h-5 w-5 text-brand-600" />
            <h2 className="text-base font-bold">Export Your Data</h2>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <p className="text-sm font-bold">Full Ledger Export</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Download all your income &amp; expense transactions as CSV (with spreadsheet
              formula-injection sanitization).
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={handleExportTransactions}
            >
              <Download className="h-3.5 w-3.5" /> Export Transactions CSV
            </Button>
          </div>

          <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <p className="text-sm font-bold">Monthly Financial Report</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Includes monthly totals, category breakdown, and budget utilization.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <select
                value={exportMonth}
                onChange={(e) => setExportMonth(Number(e.target.value))}
                className={`${inputClassName} w-32`}
              >
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={exportYear}
                onChange={(e) => setExportYear(Number(e.target.value))}
                className={`${inputClassName} w-24`}
              >
                {[now.getUTCFullYear() - 1, now.getUTCFullYear(), now.getUTCFullYear() + 1].map(
                  (y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  )
                )}
              </select>
              <Button size="sm" onClick={handleExportReport}>
                <Download className="h-3.5 w-3.5" /> Export Report
              </Button>
            </div>
          </div>
        </Card>
      </div>

      {preview && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold">CSV Validation Preview</h3>
              <Badge variant="success">{preview.validCount} Valid</Badge>
              <Badge variant="warning">{preview.duplicateCount} Duplicates</Badge>
              <Badge variant="danger">{preview.invalidCount} Invalid</Badge>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => setSkipDuplicates(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600"
                />
                Skip detected duplicates
              </label>
              <Button onClick={handleCommit} loading={committing}>
                <CheckCircle2 className="h-4 w-4" /> Import Valid Rows
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500 dark:border-slate-800 dark:bg-slatebg-850">
                <tr>
                  <th className="px-3 py-2.5">Row</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Title</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Amount (INR)</th>
                  <th className="px-3 py-2.5">Notes / Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {preview.rows.map((r) => (
                  <tr key={r.rowNumber}>
                    <td className="px-3 py-2 font-mono">{r.rowNumber}</td>
                    <td className="px-3 py-2">
                      <Badge
                        variant={
                          r.status === 'valid'
                            ? 'success'
                            : r.status === 'duplicate'
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        {r.status}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">{r.normalized?.date || '—'}</td>
                    <td className="px-3 py-2 font-semibold">
                      {r.normalized?.title || '—'}
                    </td>
                    <td className="px-3 py-2">{r.normalized?.categoryName || '—'}</td>
                    <td className="px-3 py-2 tabular-nums">
                      {r.normalized ? `₹${r.normalized.amount}` : '—'}
                    </td>
                    <td className="px-3 py-2 text-rose-600 dark:text-rose-400">
                      {r.errors.length > 0 ? (
                        <span className="inline-flex items-center gap-1">
                          <XCircle className="h-3.5 w-3.5" /> {r.errors.join('; ')}
                        </span>
                      ) : r.duplicateReason ? (
                        <span className="text-amber-600 dark:text-amber-400">
                          {r.duplicateReason}
                        </span>
                      ) : (
                        <span className="text-emerald-600">Ready</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
