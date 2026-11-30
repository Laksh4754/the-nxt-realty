import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const stagingUrl = 'https://buriavduuvljdkwknrxy.supabase.co';
const listingId = '11111111-1111-4111-8111-111111111111';
const planPath = 'floor-plans/synthetic-plan.pdf';
function syntheticPdf() {
  const stream = 'BT /F1 18 Tf 72 720 Td (Synthetic NXT Floor Plan) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, index) => { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}
const listing = {
  id: listingId, project_name: 'Synthetic Test Property', location: 'Test City', locality: 'Test District', status: 'published',
  configurations: [{ label: '2 BHK', floor_plans: [
    { path: planPath, name: 'Synthetic Plan', type: 'application/pdf', thumbnail_url: `${stagingUrl}/storage/v1/object/public/property-images/floor-plan-previews/synthetic.webp`, visible: true },
    { url: 'https://public.example.com/legacy.pdf', name: 'Legacy public PDF', visible: true }
  ] }],
  floor_plans: [{ url: 'https://public.example.com/old-property-plan.pdf' }],
  gallery_urls: [], image_url: null, amenities: [], project_highlights: []
};

async function prepare(page, result = { data: { signed_url: `${stagingUrl}/storage/v1/object/sign/floor-plan-private/${planPath}?token=synthetic`, expires_in: 300 }, error: null }, property = listing) {
  const signedRequests = [];
  await page.addInitScript(({ result }) => { window.__floorFunctionResult = result; }, { result });
  await page.route('**/config.js', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: `window.NXT_CONFIG={SUPABASE_URL:${JSON.stringify(stagingUrl)},SUPABASE_ANON_KEY:'synthetic-publishable-key',WHATSAPP_NUMBER:'919999999999'};` }));
  await page.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', route => route.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.supabase={createClient:()=>({from:()=>({select(){return this},eq(){return this},single:async()=>({data:${JSON.stringify(property)},error:null})}),functions:{invoke:async(name,options)=>{window.__functionCalls=window.__functionCalls||[];window.__functionCalls.push({name,body:options.body});if(window.__invokeDelay)await new Promise(resolve=>setTimeout(resolve,window.__invokeDelay));const responses=window.__functionResponses||[];return responses.length?responses.shift():window.__floorFunctionResult}}})};`
  }));
  await page.context().route(`${stagingUrl}/storage/v1/object/sign/floor-plan-private/**`, async route => { signedRequests.push(route.request().url()); await route.fulfill({ status: 200, contentType: 'application/pdf', headers: { 'content-disposition': 'attachment; filename="synthetic-plan.pdf"' }, body: syntheticPdf() }); });
  await page.route(`${stagingUrl}/storage/v1/object/public/property-images/**`, route => route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' }));
  await page.context().route('https://wa.me/**', route => route.abort('blockedbyclient'));
  await page.goto(`/property.html?id=${listingId}`);
  return signedRequests;
}

test('shows the selected public preview and only the validated private plan; legacy URLs stay hidden', async ({ page }) => {
  await prepare(page);
  await expect(page.getByRole('heading', { name: 'Floor plans' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'View Floor Plan' })).toBeVisible();
  await expect(page.locator('.floor-plan-preview-thumb')).toBeVisible();
  await expect(page.locator('.floor-plan-preview-thumb')).toHaveCSS('filter', 'none');
  await expect(page.getByText('Legacy public PDF')).toHaveCount(0);
  await expect(page.locator('a[href*="public.example.com"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'View Floor Plan' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Your name')).toHaveAttribute('required', '');
  await expect(dialog.getByLabel('Phone number')).toHaveAttribute('required', '');
  await expect(dialog.getByLabel(/I agree/)).toHaveAttribute('required', '');
  await expect(dialog.locator('input[type="email"]')).toHaveCount(0);
  await expect(dialog.getByRole('link', { name: 'Download Floor Plan' })).toHaveCount(0);
});

