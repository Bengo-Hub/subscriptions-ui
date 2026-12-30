'use client';

import { useId } from 'react';
import { Input } from '@/components/ui/base';
import type { AgreementSigning } from '@/hooks/useAgreements';

/** Full name, job title and the confirmation of the person who accepts. The button belongs to the page. */
export function AgreementSignFields({ signing }: { signing: AgreementSigning }) {
  const id = useId();
  const { view, signing: busy } = signing;
  if (!signing.needed || !view.data) return null;
  if (!view.data.can_accept) {
    return (
      <p className="text-sm text-muted-foreground">
        Only an admin of the business can accept this agreement. Ask an admin to sign in and open this page.
      </p>
    );
  }
  return (
    <fieldset disabled={busy} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor={`${id}-name`} className="text-sm font-medium text-foreground">Your full name</label>
        <Input
          id={`${id}-name`}
          autoComplete="name"
          maxLength={120}
          value={signing.name}
          onChange={(e) => signing.setName(e.target.value)}
          placeholder="First name and family name"
          className="h-11"
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`${id}-title`} className="text-sm font-medium text-foreground">Your job title</label>
        <Input
          id={`${id}-title`}
          autoComplete="organization-title"
          maxLength={120}
          value={signing.title}
          onChange={(e) => signing.setTitle(e.target.value)}
          placeholder="For example Director or Manager"
          className="h-11"
        />
      </div>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border p-3 text-sm text-foreground">
        <input
          type="checkbox"
          checked={signing.authorised}
          onChange={(e) => signing.setAuthorised(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-primary"
        />
        <span>{view.data.statement}</span>
      </label>
    </fieldset>
  );
}
