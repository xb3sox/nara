/**
 * Offer-submission API contract (#65) — the merchant intake shape for the
 * target stack, as an executable, CI-pinned validator.
 *
 * Contract-only in the sandbox slice (ADR-008): no route is wired, nothing
 * here touches the network or the DB. The target-stack handler imports this
 * module as its single source of truth so the documented contract
 * (docs/MERCHANT-API.md) and the enforced one can never drift.
 *
 * Design rules:
 * - Strict key sets at every level: unknown keys are rejected (`unknown_key`),
 *   which is also the anti-PII rule — merchant identity travels in the auth
 *   header (target stack), never in the body, so identity-shaped keys
 *   (email/phone/contact) simply cannot pass validation.
 * - Honest errors: every rejection carries a stable machine-mappable code +
 *   JSON path; nothing is silently defaulted or dropped.
 * - Pure functions: the retailer directory (slug → allowed offer-URL hosts)
 *   and clock are injected, so tests (and CI) are deterministic.
 */

/** Contract version — mirrored in docs/MERCHANT-API.md; bump on any breaking change. */
export const CONTRACT_VERSION = "2026-12";

/** Single-market honesty: SAR only until the GCC expansion (#9). */
export const SUBMISSION_CURRENCIES = ["SAR"] as const;

/** Upper bound: rejects fat-fingered prices before they ever hit a catalogue. */
export const MAX_PRICE = 1_000_000;

/** Clock-skew tolerance for verifiedAt (merchant server vs nara server). */
export const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;

export type Availability = "in_stock" | "out_of_stock" | "preorder";
export type IdentifierType = "slug" | "gtin";

const AVAILABILITIES: ReadonlySet<string> = new Set(["in_stock", "out_of_stock", "preorder"]);
const IDENTIFIER_TYPES: ReadonlySet<string> = new Set(["slug", "gtin"]);

/** Product slug shape — same convention as the catalogue (seed-controlled kebab-case). */
const SLUG_RE = /^[a-z0-9-]{1,128}$/;
/** Retailer slug shape — bounded variant of the same convention. */
const RETAILER_SLUG_RE = /^[a-z0-9-]{1,64}$/;
/** GTIN: 8 (EAN-8), 12 (UPC-A), 13 (EAN-13) or 14 (GTIN) digits. */
const GTIN_RE = /^(?:\d{8}|\d{12}|\d{13}|\d{14})$/;

/** Validated, normalized submission — the only shape the intake side accepts. */
export type ValidatedSubmission = {
  retailerSlug: string;
  product: { identifier: string; identifierType: IdentifierType };
  offer: {
    price: number;
    currency: "SAR";
    availability: Availability;
    url: string;
    /** Normalized to UTC ISO-8601. */
    verifiedAt: string;
  };
  /** Server-side commercial fact only (ADR-007): normalized to null when absent,
   *  never re-serialized to any client payload. */
  commission: number | null;
};

export type SubmissionErrorCode =
  | "invalid_type"
  | "unknown_key"
  | "invalid_retailer"
  | "invalid_identifier"
  | "invalid_price"
  | "invalid_currency"
  | "invalid_availability"
  | "invalid_url"
  | "invalid_verified_at"
  | "invalid_commission";

export type SubmissionError = {
  code: SubmissionErrorCode;
  /** JSON path of the offending field (e.g. "offer.price"). */
  path: string;
  /** Stable English message — localizable client-side by code, never by text. */
  message: string;
};

export type ValidationResult =
  | { ok: true; value: ValidatedSubmission }
  | { ok: false; errors: SubmissionError[] };

/**
 * Retailer directory — slug → hostnames allowed in `offer.url`.
 * Target stack: verified domains captured at merchant onboarding.
 * Sandbox: injected (seed-controlled), so no test or caller reaches for a DB.
 */
export type RetailerDirectory = Readonly<Record<string, readonly string[]>>;

