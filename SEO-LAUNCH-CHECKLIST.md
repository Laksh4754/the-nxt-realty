# NXT Realty SEO + SXO release checklist

This checklist is specific to the current Vercel deployment target: https://the-nxt-realty.vercel.app/.

## Implemented in this branch

- Homepage canonical URL, Open Graph and Twitter summary metadata.
- Homepage RealEstateAgent JSON-LD using only the business name, site URL, description and service areas already shown on the website.
- Property detail pages update their title, description, canonical URL, Open Graph fields and WebPage JSON-LD after a published record is retrieved.
- Missing IDs and unavailable/unpublished property records are marked noindex,follow.
- Privacy page canonical and social metadata.
- Sitemap generator reads only the public published_property_details view with the public Supabase publishable/anon key.
- SEO validation is part of npm run check.

## Generate the sitemap

Run this after publishing or unpublishing listings and before the corresponding site deployment:

\`\`\`bash
npm run seo:sitemap
\`\`\`

The generator reads the existing config.js values by default. CI or a local environment may override them with SUPABASE_URL, SUPABASE_ANON_KEY, and SITE_URL. Use only the publishable/anon key; never use a service-role or secret key. The generator refuses to overwrite the existing sitemap if the Supabase request fails.

The current property URL format remains property.html?id=<uuid>. Clean slug URLs are intentionally not introduced in this release because the current database and static Vercel routing do not establish a stable slug field or route resolver. Do not add rewrites until slug uniqueness, redirects and published-record resolution are designed and tested.

## Business information required before public claims are added

The repository does not currently establish the following facts. Do not publish placeholders or inferred values as credentials:

- The NXT Realty's legal business name/type and official correspondence address.
- Official business email and customer privacy contact.
- MahaRERA real estate agent registration number, registered holder/entity, validity and proof of authority to advertise under that registration.
- Whether any specific channel-partner relationships are documented.
- A business logo file suitable for structured data and social sharing.

Once verified, add the appropriate details consistently to the footer, contact page, privacy notice and structured data. Do not imply that the brokerage itself is registered merely because an individual agent may hold a registration.

## MahaRERA and listing review

Before publishing or advertising each listing, confirm the current project registration status and number on the official MahaRERA source, the advertiser/agent registration details required for the material, and any applicable QR-code or advertisement requirements. Keep evidence and the verification date with the listing record. Never infer project registration from a builder name or marketing brochure.

## Search and local landing pages

- Verify the Vercel property domain in Google Search Console.
- Submit https://the-nxt-realty.vercel.app/sitemap.xml after deployment.
- Inspect the homepage and a published property URL with URL Inspection; confirm Google can render the page and sees the final metadata and JSON-LD.
- Check Search Console indexing and enhancement reports after recrawling.
- Create individual Mumbai, Navi Mumbai, Thane, Kalyan, Dombivli, Ambernath and Badlapur landing pages only when each page can offer genuinely distinct local information and a useful set of live listings. Avoid thin doorway pages.
- Keep page titles, descriptions, headings, project facts and images accurate and specific. Do not add fake ratings, reviews, prices, availability or proximity claims.

## SXO and conversion checks still required

- Test enquiry and WhatsApp flows on desktop and mobile.
- Review image dimensions, compression, alt text and Core Web Vitals on real deployed pages.
- Confirm consent choices and analytics event delivery against the live database.
- Configure GA4 only after choosing an account/property and documenting consent behaviour. Do not install duplicate analytics tags.
- Review form clarity, keyboard navigation, focus states, contrast and mobile layout.
- Review the privacy policy with the business and qualified counsel; it remains a draft until the real contact, retention and processing details are confirmed.

## Release safety

This branch is review-only. Do not merge or deploy production until the pull request checks pass, the owner verifies the missing business details, the sitemap is regenerated against production published listings, and a preview deployment is reviewed.
