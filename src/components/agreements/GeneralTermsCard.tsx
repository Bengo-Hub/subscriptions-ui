'use client';

import { useState } from 'react';
import { ScrollText } from 'lucide-react';
import { Button } from '@/components/ui/base';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { SectionCard } from '@/components/ui/page-header';
import { useGeneralTerms, useSaveGeneralTerms } from '@/hooks/useAgreements';
import { apiErrorMessage } from '@/hooks/useSubscription';

/** The general terms every company accepts. Publishing a new text asks every company to accept again. */
export function GeneralTermsCard() {
  const { data, isLoading, isError, error } = useGeneralTerms();
  const save = useSaveGeneralTerms();
  // Null until something is typed, so the box follows the text in force.
  const [draft, setDraft] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<'publish' | 'reset' | null>(null);

  const text = draft ?? data?.content ?? '';
  const changed = !!data && text.trim() !== data.content.trim();

  const confirm = () =>
    save.mutate(confirming === 'reset' ? null : text, {
      onSuccess: () => setDraft(null),
      onSettled: () => setConfirming(null),
    });

  return (
    <SectionCard
      title="General terms"
      description={data ? `Version ${data.version} is in force. ${data.custom ? 'This is your own text.' : 'This is the default text.'}` : undefined}
      icon={ScrollText}
      action={
        data?.custom && (
          <Button variant="outline" size="sm" onClick={() => setConfirming('reset')}>Use the default text</Button>
        )
      }
    >
      {isLoading && <div className="h-96 animate-pulse rounded-xl bg-muted" aria-label="Loading the general terms" />}
      {isError && <p className="text-sm text-muted-foreground">{apiErrorMessage(error, 'The general terms could not be loaded.')}</p>}
      {data && (
        <div className="space-y-4">
          <p id="terms-help" className="text-sm text-muted-foreground">
            Start a section with two number signs and a space. Leave an empty line between paragraphs. Prices, plan and contacts
            are not written here: each agreement takes them from the company&apos;s own plan.
          </p>
          <textarea
            aria-label="General terms"
            aria-describedby="terms-help"
            value={text}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck
            className="h-[32rem] w-full resize-y rounded-xl border border-input bg-transparent p-4 text-sm leading-relaxed focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => setConfirming('publish')} disabled={!changed || save.isPending}>Publish a new version</Button>
            {changed && <Button variant="ghost" onClick={() => setDraft(null)}>Discard changes</Button>}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirming}
        variant="warning"
        title={confirming === 'reset' ? 'Go back to the default text?' : 'Publish this version?'}
        description="The new version applies at once and every company is asked to accept its agreement again. Agreements accepted before stay as they are."
        confirmLabel={confirming === 'reset' ? 'Use the default text' : 'Publish'}
        pending={save.isPending}
        onCancel={() => setConfirming(null)}
        onConfirm={confirm}
      />
    </SectionCard>
  );
}
