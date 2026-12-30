'use client';

import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/base';
import { useAuthStore } from '@/store/auth';
import { useAdminTenantUsage, useOverrideMetric } from '@/hooks/useAdminUsage';
import { useAdminTenantAddons, useCreateAdminAddon, useDeleteAdminAddon, useSetAdminAddonStatus } from '@/hooks/useCustomAddons';
import { ADDON_FEATURES, useGrantTenantFeature, useRevokeTenantFeature, useTenantFeatureGrants } from '@/hooks/useFeatureGrants';
import { useGiftCredits } from '@/hooks/useBilling';
import { useAdminTenants, useExtendTrial } from '@/hooks/useAdminTenants';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api/client';
import { useAdminGrantCredits, useGrantStuckCreditPurchase, useStuckCreditPurchases } from '@/hooks/useCredits';
import type { CreditServiceCode } from '@/lib/api/credits';
import { AlertCircle, ArrowLeft, ExternalLink, Loader2, Plus, X } from 'lucide-react';
import { SupportAgreementsPanel } from '@/components/support/SupportAgreementsPanel';
import { TenantPlansPanel } from '@/components/plans/TenantPlansPanel';
import { UpgradeTrialTenantPanel } from '@/components/upgrade-trial/UpgradeTrialTenantPanel';
import { SetupFeeTenantPanel } from '@/components/billing/SetupFeeTenantPanel';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import type { CustomAddonCreateRequest } from '@/types/addon';
import type { SubscriptionAddOn } from '@/types/subscription';

// Add-on "kind" picker. SMS, WhatsApp and AI credits are not custom add-ons: they are sold as
// bundles and plans and granted from the Messaging units card below. Email hosting is also its own
// product with its own purchase flow (EmailLicense/EmailPlan), so picking it here just links to that
// page instead of creating a row that would go nowhere.
type AddonKind = 'generic' | 'email_hosting';

interface TenantSubscriptionDetail {
  id: string;
  tenant_id: string;
  status: string;
  plan_code: string;
  plan_name?: string;
  trial_ends_at?: string;
  current_period_start: string;
  current_period_end: string;
  metadata?: Record<string, unknown>;
  billing_mode?: string;
  is_perpetual?: boolean;
  // While an upgrade trial runs plan_code is the trial plan; base_plan_code is the paid plan.
  upgrade_trial?: { plan_code: string; base_plan_code: string };
  add_ons?: SubscriptionAddOn[];
}