export type ValidationContext = {
  retailers: RetailerDirectory;
  now?: Date;
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Validate an offer submission body against the contract. Collects every
 *  violation (not fail-fast) so merchants can fix a payload in one round trip. */
export function validateOfferSubmission(input: unknown, ctx: ValidationContext): ValidationResult {
  const errors: SubmissionError[] = [];
  const err = (code: SubmissionErrorCode, path: string, message: string) =>
    errors.push({ code, path, message });

  if (!isPlainObject(input)) {
    return {
      ok: false,
      errors: [{ code: "invalid_type", path: "$", message: "body must be a JSON object" }],
    };
  }

  // Strict top-level key set. `commission` is the only optional key; everything
  // else — including any identity/PII field — is rejected as unknown.
  const TOP_KEYS = new Set(["retailerSlug", "product", "offer", "commission"]);
  for (const k of Object.keys(input)) {
    if (!TOP_KEYS.has(k)) err("unknown_key", k, `unknown field "${k}" — identity travels in the Authorization header, never the body`);
  }

  // retailerSlug
  const retailerSlug = input.retailerSlug;
  if (typeof retailerSlug !== "string" || !RETAILER_SLUG_RE.test(retailerSlug)) {
    err("invalid_retailer", "retailerSlug", "must be a kebab-case retailer slug (1–64 chars)");
  } else if (!(retailerSlug in ctx.retailers)) {
    err("invalid_retailer", "retailerSlug", `retailer "${retailerSlug}" is not onboarded`);
  }

  // product
  const product = input.product;
  if (!isPlainObject(product)) {
    err("invalid_type", "product", "must be an object");
  } else {
    for (const k of Object.keys(product)) {
      if (k !== "identifier" && k !== "identifierType")
        err("unknown_key", `product.${k}`, `unknown field "${k}"`);
    }
    const identifierType = product.identifierType;
    if (typeof identifierType !== "string" || !IDENTIFIER_TYPES.has(identifierType)) {
      err("invalid_identifier", "product.identifierType", "must be \"slug\" or \"gtin\"");
    }
    const identifier = product.identifier;
    if (typeof identifier !== "string" || identifier.length === 0 || identifier.length > 128) {
      err("invalid_identifier", "product.identifier", "must be a non-empty string (≤ 128 chars)");
    } else if (identifierType === "slug" && !SLUG_RE.test(identifier)) {
      err("invalid_identifier", "product.identifier", "slug identifiers are lowercase kebab-case");
    } else if (identifierType === "gtin" && !GTIN_RE.test(identifier)) {
      err("invalid_identifier", "product.identifier", "gtin identifiers are 8, 12, 13 or 14 digits");
    } else if (identifierType !== "slug" && identifierType !== "gtin") {
      // identifier shape is only checkable once the type is known — if the type
      // itself was invalid the error above already covers it.
    }
  }

  // offer
  const offer = input.offer;
  if (!isPlainObject(offer)) {
    err("invalid_type", "offer", "must be an object");
  } else {
    const OFFER_KEYS = new Set(["price", "currency", "availability", "url", "verifiedAt"]);
    for (const k of Object.keys(offer)) {
      if (!OFFER_KEYS.has(k)) err("unknown_key", `offer.${k}`, `unknown field "${k}"`);
    }

    const price = offer.price;
    if (typeof price !== "number" || !Number.isFinite(price) || price <= 0 || price > MAX_PRICE) {
      err("invalid_price", "offer.price", `must be a number in (0, ${MAX_PRICE}] SAR`);
    } else if (Math.abs(price * 100 - Math.round(price * 100)) > 1e-6) {
      // Epsilon comparison: 149.99 * 100 is 14998.999… in float — a naive
      // isInteger would misreject it, while 149.999 (diff 0.9) must fail.
      err("invalid_price", "offer.price", "at most 2 decimal places (halalas)");
    }

    const currency = offer.currency;
    if (typeof currency !== "string" || !(SUBMISSION_CURRENCIES as readonly string[]).includes(currency)) {
      err("invalid_currency", "offer.currency", `must be one of: ${SUBMISSION_CURRENCIES.join(", ")}`);
    }

    const availability = offer.availability;
    if (typeof availability !== "string" || !AVAILABILITIES.has(availability)) {
      err("invalid_availability", "offer.availability", "must be \"in_stock\", \"out_of_stock\" or \"preorder\"");
    }

    const url = offer.url;
    let host: string | null = null;
    if (typeof url !== "string" || url.length === 0 || url.length > 500) {
      err("invalid_url", "offer.url", "must be an https URL (≤ 500 chars)");
    } else {
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        parsed = null as unknown as URL;
      }
      if (!parsed || parsed.protocol !== "https:") {
        err("invalid_url", "offer.url", "must be an https URL");
      } else {
        host = parsed.hostname;
      }
    }

    const verifiedAt = offer.verifiedAt;
    let verifiedIso: string | null = null;
    if (typeof verifiedAt !== "string") {
      err("invalid_verified_at", "offer.verifiedAt", "must be an ISO-8601 timestamp string");
    } else {
      const t = Date.parse(verifiedAt);
      if (Number.isNaN(t)) {
        err("invalid_verified_at", "offer.verifiedAt", "must be an ISO-8601 timestamp string");
      } else {
        const now = ctx.now ?? new Date();
        if (t > now.getTime() + MAX_FUTURE_SKEW_MS) {
          err("invalid_verified_at", "offer.verifiedAt", "cannot be more than 5 minutes in the future");
        } else {
          verifiedIso = new Date(t).toISOString();
        }
      }
    }

    // Domain binding — only checkable when retailer + URL both parsed.
    if (host && typeof retailerSlug === "string" && retailerSlug in ctx.retailers) {
      const allowed = ctx.retailers[retailerSlug];
      if (!allowed.includes(host)) {
        err("invalid_url", "offer.url", `host "${host}" is not a verified domain for retailer "${retailerSlug}"`);
      }
    }
  }

  // commission — optional; normalized to null when absent (ADR-007: server-side fact).
  const hasCommission = "commission" in input && input.commission !== undefined;
  let commission: number | null = null;
  if (hasCommission && input.commission !== null) {
    const c = input.commission;
    if (typeof c !== "number" || !Number.isFinite(c) || c < 0 || c > 1) {
      err("invalid_commission", "commission", "must be a fraction in [0, 1] or null (= no affiliate relationship)");
    } else {
      commission = c;
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  // Re-extract the validated pieces (type-checker needs the narrowing).
  const p = input.product as Record<string, unknown>;
  const o = input.offer as Record<string, unknown>;
  return {
    ok: true,
    value: {
      retailerSlug: retailerSlug as string,
      product: {
        identifier: p.identifier as string,
        identifierType: p.identifierType as IdentifierType,
      },
      offer: {
        price: o.price as number,
        currency: "SAR",
        availability: o.availability as Availability,
        url: o.url as string,
        verifiedAt: new Date(Date.parse(o.verifiedAt as string)).toISOString(),
      },
      commission,
    },
  };
}

/**
 * Demo-regime intake record (#65, ADR-005/ADR-008): every submission that
 * enters the sandbox is quarantined as demo data. `isDemo: true` is a
 * server-side fact — it is not read from (or settable by) the submission
 * body, which strict validation already rejects.
 */
export type IntakeRecord = {
  submission: ValidatedSubmission;
  /** Forced true — client input can never unset it. */
  isDemo: true;
  /** Server receive time (UTC ISO-8601). */
  receivedAt: string;
};

export function buildIntakeRecord(submission: ValidatedSubmission, now: Date): IntakeRecord {
  return { submission, isDemo: true, receivedAt: now.toISOString() };
}
