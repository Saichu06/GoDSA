import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { getQuoteForLocalDate } from '../data/quotes';
import { toLocalDateKey } from '../utils/time';
import { Button } from './ui';

const DISMISS_SESSION_KEY = 'godsa_quote_dismissed_session';

export const QuoteOfTheDay: React.FC = () => {
  const [dateKey, setDateKey] = useState<string>(() => toLocalDateKey());
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISS_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Automatically roll over if the user keeps the tab open past local midnight
  useEffect(() => {
    const id = window.setInterval(() => {
      const current = toLocalDateKey();
      if (current !== dateKey) {
        setDateKey(current);
      }
    }, 60_000);
    return () => window.clearInterval(id);
  }, [dateKey]);

  if (dismissed) return null;

  const quote = getQuoteForLocalDate(dateKey);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <aside
      aria-label="Quote of the day"
      className="mb-5 flex items-center justify-between gap-4 rounded-lg border border-line bg-surface px-4 py-2.5 shadow-xs"
    >
      <div className="min-w-0 flex items-baseline gap-2.5 border-l-2 border-accent pl-3">
        <p className="font-serif italic text-[14.5px] leading-snug text-fg">
          &ldquo;{quote.text}&rdquo;
        </p>
        <span className="hidden sm:inline shrink-0 text-xs text-fg-subtle">
          &mdash; <span className="font-medium text-fg-muted">{quote.author}</span>
          {quote.source ? <span>, {quote.source}</span> : null}
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className="sm:hidden text-[11px] text-fg-subtle truncate max-w-[120px]">
          &mdash; {quote.author}
        </span>
        <Button
          variant="ghost"
          size="xs"
          iconOnly
          icon={X}
          onClick={handleDismiss}
          title="Dismiss for this session"
          aria-label="Dismiss Quote of the Day for this session"
        />
      </div>
    </aside>
  );
};