test('does not show a download link and closes the reserved tab when the lead endpoint fails', async ({ page }) => {
  await prepare(page, { data: null, error: { message: 'staging synthetic failure' } });
  await page.getByRole('button', { name: 'View Floor Plan' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Your name').fill('Synthetic Visitor');
  await dialog.getByLabel('Phone number').fill('+919876543210');
  await dialog.getByLabel(/I agree/).check();
  const popupPromise = page.waitForEvent('popup');
  await dialog.getByRole('button', { name: /Submit/ }).click();
  const popup = await popupPromise;
  await expect(dialog.getByRole('link', { name: 'Download Floor Plan' })).toHaveCount(0);
  await expect(dialog.getByText(/staging synthetic failure/i)).toBeVisible();
  await expect.poll(() => popup.isClosed()).toBe(true);
});

test('first slow successful submission reserves a tab synchronously and downloads the signed PDF', async ({ page }) => {
  const signedRequests = await prepare(page);
  await page.evaluate(() => { window.__invokeDelay = 500; });
  await page.getByRole('button', { name: 'View Floor Plan' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Your name').fill('Synthetic Visitor');
  await dialog.getByLabel('Phone number').fill('+919876543210');
  await dialog.getByLabel(/I agree/).check();
  const popupPromise = page.waitForEvent('popup');
  const downloadPromise = (async () => { const popup = await popupPromise; return { popup, download: await popup.waitForEvent('download') }; })();
  await dialog.getByRole('button', { name: /Submit/ }).click();
  const { popup, download } = await downloadPromise;
  expect(await page.evaluate(() => window.__functionCalls.length)).toBe(1);
  expect(signedRequests).toHaveLength(1);
  expect(signedRequests[0]).toContain('/storage/v1/object/sign/floor-plan-private/');
  expect(popup.isClosed()).toBe(false);
  expect(download.suggestedFilename()).toBe('synthetic-plan.pdf');
  await expect(dialog.getByText(/request is saved/i)).toBeVisible();
  const backup = dialog.getByRole('link', { name: 'Download Floor Plan' });
  await expect(backup).toBeVisible();
  await expect(dialog.getByRole('link', { name: /Continue on WhatsApp/ })).toHaveAttribute('href', /wa\.me/);
  const waPopupPromise = page.waitForEvent('popup');
  await dialog.getByRole('link', { name: /Continue on WhatsApp/ }).click();
  await (await waPopupPromise).close();
  await expect(backup).toBeVisible();
});

test('an idempotent retry keeps its key and downloads from the reserved tab', async ({ page }) => {
  await prepare(page);
  await page.evaluate(() => { window.__functionResponses = [{ data: null, error: { message: 'synthetic transient failure' } }, window.__floorFunctionResult]; });
  await page.getByRole('button', { name: 'View Floor Plan' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Your name').fill('Synthetic Visitor');
  await dialog.getByLabel('Phone number').fill('+919876543210');
  await dialog.getByLabel(/I agree/).check();
  const firstPopupPromise = page.waitForEvent('popup');
  await dialog.getByRole('button', { name: /Submit/ }).click();
  const firstPopup = await firstPopupPromise;
  await expect(dialog.getByText(/synthetic transient failure/i)).toBeVisible();
  await expect.poll(() => firstPopup.isClosed()).toBe(true);
  const firstRequest = await page.evaluate(() => window.__functionCalls[0]);
  const retryPopupPromise = page.waitForEvent('popup');
  const autoDownloadPromise = (async () => { const popup = await retryPopupPromise; return popup.waitForEvent('download'); })();
  await dialog.getByRole('button', { name: /Submit/ }).click();
  const autoDownload = await autoDownloadPromise;
  expect(autoDownload.suggestedFilename()).toBe('synthetic-plan.pdf');
  const request = await page.evaluate(() => window.__functionCalls[1]);
  expect(request.name).toBe('floor-plan-access');
  expect(request.body.plan_path).toBe(planPath);
  expect(request.body.consent).toBe(true);
  expect(request.body.idempotency_key).toMatch(/^[0-9a-f-]{36}$/i);
  expect(request.body.idempotency_key).toBe(firstRequest.body.idempotency_key);
});

test('backup download remains available and returns a valid PDF', async ({ page }, testInfo) => {
  await prepare(page);
  await page.getByRole('button', { name: 'View Floor Plan' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Your name').fill('Synthetic Visitor');
  await dialog.getByLabel('Phone number').fill('+919876543210');
  await dialog.getByLabel(/I agree/).check();
  const popupPromise = page.waitForEvent('popup');
  const autoDownloadPromise = (async () => { const popup = await popupPromise; return popup.waitForEvent('download'); })();
  await dialog.getByRole('button', { name: /Submit/ }).click();
  await (await autoDownloadPromise).saveAs(testInfo.outputPath('automatic-floor-plan.pdf'));
  const backup = dialog.getByRole('link', { name: 'Download Floor Plan' });
  await expect(backup).toBeVisible();
  await expect(backup).toHaveAttribute('href', new RegExp(stagingUrl.replaceAll('.', '\\.')));
  const backupDownloadPromise = page.waitForEvent('download');
  await backup.click();
  const backupDownload = await backupDownloadPromise;
  await backupDownload.saveAs(testInfo.outputPath('backup-floor-plan.pdf'));
  const pdfBytes = await readFile(testInfo.outputPath('backup-floor-plan.pdf'));
  expect(pdfBytes.subarray(0, 8).toString('ascii')).toBe('%PDF-1.4');
  expect(pdfBytes.includes(Buffer.from('%%EOF'))).toBe(true);
});

const previewProperty = floorPlans => ({
  id: listingId, project_name: 'Synthetic Test Property', title: 'Synthetic Test Property',
  developer_name: null, project_type: 'residential', location: 'Mumbai', locality: 'Test District',
  listing_type: 'New Project', property_type: '2 BHK', price: 0, carpet_area: null, area_unit: 'sq.ft.',
  bedrooms: 2, bathrooms: null, description: '', image_url: null, gallery_urls: [], amenities: [],
  project_highlights: [], possession_status: null, rera_id: null, map_url: null, brochure_url: null,
  video_url: null, virtual_tour_url: null, payment_plan: null, latitude: null, longitude: null,
  status: 'draft', featured: false, configurations: [{ label: '2 BHK', area: '', price: null, bedrooms: 2, floor_plans: floorPlans }]
});

async function prepareAdmin(page, property) {
  await page.route('**/config.js', route => route.fulfill({
    status: 200, contentType: 'application/javascript',
    body: `window.NXT_CONFIG={SUPABASE_URL:${JSON.stringify(stagingUrl)},SUPABASE_ANON_KEY:'synthetic-publishable-key'};`
  }));
  await page.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', route => route.fulfill({
    status: 200, contentType: 'application/javascript', body: `
      window.__uploads=[]; window.__removals=[]; window.__propertyWrites=[];
      const property=${JSON.stringify(property)};
      window.supabase={createClient:()=>({
        auth:{getSession:async()=>({data:{session:{user:{id:'synthetic-admin',email:'admin@example.test'}}},error:null}),onAuthStateChange(){},signOut:async()=>{}},
        rpc:async()=>({data:true,error:null}),
        from(table){const q={select(){return this},eq(){return this},single:async()=>({data:property,error:null}),gte(){return this},limit:async()=>({data:[],error:null}),order(){return table==='properties'?{data:[property],error:null}:{data:[],error:null,limit:async()=>({data:[],error:null})}},update(value){window.__propertyWrites.push(value);return {eq:async()=>({error:null})}},remove(){return this}};return q},
        storage:{from(bucket){return {upload:async(path,file,options)=>{window.__uploads.push({bucket,path,name:file.name,type:file.type,contentType:options.contentType});return {error:null}},getPublicUrl:path=>({data:{publicUrl:${JSON.stringify(stagingUrl)}+'/storage/v1/object/public/'+bucket+'/'+path}}),remove:async(paths)=>{window.__removals.push({bucket,paths});return {error:null}}}}}
      })};`
  }));
  await page.goto('/admin.html');
  await expect(page.locator('#dashboard')).toBeVisible();
  await page.locator(`[data-edit="${listingId}"]`).click();
  await expect(page.locator('#propertyForm')).toBeVisible();
}

test('replaces a configuration preview publicly while preserving every saved PDF and preview object', async ({ page }) => {
  const existingPlans = [
    { path: 'floor-plans/first.pdf', name: 'First', type: 'application/pdf', thumbnail_url: `${stagingUrl}/storage/v1/object/public/property-images/floor-plan-previews/first.png`, visible: true },
    { path: 'floor-plans/second.pdf', name: 'Second', type: 'application/pdf', thumbnail_url: `${stagingUrl}/storage/v1/object/public/property-images/floor-plan-previews/second.png`, visible: true }
  ];
  await prepareAdmin(page, previewProperty(existingPlans));
  const pdfInput = page.locator('[data-k="floor_plan_files"]');
  await expect(pdfInput).not.toHaveAttribute('multiple', '');
  await pdfInput.setInputFiles({ name: 'extra.pdf', mimeType: 'application/pdf', buffer: syntheticPdf() });
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.locator('#saveMessage')).toContainText(/remove the existing floor plan/i);
  expect(await page.evaluate(() => window.__uploads)).toHaveLength(0);

  await pdfInput.setInputFiles([]);
  await page.locator('[data-k="floor_plan_preview"]').setInputFiles({
    name: 'replacement.png', mimeType: 'image/png',
    buffer: Buffer.from(await page.evaluate(async () => { const canvas=document.createElement('canvas'); canvas.width=2; canvas.height=2; const ctx=canvas.getContext('2d'); ctx.fillRect(0,0,2,2); const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png')); return Array.from(new Uint8Array(await blob.arrayBuffer())); }))
  });
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.locator('#saveMessage')).toContainText('Project saved successfully.');
  const uploads = await page.evaluate(() => window.__uploads);
  expect(uploads).toHaveLength(1);
  expect(uploads[0]).toMatchObject({ bucket: 'property-images', name: 'replacement.png', type: 'image/png', contentType: 'image/png' });
  expect(uploads[0].path).toMatch(/^floor-plan-previews\/[0-9a-f-]+\.png$/i);
  const savedPlans = await page.evaluate(() => window.__propertyWrites.at(-1).configurations[0].floor_plans);
  expect(savedPlans.map(plan => plan.path)).toEqual(['floor-plans/first.pdf', 'floor-plans/second.pdf']);
  expect(savedPlans.every(plan => plan.thumbnail_url === `${stagingUrl}/storage/v1/object/public/property-images/${uploads[0].path}`)).toBe(true);
  expect(await page.evaluate(() => window.__removals)).toHaveLength(0);
});

test('uploads one private PDF and its separately selected public preview for a new configuration plan', async ({ page }) => {
  await prepareAdmin(page, previewProperty([]));
  const webpBytes = Buffer.from(await page.evaluate(async () => {
    const canvas = document.createElement('canvas'); canvas.width = 2; canvas.height = 2;
    canvas.getContext('2d').fillRect(0, 0, 2, 2);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp'));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }));
  await page.locator('[data-k="floor_plan_files"]').setInputFiles({ name: 'synthetic-plan.pdf', mimeType: 'application/pdf', buffer: syntheticPdf() });
  await page.locator('[data-k="floor_plan_preview"]').setInputFiles({
    name: 'synthetic-preview.webp', mimeType: 'image/webp',
    buffer: webpBytes
  });
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.locator('#saveMessage')).toContainText('Project saved successfully.');
  const uploads = await page.evaluate(() => window.__uploads);
  expect(uploads).toHaveLength(2);
  expect(uploads.find(upload => upload.bucket === 'floor-plan-private')).toMatchObject({ name: 'synthetic-plan.pdf', contentType: 'application/pdf' });
  expect(uploads.find(upload => upload.bucket === 'floor-plan-private').path).toMatch(/^floor-plans\/[0-9a-f-]+\.pdf$/i);
  expect(uploads.find(upload => upload.bucket === 'property-images')).toMatchObject({ name: 'synthetic-preview.webp', type: 'image/webp', contentType: 'image/webp' });
  expect(uploads.find(upload => upload.bucket === 'property-images').path).toMatch(/^floor-plan-previews\/[0-9a-f-]+\.webp$/i);
  const savedPlans = await page.evaluate(() => window.__propertyWrites.at(-1).configurations[0].floor_plans);
  expect(savedPlans).toHaveLength(1);
  expect(savedPlans[0].path).toBe(uploads.find(upload => upload.bucket === 'floor-plan-private').path);
  expect(savedPlans[0].thumbnail_url).toBe(`${stagingUrl}/storage/v1/object/public/property-images/${uploads.find(upload => upload.bucket === 'property-images').path}`);
  expect(await page.evaluate(() => window.__removals)).toHaveLength(0);
});

test('rejects preview images with a mismatched signature or a size over 8 MB before upload', async ({ page }) => {
  await prepareAdmin(page, previewProperty([]));
  const previewInput = page.locator('[data-k="floor_plan_preview"]');
  await previewInput.setInputFiles({ name: 'not-an-image.png', mimeType: 'image/png', buffer: Buffer.from('not a PNG image') });
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.locator('#saveMessage')).toContainText(/does not match its declared image type/i);
  expect(await page.evaluate(() => window.__uploads)).toHaveLength(0);

  await previewInput.setInputFiles({
    name: 'oversized.png', mimeType: 'image/png',
    buffer: Buffer.concat([Buffer.from('iVBORw0KGgo=', 'base64'), Buffer.alloc(8 * 1024 * 1024)])
  });
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.locator('#saveMessage')).toContainText(/12 bytes to 8 MB/i);
  expect(await page.evaluate(() => window.__uploads)).toHaveLength(0);
});


test('clears previous floor-plan actions when opening a different resource dialog', async ({ page }) => {
  await prepare(page, undefined, { ...listing, brochure_url: 'https://example.test/brochure.pdf' });
  await page.getByRole('button', { name: 'View Floor Plan' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Your name').fill('Synthetic Visitor');
  await dialog.getByLabel('Phone number').fill('+919876543210');
  await dialog.getByLabel(/I agree/).check();
  const popupPromise = page.waitForEvent('popup');
  const downloadPromise = (async () => { const popup = await popupPromise; return popup.waitForEvent('download'); })();
  await dialog.getByRole('button', { name: /Submit/ }).click();
  await downloadPromise;
  await dialog.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('button', { name: 'Download brochure' }).click();
  await expect(dialog.locator('#floorPlanResultActions a')).toHaveCount(0);
});

test('shows a truthful backup instruction when the browser blocks the automatic download', async ({ page }) => {
  await prepare(page);
  await page.evaluate(() => { window.open = () => null; });
  await page.getByRole('button', { name: 'View Floor Plan' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Your name').fill('Synthetic Visitor');
  await dialog.getByLabel('Phone number').fill('+919876543210');
  await dialog.getByLabel(/I agree/).check();
  await dialog.getByRole('button', { name: /Submit/ }).click();
  await expect(dialog.getByText(/browser blocked the automatic download/i)).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Download Floor Plan' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Refresh download link' })).toBeVisible();
});

test('refreshes an expired backup URL with the same idempotency key', async ({ page }) => {
  await prepare(page);
  await page.evaluate(({ stagingUrl, planPath }) => {
    window.__functionResponses = [
      window.__floorFunctionResult,
      { data: { signed_url: `${stagingUrl}/storage/v1/object/sign/floor-plan-private/${planPath}?token=refreshed`, expires_in: 300 }, error: null }
    ];
  }, { stagingUrl, planPath });
  await page.getByRole('button', { name: 'View Floor Plan' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Your name').fill('Synthetic Visitor');
  await dialog.getByLabel('Phone number').fill('+919876543210');
  await dialog.getByLabel(/I agree/).check();
  const firstPopup = page.waitForEvent('popup');
  const firstDownload = (async () => { const popup = await firstPopup; return popup.waitForEvent('download'); })();
  await dialog.getByRole('button', { name: /Submit/ }).click();
  await firstDownload;
  const firstRequest = await page.evaluate(() => window.__functionCalls[0]);
  const secondPopup = page.waitForEvent('popup');
  const secondDownload = (async () => { const popup = await secondPopup; return popup.waitForEvent('download'); })();
  await dialog.getByRole('button', { name: 'Refresh download link' }).click();
  await secondDownload;
  const secondRequest = await page.evaluate(() => window.__functionCalls[1]);
  expect(secondRequest.body.idempotency_key).toBe(firstRequest.body.idempotency_key);
  await expect(dialog.getByRole('link', { name: 'Download Floor Plan' })).toHaveAttribute('href', /token=refreshed/);
});

test('preserves legacy and hidden plans without previews when saving listing edits', async ({ page }) => {
  const legacy = { path: 'floor-plans/legacy.jpg', name: 'Legacy record', visible: true };
  const hidden = { path: 'floor-plans/hidden.pdf', name: 'Hidden plan', type: 'application/pdf', visible: false, thumbnail_url: null };
  await prepareAdmin(page, previewProperty([legacy, hidden]));
  await page.locator('input[name="project_name"]').fill('Updated Synthetic Property');
  await page.getByRole('button', { name: 'Save project' }).click();
  await expect(page.locator('#saveMessage')).toContainText('Project saved successfully.');
  const saved = await page.evaluate(() => window.__propertyWrites.at(-1).configurations[0].floor_plans);
  expect(saved).toEqual(expect.arrayContaining([expect.objectContaining(legacy), expect.objectContaining(hidden)]));
});
