'use client';

import { Badge, Button, Card, CardContent, CardHeader, Input, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/base';
import { Switch } from '@/components/ui/switch';
import {
  useAssignEmailLicense,
  useEmailLicenses,
  useEmailPlans,
  useEmailUpgradeQuote,
  usePurchaseEmailLicenses,
  useSetEmailLicenseAutoRenew,
  useSuspendEmailLicense,
  useUnassignEmailLicense,
  useUnsuspendEmailLicense,
  useUpgradeEmailLicense,
} from '@/hooks/useEmailHosting';
import type { EmailBillingCycle, EmailLicense, EmailLicenseStatus } from '@/lib/api/email-hosting';
import {
  autoRenewOn,
  canUnsuspend,
  isBillingSuspended,
  isLicenseEnded,
  licenseCycle,
  openRenewalPayment,
  planPrice,
  yearlySavingPercent,
  type PaymentIntent,
} from '@/lib/email-hosting/license-actions';
import { useAuthStore } from '@/store/auth';
import { ArrowUpCircle, Check, CreditCard, Loader2, Mail, Plus, ShieldCheck, ShieldOff, UserMinus, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

// Only real, enforced-today features are shown to a buyer here — the two
// ROADMAP flags in features_json (smime_encryption, email_retention_archival,
// see cmd/seed/email_hosting.go's own header comment) are deliberately
// excluded from this customer-facing checklist, not just hidden by falsy
// value, since showing an unbuilt feature during a purchase decision would
// overpromise regardless of its current true/false value.
const FEATURE_LABELS: Record<string, string> = {
  custom_domain: 'Custom domain support',
  forwarding: 'Email forwarding',
  autoresponder: 'Auto-responder / vacation reply',
  calendar: 'Calendar (CalDAV)',
  contacts: 'Contacts (CardDAV)',
  shared_mailboxes: 'Shared mailboxes',
  custom_sieve_filters: 'Custom mail filters',
  migration_assistance: 'Migration assistance',
  priority_support: 'Priority support',
  admin_delegation: 'Admin delegation',
};

// Numeric limits in features_json, shown on every plan card (the sending caps the provisioner and
// mail-ui enforce per mailbox).
const LIMIT_LABELS: Record<string, string> = {
  max_daily_sends: 'emails sent per day',
  max_recipients_per_day: 'recipients per day',
  max_hourly_sends: 'emails sent per hour',
};

/** Every known feature of a plan's features_json, included or not, so plans can be compared. */
function planFeatureRows(features: Record<string, unknown> | undefined): { label: string; included: boolean }[] {
  return Object.entries(FEATURE_LABELS).map(([key, label]) => ({ label, included: features?.[key] === true }));
}

function planLimitRows(features: Record<string, unknown> | undefined): string[] {
  if (!features) return [];
  return Object.entries(LIMIT_LABELS)
    .filter(([key]) => typeof features[key] === 'number' && (features[key] as number) > 0)
    .map(([key, label]) => `${(features[key] as number).toLocaleString()} ${label}`);
}

function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

const CYCLE_NOUN: Record<EmailBillingCycle, string> = { monthly: 'month', yearly: 'year' };

function statusBadge(status: EmailLicenseStatus) {
  const styles: Record<EmailLicenseStatus, string> = {
    AVAILABLE: 'bg-blue-500/10 text-blue-600',
    ASSIGNED: 'bg-emerald-500/10 text-emerald-600',
    SUSPENDED: 'bg-amber-500/10 text-amber-600',
    EXPIRED: 'bg-muted text-muted-foreground',
    DELETED: 'bg-destructive/10 text-destructive',
  };
  return <Badge className={styles[status]}>{status}</Badge>;
}

/**
 * The tenant self-service Email Hosting license section — Zoho Mail Admin's
 * "Total Licenses"/"Organization Users" stat cards and users list, sourced
 * entirely from our own EmailLicense data (plan Part 2b: license status
 * IS the "active vs inactive users" signal — Stalwart has no equivalent
 * field, so this is the real substitute, not a stand-in for a missing one).
 */
export function EmailHostingLicensesSection({
  onIntent,
}: {
  onIntent: (intent: PaymentIntent) => void;
}) {
  const { data: licenses = [], isLoading } = useEmailLicenses();
  const { data: plans = [] } = useEmailPlans();
  const isPlatformOwner = !!useAuthStore((s) => s.user)?.is_platform_owner;
  const purchaseMutation = usePurchaseEmailLicenses();
  const assignMutation = useAssignEmailLicense();
  const unassignMutation = useUnassignEmailLicense();
  const suspendMutation = useSuspendEmailLicense();
  const unsuspendMutation = useUnsuspendEmailLicense();
  const autoRenewMutation = useSetEmailLicenseAutoRenew();
  const upgradeMutation = useUpgradeEmailLicense();

  const [upgradingId, setUpgradingId] = useState<string | null>(null);
  const [upgradePlanCode, setUpgradePlanCode] = useState('');
  const upgradingLicense = useMemo(() => licenses.find((l) => l.id === upgradingId), [licenses, upgradingId]);
  const quote = useEmailUpgradeQuote(upgradingId, upgradePlanCode);

  const [showPurchase, setShowPurchase] = useState(false);
  const [purchasePlanCode, setPurchasePlanCode] = useState('');
  const [purchaseQuantity, setPurchaseQuantity] = useState(1);
  const [purchaseCycle, setPurchaseCycle] = useState<EmailBillingCycle>('monthly');
  // Yearly is offered only when every plan on sale has a yearly price (the API refuses it otherwise).
  const yearlyOnSale = plans.some((p) => (p.price_per_user_yearly ?? 0) > 0) && plans.every((p) => (p.price_per_user_yearly ?? 0) > 0 || p.price_per_user_monthly === 0);
  const yearlySaving = yearlyOnSale ? Math.min(...plans.filter((p) => p.price_per_user_monthly > 0).map(yearlySavingPercent), 100) : 0;
  const upgradingCycle = upgradingLicense ? licenseCycle(upgradingLicense) : 'monthly';

  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [assignEmail, setAssignEmail] = useState('');
  const [assignNotifyEmail, setAssignNotifyEmail] = useState('');

  const stats = useMemo(() => {
    const assigned = licenses.filter((l) => l.status === 'ASSIGNED').length;
    const available = licenses.filter((l) => l.status === 'AVAILABLE').length;
    return { total: licenses.length, assigned, available };
  }, [licenses]);

  const selectedPlan = useMemo(() => plans.find((p) => p.code === purchasePlanCode), [plans, purchasePlanCode]);

  async function handlePurchase() {
    if (!purchasePlanCode || purchaseQuantity <= 0) return;
    const result = await purchaseMutation.mutateAsync({
      planCode: purchasePlanCode,
      quantity: purchaseQuantity,
      billingCycle: purchaseCycle,
      returnUrl: typeof window !== 'undefined' ? `${window.location.origin}/email-hosting` : undefined,
    });
    if (result.status === 'payment_required' && result.intent) {
      const intent = result.intent as Record<string, any>;
      onIntent({
        intentId: intent.intent_id ?? intent.id ?? '',
        initiateUrl: intent.initiate_url ?? '',
        amount: (selectedPlan ? planPrice(selectedPlan, purchaseCycle) : 0) * purchaseQuantity,
      });
    }
    setShowPurchase(false);
  }

  function startUpgrade(license: EmailLicense) {
    setUpgradingId(license.id);
    setUpgradePlanCode('');
  }

  async function handleUpgrade() {
    if (!upgradingId || !upgradePlanCode) return;
    try {
      const res = await upgradeMutation.mutateAsync({
        licenseId: upgradingId,
        planCode: upgradePlanCode,
        returnUrl: typeof window !== 'undefined' ? `${window.location.origin}/email-hosting` : undefined,
      });
      if (res && 'status' in res && res.status === 'payment_required' && res.intent) {
        const intent = res.intent as Record<string, any>;
        onIntent({ intentId: intent.intent_id ?? intent.id ?? '', initiateUrl: intent.initiate_url ?? '', amount: Number(res.amount ?? 0) });
      }
      setUpgradingId(null);
    } catch {
      // toast already shown by the mutation's onError
    }
  }

  function startAssign(license: EmailLicense) {
    setAssigningId(license.id);
    setAssignEmail('');
    setAssignNotifyEmail('');
  }

  async function handleAssign() {
    if (!assigningId || !assignEmail.trim()) return;
    try {
      await assignMutation.mutateAsync({ licenseId: assigningId, email: assignEmail.trim(), notifyEmail: assignNotifyEmail.trim() || undefined });
      setAssigningId(null);
    } catch {
      // toast already shown by the mutation's onError
    }
  }

  const availableLicense = licenses.find((l) => l.status === 'AVAILABLE');

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Mail className="h-5 w-5 text-primary" />
            <div>
              <p className="text-2xl font-bold">{stats.total}</p>
              <p className="text-xs text-muted-foreground">Total licenses</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Users className="h-5 w-5 text-emerald-600" />
            <div>
              <p className="text-2xl font-bold">{stats.assigned}</p>
              <p className="text-xs text-muted-foreground">Active users</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Plus className="h-5 w-5 text-blue-600" />
            <div>
              <p className="text-2xl font-bold">{stats.available}</p>
              <p className="text-xs text-muted-foreground">Available seats</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Mailbox licenses</h2>
        <Button
          onClick={() => {
            if (stats.available === 0) {
              setShowPurchase(true);
              toast.info('No licenses available — purchase more to add a user');
              return;
            }
            const lic = availableLicense;
            if (lic) startAssign(lic);
          }}
          className="gap-2"
        >
          <Plus className="h-4 w-4" /> Add user
        </Button>
      </div>

      {showPurchase && (
        <Card className="border-primary/20 rounded-2xl shadow-lg">
          <CardHeader className="border-b border-border px-6 py-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Purchase licenses</h3>
              <Button variant="ghost" size="icon" onClick={() => setShowPurchase(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 p-6">
            <p className="text-sm text-muted-foreground">
              You have {stats.available} unassigned license{stats.available === 1 ? '' : 's'}. Buy more to add
              additional users — one seat is enough for a single new hire, or buy in bulk for a team.
            </p>
            {yearlyOnSale && (
              <div role="radiogroup" aria-label="Billing" className="inline-flex self-start rounded-lg border border-border p-1 text-sm">
                {(['monthly', 'yearly'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={purchaseCycle === c}
                    onClick={() => setPurchaseCycle(c)}
                    className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                      purchaseCycle === c ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {c === 'monthly' ? 'Pay monthly' : `Pay yearly${yearlySaving > 0 ? `, save ${yearlySaving}%` : ''}`}
                  </button>
                ))}
              </div>
            )}
            <div role="radiogroup" aria-label="Plan" className="grid gap-3 md:grid-cols-3">
              {plans.map((p) => {
                const selected = p.code === purchasePlanCode;
                return (
                  <button
                    key={p.code}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setPurchasePlanCode(p.code)}
                    className={`flex flex-col gap-2 rounded-xl border p-4 text-left transition-colors ${
                      selected ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:border-primary/50'
                    }`}
                  >
                    <div>
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-sm">
                        <span className="text-lg font-bold">KES {planPrice(p, purchaseCycle).toLocaleString()}</span>
                        <span className="text-muted-foreground"> per user per {CYCLE_NOUN[purchaseCycle]}</span>
                      </p>
                      {p.description && <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>}
                    </div>
                    <ul className="flex flex-col gap-1 text-xs">
                      <li>{p.storage_per_user_gb} GB storage per user</li>
                      <li>{p.max_aliases < 0 ? 'Unlimited' : p.max_aliases} aliases</li>
                      <li>{p.max_email_size_mb} MB per email</li>
                      {planLimitRows(p.features_json).map((row) => (
                        <li key={row}>{row}</li>
                      ))}
                    </ul>
                    <ul className="flex flex-col gap-1 border-t border-border pt-2 text-xs">
                      {planFeatureRows(p.features_json).map((f) => (
                        <li key={f.label} className={`flex items-center gap-1.5 ${f.included ? '' : 'text-muted-foreground line-through'}`}>
                          {f.included ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <X className="h-3.5 w-3.5" />}
                          {f.label}
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3">
              <span className="flex-1 text-sm text-muted-foreground">
                {selectedPlan
                  ? `${selectedPlan.name}: KES ${(planPrice(selectedPlan, purchaseCycle) * purchaseQuantity).toLocaleString()} for the first ${CYCLE_NOUN[purchaseCycle]}, renewed ${purchaseCycle}.`
                  : 'Choose a plan above.'}
              </span>
              <Input
                type="number"
                min={1}
                value={purchaseQuantity}
                onChange={(e) => setPurchaseQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-24"
              />
              <Button onClick={handlePurchase} disabled={!purchasePlanCode || purchaseMutation.isPending} className="gap-2">
                {purchaseMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Buy now
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {assigningId && (
        <Card className="border-primary/20 rounded-2xl shadow-lg">
          <CardHeader className="border-b border-border px-6 py-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Add user</h3>
              <Button variant="ghost" size="icon" onClick={() => setAssigningId(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 p-6">
            <label className="text-sm font-medium">
              Mailbox address
              <Input value={assignEmail} onChange={(e) => setAssignEmail(e.target.value)} placeholder="jane@yourdomain.com" className="mt-1.5" />
            </label>
            <label className="text-sm font-medium">
              Notify email (their existing address — gets the setup link, not the new mailbox)
              <Input value={assignNotifyEmail} onChange={(e) => setAssignNotifyEmail(e.target.value)} placeholder="jane.personal@gmail.com" className="mt-1.5" />
            </label>
            <Button onClick={handleAssign} disabled={!assignEmail.trim() || assignMutation.isPending} className="gap-2 self-end">
              {assignMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Assign
            </Button>
          </CardContent>
        </Card>
      )}

      {upgradingLicense && (
        <Card className="border-primary/20 rounded-2xl shadow-lg">
          <CardHeader className="border-b border-border px-6 py-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">
                Change plan{upgradingLicense.assigned_to_email ? ` for ${upgradingLicense.assigned_to_email}` : ''}
              </h3>
              <Button variant="ghost" size="icon" onClick={() => setUpgradingId(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 p-6">
            <p className="text-sm text-muted-foreground">
              Currently on {upgradingLicense.edges?.email_plan?.name ?? 'an unknown plan'}, paid through{' '}
              {formatDate(upgradingLicense.expires_at)} and billed {upgradingCycle}. A dearer plan is charged for the rest of this{' '}
              {CYCLE_NOUN[upgradingCycle]} first and
              applies once paid. A cheaper plan applies at once, with no refund.
            </p>
            <div role="radiogroup" aria-label="New plan" className="grid gap-3 md:grid-cols-3">
              {plans
                .filter((p) => p.id !== upgradingLicense.email_plan_id)
                .map((p) => {
                  const selected = p.code === upgradePlanCode;
                  return (
                    <button
                      key={p.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setUpgradePlanCode(p.code)}
                      className={`flex flex-col gap-1 rounded-xl border p-4 text-left transition-colors ${
                        selected ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:border-primary/50'
                      }`}
                    >
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-sm">
                        <span className="font-bold">KES {planPrice(p, upgradingCycle).toLocaleString()}</span>
                        <span className="text-muted-foreground"> per user per {CYCLE_NOUN[upgradingCycle]}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">{p.storage_per_user_gb} GB storage per user</p>
                    </button>
                  );
                })}
            </div>
            <div className="flex items-center gap-3">
              <span className="flex-1 text-sm text-muted-foreground" aria-live="polite">
                {!upgradePlanCode
                  ? 'Choose a plan above.'
                  : quote.isLoading
                    ? 'Working out the charge...'
                    : quote.isError || !quote.data
                      ? 'Could not work out the charge. You will see it before you pay.'
                      : quote.data.amount > 0
                        ? `You pay KES ${quote.data.amount.toLocaleString()} now for the rest of this ${CYCLE_NOUN[upgradingCycle]}${
                            quote.data.next_period_billed ? `, plus the difference on next ${CYCLE_NOUN[upgradingCycle]}, which is already billed` : ''
                          }. Then KES ${quote.data.renewal_price.toLocaleString()} a ${CYCLE_NOUN[upgradingCycle]}.`
                        : 'No charge now. The new plan applies straight away.'}
              </span>
              <Button onClick={handleUpgrade} disabled={!upgradePlanCode || upgradeMutation.isPending} className="gap-2">
                {upgradeMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {quote.data && quote.data.amount > 0 ? 'Continue to payment' : 'Change plan'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Storage</TableHead>
              <TableHead>Paid through</TableHead>
              <TableHead>Auto-renew</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-6 text-center text-muted-foreground">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </TableCell>
              </TableRow>
            ) : licenses.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-6 text-center text-muted-foreground">
                  No licenses yet — purchase your first one above.
                </TableCell>
              </TableRow>
            ) : (
              licenses.map((l) => {
                const ended = isLicenseEnded(l);
                const billingSuspended = isBillingSuspended(l);
                const renewal = openRenewalPayment(l);
                return (
                <TableRow key={l.id}>
                  <TableCell>{l.assigned_to_email ?? <span className="text-muted-foreground">Unassigned</span>}</TableCell>
                  <TableCell>
                    {l.edges?.email_plan?.name ?? '—'}
                    {licenseCycle(l) === 'yearly' && <span className="ml-1.5 text-xs text-muted-foreground">yearly</span>}
                  </TableCell>
                  <TableCell>
                    {statusBadge(l.status)}
                    {l.status === 'SUSPENDED' && l.suspend_reason && (
                      <span className="ml-1.5 text-xs text-muted-foreground">
                        {billingSuspended ? 'unpaid renewal' : l.suspend_reason === 'manual' ? 'by an admin' : 'by the platform'}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{l.storage_quota_gb} GB</TableCell>
                  <TableCell>{formatDate(l.expires_at)}</TableCell>
                  <TableCell>
                    {ended ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <Switch
                        checked={autoRenewOn(l)}
                        label={`Auto-renew ${l.assigned_to_email ?? 'this seat'}`}
                        disabled={autoRenewMutation.isPending && autoRenewMutation.variables?.licenseId === l.id}
                        onCheckedChange={(on) => autoRenewMutation.mutate({ licenseId: l.id, autoRenew: on })}
                      />
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {renewal && (
                      <Button variant="ghost" size="sm" onClick={() => onIntent(renewal)} className="gap-1.5 text-primary">
                        <CreditCard className="h-3.5 w-3.5" /> {billingSuspended ? 'Pay to reactivate' : 'Pay renewal'}
                      </Button>
                    )}
                    {billingSuspended && !renewal && (
                      <span className="mr-2 text-xs text-muted-foreground">Pay to reactivate: use the link in your renewal email</span>
                    )}
                    {canUnsuspend(l, isPlatformOwner) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => unsuspendMutation.mutate(l.id)}
                        disabled={unsuspendMutation.isPending}
                        className="gap-1.5"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" /> Unsuspend
                      </Button>
                    )}
                    {!ended && plans.length > 1 && (
                      <Button variant="ghost" size="sm" onClick={() => startUpgrade(l)} className="gap-1.5">
                        <ArrowUpCircle className="h-3.5 w-3.5" /> Upgrade
                      </Button>
                    )}
                    {l.status === 'AVAILABLE' && (
                      <Button variant="ghost" size="sm" onClick={() => startAssign(l)} className="gap-1.5">
                        <Plus className="h-3.5 w-3.5" /> Assign
                      </Button>
                    )}
                    {l.status === 'ASSIGNED' && (
                      <>
                        <Button variant="ghost" size="sm" onClick={() => unassignMutation.mutate(l.id)} className="gap-1.5">
                          <UserMinus className="h-3.5 w-3.5" /> Unassign
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => suspendMutation.mutate({ licenseId: l.id })} className="gap-1.5 text-destructive">
                          <ShieldOff className="h-3.5 w-3.5" /> Suspend
                        </Button>
                      </>
                    )}
                  </TableCell>
                </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
