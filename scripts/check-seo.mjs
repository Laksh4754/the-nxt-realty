import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const home = read('index.html');
const property = read('property.html');
const propertyJs = read('property.js');
const robots = read('robots.txt');
const sitemap = read('sitemap.xml');
const privacy = read('privacy-policy.html');

assert.match(home, /<link rel="canonical" href="https:\/\/the-nxt-realty\.vercel\.app\/">/, 'homepage canonical URL must match the selected production host');
assert.match(home, /property="og:title"/, 'homepage Open Graph title is required');
const orgSchema = home.match(/<script type="application\/ld\+json" id="nxt-organization-schema">([\s\S]*?)<\/script>/);
assert.ok(orgSchema, 'homepage RealEstateAgent JSON-LD is required');
assert.equal(JSON.parse(orgSchema[1])['@type'], 'RealEstateAgent', 'homepage schema must be valid JSON-LD');
assert.match(property, /rel="canonical"/, 'property template needs a canonical placeholder');
assert.match(propertyJs, /new URL\('https:\/\/the-nxt-realty\.vercel\.app\/property\.html'\)/, 'published property pages must use the selected production canonical host, including on Vercel previews');
assert.match(propertyJs, /canonical\.searchParams\.set\('id'/, 'published property pages must set a unique canonical URL');
assert.match(propertyJs, /nxt-property-schema/, 'property page must generate structured data after a published listing loads');
assert.match(propertyJs, /noindex,follow/, 'missing or unavailable listings must be noindexed');
assert.match(privacy, /rel="canonical"/, 'privacy page needs a canonical URL');
assert.match(robots, /Sitemap:\s*https:\/\/the-nxt-realty\.vercel\.app\/sitemap\.xml/, 'robots.txt must advertise the sitemap');
assert.match(robots, /Disallow:\s*\/admin\.html/, 'admin page must remain excluded from crawling');
assert.match(sitemap, /<urlset[^>]+sitemaps\.org\/schemas\/sitemap\/0\.9/, 'sitemap XML must have a valid urlset');
console.log('SEO checks passed: canonicals, social metadata, JSON-LD, noindex handling, robots and sitemap structure.');
