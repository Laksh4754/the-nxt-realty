# Brokerage transparency and Google Ads policy remediation

This change is a review-only follow-up to PR #10. The owner confirms that The NXT Realty operates as an independent brokerage and already has permission from the respective builders/developers to market the listings currently published on the website. The existing website's brokerage disclosure was uncertain.

## Changes in this branch

- Add a clear independent-brokerage explanation to the homepage.
- Add a project-page disclosure distinguishing The NXT Realty from the developer/owner, and identify the developer by its supplied listing field when present.
- Explain in the privacy policy that an enquiry may be coordinated with the relevant developer or sales representative to respond to the user's request.
- Add a restrained, visible disclosure style consistent with the existing site.

## Important limits and owner checks

- The NXT Realty's permission to market the currently listed projects is based on the owner's confirmation. This checklist does not impose a written-agreement requirement as a condition of advertising.
- Keep each listing within the scope of the permission already granted. If the project, campaign channel, creative assets or marketing arrangement changes, confirm that the existing permission covers the change.
- Be prepared to explain the genuine brokerage relationship and identify the relevant developer/contact if Google requests clarification. Do not describe The NXT Realty as the developer, owner, official project website, authorised channel partner or exclusive partner unless that specific status is accurate.
- Verify each advertised project's developer identity, current price/availability, configuration, possession claims, project RERA details and any applicable agent-registration/advertising requirements against authoritative records.
- The privacy policy now describes the enquiry fields, project-enquiry coordination, configured Supabase/Vercel services, WhatsApp handoff and the actual optional analytics event fields. Its analytics wording deliberately does not call session-based events anonymous.
- Before release, the owner must verify that day-to-day access controls, enquiry sharing, retention/deletion handling and the listed service providers match actual operations. Keep a working privacy contact available and respond to access/correction/deletion requests.
- No RERA registration number, business legal entity, office address, email or developer endorsement has been invented.

## Google Ads suspension handling

- Google's first appeal was unsuccessful. The 3 December 2026 response states that the account remains suspended for "Unacceptable business practices" and invites another appeal with detailed information and additional information not included in the first appeal.
- Do not create another Google Ads account while this account is suspended; Google's response warns that a new account may also be suspended.
- This PR is website transparency work only. It does not guarantee reinstatement and does not change the Google Ads account.
- Do not launch ads until account reinstatement, billing/account eligibility, destination review, conversion tracking, and project-specific advertising permissions are verified.

## Release safety

- Separate branch stacked on SEO PR #10: `seo/full-upgrade-20261204`.
- Preview and review only.
- No merge, production deployment, Supabase/database change, or Google Ads account action was performed.
