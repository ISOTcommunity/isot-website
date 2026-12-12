/* ISOT App — Client Core, Auth Guard, Geometry Generator & Helper API
 * Stack: Standalone Vanilla JS + Supabase Client
 */

/* eslint-disable no-unused-vars */

const ISOT_CONFIG = {
  SUPABASE_URL: 'https://ywmdaekblhabyajzusfm.supabase.co',
  SUPABASE_ANON_KEY:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl3bWRhZWtibGhhYnlhanp1c2ZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODcxNDM2NDYsImV4cCI6MjEwMjcxOTY0Nn0.PyMpTzffZ12j1HoheuRQMYH8d0WvfYkLXGfd1wJXTWw',
};

const isConfigured = () =>
  !ISOT_CONFIG.SUPABASE_URL.startsWith('REPLACE_') &&
  !ISOT_CONFIG.SUPABASE_ANON_KEY.startsWith('REPLACE_');

const db = isConfigured() && window.supabase
  ? window.supabase.createClient(ISOT_CONFIG.SUPABASE_URL, ISOT_CONFIG.SUPABASE_ANON_KEY)
  : null;

/* Double-tap zoom is prevented by `touch-action: manipulation` in app.css, which
 * also removes the tap delay. A touchend handler used to do it too, by cancelling
 * any tap within 300ms of the previous one — which also swallowed the second tap
 * of every quick double press on a stepper, a like, or a +/- control. */

/* ---------------------------------------------------------------
 * PWA Home Screen Installation Analytics & Detection
 * ------------------------------------------------------------- */
(function initPwaInstallTracking() {
  // 1. Detect if running as installed standalone app from Home Screen
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  
  if (isStandalone && !localStorage.getItem('pwa_launch_logged')) {
    localStorage.setItem('pwa_launch_logged', Date.now());
    if (typeof gtag === 'function') {
      gtag('event', 'pwa_home_screen_launch', { event_category: 'PWA', event_label: 'Launched from Home Screen' });
    }
    if (window.va) {
      window.va('event', { name: 'pwa_home_screen_launch' });
    }
  }

  // 2. Track when user clicks "Add to Home Screen" prompt in browser
  window.addEventListener('appinstalled', (evt) => {
    localStorage.setItem('pwa_installed_timestamp', Date.now());
    console.log('🎉 PWA successfully installed to Home Screen!');
    
    if (typeof gtag === 'function') {
      gtag('event', 'pwa_installed', { event_category: 'PWA', event_label: 'App Added to Home Screen' });
    }
    if (window.va) {
      window.va('event', { name: 'pwa_installed' });
    }
  });
})();

/* ---------------------------------------------------------------
 * Member accent
 *
 * Seven options, all from ISOT Colour System v2.2 — a picker is not a licence to
 * go off-palette.
 *
 * Each carries its own text colour, because white does not survive on most of them:
 * white on Vivid Green measures 1.95:1 and on Yellow 1.7:1, against the 4.5:1 that
 * button text at this size needs. `on` is picked by measured contrast, not by eye.
 * ------------------------------------------------------------- */
// Keys are ids stored in profiles.accent and whitelisted by a CHECK constraint
// (supabase/020_member_accent.sql), so they stay as they were; what each key paints
// moved to Colour System v2.2. `orchid` is the default and now paints Violet; `sky`
// paints Orange, the one v2.2 colour the old seven had no slot for.
//   hex   the fill              text  the accent as text on the Night Blue ground
//   hover the pressed fill      on    text colour on the fill
// Every `text` passes 4.5:1 on --bg-raised; every `on` passes 4.5:1 on its `hex`.
const ACCENTS = {
  orchid:  { name: 'Violet',   hex: '#7F4AFF', text: '#B191FF', hover: '#6A36F0', on: '#FFFFFF' },
  magenta: { name: 'Magenta',  hex: '#E03CF5', text: '#E76AF7', hover: '#E55BF6', on: '#0E0F14' },
  blue:    { name: 'Blue',     hex: '#3D7BFF', text: '#79A3FF', hover: '#5B8FFF', on: '#0E0F14' },
  sky:     { name: 'Orange',   hex: '#F55D21', text: '#F88255', hover: '#F77644', on: '#0E0F14' },
  amber:   { name: 'Yellow',   hex: '#FFB81F', text: '#FFB81F', hover: '#FFC23F', on: '#0E0F14' },
  coral:   { name: 'Coral',    hex: '#FF5A3C', text: '#FF7359', hover: '#FF7359', on: '#0E0F14' },
  green:   { name: 'Green',    hex: '#1FD47F', text: '#1FD47F', hover: '#42DB93', on: '#0E0F14' },
};

const DEFAULT_ACCENT = 'orchid';
const ACCENT_KEY = 'isot_accent';

