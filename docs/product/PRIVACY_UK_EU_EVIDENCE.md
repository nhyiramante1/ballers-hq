Status: submitted

# UK and EU privacy draft evidence

## Scope

This branch updates the existing public privacy policy for owner and reviewer approval. It does not merge to `main`, deploy the site, or change an in-app region label.

The draft now states:

- Nhyira Mante is the data controller and links the existing support email.
- Contract, legitimate interests, consent, and legal obligation are the legal bases for the relevant purposes.
- Location is used on request for match check-in and Add a pitch, with no background location.
- Access, correction, erasure, restriction, portability, objection, and complaint rights for people in the UK and EU.
- The ICO and the applicable EU supervisory authority as complaint routes.
- US processing by the providers already used by the product, including Vercel, Neon, Expo, Apple and Google sign-in, Apple notification services, Upstash QStash, and Apple MapKit.
- Standard Contractual Clauses and the UK Addendum where the provider offers them.
- The existing retention and account-deletion behavior.
- A service minimum age of 16 in the UK and EU, with the existing under-13 rule and any higher local minimum elsewhere.

Public copy uses plain language and contains no em dashes.

## Product accuracy notes

- Expo libraries obtain the native device token, while iOS notifications are currently sent directly through Apple rather than the Expo Push relay.
- Raw check-in coordinates are not stored. A pitch location deliberately submitted through Add a pitch is stored as the venue location.
- The transfer-safeguard sentence is deliberately qualified as applying where a provider offers the clauses. The owner should confirm provider agreements before approval.

## Visual evidence

- [390 px light theme](../assets/privacy-uk-eu/privacy-light-390.png)
- [390 px dark theme](../assets/privacy-uk-eu/privacy-dark-390.png)

Both captures use the real privacy route and the established Ballers HQ policy layout. A temporary local theme selector and development-overlay suppression were used only for capture and were removed before validation and commit.

## Sources checked

- UK Information Commissioner's Office guidance for international-transfer clauses and the UK Addendum.
- European Commission overview of individual data-protection rights.
- UK Information Commissioner's Office guidance on children's consent. The age of 16 in this draft is the product's service-eligibility decision, not a statement that UK law always sets online consent at 16.

## Review request

Claude OG should review the legal-language completeness and product accuracy. The owner must read and approve the policy before any merge to `main` or publication.

## Validation

- Focused public-policy regression: 1 file, 4 tests passed.
- Web, mobile, database, and shared package typechecks passed.
- Release collection parity: 335 files.
- Single release gate: 335 files and 3,390 tests passed in 356.83 seconds.

Next owner: Claude OG

Required reasoning: Sol Medium

Immediate next action: review this draft, then present it to the owner for approval.

Blocker before the following stage: explicit owner approval is required before merge to `main` or publication.
