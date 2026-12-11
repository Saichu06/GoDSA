import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ALL_TOPICS, SUPPORTED_TIMEFRAMES } from '../data/bankLoader';
import {
  Button,
  Chip,
  Dialog,
  Field,
  Input,
  Notice,
  Select,
  useToast,
} from './ui';
import type {
  CompanyTimeframe,
  Difficulty,
  Platform,
  Priority,
  Problem,
  ProblemCompanySummary,
} from '../types/models';

interface EditModalProps {
  problem: Problem;
  onClose: () => void;
}

export const EditProblemModal: React.FC<EditModalProps> = ({ problem, onClose }) => {
  const { editProblemMetadata, allPatterns, addCustomPattern } = useApp();
  const { toast } = useToast();
  const [title, setTitle] = useState(problem.title);
  const [url, setUrl] = useState(problem.url);
  const [platform, setPlatform] = useState<Platform>(problem.platform);
  const [platformId, setPlatformId] = useState(problem.platformId ?? '');
  const [topic, setTopic] = useState(problem.topic);
  const [patternIds, setPatternIds] = useState<string[]>(problem.patternIds);
  const [difficulty, setDifficulty] = useState<Difficulty>(problem.difficulty);
  const [priority, setPriority] = useState<Priority>(problem.priority);
  const [remarks, setRemarks] = useState(problem.remarks ?? '');
  const [newPattern, setNewPattern] = useState('');

  const handleAddPattern = async () => {
    const trimmed = newPattern.trim();
    if (!trimmed) return;
    await addCustomPattern(trimmed);
    if (!patternIds.includes(trimmed)) {
      setPatternIds([...patternIds, trimmed]);
    }
    setNewPattern('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !url.trim()) return;
    await editProblemMetadata(problem.id, {
      title: title.trim(),
      url: url.trim(),
      platform,
      platformId: platformId.trim() || null,
      topic,
      topicIds: [topic],
      patternIds: patternIds.length ? patternIds : [topic],
      difficulty,
      priority,
      remarks: remarks.trim(),
    });
    toast({ tone: 'success', title: 'Problem updated', description: title.trim() });
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      onSubmit={handleSubmit}
      title={`Edit Problem #${problem.order}`}
      description="Changes are saved locally without affecting your progress or attempt history."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Save Changes
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <Field label="Problem Title" required>
          <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>

        <Field label="External Problem URL" required>
          <Input
            required
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="font-mono text-xs"
          />
        </Field>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label="Platform">
            <Select value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
              <option value="LeetCode">LeetCode</option>
              <option value="GeeksforGeeks">GeeksforGeeks</option>
              <option value="HackerRank">HackerRank</option>
              <option value="Other">Other</option>
            </Select>
          </Field>
          <Field label="Platform ID">
            <Input
              value={platformId}
              onChange={(e) => setPlatformId(e.target.value)}
              placeholder="e.g. 1"
              className="font-mono"
            />
          </Field>
          <Field label="Difficulty">
            <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </Select>
          </Field>
        </div>

        <Field label="Topic">
          <Select value={topic} onChange={(e) => setTopic(e.target.value)}>
            {ALL_TOPICS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Patterns (multi-select)">
          <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-2.5 rounded-md border border-line bg-surface-2/50">
            {allPatterns.map((pat) => {
              const active = patternIds.includes(pat);
              return (
                <Chip
                  key={pat}
                  selected={active}
                  onClick={() =>
                    setPatternIds(
                      active ? patternIds.filter((x) => x !== pat) : [...patternIds, pat]
                    )
                  }
                >
                  {pat}
                </Chip>
              );
            })}
          </div>
          <div className="mt-2 flex gap-2">
            <Input
              fieldSize="sm"
              value={newPattern}
              onChange={(e) => setNewPattern(e.target.value)}
              placeholder="Add custom pattern tag..."
            />
            <Button variant="secondary" size="sm" onClick={handleAddPattern}>
              Add
            </Button>
          </div>
        </Field>

        <Field label="Remarks">
          <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
};

interface ReplaceModalProps {
  initialTargetId?: string;
  onClose: () => void;
}

export const ReplaceProblemModal: React.FC<ReplaceModalProps> = ({
  initialTargetId,
  onClose,
}) => {
  const { problems, replaceCuratedProblem, allPatterns } = useApp();
  const { toast } = useToast();
  const [targetId, setTargetId] = useState(
    initialTargetId ?? problems[problems.length - 1]?.id ?? ''
  );
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [platform, setPlatform] = useState<Platform>('LeetCode');
  const [platformId, setPlatformId] = useState('');
  const [topic, setTopic] = useState('Arrays');
  const [patternIds, setPatternIds] = useState<string[]>(['Hash Map & Frequency']);
  const [difficulty, setDifficulty] = useState<Difficulty>('Medium');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [remarks, setRemarks] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetId || !title.trim() || !url.trim()) return;
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const id = `custom-${slug}-${Date.now().toString(36)}`;
    await replaceCuratedProblem(targetId, {
      id,
      title: title.trim(),
      platform,
      platformId: platformId.trim() || null,
      slug,
      url: url.trim(),
      topic,
      topicIds: [topic],
      patternIds: patternIds.length ? patternIds : [topic],
      difficulty,
      priority,
      sourceIds: ['user-custom'],
      sourceUpdatedAt: new Date().toISOString().slice(0, 10),
      sourceMeta: { 'user-custom': { addedBy: 'user' } },
      remarks: remarks.trim(),
      isCurated: true,
      isCustomReplacement: true,
    });
    toast({ tone: 'success', title: 'Problem slot replaced', description: title.trim() });
    onClose();
  };

  return (
    <Dialog
      open
      onClose={onClose}
      onSubmit={handleSubmit}
      title="Add / Replace Problem (200-Problem Cap)"
      description="Maintains the strict 200-question limit by replacing a selected slot."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Replace Problem
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <Field label="Slot to Replace" required>
          <Select value={targetId} onChange={(e) => setTargetId(e.target.value)}>
            {problems.map((p) => (
              <option key={p.id} value={p.id}>
                #{p.order} — {p.title} ({p.topic} · {p.difficulty})
              </option>
            ))}
          </Select>
        </Field>

        <Field label="New Problem Title" required>
          <Input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Subarray Sums Divisible by K"
          />
        </Field>

        <Field label="External Problem URL" required>
          <Input
            required
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://leetcode.com/problems/..."
            className="font-mono text-xs"
          />
        </Field>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label="Platform">
            <Select value={platform} onChange={(e) => setPlatform(e.target.value as Platform)}>
              <option value="LeetCode">LeetCode</option>
              <option value="GeeksforGeeks">GeeksforGeeks</option>
              <option value="HackerRank">HackerRank</option>
              <option value="Other">Other</option>
            </Select>
          </Field>
          <Field label="Platform ID">
            <Input
              value={platformId}
              onChange={(e) => setPlatformId(e.target.value)}
              placeholder="Optional"
              className="font-mono"
            />
          </Field>
          <Field label="Difficulty">
            <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)}>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </Select>
          </Field>
        </div>

        <Field label="Topic">
          <Select value={topic} onChange={(e) => setTopic(e.target.value)}>
            {ALL_TOPICS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Patterns">
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2.5 rounded-md border border-line bg-surface-2/50">
            {allPatterns.map((pat) => {
              const active = patternIds.includes(pat);
              return (
                <Chip
                  key={pat}
                  selected={active}
                  onClick={() =>
                    setPatternIds(
                      active ? patternIds.filter((x) => x !== pat) : [...patternIds, pat]
                    )
                  }
                >
                  {pat}
                </Chip>
              );
            })}
          </div>
        </Field>

        <Field label="Remarks">
          <Input value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
};

export const CompanyImportModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { problems, importCompanyDataset } = useApp();
  const [companyName, setCompanyName] = useState('');
  const [timeframe, setTimeframe] = useState<CompanyTimeframe>('30d');
  const [dataType, setDataType] = useState<'dataset_frequency' | 'verified_interview'>(
    'dataset_frequency'
  );
  const [sourceLabel, setSourceLabel] = useState('Custom CSV Import');
  const [statusMsg, setStatusMsg] = useState<{ tone: 'info' | 'warning' | 'success'; text: string } | null>(null);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!companyName.trim()) {
      setStatusMsg({ tone: 'warning', text: 'Enter a company name before uploading.' });
      return;
    }

    const text = await file.text();
    const slugMap = new Map(problems.map((p) => [p.slug.toLowerCase(), p.id]));
    const titleMap = new Map(
      problems.map((p) => [p.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), p.id])
    );

    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) {
      setStatusMsg({ tone: 'warning', text: 'CSV file appears empty.' });
      return;
    }

    const header = lines[0].toLowerCase().split(',').map((h) => h.trim());
    const linkIdx = header.findIndex((h) => h.includes('link') || h.includes('url'));
    const titleIdx = header.findIndex((h) => h.includes('title') || h.includes('name'));
    const freqIdx = header.findIndex((h) => h.includes('freq'));

    const matched: Record<string, ProblemCompanySummary[]> = {};
    let matchCount = 0;

    for (let i = 1; i < lines.length; i++) {
      const cols =
        lines[i].match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)|(?<=,)(?=,)/g) ?? lines[i].split(',');
      const clean = (idx: number) =>
        idx >= 0 && idx < cols.length ? cols[idx].replace(/^"|"$/g, '').trim() : '';

      const link = clean(linkIdx);
      const title = clean(titleIdx);
      const freqRaw = clean(freqIdx);
      const freqNum = freqRaw ? Number.parseFloat(freqRaw) : Number.NaN;

      let pid: string | undefined;
      const slugMatch = link.match(/leetcode\.com\/problems\/([a-z0-9-]+)/i);
      if (slugMatch) {
        pid = slugMap.get(slugMatch[1].toLowerCase());
      }
      if (!pid && title) {
        pid = titleMap.get(title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
      }
      if (!pid) continue;

      matchCount++;
      const entry: ProblemCompanySummary = {
        company: companyName.trim(),
        frequencies:
          !Number.isNaN(freqNum) && dataType === 'dataset_frequency'
            ? { [timeframe]: Number(freqNum.toFixed(1)) }
            : {},
        isReportedTag: false,
        isVerifiedInterview: dataType === 'verified_interview',
        source: sourceLabel.trim() || file.name,
        updatedAt: new Date().toISOString().slice(0, 10),
        reference: file.name,
      };
      matched[pid] = [entry];
    }

    if (matchCount === 0) {
      setStatusMsg({
        tone: 'warning',
        text: 'No rows matched any of the 200 curated problems. Ensure CSV contains Title or Link columns.',
      });
      return;
    }

    await importCompanyDataset(matched);
    setStatusMsg({
      tone: 'success',
      text: `Enriched ${matchCount} curated problems with ${companyName.trim()} data without altering personal progress.`,
    });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title="Import / Update Company Dataset"
      description="Enriches the existing 200 problems without overwriting personal progress."
      footer={
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="space-y-3.5">
        <Field label="Company Name" required>
          <Input
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="e.g. Google, Atlassian, Goldman Sachs"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Timeframe">
            <Select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as CompanyTimeframe)}
            >
              {SUPPORTED_TIMEFRAMES.map((tf) => (
                <option key={tf.id} value={tf.id}>
                  {tf.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Provenance Type">
            <Select
              value={dataType}
              onChange={(e) =>
                setDataType(e.target.value as 'dataset_frequency' | 'verified_interview')
              }
            >
              <option value="dataset_frequency">Dataset Frequency</option>
              <option value="verified_interview">Verified Interview History</option>
            </Select>
          </Field>
        </div>
        <Field label="Source Label">
          <Input value={sourceLabel} onChange={(e) => setSourceLabel(e.target.value)} />
        </Field>
        <label className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-line-strong bg-surface-2/60 px-4 py-6 cursor-pointer hover:bg-hover transition-colors">
          <Upload className="h-5 w-5 text-accent" />
          <span className="text-xs font-medium text-fg">
            Select company CSV file (liquidslr format)
          </span>
          <input type="file" accept=".csv,text/csv" onChange={handleFile} className="hidden" />
        </label>
        {statusMsg && <Notice tone={statusMsg.tone}>{statusMsg.text}</Notice>}
      </div>
    </Dialog>
  );
};