export default function TenantDetailPage() {
  const user = useAuthStore((s) => s.user);
  const isPlatformOwner = !!user?.is_platform_owner;
  const params = useParams<{ id: string }>();
  const tenantId = params.id;

  const [overrideTarget, setOverrideTarget] = useState<{ metricType: string; current: number } | null>(null);
  const [overrideValue, setOverrideValue] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const [showAddonForm, setShowAddonForm] = useState(false);
  const [addonKind, setAddonKind] = useState<AddonKind>('generic');
  const [addonForm, setAddonForm] = useState<CustomAddonCreateRequest>({ name: '', billingCycle: 'monthly', unitPriceKes: 0, quantity: 1 });
  const [grantService, setGrantService] = useState<CreditServiceCode>('sms');
  const [grantUnits, setGrantUnits] = useState('');
  const [grantUnitsReason, setGrantUnitsReason] = useState('');

  const [giftAmount, setGiftAmount] = useState('');
  const [giftReason, setGiftReason] = useState('');

  const [extendTrialDate, setExtendTrialDate] = useState('');

  const { data: subData } = useQuery({
    queryKey: ['admin-tenant-detail', tenantId],
    queryFn: () => apiClient.get<TenantSubscriptionDetail>(`/api/v1/tenants/${tenantId}/subscription`),
    enabled: !!tenantId && !!isPlatformOwner,
  });

  const { data: usageData, isLoading: usageLoading } = useAdminTenantUsage(tenantId);
  const { data: addonsData } = useAdminTenantAddons(tenantId);
  const { data: featureGrantsData } = useTenantFeatureGrants(tenantId);
  const [grantFeatureCode, setGrantFeatureCode] = useState('');
  const [grantNotes, setGrantNotes] = useState('');
  const { data: tenantsData } = useAdminTenants();
  const tenant = tenantsData?.data.find((t) => t.id === tenantId);

  const grantUnitsMutation = useAdminGrantCredits();
  const { data: stuckPurchases } = useStuckCreditPurchases(tenantId, isPlatformOwner);
  const grantPurchaseMutation = useGrantStuckCreditPurchase();
  const overrideMutation = useOverrideMetric();
  const createAddonMutation = useCreateAdminAddon();
  const setAddonStatusMutation = useSetAdminAddonStatus();
  const deleteAddonMutation = useDeleteAdminAddon();
  const giftMutation = useGiftCredits();
  const extendTrialMutation = useExtendTrial();
  const grantFeatureMutation = useGrantTenantFeature();
  const revokeFeatureMutation = useRevokeTenantFeature();

  const metrics = usageData?.metrics ?? [];
  const addons = addonsData?.data ?? [];
  const featureGrants = featureGrantsData?.grants ?? [];
  const grantedCodes = new Set(featureGrants.map((g) => g.feature_code));
  const grantableFeatures = ADDON_FEATURES.filter((f) => !grantedCodes.has(f.code));

  const handleGrantFeature = () => {
    if (!grantFeatureCode) return;
    grantFeatureMutation.mutate(
      { tenantId, featureCode: grantFeatureCode, notes: grantNotes || undefined },
      { onSuccess: () => { setGrantFeatureCode(''); setGrantNotes(''); } },
    );
  };

  const handleOverride = () => {
    if (!overrideTarget) return;
    overrideMutation.mutate(
      { tenantId, req: { metricType: overrideTarget.metricType, value: Number(overrideValue), reason: overrideReason } },
      { onSuccess: () => { setOverrideTarget(null); setOverrideValue(''); setOverrideReason(''); } },
    );
  };

  const resetAddonForm = () => {
    setShowAddonForm(false);
    setAddonKind('generic');
    setAddonForm({ name: '', billingCycle: 'monthly', unitPriceKes: 0, quantity: 1 });
  };

  const handleCreateAddon = () => {
    createAddonMutation.mutate({ tenantId, req: addonForm }, { onSuccess: resetAddonForm });
  };

  const addonFormValid = !!addonForm.name;

  const handleGrantUnits = () => {
    grantUnitsMutation.mutate(
      { tenantId, service: grantService, units: Number(grantUnits), reason: grantUnitsReason },
      { onSuccess: () => { setGrantUnits(''); setGrantUnitsReason(''); } },
    );
  };

  const handleGiftCredits = () => {
    giftMutation.mutate(
      { tenantId, amountKes: Number(giftAmount), reason: giftReason },
      { onSuccess: () => { setGiftAmount(''); setGiftReason(''); } },
    );
  };

  const handleExtendTrial = () => {
    if (!extendTrialDate) return;
    extendTrialMutation.mutate(
      { tenantId, trialEndsAt: new Date(extendTrialDate).toISOString() },
      { onSuccess: () => setExtendTrialDate('') },
    );
  };

  const formatDate = (d?: string) => d ? new Date(d).toLocaleDateString('en-KE', { month: 'short', day: 'numeric', year: 'numeric' }) : '—';

  if (!isPlatformOwner) return null;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-8">
      <div className="flex items-center gap-4">
        <Link href="/platform/tenants">
          <Button variant="ghost" size="icon" className="rounded-full"><ArrowLeft className="h-4 w-4" /></Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{tenant?.name ?? 'Tenant Detail'}</h1>
          <p className="text-muted-foreground text-sm font-mono">{tenantId}</p>
        </div>
      </div>

      {/* Subscription Summary */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Subscription</h2>
        </CardHeader>
        <CardContent>
          {!subData ? (
            <p className="text-sm text-muted-foreground">No subscription found for this tenant.</p>
          ) : (
            <div className="grid sm:grid-cols-3 gap-6">
              <div>
                <p className="text-xs text-muted-foreground">Plan</p>
                <p className="font-semibold">{subData.plan_name ?? subData.plan_code}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Status</p>
                <Badge variant={subData.status === 'ACTIVE' ? 'success' : subData.status === 'TRIAL' ? 'default' : 'error'}>
                  {subData.status}
                </Badge>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Period</p>
                <p className="text-sm">{formatDate(subData.current_period_start)} – {formatDate(subData.current_period_end)}</p>
              </div>
              {subData.trial_ends_at && (
                <div>
                  <p className="text-xs text-muted-foreground">Trial Ends</p>
                  <p className="text-sm">{formatDate(subData.trial_ends_at)}</p>
                </div>
              )}
              {subData.status === 'TRIAL' && (
                <div className="flex items-end gap-2">
                  <div className="flex-1 space-y-1">
                    <label className="text-xs text-muted-foreground">New trial end date</label>
                    <Input type="datetime-local" value={extendTrialDate} onChange={(e) => setExtendTrialDate(e.target.value)} className="h-9 rounded-lg" />
                  </div>
                  <Button size="sm" onClick={handleExtendTrial} disabled={!extendTrialDate || extendTrialMutation.isPending}>
                    {extendTrialMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Extend'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* What the business pays a month, its add-ons, and taking another plan for it */}
      {subData && <TenantPlansPanel tenantId={tenantId} addOns={subData.add_ons ?? []} />}

      {/* Upgrade trials: tenant override, running trial, scheduled change, grant */}
      {subData && <UpgradeTrialTenantPanel tenantId={tenantId} paidPlanCode={subData.upgrade_trial?.base_plan_code ?? subData.plan_code} />}
      <SetupFeeTenantPanel tenantId={tenantId} />

      {/* Support agreements: standard hosting and support plus special support */}
      {subData && <SupportAgreementsPanel tenantId={tenantId} isOneTime={subData.billing_mode === 'one_time' || subData.is_perpetual} />}

      {/* Usage Override */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Usage Metrics</h2>
            {overrideTarget && (
              <Button variant="ghost" size="sm" onClick={() => setOverrideTarget(null)}>
                <X className="h-4 w-4 mr-1" /> Cancel override
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {overrideTarget && (
            <div className="mb-4 p-4 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/10 space-y-3">
              <div className="flex items-start gap-2 text-sm text-amber-700 dark:text-amber-400">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <p>This will overwrite the Redis counter for <strong>{overrideTarget.metricType}</strong>. Use only to correct NATS event loss.</p>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground">New value (current: {overrideTarget.current})</label>
                  <Input type="number" min={0} value={overrideValue} onChange={(e) => setOverrideValue(e.target.value)} placeholder="e.g. 50" className="h-9 rounded-lg" />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs text-muted-foreground">Reason (required for audit trail)</label>
                  <Input value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} placeholder="e.g. NATS backlog caused missed events" className="h-9 rounded-lg" />
                </div>
              </div>
              <Button
                size="sm"
                variant="destructive"
                onClick={handleOverride}
                disabled={!overrideValue || !overrideReason || overrideMutation.isPending}
              >
                {overrideMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
                Confirm Override
              </Button>
            </div>
          )}
          {usageLoading ? (
            <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <div key={i} className="h-10 bg-muted rounded animate-pulse" />)}</div>
          ) : metrics.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Metric</TableHead>
                  <TableHead className="text-right">Used</TableHead>
                  <TableHead className="text-right">Limit</TableHead>
                  <TableHead className="text-right">Period</TableHead>
                  <TableHead className="w-24 text-right pr-4">{''}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metrics.map((m) => (
                  <TableRow key={m.metricType}>
                    <TableCell className="text-sm font-medium">{m.label ?? m.metricType}</TableCell>
                    <TableCell className="text-right tabular-nums">{m.used}</TableCell>
                    <TableCell className="text-right tabular-nums">{m.limit === 0 ? '∞' : m.limit}</TableCell>
                    <TableCell className="text-right text-sm text-muted-foreground">{m.period}</TableCell>
                    <TableCell className="text-right pr-4">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => { setOverrideTarget({ metricType: m.metricType, current: m.used }); setOverrideValue(String(m.used)); }}
                        className="h-7 rounded-lg text-xs"
                      >
                        Override
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">No usage data for this tenant in the current period.</p>
          )}
        </CardContent>
      </Card>

      {/* Paid credit purchases whose credits were never added (credits/reconcile.go). Shown only when there are some. */}
      {!!stuckPurchases?.length && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Paid purchases not granted</h2>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              The tenant paid, but the credits could not be added. Fix the cause in the last error, then grant here.
              Treasury is asked first, so only a paid purchase grants, and it grants once. Don&apos;t add these units by hand
              under Messaging units: a later confirm would add them again.
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Payment</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Attempts</TableHead>
                  <TableHead>First seen</TableHead>
                  <TableHead>Last error</TableHead>
                  <TableHead>
                    <span className="sr-only">Grant</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stuckPurchases.map((p) => {
                  const granting = grantPurchaseMutation.isPending && grantPurchaseMutation.variables?.intentId === p.intent_id;
                  return (
                    <TableRow key={p.intent_id}>
                      <TableCell className="font-mono text-xs">{p.intent_id}</TableCell>
                      <TableCell>
                        <Badge variant={p.status === 'failed' ? 'error' : 'warning'}>
                          {p.status === 'failed' ? 'Gave up' : 'Retrying'}
                        </Badge>
                      </TableCell>
                      <TableCell>{p.attempts}</TableCell>
                      <TableCell className="text-xs">{new Date(p.first_seen_at).toLocaleString()}</TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-xs break-words">{p.last_error || 'None recorded'}</TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          disabled={grantPurchaseMutation.isPending}
                          onClick={() => grantPurchaseMutation.mutate({ tenantId, intentId: p.intent_id })}
                        >
                          {granting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Grant'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Messaging units: SMS and WhatsApp bundle units added without a payment */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Messaging units</h2>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Adds units to the tenant&apos;s bundle balance without a payment, for goodwill or a payment settled outside the system.
            The reason is kept on the ledger. Tenants buy bundles and plans themselves from their billing page.
          </p>
          <div className="grid sm:grid-cols-4 gap-3 items-end">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Service</label>
              <select
                value={grantService}
                onChange={(e) => setGrantService(e.target.value as CreditServiceCode)}
                className="flex h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
              >
                <option value="sms">SMS</option>
                <option value="whatsapp">WhatsApp</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Units</label>
              <Input type="number" min={1} value={grantUnits} onChange={(e) => setGrantUnits(e.target.value)} placeholder="e.g. 500" className="h-9 rounded-lg" />
            </div>
            <div className="space-y-1 sm:col-span-1">
              <label className="text-xs text-muted-foreground">Reason</label>
              <Input value={grantUnitsReason} onChange={(e) => setGrantUnitsReason(e.target.value)} placeholder="Why" className="h-9 rounded-lg" />
            </div>
            <Button
              size="sm"
              onClick={handleGrantUnits}
              disabled={!(Number(grantUnits) > 0) || !grantUnitsReason.trim() || grantUnitsMutation.isPending}
            >
              {grantUnitsMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Add units'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Custom Addons */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">Custom Add-ons</h2>
            <Button size="sm" onClick={() => setShowAddonForm((v) => !v)} className="h-8 rounded-lg">
              <Plus className="h-3.5 w-3.5 mr-1" /> Add
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {showAddonForm && (
            <div className="mb-4 p-4 rounded-xl border border-border space-y-3">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Add-on type</label>
                <select
                  value={addonKind}
                  onChange={(e) => setAddonKind(e.target.value as AddonKind)}
                  className="flex h-9 w-full sm:w-64 rounded-lg border border-input bg-transparent px-3 text-sm"
                >
                  <option value="generic">Generic (custom line item)</option>
                  <option value="email_hosting">Email hosting</option>
                </select>
              </div>

              {addonKind === 'email_hosting' ? (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-primary/5 border border-primary/20 text-sm">
                  <AlertCircle className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <div className="space-y-2">
                    <p className="text-muted-foreground">
                      Email hosting (domain + mailbox licenses) is its own product with a dedicated purchase flow,
                      not a generic add-on — manage it from the Email Hosting page for this tenant.
                    </p>
                    <Link
                      href={`/email-hosting?tenantId=${tenantId}`}
                      className="inline-flex items-center gap-1.5 text-primary font-medium hover:underline"
                    >
                      Open Email Hosting <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Name</label>
                      <Input value={addonForm.name} onChange={(e) => setAddonForm((p) => ({ ...p, name: e.target.value }))} placeholder="Add-on name" className="h-9 rounded-lg" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Unit Price (KES)</label>
                      <Input type="number" min={0} value={addonForm.unitPriceKes} onChange={(e) => setAddonForm((p) => ({ ...p, unitPriceKes: Number(e.target.value) }))} className="h-9 rounded-lg" />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Billing Cycle</label>
                      <select value={addonForm.billingCycle} onChange={(e) => setAddonForm((p) => ({ ...p, billingCycle: e.target.value as any }))} className="flex h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm">
                        <option value="monthly">Monthly</option>
                        <option value="annual">Annual</option>
                        <option value="one_time">One-Time</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Quantity</label>
                      <Input type="number" min={1} value={addonForm.quantity ?? 1} onChange={(e) => setAddonForm((p) => ({ ...p, quantity: Number(e.target.value) }))} className="h-9 rounded-lg" />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={handleCreateAddon} disabled={!addonFormValid || createAddonMutation.isPending}>
                      {createAddonMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save'}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={resetAddonForm}>Cancel</Button>
                  </div>
                </>
              )}
            </div>
          )}
          {addons.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Cycle</TableHead>
                  <TableHead className="text-right">Unit Price</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-16 text-right pr-4">{''}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {addons.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <p className="font-medium text-sm">{a.name}</p>
                      {a.description && <p className="text-xs text-muted-foreground">{a.description}</p>}
                    </TableCell>
                    <TableCell className="text-sm capitalize">{a.billing_cycle.replace('_', '-')}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">KES {a.unit_price_kes.toLocaleString()}</TableCell>
                    <TableCell className="text-right tabular-nums">{a.quantity}</TableCell>
                    <TableCell><Badge variant={a.status === 'active' ? 'success' : 'outline'}>{a.status}</Badge></TableCell>
                    <TableCell className="text-right pr-4">
                      <div className="flex items-center justify-end gap-1">
                        {a.status !== 'active' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 rounded-lg text-xs hover:text-emerald-600"
                            disabled={setAddonStatusMutation.isPending}
                            onClick={() => setAddonStatusMutation.mutate({ tenantId, addonId: a.id, status: 'active' })}
                          >
                            Reactivate
                          </Button>
                        )}
                        {a.status !== 'cancelled' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 rounded-lg text-xs hover:text-amber-600"
                            disabled={setAddonStatusMutation.isPending}
                            onClick={() => { if (confirm(`Cancel add-on "${a.name}"?`)) setAddonStatusMutation.mutate({ tenantId, addonId: a.id, status: 'cancelled' }); }}
                          >
                            Cancel
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 rounded-lg text-xs hover:text-destructive"
                          disabled={deleteAddonMutation.isPending}
                          onClick={() => { if (confirm(`Permanently delete add-on "${a.name}"? This cannot be undone.`)) deleteAddonMutation.mutate({ tenantId, addonId: a.id }); }}
                        >
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">No custom add-ons configured for this tenant.</p>
          )}
        </CardContent>
      </Card>

      {/* Add-on Features */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Add-on Features</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Grant a single feature independent of the tenant&apos;s subscription plan. Once granted,
            the tenant can switch it on for themselves from their own service&apos;s Settings page.
          </p>
        </CardHeader>
        <CardContent>
          {grantableFeatures.length > 0 && (
            <div className="mb-4 p-4 rounded-xl border border-border grid sm:grid-cols-3 gap-3 items-end">
              <div className="space-y-1 sm:col-span-1">
                <label className="text-xs text-muted-foreground">Feature</label>
                <select
                  value={grantFeatureCode}
                  onChange={(e) => setGrantFeatureCode(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-input bg-transparent px-3 text-sm"
                >
                  <option value="">Select a feature...</option>
                  {grantableFeatures.map((f) => (
                    <option key={f.code} value={f.code}>{f.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 sm:col-span-1">
                <label className="text-xs text-muted-foreground">Notes (optional)</label>
                <Input value={grantNotes} onChange={(e) => setGrantNotes(e.target.value)} placeholder="e.g. Sales agreement ref." className="h-9 rounded-lg" />
              </div>
              <Button size="sm" onClick={handleGrantFeature} disabled={!grantFeatureCode || grantFeatureMutation.isPending} className="h-9">
                {grantFeatureMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : <Plus className="h-3.5 w-3.5 mr-1" />}
                Grant
              </Button>
            </div>
          )}
          {featureGrants.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Feature</TableHead>
                  <TableHead>Granted</TableHead>
                  <TableHead>Notes</TableHead>
                  <TableHead className="w-20 text-right pr-4">{''}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {featureGrants.map((g) => {
                  const meta = ADDON_FEATURES.find((f) => f.code === g.feature_code);
                  return (
                    <TableRow key={g.id}>
                      <TableCell>
                        <p className="font-medium text-sm">{meta?.label ?? g.feature_code}</p>
                        {meta?.description && <p className="text-xs text-muted-foreground">{meta.description}</p>}
                      </TableCell>
                      <TableCell className="text-sm">{formatDate(g.granted_at)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{g.notes || '—'}</TableCell>
                      <TableCell className="text-right pr-4">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 rounded-lg text-xs hover:text-destructive"
                          disabled={revokeFeatureMutation.isPending}
                          onClick={() => { if (confirm(`Revoke "${meta?.label ?? g.feature_code}" for this tenant?`)) revokeFeatureMutation.mutate({ tenantId, featureCode: g.feature_code }); }}
                        >
                          Revoke
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">No add-on features granted to this tenant.</p>
          )}
        </CardContent>
      </Card>

      {/* Gift Credits */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Gift Credits</h2>
        </CardHeader>
        <CardContent>
          <div className="flex items-end gap-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Amount (KES)</label>
              <Input type="number" min={1} value={giftAmount} onChange={(e) => setGiftAmount(e.target.value)} placeholder="e.g. 500" className="h-9 rounded-lg w-36" />
            </div>
            <div className="flex-1 space-y-1">
              <label className="text-xs text-muted-foreground">Reason</label>
              <Input value={giftReason} onChange={(e) => setGiftReason(e.target.value)} placeholder="e.g. Goodwill credit for downtime" className="h-9 rounded-lg" />
            </div>
            <Button
              size="sm"
              onClick={handleGiftCredits}
              disabled={!giftAmount || Number(giftAmount) <= 0 || !giftReason || giftMutation.isPending}
            >
              {giftMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Gift Credits'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
