'use client';

import { CheckCircle2, FileDown, FileSignature, History, Loader2 } from 'lucide-react';
import { useRef } from 'react';
import { toast } from 'sonner';
import { PdfPreview, useDocumentPreview } from '@bengo-hub/shared-ui-lib/documents';
import { AcceptedAgreementsList } from '@/components/agreements/AcceptedAgreementsList';
import { AgreementDocumentView } from '@/components/agreements/AgreementDocumentView';
import { AgreementSignFields } from '@/components/agreements/AgreementSignFields';
import { Button } from '@/components/ui/base';
import { PageContainer, PageHeader, SectionCard } from '@/components/ui/page-header';
import { useAgreementSigning } from '@/hooks/useAgreements';
import { apiErrorMessage } from '@/hooks/useSubscription';
import { formatDateTime, waitingText } from '@/lib/agreements/agreement';
import { getAcceptedAgreementPdf, getAgreementPdf } from '@/lib/api/agreements';

/**
 * The plan agreement of the company: read it, download it as a PDF and accept it. Accepted ones
 * stay listed below with the PDF made when they were accepted.
 */
export default function AgreementPage() {
  const signing = useAgreementSigning();
  const { view, signed } = signing;
  const { openPreview, previewProps } = useDocumentPreview({ onError: (m) => toast.error(m) });
  const signRef = useRef<HTMLDivElement>(null);

  const openCurrent = () =>
    openPreview(() => getAgreementPdf().then((r) => r.blob), { title: 'Plan agreement', fileName: 'plan-agreement.pdf' });

  const accept = async () => {
    if (await signing.sign()) toast.success('Thank you. The agreement is accepted, and a copy is on its way to your email.');
  };

  const acceptance = view.data?.acceptance;
  const waiting = !!view.data && !signed;

  return (
    <>
      <PageContainer>
        <PageHeader
          eyebrow="Agreement"
          icon={FileSignature}
          title="Plan agreement"
          description="What your plan includes, what you pay and the general terms."
          actions={
            view.data && (
              <>
                <Button variant="outline" className="h-11 sm:h-10" onClick={openCurrent}>
                  <FileDown className="h-4 w-4" /> Download PDF
                </Button>
                {waiting && view.data.can_accept && (
                  <Button
                    className="h-11 sm:h-10"
                    onClick={() => signRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                  >
                    Go to accept
                  </Button>
                )}
              </>
            )
          }
        />

        {view.isLoading && <div className="h-96 animate-pulse rounded-2xl bg-muted" aria-label="Loading the agreement" />}

        {view.isError && (
          <div className="rounded-2xl border border-border bg-card p-6 text-sm">
            <p className="text-foreground">{apiErrorMessage(view.error, 'The plan agreement could not be loaded.')}</p>
            <Button variant="outline" className="mt-4" onClick={() => void view.refetch()}>Try again</Button>
          </div>
        )}

        {view.data && (
          <>
            {acceptance ? (
              <div className="flex items-start gap-3 rounded-2xl border border-green-500/30 bg-green-500/10 p-4 sm:p-5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700 dark:text-green-400" aria-hidden />
                <div className="min-w-0 text-sm">
                  <p className="font-bold text-foreground">This agreement is accepted</p>
                  <p className="mt-0.5 text-muted-foreground">
                    By {acceptance.signer_name}, {acceptance.signer_title}, on {formatDateTime(acceptance.accepted_at)}. The PDF
                    shows the details of the acceptance.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm sm:p-5">
                <p className="font-bold text-foreground">{waitingText(view.data.state.reason).title}</p>
                <p className="mt-0.5 text-muted-foreground">
                  {waitingText(view.data.state.reason).body} The form is at the end of the agreement.
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8">
              <AgreementDocumentView doc={view.data.document} />
            </div>

            {waiting && (
              <div ref={signRef}>
                <SectionCard title="Accept this agreement" description="Your name here counts as your signature for the business." icon={FileSignature}>
                  <div className="max-w-xl space-y-4">
                    <AgreementSignFields signing={signing} />
                    {view.data.can_accept && (
                      <>
                        <Button className="h-11 w-full sm:w-auto sm:px-8" onClick={accept} disabled={!signing.ready || signing.signing}>
                          {signing.signing && <Loader2 className="h-4 w-4 animate-spin" />}
                          {signing.signing ? 'Saving' : 'Accept the agreement'}
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          We keep your name, job title and email, the date and time, and the internet address and browser you use now
                          together with an exact copy of this agreement.
                        </p>
                      </>
                    )}
                  </div>
                </SectionCard>
              </div>
            )}

            <SectionCard title="Accepted agreements" description="Every agreement your business accepted, as it was on that day." icon={History}>
              <AcceptedAgreementsList
                onOpen={(a) =>
                  openPreview(() => getAcceptedAgreementPdf(a.id).then((r) => r.blob), {
                    title: `Plan agreement, ${a.plan_name}`,
                    fileName: `plan-agreement-${a.accepted_at.slice(0, 10)}.pdf`,
                  })
                }
              />
            </SectionCard>
          </>
        )}
      </PageContainer>
      <PdfPreview {...previewProps} />
    </>
  );
}
