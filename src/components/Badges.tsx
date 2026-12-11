import React from 'react';
import type { Difficulty, Platform, Priority, ProblemStatus } from '../types/models';
import { Badge, DotLabel, type Tone } from './ui';

const DIFFICULTY_TONE: Record<Difficulty, Tone> = {
  Easy: 'success',
  Medium: 'warning',
  Hard: 'danger',
};

const STATUS_TONE: Record<ProblemStatus, Tone> = {
  'Not Started': 'neutral',
  Attempted: 'accent',
  Solved: 'success',
  'Needs Revision': 'warning',
  Mastered: 'strong',
};

const PRIORITY_TONE: Record<Priority, Tone> = {
  High: 'accent',
  Medium: 'neutral',
  Low: 'neutral',
};

const PLATFORM_SHORT: Record<Platform, string> = {
  LeetCode: 'LC',
  GeeksforGeeks: 'GFG',
  HackerRank: 'HR',
  Other: 'EXT',
};

export const DifficultyBadge: React.FC<{ difficulty: Difficulty }> = ({ difficulty }) => (
  <DotLabel tone={DIFFICULTY_TONE[difficulty]}>{difficulty}</DotLabel>
);

export const StatusBadge: React.FC<{ status: ProblemStatus }> = ({ status }) => (
  <Badge tone={STATUS_TONE[status]} dot={status === 'Needs Revision' || status === 'Solved'}>
    {status}
  </Badge>
);

export const PriorityBadge: React.FC<{ priority: Priority }> = ({ priority }) => (
  <Badge tone={PRIORITY_TONE[priority]}>{priority}</Badge>
);

export const PlatformTag: React.FC<{ platform: Platform }> = ({ platform }) => (
  <Badge tone="neutral" mono title={platform} className="text-[10px]">
    {PLATFORM_SHORT[platform]}
  </Badge>
);