function rgbaFrom(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/* Text on a surface: lift a colour toward white until it passes 4.5:1 on that surface.
 * The default palette already passes, so on Night Blue nothing moves. Lighter grounds
 * (Amber, Green) are where this earns its keep. */
function lumOf(h) {
  const c = [1, 3, 5].map(i => {
    const v = parseInt(h.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function contrastOf(a, b) {
  const [hi, lo] = [lumOf(a), lumOf(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
function legibleOn(hex, bg, min = 4.6) {
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const c = mixHex(hex, '#FFFFFF', t);
    if (contrastOf(c, bg) >= min) return c;
  }
  return '#FFFFFF';
}
function currentRaised() { return window.__isotRaised || '#26325D'; }

/** Paint an accent. Only keys in ACCENTS are honoured — the value lands in a CSS
 *  custom property, so an unchecked string would reach the renderer. */
function applyAccent(key) {
  const a = ACCENTS[key] || ACCENTS[DEFAULT_ACCENT];
  const r = document.documentElement.style;
  r.setProperty('--accent', a.hex);
  r.setProperty('--accent-hover', a.hover);
  r.setProperty('--on-accent', a.on);
  const text = legibleOn(a.text, currentRaised());
  window.__isotAccentText = a.text;
  r.setProperty('--orchid', text);
  r.setProperty('--pink', text);               // historical name: the accent as text
  r.setProperty('--pink-glow', rgbaFrom(a.hex, 0.28));
  return a;
}

/** Applied before first paint, straight from localStorage. Waiting for auth would
 *  flash the default colour on every page load. */
(function initAccent() {
  let saved = null;
  try { saved = localStorage.getItem(ACCENT_KEY); } catch (e) { /* private mode */ }
  applyAccent(saved && ACCENTS[saved] ? saved : DEFAULT_ACCENT);
})();

/* ---------------------------------------------------------------
 * Member ground (background colour)
 *
 * Six options, each the Night tier of an ISOT Colour System v2.2 family, so the
 * picker stays on-palette. Every surface is derived from the chosen Night exactly as
 * app.css derives it from Night Blue: card = Night 6% toward Off-white, raised = 11%.
 * Night Blue keeps its hand-set hexes, so the default is byte-for-byte what shipped.
 * Text tokens are lifted per ground until they clear 4.5:1 on --bg-raised (legibleOn); the
 * default ground moves nothing.
 * Keys are stored in profiles.ground (supabase/067_member_ground.sql).
 * ------------------------------------------------------------- */
const GROUNDS = {
  blue:    { name: 'Night Blue',    night: '#0C1A4A', darker: '#0D142C' },
  violet:  { name: 'Night Violet',  night: '#1D1050' },
  magenta: { name: 'Night Magenta', night: '#3B0A4A' },
  coral:   { name: 'Night Coral',   night: '#3D1109' },
  amber:   { name: 'Night Amber',   night: '#3A2405' },
  green:   { name: 'Night Green',   night: '#06382A' },
};
const DEFAULT_GROUND = 'blue';
const GROUND_KEY = 'isot_ground';

function mixHex(a, b, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** Paint a ground. Only keys in GROUNDS are honoured (see applyAccent). */
function applyGround(key) {
  const g = GROUNDS[key] || GROUNDS[DEFAULT_GROUND];
  const n = g.night;
  const card = mixHex(n, '#F6F7F9', 0.06);
  const raised = mixHex(n, '#F6F7F9', 0.11);
  const darker = g.darker || mixHex(n, '#000000', 0.45);
  const r = document.documentElement.style;
  r.setProperty('--bg-dark', n);
  r.setProperty('--bg-darker', darker);
  r.setProperty('--bg-card', card);
  r.setProperty('--bg-raised', raised);
  r.setProperty('--surface-glass', rgbaFrom(card, 0.78));
  r.setProperty('--nav-glass', rgbaFrom(n, 0.78));

  // Text tokens follow the surface they sit on.
  window.__isotRaised = raised;
  r.setProperty('--text-muted', legibleOn('#B0B5C5', raised));
  r.setProperty('--text-dim', legibleOn('#A6ACBE', raised));
  r.setProperty('--text-dark', legibleOn('#9DA3B7', raised));
  r.setProperty('--red', legibleOn('#FF7359', raised));
  if (window.__isotAccentText) {
    const t = legibleOn(window.__isotAccentText, raised);
    r.setProperty('--orchid', t);
    r.setProperty('--pink', t);
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', n);
  return g;
}

/** Applied before first paint, from localStorage, for the same reason as the accent. */
(function initGround() {
  let saved = null;
  try { saved = localStorage.getItem(GROUND_KEY); } catch (e) { /* private mode */ }
  if (saved && GROUNDS[saved] && saved !== DEFAULT_GROUND) applyGround(saved);
})();

async function saveGround(key) {
  if (!GROUNDS[key]) return { ok: false, error: 'Unknown colour' };
  applyGround(key);
  try { localStorage.setItem(GROUND_KEY, key); } catch (e) { /* private mode */ }

  const id = window.__isotProfileId;
  if (!db || !id) return { ok: true, synced: false };
  const { error } = await db.from('profiles').update({ ground: key }).eq('id', id);
  if (error) {
    console.warn('ground did not sync:', error.message);
    return { ok: true, synced: false, error: error.message };
  }
  return { ok: true, synced: true };
}

/** Save the member's choice. Writes through to the profile so it follows them to
 *  another device, and caches locally so the next page load paints it immediately. */
async function saveAccent(key) {
  if (!ACCENTS[key]) return { ok: false, error: 'Unknown colour' };

  applyAccent(key);
  try { localStorage.setItem(ACCENT_KEY, key); } catch (e) { /* private mode */ }

  const id = window.__isotProfileId;
  if (!db || !id) return { ok: true, synced: false };

  const { error } = await db.from('profiles').update({ accent: key }).eq('id', id);
  if (error) {
    // The local choice still stands; say plainly that it did not sync.
    console.warn('accent did not sync:', error.message);
    return { ok: true, synced: false, error: error.message };
  }
  return { ok: true, synced: true };
}

/* ---------------------------------------------------------------
 * Identity Palette for Deterministic Geometry Avatars
 * ------------------------------------------------------------- */
/* ISOT Colour System v2.2 (21 Sep 2026), Deep and Vivid tiers. Soft and Night are
 * left out: an avatar is a small mark on a Night Blue ground and has to stand off it. */
const IDENTITY_PALETTE = [
  '#1B4CAD', // Deep Blue
  '#3D7BFF', // Vivid Blue
  '#4C1FC7', // Deep Violet
  '#7F4AFF', // Violet
  '#9E02B6', // Deep Magenta
  '#E03CF5', // Vivid Magenta
  '#AA2709', // Deep Coral
  '#FF5A3C', // Vivid Coral
  '#C9801A', // Deep Amber
  '#FFB81F', // Yellow
  '#0D7A44', // Deep Green
  '#F55D21', // Orange
];

/* Relative luminance, for picking the initial's colour on a split avatar. */
function luminanceOf(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

/* The initial crosses both halves, so it takes whichever of White / Black has the
 * better WORST contrast across the two, rather than white with a shadow under it. */
function initialColourFor(c1, c2) {
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const l1 = luminanceOf(c1), l2 = luminanceOf(c2), lk = luminanceOf('#0E0F14');
  const w = Math.min(ratio(1, l1), ratio(1, l2));
  const k = Math.min(ratio(lk, l1), ratio(lk, l2));
  return w >= k ? '#FFFFFF' : '#0E0F14';
}

/**
 * Renders user photo avatar if profile.avatar_url exists, otherwise renders crisp centered Initials / User Icon
 */
function renderUserAvatarHtml(profile, size = 44) {
  const s = size;
  const name = profile ? (profile.full_name || 'Member') : 'Member';
  const initial = name.trim().charAt(0).toUpperCase() || 'M';
  const code = profile ? (profile.member_code || 'ISOT-2026') : 'ISOT-2026';

  if (profile && profile.avatar_url) {
    return `<img src="${escapeHtml(profile.avatar_url)}" alt="${escapeHtml(name)}" style="width:${s}px;height:${s}px;border-radius:50%;object-fit:cover;border:1.5px solid var(--pink);display:block;flex-shrink:0;" />`;
  }

  // Deterministic color selection from Identity Palette
  let hash = 0;
  for (let i = 0; i < code.length; i++) {
    hash = (hash << 5) - hash + code.charCodeAt(i);
    hash |= 0;
  }
  const index = Math.abs(hash) % IDENTITY_PALETTE.length;
  const color1 = IDENTITY_PALETTE[index];
  const color2 = IDENTITY_PALETTE[(index + 3) % IDENTITY_PALETTE.length];
  const ink = initialColourFor(color1, color2);

  const fontSize = Math.max(12, Math.round(s * 0.42));

  // A hard split across the middle, not a 135deg blend. Every tile in the ISOT
  // artwork is flat colour meeting flat colour on a straight edge; a gradient
  // reads as a UI effect and the identity has none.
  const split = `linear-gradient(to bottom, ${color1} 0 50%, ${color2} 50% 100%)`;

  return `
    <div class="geo-avatar" style="width:${s}px;height:${s}px;border-radius:50%;background:${split};display:inline-flex;align-items:center;justify-content:center;color:${ink};font-weight:700;font-size:${fontSize}px;border:1px solid rgba(246,247,249,0.16);flex-shrink:0;user-select:none;text-transform:uppercase;">
      ${initial}
    </div>
  `;
}

/* The identity mosaic lived here — a generated run of circles and half-discs on the
 * login page, the home screen and the empty states.
 *
 * Removed on the president's judgement, and he was right: a random arrangement of the
 * artwork's shapes carries no information. It looked like the identity without saying
 * anything, which is decoration pretending to be design. The home screen now opens on
 * real posters and real events, and an empty calendar says it is empty.
 *
 * The .mosaic and .t-* rules stay in app.css. If a use ever comes up that MEANS
 * something — one tile per upcoming night, coloured by category, say — the CSS is
 * there and the generator is in git history.
 */

function renderGeoAvatar(memberCode, size = 44) {
  return renderUserAvatarHtml({ member_code: memberCode, full_name: 'Member' }, size);
}

/**
 * Renders a unified Apple-Grade profile card HTML component
 * used consistently across Home, Events ("Who's Going"), Network, and Profile pages.
 */
function renderMemberCardHtml(profile, isCurrentUser = false) {
  if (!profile) return '';

  const name = escapeHtml(profile.full_name || 'Member');
  const nation = escapeHtml(profile.nationality || 'International Student');
  const uni = escapeHtml(profile.university || 'Turin Student');
  const langs = profile.languages ? escapeHtml(profile.languages) : '';   // no invented default
  const tier = profile.tier === 'socio' ? 'badge-socio' : 'badge-participant';
  const tierText = TIER_LABEL[profile.tier] || TIER_LABEL.participant;

  return `
    <div class="card card-glass student-card" style="display:flex;align-items:center;gap:14px;padding:14px;margin-bottom:10px;">
      <div style="flex-shrink:0;">
        ${renderUserAvatarHtml(profile, 48)}
      </div>
      <div style="flex:1;min-width:0;">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:2px;">
          <span style="font-weight:700;color:#FFF;font-size:0.95rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${name}</span>
          <span class="badge ${tier}" style="font-size:0.62rem;padding:2px 8px;">${tierText}</span>
          ${isCurrentUser ? `<span class="badge badge-socio" style="font-size:0.62rem;padding:2px 6px;">YOU</span>` : ''}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">
          <span class="meta-pill" style="font-size:0.73rem;padding:2px 8px;background:rgba(255,255,255,0.06);border-radius:12px;color:var(--text-muted);display:inline-flex;align-items:center;gap:4px;">
            <i class="fa-solid fa-earth-americas text-pink"></i> ${nation}
          </span>
          <span class="meta-pill" style="font-size:0.73rem;padding:2px 8px;background:rgba(255,255,255,0.06);border-radius:12px;color:var(--text-muted);display:inline-flex;align-items:center;gap:4px;">
            <i class="fa-solid fa-graduation-cap text-gold"></i> ${uni}
          </span>
          ${langs ? `<span class="meta-pill" style="font-size:0.73rem;padding:2px 8px;background:rgba(255,255,255,0.06);border-radius:12px;color:var(--text-muted);display:inline-flex;align-items:center;gap:4px;">
            <i class="fa-solid fa-comments text-green"></i> ${langs}
          </span>` : ''}
        </div>
      </div>
    </div>
  `;
}

/**
 * Compresses an uploaded image file down to maxSide x maxSide pixels (default 300x300)
 * returns a lightweight JPEG data URL (~30-40KB)
 */
function compressAvatarFile(file, maxSide = 300, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const w = img.width;
        const h = img.height;

        const minSide = Math.min(w, h);
        const sx = (w - minSide) / 2;
        const sy = (h - minSide) / 2;

        canvas.width = maxSide;
        canvas.height = maxSide;

        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, maxSide, maxSide);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/* ---------------------------------------------------------------
 * Category Characters System
 * ------------------------------------------------------------- */
const CATEGORY_ASSETS = {
  drinks: '../assets/LOGOS/Drink.jpeg',
  drink: '../assets/LOGOS/Drink.jpeg',
  aperitivo: '../assets/LOGOS/Drink.jpeg',
  social: '../assets/LOGOS/Tog.jpeg',
  together: '../assets/LOGOS/Tog.jpeg',
  tog: '../assets/LOGOS/Tog.jpeg',
  party: '../assets/LOGOS/Party.jpeg',
  nightlife: '../assets/LOGOS/Party.jpeg',
  career: '../assets/LOGOS/Busines.jpeg',
  busines: '../assets/LOGOS/Busines.jpeg',
  workshops: '../assets/LOGOS/Busines.jpeg',
  sports: '../assets/LOGOS/Sport.jpeg',
  sport: '../assets/LOGOS/Sport.jpeg',
  trips: '../assets/LOGOS/Sport.jpeg',
  karaoke: '../assets/LOGOS/Karaoke.png',
};

const CATEGORY_LABELS = {
  social: 'Together & Social',
  drinks: 'Drinks & Aperitivo',
  party: 'Party & Nightlife',
  career: 'Career & Workshops',
  sports: 'Sports & Trips',
  karaoke: 'Karaoke Night'
};

/**
 * Renders Category Character Badge HTML
 */
function getCategoryBadgeHtml(catKey, size = 40) {
  const key = String(catKey || 'social').toLowerCase().trim();
  const assetSrc = CATEGORY_ASSETS[key] || CATEGORY_ASSETS.social;
  const isKaraoke = key === 'karaoke';
  return `
    <div class="cat-badge" style="width:${size}px;height:${size}px;overflow:hidden">
      <img src="${assetSrc}" alt="${key} category" style="${isKaraoke ? 'transform:scale(1.85);object-fit:cover;' : 'object-fit:cover;'}" />
    </div>
  `;
}

/* ---------------------------------------------------------------
 * Image shrink, shared by every upload in the app
 *
 * Longest side to 1200px, JPEG q0.82. A 4 MB phone photo lands around 150–300 KB.
 *
 * This is not a nicety. Supabase's free tier gives 1 GB of storage: 17 members
 * claiming 10 gems at full phone resolution is roughly 600 MB, and 30 gems would
 * exceed the tier outright. Resized, the same 30 gems cost about 150 MB. It also
 * strips EXIF as a side effect of re-encoding, which means location metadata does
 * not travel with a photo a member uploads.
 * ------------------------------------------------------------- */
function shrinkImage(file, max = 1200, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      c.toBlob(b => b ? resolve(b) : reject(new Error('Could not encode that image')),
               'image/jpeg', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(img.src); reject(new Error('Not a readable image')); };
    img.src = URL.createObjectURL(file);
  });
}

/* ---------------------------------------------------------------
 * Auth Guard
 * ------------------------------------------------------------- */
async function requireAuth(opts = {}) {
  __authState = 'pending';
  if (!db) {
    showGateError(
      'Not configured yet',
      'Supabase credentials missing from js/isot.js.'
    );
    return new Promise(() => {});
  }

  // getSession() reads local storage first, so it is fast. Racing it against a 1.2s
  // timer meant a slow phone on bar wifi was treated as signed out.
  let session = null;
  try {
    const { data } = await db.auth.getSession();
    session = data?.session || null;
  } catch (e) {
    session = null;
  }

  // If returning from OAuth redirect with ?code= or #access_token=, wait for auth state event
  const hasOAuthParams = location.hash.includes('access_token=') || location.search.includes('code=');
  if (!session && hasOAuthParams) {
    session = await new Promise((resolve) => {
      let done = false;
      const { data: { subscription } } = db.auth.onAuthStateChange((event, sess) => {
        if (sess && !done) {
          done = true;
          subscription.unsubscribe();
          resolve(sess);
        }
      });
      setTimeout(async () => {
        if (!done) {
          done = true;
          subscription.unsubscribe();
          const res = await db.auth.getSession();
          resolve(res.data?.session || null);
        }
      }, 3500);
    });
  }

  if (!session) {
    // No session means not signed in. This previously returned a fabricated "guest"
    // profile so the app would always render — which meant requireAuth did not
    // require auth, and anyone opening /app/home was let in as "ISOT Member".
    // It also made sign-out look broken: you were bounced to login, but any guarded
    // page still rendered.
    // The query string has to come too. A poster scan is /checkin?v=<token>; sending
    // only "checkin" to the login page loses the token, and the student signs in to be
    // told there is no check-in code. login.html re-validates before using any of this.
    const here = (location.pathname.split('/').pop() || 'home.html') + location.search;
    __authState = 'leaving';          // gate stays up until the navigation lands
    location.replace('login.html?next=' + encodeURIComponent(here));
    return new Promise(() => {});
  }

  let profile = null;
  try {
    const { data, error } = await db
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .single();

    if (data) profile = data;
  } catch (e) {
    console.warn('Profile fetch note:', e);
  }

  // The row can legitimately be missing for a moment right after signup, while the
  // handle_new_user trigger commits. Retry briefly.
  //
  // What we must NOT do is invent one. This previously fell back to a profile with
  // member_code hardcoded to 'ISOT-2026-0001' — so a failed fetch rendered someone
  // else's member code on the card, and a bartender scanning it would have validated
  // the wrong person.
  if (!profile) {
    for (let attempt = 0; attempt < 3 && !profile; attempt++) {
      await new Promise(r => setTimeout(r, 600));
      try {
        const { data } = await db.from('profiles').select('*').eq('id', session.user.id).single();
        if (data) profile = data;
      } catch (e) { /* keep trying */ }
    }
  }

  // Still nothing. The account exists in auth.users but has no profiles row.
  //
  // handle_new_user() swallows its own exceptions on purpose — a failed profile insert
  // must never block account creation — so this state is reachable and silent: signup
  // succeeds, the confirmation email arrives, and then every guarded page hangs here.
  // Repair it instead of dead-ending someone who has just confirmed their email.
  let repairError = null;
  if (!profile) {
    try {
      // Returns { ok, reason } rather than throwing, so a failure arrives as data and
      // can be shown to the person it happened to.
      const { data: res, error } = await db.rpc('ensure_my_profile');
      if (error) {
        repairError = error.message;
      } else if (res && res.ok === false) {
        repairError = res.reason || 'profile could not be created';
      } else {
        const { data, error: readErr } = await db.from('profiles').select('*').eq('id', session.user.id).single();
        if (data) profile = data;
        else if (readErr) repairError = 'created but not readable: ' + readErr.message;
      }
    } catch (e) {
      repairError = String(e && e.message ? e.message : e);
    }
  }

  if (!profile) {
    // The cause used to go to console.warn, which nobody standing in a bar can read —
    // so every report of this arrived as "it says my profile is missing" and no more.
    // Put the actual reason on the screen: whoever hits it can photograph it.
    showGateError(
      'We could not finish setting up your account',
      (repairError
        ? 'Show this to Amir: ' + repairError
        : 'Your account exists but has no profile record.') +
      ' · ' + (session.user.email || 'no email on account')
    );
    return new Promise(() => {});
  }

  // Remembered so sendNotification can stamp actor_id without re-fetching.
  window.__isotProfileId = profile.id;

  // The profile wins over the local cache — that is what makes the choice follow
  // someone to a second device. Ignored silently if 020 has not been run.
  if (profile.accent && ACCENTS[profile.accent]) {
    applyAccent(profile.accent);
    try { localStorage.setItem(ACCENT_KEY, profile.accent); } catch (e) { /* private mode */ }
  }

  if (profile.ground && GROUNDS[profile.ground]) {
    applyGround(profile.ground);
    try { localStorage.setItem(GROUND_KEY, profile.ground); } catch (e) { /* private mode */ }
  }

  const isBoard = profile.staff_role === 'board';
  const isStaff = isBoard || profile.staff_role === 'volunteer';

  if (opts.board && !isBoard)                  return denyAccess('This page is for board members.');
  if (opts.staff && !isStaff)                  return denyAccess('This page is for volunteers and board members.');
  if (opts.socio && profile.tier !== 'socio' && !isBoard)
    return denyAccess('This page is for ISOT members. Membership is €10/year.');
  if (opts.partner && profile.staff_role !== 'partner' && !isBoard)
    return denyAccess('This page is for venue partners.');

  __authState = 'done';
  const gateEl = document.getElementById('gate');
  if (gateEl) gateEl.remove();

  ensureNav();
  initBurgerMenu(profile);

  // Populate the bell. No page called loadNotifications(), so localNotifications was
  // always empty and the unread badge never appeared anywhere in the app. Not awaited:
  // a count is not worth delaying the page for, and it repaints itself when it lands.
  loadNotifications().catch(e => console.warn('notifications:', e));

  // Points and any unused shot, in the header next to the bell. Same reasoning as the
  // bell itself: done once here so every page gets it, including ones built later.
  ensureRewardsChip().catch(e => console.warn('rewards chip:', e));

  return profile;
}

/* ---------------------------------------------------------------
 * Gate lifecycle
 *
 * #gate is the full-screen spinner every guarded page opens with. It must come
 * down when requireAuth() resolves — and it must NOT come down before that.
 *
 * This used to remove the gate unconditionally after 1.2s "so mobile safari never
 * freezes on a turning circle". That was wrong in two ways:
 *
 *   1. A page whose script is suspended at `await requireAuth()` has none of its
 *      own event listeners attached yet. Uncovering it gave the user a page whose
 *      buttons did nothing — and on complete-profile.html the <button type="submit">
 *      fell through to a NATIVE form submit, which reloaded the same URL. That is
 *      the "I press Finish and it just loads the same page" bug.
 *
 *   2. It erased gate ERRORS. showGateError() and denyAccess() both write into the
 *      gate and then hang forever on purpose; 1.2s later the message vanished and
 *      the page rendered underneath as though access had been granted.
 *
 * So: an error gate is permanent, a pending gate stays until auth decides, and the
 * "never freeze" promise is kept by a watchdog that shows a real message instead.
 * ------------------------------------------------------------- */
let __authState = 'idle';   // idle | pending | leaving | error | done

setTimeout(() => {
  const gate = document.getElementById('gate');
  if (!gate) return;
  if (gate.dataset.error === '1') return;                    // a message must stay put
  if (__authState === 'pending' || __authState === 'leaving') return;  // not our call yet
  gate.style.transition = 'opacity 0.3s ease';
  gate.style.opacity = '0';
  setTimeout(() => gate.remove(), 300);
}, 1200);

// Kept promise: never spin forever. Say what happened instead of exposing a dead page.
setTimeout(() => {
  if (__authState === 'pending' && document.getElementById('gate')) {
    showGateError(
      'Still connecting',
      'Signing you in is taking longer than usual. Check your connection and reload the page.'
    );
  }
}, 15000);

/* While the gate is up the page's own submit handler is not attached yet, so a
 * <button type="submit"> would do a native form submit and reload the page. */
document.addEventListener('submit', (e) => {
  if (document.getElementById('gate')) e.preventDefault();
}, true);

/* ---------------------------------------------------------------
 * Guaranteed way out
 *
 * Every guarded page must have a visible route back to the app. It did not:
 * scan.html had no topbar at all, and admin, assembly, karaoke-kj and checkin have
 * no tab bar — so on those screens the only exit was the browser's back button, and
 * in a home-screen PWA there isn't one.
 *
 * Done here rather than in each page so it also covers whatever gets built next.
 * ------------------------------------------------------------- */
/* ---------------------------------------------------------------
 * Rewards chip — points, and a live shot, next to the bell
 *
 * A token the member cannot find is a token they do not use, and the wallet was one tap
 * too deep: nothing anywhere said they had a free shot waiting. This puts the count where
 * the eye already goes for the bell.
 *
 * Always present, never hidden. Green with a count when there is a shot to use, red on
 * zero — a permanent place on the screen that means one thing, so a member learns to read
 * it at a glance instead of hunting for whether it appeared.
 * ------------------------------------------------------------- */
async function ensureRewardsChip() {
  const bell = document.getElementById('notifBellBtn');
  const bar  = bell ? bell.parentElement : document.querySelector('.topbar > div:last-child');
  if (!bar || document.getElementById('rewardsChip')) return;

  const { data, error } = await db.rpc('my_rewards');
  if (error || !data) return;

  const shots  = (data.tokens || []).length;
  const points = data.balance || 0;
  const has    = shots > 0;

  const chip = document.createElement('a');
  chip.id = 'rewardsChip';
  chip.href = 'rewards.html';
  chip.title = has
    ? `${shots} free shot${shots > 1 ? 's' : ''} waiting`
    : `No shot yet — ${points} point${points === 1 ? '' : 's'}`;

  chip.style.cssText = `display:inline-flex;align-items:center;gap:6px;text-decoration:none;
    padding:4px 10px;border-radius:999px;font-size:0.78rem;font-weight:700;line-height:1;
    border:1px solid ${has ? 'rgba(31,212,127,.45)' : 'rgba(255,90,60,.45)'};
    background:${has ? 'rgba(31,212,127,.14)' : 'rgba(255,90,60,.12)'};
    color:${has ? 'var(--green-soft)' : 'var(--coral-soft)'};white-space:nowrap`;

  // Same glass either way, so the colour is doing the talking rather than the icon
  // changing shape underneath them.
  chip.innerHTML = `<i class="fa-solid fa-martini-glass-citrus"></i>${shots}`;

  bar.insertBefore(chip, bar.firstChild);
}

function ensureNav() {
  const hasTabbar = !!document.querySelector('.tabbar');
  let topbar = document.querySelector('.topbar');

  if (!topbar) {
    topbar = document.createElement('header');
    topbar.className = 'topbar';
    topbar.innerHTML = '<a href="home.html" class="topbar-title">ISOT</a>';
    document.body.insertBefore(topbar, document.body.firstChild);
  }

  // The tab bar already carries Home, so a second control there would be noise.
  if (!hasTabbar && !topbar.querySelector('[data-home]')) {
    const home = document.createElement('a');
    home.href = 'home.html';
    home.dataset.home = '1';
    home.setAttribute('aria-label', 'Back to app home');
    home.style.cssText =
      'display:inline-flex;align-items:center;gap:7px;flex-shrink:0;' +
      'color:#FFF;text-decoration:none;font-size:0.82rem;padding:6px 12px;' +
      'border:1px solid var(--border-light);border-radius:10px;';
    home.innerHTML = '<i class="fa-solid fa-chevron-left"></i><span>Home</span>';
    topbar.insertBefore(home, topbar.firstChild);
  }

  if (!document.getElementById('burgerBtn')) {
    const burger = document.createElement('button');
    burger.type = 'button';
    burger.id = 'burgerBtn';
    burger.setAttribute('aria-label', 'Account menu');
    burger.style.cssText =
      'background:transparent;border:none;color:#FFF;font-size:1.3rem;' +
      'cursor:pointer;padding:6px;flex-shrink:0;';
    burger.innerHTML = '<i class="fa-solid fa-bars"></i>';
    topbar.appendChild(burger);
  }
}

/* ---------------------------------------------------------------
 * Account Burger Drawer Component (Apple Glass Slide-In)
 * ------------------------------------------------------------- */
function initBurgerMenu(profile) {
  if (!profile || document.getElementById('burgerDrawer')) return;

  const isStaff = profile.staff_role === 'volunteer' || profile.staff_role === 'board';
  const isBoard = profile.staff_role === 'board';

  const backdrop = document.createElement('div');
  backdrop.className = 'drawer-backdrop';
  backdrop.id = 'burgerBackdrop';

  const drawer = document.createElement('div');
  drawer.className = 'drawer';
  drawer.id = 'burgerDrawer';

  drawer.innerHTML = `
    <div class="drawer-header">
      <div style="display:flex;align-items:center;gap:8px">
        <img src="../assets/LOGOS/scritta isot.png" alt="ISOT" style="height:20px;" />
        <span style="font-weight:700;font-size:0.95rem;color:#FFF">Account</span>
      </div>
      <button type="button" id="closeDrawerBtn" style="background:transparent;border:none;color:var(--text-muted);font-size:1.2rem;cursor:pointer;padding:6px;">
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>

    <div class="drawer-user-card">
      ${renderUserAvatarHtml(profile, 44)}
      <div style="flex:1;min-width:0">
        <div style="font-weight:700;color:#FFF;font-size:0.95rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
          ${escapeHtml(profile.full_name || 'Member')}
        </div>
        <div class="dim" style="font-size:0.75rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
          ${escapeHtml(profile.email || '')}
        </div>
        <span class="badge ${profile.tier === 'socio' ? 'badge-socio' : 'badge-participant'}" style="margin-top:4px;display:inline-block">
          ${TIER_LABEL[profile.tier] || TIER_LABEL.participant}
        </span>
      </div>
    </div>

    <div class="drawer-nav">
      <div class="drawer-section-title">My Account Settings</div>
      <a href="profile.html" class="drawer-item">
        <i class="fa-solid fa-qrcode text-pink"></i>
        <span>My ISOT Card &amp; QR</span>
      </a>
      <a href="apply.html" class="drawer-item">
        <i class="fa-solid fa-star text-pink"></i>
        <span>ISOT APS Membership</span>
      </a>
      <a href="account.html" class="drawer-item">
        <i class="fa-solid fa-user-gear text-pink"></i>
        <span>Account &amp; Profile Settings</span>
      </a>

      <div class="drawer-section-title">App Navigation</div>
      <a href="home.html" class="drawer-item">
        <i class="fa-solid fa-house"></i>
        <span>Home</span>
      </a>
      <a href="explore.html" class="drawer-item">
        <i class="fa-solid fa-compass"></i>
        <span>Explore</span>
      </a>
      <a href="budget.html" class="drawer-item" data-newdot="budget">
        <i class="fa-solid fa-wallet"></i>
        <span>Budget Builder</span>
      </a>
      <a href="turin-events.html" class="drawer-item" data-newdot="bigturin">
        <i class="fa-solid fa-city"></i>
        <span>Big in Turin</span>
      </a>
      <!-- Moved here from the bottom bar, which now carries The Game. -->
      <a href="network.html" class="drawer-item">
        <i class="fa-solid fa-user-group"></i>
        <span>Network &amp; friends</span>
      </a>
      <a href="rewards.html" class="drawer-item">
        <i class="fa-solid fa-star"></i>
        <span>The Game</span>
      </a>
      ${isBoard ? `
      <a href="admin.html" class="drawer-item">
        <i class="fa-solid fa-sliders text-pink"></i>
        <span>Admin panel</span>
      </a>` : ''}
      <a href="karaoke.html" class="drawer-item">
        <i class="fa-solid fa-microphone"></i>
        <span>Karaoke Queue</span>
      </a>
      <a href="songbook.html" class="drawer-item" data-newdot="songbook">
        <i class="fa-solid fa-heart text-pink"></i>
        <span>Songbook</span>
      </a>
      <a href="partner.html" class="drawer-item">
        <i class="fa-solid fa-map-location-dot"></i>
        <span>Map</span>
      </a>
      <a href="../blog.html" class="drawer-item">
        <i class="fa-solid fa-book-open"></i>
        <span>Turin Student Guides</span>
      </a>
      <a href="assembly.html" class="drawer-item">
        <i class="fa-solid fa-check-to-slot"></i>
        <span>General Assembly &amp; Voting</span>
      </a>
      <a href="https://chat.whatsapp.com/JauT1Q2DUNhEdDHCoVPX7I" target="_blank" rel="noopener" class="drawer-item">
        <i class="fa-brands fa-whatsapp" style="color:#25D366"></i>
        <span>WhatsApp group</span>
      </a>

      ${isStaff ? `
        <div class="drawer-section-title">Volunteer &amp; Board Staff</div>
        <a href="scan.html" class="drawer-item">
          <i class="fa-solid fa-camera text-gold"></i>
          <span>Door Scanner</span>
        </a>
        <a href="karaoke-kj.html" class="drawer-item">
          <i class="fa-solid fa-sliders text-gold"></i>
          <span>KJ Controller</span>
        </a>
      ` : ''}


    </div>

    <div class="drawer-footer">
      <button type="button" class="btn btn-outline" id="drawerSignOutBtn" style="width:100%;color:var(--coral-soft);border-color:rgba(255,90,60,0.4)">
        <i class="fa-solid fa-right-from-bracket" style="margin-right:8px"></i> Sign Out
      </button>
    </div>
  `;

  document.body.appendChild(backdrop);
  document.body.appendChild(drawer);

  // Dots go on after the drawer is in the DOM — applyNewDots queries for
  // [data-newdot], so calling it any earlier finds nothing.
  applyNewDots();

  function toggle(open) {
    backdrop.classList.toggle('open', open);
    drawer.classList.toggle('open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }

  backdrop.addEventListener('click', () => toggle(false));
  document.getElementById('closeDrawerBtn')?.addEventListener('click', () => toggle(false));
  document.getElementById('drawerSignOutBtn')?.addEventListener('click', () => signOut());

  document.querySelectorAll('#burgerBtn, [data-open-drawer]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      toggle(true);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('open')) toggle(false);
  });
}

function denyAccess(message) {
  showGateError('Not available to you', message, true);
  return new Promise(() => {});
}

function showGateError(title, message, showHome = false) {
  const gate = document.getElementById('gate');
  if (!gate) return;
  // Sticky: the 1.2s fallback below must not wipe this and reveal the page behind it.
  gate.dataset.error = '1';
  __authState = 'error';
  gate.innerHTML = `
    <div class="card" style="max-width:380px;margin:20px;text-align:center">
      <h2 style="margin-bottom:10px">${escapeHtml(title)}</h2>
      <p class="muted" style="font-size:0.9rem;margin-bottom:${showHome ? '20px' : '0'}">${escapeHtml(message)}</p>
      ${showHome ? '<a class="btn btn-outline" href="home.html">Back</a>' : ''}
    </div>`;
}

async function signOut() {
  // Sign-out has to actually leave. Previously this fired signOut() and redirected
  // without checking it worked — so if the call failed, the session survived in
  // localStorage and the next guarded page signed you straight back into the old
  // account. That is exactly what happens in a home-screen PWA, where the app stays
  // resident and nothing forces a clean reload.
  try {
    await db?.auth.signOut();                    // revoke server-side
  } catch (e) {
    console.warn('signOut (global) failed:', e);
  }

  try {
    await db?.auth.signOut({ scope: 'local' });  // clear locally even if the network failed
  } catch (e) { /* already gone */ }

  // Belt and braces: purge any Supabase token still sitting in storage.
  try {
    for (const store of [localStorage, sessionStorage]) {
      Object.keys(store)
        .filter(k => k.startsWith('sb-') || k.includes('supabase.auth'))
        .forEach(k => store.removeItem(k));
    }
  } catch (e) { /* private mode */ }

  // Verify before leaving, so we never redirect while still signed in.
  try {
    const { data } = await db.auth.getSession();
    if (data?.session) console.warn('session survived sign-out; storage cleared anyway');
  } catch (e) { /* ignore */ }

  // Cache-bust so a resident PWA cannot serve a page rendered for the old user.
  location.replace('login.html?signedout=' + Date.now());
}

/* ---------------------------------------------------------------
 * Navigation Helpers
 * ------------------------------------------------------------- */
function homeFor(profile) {
  // venue.html, not partner.html: partner.html is the city map, so a venue partner used to
  // land on courts and canteens instead of their own numbers.
  if (profile.staff_role === 'partner')   return 'venue.html';
  if (profile.staff_role === 'volunteer') return 'home.html';
  return 'home.html';
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// A value passed as an argument inside an inline handler: onclick="fn(${jsArg(x)})".
// JSON makes it a valid JS string literal; escapeHtml protects the attribute. No surrounding quotes.
function jsArg(v) {
  return escapeHtml(JSON.stringify(String(v ?? '')));
}

function setAlert(el, message, type = 'error') {
  if (!el) return;
  if (!message) { el.hidden = true; return; }
  el.className = `alert alert-${type}`;
  el.textContent = message;
  el.hidden = false;
}

function busy(btn, label = 'Working…') {
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span> ${escapeHtml(label)}`;
  return () => { btn.disabled = false; btn.innerHTML = original; };
}

function passesBotCheck(form) {
  if (form.querySelector('.hp')?.value) return false;
  const city = form.querySelector('[name="city"]')?.value.trim().toLowerCase();
  return city === 'turin' || city === 'torino';
}

// Statute Art. 5: two categories. Only a Board-admitted application makes a socio.
const TIER_LABEL = { socio: 'ISOT APS Member', participant: 'ISOT Community' };
const CARD_LABEL = { socio: 'APS Member Card', participant: 'Community Card' };
const ROLE_LABEL = { board: 'Board', volunteer: 'Volunteer', partner: 'Venue partner' };

/* ---------------------------------------------------------------
 * Google sign-in + password recovery
 * ------------------------------------------------------------- */

function appUrl(page) {
  return new URL(page, location.href).href;
}

async function signInWithGoogle(btn) {
  const restore = btn ? busy(btn, 'Opening Google…') : () => {};
  const { error } = await db.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: appUrl('complete-profile.html'),
      // Without prompt=select_account, Google silently reuses whichever account the
      // browser is already signed into and never shows the chooser. Someone with two
      // Google accounts gets signed in as the wrong one with no visible choice — and
      // since ISOT keys members on the auth user, that quietly creates a SECOND member
      // record for the same person. It happened to the president's own account.
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) { restore(); throw error; }
}

async function sendPasswordReset(email) {
  const { error } = await db.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: appUrl('reset.html'),
  });
  return error ? { ok: false, error: error.message } : { ok: true };
}

// The four hex values in the G mark below are Google's own brand colours and are
// deliberately NOT on the ISOT palette — altering another company's logo is not a
// theming decision.
function googleButtonHtml(label = 'Continue with Google') {
  return `
    <div style="display:flex;align-items:center;gap:12px;margin:18px 0">
      <span style="flex:1;height:1px;background:var(--border-light)"></span>
      <span class="dim" style="font-size:0.78rem">or</span>
      <span style="flex:1;height:1px;background:var(--border-light)"></span>
    </div>
    <button type="button" class="btn btn-outline" id="googleBtn">
      <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#E69321" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.0 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.6-.4-3.9z"/>
        <path fill="#F36C51" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.0 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
        <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.6l6.2 5.2C39.1 35.7 44 30.6 44 24c0-1.3-.1-2.6-.4-3.9z"/>
      </svg>
      ${escapeHtml(label)}
    </button>`;
}

/* ---------------------------------------------------------------
 * Global Notification & Event Invitation System
 * ------------------------------------------------------------- */
// Notifications live on the server and belong to their recipient. This array is only a
// render cache for the current user's own rows, refilled by loadNotifications().
// It used to be seeded from localStorage, which is how a notification the user *sent*
// ended up displayed as one they had *received*.
let localNotifications = [];

/** Fetch this user's notifications. RLS restricts the rows to auth.uid(). */
async function loadNotifications() {
  if (!db) return [];
  const { data, error } = await db
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    console.error('Could not load notifications:', error.message);
    return [];
  }
  localNotifications = data || [];
  updateNotificationBellUI();
  return localNotifications;
}

/** Mark one as read. */
async function markNotificationRead(id) {
  if (!db) return;
  const { error } = await db.from('notifications').update({ read: true }).eq('id', id);
  if (error) { console.error('Could not mark read:', error.message); return; }
  const n = localNotifications.find(x => x.id === id);
  if (n) n.read = true;
  updateNotificationBellUI();
}

function getUnreadNotificationsCount() {
  return localNotifications.filter(n => !n.read).length;
}

// Invite connected friends to one night. Shared by Home and the event page (Events has its
// own older sheet). fromName goes into the notification text.
async function openInviteSheet(eventTitle, eventId, eventDate, fromName) {
  const myId = window.__isotProfileId;
  if (!myId) return;

  let sheet = document.getElementById('inviteSheet');
  if (!sheet) {
    sheet = document.createElement('div');
    sheet.className = 'modal-backdrop';
    sheet.id = 'inviteSheet';
    sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.classList.remove('active'); });
    sheet.innerHTML = `
      <div class="modal-sheet">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px">
          <div>
            <div class="eyebrow"><i class="fa-solid fa-paper-plane text-pink"></i> Invite friends</div>
            <h3 style="font-size:1.1rem;color:#FFF;margin-top:2px" id="inviteSheetTitle"></h3>
          </div>
          <button type="button" data-close aria-label="Close" style="background:transparent;border:none;color:var(--text-muted);font-size:1.3rem;cursor:pointer;padding:6px"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div id="inviteSheetList" style="display:flex;flex-direction:column;gap:10px;max-height:55vh;overflow-y:auto"></div>
      </div>`;
    document.body.appendChild(sheet);
    sheet.querySelector('[data-close]').addEventListener('click', () => sheet.classList.remove('active'));
  }

  const list = document.getElementById('inviteSheetList');
  document.getElementById('inviteSheetTitle').textContent = `Invite to ${eventTitle}`;
  list.innerHTML = '<div class="spinner" style="margin:20px auto"></div>';
  sheet.classList.add('active');

  const { data: fRows, error } = await db.from('friendships').select('user_id, friend_id')
    .eq('status', 'connected').or(`user_id.eq.${myId},friend_id.eq.${myId}`);
  const ids = (fRows || []).map(f => (f.user_id === myId ? f.friend_id : f.user_id));
  const { data: people } = ids.length
    ? await db.from('member_directory').select('*').in('id', ids)
    : { data: [] };

  if (error) {
    list.innerHTML = `<p class="dim" style="font-size:0.85rem">Could not load your friends (${escapeHtml(error.message)}).</p>`;
    return;
  }
  if (!people || !people.length) {
    list.innerHTML = `
      <div class="card card-glass" style="text-align:center;padding:24px">
        <i class="fa-solid fa-user-group text-pink" style="font-size:1.6rem;margin-bottom:10px"></i>
        <p class="dim" style="font-size:0.85rem;margin-bottom:14px">No friends yet. Add people in the Network first, then invite them here.</p>
        <a href="network.html" class="btn btn-sm btn-pink" style="width:auto;display:inline-flex;padding:7px 16px;font-size:0.82rem">
          <i class="fa-solid fa-users"></i> Go to Network</a>
      </div>`;
    return;
  }

  list.innerHTML = people.map(f => `
    <div class="card card-glass" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;margin:0">
      <div style="display:flex;align-items:center;gap:12px;min-width:0">
        ${renderUserAvatarHtml(f, 40)}
        <div style="min-width:0">
          <div style="font-weight:700;color:#FFF;font-size:0.9rem">${escapeHtml(f.full_name || 'Member')}</div>
          <div class="dim" style="font-size:0.75rem">${escapeHtml(f.university || '')}</div>
        </div>
      </div>
      <button type="button" class="btn btn-sm btn-pink" data-friend="${escapeHtml(f.id)}"
              style="width:auto;padding:7px 14px;font-size:0.8rem;flex-shrink:0"><i class="fa-solid fa-envelope"></i> Invite</button>
    </div>`).join('');

  list.onclick = async (e) => {
    const btn = e.target.closest('button[data-friend]');
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>';
    const res = await sendNotification(btn.dataset.friend, 'event_invite', `Event invitation: ${eventTitle}`,
      `${fromName || 'A friend'} invited you to ${eventTitle}.`, eventId, eventDate);
    if (!res || !res.ok) {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-rotate-right"></i> Try again';
      alert('Could not send that invite: ' + ((res && res.error) || 'unknown error'));
      return;
    }
    btn.className = 'btn btn-sm btn-outline';
    btn.innerHTML = '<i class="fa-solid fa-check text-green"></i> Invited';
  };
}

function sendNotification(recipientId, type, title, message, eventId = null, eventDate = null) {
  const currentProfileId = window.__isotProfileId || null;
  const notif = {
    id: 'n_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
    recipientId,
    type, // 'friend_request', 'event_invite', 'friend_accept'
    title,
    message,
    eventId,
    read: false,
    created_at: new Date().toISOString()
  };

  // Do NOT put it in our own list. This is the bug that made a friend request sent to
  // someone else appear in the sender's own notifications: the object was unshifted into
  // localNotifications regardless of who recipientId was, and the database insert
  // underneath failed silently because the notifications table did not exist.
  //
  // A notification belongs to its recipient, so it only goes to the server. The recipient
  // reads it back with loadNotifications(), filtered to their own id by RLS.
  if (!db) {
    console.warn('Cannot send notification: no database connection.');
    return { ok: false, error: 'offline' };
  }

  return db.from('notifications').insert({
    user_id: recipientId,          // who should see it
    actor_id: currentProfileId,    // who caused it — RLS requires this to be us
    type,
    title,
    message,
    event_id: eventId,
    // The rule id alone cannot say WHICH Monday karaoke — a recurring event needs the
    // occurrence date too, or the invite cannot be resolved back to a real night.
    event_date: eventDate,
    read: false,
  }).then(({ error }) => {
    if (error) {
      console.error('Notification failed:', error.message);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  });
}

function updateNotificationBellUI() {
  const bellBadge = document.getElementById('notifBellBadge');
  if (bellBadge) {
    const unread = getUnreadNotificationsCount();
    if (unread > 0) {
      bellBadge.style.display = 'inline-flex';
      bellBadge.textContent = unread;
    } else {
      bellBadge.style.display = 'none';
    }
  }
}

function openNotificationCenterModal() {
  let modal = document.getElementById('notifCenterModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'modal-backdrop';
    modal.id = 'notifCenterModal';
    modal.onclick = closeNotificationCenterModal;
    modal.innerHTML = `
      <div class="modal-sheet" onclick="event.stopPropagation()">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px">
          <div>
            <div class="eyebrow"><i class="fa-solid fa-bell text-pink"></i> Activity Center</div>
            <h2 style="font-size:1.3rem;color:#FFF;margin-top:2px">Notifications &amp; Invites</h2>
          </div>
          <button type="button" onclick="closeNotificationCenterModal()" style="background:transparent;border:none;color:var(--text-muted);font-size:1.4rem;cursor:pointer">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div id="notifListContainer"></div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  renderNotificationsList();
  modal.classList.add('active');

  // Mark as read on the server, not in localStorage — otherwise the badge clears on this
  // device and comes straight back on the next one.
  const unread = localNotifications.filter(n => !n.read).map(n => n.id);
  if (db && unread.length) {
    db.from('notifications').update({ read: true }).in('id', unread)
      .then(({ error }) => {
        if (error) return console.error('Could not mark read:', error.message);
        localNotifications.forEach(n => { n.read = true; });
        updateNotificationBellUI();
      });
  }
}

function closeNotificationCenterModal() {
  const modal = document.getElementById('notifCenterModal');
  if (modal) modal.classList.remove('active');
}

function renderNotificationsList() {
  const container = document.getElementById('notifListContainer');
  if (!container) return;

  if (!localNotifications.length) {
    container.innerHTML = `
      <div class="card card-glass" style="text-align:center;padding:30px">
        <i class="fa-solid fa-bell-slash text-pink" style="font-size:1.8rem;margin-bottom:10px"></i>
        <h3 style="font-size:1rem;color:#FFF;margin-bottom:4px">No Notifications Yet</h3>
        <p class="dim" style="font-size:0.82rem">You'll see friend requests and event invites here!</p>
      </div>
    `;
    return;
  }

  container.innerHTML = localNotifications.map(n => `
    <div class="card card-glass" style="margin-bottom:10px;padding:12px 14px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:4px">
        <div style="font-weight:700;color:#FFF;font-size:0.9rem;display:flex;align-items:center;gap:6px">
          <i class="${n.type === 'event_invite' ? 'fa-solid fa-envelope-open-text text-pink' : 'fa-solid fa-user-plus text-green'}"></i>
          ${escapeHtml(n.title)}
        </div>
        <span class="dim" style="font-size:0.7rem">${new Date(n.created_at).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
      </div>
      <p class="dim" style="font-size:0.82rem;margin-bottom:8px">${escapeHtml(n.message)}</p>
      ${n.eventId ? `<a href="events.html" class="btn btn-pink" style="width:auto;padding:4px 12px;font-size:0.75rem;display:inline-flex">View Event Schedule 📅</a>` : ''}
    </div>
  `).join('');
}

/* ---------------------------------------------------------------
 * Show / hide password
 *
 * Runs on every page and attaches to any input[type=password], so pages added
 * later get it without remembering to wire anything up. Matters most on signup
 * and reset, where someone is typing a password they cannot check — on a phone,
 * one-handed, often in a bar.
 * ------------------------------------------------------------- */

const PW_EYE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`;
const PW_EYE_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7c2 0 3.8.7 5.2 1.6M22 12s-3.5 7-10 7c-2 0-3.8-.7-5.2-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m3 3 18 18"/></svg>`;

function initPasswordToggles(root = document) {
  root.querySelectorAll('input[type="password"]').forEach((input) => {
    if (input.dataset.pwToggle) return;          // already wired
    input.dataset.pwToggle = '1';

    // Wrap the input so the button can sit inside its right edge
    const wrap = document.createElement('span');
    wrap.className = 'pw-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);

    const btn = document.createElement('button');
    btn.type = 'button';                          // never submits the form
    btn.className = 'pw-toggle';
    btn.innerHTML = PW_EYE;
    btn.setAttribute('aria-label', 'Show password');
    btn.setAttribute('aria-pressed', 'false');
    wrap.appendChild(btn);

    btn.addEventListener('click', () => {
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.innerHTML = showing ? PW_EYE : PW_EYE_OFF;
      btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      btn.setAttribute('aria-pressed', String(!showing));
      // Keep the caret where it was rather than jumping to the start
      const pos = input.value.length;
      input.focus();
      input.setSelectionRange(pos, pos);
    });
  });
}

/**
 * Garante Privacy & ePrivacy Compliant Cookie Consent Banner
 */
function initCookieConsentBanner() {
  if (localStorage.getItem('isot_cookie_consent')) return;

  const banner = document.createElement('div');
  banner.id = 'isotCookieBanner';
  banner.style.cssText = `
    position: fixed;
    bottom: 20px;
    left: 20px;
    right: 20px;
    max-width: 440px;
    margin: 0 auto;
    z-index: 99999;
    background: var(--bg-raised, #26325D);
    border: 1px solid var(--border-strong, rgba(246, 247, 249, 0.24));
    border-radius: 20px 20px 46px 20px;
    padding: 18px 20px;
    box-shadow: 0 12px 40px rgba(5, 10, 30, 0.55);
    color: #F6F7F9;
    font-family: var(--font-body, sans-serif);
    font-size: 0.85rem;
    line-height: 1.5;
  `;

  banner.innerHTML = `
    <div style="display:flex;align-items:flex-start;gap:12px;margin-bottom:12px">
      <i class="fa-solid fa-shield-halved" aria-hidden="true" style="font-size:1.2rem;color:var(--pink);margin-top:2px"></i>
      <div>
        <div style="font-weight:700;color:#FFF;font-size:0.92rem;margin-bottom:2px">Privacy &amp; Cookie Preferences</div>
        <div style="color:var(--text-muted)">We use essential session storage and anonymized cookieless analytics to secure your profile and improve student integration.</div>
      </div>
    </div>
    <div style="display:flex;align-items:center;gap:10px;justify-content:flex-end">
      <a href="/privacy.html" target="_blank" style="color:var(--pink);font-weight:700;font-size:0.8rem;text-decoration:none;padding:6px 10px;">Privacy Policy</a>
      <button type="button" id="acceptCookieBtn" style="background:var(--accent);color:var(--on-accent);border:none;border-radius:9999px;padding:10px 18px;min-height:44px;font-weight:700;font-size:0.82rem;cursor:pointer;font-family:inherit">
        Got It / Accept
      </button>
    </div>
  `;

  document.body.appendChild(banner);

  document.getElementById('acceptCookieBtn')?.addEventListener('click', () => {
    localStorage.setItem('isot_cookie_consent', 'accepted');
    banner.style.opacity = '0';
    banner.style.transform = 'translateY(20px)';
    banner.style.transition = 'all 0.3s ease';
    setTimeout(() => banner.remove(), 300);
  });
}

/* ---------------------------------------------------------------
 * Drag a sheet down to dismiss it
 *
 * Every .modal-sheet in the app, including ones created later, through one
 * delegated listener. The rules are Apple's fluid-interface ones:
 *   - The sheet follows the finger 1:1 from where it was grabbed, after an 8px
 *     threshold that keeps taps on buttons inside the sheet working.
 *   - Pulling UP past the top resists (rubber-band) instead of stopping dead.
 *   - On release the decision uses momentum, not position: the release velocity
 *     projects where the sheet would coast to, and that point decides dismiss or
 *     snap back. A short fast flick dismisses; a long slow drag can still return.
 *   - The finish carries the finger's speed: the transition's length is set so the
 *     ease-out curve starts at the velocity the finger let go with, so there is no
 *     seam between dragging and animating.
 * Dismissing goes through the backdrop's own click handler, so each page's close
 * logic (resetting state, resolving a confirm as "no") runs exactly as on a tap.
 * Touch only: with a mouse the backdrop, the close button and Escape already work.
 * ------------------------------------------------------------- */
function initSheetGestures() {
  const THRESHOLD = 8;
  // The initial slope of cubic-bezier(0.22, 1, 0.36, 1) is 1 / 0.22: the curve
  // starts 4.5x faster than linear, so duration = 4.5 x distance / velocity.
  const EASE_SLOPE = 1 / 0.22;
  const project = (v, d = 0.99) => (v / 1000) * d / (1 - d);
  const rubber = (x, dim) => (x * dim * 0.55) / (dim + 0.55 * Math.abs(x));

  let g = null;

  document.addEventListener('touchstart', (e) => {
    const sheet = e.target.closest && e.target.closest('.modal-sheet');
    if (!sheet || e.touches.length !== 1) { g = null; return; }
    const backdrop = sheet.closest('.modal-backdrop');
    if (!backdrop || !backdrop.classList.contains('active')) { g = null; return; }
    if (e.target.closest('input, textarea, select, [contenteditable], .no-sheet-drag')) { g = null; return; }
    const t = e.touches[0];
    g = { sheet, backdrop, x0: t.clientX, y0: t.clientY, dragging: false, offset: 0,
          h: sheet.offsetHeight, hist: [{ y: t.clientY, t: e.timeStamp }] };
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!g) return;
    const t = e.touches[0];
    const dx = t.clientX - g.x0, dy = t.clientY - g.y0;

    if (!g.dragging) {
      if (Math.abs(dx) < THRESHOLD && Math.abs(dy) < THRESHOLD) return;
      // Only a downward, mostly vertical pull that starts with the sheet scrolled
      // to its top is a dismiss. Anything else is the sheet's own scrolling.
      if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || g.sheet.scrollTop > 0) { g = null; return; }
      g.dragging = true;
      g.y0 += THRESHOLD;            // measure from here, so the sheet does not jump 8px
      g.sheet.classList.add('is-dragging');
    }

    e.preventDefault();
    const raw = t.clientY - g.y0;
    g.offset = raw >= 0 ? raw : rubber(raw, g.h);
    g.sheet.style.transform = `translateY(${g.offset}px)`;
    g.hist.push({ y: t.clientY, t: e.timeStamp });
    if (g.hist.length > 6) g.hist.shift();
  }, { passive: false });

  const end = (e) => {
    if (!g) return;
    const s = g;
    g = null;
    if (!s.dragging) return;

    // Velocity over the last ~100ms of samples, in px/s. Positive is downward.
    const last = s.hist[s.hist.length - 1];
    const first = s.hist.find(p => last.t - p.t <= 100) || s.hist[0];
    const dt = Math.max(1, last.t - first.t);
    const v = e.type === 'touchcancel' ? 0 : ((last.y - first.y) / dt) * 1000;

    const dismiss = s.offset + project(v) > s.h * 0.35;
    const distance = dismiss ? s.h - s.offset : Math.abs(s.offset);
    const speed = Math.max(Math.abs(v), 600);
    const dur = Math.min(0.4, Math.max(0.16, (EASE_SLOPE * distance) / speed));

    s.sheet.classList.remove('is-dragging');
    s.sheet.style.transitionDuration = `${dur}s`;
    s.sheet.style.transform = '';
    if (dismiss) s.backdrop.click();
    s.sheet.addEventListener('transitionend', function clear() {
      s.sheet.style.transitionDuration = '';
      s.sheet.removeEventListener('transitionend', clear);
    });
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
}

/* ---------------------------------------------------------------
 * Tab bar: where am I
 *
 * Six pages with a tab bar (account, profile, network, notifications, karaoke, gtt)
 * belong to no tab, and used to show none selected, so the bar could not answer
 * "where am I". As in an iOS tab app, a page reached from a tab keeps that tab
 * selected: tab pages record themselves for this session, other pages show the
 * last one recorded, and Home when there is none.
 * ------------------------------------------------------------- */
function initTabMemory() {
  const bar = document.querySelector('.tabbar');
  if (!bar) return;
  const own = bar.querySelector('.tab-item.active');
  if (own) {
    own.setAttribute('aria-current', 'page');
    try { sessionStorage.setItem('isot_tab', own.getAttribute('href')); } catch (e) { /* private mode */ }
    return;
  }
  let last = null;
  try { last = sessionStorage.getItem('isot_tab'); } catch (e) { /* private mode */ }
  const items = [...bar.querySelectorAll('.tab-item')];
  const pick = items.find(a => a.getAttribute('href') === last) ||
               items.find(a => a.getAttribute('href') === 'home.html');
  if (pick) pick.classList.add('active');
}

function initChrome() {
  initPasswordToggles();
  initCookieConsentBanner();
  initSheetGestures();
  initTabMemory();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initChrome);
} else {
  initChrome();
}

/* ── Basemap ──────────────────────────────────────────────────────────────
 * One place, so all five maps agree and a provider change is one edit.
 *
 * Esri's World Dark Gray Canvas. Two previous choices both broke, and both broke in
 * the same way — a 200 response carrying an image that says no:
 *
 *   · CARTO dark_all now watermarks "API KEY REQUIRED" across every tile. Amir
 *     reported exactly that ("the map all over around is api is required") and I
 *     tested the status code, got 200 and real-looking bytes, and told him the tiles
 *     were fine. The watermark is IN the image.
 *   · OpenStreetMap's own servers then returned HTTP 418 "Access blocked — App is not
 *     following the tile usage policy". Their tiles are for openstreetmap.org, not
 *     for use as an app basemap. That switch was mine and it was wrong.
 *
 * This one needs no key, and it is a "canvas" style: buildings are quiet blocks
 * rather than drawn footprints, labels are few and muted. It is built to sit under
 * data overlays, which is the whole job here — and it is dark natively, so the CSS
 * invert that made OSM's roads come out brown is gone.
 *
 * maxNativeZoom is the important number. The dark canvas has no tiles past zoom 16;
 * beyond that Esri serves a light grey "Map data not yet available" square. With
 * maxNativeZoom Leaflet stretches the z16 tile instead, which is soft but honest.
 *
 * Attribution is required by Esri's terms and is not optional.
 */
function isotBasemap(map) {
  document.body.classList.remove('map-dark');   // this style needs no inversion

  const layer = L.tileLayer(
    'https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    {
      maxZoom: 19,
      maxNativeZoom: 16,
      attribution: 'Esri, HERE, Garmin, &copy; OpenStreetMap contributors',
    }
  );

  // No silent fallback: the last two providers failed by serving a picture that said
  // "no" with a 200, which a fallback could never detect. A console line beats
  // swapping in something else that is also broken.
  layer.on('tileerror', (e) => {
    console.warn('basemap tile failed', e && e.coords);
  });

  layer.addTo(map);
  return layer;
}

/* ── WhatsApp group prompt ────────────────────────────────────────────────
 * Shown once, on the home screen, to somebody who has not dismissed it.
 *
 * Once, and dismissible, on purpose. A prompt that returns every visit is an
 * advert, and people learn to close it without reading — which costs you the one
 * moment it might actually have worked. Dismissal is remembered in localStorage:
 * it is a per-viewer convenience, not data anyone needs back, and it does not
 * justify a column or a round trip.
 *
 * Whichever way it is closed, the group stays in the burger menu, so this is a
 * nudge rather than the only route in.
 *
 * The key is versioned. It went out for about half an hour pointing at the old
 * chat.whatsapp.com/ISOTcommunity link, which joins nothing — so everyone who saw it
 * in that window tapped through, got a dead page, and had their answer recorded.
 * Bumping the key to _v2 gives those people one more prompt, now that it works.
 * Bump it again only for a reason this good; asking twice for nothing is how a prompt
 * turns into an advert.
 */
const WHATSAPP_GROUP = 'https://chat.whatsapp.com/JauT1Q2DUNhEdDHCoVPX7I';

function showWhatsAppPrompt() {
  let seen = null;
  try { seen = localStorage.getItem('isot_wa_prompt_v2'); } catch (e) { seen = 'skip'; }
  if (seen) return;

  const wrap = document.createElement('div');
  wrap.className = 'wa-backdrop';
  wrap.innerHTML = `
    <div class="wa-card" role="dialog" aria-modal="true" aria-labelledby="waTitle">
      <i class="fa-brands fa-whatsapp wa-mark"></i>
      <h2 id="waTitle">Join the ISOT group</h2>
      <p>Where the night actually gets organised — who is going, last-minute changes,
         and everything that never makes it onto a poster.</p>
      <a class="btn btn-pink" href="${WHATSAPP_GROUP}" target="_blank" rel="noopener" id="waGo">
        Open WhatsApp
      </a>
      <button type="button" class="btn btn-ghost" id="waLater">Not now</button>
      <p class="wa-foot">It stays in the menu if you change your mind.</p>
    </div>`;

  const close = () => {
    try { localStorage.setItem('isot_wa_prompt_v2', '1'); } catch (e) {}
    wrap.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };

  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  document.addEventListener('keydown', onKey);
  document.body.appendChild(wrap);
  wrap.querySelector('#waLater').addEventListener('click', close);
  // Opening the group counts as answered — it must not ask again next visit.
  wrap.querySelector('#waGo').addEventListener('click', close);
  setTimeout(() => wrap.querySelector('#waGo').focus(), 60);
}

/* ── "Not seen yet" dots ──────────────────────────────────────────────────
 * A small dot on a menu item until the page behind it has been opened once.
 *
 * The songbook has been in the menu for weeks and most members have never opened
 * it, so nobody knows they can heart a song to ask for it again. A dot is the
 * quietest thing that fixes that: it draws the eye once, and it is gone for good
 * the moment the page is visited — unlike a badge with a number, which keeps
 * shouting, or a popup, which interrupts.
 *
 * Per-viewer and disposable, so localStorage rather than a column.
 */
function markSeen(key) {
  try { localStorage.setItem('isot_seen_' + key, '1'); } catch (e) {}
}
function applyNewDots() {
  document.querySelectorAll('[data-newdot]').forEach((el) => {
    let seen = '1';
    try { seen = localStorage.getItem('isot_seen_' + el.dataset.newdot); } catch (e) {}
    if (seen) return;
    if (el.querySelector('.newdot')) return;
    const d = document.createElement('span');
    d.className = 'newdot';
    d.setAttribute('aria-label', 'not opened yet');
    el.appendChild(d);
  });
}
