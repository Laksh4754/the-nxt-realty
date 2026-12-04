(() => {
  const cfg = window.NXT_CONFIG || {};
  const ready = window.supabase && cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY;
  const db = ready ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
  const id = new URLSearchParams(location.search).get('id');
  const root = document.querySelector('#propertyDetail');
  const robotsMeta = document.querySelector('meta[name="robots"]');
  // Keep the page out of search until a published listing is confirmed.
  if (robotsMeta) robotsMeta.setAttribute('content', 'noindex,follow');
  const wa = (cfg.WHATSAPP_NUMBER || '').replace(/\D/g, '');
  const year = document.querySelector('#year');
  if (year) year.textContent = new Date().getFullYear();

  const menuToggle = document.querySelector('#propertyMenuToggle');
  const mainNav = document.querySelector('#propertyMainNav');
  if (menuToggle && mainNav) {
    menuToggle.addEventListener('click', () => {
      const open = mainNav.classList.toggle('open');
      menuToggle.setAttribute('aria-expanded', String(open));
      menuToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
    });
    mainNav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => {
      mainNav.classList.remove('open');
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Open navigation');
    }));
  }

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Never turn null/blank optional database values into a relative URL such as /null.
  const safeUrl = value => {
    if (typeof value !== 'string' || !value.trim() || /^(null|undefined)$/i.test(value.trim())) return null;
    try { const u = new URL(value.trim(), location.href); return ['http:', 'https:'].includes(u.protocol) ? u.href : null; }
    catch { return null; }
  };
  const money = n => {
    if (n === null || n === undefined || n === '') return 'Price on request';
    n = Number(n); if (!Number.isFinite(n)) return 'Price on request';
    return n >= 1e7 ? `₹${(n / 1e7).toFixed(2).replace(/\.00$/, '')} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(2).replace(/0$/, '').replace(/\.$/, '')} L` : `₹${n.toLocaleString('en-IN')}`;
  };
  const waLink = p => `https://wa.me/${wa}?text=${encodeURIComponent(`Hello The NXT Realty, I am interested in ${p.project_name || p.title || 'this project'} in ${p.locality || p.location || ''}. Please share details and arrange a site visit.`)}`;
  const heroSummary = value => {
    const description = String(value ?? '').trim().replace(/\s+/g, ' ');
    if (!description) return 'Discover this property with The NXT Realty.';
    const firstSentence = description.match(/^.*?[.!?](?=\s|$)/)?.[0] || description;
    if (firstSentence.length <= 180) return firstSentence;
    return `${firstSentence.slice(0, 177).replace(/\s+\S*$/, '')}…`;
  };
  const resourceAction = (url, label) => url
    ? `<button class="btn btn-outline resource-access-btn" type="button" data-resource-url="${esc(url)}" data-resource-label="${esc(label)}">${esc(label)} ↗</button>`
    : '';
  const safePlanPath = path => typeof path === 'string' && /^floor-plans\/[A-Za-z0-9._/-]+\.pdf$/i.test(path) && !path.includes('..') && !path.includes('\\');
  const safePreview = value => {
    const url = safeUrl(value);
    if (!url) return null;
    try { const parsed = new URL(url), projectOrigin = cfg.SUPABASE_URL ? new URL(cfg.SUPABASE_URL).origin : null; return parsed.origin === projectOrigin && parsed.pathname.includes('/storage/v1/object/public/property-images/floor-plan-previews/') ? url : null; }
    catch { return null; }
  };

  function render(p) {
    const images = [...new Set([...(Array.isArray(p.gallery_urls) ? p.gallery_urls : []), p.image_url].map(safeUrl).filter(Boolean))].slice(0, 8);
    const configs = Array.isArray(p.configurations) ? p.configurations : [];
    const amenities = Array.isArray(p.amenities) ? p.amenities : [];
    const highlights = Array.isArray(p.project_highlights) ? p.project_highlights : [];
    // Legacy project-level public floor-plan URLs are intentionally ignored.
    const plans = configs.flatMap(configuration => (Array.isArray(configuration.floor_plans) ? configuration.floor_plans : [])
      .filter(plan => plan && plan.type === 'application/pdf' && plan.visible !== false && safePlanPath(plan.path))
      .map(plan => ({ ...plan, configuration: configuration.label || 'Configuration' })));
    const map = safeUrl(p.map_url) || (p.latitude !== null && p.latitude !== undefined && p.longitude !== null && p.longitude !== undefined && Number.isFinite(Number(p.latitude)) && Number.isFinite(Number(p.longitude)) ? `https://www.google.com/maps?q=${encodeURIComponent(p.latitude)},${encodeURIComponent(p.longitude)}` : null);
    const brochure = safeUrl(p.brochure_url), video = safeUrl(p.video_url), tour = safeUrl(p.virtual_tour_url);
    const propertyName = p.project_name || p.title || 'Property';
    const propertyLocation = p.locality || p.location || 'Mumbai Metropolitan Region';
    document.title = `${propertyName} in ${propertyLocation} | The NXT Realty`;
    const canonical = new URL('https://the-nxt-realty.vercel.app/property.html');
    canonical.searchParams.set('id', String(p.id));
    const canonicalHref = canonical.href;
    const setMeta = (selector, attribute, value) => {
      let node = document.head.querySelector(selector);
      if (!node) { node = document.createElement('meta'); document.head.append(node); }
      node.setAttribute(attribute, value);
    };
    const pageDescription = `${propertyName} in ${propertyLocation}. ${heroSummary(p.description)} Contact The NXT Realty for current availability and a site visit.`.slice(0, 320);
    let canonicalNode = document.head.querySelector('link[rel="canonical"]');
    if (!canonicalNode) { canonicalNode = document.createElement('link'); canonicalNode.rel = 'canonical'; document.head.append(canonicalNode); }
    canonicalNode.href = canonicalHref;
    setMeta('meta[name="description"]', 'content', pageDescription);
    setMeta('meta[property="og:title"]', 'content', document.title);
    setMeta('meta[property="og:description"]', 'content', pageDescription);
    setMeta('meta[property="og:url"]', 'content', canonicalHref);
    setMeta('meta[property="og:type"]', 'content', 'article');
    setMeta('meta[name="twitter:card"]', 'content', 'summary_large_image');
    setMeta('meta[name="twitter:title"]', 'content', document.title);
    setMeta('meta[name="twitter:description"]', 'content', pageDescription);
    if (images[0]) setMeta('meta[name="twitter:image"]', 'content', images[0]);
    if (images[0]) setMeta('meta[property="og:image"]', 'content', images[0]);
    const oldSchema = document.getElementById('nxt-property-schema');
    if (oldSchema) oldSchema.remove();
    const schema = {
      '@context': 'https://schema.org', '@type': 'WebPage',
      name: document.title, description: pageDescription, url: canonicalHref,
      about: { '@type': 'Thing', name: propertyName, description: String(p.description || pageDescription).slice(0, 1000) },
      ...(images[0] ? { primaryImageOfPage: { '@type': 'ImageObject', url: images[0] } } : {}),
      ...(p.locality || p.location ? { contentLocation: { '@type': 'Place', name: propertyLocation, address: { '@type': 'PostalAddress', addressLocality: propertyLocation, addressRegion: 'Maharashtra', addressCountry: 'IN' } } } : {})
    };
    const schemaNode = document.createElement('script');
    schemaNode.type = 'application/ld+json'; schemaNode.id = 'nxt-property-schema';
    schemaNode.textContent = JSON.stringify(schema); document.head.append(schemaNode);
    const meta = document.querySelector('meta[name="description"]');
    if (meta) {
      const summary = heroSummary(p.description);
      meta.content = `${propertyName} in ${propertyLocation}. ${summary} Contact The NXT Realty for current availability and a site visit.`.slice(0, 320);
    }

    root.innerHTML = `
      <section class="project-hero"><div class="project-hero-copy"><p class="eyebrow">${esc(p.locality || p.location)} · ${esc(p.listing_type || 'Property')}</p><h1>${esc(p.project_name || p.title || 'Property')}</h1><p>${esc(heroSummary(p.description))}</p><div class="project-hero-meta"><span>${esc(p.developer_name || '')}</span><span>${esc(p.possession_status || '')}</span><span>${esc(p.rera_id || '')}</span></div><a class="btn btn-gold" href="${waLink(p)}" target="_blank" rel="noopener">Enquire / book a site visit ↗</a></div><div class="project-hero-image">${images[0] ? `<img src="${esc(images[0])}" alt="${esc(p.project_name)}" loading="eager">` : '<div class="gallery-placeholder">Project images coming soon</div>'}</div></section>
      ${images.length > 1 ? `<section class="project-gallery">${images.slice(1).map((u, i) => `<img src="${esc(u)}" alt="${esc(p.project_name)} image ${i + 2}" loading="lazy">`).join('')}</section>` : ''}
      <aside class="brokerage-disclosure property-brokerage-disclosure"><strong>About The NXT Realty:</strong> The NXT Realty is an independent real-estate brokerage, not the developer or owner of this project. We help buyers make enquiries and coordinate site visits with the developer or its sales representatives. <span>${p.developer_name ? `Developer: ${esc(p.developer_name)}. ` : ''}Project details, pricing, availability and specifications should be confirmed with the respective developer.</span></aside>
      <section class="project-content-grid"><div class="project-main"><h2>About the project</h2><p>${esc(p.description || 'Contact our team for complete project information.')}</p>
      ${highlights.length ? `<h2>Project highlights</h2><div class="project-highlight-grid">${highlights.map(x => `<div>${esc(x)}</div>`).join('')}</div>` : ''}
      ${configs.length ? `<h2>Configurations & pricing</h2><div class="configuration-cards">${configs.map(c => `<article class="configuration-card"><span>${esc(c.label || 'Configuration')}</span><strong>${c.price ? money(c.price) : 'Price on request'}</strong><small>${esc(c.area || 'Area on request')}${c.bedrooms ? ` · ${esc(c.bedrooms)} bedrooms` : ''}</small><a href="${waLink({ ...p, project_name: `${p.project_name || p.title} ${c.label || ''}` })}" target="_blank" rel="noopener">Enquire for this configuration ↗</a></article>`).join('')}</div>` : `<h2>Property details</h2><div class="detail-spec-grid"><div><small>Configuration</small><strong>${esc(p.property_type || 'Contact for details')}</strong></div><div><small>Carpet area</small><strong>${esc(p.carpet_area ? `${p.carpet_area} ${p.area_unit || 'sq.ft.'}` : 'On request')}</strong></div><div><small>Asking price</small><strong>${money(p.price)}</strong></div></div>`}
      ${amenities.length ? `<h2>Amenities & lifestyle</h2><div class="amenity-list">${amenities.map(a => `<span>${esc(a)}</span>`).join('')}</div>` : ''}
      ${p.payment_plan ? `<h2>Payment plan</h2><p>${esc(p.payment_plan)}</p>` : ''}
      ${plans.length ? `<h2>Floor plans</h2><div class="floor-plan-grid">${plans.map((plan, i) => { const preview = safePreview(plan.thumbnail_url); return `<article class="floor-plan-card"><div class="floor-plan-preview">${preview ? `<img class="floor-plan-preview-thumb" src="${esc(preview)}" alt="" aria-hidden="true">` : '<div class="plan-blur-art" aria-hidden="true"><i></i><i></i><i></i></div>'}<span class="plan-preview-overlay">FLOOR PLAN PREVIEW</span></div><div class="floor-plan-caption"><div><strong>${esc(plan.name || `Floor plan ${i + 1}`)}</strong><small>${esc(plan.configuration)}</small></div><button class="view-floor-plan" type="button" data-plan-path="${esc(plan.path)}" data-plan-name="${esc(plan.name || `Floor plan ${i + 1}`)}" data-plan-config="${esc(plan.configuration)}">View Floor Plan</button></div></article>`; }).join('')}</div>` : ''}
      ${video || tour ? `<h2>Explore the project</h2><div class="project-link-list">${resourceAction(video, 'Watch project video')}${resourceAction(tour, 'Open virtual tour')}</div>` : ''}
      ${brochure ? `<h2>Project brochure</h2><div class="project-link-list">${resourceAction(brochure, 'Download brochure')}</div>` : ''}
      ${map ? `<h2>Location & connectivity</h2><div class="project-link-list">${resourceAction(map, 'View project location on Google Maps')}</div>` : ''}
      <p class="detail-disclaimer">Prices, availability, carpet areas, amenities, possession dates, approvals and RERA details are subject to verification and change. Please independently verify all information before making a decision.</p></div>
      <aside class="detail-enquire"><h3>Interested in this project?</h3><p>Speak with our team or request a site visit.</p><a class="btn btn-gold" target="_blank" rel="noopener" href="${waLink(p)}">Enquire on WhatsApp ↗</a><a class="btn btn-navy" href="index.html#contact">Request a callback</a>${p.rera_id ? `<small class="rera-note">RERA: ${esc(p.rera_id)}</small>` : ''}</aside></section>
      <dialog class="resource-gate-dialog" id="resourceGateDialog" aria-labelledby="resourceGateTitle"><form id="resourceGateForm" class="resource-gate-form"><button class="resource-gate-close" type="button" aria-label="Close dialog">×</button><p class="eyebrow">PROJECT INFORMATION</p><h2 id="resourceGateTitle">Access project details</h2><p class="resource-gate-copy">Please share your details and agree to be contacted by The NXT Realty to access <strong id="resourceGateLabel">this resource</strong>.</p><label>Your name <input name="name" autocomplete="name" required maxlength="120" placeholder="Enter your name"></label><label>Phone number <input name="phone" type="tel" inputmode="tel" autocomplete="tel" required pattern="[+0-9()\\s-]{8,18}" maxlength="18" placeholder="+91 98765 43210"></label><label class="resource-gate-consent"><input name="consent" type="checkbox" required> I agree that The NXT Realty may use my details to respond to this request.</label><p class="resource-gate-note" id="resourceGateNote" role="status" aria-live="polite"></p><div id="floorPlanResultActions" class="floor-plan-result-actions"></div><button class="btn btn-gold resource-gate-submit" type="submit">Submit & access resource ↗</button></form></dialog>`;

    const gate = root.querySelector('#resourceGateDialog');
    const gateForm = root.querySelector('#resourceGateForm');
    const gateNote = root.querySelector('#resourceGateNote');
    const gateLabel = root.querySelector('#resourceGateLabel');
    let pendingResource = null;
    root.querySelectorAll('.view-floor-plan').forEach(button => button.addEventListener('click', () => {
      if (!safePlanPath(button.dataset.planPath)) return;
      pendingResource = { privatePlan: true, path: button.dataset.planPath, name: button.dataset.planName, configuration: button.dataset.planConfig, label: `${button.dataset.planName} (${button.dataset.planConfig})`, idempotencyKey: crypto.randomUUID() };
      gateLabel.textContent = pendingResource.label;
      gateNote.textContent = '';
      root.querySelector('#floorPlanResultActions').replaceChildren();
      gateForm.reset(); gateForm.querySelector('[type="submit"]').hidden = false; gateForm.querySelector('[type="submit"]').textContent = 'Submit & access resource ↗'; gateForm.querySelector('[name="name"]').readOnly = false; gateForm.querySelector('[name="phone"]').readOnly = false; gate.showModal();
    }));
    root.querySelectorAll('.resource-access-btn').forEach(button => button.addEventListener('click', () => {
      pendingResource = { url: button.dataset.resourceUrl, label: button.dataset.resourceLabel || 'this resource' };
      gateLabel.textContent = pendingResource.label;
      gateNote.textContent = '';
      root.querySelector('#floorPlanResultActions').replaceChildren();
      gateForm.reset();
      gateForm.querySelector('[type="submit"]').hidden = false;
      gateForm.querySelector('[type="submit"]').textContent = 'Submit & access resource ↗';
      gateForm.querySelector('[name="name"]').readOnly = false;
      gateForm.querySelector('[name="phone"]').readOnly = false;
      gate.showModal();
    }));
    root.querySelector('.resource-gate-close')?.addEventListener('click', () => gate.close());
    gate?.addEventListener('cancel', event => { if (gateForm.querySelector('[type="submit"]').disabled) event.preventDefault(); });
    gate?.addEventListener('click', event => { if (event.target === gate && !gateForm.querySelector('[type="submit"]').disabled) gate.close(); });
    gateForm?.addEventListener('submit', async event => {
      event.preventDefault();
      if (!pendingResource || !gateForm.reportValidity()) return;
      const fd = new FormData(gateForm);
      if (fd.get('consent') !== 'on') { gateNote.textContent = 'Please provide consent to continue.'; return; }
      if (!db) { gateNote.textContent = 'We cannot verify your request right now. Please try again later.'; return; }
      const name = String(fd.get('name') || '').trim(), phone = String(fd.get('phone') || '').trim();
      if (!name || !phone) return;
      const submit = gateForm.querySelector('[type="submit"]');
      submit.disabled = true;
      root.querySelector('.resource-gate-close').disabled = true;
      gateNote.textContent = 'Saving your request securely…';
      let reservedDownloadWindow = null;
      try {
        if (pendingResource.privatePlan) {
          // Reserve a browser window while the submit still has a user gesture.
          reservedDownloadWindow = window.open('about:blank', '_blank');
          const { data, error } = await db.functions.invoke('floor-plan-access', { body: { property_id: p.id, plan_path: pendingResource.path, configuration: pendingResource.configuration, name, phone, consent: true, idempotency_key: pendingResource.idempotencyKey } });
          if (error || !data?.signed_url) {
            let message = error?.message || 'The download link was not returned.';
            try { const response = error?.context; const body = response?.clone ? await response.clone().json() : null; if (body?.error) message = body.error; } catch { /* Keep the SDK message when no response body is available. */ }
            if (/request has been saved/i.test(message)) {
              gateForm.querySelector('[name="name"]').readOnly = true;
              gateForm.querySelector('[name="phone"]').readOnly = true;
              submit.textContent = 'Retry download';
            }
            throw new Error(message);
          }
          const actions = root.querySelector('#floorPlanResultActions');
          actions.replaceChildren();
          const download = document.createElement('a'); download.href = data.signed_url; download.download = ''; download.rel = 'noopener'; download.className = 'floor-plan-download'; download.textContent = 'Download Floor Plan'; actions.append(download);
          if (wa) { const message = `Hello The NXT Realty, I requested the ${pendingResource.name} for ${pendingResource.configuration} at ${p.project_name || p.title || 'this project'}. Please share more details.`; const handoff = document.createElement('a'); handoff.href = `https://wa.me/${wa}?text=${encodeURIComponent(message)}`; handoff.target = '_blank'; handoff.rel = 'noopener'; handoff.className = 'floor-plan-whatsapp'; handoff.textContent = 'Continue on WhatsApp (optional) ↗'; actions.append(handoff); }
          if (reservedDownloadWindow && !reservedDownloadWindow.closed) {
            gateNote.textContent = 'Thank you. Your request is saved. Your download is opening; use the backup button if needed.';
            reservedDownloadWindow.location.href = data.signed_url;
            reservedDownloadWindow = null;
          } else {
            gateNote.textContent = 'Your request is saved, but this browser blocked the automatic download. Use the backup button below. You can refresh the link if it expires.';
          }
          gateForm.querySelector('[name="name"]').readOnly = true;
          gateForm.querySelector('[name="phone"]').readOnly = true;
          submit.hidden = false;
          submit.textContent = 'Refresh download link';
          return;
        }
        reservedDownloadWindow = window.open('about:blank', '_blank');
        const { error } = await db.from('leads').insert({
          name, phone, requirement: 'Project information',
          preferred_location: p.locality || p.location || null,
          message: `Requested ${pendingResource.label} for ${p.project_name || p.title || 'this project'}.`,
          source: 'property_resource', consent: true, status: 'new'
        });
        if (error) throw error;
        gateNote.textContent = 'Thank you. Your details are saved. Opening the requested resource…';
        if (reservedDownloadWindow && !reservedDownloadWindow.closed) { reservedDownloadWindow.location.href = pendingResource.url; reservedDownloadWindow = null; gate.close(); }
        else {
          const link = document.createElement('a');
          link.href = pendingResource.url; link.target = '_blank'; link.rel = 'noopener';
          link.className = 'resource-gate-fallback'; link.textContent = `Tap here to open ${pendingResource.label}`;
          gateNote.append(' ', link);
        }
      } catch (error) {
        if (reservedDownloadWindow && !reservedDownloadWindow.closed) reservedDownloadWindow.close();
        console.error('Resource access lead failed', error);
        gateNote.textContent = error?.message || 'We could not save your details. Please try again; the resource has not been opened.';
      } finally { submit.disabled = false; root.querySelector('.resource-gate-close').disabled = false; }
    });
  }

  async function load() {
    if (!id) { root.textContent = 'No property was selected.'; return; }
    if (!db) { root.textContent = 'Project details are temporarily unavailable. Please contact The NXT Realty.'; return; }
    try {
      const { data: p, error } = await db.from('published_property_details').select('*').eq('id', id).eq('status', 'published').single();
      if (error || !p) { root.textContent = 'This project is unavailable or has been removed.'; return; }
      if (robotsMeta) robotsMeta.setAttribute('content', 'index,follow');
      render(p);
    } catch (e) { console.error('Project load failed', e); root.textContent = 'We could not load this project. Please try again later.'; }
  }
  load();
})();
