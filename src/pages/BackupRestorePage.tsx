import React, { useState } from 'react';
import {
  Database,
  Download,
  ExternalLink,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  BACKUP_SCHEMA_VERSION,
  createBackupPayload,
  validateBackupJson,
  type BackupValidationResult,
} from '../utils/backup';
import { BANK_GENERATED_AT, BANK_LIMIT, BANK_SOURCES } from '../data/bankLoader';
import { toLocalDateKey } from '../utils/time';
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  Input,
  Notice,
  PageHeader,
  useToast,
} from '../components/ui';

export const BackupRestorePage: React.FC = () => {
  const {
    progress,
    attempts,
    revisions,
    dailyActivity,
    routine,
    flexibleFocus,
    preferences,
    bankOverrides,
    applyBackupMerge,
    applyBackupReplace,
  } = useApp();
  const { toast } = useToast();

  const [validation, setValidation] = useState<BackupValidationResult | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [confirmReplaceChecked, setConfirmReplaceChecked] = useState(false);
  const [confirmReplaceText, setConfirmReplaceText] = useState('');

  const currentPayload = createBackupPayload({
    progress,
    attempts,
    revisions,
    dailyActivity,
    routine,
    flexibleFocus,
    preferences,
    bankOverrides,
  });

  const handleExportJson = () => {
    const json = JSON.stringify(currentPayload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GoDSA_Backup_v${BACKUP_SCHEMA_VERSION}_${toLocalDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      tone: 'success',
      title: 'JSON backup exported',
      description: `${currentPayload.counts.progress} progress, ${currentPayload.counts.attempts} attempts, ${currentPayload.counts.revisions} revisions`,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    setConfirmReplaceChecked(false);
    setConfirmReplaceText('');
    const text = await file.text();
    const res = validateBackupJson(text, {
      progress,
      attempts,
      revisions,
      dailyActivity,
    });
    setValidation(res);
  };

  const handleMerge = async () => {
    if (!validation?.valid || !validation.payload) return;
    const netAttempts = validation.preview?.netNew.attempts ?? 0;
    const netProgress = validation.preview?.netNew.progress ?? 0;
    const fname = selectedFileName;
    await applyBackupMerge(validation.payload);
    setValidation(null);
    setSelectedFileName('');
    toast({
      tone: 'success',
      title: `Merged "${fname}"`,
      description: `${netAttempts} new attempts, ${netProgress} new problem statuses`,
    });
  };

  const handleReplace = async () => {
    if (!validation?.valid || !validation.payload) return;
    if (!confirmReplaceChecked || confirmReplaceText.trim().toUpperCase() !== 'REPLACE') return;
    const fname = selectedFileName;
    const exportedDate = validation.payload.exportedAt.slice(0, 10);
    await applyBackupReplace(validation.payload);
    setValidation(null);
    setSelectedFileName('');
    setConfirmReplaceChecked(false);
    setConfirmReplaceText('');
    toast({
      tone: 'success',
      title: `Restored "${fname}"`,
      description: `Replaced local progress with backup from ${exportedDate}`,
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        description="All personal data is stored locally in IndexedDB. Export a versioned JSON backup to move progress across browsers or devices."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* Export Progress */}
        <Card>
          <CardHeader
            icon={Download}
            title="Export Full JSON Backup"
            description={`Schema v${BACKUP_SCHEMA_VERSION} · Complete restorable dataset`}
            actions={<Badge tone="neutral" mono>IndexedDB</Badge>}
          />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                ['Problem Progress', currentPayload.counts.progress],
                ['Practice Attempts', currentPayload.counts.attempts],
                ['Revision Records', currentPayload.counts.revisions],
                ['Daily Activity Days', currentPayload.counts.dailyActivity],
                ['Edited Problems', currentPayload.counts.editedProblems],
                ['Replaced Slots', currentPayload.counts.replacedProblems],
              ].map(([label, val]) => (
                <div
                  key={String(label)}
                  className="rounded-md border border-line bg-surface-2 px-3 py-2.5"
                >
                  <div className="text-[11px] text-fg-subtle">{label}</div>
                  <div className="mt-0.5 font-mono text-base font-semibold text-fg tnum">
                    {val}
                  </div>
                </div>
              ))}
            </div>

            <Button
              variant="primary"
              icon={Download}
              onClick={handleExportJson}
              className="w-full h-9"
            >
              Download Versioned JSON Backup
            </Button>
          </CardBody>
        </Card>

        {/* Import Progress */}
        <Card>
          <CardHeader
            icon={Upload}
            title="Import / Restore Progress"
            description="Validates format, schema version, record IDs, and duplicates before applying."
          />
          <CardBody className="space-y-4">
            <label className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong bg-surface-2/60 px-4 py-7 cursor-pointer hover:bg-hover transition-colors">
              <Database className="h-5 w-5 text-accent" />
              <span className="text-xs font-medium text-fg">
                {selectedFileName
                  ? `Selected: ${selectedFileName}`
                  : 'Choose GoDSA JSON backup file'}
              </span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {validation && !validation.valid && (
              <Notice tone="danger" title="Backup Validation Failed">
                <ul className="list-disc pl-4 space-y-0.5">
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </Notice>
            )}

            {validation?.valid && validation.preview && (
              <div className="rounded-md border border-accent-line bg-accent-soft/50 p-3.5 text-xs space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-accent-fg flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4" />
                    Validated Backup Preview
                  </span>
                  <span className="font-mono text-[11px] text-fg-muted tnum">
                    v{validation.preview.schemaVersion} · {validation.preview.exportedAt.slice(0, 10)}
                  </span>
                </div>

                <div className="rounded border border-line bg-surface overflow-hidden">
                  <table className="gd-table text-[11px]">
                    <thead>
                      <tr>
                        <th>Record Type</th>
                        <th className="gd-num">In File</th>
                        <th className="gd-num">Duplicates</th>
                        <th className="gd-num">Net New</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Problem Progress</td>
                        <td className="gd-num">{validation.preview.incomingCounts.progress}</td>
                        <td className="gd-num">{validation.preview.duplicates.progress}</td>
                        <td className="gd-num font-semibold text-success">
                          +{validation.preview.netNew.progress}
                        </td>
                      </tr>
                      <tr>
                        <td>Attempts</td>
                        <td className="gd-num">{validation.preview.incomingCounts.attempts}</td>
                        <td className="gd-num">{validation.preview.duplicates.attempts}</td>
                        <td className="gd-num font-semibold text-success">
                          +{validation.preview.netNew.attempts}
                        </td>
                      </tr>
                      <tr>
                        <td>Revisions</td>
                        <td className="gd-num">{validation.preview.incomingCounts.revisions}</td>
                        <td className="gd-num">{validation.preview.duplicates.revisions}</td>
                        <td className="gd-num font-semibold text-success">
                          +{validation.preview.netNew.revisions}
                        </td>
                      </tr>
                      <tr>
                        <td>Daily Activity</td>
                        <td className="gd-num">{validation.preview.incomingCounts.dailyActivity}</td>
                        <td className="gd-num">{validation.preview.duplicates.dailyActivity}</td>
                        <td className="gd-num font-semibold text-success">
                          +{validation.preview.netNew.dailyActivity}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="space-y-2.5 pt-1">
                  <Button variant="primary" onClick={handleMerge} className="w-full">
                    Merge With Existing Data (Recommended — No Duplicates)
                  </Button>

                  <div className="rounded-md border border-danger-line bg-surface p-3 space-y-2.5">
                    <Checkbox
                      checked={confirmReplaceChecked}
                      onChange={(e) => setConfirmReplaceChecked(e.target.checked)}
                      label={
                        <span className="text-xs text-danger">
                          I understand replacing will permanently overwrite all current local browser progress.
                        </span>
                      }
                    />
                    <div className="flex gap-2">
                      <Input
                        fieldSize="sm"
                        value={confirmReplaceText}
                        onChange={(e) => setConfirmReplaceText(e.target.value)}
                        placeholder='Type "REPLACE" to unlock'
                        className="font-mono"
                      />
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={
                          !confirmReplaceChecked ||
                          confirmReplaceText.trim().toUpperCase() !== 'REPLACE'
                        }
                        onClick={handleReplace}
                      >
                        Replace All
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Reference Question Bank Sources & Provenance */}
      <Card className="overflow-hidden">
        <CardHeader
          title={`Curated Question Bank Provenance (${BANK_LIMIT} Unique Problems)`}
          actions={
            <span className="text-xs font-mono text-fg-subtle tnum">
              Bank built: {BANK_GENERATED_AT}
            </span>
          }
        />
        <div className="overflow-x-auto">
          <table className="gd-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>Dataset Date</th>
                <th className="gd-num">Raw Items</th>
                <th>Notes &amp; Integrity Details</th>
              </tr>
            </thead>
            <tbody>
              {BANK_SOURCES.map((src) => (
                <tr key={src.id} className="gd-row">
                  <td className="font-medium">
                    {src.url.startsWith('http') ? (
                      <a
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="gd-link inline-flex items-center gap-1"
                      >
                        {src.name}
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="text-fg">{src.name}</span>
                    )}
                  </td>
                  <td className="font-mono text-xs text-fg-muted whitespace-nowrap">
                    {src.updatedAt}
                  </td>
                  <td className="gd-num text-fg-muted">{src.rawCount}</td>
                  <td className="text-xs text-fg-muted">{src.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
