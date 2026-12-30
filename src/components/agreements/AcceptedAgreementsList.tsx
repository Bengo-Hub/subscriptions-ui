'use client';

import { useState } from 'react';
import { DataTable, formatCurrency, type DataTableColumn } from '@bengo-hub/shared-ui-lib';
import { FileText } from 'lucide-react';
import { Button } from '@/components/ui/base';
import { useAcceptedAgreements } from '@/hooks/useAgreements';
import { formatDateTime } from '@/lib/agreements/agreement';
import type { AcceptedAgreement } from '@/types/agreement';

/** Every agreement the company accepted, newest first. Each keeps its own PDF for good. */
export function AcceptedAgreementsList({ onOpen }: { onOpen: (a: AcceptedAgreement) => void }) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const { data, isLoading, isError, refetch } = useAcceptedAgreements(page, limit);

  const columns: DataTableColumn<AcceptedAgreement>[] = [
    {
      key: 'accepted_at',
      header: 'Accepted',
      accessor: (a) => a.accepted_at,
      render: (a) => <span className="font-medium">{formatDateTime(a.accepted_at)}</span>,
      primary: true,
    },
    {
      key: 'signer',
      header: 'By',
      accessor: (a) => a.signer_name,
      render: (a) => (
        <div>
          <div>{a.signer_name}</div>
          <div className="text-xs text-muted-foreground">{a.signer_title}</div>
        </div>
      ),
    },
    { key: 'plan', header: 'Plan', accessor: (a) => a.plan_name },
    {
      key: 'price',
      header: 'Price',
      align: 'right',
      accessor: (a) => a.price,
      render: (a) => <span className="tabular-nums">{formatCurrency(a.price, a.currency)}</span>,
    },
    { key: 'terms', header: 'Terms version', accessor: (a) => a.terms_version, hideBelow: 'lg' },
    {
      key: 'pdf',
      header: '',
      align: 'right',
      mobileAction: true,
      render: (a) => (
        <Button size="sm" variant="outline" onClick={() => onOpen(a)} aria-label={`Open the agreement of ${formatDateTime(a.accepted_at)}`}>
          <FileText className="h-3.5 w-3.5" /> PDF
        </Button>
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={data?.data ?? []}
      rowKey={(a) => a.id}
      loading={isLoading}
      error={isError}
      onRetry={() => void refetch()}
      emptyText="No accepted agreements yet."
      showExportCsv={false}
      page={page}
      total={data?.total ?? 0}
      totalPages={Math.max(1, Math.ceil((data?.total ?? 0) / limit))}
      onPageChange={setPage}
      pageSize={limit}
      onPageSizeChange={(n) => {
        setLimit(n);
        setPage(1);
      }}
    />
  );
}
