'use client';

import { FileSignature } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/base';
import { useAgreementState } from '@/hooks/useAgreements';
import { waitingText } from '@/lib/agreements/agreement';
import { useAuthStore } from '@/store/auth';
import { useTenantFilterStore } from '@/store/tenant-filter';

/** Asks the company to accept its plan agreement. Shows nothing once it is accepted. */
export function AgreementNotice() {
  const isPlatformOwner = useAuthStore((s) => !!s.user?.is_platform_owner);
  const selectedTenant = useTenantFilterStore((s) => s.selectedTenant);
  const { data } = useAgreementState(!isPlatformOwner || !!selectedTenant);
  if (data?.status !== 'waiting') return null;

  const { title, body } = waitingText(data.reason);
  return (
    <section
      aria-label="Plan agreement"
      className="flex flex-col gap-4 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:p-5"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300">
        <FileSignature className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-bold text-foreground sm:text-base">
          {data.can_accept ? title : 'The plan agreement is not accepted yet'}
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {data.can_accept
            ? body
            : isPlatformOwner
              ? 'An admin of this business accepts it in their own dashboard.'
              : 'An admin of your business needs to accept it on this page.'}
        </p>
      </div>
      {(data.can_accept || isPlatformOwner) && (
        <Link href="/agreement" className="shrink-0">
          <Button className="h-11 w-full sm:h-10 sm:w-auto">{data.can_accept ? 'Read and accept' : 'Open the agreement'}</Button>
        </Link>
      )}
    </section>
  );
}
