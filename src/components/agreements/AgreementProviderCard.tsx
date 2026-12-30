'use client';

import { useState } from 'react';
import { Building2 } from 'lucide-react';
import { Button, Input } from '@/components/ui/base';
import { SectionCard } from '@/components/ui/page-header';
import { useAgreementProvider, useSaveAgreementProvider } from '@/hooks/useAgreements';
import { apiErrorMessage } from '@/hooks/useSubscription';
import type { AgreementProvider } from '@/types/agreement';

const FIELDS: { key: keyof AgreementProvider; label: string }[] = [
  { key: 'name', label: 'Company name' },
  { key: 'registration_number', label: 'Registration number' },
  { key: 'address', label: 'Address' },
  { key: 'email', label: 'Email for notices' },
  { key: 'phone', label: 'Phone' },
  { key: 'website', label: 'Website' },
  { key: 'logo_url', label: 'Logo address (PNG)' },
  { key: 'brand_color', label: 'Colour of the headings' },
];

/** The provider's details on every agreement. An empty field uses the default. */
export function AgreementProviderCard() {
  const { data, isLoading, isError, error } = useAgreementProvider();
  const save = useSaveAgreementProvider();
  const [edits, setEdits] = useState<AgreementProvider>({});
  const changed = !!data && FIELDS.some(({ key }) => edits[key] !== undefined && edits[key] !== (data[key] ?? ''));

  return (
    <SectionCard
      title="Our details"
      description="Printed as the provider on every agreement. A change asks nobody to accept again, and accepted agreements keep the old details."
      icon={Building2}
    >
      {isLoading && <div className="h-64 animate-pulse rounded-xl bg-muted" aria-label="Loading our details" />}
      {isError && <p className="text-sm text-muted-foreground">{apiErrorMessage(error, 'The details could not be loaded.')}</p>}
      {data && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ ...data, ...edits }, { onSuccess: () => setEdits({}) });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {FIELDS.map(({ key, label }) => (
              <div key={key} className="space-y-1.5">
                <label htmlFor={`provider-${key}`} className="text-sm font-medium">{label}</label>
                <Input
                  id={`provider-${key}`}
                  value={edits[key] ?? data[key] ?? ''}
                  onChange={(e) => setEdits((v) => ({ ...v, [key]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Leave a field empty to use the default.</p>
          <Button type="submit" disabled={!changed || save.isPending}>{save.isPending ? 'Saving' : 'Save'}</Button>
        </form>
      )}
    </SectionCard>
  );
}
