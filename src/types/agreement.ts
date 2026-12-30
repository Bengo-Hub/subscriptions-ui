/** The plan agreement as the server builds it: a schedule of the company's own plan and the general terms. */
export interface AgreementDocument {
  format: number;
  terms_version: string;
  provider: AgreementParty;
  customer: AgreementParty;
  plan_code: string;
  plan_name: string;
  price: number;
  currency: string;
  billing_cycle: string;
  plan: AgreementRow[];
  charges: { item: string; amount: string; when: string }[];
  notes: string[];
  included: { name: string; items: string[] }[];
  limits: AgreementRow[];
  terms: string;
}

export interface AgreementParty {
  name: string;
  lines: string[] | null;
}

export interface AgreementRow {
  label: string;
  value: string;
}

/** An accepted agreement in a list, without its text. */
export interface AcceptedAgreement {
  id: string;
  accepted_at: string;
  signer_name: string;
  signer_title: string;
  signer_email: string;
  terms_version: string;
  plan_code: string;
  plan_name: string;
  price: number;
  currency: string;
  billing_cycle: string;
  source: 'dashboard' | 'checkout';
  document_sha256: string;
  mailed_at?: string;
}

/** Why the company is asked to accept: never accepted, or the terms, plan or price changed. */
export type AgreementReason = 'first' | 'terms' | 'plan' | 'price';

export interface AgreementState {
  status: 'waiting' | 'accepted' | 'not_needed';
  reason?: AgreementReason;
  terms_version: string;
  plan_code?: string;
  plan_name?: string;
  price: number;
  currency?: string;
  accepted_id?: string;
  last?: AcceptedAgreement;
}

export interface AgreementView {
  state: AgreementState;
  document: AgreementDocument;
  document_sha256: string;
  /** The sentence the signer ticks. */
  statement: string;
  /** Set once this agreement is accepted. */
  acceptance?: AcceptedAgreement;
  /** Only an admin of the company itself may accept, never the platform owner. */
  can_accept: boolean;
}

/** A plan about to be bought. Without it the agreement is about the plan the company has. */
export interface AgreementCheckout {
  planCode: string;
  billingCycle: string;
}

export interface AcceptAgreementInput {
  plan_code?: string;
  billing_cycle?: string;
  document_sha256: string;
  full_name: string;
  job_title: string;
  authorised: boolean;
}

/** A row of the platform owner's list. */
export interface AgreementCompany extends AgreementState {
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  subscription_status: string;
}

export interface TermsSettings {
  version: string;
  content: string;
  /** True when the platform owner published an own text. */
  custom: boolean;
  default_version: string;
  default_content: string;
}

/** The provider's details printed on every agreement. */
export interface AgreementProvider {
  name?: string;
  registration_number?: string;
  address?: string;
  email?: string;
  phone?: string;
  website?: string;
  logo_url?: string;
  brand_color?: string;
}

export interface Paged<T> {
  data: T[];
  total: number;
  limit: number;
  page: number;
  hasMore: boolean;
}
