import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = { window: { NXT_CONFIG: {} } };
vm.runInNewContext(fs.readFileSync(path.join(root, 'config.js'), 'utf8'), sandbox, { timeout: 1000 });
const config = sandbox.window.NXT_CONFIG || {};
const supabaseUrl = process.env.SUPABASE_URL || config.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY || config.SUPABASE_ANON_KEY;
const siteUrl = (process.env.SITE_URL || 'https://the-nxt-realty.vercel.app').replace(/\/$/, '');
if (!supabaseUrl || !anonKey || /PASTE_|sb_secret|service_role/i.test(anonKey)) {
  throw new Error('A Supabase project URL and publishable/anon key are required. No service-role key is accepted.');
}
const endpoint = new URL('/rest/v1/published_property_details', supabaseUrl);
endpoint.search = new URLSearchParams({ select: 'id,created_at', status: 'eq.published', order: 'created_at.desc' }).toString();
const response = await fetch(endpoint, { headers: { apikey: anonKey, Authorization: 'Bearer ' + anonKey, Accept: 'application/json' } });
if (!response.ok) throw new Error('Published listings could not be read (HTTP ' + response.status + '). Sitemap was not overwritten.');
const listings = await response.json();
if (!Array.isArray(listings)) throw new Error('Unexpected published listings response. Sitemap was not overwritten.');
const xml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const urls = [
  { loc: siteUrl + '/', priority: '1.0', changefreq: 'weekly' },
  { loc: siteUrl + '/privacy-policy.html', priority: '0.2', changefreq: 'yearly' },
  ...listings.filter(item => /^[0-9a-f-]{36}$/i.test(String(item.id || ''))).map(item => ({
    loc: siteUrl + '/property.html?id=' + encodeURIComponent(item.id),
    lastmod: item.created_at && !Number.isNaN(Date.parse(item.created_at)) ? new Date(item.created_at).toISOString().slice(0, 10) : null,
    priority: '0.8', changefreq: 'weekly'
  }))
];
const unique = [...new Map(urls.map(item => [item.loc, item])).values()];
const body = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  unique.map(item => '  <url><loc>' + xml(item.loc) + '</loc>' +
    (item.lastmod ? '<lastmod>' + item.lastmod + '</lastmod>' : '') +
    '<changefreq>' + item.changefreq + '</changefreq><priority>' + item.priority + '</priority></url>').join('\n') +
  '\n</urlset>\n';
fs.writeFileSync(path.join(root, 'sitemap.xml'), body, 'utf8');
console.log('Sitemap generated with ' + unique.length + ' public URLs (' + listings.length + ' published listing records received).');
