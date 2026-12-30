'use client';

import { useState } from 'react';
import { DataTable, formatCurrency, type DataTableColumn } from '@bengo-hub/shared-ui-lib';
import { PdfPreview, useDocumentPreview } from '@bengo-hub/shared-ui-lib/documents';
import { useDebouncedSearch } from '@bengo-hub/shared-ui-lib/search';
import { FileSignature, FileText, Mail, Search } from 'lucide-react';
import { toast } from 'sonner';
import { AgreementProviderCard } from '@/components/agreements/AgreementProviderCard';
import { GeneralTermsCard } from '@/components/agreements/GeneralTermsCard';
import { Badge, Button, Input } from '@/components/ui/base';
import { PageContainer, PageHeader } from '@/components/ui/page-header';
import { CapsuleTabs } from '@/components/ui/tabs';
import { useAgreementCompanies, useSendAgreementCopies } from '@/hooks/useAgreements';
import { formatDateTime } from '@/lib/agreements/agreement';
import { adminGetAcceptedAgreementPdf, getCompanyAgreementPdf } from '@/lib/api/agreements';
import type { AgreementCompany, AgreementReason } from '@/types/agreement';

const TABS = [
  { key: 'companies', label: 'Companies' },
  { key: 'terms', label: 'General terms' },
  { key: 'provider', label: 'Our details' },
] as const;
type Tab = (typeof TABS)[number]['key'];

const VIEWS = [
  { key: undefined, label: 'All' },
  { key: 'waiting', label: 'Waiting' },
  { key: 'accepted', label: 'Accepted' },
] as const;

const WHY: Record<AgreementReason, string> = {
  first: 'Never accepted one',
  terms: 'The general terms changed',
  plan: 'The plan changed',
  price: 'The price changed',
};

/**
 * Platform owner: which companies accepted their plan agreement, the text of the general terms and
 * the details printed on agreements. Accepting is for the company's own admin, so there is no
 * button for it here.
 */
export default function PlatformAgreementsPage() {
  const [tab, setTab] = useState<Tab>('companies');
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Platform billing"
        icon={FileSignature}
        title="Plan agreements"
        description="See who accepted, open any agreement, and keep the general terms up to date. Only an admin of the company can accept."
      />
      <CapsuleTabs items={[...TABS]} value={tab} onChange={setTab} label="Plan agreements" idPrefix="agreements" />
      {tab === 'companies' && <Companies />}
      {tab === 'terms' && <GeneralTermsCard />}
      {tab === 'provider' && <AgreementProviderCard />}
    </PageContainer>
  );
}

function Companies() {
  const [status, setStatus] = useState<(typeof VIEWS)[number]['key']>(undefined);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const search = useDebouncedSearch({ onTermChange: () => setPage(1) });
  const { data, isLoading, isFetching, isError, refetch } = useAgreementCompanies({
    status,
    search: search.term || undefined,
    page,
    limit,
  });
  const send = useSendAgreementCopies();
  const { openPreview, previewProps } = useDocumentPreview({ onError: (m) => toast.error(m) });

  const openPdf = (c: AgreementCompany) =>
    openPreview(() => getCompanyAgreementPdf(c.tenant_id).then((r) => r.blob), {
      title: `Plan agreement, ${c.tenant_name}`,
      fileName: `plan-agreement-${c.tenant_slug}.pdf`,
    });
  const openLast = (c: AgreementCompany) => {
    const last = c.last;
    if (!last) return;
    openPreview(() => adminGetAcceptedAgreementPdf(last.id).then((r) => r.blob), {
      title: `Accepted agreement, ${c.tenant_name}`,
      fileName: `plan-agreement-${c.tenant_slug}-${last.accepted_at.slice(0, 10)}.pdf`,
    });
  };

  const columns: DataTableColumn<AgreementCompany>[] = [
    {
      key: 'company',
      header: 'Company',
      accessor: (c) => c.tenant_name,
      render: (c) => (
        <div>
          <div className="font-medium">{c.tenant_name}</div>
          <div className="text-xs text-muted-foreground">{c.tenant_slug}</div>
        </div>
      ),
      primary: true,
    },
    {
      key: 'plan',
      header: 'Plan',
      accessor: (c) => c.plan_name,
      render: (c) => (
        <div>
          <div>{c.plan_name}</div>
          <div className="text-xs tabular-nums text-muted-foreground">{formatCurrency(c.price, c.currency)}</div>
        </div>
      ),
    },
    {
      key: 'state',
      header: 'Agreement',
      accessor: (c) => c.status,
      render: (c) => (
        <div>
          <Badge variant={c.status === 'accepted' ? 'success' : 'warning'}>{c.status === 'accepted' ? 'Accepted' : 'Waiting'}</Badge>
          {c.reason && <div className="mt-1 text-xs text-muted-foreground">{WHY[c.reason]}</div>}
        </div>
      ),
    },
    {
      key: 'last',
      header: 'Last accepted',
      accessor: (c) => c.last?.accepted_at ?? '',
      hideBelow: 'lg',
      render: (c) =>
        c.last ? (
          <div>
            <div>{formatDateTime(c.last.accepted_at)}</div>
            <div className="text-xs text-muted-foreground">
              {c.last.signer_name}, {c.last.signer_title}
              {c.last.mailed_at ? '' : '. Copies not sent yet'}
            </div>
          </div>
        ) : (
          <span className="text-muted-foreground">Never</span>
        ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      exportable: false,
      render: (c) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="outline" onClick={() => openPdf(c)}>
            <FileText className="h-3.5 w-3.5" /> Open
          </Button>
          {c.last && c.status === 'waiting' && (
            <Button size="sm" variant="ghost" onClick={() => openLast(c)}>Last accepted</Button>
          )}
          {c.last && (
            <Button
              size="sm"
              variant="ghost"
              disabled={send.isPending}
              onClick={() => send.mutate(c.last!.id)}
              title="Send the accepted agreement by email again to the company and to us"
            >
              <Mail className="h-3.5 w-3.5" /> Send again
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        rows={data?.data ?? []}
        rowKey={(c) => c.tenant_id}
        loading={isLoading || isFetching}
        error={isError}
        onRetry={() => void refetch()}
        emptyText="No companies match."
        storageKey="platform-agreements"
        exportFileName="plan-agreements"
        page={page}
        total={data?.total ?? 0}
        totalPages={Math.max(1, Math.ceil((data?.total ?? 0) / limit))}
        onPageChange={setPage}
        pageSize={limit}
        onPageSizeChange={(n) => {
          setLimit(n);
          setPage(1);
        }}
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-border p-0.5">
              {VIEWS.map((v) => (
                <Button
                  key={v.label}
                  size="sm"
                  variant={status === v.key ? 'primary' : 'ghost'}
                  aria-pressed={status === v.key}
                  onClick={() => {
                    setStatus(v.key);
                    setPage(1);
                  }}
                >
                  {v.label}
                </Button>
              ))}
            </div>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden />
              <Input {...search.inputProps} placeholder="Company name or slug" aria-label="Search companies" className="h-9 w-56 pl-8" />
            </div>
          </div>
        }
      />
      <PdfPreview {...previewProps} />
    </>
  );
}
