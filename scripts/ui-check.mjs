// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
//
// The screen checker. `pnpm ui:check [--only a,b] [--flows]` against the running dev server.
//   CHECKS  every screen, at 390, 820 and 1280 px wide, light and dark: no sideways scroll, no console error,
//           no status of 400 or more, and a screenshot in data/ui-check/<name>-<width>-<scheme>.png.
//   FLOWS   interactions, run once at 1280 light, each in a fresh signed-in context. A flow throws to fail, and
//           returns a reason to say it skipped itself (e.g. it needs an assistant key that .env doesn't have).
//           A flow makes the records it changes (names starting "UI check") and drops them in `finally`;
//           it never changes the demo records, so every run of the CHECKS reads the same records. Two things do
//           grow with every run: the Activity feed (each make, change and drop is logged), and the intel queue,
//           as `find` and `intel-form` leave the searches they queue behind (no route deletes a job).
// By default nothing leaves this machine and nothing is spent: the run refuses an APP_URL that isn't this machine
// (UI_CHECK_REMOTE=1 allows it), the live chat flows skip unless UI_CHECK_LIVE=1, `find`
// and `intel-form` refuse while a worker polls the app, and every browser context aborts WhatsApp's connect, logout, check and send.
// Each task adds its screens to CHECKS and its interactions to FLOWS.
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium, devices } from 'playwright-core';
import { PROVIDERS } from '../src/lib/agent/providers.ts';

const APP_URL = process.env.APP_URL ?? 'http://127.0.0.1:3000';
// The browser: UI_CHROME, else this machine's /opt/pw-browsers/chromium when it has one, else the one Playwright installed.
const CHROME = process.env.UI_CHROME || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);
const WIDTHS = [390, 820, 1280];
const SCHEMES = ['light', 'dark'];
const SHOTS = 'data/ui-check';
// WhatsApp's routes with side effects: connect makes an instance and asks WhatsApp for a code, logout unlinks, check
// looks a number up on WhatsApp, send sends. No check or flow may call them: every browser context of the run aborts
// them and records the call (newContext), and the check or flow fails.
const WA_SIDE_EFFECTS = /\/api\/whatsapp\/(connect|logout|check|send)(\/|\?|$)/;

/**
 * `record` names a module instead of a `path`: the check opens that module's first record (newest first, not a
 * flow's), looked up through the records API when the run starts (`recordPaths`), so no check depends on an id.
 * @type {{ name: string, path?: string, record?: string, open?: (page: import('playwright-core').Page) => Promise<void>, status?: number, signedOut?: boolean }[]}
 */
export const CHECKS = [
  { name: 'login', path: '/login', signedOut: true },
  { name: 'login-error', path: '/login?error=1&wait=61', signedOut: true },
  { name: 'not-found', path: '/nope', status: 404 },
  { name: 'home', path: '/crm' },
  { name: 'crm-not-found', path: '/crm/nope/1', status: 404 },
  {
    name: 'chat-sheet',
    path: '/crm',
    open: async (page) => {
      await shellReady(page);
      await page.getByRole('button', { name: 'Chat', exact: true }).click();
      await page.getByRole('dialog').waitFor({ timeout: 10000 });
      await settled(page);
    },
  },
  { name: 'leads', path: '/crm/leads' },
  // The demo data has no contacts: the empty state, as for a niche with nothing in it.
  { name: 'contacts', path: '/crm/contacts', open: (page) => page.getByText('No contacts yet').waitFor({ timeout: 10000 }) },
  { name: 'deals', path: '/crm/deals' },
  { name: 'tasks', path: '/crm/tasks' },
  { name: 'messages', path: '/crm/messages' },
  { name: 'leads-filtered', path: '/crm/leads?v=New&sort=-googleRating&size=5&page=2' },
  { name: 'leads-200', path: '/crm/leads?size=200' },
  { name: 'meetings-empty', path: '/crm/meetings?q=zzzz', open: (page) => page.getByText('No meetings match').waitFor({ timeout: 10000 }) },
  // The list with the new-record sheet open, prefilled from the URL: a field's value is kept only when it is valid.
  {
    name: 'lead-new',
    path: '/crm/leads/new?industry=Dental&bogus=1&status=Nope',
    open: async (page) => {
      const sheet = page.getByRole('dialog', { name: 'New Lead' });
      await sheet.waitFor({ timeout: 10000 });
      await settled(page);
      const niche = await sheet.getByLabel('Niche', { exact: true }).inputValue();
      if (niche !== 'Dental') throw new Error(`Niche holds "${niche}", not Dental`);
      const status = sheet.getByLabel('Lead Status', { exact: true });
      if ((await status.getAttribute('data-placeholder')) === null) throw new Error(`Lead Status shows "${await status.textContent()}", not empty`);
      // Under 640 px the sheet fills the screen.
      const { width, height } = page.viewportSize();
      const box = await sheet.boundingBox();
      const at = box && [box.x, box.y, box.width, box.height].map(Math.round).join(',');
      if (width < 640 && at !== `0,0,${width},${height}`) throw new Error(`at ${width} px the sheet is at x,y,w,h ${at}, not the whole screen`);
    },
  },
  // The board: a column per stage, scrolled sideways inside its box.
  { name: 'deals-board', path: '/crm/deals?view=kanban', open: (page) => page.locator('[data-slot=kanban-item]').first().waitFor({ timeout: 10000 }) },
  // Filters from the URL: a chip per field filter, and the Filter button counts them with the system filter.
  {
    name: 'leads-filters',
    path: '/crm/leads?f.status=in:New|Replied&f.city=contains:a&sys=created7',
    open: async (page) => {
      await page.getByRole('button', { name: 'Lead Status: New, Replied', exact: true }).waitFor({ timeout: 10000 });
      await page.getByRole('button', { name: 'City: contains a', exact: true }).waitFor({ timeout: 10000 });
      const badge = await page.getByRole('button', { name: /^Filter/ }).locator('[data-slot=badge]').textContent();
      if (badge !== '3') throw new Error(`the Filter button counts "${badge}", not 3`);
    },
  },
  // The offering stats under the header.
  { name: 'offerings', path: '/crm/offerings', open: (page) => page.getByText('Approval rate', { exact: true }).waitFor({ timeout: 10000 }) },
  // Record pages: the header, the tabs and the details column (side by side from 1024 px, stacked below).
  { name: 'lead-record', record: 'leads', open: recordShown },
  { name: 'lead-timeline', record: 'leads', query: '?tab=timeline', open: timelineShown },
  // The Intel tab on a demo lead with no analysis: only a GET, so nothing is collected and nothing is spent.
  { name: 'lead-intel', record: 'leads', query: '?tab=intel', open: intelShown },
  { name: 'deal-record', record: 'deals', open: recordShown },
  { name: 'task-record', record: 'tasks', open: recordShown },
  { name: 'meeting-record', record: 'meetings', open: recordShown },
  // A message's page: the "Message" card first, then the offering of the record it is about.
  { name: 'message-record', record: 'messages', open: messageShown },
  // The pipeline: the kanban of lead statuses, then the lead sheet opened on its first card, on the Pitch tab.
  { name: 'pipeline', path: '/crm/pipeline', open: pipelineShown },
  { name: 'activity', path: '/crm/activity', open: activityShown },
  { name: 'find', path: '/crm/find', open: findShown },
  { name: 'assistant', path: '/crm/assistant', open: assistantShown },
  // Settings: a route per tab. Connect shows its masked token field in the flow, never in a shot.
  { name: 'settings-connect', path: '/crm/settings/connect', open: (page) => settingsShown(page, 'connect') },
  { name: 'settings-profile', path: '/crm/settings/profile', open: (page) => settingsShown(page, 'profile') },
  { name: 'settings-playbook', path: '/crm/settings/playbook', open: (page) => settingsShown(page, 'playbook') },
  { name: 'settings-pitch', path: '/crm/settings/pitch', open: (page) => settingsShown(page, 'pitch') },
  { name: 'settings-assistant', path: '/crm/settings/assistant', open: (page) => settingsShown(page, 'assistant') },
  { name: 'settings-brand', path: '/crm/settings/brand', open: (page) => settingsShown(page, 'brand') },
  {
    name: 'pipeline-sheet',
    path: '/crm/pipeline',
    open: async (page) => {
      await pipelineShown(page);
      // The first card with a drafted message, so the Pitch tab shows the message card and its buttons.
      await page.locator('[data-slot=kanban-item]').filter({ hasText: 'Draft ready' }).first().locator('a').click();
      const sheet = page.getByRole('dialog');
      await sheet.getByRole('tab', { name: 'Pitch', exact: true }).waitFor({ timeout: 10000 });
      await sheet.getByRole('tab', { name: 'Pitch', exact: true }).and(page.locator('[aria-selected=true]')).waitFor({ timeout: 10000 });
      await sheet.getByRole('heading', { name: 'Offerings', exact: true }).waitFor({ timeout: 10000 });
      await sheet.getByRole('button', { name: 'Copy', exact: true }).waitFor({ timeout: 10000 });
      await sheet.getByRole('button', { name: 'Mark sent', exact: true }).waitFor({ timeout: 10000 });
      await settled(page);
    },
  },
];

// The new-record sheet per module: its button on the list, the field Save needs, and what an empty Save says.
// Messages open Compose from their list, so their full sheet is reached at /crm/messages/new.
const NEW_RECORD = [
  { module: 'leads', single: 'Lead', field: 'First Name', required: null },
  { module: 'contacts', single: 'Contact', field: 'Last Name', required: 'Add a last name' },
  { module: 'accounts', single: 'Account', field: 'Account Name', required: 'Add an account name' },
  { module: 'deals', single: 'Deal', field: 'Deal Name', required: 'Add a deal name' },
  { module: 'tasks', single: 'Task', field: 'Subject', required: 'Add a subject' },
  { module: 'meetings', single: 'Meeting', field: 'Title', required: 'Add a title' },
  { module: 'calls', single: 'Call', field: 'Subject', required: 'Add a subject' },
  { module: 'offerings', single: 'Offering', field: 'Title', required: 'Add a title' },
  { module: 'messages', single: 'Message', field: 'Subject', required: 'Add a subject' },
];

/** @type {Record<string, (page: import('playwright-core').Page, api: Api) => Promise<void | string>>} */
export const FLOWS = {
  'sign-in': async (page) => {
    await page.context().clearCookies();
    await page.goto('/login');
    await page.fill('input[name=password]', 'not-the-password');
    await page.click('button[type=submit]');
    await page.getByText('Wrong password').waitFor({ timeout: 10000 });
    await page.fill('input[name=password]', password());
    await page.click('button[type=submit]');
    await page.waitForURL((url) => url.pathname === '/crm' || url.pathname.startsWith('/crm/'), { timeout: 30000 });
  },

  shell: async (page) => {
    await page.goto('/crm');
    await shellReady(page);
    const aside = page.locator('aside');

    // 1. Ctrl+B collapses the sidebar at 1280; the ContentHeader button opens it again.
    await page.keyboard.press('Control+b');
    await page.locator('[data-sidebar-collapsed]').waitFor({ timeout: 10000 });
    await page.locator('button:has(svg.lucide-panel-right-close)').click();
    await page.locator('[data-sidebar-collapsed]').waitFor({ state: 'detached', timeout: 10000 });

    // 2. Home is the active item on /crm, and only Home.
    const item = (href) => aside.locator(`[data-slot=accordion-menu-item]:has(> a[href="${href}"])`);
    if ((await item('/crm').getAttribute('data-selected')) !== 'true') throw new Error('Home is not marked active on /crm');
    if ((await item('/crm/pipeline').getAttribute('data-selected')) !== null) throw new Error('Pipeline is marked active on /crm');

    // 3. Picking a niche sets crm_niche and the counts change.
    const counts = async () => (await aside.locator('[data-slot=badge]').allTextContents()).join(',');
    const before = await counts();
    if (!before) throw new Error('the sidebar shows no counts');
    const trigger = aside.locator('button[aria-haspopup=menu]');
    await trigger.click();
    const pick = page.getByRole('menuitemradio').nth(1);
    const niche = (await pick.textContent()).trim();
    await pick.click();
    await until(async () => (await page.context().cookies()).some((c) => c.name === 'crm_niche' && c.value === encodeURIComponent(niche)), `crm_niche=${niche}`);
    await until(async () => (await counts()) !== before, `the counts to change for ${niche}`);
    await until(async () => (await trigger.textContent()).includes(niche), `the niche menu to show ${niche}`);

    // 4. At 820 the header menu button opens the nav sheet; Ctrl+B closes it. (Chat is a sheet trigger too.)
    await page.setViewportSize({ width: 820, height: 900 });
    await page.locator('header [data-slot=sheet-trigger]:has(svg.lucide-menu)').click();
    const sheet = page.getByRole('dialog');
    await sheet.locator('a[href="/crm/pipeline"]').waitFor({ timeout: 10000 });
    await page.keyboard.press('Control+b');
    await sheet.waitFor({ state: 'detached', timeout: 10000 });

    // 5. The account menu: Settings links to /crm/settings; Sign Out lands on /login.
    await page.setViewportSize({ width: 1280, height: 900 });
    await aside.locator('button[aria-haspopup=menu]').click();
    const settings = await page.getByRole('menuitem', { name: 'Settings' }).getAttribute('href');
    if (settings !== '/crm/settings') throw new Error(`Settings points to ${settings}`);
    await page.getByRole('menuitem', { name: 'Sign Out' }).click();
    await page.waitForURL((url) => url.pathname === '/login', { timeout: 30000 });
  },

  // The shell checks that need a module list (Task 4 ran before /crm/leads existed).
  'shell-nav': async (page) => {
    // 1. Leads is the active item on /crm/leads.
    await page.goto('/crm/leads');
    await shellReady(page);
    const leads = page.locator('aside [data-slot=accordion-menu-item]:has(> a[href^="/crm/leads"])');
    await until(async () => (await leads.getAttribute('data-selected')) === 'true', 'Leads to be marked active on /crm/leads');

    // 2. At 820, from /crm, the header menu button opens the nav sheet; Leads closes it and lands on /crm/leads.
    await page.setViewportSize({ width: 820, height: 900 });
    await page.goto('/crm');
    await shellReady(page);
    await page.locator('header [data-slot=sheet-trigger]:has(svg.lucide-menu)').click();
    const sheet = page.getByRole('dialog');
    await sheet.locator('[data-slot=accordion-menu-item] > a[href^="/crm/leads"]').click();
    await page.waitForURL((url) => url.pathname === '/crm/leads', { timeout: 30000 });
    await sheet.waitFor({ state: 'detached', timeout: 10000 });
  },

  search: async (page) => {
    await page.goto('/crm');
    await shellReady(page);
    const list = await (await page.request.get('/api/crm/records?module=leads')).json();
    const lead = list.records.find((r) => r.name && r.name.trim().length > 3);
    if (!lead) throw new Error('the demo data has no lead with a name');
    const dialog = page.getByRole('dialog');
    const input = dialog.locator('input[name=query]');

    // 1. Ctrl+K opens the dialog.
    await page.keyboard.press('Control+k');
    await input.waitFor({ timeout: 10000 });
    if ((await input.getAttribute('placeholder')) !== 'Search leads, contacts, accounts, deals') throw new Error('wrong search placeholder');

    // 2. A seeded lead's name shows under "Leads".
    await input.fill(lead.name);
    await dialog.locator('[data-slot=accordion-menu-label]', { hasText: 'Leads' }).waitFor({ timeout: 10000 });
    await dialog.locator('[data-slot=accordion-menu-item]', { hasText: lead.name }).first().waitFor({ timeout: 10000 });

    // 3. ArrowDown then Enter opens /crm/leads/<id> and closes the dialog.
    await input.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.waitForURL((url) => /^\/crm\/leads\/\d+$/.test(url.pathname), { timeout: 30000 });
    await dialog.waitFor({ state: 'detached', timeout: 10000 });

    // 4. A nonsense query shows "No matches".
    await page.goto('/crm');
    await shellReady(page);
    await page.keyboard.press('Control+k');
    await input.waitFor({ timeout: 10000 });
    await input.fill('zzqxjv-no-such-thing');
    await dialog.getByText('No matches').waitFor({ timeout: 10000 });
  },

  'chat-no-key': async (page) => {
    if (keyedProviders()) return 'a provider key is set';
    await page.goto('/crm');
    await shellReady(page);
    const chat = page.getByRole('button', { name: 'Chat', exact: true });
    const sheet = page.getByRole('dialog');
    const noKey = sheet.getByText('Add an API key to .env and restart the app.');

    // 1. The no-key line and "Models and keys" take the composer's place; New chat is off on an empty chat.
    await chat.click();
    await noKey.waitFor({ timeout: 10000 });
    const keys = await sheet.getByRole('link', { name: 'Models and keys' }).getAttribute('href');
    if (keys !== '/crm/settings/assistant') throw new Error(`Models and keys points to ${keys}`);
    if (await sheet.getByRole('textbox').count()) throw new Error('the composer shows without a key');
    if (!(await sheet.getByRole('button', { name: 'New chat' }).isDisabled())) throw new Error('New chat is on for an empty chat');
    const full = await sheet.getByRole('link', { name: 'Open in full' }).getAttribute('href');
    if (full !== '/crm/assistant') throw new Error(`Open in full points to ${full}`);
    await dockIs(page, { open: true, chat: null });

    // 2. Escape closes the sheet.
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached', timeout: 10000 });
    await dockIs(page, { open: false, chat: null });

    // 3. Reopening keeps the state: from the button, and from crm-dock on a full load at 1280.
    await chat.click();
    await noKey.waitFor({ timeout: 10000 });
    await dockIs(page, { open: true, chat: null });
    await page.reload();
    await shellReady(page);
    await noKey.waitFor({ timeout: 10000 });
    // Under 768 px a full load starts closed; opened, the sheet fills the screen.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await shellReady(page);
    await page.waitForTimeout(1000);
    if (await sheet.count()) throw new Error('the sheet reopened by itself at 390 px');
    await chat.click();
    await noKey.waitFor({ timeout: 10000 });
    await settled(page);
    const box = await sheet.boundingBox();
    const at = box && [box.x, box.y, box.width, box.height].map(Math.round).join(',');
    if (at !== '0,0,390,844') throw new Error(`at 390 px the sheet is at x,y,w,h ${at}, not the whole screen`);
  },

  'chat-live': async (page) => {
    const live = liveSkip();
    if (live) return live;
    if (!keyedProviders()) return 'no provider key is set';
    const started = Date.now();
    let id = null;
    try {
      await page.goto('/crm');
      await shellReady(page);
      const sheet = page.getByRole('dialog');
      const reply = sheet.locator('[data-chat-part=text]');
      const chat = page.getByRole('button', { name: 'Chat', exact: true });
      const box = sheet.getByRole('textbox');

      // 1. An unsent draft survives closing and reopening the sheet.
      await chat.click();
      await box.fill('Say hi');
      await page.keyboard.press('Escape');
      await sheet.waitFor({ state: 'detached', timeout: 10000 });
      await chat.click();
      if ((await box.inputValue()) !== 'Say hi') throw new Error('the draft was lost when the sheet closed');

      // 2. Sending it streams text into the sheet, clears the draft, and the reply ends without an error.
      await box.press('Enter');
      await sheet.getByText('Say hi', { exact: true }).waitFor({ timeout: 10000 });
      if (await box.inputValue()) throw new Error('sending left the text in the box');
      await reply.first().waitFor({ timeout: 120000 });
      await sheet.getByRole('status').waitFor({ state: 'detached', timeout: 300000 });
      if (await sheet.getByRole('alert').count()) throw new Error(`the reply failed: ${await sheet.getByRole('alert').first().textContent()}`);

      // 3. After the reply, crm-dock holds the chat id.
      await until(async () => typeof (await dockIn(page)).chat === 'number', 'crm-dock to hold the chat id');
      id = (await dockIn(page)).chat;

      // 4. A reload at 1280 (>= 768 px) reopens the sheet with the same chat.
      await page.reload();
      await shellReady(page);
      await sheet.getByText('Say hi', { exact: true }).waitFor({ timeout: 30000 });
      await reply.first().waitFor({ timeout: 10000 });
      if ((await dockIn(page)).chat !== id) throw new Error('the reload lost the chat');
    } finally {
      // The chat goes again, also when the flow failed before it read the id.
      await cleanup('chat-live', async () => {
        const { chats } = await (await page.request.get('/api/assistant/chats')).json();
        for (const c of chats)
          if (c.id === id || (c.title === 'Say hi' && c.updatedAt >= started)) await page.request.delete(`/api/assistant/chats/${c.id}`);
      });
    }
  },

  'chat-picker': async (page) => {
    const live = liveSkip();
    if (live) return live;
    if (keyedProviders() < 2) return 'fewer than two provider keys are set';
    await page.goto('/crm');
    await shellReady(page);
    const sheet = page.getByRole('dialog');
    await page.getByRole('button', { name: 'Chat', exact: true }).click();

    // Escape with the provider picker open closes the picker only; a second Escape closes the sheet.
    await sheet.locator('button[aria-haspopup=menu]').click();
    const menu = page.getByRole('menu');
    await menu.waitFor({ timeout: 10000 });
    await page.keyboard.press('Escape');
    await menu.waitFor({ state: 'detached', timeout: 10000 });
    await page.waitForTimeout(500);
    if (!(await sheet.count())) throw new Error('Escape on the open picker closed the sheet');
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached', timeout: 10000 });
  },

  list: async (page, api) => {
    // Two leads of its own, for the search and the selection.
    await api.create('leads', { firstName: 'UI check', lastName: 'list A' });
    await api.create('leads', { firstName: 'UI check', lastName: 'list B' });
    await page.goto('/crm/leads');
    await shellReady(page);
    const search = page.getByPlaceholder('Search leads');
    const rows = page.locator('tbody tr');
    const query = () => new URL(page.url()).searchParams;
    const header = (name) => page.locator('thead').getByRole('button', { name, exact: true });
    // The name cell's link ends with the name (after the initials avatar).
    const names = () => rows.evaluateAll((trs) => trs.map((tr) => tr.querySelector('a[href^="/crm/leads/"]')?.lastElementChild?.textContent?.trim() ?? ''));
    const onlyOurs = async () => {
      const shown = await names();
      return shown.length === 2 && shown.every((n) => n.startsWith('UI check list'));
    };

    // 1. Typing in the search puts q= in the URL.
    await search.fill('UI check list');
    await until(async () => query().get('q') === 'UI check list', 'q=UI check list in the URL');
    await until(onlyOurs, 'the two UI check leads to be listed');

    // 2. A header's menu (Metronic's: a click opens it) sorts, and puts sort= in the URL.
    await header('Name').click();
    await page.getByRole('menuitem', { name: 'Asc' }).click();
    await until(async () => query().get('sort') === 'name', 'sort=name in the URL');
    await until(async () => (await names()).join() === 'UI check list A,UI check list B', 'the rows to sort by name');

    // 3. Picking 10 rows per page sets the cookie crm_per=10.
    await page.locator('[data-slot=data-grid-pagination]').getByRole('combobox').click();
    await page.getByRole('option', { name: '10', exact: true }).click();
    await until(async () => (await page.context().cookies()).some((c) => c.name === 'crm_per' && c.value === '10'), 'the cookie crm_per=10');

    // 4. A row opens its record (from a cell that isn't a link), on a list scrolled down.
    await search.fill('');
    await until(async () => !query().has('q') && (await rows.count()) === 10, 'ten rows without the search');
    await page.setViewportSize({ width: 1280, height: 560 });
    await page.evaluate(() => window.scrollTo({ top: 200, behavior: 'instant' }));
    await until(async () => (await page.evaluate(() => window.scrollY)) > 100, 'the list to scroll');
    const cell = rows.nth(8).locator('td').last();
    await cell.hover();
    const scrolled = await page.evaluate(() => window.scrollY);
    const list = page.url();
    await cell.click();
    await page.waitForURL((url) => /^\/crm\/leads\/\d+$/.test(url.pathname), { timeout: 30000 });

    // 5. Back: the list URL and its scroll offset come back.
    await page.goBack();
    await page.waitForURL(list, { timeout: 30000 });
    await until(async () => Math.abs((await page.evaluate(() => window.scrollY)) - scrolled) <= 2, `the scroll offset ${scrolled} to come back`);
    await page.setViewportSize({ width: 1280, height: 900 });

    // 6. A column hidden in View Settings stays hidden after a reload.
    const viewSettings = page.getByRole('button', { name: 'View Settings' });
    await viewSettings.click();
    await page.getByRole('menuitemcheckbox', { name: 'City' }).click();
    await page.keyboard.press('Escape');
    await until(async () => (await header('City').count()) === 0, 'City to be hidden');
    await page.reload();
    await shellReady(page);
    await header('Name').waitFor({ timeout: 10000 });
    await until(async () => (await header('City').count()) === 0, 'City to stay hidden after the reload');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('crm.cols.leads') ?? 'null'));
    if (!Array.isArray(saved) || saved.includes('city')) throw new Error(`crm.cols.leads holds ${JSON.stringify(saved)}`);

    // 7. "Reset columns" brings the defaults back.
    await viewSettings.click();
    await page.getByRole('menuitem', { name: 'Reset columns' }).click();
    await until(async () => (await header('City').count()) === 1, 'City to come back');

    // 8. Two ticked rows stay ticked through a sort change. Changing the search leaves nothing selected, and going
    //    back to the first search doesn't bring the ticks back.
    await search.fill('UI check list');
    await until(onlyOurs, 'the two UI check leads to be listed again');
    const boxes = page.locator('tbody [role=checkbox]');
    const ticked = () => page.locator('tbody [role=checkbox][data-state=checked]').count();
    await boxes.nth(0).click();
    await boxes.nth(1).click();
    await until(async () => (await ticked()) === 2, 'two rows ticked');
    if (!/^\/crm\/leads$/.test(new URL(page.url()).pathname)) throw new Error('ticking a row opened it');
    await header('Name').click();
    await page.getByRole('menuitem', { name: 'Desc' }).click();
    await until(async () => query().get('sort') === '-name', 'sort=-name in the URL');
    await until(async () => (await names()).join() === 'UI check list B,UI check list A', 'the rows to sort by name, descending');
    if ((await ticked()) !== 2) throw new Error(`after a sort change ${await ticked()} rows are ticked, not 2`);
    await search.fill('UI check');
    await until(async () => query().get('q') === 'UI check', 'q=UI check in the URL');
    await until(onlyOurs, 'the same two leads under the new search');
    await until(async () => (await ticked()) === 0, 'the selection to clear');
    await search.fill('UI check list');
    await until(async () => query().get('q') === 'UI check list', 'q=UI check list in the URL again');
    await until(onlyOurs, 'the two UI check leads under the first search again');
    await page.waitForTimeout(500);
    if ((await ticked()) !== 0) throw new Error(`back on the first search, ${await ticked()} rows came back ticked`);
  },

  // Per module: open the new-record sheet, Save empty (the required field says so), then fill it and double-click
  // Save: one record, its URL and the toast. Landing on the record and the edit sheet are Task 11's (FLOW create-edit).
  'create-edit-delete': async (page, api) => {
    for (const { module, single, field, required } of NEW_RECORD) {
      const name = `UI check ${module}`;
      const sheet = page.getByRole('dialog', { name: `New ${single}` });
      if (module === 'messages') await page.goto('/crm/messages/new');
      else {
        await page.goto(`/crm/${module}`);
        await shellReady(page);
        await page.getByRole('button', { name: `New ${single}`, exact: true }).first().click();
      }
      await sheet.waitFor({ timeout: 10000 });
      const save = sheet.getByRole('button', { name: 'Save', exact: true });
      if (required) {
        await save.click();
        await sheet.getByText(required, { exact: true }).waitFor({ timeout: 10000 });
      }
      await sheet.getByLabel(new RegExp(`^${field}`)).fill(name);
      let mine = [];
      try {
        // The toast comes with the save, before the sheet goes to the record. A slow save (a cold dev server) can
        // put it between two of Playwright's polls, so the page looks for it on every frame, from before the click.
        await Promise.all([
          page.waitForFunction(
            (text) => [...document.querySelectorAll('[data-sonner-toast] *')].some((el) => el.textContent?.trim() === text),
            `${single} created`,
            { polling: 'raf', timeout: 10000 },
          ),
          save.dblclick(),
        ]);
        await page.waitForURL((url) => new RegExp(`^/crm/${module}/\\d+$`).test(url.pathname), { timeout: 30000 });
        // A second save would have landed by now.
        await page.waitForTimeout(1000);
      } finally {
        mine = (await records(page, module)).filter((r) => r.name === name);
        await api.drop(...mine.map((r) => r.id));
      }
      if (mine.length !== 1) throw new Error(`${mine.length} ${module} named "${name}" were made, not 1`);
      if (String(mine[0].id) !== new URL(page.url()).pathname.split('/').pop()) throw new Error(`the URL ${page.url()} is not ${module} ${mine[0].id}`);
    }
  },

  // "Create more" saves, keeps the sheet open and empties it.
  'create-more': async (page, api) => {
    await page.goto('/crm/tasks');
    await shellReady(page);
    await page.getByRole('button', { name: 'New Task', exact: true }).first().click();
    const sheet = page.getByRole('dialog', { name: 'New Task' });
    const subject = sheet.getByLabel(/^Subject/);
    const toasts = page.getByText('Task created', { exact: true });
    let mine = [];
    try {
      await sheet.getByRole('switch', { name: 'Create more' }).click();
      for (const n of [1, 2]) {
        await subject.fill(`UI check more ${n}`);
        await sheet.getByRole('button', { name: 'Save', exact: true }).click();
        await until(async () => (await toasts.count()) >= n, `toast ${n} "Task created"`);
        await until(async () => (await subject.inputValue()) === '', `the sheet to empty after save ${n}`);
        if (new URL(page.url()).pathname !== '/crm/tasks') throw new Error(`Create more went to ${page.url()}`);
      }
      // Emptied, it has no changes: Escape closes it without asking.
      await page.keyboard.press('Escape');
      await sheet.waitFor({ state: 'detached', timeout: 10000 });
    } finally {
      mine = (await records(page, 'tasks')).filter((r) => r.name.startsWith('UI check more'));
      await api.drop(...mine.map((r) => r.id));
    }
    if (mine.length !== 2) throw new Error(`${mine.length} tasks were made, not 2`);
  },

  // Leaving with changes asks "Discard your changes?"; without changes it just closes.
  discard: async (page) => {
    await page.goto('/crm/accounts');
    await shellReady(page);
    const open = () => page.getByRole('button', { name: 'New Account', exact: true }).first().click();
    const sheet = page.getByRole('dialog', { name: 'New Account' });
    const confirm = page.getByRole('alertdialog');

    // 1. Unchanged: Escape closes it.
    await open();
    await sheet.waitFor({ timeout: 10000 });
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached', timeout: 10000 });

    // 2. Typed in: Escape asks; Cancel keeps the sheet and the text.
    await open();
    const name = sheet.getByLabel(/^Account Name/);
    await name.fill('UI check discard');
    await page.keyboard.press('Escape');
    await confirm.getByText('Discard your changes?', { exact: true }).waitFor({ timeout: 10000 });
    await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
    await confirm.waitFor({ state: 'detached', timeout: 10000 });
    if ((await name.inputValue()) !== 'UI check discard') throw new Error('Cancel on the confirm lost the text');

    // 3. The sheet's Cancel asks too, and "Discard" closes it without saving.
    await sheet.getByRole('button', { name: 'Cancel', exact: true }).click();
    await confirm.getByRole('button', { name: 'Discard', exact: true }).click();
    await sheet.waitFor({ state: 'detached', timeout: 10000 });
    if ((await records(page, 'accounts')).some((r) => r.name.startsWith('UI check'))) throw new Error('Discard saved the account');
  },

  // Header New -> Message: a blank subject stays on the screen; with one, "Draft saved" and the page stays.
  compose: async (page, api) => {
    await page.goto('/crm');
    await shellReady(page);
    let posts = 0;
    page.on('request', (r) => {
      if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/crm/records') posts++;
    });
    await page.getByRole('button', { name: 'New', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Message', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'New message' });
    const subject = sheet.getByLabel(/^Subject/);
    await subject.waitFor({ timeout: 10000 });
    await until(() => subject.evaluate((el) => el === document.activeElement), 'Subject to have the focus');
    const status = await sheet.getByLabel('Status', { exact: true }).textContent();
    if (status.trim() !== 'Draft') throw new Error(`Status starts as "${status}", not Draft`);

    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await sheet.getByText('Add a subject', { exact: true }).waitFor({ timeout: 10000 });
    if (posts) throw new Error('a blank subject reached the server');

    await subject.fill('UI check compose');
    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    let mine = [];
    try {
      await page.getByText('Draft saved', { exact: true }).waitFor({ timeout: 10000 });
      await sheet.waitFor({ state: 'detached', timeout: 10000 });
      if (new URL(page.url()).pathname !== '/crm') throw new Error(`saving a draft went to ${page.url()}`);
    } finally {
      mine = (await records(page, 'messages')).filter((r) => r.name === 'UI check compose');
      await api.drop(...mine.map((r) => r.id));
    }
    if (mine.length !== 1 || mine[0].data.status !== 'Draft') throw new Error(`the drafts made: ${JSON.stringify(mine.map((r) => r.data))}`);
  },

  // A lookup finds a record by typing; tags come from the suggestions or typed, in the suggested spelling.
  'lookup-tags': async (page, api) => {
    const account = (await records(page, 'accounts')).find((r) => !r.name.startsWith('UI check') && r.name.length > 3);
    if (!account) throw new Error('the demo data has no account');

    // 1. In a new deal, the Account lookup finds the seeded account by typing; the deal saves with it.
    await page.goto('/crm/deals');
    await shellReady(page);
    await page.getByRole('button', { name: 'New Deal', exact: true }).first().click();
    const deal = page.getByRole('dialog', { name: 'New Deal' });
    const lookup = deal.getByLabel('Account', { exact: true });
    await lookup.click();
    await deal.getByPlaceholder('Search accounts').fill(account.name.slice(0, 5));
    await deal.getByRole('option', { name: account.name }).click();
    await until(async () => (await lookup.textContent()).includes(account.name), `the lookup to show ${account.name}`);
    await deal.getByLabel(/^Deal Name/).fill('UI check lookup');
    await deal.getByRole('button', { name: 'Save', exact: true }).click();
    await page.waitForURL((url) => /^\/crm\/deals\/\d+$/.test(url.pathname), { timeout: 30000 });
    const deals = (await records(page, 'deals')).filter((r) => r.name === 'UI check lookup');
    await api.drop(...deals.map((r) => r.id));
    if (deals.length !== 1 || deals[0].data.account !== account.id) throw new Error(`the deal saved ${JSON.stringify(deals.map((r) => r.data))}`);

    // 2. In a new lead, Tags adds "Reviews" from the suggestions, and a typed "slow site" becomes "Slow site".
    //    Escape closes only the menu.
    await page.goto('/crm/leads');
    await shellReady(page);
    await page.getByRole('button', { name: 'New Lead', exact: true }).first().click();
    const lead = page.getByRole('dialog', { name: 'New Lead' });
    const tags = lead.getByLabel('Tags', { exact: true });
    await tags.click();
    // The menu lists 12 tags at a time, A to Z, so typing narrows it to the one wanted.
    const input = lead.getByPlaceholder('Add a tag');
    await input.fill('rev');
    await lead.getByRole('option', { name: 'Reviews', exact: true }).click();
    await until(async () => (await input.inputValue()) === '', 'the tag box to empty after a pick');
    await input.fill('slow site');
    await input.press('Enter');
    const chips = () => tags.locator('[data-slot=badge]').allTextContents();
    await until(async () => (await chips()).join() === 'Reviews,Slow site', 'the chips Reviews and Slow site');
    await page.keyboard.press('Escape');
    await input.waitFor({ state: 'detached', timeout: 10000 });
    await page.waitForTimeout(300);
    if (!(await lead.count()) || (await page.getByRole('alertdialog').count())) throw new Error('Escape in the tag menu reached the sheet');
    await lead.getByLabel(/^First Name/).fill('UI check tags');
    await lead.getByRole('button', { name: 'Save', exact: true }).click();
    await page.waitForURL((url) => /^\/crm\/leads\/\d+$/.test(url.pathname), { timeout: 30000 });
    const leads = (await records(page, 'leads')).filter((r) => r.name === 'UI check tags');
    await api.drop(...leads.map((r) => r.id));
    if (leads.length !== 1 || leads[0].data.tags !== 'Reviews, Slow site') throw new Error(`the lead saved ${JSON.stringify(leads.map((r) => r.data))}`);
  },

  // Filter → "Find a field" → Lead Status, tick New: the URL and the button's badge follow. "Clear" removes it all.
  filters: async (page) => {
    await page.goto('/crm/leads');
    await shellReady(page);
    const query = () => new URL(page.url()).searchParams;
    const filter = page.getByRole('button', { name: /^Filter/ });
    const badge = filter.locator('[data-slot=badge]');
    const badgeIs = async (n) => (n ? (await badge.count()) === 1 && (await badge.textContent()) === n : (await badge.count()) === 0);

    // 1. The field list narrows to Lead Status; picking it opens its chip.
    await filter.click();
    await page.getByPlaceholder('Find a field').fill('Status');
    await page.getByRole('option', { name: 'Lead Status', exact: true }).click();

    // 2. Ticking New puts f.status=in:New in the URL and a badge of 1 on the button.
    await page.getByRole('option', { name: /^New/ }).click();
    await until(async () => query().get('f.status') === 'in:New', 'f.status=in:New in the URL');
    await until(() => badgeIs('1'), 'a badge of 1 on Filter');
    await page.getByRole('button', { name: 'Lead Status: New', exact: true }).waitFor({ timeout: 10000 });
    await page.keyboard.press('Escape');

    // A system filter too, so "Clear" has more than one thing to remove.
    await filter.click();
    await page.getByRole('option', { name: 'Created in last 7 days', exact: true }).click();
    await until(async () => query().get('sys') === 'created7', 'sys=created7 in the URL');
    await until(() => badgeIs('2'), 'a badge of 2 on Filter');

    // 3. "Clear" removes everything: the URL's filters, the badge and the chip.
    await page.getByRole('option', { name: 'Clear', exact: true }).click();
    await until(async () => ![...query().keys()].some((k) => k.startsWith('f.') || k === 'sys'), 'no filters in the URL');
    await until(() => badgeIs(null), 'no badge on Filter');
    await until(async () => (await page.getByRole('button', { name: /^Lead Status:/ }).count()) === 0, 'the Lead Status chip to go');
  },

  // Tick two leads: "Update field" sets both to Contacted; then Delete, confirmed, removes one.
  bulk: async (page, api) => {
    await api.create('leads', { firstName: 'UI check', lastName: 'bulk 1' });
    await api.create('leads', { firstName: 'UI check', lastName: 'bulk 2' });
    await page.goto('/crm/leads?q=UI+check+bulk');
    await shellReady(page);
    const rows = page.locator('tbody tr');
    const texts = () => rows.allTextContents();
    await until(async () => (await texts()).length === 2 && (await texts()).every((t) => t.includes('UI check bulk')), 'the two UI check leads');

    // 1. Two ticked rows: the pill reads "2 selected".
    const boxes = page.locator('tbody [role=checkbox]');
    await boxes.nth(0).click();
    await boxes.nth(1).click();
    await page.getByText('2 selected', { exact: true }).waitFor({ timeout: 10000 });

    // 2. "Update field" → Lead Status → Contacted → Save: both rows show Contacted.
    await page.getByRole('button', { name: 'Update field', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Mass update 2 leads' });
    await dialog.waitFor({ timeout: 10000 });
    await dialog.getByLabel('Field', { exact: true }).click();
    await page.getByRole('option', { name: 'Lead Status', exact: true }).click();
    await dialog.getByLabel('New value', { exact: true }).click();
    await page.getByRole('option', { name: 'Contacted', exact: true }).click();
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await dialog.waitFor({ state: 'detached', timeout: 10000 });
    await until(async () => (await texts()).filter((t) => t.includes('Contacted')).length === 2, 'both rows to show Contacted');
    await until(async () => (await page.getByText(/^\d+ selected$/).count()) === 0, 'the selection to clear after the save');

    // 3. One ticked row, Delete → "Delete 1 lead" → Delete: the row is gone.
    await boxes.nth(0).click();
    await page.getByText('1 selected', { exact: true }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await page.getByRole('alertdialog', { name: 'Delete 1 lead' }).getByRole('button', { name: 'Delete', exact: true }).click();
    await until(async () => (await rows.count()) === 1, 'one row left');
    const left = (await records(page, 'leads')).filter((r) => r.name.startsWith('UI check bulk'));
    if (left.length !== 1 || left[0].data.status !== 'Contacted') throw new Error(`the UI check bulk leads left: ${JSON.stringify(left.map((r) => r.data))}`);
  },

  // A lead without an offering dropped on "Ready to pitch": the server refuses, the toast says why and the card
  // goes back to Pending offering. The drop doesn't open the record either.
  'board-refusal': async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'board', status: 'Pending offering' });
    await page.goto('/crm/leads?view=kanban&q=UI+check+board');
    await shellReady(page);
    const column = (value) => page.locator(`[data-slot=kanban-column][data-value="${value}"]`);
    const card = (value) => column(value).locator('[data-slot=kanban-item]').filter({ hasText: 'UI check board' });
    await card('Pending offering').waitFor({ timeout: 10000 });

    const from = await card('Pending offering').boundingBox();
    const to = await column('Ready to pitch').boundingBox();
    if (!from || !to) throw new Error('the card or the Ready to pitch column has no box');
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2, { steps: 5 });
    await page.mouse.move(to.x + to.width / 2, to.y + 80, { steps: 20 });
    await page.mouse.up();

    await page.getByText('Add an offering first', { exact: true }).waitFor({ timeout: 10000 });
    await card('Pending offering').waitFor({ timeout: 10000 });
    if (await card('Ready to pitch').count()) throw new Error('the card stayed in Ready to pitch');
    const lead = (await records(page, 'leads')).find((r) => r.id === id);
    if (lead?.data.status !== 'Pending offering') throw new Error(`the lead's status is ${lead?.data.status}, not Pending offering`);
    await page.waitForTimeout(500);
    if (new URL(page.url()).pathname !== '/crm/leads') throw new Error(`the drop went to ${page.url()}`);
  },

  // A finger on a phone (iPhone 13): resting on a card picks it up, and it can be dragged to the next stage; a plain
  // swipe still scrolls the board sideways. Touches go in through CDP, as a touch screen sends them.
  'board-touch': async (page, api) => {
    const id = await api.create('deals', { name: 'UI check touch', stage: 'Qualification' });
    const phone = await newContext(page.context().browser(), {
      ...devices['iPhone 13'],
      baseURL: APP_URL,
      storageState: await page.context().storageState(),
    });
    try {
      const tab = await phone.newPage();
      const errors = [];
      tab.on('pageerror', (err) => errors.push(String(err.message ?? err)));
      await tab.goto('/crm/deals?view=kanban&q=UI+check+touch');
      await shellReady(tab);
      const column = (value) => tab.locator(`[data-slot=kanban-column][data-value="${value}"]`);
      const card = (value) => column(value).locator('[data-slot=kanban-item]').filter({ hasText: 'UI check touch' });
      await card('Qualification').waitFor({ timeout: 10000 });
      const cdp = await phone.newCDPSession(tab);
      const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
      const viewport = tab.locator('[data-slot=kanban-board]').locator('xpath=ancestor::*[@data-radix-scroll-area-viewport][1]');
      const scrolled = () => viewport.evaluate((el) => el.scrollLeft);

      // 1. Rest on the card past the hold, then slide right: the card moves to "Needs analysis" (the next column,
      //    mostly off screen at 390), and the stage is saved.
      const box = await card('Qualification').boundingBox();
      if (!box) throw new Error('the card has no box');
      const x = box.x + 40;
      const y = box.y + box.height / 2;
      await touch('touchStart', x, y);
      await tab.waitForTimeout(400);
      for (let i = 1; i <= 18; i++) {
        await touch('touchMove', x + i * 10, y);
        await tab.waitForTimeout(16);
      }
      await tab.waitForTimeout(150);
      await touch('touchEnd', x + 180, y);
      await until(
        async () => (await records(page, 'deals')).find((r) => r.id === id)?.data.stage === 'Needs analysis',
        "the deal's stage to be saved as Needs analysis",
      );
      await card('Needs analysis').waitFor({ timeout: 10000 });
      if (new URL(tab.url()).pathname !== '/crm/deals') throw new Error(`the drop went to ${tab.url()}`);
      // dnd-kit's drop animation (250 ms) slides the dragged copy onto the card, and that copy takes no touch
      // gestures (touch-action: none), so the swipe waits for it to go.
      await tab.locator('[data-slot=kanban-overlay]').waitFor({ state: 'detached', timeout: 10000 });

      // 2. A quick swipe to the left, starting on the card, scrolls the board instead of picking the card up.
      await viewport.evaluate((el) => (el.scrollLeft = 0));
      const at = await card('Needs analysis').boundingBox();
      if (!at) throw new Error('the moved card has no box');
      const sx = Math.min(at.x + 40, 370);
      const sy = at.y + at.height / 2;
      await touch('touchStart', sx, sy);
      for (let i = 1; i <= 8; i++) {
        await touch('touchMove', sx - i * 25, sy);
        await tab.waitForTimeout(10);
      }
      await touch('touchEnd', sx - 200, sy);
      await until(async () => (await scrolled()) > 50, 'the swipe to scroll the board sideways');
      if (await tab.locator('[data-slot=kanban][data-dragging=true]').count()) throw new Error('the swipe picked the card up');
      if ((await records(page, 'deals')).find((r) => r.id === id)?.data.stage !== 'Needs analysis') throw new Error('the swipe moved the deal');
      if (errors.length) throw new Error(`page error on the phone: ${errors[0].split('\n')[0].slice(0, 200)}`);
    } finally {
      await phone.close();
      await api.drop(id);
    }
  },

  // Timestamps are formatted in the viewer's zone (the tz cookie), on the server too. Two zones 25 hours apart print
  // different days for the same instant, with JavaScript off; and a browser with no cookie sets it and refreshes cleanly.
  'time-zone': async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'time zone' });
    const res = await page.request.get(`/api/crm/records/${id}`);
    if (!res.ok()) throw new Error(`reading the lead failed: ${res.status()}`);
    const createdAt = (await res.json()).record.createdAt;
    const state = await page.context().storageState();
    const browser = page.context().browser();
    const contexts = [];
    try {
      const texts = [];
      for (const timeZone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
        const context = await newContext(browser, { baseURL: APP_URL, javaScriptEnabled: false, storageState: state });
        contexts.push(context);
        await context.addCookies([{ name: 'tz', value: timeZone, url: APP_URL }]);
        const tab = await context.newPage();
        await tab.goto('/crm/leads?view=kanban&q=UI+check+time+zone');
        const want = new Intl.DateTimeFormat('en-US', {
          month: 'short',
          day: 'numeric',
          timeZone,
          ...(new Date(createdAt).getUTCFullYear() !== new Date().getUTCFullYear() ? { year: 'numeric' } : {}),
        }).format(createdAt);
        const card = tab.locator('[data-slot=kanban-item]').filter({ hasText: 'UI check time zone' });
        await card.first().waitFor({ timeout: 10000 });
        const got = (await card.first().locator('time[title=Created]').textContent())?.trim();
        if (got !== want) throw new Error(`the card's created day in ${timeZone} reads "${got}", not "${want}"`);
        texts.push(got);
      }
      if (texts[0] === texts[1]) throw new Error(`both zones print "${texts[0]}"; the server isn't using the cookie's zone`);

      // The saved sign-in state already holds a tz cookie (the login page wrote one): drop it, so this browser has none.
      const noTz = { ...state, cookies: state.cookies.filter((c) => c.name !== 'tz') };
      const cairo = await newContext(browser, { baseURL: APP_URL, timezoneId: 'Africa/Cairo', storageState: noTz });
      contexts.push(cairo);
      const errors = [];
      const tab = await cairo.newPage();
      tab.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
      tab.on('pageerror', (err) => errors.push(String(err.message ?? err)));
      if ((await cairo.cookies()).some((c) => c.name === 'tz')) throw new Error('the Cairo context starts with a tz cookie');
      await tab.goto('/crm/leads');
      await until(
        async () => (await cairo.cookies()).some((c) => c.name === 'tz' && decodeURIComponent(c.value) === 'Africa/Cairo'),
        'the tz cookie to become Africa/Cairo',
        5000,
      );
      await shellReady(tab);
      await tab.waitForTimeout(1500);
      if (errors.length) throw new Error(`console or page error: ${errors[0].split('\n')[0].slice(0, 200)}`);
    } finally {
      for (const context of contexts) await context.close();
    }
  },

  // A mass update that fails for some rows (checklist B3: a bulk action never reaches rows the list doesn't show).
  // The lead that saved leaves the list and loses its tick; the refused one stays ticked, and the dialog counts it.
  'bulk-partial': async (page, api) => {
    const ready = await api.create('leads', { firstName: 'UI check', lastName: 'partial ready', status: 'New' });
    const stuck = await api.create('leads', { firstName: 'UI check', lastName: 'partial stuck', status: 'New' });
    const offering = await api.create('offerings', { title: 'UI check partial offering', related: ready });
    try {
      await page.goto('/crm/leads?q=UI+check+partial&f.status=in:New');
      await shellReady(page);
      const rows = page.locator('tbody tr');
      const texts = () => rows.allTextContents();
      await until(async () => (await texts()).length === 2 && (await texts()).every((t) => t.includes('UI check partial')), 'the two UI check partial leads');
      const boxes = page.locator('tbody [role=checkbox]');
      await boxes.nth(0).click();
      await boxes.nth(1).click();
      await page.getByText('2 selected', { exact: true }).waitFor({ timeout: 10000 });

      // 1. Both to "Ready to pitch": the lead with an offering saves and leaves the list (it isn't New any more);
      //    the other is refused, stays open in the dialog, and is the only tick left.
      await page.getByRole('button', { name: 'Update field', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Mass update 2 leads' });
      await dialog.waitFor({ timeout: 10000 });
      await dialog.getByLabel('Field', { exact: true }).click();
      await page.getByRole('option', { name: 'Lead Status', exact: true }).click();
      await dialog.getByLabel('New value', { exact: true }).click();
      await page.getByRole('option', { name: 'Ready to pitch', exact: true }).click();
      await dialog.getByRole('button', { name: 'Save', exact: true }).click();
      const left = page.getByRole('dialog', { name: 'Mass update 1 lead' });
      await left.getByText('Add an offering first', { exact: true }).waitFor({ timeout: 10000 });
      await until(async () => (await texts()).length === 1 && (await texts())[0].includes('partial stuck'), 'only the refused lead in the list');
      await page.getByText('1 selected', { exact: true }).waitFor({ timeout: 10000 });
      // The open dialog hides the page from the accessibility tree, so the tick is found by its role attribute.
      const tick = rows.filter({ hasText: 'partial stuck' }).locator('[role=checkbox]');
      if ((await tick.getAttribute('aria-checked')) !== 'true') throw new Error('the refused lead lost its tick');
      const statuses = async () => Object.fromEntries((await records(page, 'leads')).filter((r) => r.id === ready || r.id === stuck).map((r) => [r.id, r.data.status]));
      let now = await statuses();
      if (now[ready] !== 'Ready to pitch' || now[stuck] !== 'New') throw new Error(`after the first save: ${JSON.stringify(now)}`);

      // 2. Saving again ("Contacted") reaches only the ticked lead: the one that moved keeps Ready to pitch.
      await left.getByLabel('New value', { exact: true }).click();
      await page.getByRole('option', { name: 'Contacted', exact: true }).click();
      await left.getByRole('button', { name: 'Save', exact: true }).click();
      await left.waitFor({ state: 'detached', timeout: 10000 });
      await until(async () => (await rows.filter({ hasText: 'UI check partial' }).count()) === 0, 'the list to be empty');
      now = await statuses();
      if (now[ready] !== 'Ready to pitch' || now[stuck] !== 'Contacted') throw new Error(`after the second save: ${JSON.stringify(now)}`);
    } finally {
      await api.drop(offering, ready, stuck);
    }
  },

  // Per module, on a record it makes (Task 8's create, now that the record page exists): Save lands on the record's
  // page with "<Single> created"; the pencil "Edit (E)" opens "Edit <Single>" without "Create more", and Escape closes
  // it quietly while nothing changed; a change saves with a PATCH and "Saved", and the page shows it.
  'create-edit': async (page, api) => {
    for (const { module, single, field } of NEW_RECORD) {
      const name = `UI check ${module}`;
      const sheet = page.getByRole('dialog', { name: `New ${single}` });
      if (module === 'messages') await page.goto('/crm/messages/new');
      else {
        await page.goto(`/crm/${module}`);
        await shellReady(page);
        await page.getByRole('button', { name: `New ${single}`, exact: true }).first().click();
      }
      await sheet.getByLabel(new RegExp(`^${field}`)).fill(name);
      try {
        // 1. The record's page, with the toast.
        await Promise.all([toastSeen(page, `${single} created`), sheet.getByRole('button', { name: 'Save', exact: true }).click()]);
        await page.waitForURL((url) => new RegExp(`^/crm/${module}/\\d+$`).test(url.pathname), { timeout: 30000 });
        const path = new URL(page.url()).pathname;
        await landed(page, path);
        await page.getByRole('heading', { level: 1, name }).waitFor({ timeout: 10000 });

        // 2. The edit sheet: no "Create more"; unchanged, Escape closes it without asking and the page stays.
        const edit = page.getByRole('dialog', { name: `Edit ${single}` });
        await page.getByTitle('Edit (E)').click();
        await edit.waitFor({ timeout: 10000 });
        if (await edit.getByText('Create more').count()) throw new Error(`the edit sheet of a ${module} record offers Create more`);
        await settled(page);
        await page.keyboard.press('Escape');
        await edit.waitFor({ state: 'detached', timeout: 10000 });
        await page.waitForTimeout(300);
        if (await page.getByRole('alertdialog').count()) throw new Error(`Escape on an unchanged ${module} edit sheet asked to discard`);
        if (new URL(page.url()).pathname !== path) throw new Error(`Escape on the ${module} edit sheet went to ${page.url()}`);

        // 3. A change: one PATCH to the record, "Saved", and the heading shows the new name.
        await page.getByTitle('Edit (E)').click();
        await edit.waitFor({ timeout: 10000 });
        const renamed = `${name} edited`;
        await edit.getByLabel(new RegExp(`^${field}`)).fill(renamed);
        const patched = page.waitForRequest((r) => r.method() === 'PATCH' && new URL(r.url()).pathname === `/api/crm/records/${path.split('/').pop()}`, {
          timeout: 10000,
        });
        await Promise.all([toastSeen(page, 'Saved'), edit.getByRole('button', { name: 'Save', exact: true }).click()]);
        await patched;
        await edit.waitFor({ state: 'detached', timeout: 10000 });
        await page.getByRole('heading', { level: 1, name: renamed }).waitFor({ timeout: 10000 });
      } finally {
        const mine = (await records(page, module)).filter((r) => r.name.startsWith(name));
        await api.drop(...mine.map((r) => r.id));
      }
    }
  },

  // The lead's status quick menu (C5): "Ready to pitch" without an offering is refused; the toast says why and the
  // chip keeps Pending offering.
  'picker-refusal': async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'picker', status: 'Pending offering' });
    await page.goto(`/crm/leads/${id}`);
    await shellReady(page);
    const chip = page.getByRole('button', { name: 'Lead Status: Pending offering', exact: true });
    await chip.click();
    await page.getByRole('menuitem', { name: 'Ready to pitch' }).click();
    await page.getByText('Add an offering first', { exact: true }).waitFor({ timeout: 10000 });
    await chip.waitFor({ timeout: 10000 });
    if (await page.getByRole('button', { name: 'Lead Status: Ready to pitch', exact: true }).count()) throw new Error('the chip shows Ready to pitch');
    const lead = (await records(page, 'leads')).find((r) => r.id === id);
    if (lead?.data.status !== 'Pending offering') throw new Error(`the lead's status is ${lead?.data.status}, not Pending offering`);
    // The chip still works: Contacted saves.
    await chip.click();
    await page.getByRole('menuitem', { name: 'Contacted' }).click();
    await page.getByRole('button', { name: 'Lead Status: Contacted', exact: true }).waitFor({ timeout: 10000 });
  },

  // The Intel tab (D9) on a lead of its own with no website, niche "UI check niche" and town "UI check town", which no
  // cache holds: starting an analysis only queues Maps and Google jobs for the worker (it refuses while one polls the
  // app), so nothing leaves this machine and nothing is spent. The jobs stay queued. Never run this on a demo lead or
  // on one with a website: that audits the site straight from here with the PageSpeed key.
  'intel-form': async (page, api) => {
    await refuseIfWorker(page.request);
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'intel form', industry: 'UI check niche', city: 'UI check town', status: 'Pending offering' });
    await page.goto(`/crm/leads/${id}?tab=intel`);
    await shellReady(page);

    // 1. No analysis: the form, filled from the record; the searches placeholder shows the server's defaults.
    await page.getByText('Analyse against local competitors', { exact: true }).waitFor({ timeout: 10000 });
    const niche = page.getByLabel('Business type', { exact: true });
    const where = page.getByLabel('City and country', { exact: true });
    if ((await niche.inputValue()) !== 'UI check niche') throw new Error(`Business type holds "${await niche.inputValue()}"`);
    if ((await where.inputValue()) !== 'UI check town') throw new Error(`City and country holds "${await where.inputValue()}"`);
    const box = page.getByLabel('Searches to check, one per line', { exact: true });
    const hint = await box.getAttribute('placeholder');
    if (hint !== 'ui check niche ui check town\nbest ui check niche in ui check town\nui check niche near me') throw new Error(`the searches placeholder reads ${JSON.stringify(hint)}`);
    if (await page.getByRole('button', { name: 'Cancel', exact: true }).count()) throw new Error('the first form offers Cancel');

    // 2. Run analysis: the head names it and the pending banner shows (no worker runs here, so it stays pending).
    await niche.fill('UI check niche');
    await where.fill('UI check town');
    await page.getByRole('button', { name: 'Run analysis', exact: true }).click();
    await page.getByRole('heading', { name: 'UI check niche in UI check town', exact: true }).waitFor({ timeout: 15000 });
    await page.getByText('Collecting Maps, Google results and site checks.').waitFor({ timeout: 10000 });
    await page.getByText(/checks? running/).waitFor({ timeout: 10000 });

    // 3. Settings opens the form with the analysis's fields; Cancel closes it again.
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByText('Analysis settings', { exact: true }).waitFor({ timeout: 10000 });
    if ((await box.inputValue()) !== 'ui check niche ui check town\nbest ui check niche in ui check town\nui check niche near me') throw new Error(`the searches hold ${JSON.stringify(await box.inputValue())}`);
    await page.getByRole('button', { name: 'Run again', exact: true }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('heading', { name: 'UI check niche in UI check town', exact: true }).waitFor({ timeout: 10000 });
  },

  // The filled-in tab, from a fixture: GET of the analysis is answered by the browser and never reaches the server, so
  // nothing is collected or spent. At each width and scheme: no sideways page scroll (the tables scroll in their
  // cards), a screenshot in data/ui-check/intel-tables-<width>-<scheme>.png; then, at 1280 light, Save to Offering.
  'intel-tables': async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'intel tables', industry: 'UI check niche', city: 'UI check town', status: 'Pending offering' });
    const browser = page.context().browser();
    const state = await page.context().storageState();
    const fixture = intelFixture(id, Date.now());
    for (const [width, scheme] of [[1280, 'light'], [1280, 'dark'], [390, 'light'], [390, 'dark']]) {
      const context = await newContext(browser, { baseURL: APP_URL, viewport: { width, height: 900 }, colorScheme: scheme, storageState: state });
      try {
        const tab = await context.newPage();
        const problems = [];
        tab.on('pageerror', (err) => problems.push(String(err.message ?? err)));
        // The one 404 the flow provokes: the report's second save, below.
        const provoked = (m) => /status of 404/.test(m.text()) && m.location().url.endsWith(`/api/intel/report/${id}`);
        tab.on('console', (m) => m.type() === 'error' && !provoked(m) && problems.push(m.text()));
        let report = 200;
        let reached = 0;
        let served = fixture;
        await tab.route(`**/api/intel/analysis/${id}`, (route) => {
          if (route.request().method() !== 'GET') return route.abort();
          return route.fulfill({ json: served });
        });
        await tab.route(`**/api/intel/report/${id}`, (route) => {
          if (route.request().method() !== 'POST') return route.abort();
          reached++;
          return report === 200 ? route.fulfill({ json: { file: { id: 1, name: 'report.html' } } }) : route.fulfill({ status: 404, json: { errors: ['No analysis yet'] } });
        });
        await tab.goto(`/crm/leads/${id}?tab=intel`, { waitUntil: 'networkidle', timeout: 90000 });
        await shellReady(tab);
        const tag = `${width} ${scheme}`;

        // The head.
        await tab.getByRole('heading', { name: 'UI check niche in UI check town', exact: true }).waitFor({ timeout: 15000 });
        await tab.getByText('Updated 3h ago', { exact: true }).waitFor({ timeout: 10000 });

        // Rivals: "You" first, the Maps rank, and the three site states.
        const rivals = tab.locator('[data-slot=card]').filter({ has: tab.getByText('Rivals', { exact: true }) });
        const first = rivals.locator('tbody tr').first();
        if (!(await first.textContent()).includes('You')) throw new Error(`${tag}: the first rival row is not "You"`);
        if (!(await first.textContent()).includes('#7')) throw new Error(`${tag}: the "You" row has no Maps rank #7`);
        if ((await rivals.locator('tbody tr').count()) !== 6) throw new Error(`${tag}: the rivals table has ${await rivals.locator('tbody tr').count()} rows, not 6`);
        await rivals.locator('[title="Timed out after 10 seconds"]', { hasText: 'Unreachable' }).waitFor({ timeout: 10000 });
        await rivals.getByText('Checking', { exact: true }).waitFor({ timeout: 10000 });
        await rivals.getByText('No site', { exact: true }).waitFor({ timeout: 10000 });

        // Searches: the first three rivals, the ranks, pending and the map pack leader.
        const searches = tab.locator('[data-slot=card]').filter({ has: tab.getByText('Searches', { exact: true }) });
        const head = await searches.locator('thead').textContent();
        for (const want of ['UI check rival one', 'UI check rival two', 'UI check rival three', 'First in the map pack']) {
          if (!head.includes(want)) throw new Error(`${tag}: the searches header lacks "${want}": ${head}`);
        }
        if (head.includes('rival four')) throw new Error(`${tag}: the searches header has a fourth rival`);
        const body = await searches.locator('tbody').textContent();
        for (const want of ['#4', 'Not in top 20', 'Pending', ' · map #']) {
          if (!body.includes(want)) throw new Error(`${tag}: the searches body lacks "${want}": ${body}`);
        }

        // Fixes and the website.
        const fixes = tab.locator('[data-slot=card]').filter({ has: tab.getByText('What to fix first', { exact: true }) });
        const count = (await fixes.locator('[data-slot=badge]').textContent())?.trim();
        if (count !== '3') throw new Error(`${tag}: the fixes badge reads "${count}", not 3`);
        const fixText = await fixes.textContent();
        for (const want of ['High', 'Medium', 'Low', 'Add a page title']) if (!fixText.includes(want)) throw new Error(`${tag}: the fixes lack "${want}"`);
        const site = tab.locator('[data-slot=card]').filter({ has: tab.getByText('Their website', { exact: true }) });
        const siteText = await site.textContent();
        for (const want of ['ui-check.example', 'Overall', 'On-page', 'Technical', 'Content', 'Images', 'Mobile', 'Speed', 'Missing', 'Words on page']) {
          if (!siteText.includes(want)) throw new Error(`${tag}: their website lacks "${want}"`);
        }

        await settled(tab);
        mkdirSync(SHOTS, { recursive: true });
        await tab.screenshot({ path: `${SHOTS}/intel-tables-${width}-${scheme}.png`, fullPage: true });
        const wide = await tab.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: innerWidth }));
        if (wide.scroll > wide.inner) throw new Error(`${tag}: sideways scroll, the page is ${wide.scroll}px wide in a ${wide.inner}px window`);
        // The tables scroll inside their cards when they are wider than the card.
        const cut = await tab.evaluate(() => [...document.querySelectorAll('[data-slot=card]')].filter((c) => c.scrollWidth > c.clientWidth + 1).length);
        if (cut) throw new Error(`${tag}: ${cut} card(s) overflow their own width`);

        // Save to Offering: the toast on success, then the error on a 404.
        if (width === 1280 && scheme === 'light') {
          await Promise.all([toastSeen(tab, 'Report saved to the Offering'), tab.getByRole('button', { name: 'Save to Offering', exact: true }).click()]);
          report = 404;
          await Promise.all([toastSeen(tab, 'No analysis yet'), tab.getByRole('button', { name: 'Save to Offering', exact: true }).click()]);
          if (reached !== 2) throw new Error(`the report was posted ${reached} times, not 2`);

          // Failed checks show whether or not others are still running: no pending checks, two errors.
          const errors = ['Maps search failed: timeout', '"ui check niche near me" search failed: blocked'];
          served = { ...fixture, pending: 0, errors };
          await tab.reload({ waitUntil: 'networkidle' });
          await shellReady(tab);
          await tab.getByRole('heading', { name: 'UI check niche in UI check town', exact: true }).waitFor({ timeout: 15000 });
          const line = tab.getByRole('alert').filter({ hasText: 'search failed' });
          await line.waitFor({ timeout: 10000 });
          const text = (await line.textContent()).trim();
          if (text !== errors.join('. ')) throw new Error(`the errors read "${text}", not "${errors.join('. ')}"`);
          if (await tab.getByText('Collecting Maps, Google results and site checks.').count()) throw new Error('the pending banner shows with nothing pending');
        }
        if (problems.length) throw new Error(`${tag}: ${problems[0].split('\n')[0].slice(0, 200)}`);
      } finally {
        await context.close();
      }
    }
  },

  // Read-only, on the demo leads (C2, C17): from /crm/leads?sort=name a lead opens with Leads still the active nav
  // item; j and k step to the next and previous record (the API's next and prev), e opens the edit sheet, and
  // Escape goes back to the list URL. Then the list's scroll offset comes back with it (A1).
  'record-keys': async (page) => {
    const list = '/crm/leads?sort=name';
    await page.goto(list);
    await shellReady(page);
    const rows = page.locator('tbody tr');
    const link = (row) => row.locator('a[href^="/crm/leads/"]').first();
    await rows.first().waitFor({ timeout: 10000 });

    // 1. A lead opens; Leads stays marked active.
    const href = await link(rows.first()).getAttribute('href');
    await link(rows.first()).click();
    await landed(page, href);
    const leads = page.locator('aside [data-slot=accordion-menu-item]:has(> a[href^="/crm/leads"])');
    await until(async () => (await leads.getAttribute('data-selected')) === 'true', 'Leads to be marked active on the record page');

    // 2. j then k: the next record and back (from the oldest lead, k then j).
    const res = await page.request.get(`/api/crm/records/${href.split('/').pop()}`);
    const { prev, next } = await res.json();
    const [step, back, other] = next ? ['j', 'k', next] : ['k', 'j', prev];
    if (!other) throw new Error('the lead has no neighbour');
    await page.keyboard.press(step);
    await landed(page, `/crm/leads/${other}`);
    await page.keyboard.press(back);
    await landed(page, href);

    // 3. e opens the edit sheet; Escape closes it, and Escape again goes back to the list URL.
    await page.keyboard.press('e');
    const sheet = page.getByRole('dialog', { name: 'Edit Lead' });
    await sheet.waitFor({ timeout: 10000 });
    await settled(page);
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached', timeout: 10000 });
    if (new URL(page.url()).pathname !== href) throw new Error(`Escape on the sheet went to ${page.url()}`);
    await page.keyboard.press('Escape');
    await landed(page, list);

    // 4. Scroll memory (A1): in a window short enough for the list to scroll, the lowest lead in view opens, and
    //    Escape comes back to the same offset.
    await page.setViewportSize({ width: 1280, height: 500 });
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
    await until(async () => (await page.evaluate(() => window.scrollY)) > 100, 'the list to scroll');
    const lowest = await rows.evaluateAll((trs) => trs.findLastIndex((tr) => tr.getBoundingClientRect().bottom <= innerHeight));
    if (lowest < 0) throw new Error('no lead is in view');
    const target = link(rows.nth(lowest));
    await target.hover();
    const scrolled = await page.evaluate(() => window.scrollY);
    const lowHref = await target.getAttribute('href');
    await target.click();
    await landed(page, lowHref);
    await page.keyboard.press('Escape');
    await landed(page, list);
    await until(async () => Math.abs((await page.evaluate(() => window.scrollY)) - scrolled) <= 5, `the scroll offset ${scrolled} to come back`);
  },

  // A lead with a company converts, with a deal (C15): "Lead converted" and the new contact's page. The contact, the
  // account and the deal are dropped.
  convert: async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'convert', company: 'UI check Co', status: 'Pending offering' });
    let made = null;
    try {
      await page.goto(`/crm/leads/${id}`);
      await shellReady(page);
      await page.getByRole('button', { name: 'Convert', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Convert UI check convert' });
      await dialog.waitFor({ timeout: 10000 });
      await dialog.getByText('UI check Co', { exact: true }).waitFor({ timeout: 10000 });
      await dialog.getByRole('switch', { name: 'Also create a deal' }).click();
      const dealName = await dialog.getByLabel('Deal name', { exact: true }).inputValue();
      if (dealName !== 'UI check Co deal') throw new Error(`the deal name starts as "${dealName}"`);
      await Promise.all([toastSeen(page, 'Lead converted'), dialog.getByRole('button', { name: 'Convert', exact: true }).click()]);
      await page.waitForURL((url) => /^\/crm\/contacts\/\d+$/.test(url.pathname), { timeout: 30000 });
      await page.getByRole('heading', { level: 1, name: 'UI check convert' }).waitFor({ timeout: 10000 });
    } finally {
      made = await cleanup('convert', async () => ({
        contacts: (await records(page, 'contacts')).filter((r) => r.name === 'UI check convert'),
        accounts: (await records(page, 'accounts')).filter((r) => r.name === 'UI check Co'),
        deals: (await records(page, 'deals')).filter((r) => r.name === 'UI check Co deal'),
      }));
      if (made) await cleanup('convert', () => api.drop(...Object.values(made).flatMap((rs) => rs.map((r) => r.id))));
    }
    if (!made) throw new Error("the records the conversion made couldn't be read (see the cleanup line)");
    const counts = Object.fromEntries(Object.entries(made).map(([m, rs]) => [m, rs.length]));
    if (JSON.stringify(counts) !== '{"contacts":1,"accounts":1,"deals":1}') throw new Error(`the conversion made ${JSON.stringify(counts)}`);
    if (`/crm/contacts/${made.contacts[0].id}` !== new URL(page.url()).pathname) throw new Error(`landed on ${page.url()}, not the contact`);
    if ((await records(page, 'leads')).some((r) => r.id === id)) throw new Error('the lead is still there');
  },

  // ⋯ → Duplicate on a lead with an email: the new-record sheet holds its values; saving lands on the copy, whose
  // banner names the first as a possible duplicate, with a link (C16). × dismisses it, and a reload doesn't bring it back.
  duplicate: async (page, api) => {
    const email = 'ui-check-duplicate@example.com';
    const first = await api.create('leads', { firstName: 'UI check', lastName: 'duplicate', email, status: 'Pending offering' });
    let copies = [];
    try {
      await page.goto(`/crm/leads/${first}`);
      await shellReady(page);
      await page.getByRole('button', { name: 'More', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Duplicate' }).click();
      const sheet = page.getByRole('dialog', { name: 'New Lead' });
      await sheet.waitFor({ timeout: 10000 });
      for (const [label, want] of [['Last Name', 'duplicate'], ['Email', email]]) {
        const got = await sheet.getByLabel(new RegExp(`^${label}`)).inputValue();
        if (got !== want) throw new Error(`the copy's ${label} holds "${got}", not "${want}"`);
      }
      await sheet.getByRole('button', { name: 'Save', exact: true }).click();
      await page.waitForURL((url) => /^\/crm\/leads\/\d+$/.test(url.pathname) && url.pathname !== `/crm/leads/${first}`, { timeout: 30000 });
      const banner = page.getByRole('alert').filter({ hasText: 'Possible duplicate of' });
      await banner.waitFor({ timeout: 10000 });
      const to = await banner.getByRole('link', { name: 'UI check duplicate' }).getAttribute('href');
      if (to !== `/crm/leads/${first}`) throw new Error(`the banner links to ${to}, not the first lead`);
      await banner.getByRole('button', { name: 'Dismiss' }).click();
      await banner.waitFor({ state: 'detached', timeout: 10000 });
      await page.reload();
      await shellReady(page);
      await page.getByTitle('Back (Esc)').waitFor({ timeout: 10000 });
      await page.waitForTimeout(500);
      if (await banner.count()) throw new Error('the banner came back after a reload');
    } finally {
      copies = await cleanup('duplicate', async () => (await records(page, 'leads')).filter((r) => r.name === 'UI check duplicate' && r.id !== first));
      if (copies) await cleanup('duplicate', () => api.drop(...copies.map((r) => r.id)));
    }
    if (!copies) throw new Error("the copies couldn't be read (see the cleanup line)");
    if (copies.length !== 1) throw new Error(`${copies.length} copies were made, not 1`);
  },

  // "Add offering" on a lead (F1) opens the new-offering sheet at /crm/offerings/new; leaving it without saving goes
  // back to the lead's page, not to the offerings list.
  'add-offering': async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'add offering', status: 'Pending offering' });
    const lead = `/crm/leads/${id}`;
    const heading = page.getByRole('heading', { level: 1, name: 'UI check add offering' });
    await page.goto(lead);
    await landed(page, lead);
    await heading.waitFor({ timeout: 10000 });
    await page.getByRole('link', { name: 'Add offering' }).click();
    await page.waitForURL((url) => url.pathname === '/crm/offerings/new', { timeout: 30000 });
    const sheet = page.getByRole('dialog', { name: 'New Offering' });
    await sheet.waitFor({ timeout: 10000 });
    await settled(page);
    await page.keyboard.press('Escape');
    const prompt = page.getByRole('alertdialog');
    await until(async () => (await prompt.count()) > 0 || new URL(page.url()).pathname === lead, 'the sheet to ask to discard or go back');
    if (await prompt.count()) await prompt.getByRole('button', { name: 'Discard', exact: true }).click();
    await landed(page, lead);
    await heading.waitFor({ timeout: 10000 });
    await until(async () => (await page.getByRole('dialog').count()) === 0, 'the sheet to close');
  },

  // ⋯ → "Delete lead" → confirm (C2): "Lead deleted" and the leads list; the lead is gone.
  'delete-record': async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'delete', status: 'Pending offering' });
    await page.goto(`/crm/leads/${id}`);
    await shellReady(page);
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Delete lead' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Delete UI check delete?' });
    await confirm.waitFor({ timeout: 10000 });
    await Promise.all([toastSeen(page, 'Lead deleted'), confirm.getByRole('button', { name: 'Delete lead', exact: true }).click()]);
    await page.waitForURL((url) => url.pathname === '/crm/leads', { timeout: 30000 });
    if ((await records(page, 'leads')).some((r) => r.id === id)) throw new Error('the lead is still there');
  },

  // Review focus 3: a lead with no name, no company and a 50,000-character description (with 120-letter words). At
  // 390 wide its page reads "Untitled lead", with no sideways scroll and no console error. Nameless, it is dropped
  // by id (the flow's own `api`), not by the "UI check" sweep.
  'extreme-record': async (page, api) => {
    const description = `UI check extreme ${'w'.repeat(120)} `.repeat(400).slice(0, 50000);
    const id = await api.create('leads', { description, status: 'Pending offering' });
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/crm/leads/${id}`);
      await shellReady(page);
      await page.getByRole('heading', { level: 1, name: 'Untitled lead' }).waitFor({ timeout: 10000 });
      await until(async () => (await page.getByText('Untitled lead', { exact: true }).count()) >= 2, '"Untitled lead" in the details column too');
      await settled(page);
      const wide = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: innerWidth }));
      if (wide.scroll > wide.inner) throw new Error(`sideways scroll: the page is ${wide.scroll}px wide in a ${wide.inner}px window`);
      if (errors.length) throw new Error(`console error: ${errors[0].split('\n')[0].slice(0, 200)}`);
    } finally {
      await api.drop(id);
    }
  },

  // C10 on a lead of its own: a note added with Ctrl+Enter ("just now"), edited, deleted through "Delete note"; a
  // finding with a source whose link shows without the protocol and "www."; an edit that changes only the source saves.
  notes: async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'notes', status: 'Pending offering' });
    await page.goto(`/crm/leads/${id}?tab=notes`);
    await shellReady(page);
    const item = (text) => page.locator('[data-note]').filter({ hasText: text });

    // 1. Ctrl+Enter adds the note, newest first, "just now".
    await page.getByPlaceholder('Add a note').fill('UI check first note');
    await page.keyboard.press('Control+Enter');
    await item('UI check first note').waitFor({ timeout: 10000 });
    if (!(await item('UI check first note').textContent()).includes('just now')) throw new Error('the new note does not read "just now"');
    if ((await page.getByPlaceholder('Add a note').inputValue()) !== '') throw new Error('the box kept the text after saving');

    // 2. The pencil edits it in place.
    await page.getByRole('button', { name: 'Edit note', exact: true }).click();
    await page.getByLabel('Note text').fill('UI check edited note');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await item('UI check edited note').waitFor({ timeout: 10000 });
    if ((await item('UI check first note').count()) !== 0) throw new Error('the old text is still there');

    // 3. The cross asks "Delete note", then removes it.
    await page.getByRole('button', { name: 'Delete note', exact: true }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Delete note' });
    await confirm.waitFor({ timeout: 10000 });
    await confirm.getByRole('button', { name: 'Delete note', exact: true }).click();
    await confirm.waitFor({ state: 'detached', timeout: 10000 });
    await until(async () => (await item('UI check edited note').count()) === 0, 'the note to go');

    // 4. A finding with a source, in the details column: the link shows stripped.
    await page.getByRole('tab', { name: /^Findings/ }).click();
    await page.getByPlaceholder('Add a finding').fill('UI check finding');
    await page.getByPlaceholder('Source link').fill('https://www.example.com/a');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await item('UI check finding').waitFor({ timeout: 10000 });
    const link = item('UI check finding').locator('a[href="https://www.example.com/a"]');
    if ((await link.textContent())?.trim() !== 'example.com/a') throw new Error(`the source link reads ${await link.textContent()}`);
    if ((await link.getAttribute('target')) !== '_blank') throw new Error('the source link does not open in a new tab');

    // 5. Changing only the source saves: after the reload the link reads the new address and points at its https:// form.
    await page.getByRole('button', { name: 'Edit finding', exact: true }).click();
    const editor = page.locator('[data-note]').filter({ has: page.getByLabel('Source link') });
    await editor.getByLabel('Source link').fill('www.example.org/page');
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    const moved = item('UI check finding').locator('a[href="https://www.example.org/page"]');
    await moved.waitFor({ timeout: 10000 });
    if ((await moved.textContent())?.trim() !== 'example.org/page') throw new Error(`the edited source link reads ${await moved.textContent()}`);
  },

  // C11 on a lead of its own: the offer saves on blur, two files attach, a link is added and removed through
  // "Remove link", and a 26 MB file is refused in the browser while the small file of its batch still lands.
  files: async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'files', status: 'Pending offering' });
    await page.goto(`/crm/leads/${id}?tab=offering`);
    await shellReady(page);
    const rows = () => page.locator('[data-file-row]');
    const row = (text) => rows().filter({ hasText: text });
    const input = page.locator('input[type=file]');

    // 1. The offer saves on blur.
    await page.getByPlaceholder('What are you offering?').fill('UI check offer');
    await page.getByPlaceholder('Details').click();
    await until(async () => {
      const res = await page.request.get(`/api/crm/records/${id}`);
      return (await res.json()).record.data.offer === 'UI check offer';
    }, 'the offer to save on blur');

    // 2. Two files by the chooser.
    await input.setInputFiles([
      { name: 'ui-check-a.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 a') },
      { name: 'ui-check-b.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2\n') },
    ]);
    await row('ui-check-a.pdf').waitFor({ timeout: 10000 });
    await row('ui-check-b.csv').waitFor({ timeout: 10000 });
    if (!(await row('ui-check-a.pdf').textContent()).includes('10 B')) throw new Error('the pdf row has no size');

    // 3. A link named "Site".
    await page.getByRole('button', { name: 'Link', exact: true }).click();
    await page.getByPlaceholder('https://').fill('https://example.com');
    await page.getByPlaceholder('Name', { exact: true }).fill('Site');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await row('Site').waitFor({ timeout: 10000 });
    if (!(await row('Site').textContent()).includes('example.com')) throw new Error('the link row shows no host');

    // 4. Remove link.
    await row('Site').getByRole('button', { name: 'Remove link', exact: true }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Remove link' });
    await confirm.waitFor({ timeout: 10000 });
    await confirm.getByRole('button', { name: 'Remove link', exact: true }).click();
    await until(async () => (await row('Site').count()) === 0, 'the link to go');

    // 5. A 26 MB file is refused in the browser; the small one of its batch still lands.
    await input.setInputFiles([
      { name: 'ui-check-big.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(26 * 1024 * 1024) },
      { name: 'ui-check-c.txt', mimeType: 'text/plain', buffer: Buffer.from('c') },
    ]);
    await page.getByText('ui-check-big.bin is over 25 MB').first().waitFor({ timeout: 10000 });
    await row('ui-check-c.txt').waitFor({ timeout: 10000 });
    if ((await row('ui-check-big.bin').count()) !== 0) throw new Error('the big file was attached');
    if ((await rows().count()) !== 3) throw new Error(`${await rows().count()} rows, not 3`);

    // 6. The same refused file attached twice: the message shows both times (a refused batch must not stay in the
    // hook's state, or the second attach is skipped as a duplicate).
    const shown = () => page.getByText('ui-check-big.bin is over 25 MB').count();
    const big = { name: 'ui-check-big.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(26 * 1024 * 1024) };
    for (let n = 1; n <= 2; n++) {
      // The earlier message lasts a few seconds: wait it out, or the count may not rise above it.
      await until(async () => (await shown()) === 0, 'the earlier over-25-MB message to go', 8000);
      const before = await shown();
      await input.setInputFiles([big]);
      await until(async () => (await shown()) > before, `the over-25-MB message on attach ${n} of the same file`);
    }
    if ((await rows().count()) !== 3) throw new Error(`${await rows().count()} rows, not 3, after the refused attaches`);
  },

  // C3 and C9: the "N empty fields" toggle reveals exactly N rows across the details card and the Overview panels.
  'overview-empty': async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'empty fields', status: 'Pending offering' });
    await page.goto(`/crm/leads/${id}`);
    await shellReady(page);
    const toggle = page.getByRole('button', { name: /^\d+ empty fields?$/ });
    await toggle.waitFor({ timeout: 10000 });
    const n = Number((await toggle.textContent()).match(/\d+/)[0]);
    const rows = () => page.locator('[data-field-row]').count();
    const before = await rows();
    await toggle.click();
    await until(async () => (await rows()) - before === n, `${n} more rows after the toggle (now ${(await rows()) - before})`);
    await page.getByRole('button', { name: 'Hide empty fields' }).click();
    await until(async () => (await rows()) === before, 'the rows to go back');
  },

  // C13: "Mark sent" on a Draft email sets Sent, with today's date, and the status chip follows. The owner's own
  // button; nothing is sent anywhere.
  'mark-sent': async (page, api) => {
    const id = await api.create('messages', { subject: 'UI check message', body: 'UI check body', channel: 'Email', status: 'Draft' });
    await page.goto(`/crm/messages/${id}`);
    await shellReady(page);
    await page.getByRole('button', { name: 'Status: Draft', exact: true }).waitFor({ timeout: 10000 });
    // The UTC day on either side of the click: a run across midnight may get either.
    const days = [new Date().toISOString().slice(0, 10)];
    await page.getByRole('button', { name: 'Mark sent', exact: true }).click();
    await toastSeen(page, 'Marked as sent');
    await page.getByRole('button', { name: 'Status: Sent', exact: true }).waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Mark sent', exact: true }).waitFor({ state: 'detached', timeout: 10000 });
    const data = (await (await page.request.get(`/api/crm/records/${id}`)).json()).record.data;
    if (data.status !== 'Sent') throw new Error(`the status is ${data.status}, not Sent`);
    days.push(new Date().toISOString().slice(0, 10));
    if (!days.includes(data.sentOn)) throw new Error(`sentOn is ${data.sentOn}, not the UTC day of the click (${[...new Set(days)].join(' or ')})`);
  },

  // E10: a WhatsApp draft about a lead. The server says whether WhatsApp is set up (GET /api/whatsapp): not set up,
  // "Send on WhatsApp" is hidden; set up with no phone linked, the dialog opens with the lead's number and the
  // file limit, says WhatsApp isn't linked and keeps Send off. It never presses Send, and refuses a linked phone first;
  // a call to /connect, /logout, /check or /send is aborted and fails the flow (newContext).
  'whatsapp-dialog': async (page, api) => {
    const overview = await refuseIfLinked(page.request);
    const lead = await api.create('leads', { firstName: 'UI check', lastName: 'WhatsApp', phone: '+61 491 570 006', country: 'Australia', status: 'Pending offering' });
    const id = await api.create('messages', { subject: 'UI check WhatsApp message', body: 'UI check hello', channel: 'WhatsApp', status: 'Draft', related: lead });
    await page.goto(`/crm/messages/${id}`);
    await shellReady(page);
    await page.getByRole('button', { name: 'Mark sent', exact: true }).waitFor({ timeout: 10000 });
    const open = page.getByRole('button', { name: 'Send on WhatsApp', exact: true });
    if (!overview.configured) {
      if ((await open.count()) !== 0) throw new Error('"Send on WhatsApp" shows while WhatsApp is not set up');
      return;
    }
    await open.click();
    const dialog = page.getByRole('dialog', { name: 'Send on WhatsApp' });
    await dialog.waitFor({ timeout: 10000 });
    await dialog.getByText("WhatsApp isn't linked. Link a number in Settings, Connect.").waitFor({ timeout: 10000 });
    const to = await dialog.getByLabel('To', { exact: true }).inputValue();
    if (to !== '+61 491 570 006') throw new Error(`the To box holds "${to}", not +61 491 570 006`);
    if ((await dialog.getByText('is not a valid phone number').count()) !== 0) throw new Error('the dialog shows a number error for a valid number');
    await dialog.getByText('up to 5').first().waitFor({ timeout: 10000 });
    if (!(await dialog.getByRole('button', { name: 'Send', exact: true }).isDisabled())) throw new Error('Send is on while WhatsApp is not linked');
    // Every width and scheme: no sideways scroll; under 640 px the dialog fills the screen with its footer at the
    // bottom edge; from 640 px the whole dialog and its Send button lie inside the window.
    for (const width of [390, 820, 1280]) {
      for (const scheme of ['light', 'dark']) {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme: scheme });
        await settled(page);
        const label = `${width} ${scheme}`;
        const m = await page.evaluate(() => {
          const d = document.querySelector('[role=dialog]');
          const box = (el) => {
            const r = el.getBoundingClientRect();
            return { x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height };
          };
          const send = [...d.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Send');
          return {
            vw: innerWidth,
            vh: innerHeight,
            page: document.documentElement.scrollWidth,
            dialogScroll: d.scrollWidth - d.clientWidth,
            dialog: box(d),
            send: box(send),
            footer: box(d.querySelector('[data-slot=dialog-footer]')),
          };
        });
        await page.screenshot({ path: `${SHOTS}/whatsapp-dialog-${width}-${scheme}.png` });
        if (m.page > m.vw) throw new Error(`${label}: the page scrolls sideways (${m.page} px in ${m.vw})`);
        if (m.dialogScroll > 0) throw new Error(`${label}: the dialog scrolls sideways by ${m.dialogScroll} px`);
        const d = m.dialog;
        const s = m.send;
        if (width < 640) {
          if (Math.abs(d.x) > 1 || Math.abs(d.y) > 1 || Math.abs(d.w - m.vw) > 1 || Math.abs(d.h - m.vh) > 1)
            throw new Error(`${label}: the dialog is at ${[d.x, d.y, d.w, d.h].map(Math.round)}, not the whole ${m.vw}x${m.vh} screen`);
          if (m.vh - m.footer.b > 25) throw new Error(`${label}: the footer floats ${Math.round(m.vh - m.footer.b)} px above the bottom edge`);
          if (s.b > m.vh || s.r > m.vw) throw new Error(`${label}: Send is outside the screen`);
        } else if (d.x < -1 || d.y < -1 || d.r > m.vw + 1 || d.b > m.vh + 1 || s.x < 0 || s.r > m.vw || s.b > m.vh)
          throw new Error(`${label}: the dialog or its Send button is outside the window`);
      }
    }
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached', timeout: 10000 });
  },

  // D1: a lead without an offering dragged to "Ready to pitch": the toast says why, the card stays in Pending
  // offering and no request is made (the board checks it first).
  'pipeline-refusal': async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'pipeline', status: 'Pending offering' });
    const patches = [];
    page.on('request', (req) => req.method() === 'PATCH' && patches.push(req.url()));
    await page.goto('/crm/pipeline');
    await pipelineShown(page);
    await page.getByPlaceholder('Search leads').fill('UI check pipeline');
    const card = (value) => pipelineColumn(page, value).locator('[data-slot=kanban-item]').filter({ hasText: 'UI check pipeline' });
    await card('Pending offering').waitFor({ timeout: 10000 });
    await dragCard(page, card('Pending offering'), pipelineColumn(page, 'Ready to pitch'));
    await toastSeen(page, 'Add an offering first');
    await card('Pending offering').waitFor({ timeout: 10000 });
    if (await card('Ready to pitch').count()) throw new Error('the card stayed in Ready to pitch');
    await page.waitForTimeout(500);
    if (patches.length) throw new Error(`the drop sent ${patches.length} PATCH request(s): ${patches[0]}`);
    const lead = (await records(page, 'leads')).find((r) => r.id === id);
    if (lead?.data.status !== 'Pending offering') throw new Error(`the lead's status is ${lead?.data.status}, not Pending offering`);
    if (new URL(page.url()).pathname !== '/crm/pipeline') throw new Error(`the drop went to ${page.url()}`);
    if (await page.getByRole('dialog').count()) throw new Error('the drop opened the lead sheet');
  },

  // D1: a lead with a link on it goes to "Ready to pitch": the toast names the lead and the status, and it is saved.
  'pipeline-move': async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'move', status: 'Pending offering' });
    const link = await page.request.post(`/api/crm/records/${id}/files`, { data: { url: 'https://example.com/ui-check-offer', name: 'UI check offer' } });
    if (!link.ok()) throw new Error(`adding the link failed: ${link.status()}`);
    await page.goto('/crm/pipeline');
    await pipelineShown(page);
    await page.getByPlaceholder('Search leads').fill('UI check move');
    const card = (value) => pipelineColumn(page, value).locator('[data-slot=kanban-item]').filter({ hasText: 'UI check move' });
    await card('Pending offering').waitFor({ timeout: 10000 });
    await dragCard(page, card('Pending offering'), pipelineColumn(page, 'Ready to pitch'));
    await toastSeen(page, 'UI check move moved to Ready to pitch');
    await card('Ready to pitch').waitFor({ timeout: 10000 });
    await until(async () => (await records(page, 'leads')).find((r) => r.id === id)?.data.status === 'Ready to pitch', 'the lead to be saved as Ready to pitch');
    if (new URL(page.url()).pathname !== '/crm/pipeline') throw new Error(`the drop went to ${page.url()}`);
  },

  // D1: the search narrows the cards; the Tags popover filters by a tag, shows its count on the button and clears;
  // the optional columns the owner ticks stay across a reload (and are unticked again at the end).
  'pipeline-filters': async (page, api) => {
    await api.create('leads', { firstName: 'UI check', lastName: 'filters', status: 'Pending offering', tags: 'Reviews' });
    await page.goto('/crm/pipeline');
    await pipelineShown(page);
    const cards = page.locator('[data-slot=kanban-item]');
    const search = page.getByPlaceholder('Search leads');

    // 1. The search.
    await cards.filter({ hasText: 'UI check filters' }).waitFor({ timeout: 10000 });
    const all = await cards.count();
    await search.fill('UI check filters');
    await until(async () => (await cards.count()) === 1, 'the search to leave one card');
    await search.fill('zzzz nothing');
    await until(async () => (await cards.count()) === 0, 'the search to leave no card');
    await search.fill('');
    await until(async () => (await cards.count()) === all, 'the cards to come back');

    // 2. Tags: the count is of the visible columns after the filter; "Clear" resets.
    const leads = (await records(page, 'leads')).filter((r) => !['New', 'Not a fit', 'Lost'].includes(r.data.status ?? 'New') && String(r.data.tags ?? '').split(',').some((t) => t.trim().toLowerCase() === 'reviews'));
    if (!leads.length) throw new Error('no lead carries the tag Reviews');
    const tags = page.getByRole('button', { name: /^Tags/ });
    await tags.click();
    await page.getByRole('option', { name: /^Reviews/ }).click();
    await until(async () => (await cards.count()) === leads.length, `${leads.length} card(s) to carry the tag Reviews`);
    await page.keyboard.press('Escape');
    await until(async () => /Tags\s*1$/.test((await tags.innerText()).trim()), 'the Tags button to show 1');
    await tags.click();
    await page.getByRole('option', { name: 'Clear', exact: true }).click();
    await page.keyboard.press('Escape');
    await until(async () => (await cards.count()) === all, 'Clear to bring every card back');
    await until(async () => /^Tags$/.test((await tags.innerText()).trim()), 'the Tags button to lose its count');

    // 3. Columns: ticking Lost shows its column, a reload keeps it, unticking hides it.
    const lost = pipelineColumn(page, 'Lost');
    if (await lost.count()) throw new Error('Lost shows before it is ticked');
    const columns = page.getByRole('button', { name: /^Columns/ });
    await columns.click();
    await page.getByRole('menuitemcheckbox', { name: /^Lost/ }).click();
    await page.keyboard.press('Escape');
    await lost.waitFor({ timeout: 10000 });
    await page.reload();
    await pipelineShown(page);
    await lost.waitFor({ timeout: 10000 });
    await columns.click();
    await page.getByRole('menuitemcheckbox', { name: /^Lost/ }).click();
    await page.keyboard.press('Escape');
    await lost.waitFor({ state: 'detached', timeout: 10000 });
    await page.reload();
    await pipelineShown(page);
    if (await lost.count()) throw new Error('Lost came back after it was unticked');
  },

  // D2: a plain click opens the lead sheet (the URL stays), the status chip moves the card, a tag added in Details
  // shows on the card, Escape closes the sheet, and a Ctrl-click follows the card's link instead.
  'lead-sheet': async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'sheet', status: 'Pending offering' });
    await page.goto('/crm/pipeline');
    await pipelineShown(page);
    await page.getByPlaceholder('Search leads').fill('UI check sheet');
    const card = (value) => pipelineColumn(page, value).locator('[data-slot=kanban-item]').filter({ hasText: 'UI check sheet' });
    await card('Pending offering').waitFor({ timeout: 10000 });

    // 1. A plain click.
    await card('Pending offering').locator('a').click();
    const sheet = page.getByRole('dialog', { name: 'UI check sheet', exact: true });
    await sheet.waitFor({ timeout: 10000 });
    if (new URL(page.url()).pathname !== '/crm/pipeline') throw new Error(`the click went to ${page.url()}`);

    // 2. The status chip: Contacted needs no offering.
    await sheet.getByRole('button', { name: 'Lead Status: Pending offering', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Contacted', exact: true }).click();
    await sheet.getByRole('button', { name: 'Lead Status: Contacted', exact: true }).waitFor({ timeout: 10000 });
    await card('Contacted').waitFor({ timeout: 10000 });
    await until(async () => (await records(page, 'leads')).find((r) => r.id === id)?.data.status === 'Contacted', 'the status to be saved');

    // 3. A tag added in Details.
    await sheet.getByRole('tab', { name: 'Details', exact: true }).click();
    await sheet.getByRole('combobox').click();
    // The menu lists twelve suggestions at most, so the tag is looked up by typing it.
    await page.getByPlaceholder('Add a tag').fill('Reviews');
    await page.getByRole('option', { name: 'Reviews', exact: true }).click();
    await until(async () => String((await records(page, 'leads')).find((r) => r.id === id)?.data.tags ?? '') === 'Reviews', 'the tag to be saved');
    await card('Contacted').getByText('Reviews', { exact: true }).waitFor({ timeout: 10000 });

    // 4. Escape: the first closes the tag menu that is still open, the second the sheet.
    await page.keyboard.press('Escape');
    await page.locator('[data-slot=popover-content]').waitFor({ state: 'detached', timeout: 10000 });
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached', timeout: 10000 });
    if (new URL(page.url()).pathname !== '/crm/pipeline') throw new Error(`Escape went to ${page.url()}`);

    // 5. A Ctrl-click follows the link (a new tab), and the sheet stays shut.
    const [tab] = await Promise.all([page.context().waitForEvent('page'), card('Contacted').locator('a').click({ modifiers: ['Control'] })]);
    try {
      await tab.waitForURL((url) => url.pathname === `/crm/leads/${id}`, { timeout: 30000 });
    } finally {
      await tab.close();
    }
    if (await sheet.count()) throw new Error('the Ctrl-click opened the sheet');
  },

  // D6: tags picked in quick succession while the saves are slow all end up saved: a reply to an earlier save never
  // takes back a tag picked since.
  'lead-tags-quick': async (page, api) => {
    const id = await api.create('leads', { firstName: 'UI check', lastName: 'tags', status: 'Pending offering' });
    // Every PATCH of the lead is held until the flow lets it through, in the order they came.
    const held = [];
    const url = new RegExp(`/api/crm/records/${id}$`);
    await page.route(url, (route) => (route.request().method() === 'PATCH' ? held.push(route) : route.fallback()));
    // The oldest held save goes on; once its reply is in, the page gets one frame to apply it.
    const release = async () => {
      const route = held.shift();
      await route.fallback();
      await (await route.request().response())?.finished();
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve())));
    };
    await page.goto('/crm/pipeline');
    await pipelineShown(page);
    await page.getByPlaceholder('Search leads').fill('UI check tags');
    await page.locator('[data-slot=kanban-item] a').filter({ hasText: 'UI check tags' }).click();
    const sheet = page.getByRole('dialog', { name: 'UI check tags', exact: true });
    await sheet.getByRole('tab', { name: 'Details', exact: true }).click();
    await sheet.getByRole('combobox').click();
    const pick = (tag) => page.getByRole('option', { name: tag, exact: true }).click();
    const shown = (tag) => sheet.getByRole('combobox').getByText(tag, { exact: true });
    // Two tags are picked while the first save is out; its reply comes before the second's, then a third is picked.
    await pick('Content');
    await until(async () => held.length === 1, 'the first save to be sent');
    await pick('Google profile');
    await release();
    if (!(await shown('Google profile').count())) throw new Error('the first reply took back the second tag');
    await pick('Local SEO');
    while (held.length) await release();
    const want = 'Content, Google profile, Local SEO';
    await until(async () => String((await records(page, 'leads')).find((r) => r.id === id)?.data.tags ?? '') === want, `the tags to be saved as "${want}"`);
    for (const tag of ['Content', 'Google profile', 'Local SEO'])
      if (!(await shown(tag).count())) throw new Error(`the tag input lost ${tag}`);
    await page.unroute(url);
  },

  // D3: the Pitch tab of a lead with a WhatsApp draft. The server says whether WhatsApp is set up (GET /api/whatsapp):
  // not set up, there is no "WhatsApp" button; set up with no phone linked, the dialog opens with the lead's number,
  // says WhatsApp isn't linked and keeps Send off. "Mark sent" then marks the draft sent. It never presses Send, and
  // refuses a linked phone first; a call to /connect, /logout, /check or /send is aborted and fails the flow.
  'pitch-whatsapp': async (page, api) => {
    const overview = await refuseIfLinked(page.request);
    const lead = await api.create('leads', { firstName: 'UI check', lastName: 'pitch', phone: '+61 491 570 006', country: 'Australia', status: 'Pending offering' });
    const message = await api.create('messages', { subject: 'UI check pitch message', body: 'UI check hello', channel: 'WhatsApp', status: 'Draft', related: lead });
    await page.goto('/crm/pipeline');
    await pipelineShown(page);
    await page.getByPlaceholder('Search leads').fill('UI check pitch');
    const card = page.locator('[data-slot=kanban-item]').filter({ hasText: 'UI check pitch' });
    await card.locator('a').click();
    const sheet = page.getByRole('dialog', { name: 'UI check pitch' });
    await sheet.getByRole('link', { name: 'UI check pitch message', exact: true }).waitFor({ timeout: 10000 });
    const wa = sheet.getByRole('button', { name: 'WhatsApp', exact: true });
    if (!overview.configured) {
      if ((await wa.count()) !== 0) throw new Error('"WhatsApp" shows while WhatsApp is not set up');
    } else {
      await wa.click();
      const dialog = page.getByRole('dialog', { name: 'Send on WhatsApp' });
      await dialog.waitFor({ timeout: 10000 });
      await dialog.getByText("WhatsApp isn't linked. Link a number in Settings, Connect.").waitFor({ timeout: 10000 });
      const to = await dialog.getByLabel('To', { exact: true }).inputValue();
      if (to !== '+61 491 570 006') throw new Error(`the To box holds "${to}", not +61 491 570 006`);
      await dialog.getByText('up to 5').first().waitFor({ timeout: 10000 });
      if (!(await dialog.getByRole('button', { name: 'Send', exact: true }).isDisabled())) throw new Error('Send is on while WhatsApp is not linked');
      if (await dialog.getByRole('button', { name: 'Edit', exact: true }).count()) throw new Error('the dialog has an Edit button here');
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached', timeout: 10000 });
      await sheet.waitFor({ timeout: 10000 });
    }
    await sheet.getByRole('button', { name: 'Mark sent', exact: true }).click();
    await toastSeen(page, 'Marked as sent');
    await sheet.getByRole('button', { name: 'Mark sent', exact: true }).waitFor({ state: 'detached', timeout: 10000 });
    await card.getByText('Sent', { exact: true }).waitFor({ timeout: 10000 });
    const data = (await (await page.request.get(`/api/crm/records/${message}`)).json()).record.data;
    if (data.status !== 'Sent') throw new Error(`the message's status is ${data.status}, not Sent`);
  },

  // Find businesses: the form's own check, then one search that waits in the queue (it refuses while a worker polls the
  // app, so nothing leaves the machine and nothing is spent). The same key is reused on every run, and stays queued.
  // It never searches again or imports.
  find: async (page) => {
    await refuseIfWorker(page.request);
    await page.goto('/crm/find');
    await findShown(page);
    await page.getByRole('button', { name: 'Search Maps' }).click();
    await page.getByText('Add what to look for and where', { exact: true }).waitFor({ timeout: 10000 });
    await page.getByLabel('Business type').fill('Plumber');
    await page.getByLabel('City and country').fill('Leeds, UK');
    const queued = page.waitForResponse((r) => r.url().endsWith('/api/intel/search') && r.request().method() === 'POST');
    await page.getByLabel('City and country').press('Enter');
    const res = await queued;
    if (!res.ok()) throw new Error(`the search was refused: ${res.status()}`);
    const item = page.locator('#find-list button', { hasText: 'Plumber in Leeds, UK' });
    await item.getByText('Waiting', { exact: true }).waitFor({ timeout: 10000 });
    await page.getByText('Queued', { exact: true }).waitFor({ timeout: 10000 });
    await page.getByText("The browser worker isn't responding.").waitFor({ timeout: 10000 });
    if ((await item.getAttribute('aria-current')) !== 'true') throw new Error('the new search is not selected');
  },

  // Find results: the grid of one finished search, from a page.route fixture (nothing is enqueued, and any request to
  // the import is aborted and fails the flow). The Plumber band: rating 4.0-4.7, 25-350 reviews, a website, rank 4 or
  // lower, no ad. Fixture: 7 places, 3 of them mid-level (one of those in the CRM), 6 that can be ticked in All.
  'find-results': async (page) => {
    const browser = page.context().browser();
    const state = await page.context().storageState();
    const place = (o) => ({ category: 'Plumber', address: '1 Fixture Road, Fixture Town', phone: '0100 000 000', mapsUrl: 'https://maps.example/x', rank: 5, rating: 4.4, reviews: 100, website: 'https://fixture.example', ...o });
    const fix = {
      key: 'maps:plumber|fixture town, uk',
      query: 'Plumber',
      location: 'Fixture Town, UK',
      at: Date.now() - 3600e3,
      status: 'cached',
      error: null,
      places: [
        place({ name: 'UI check ad', rank: 0, sponsored: true }),
        place({ name: 'UI check in crm', rank: 4 }),
        place({ name: 'UI check mid two', rank: 5 }),
        place({ name: 'UI check mid three', rank: 6 }),
        place({ name: 'UI check no site', rank: 7, website: null }),
        place({ name: 'UI check too good', rank: 8, rating: 4.9, reviews: 900 }),
        place({ name: 'UI check ranked high', rank: 2 }),
      ],
      inCrm: { 1: { id: 987654, module: 'leads' } },
    };
    for (const [width, scheme] of [[1280, 'light'], [1280, 'dark'], [820, 'light'], [820, 'dark'], [390, 'light'], [390, 'dark']]) {
      const context = await newContext(browser, { baseURL: APP_URL, viewport: { width, height: 900 }, colorScheme: scheme, storageState: state });
      try {
        const tab = await context.newPage();
        const problems = [];
        tab.on('pageerror', (err) => problems.push(String(err.message ?? err)));
        // The one ERR_FAILED the flow could provoke: the import, which it aborts (and fails on, below).
        const provoked = (m) => /ERR_FAILED/.test(m.text()) && m.location().url.endsWith('/api/intel/search/import');
        tab.on('console', (m) => m.type() === 'error' && !provoked(m) && problems.push(m.text()));
        let imports = 0;
        await tab.route('**/api/intel/search', (route) =>
          route.request().method() === 'POST'
            ? route.fulfill({ json: { search: fix } })
            : route.fulfill({ json: { searches: [fix], queue: { queued: 0, running: 0, workerSeen: null } } }),
        );
        await tab.route('**/api/intel/search/import', (route) => {
          imports++;
          return route.abort();
        });
        await tab.goto('/crm/find', { waitUntil: 'networkidle', timeout: 90000 });
        await findShown(tab);
        const tag = `${width} ${scheme}`;

        // 1. Submit, then select the fixture search.
        await tab.getByLabel('Business type').fill('Plumber');
        await tab.getByLabel('City and country').fill('Fixture Town, UK');
        await tab.getByRole('button', { name: 'Search Maps' }).click();
        await tab.locator('#find-list button', { hasText: 'Plumber in Fixture Town, UK' }).click();

        // 2. The counts.
        await tab.getByRole('radio', { name: 'Mid-level 3', exact: true }).waitFor({ timeout: 10000 });
        await tab.getByRole('radio', { name: 'All 7', exact: true }).waitFor({ timeout: 10000 });
        const rows = tab.locator('tbody tr');
        if ((await rows.count()) !== 3) throw new Error(`${tag}: Mid-level shows ${await rows.count()} rows, not 3`);

        // 3. All: the In CRM row has its link and no checkbox; select all ticks the 6 free rows.
        await tab.getByRole('radio', { name: 'All 7', exact: true }).click();
        await tab.waitForFunction(() => document.querySelectorAll('tbody tr').length === 7, null, { timeout: 10000 });
        const crmRow = rows.filter({ hasText: 'UI check in crm' });
        const link = crmRow.getByRole('link', { name: 'In CRM', exact: true });
        if ((await link.getAttribute('href')) !== '/crm/leads/987654') throw new Error(`${tag}: the In CRM link goes to ${await link.getAttribute('href')}`);
        if (await crmRow.getByRole('checkbox').count()) throw new Error(`${tag}: the In CRM row has a checkbox`);
        await tab.getByRole('checkbox', { name: 'Select all' }).click();
        await tab.getByText('6 selected', { exact: true }).waitFor({ timeout: 10000 });
        await tab.getByRole('button', { name: 'Add 6 to CRM' }).waitFor({ timeout: 10000 });
        if ((await tab.locator('tbody [role=checkbox][aria-checked=true]').count()) !== 6) throw new Error(`${tag}: select all did not tick exactly 6 rows`);

        const wide = await tab.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: innerWidth }));
        if (wide.scroll > wide.inner) throw new Error(`${tag}: sideways scroll, page is ${wide.scroll}px in ${wide.inner}px`);
        if (width === 390) {
          const box = await tab.evaluate(() => {
            const v = document.querySelector('[data-slot=card-table] [data-radix-scroll-area-viewport], [data-slot=card-table] [data-slot=scroll-area-viewport]');
            return v ? { scroll: v.scrollWidth, client: v.clientWidth } : null;
          });
          if (!box || box.scroll <= box.client) throw new Error(`${tag}: the grid does not scroll inside its own box (${JSON.stringify(box)})`);
        }
        mkdirSync(SHOTS, { recursive: true });
        await tab.screenshot({ path: `${SHOTS}/find-results-${width}-${scheme}.png`, fullPage: true });

        // 4. Mid-level: the picks drop to the visible ones, 2 of the 6.
        await tab.getByRole('radio', { name: 'Mid-level 3', exact: true }).click();
        await tab.getByText('2 selected', { exact: true }).waitFor({ timeout: 10000 });
        await tab.getByRole('button', { name: 'Add 2 to CRM' }).waitFor({ timeout: 10000 });
        if ((await tab.locator('tbody tr').count()) !== 3) throw new Error(`${tag}: Mid-level shows the wrong rows`);

        if (imports) throw new Error(`${tag}: the import was reached`);
        if (problems.length) throw new Error(`${tag}: ${problems[0].split('\n')[0].slice(0, 200)}`);
      } finally {
        await context.close();
      }
    }
  },

  // Activity: the module filter, the debounced search, the "/" shortcut, "Show older" and the empty result.
  activity: async (page, api) => {
    // The demo data has no activity of its own, so the flow makes some: a lead and a deal, each logged as added.
    await api.create('leads', { firstName: 'UI check', lastName: 'activity lead' });
    await api.create('deals', { name: 'UI check activity deal', stage: 'Qualification' });
    await page.goto('/crm/activity');
    await activityShown(page);
    const feed = page.locator('#activity-feed');
    const search = page.getByPlaceholder('Search activity');
    // A row's time is the one element every row has (a deleted record's name is not a link).
    const rows = () => feed.locator('.tabular-nums');
    const before = await rows().count();
    if (!before) throw new Error('creating records logged no activity');
    // 1. The module Leads: every row's link is a lead.
    const filtered = page.waitForResponse((r) => r.url().includes('/api/crm/activity?module=leads'));
    await page.getByRole('combobox', { name: 'Module' }).click();
    await page.getByRole('option', { name: 'Leads', exact: true }).click();
    await filtered;
    await waitUntil(page, () => {
      const links = [...document.querySelectorAll('#activity-feed a[href^="/crm/"]')];
      return links.length > 0 && links.every((a) => a.getAttribute('href').startsWith('/crm/leads/'));
    }, null, { timeout: 10000 });
    // 2. Typing sends no request until 200 ms after a key. Timed in the page: a loaded browser may stall longer
    //    than 200 ms between two keys, and a request then is correct. The last request carries the whole text.
    await search.click();
    const wide = await rows().count();
    await page.evaluate(() => {
      const log = { inputs: [], requests: [] };
      window.__activityLog = log;
      document.querySelector('input[placeholder="Search activity"]').addEventListener('input', () => log.inputs.push(performance.now()));
      const real = window.fetch;
      window.fetch = function (input, init) {
        const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
        if (url.includes('/api/crm/activity')) log.requests.push({ url, at: performance.now() });
        return real.call(this, input, init);
      };
    });
    const answered = page.waitForResponse((r) => r.url().includes('q=activity+lead'));
    await page.keyboard.type('activity lead', { delay: 30 });
    await answered;
    await waitUntil(page, (n) => document.querySelectorAll('#activity-feed .tabular-nums').length < n, wide, { timeout: 10000 });
    const log = await page.evaluate(() => window.__activityLog);
    const gaps = log.requests.map((r) => ({
      url: r.url.slice(r.url.indexOf('?')),
      gap: Math.round(r.at - Math.max(0, ...log.inputs.filter((t) => t <= r.at))),
    }));
    const summary = gaps.map((g) => `${g.url}@${g.gap}ms`).join(' ');
    if (!gaps.length) throw new Error('typing sent no request');
    if (gaps.some((g) => g.gap < 190)) throw new Error(`a request left less than 190 ms after a key: ${summary}`);
    if (!gaps[gaps.length - 1].url.includes('q=activity+lead')) throw new Error(`the last request lacks the whole text: ${summary}`);
    // 5. A search nothing matches.
    await search.fill('zzqqxx no such thing');
    await page.getByText('No activity matches', { exact: true }).waitFor({ timeout: 10000 });
    // 3. "/" focuses the search.
    await page.locator('body').click({ position: { x: 5, y: 300 } });
    await page.keyboard.press('/');
    const focused = await search.evaluate((el) => el === document.activeElement);
    if (!focused) throw new Error('"/" did not focus the search');
    if ((await search.inputValue()) !== 'zzqqxx no such thing') throw new Error('"/" was typed into the search');
    // 4. Show older, when it shows: it appends rows.
    await search.fill('');
    await waitUntil(page, () => document.querySelectorAll('#activity-feed a[href^="/crm/leads/"]').length > 0, null, { timeout: 10000 });
    const older = page.getByRole('button', { name: 'Show older', exact: true });
    await page.getByRole('combobox', { name: 'Module' }).click();
    await page.getByRole('option', { name: 'All modules', exact: true }).click();
    await waitUntil(page, (n) => document.querySelectorAll('#activity-feed .tabular-nums').length >= n, before, { timeout: 10000 });
    if (await older.isVisible()) {
      const n = await rows().count();
      await older.click();
      await waitUntil(page, (n) => document.querySelectorAll('#activity-feed .tabular-nums').length > n, n, { timeout: 10000 });
    }
  },

  // A record URL that names no record renders the CRM's not-found page inside the shell, with status 404: an unknown
  // module, an id that isn't a number, a missing id, and another module's record.
  'record-not-found': async (page) => {
    const lead = (await records(page, 'leads')).find((r) => !r.name.startsWith('UI check'));
    if (!lead) throw new Error('the demo data has no lead');
    for (const path of ['/crm/nope/1', '/crm/leads/abc', '/crm/leads/999999', `/crm/deals/${lead.id}`]) {
      const res = await page.goto(path);
      if (res?.status() !== 404) throw new Error(`${path} answered ${res?.status()}, not 404`);
      await page.getByText('Page not found', { exact: true }).waitFor({ timeout: 10000 });
      await page.locator('aside [data-slot=accordion-menu-item] > a[href^="/crm/leads"]').waitFor({ timeout: 10000 });
    }
  },

  // The Assistant page without a key: the composer gives way to the no-key line, and the account menu leads back.
  // "Models and keys" and "Settings" point at a route a later task builds, so they are read, never followed.
  'assistant-no-key': async (page) => {
    if (keyedProviders()) return 'a provider key is set';
    await page.goto('/crm/assistant');
    await assistantShown(page);
    const keys = await page.getByRole('link', { name: 'Models and keys' }).getAttribute('href');
    if (keys !== '/crm/settings/assistant') throw new Error(`Models and keys points to ${keys}`);
    if (await page.getByRole('textbox').count()) throw new Error('the composer shows without a key');
    if (await page.locator('main button[aria-haspopup=menu]').count()) throw new Error('the provider picker shows without a key');

    await page.locator('aside [data-slot=dropdown-menu-trigger]').click();
    const settings = await page.getByRole('menuitem', { name: 'Settings' }).getAttribute('href');
    if (settings !== '/crm/settings/assistant') throw new Error(`Settings points to ${settings}`);
    await page.getByRole('menuitem', { name: 'Back to the CRM' }).click();
    await page.waitForURL((url) => url.pathname === '/crm', { timeout: 30000 });
    await shellReady(page);
  },

  // A chat on the Assistant page, with a key: send, pin, reload, delete. The chat goes in `finally` as well.
  'assistant-live': async (page) => {
    const live = liveSkip();
    if (live) return live;
    if (!keyedProviders()) return 'no provider key is set';
    const started = Date.now();
    let id = null;
    try {
      await page.goto('/crm/assistant');
      await assistantShown(page);
      const recent = page.locator('[data-chat-list=recent]');
      const pinned = page.locator('[data-chat-list=pinned]');
      const row = (list) => list.getByRole('link', { name: 'Say hi', exact: true });
      // A pinned row also holds the model and the time, so it is found by its heading.
      const pin = pinned.getByRole('heading', { name: 'Say hi', exact: true });

      // 1. Sending puts ?chat=<id> in the URL, the reply streams in, and the chat tops the recent list.
      const box = page.getByRole('textbox');
      await box.fill('Say hi');
      await box.press('Enter');
      await page.waitForURL((url) => /^\d+$/.test(url.searchParams.get('chat') ?? ''), { timeout: 30000 });
      id = Number(new URL(page.url()).searchParams.get('chat'));
      await page.locator('[data-chat-part=text]').first().waitFor({ timeout: 120000 });
      await page.getByRole('status').waitFor({ state: 'detached', timeout: 300000 });
      // Inside main: Next's route announcer is a role=alert of its own.
      const failed = page.locator('main').getByRole('alert');
      if (await failed.count()) throw new Error(`the reply failed: ${await failed.first().textContent()}`);
      await row(recent).first().waitFor({ timeout: 30000 });
      const top = await recent.getByRole('link').first().textContent();
      if (top?.trim() !== 'Say hi') throw new Error(`the recent list starts with "${top}", not the new chat`);

      // 2. Pin it: it shows under Pinned, and stays there after a reload.
      await recent.getByRole('button', { name: 'Actions for Say hi' }).first().click();
      await page.getByRole('menuitem', { name: 'Pin Chat' }).click();
      await pin.waitFor({ timeout: 10000 });
      await page.reload();
      await assistantShown(page);
      await pin.waitFor({ timeout: 10000 });
      await row(recent).first().waitFor({ timeout: 10000 });

      // 3. Delete it through the confirm: it is gone, and the URL is /crm/assistant.
      await recent.getByRole('button', { name: 'Actions for Say hi' }).first().click();
      await page.getByRole('menuitem', { name: 'Delete' }).click();
      const dialog = page.getByRole('alertdialog');
      await dialog.getByText('Delete "Say hi"?', { exact: true }).waitFor({ timeout: 10000 });
      await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
      await page.waitForURL((url) => url.pathname === '/crm/assistant' && !url.search, { timeout: 30000 });
      await until(async () => (await page.getByRole('link', { name: 'Say hi', exact: true }).count()) + (await pin.count()) === 0, 'the deleted chat to leave the lists', 30000);
      const { chats } = await (await page.request.get('/api/assistant/chats')).json();
      if (chats.some((c) => c.id === id)) throw new Error('the chat is still stored');
    } finally {
      // The chat goes again, also when the flow failed before it read the id.
      await cleanup('assistant-live', async () => {
        const { chats } = await (await page.request.get('/api/assistant/chats')).json();
        for (const c of chats)
          if (c.id === id || (c.title === 'Say hi' && c.updatedAt >= started)) await page.request.delete(`/api/assistant/chats/${c.id}`);
      });
    }
  },

  // Settings (checklist E1 to E9). It never prints the API token and never shoots a page with it revealed; it refuses a
  // linked phone, and a request to WhatsApp's connect, logout, check or send is aborted and fails it (newContext). It
  // leaves the owner's pitch rules and web access as found.
  settings: async (page, api) => {
    await refuseIfLinked(page.request);
    const post = (data) => page.request.post('/api/settings', { data });

    const tabs = page.locator('[data-settings-tabs]');
    // The Profile tab's dot (title "Not filled in") is part of its name, so match the start.
    const tab = (name) => tabs.getByRole('tab', { name: new RegExp(`^${name}`) });
    const textbox = page.getByRole('textbox', { name: 'pitch text' });
    const web = page.getByRole('checkbox', { name: /Web access/ });
    const pitchFile = 'docs/pitch.md';
    let pitch = null;
    let webWas = null;
    try {
      // 1. /crm/settings and the old ?tab= land on the tab's route.
      await page.goto('/crm/settings');
      await page.waitForURL((url) => url.pathname === '/crm/settings/connect', { timeout: 30000 });
      await page.goto('/crm/settings?tab=pitch');
      await page.waitForURL((url) => url.pathname === '/crm/settings/pitch', { timeout: 30000 });
      await page.goto('/crm/settings?tab=nope');
      await page.waitForURL((url) => url.pathname === '/crm/settings/connect', { timeout: 30000 });

      // 2. Connect: the cards, WhatsApp by what the server has, and the token masked until the eye.
      await settingsShown(page, 'connect');
      for (const name of ['Connect an AI app', 'Connected apps', 'WhatsApp', 'Browser control', 'Browser worker'])
        await page.getByText(name, { exact: true }).first().waitFor({ timeout: 10000 });
      const state = await page.locator('[data-wa-state]').textContent();
      const files = await page.getByText('WhatsApp files', { exact: true }).count();
      if (state?.trim() === 'Not set up' && files) throw new Error('WhatsApp files shows while WhatsApp is not set up');
      if (state?.trim() !== 'Not set up' && !files) throw new Error('WhatsApp files is missing while WhatsApp is set up');
      if (state?.trim() === 'Linked') throw new Error('refusing: a phone is linked');
      await tabClick(page, tab('Connect'), 'active');
      const claudeCode = page.getByRole('tab', { name: 'Claude Code', exact: true });
      await tabClick(page, claudeCode, 'active');
      const field = page.locator('[data-copy-field="Claude Code configuration"]');
      const masked = `claude mcp add --transport http sobek http://127.0.0.1:3000/api/mcp/${'•'.repeat(24)}`;
      if ((await field.textContent())?.trim() !== masked) throw new Error('the Claude Code field is not the command with a masked token');
      const eye = page.getByRole('button', { name: 'Show the token' });
      try {
        await eye.click();
        await page.getByRole('button', { name: 'Hide the token' }).waitFor({ timeout: 10000 });
        const shown = (await field.textContent())?.trim() ?? '';
        if (shown.includes('•')) throw new Error('the revealed field still shows dots');
        if (shown.length <= masked.length) throw new Error('the revealed field is not longer than the masked one');
        await field.locator('xpath=..').getByRole('button', { name: 'Copy', exact: true }).click();
        await toastSeen(page, 'Copied');
      } finally {
        // Hidden again before anything else can look at the page.
        const hide = page.getByRole('button', { name: 'Hide the token' });
        if (await hide.count()) await hide.click().catch(() => {});
      }
      // Leaving the tab hides the token again, and the picked client starts over at Claude.
      await eye.waitFor({ timeout: 10000 });
      await tabClick(page, tab('Profile'), 'active');
      await page.waitForURL((url) => url.pathname === '/crm/settings/profile', { timeout: 30000 });
      await tabClick(page, tab('Connect'), 'active');
      await page.waitForURL((url) => url.pathname === '/crm/settings/connect', { timeout: 30000 });
      await tabClick(page, page.getByRole('tab', { name: 'Claude Code', exact: true }), 'active');
      if ((await page.locator('[data-copy-field="Claude Code configuration"]').textContent())?.trim() !== masked) throw new Error('the token stayed revealed after leaving the tab');

      // 3. Pitch rules: edit, Ctrl+S, Reset to default (the editor shows the default), then the noted text goes back.
      await page.goto('/crm/settings/pitch');
      await settingsShown(page, 'pitch');
      const defaultText = readFileSync(pitchFile, 'utf8').replace(/\r\n/g, '\n');
      const resetButton = page.getByRole('button', { name: 'Reset to default', exact: true });
      // A run cut short may have saved its test line: that was never the owner's. Without it the text may be the
      // default again, which the server stores as no text of the owner's.
      const text = (await textbox.inputValue()).replace(/\nUI check line$/, '');
      pitch = { text, custom: (await resetButton.count()) > 0 && text.trim() !== defaultText.trim() };
      const save = page.getByRole('button', { name: 'Save', exact: true });
      await until(async () => {
        await textbox.fill(`${pitch.text}\nUI check line`);
        return save.isEnabled();
      }, 'Save to turn on after typing');
      await textbox.press('Control+s');
      await toastSeen(page, 'Saved');
      await resetButton.waitFor({ timeout: 10000 });
      await resetButton.click();
      const dialog = page.getByRole('alertdialog');
      await dialog.getByText('Replace your text with the default?', { exact: true }).waitFor({ timeout: 10000 });
      await dialog.getByRole('button', { name: 'Reset to default', exact: true }).click();
      await toastSeen(page, 'Reset to default');
      await until(async () => (await textbox.inputValue()) === defaultText, 'the editor to show the default text');
      await until(async () => (await resetButton.count()) === 0, 'Reset to default to go once the text is the default');
      // The first save at the default (F2): the editor stays mounted through the refresh, so the box keeps the focus and
      // what was typed after Ctrl+S. Reset to default (back on the page) shows that the refresh has landed.
      await textbox.evaluate((el) => {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      });
      await page.keyboard.type('\nUI check line');
      await page.keyboard.press('Control+s');
      await page.keyboard.type(' and more');
      await toastSeen(page, 'Saved');
      await resetButton.waitFor({ timeout: 10000 });
      if (!(await textbox.evaluate((el) => el === document.activeElement))) throw new Error('the pitch text box lost the focus on its first save');
      const typed = await textbox.inputValue();
      if (typed !== `${defaultText}\nUI check line and more`) throw new Error(`after the first save the box ends ${JSON.stringify(typed.slice(-30))}, not with all that was typed`);
      await resetButton.click();
      await dialog.getByText('Replace your text with the default?', { exact: true }).waitFor({ timeout: 10000 });
      await dialog.getByRole('button', { name: 'Reset to default', exact: true }).click();
      await toastSeen(page, 'Reset to default');
      await until(async () => (await textbox.inputValue()) === defaultText, 'the editor to show the default text again');
      await until(async () => (await resetButton.count()) === 0, 'Reset to default to go again');
      if (pitch.custom) {
        await textbox.fill(pitch.text);
        await textbox.press('Control+s');
        await toastSeen(page, 'Saved');
        await resetButton.waitFor({ timeout: 10000 });
      }
      // Ctrl+S saves even when nothing changed.
      await textbox.press('Control+s');
      await toastSeen(page, 'Saved');
      if ((await textbox.inputValue()) !== (pitch.custom ? pitch.text : defaultText)) throw new Error('the pitch text is not the one found');

      // 4. Assistant: "Web access" off stays off after a reload, then back on.
      await page.goto('/crm/settings/assistant');
      await settingsShown(page, 'assistant');
      webWas = (await web.getAttribute('aria-checked')) === 'true';
      const toggle = async (want) => {
        const saved = page.waitForResponse((r) => r.url().endsWith('/api/settings') && r.request().method() === 'POST', { timeout: 10000 });
        await web.click();
        await until(async () => (await web.getAttribute('aria-checked')) === String(want), `Web access to be ${want ? 'on' : 'off'}`);
        await saved;
      };
      await toggle(!webWas);
      await page.reload();
      await settingsShown(page, 'assistant');
      if ((await web.getAttribute('aria-checked')) !== String(!webWas)) throw new Error('Web access did not stay changed after the reload');
      await toggle(webWas);
      await page.reload();
      await settingsShown(page, 'assistant');
      if ((await web.getAttribute('aria-checked')) !== String(webWas)) throw new Error('Web access did not come back');

      // 5. Brand: six rows and the footer.
      await page.goto('/crm/settings/brand');
      await settingsShown(page, 'brand');
      const rows = await page.locator('[data-brand-row]').count();
      if (rows !== 6) throw new Error(`Brand shows ${rows} rows, not 6`);
      await page.getByText('Set these in .env, then rebuild. Colours are the tokens at the top of src/styles/globals.css.', { exact: true }).waitFor({ timeout: 10000 });
    } finally {
      // The owner's settings as they were found, also when the flow failed half way, after the server restarted too (a
      // session outlives a restart). Each goes back on its own; one that doesn't gets a FAIL line of its own.
      if ((pitch || webWas !== null) && !(await serverUp())) await waitForServer().catch(() => {});
      const restore = async (what, data) => {
        const res = await post(data).catch((err) => err);
        if (res instanceof Error) api.fail(`${what} was not restored (${String(res.message).split('\n')[0]}); set it again in Settings`);
        else if (!res.ok()) api.fail(`${what} was not restored (status ${res.status()}); set it again in Settings`);
      };
      if (pitch) await restore('the pitch rules', { guide: { key: 'pitch', text: pitch.custom ? pitch.text : null } });
      if (webWas !== null) await restore(`Web access (${webWas ? 'on' : 'off'})`, { assistant: { web: webWas } });
    }
  },
};

/** Click a tab until it is the active one: a click before the page hydrated does nothing. */
async function tabClick(page, tab, state) {
  await until(async () => {
    if ((await tab.getAttribute('data-state')) === state) return true;
    await tab.click();
    await page.waitForTimeout(200);
    return (await tab.getAttribute('data-state')) === state;
  }, 'a tab to turn active');
}

/** A Settings tab has rendered and hydrated: the tab strip, then what the tab shows. */
async function settingsShown(page, key) {
  await shellReady(page);
  await page.locator('[data-settings-tabs]').waitFor({ timeout: 10000 });
  if (key === 'connect') {
    await page.locator('[data-wa-state]:not([data-wa-state=loading])').waitFor({ timeout: 30000 });
    await page.locator('[data-worker]').waitFor({ timeout: 10000 });
  } else if (key === 'assistant') await page.getByText('Providers', { exact: true }).waitFor({ timeout: 10000 });
  else if (key === 'brand') await page.locator('[data-brand-row]').first().waitFor({ timeout: 10000 });
  else await page.getByRole('textbox').waitFor({ timeout: 10000 });
  await settled(page);
}

/** page.waitForFunction with a name, so a failing flow says which wait it was. */
async function waitUntil(page, fn, arg, opts) {
  try {
    await page.waitForFunction(fn, arg, opts);
  } catch {
    throw new Error(`timed out waiting for: ${fn.toString().replace(/\s+/g, ' ').slice(0, 140)}`);
  }
}

/** The Assistant page has hydrated (it is outside the shell, so no history tracker): its thread or no-key line is
 *  there, and a button under the frame has its React props. Where the frame is mobile (< 1024 px), its own header
 *  carries the menu that opens the chat list as a sheet. */
async function assistantShown(page) {
  await page.waitForFunction(
    () => {
      const el = document.querySelector('[data-slot=layout-wrapper] button');
      return !!el && Object.keys(el).some((k) => k.startsWith('__reactProps$'));
    },
    null,
    { timeout: 60000 },
  );
  await page.locator('[data-chat-input], :text("Add an API key to .env and restart the app.")').first().waitFor({ timeout: 10000 });
  const width = page.viewportSize().width;
  if (width < 1024) {
    const header = page.locator('header');
    await header.waitFor({ timeout: 10000 });
    await header.getByRole('button').first().click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'New Chat' }).waitFor({ timeout: 10000 });
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached', timeout: 10000 });
  } else {
    await page.locator('aside').getByRole('button', { name: 'New Chat' }).waitFor({ timeout: 10000 });
  }
  await settled(page);
}

/** The Find page has rendered: its form, then the search list or the empty state. */
async function findShown(page) {
  await shellReady(page);
  await page.getByLabel('Business type').waitFor({ timeout: 10000 });
  await page.locator('#find-list, :text("No searches yet")').first().waitFor({ timeout: 10000 });
  await settled(page);
}

/** The activity page has rendered: its filters, then its rows or its empty state, after the shell hydrated. */
async function activityShown(page) {
  await shellReady(page);
  await page.getByPlaceholder('Search activity').waitFor({ timeout: 10000 });
  await page.locator('#activity-feed, :text("No activity yet")').first().waitFor({ timeout: 10000 });
  await settled(page);
}

/** The pipeline has rendered: its cards, or its empty columns once the board mounted, after the shell hydrated. */
async function pipelineShown(page) {
  await shellReady(page);
  await page.getByPlaceholder('Search leads').waitFor({ timeout: 10000 });
  await page.locator('[data-slot=kanban-column]').first().waitFor({ timeout: 10000 });
  await page.locator('[data-slot=kanban-item]').first().waitFor({ timeout: 10000 });
  await settled(page);
}

/** A pipeline column by its status. */
function pipelineColumn(page, value) {
  return page.locator(`[data-slot=kanban-column][data-value="${value}"]`);
}

/** Drags a card (a locator) to the middle of a column (a locator) with the mouse, as a person would. */
async function dragCard(page, card, column) {
  const from = await card.boundingBox();
  const to = await column.boundingBox();
  if (!from || !to) throw new Error('the card or the column has no box');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2, to.y + 80, { steps: 20 });
  await page.mouse.up();
}

/** A module's records, through the page's signed-in session. */
async function records(page, module) {
  const res = await page.request.get(`/api/crm/records?module=${module}`);
  if (!res.ok()) throw new Error(`listing ${module} failed: ${res.status()}`);
  return (await res.json()).records;
}

/** How many assistant providers have an API key in .env or the environment. Never prints a value. */
function keyedProviders() {
  return PROVIDERS.filter((p) => !!process.env[p.env]?.trim()).length;
}

/** Why a live chat flow skips, or null to run it. A live chat reaches a model provider and spends its credits, so the
 *  flows run only with UI_CHECK_LIVE=1. The checker cannot see the server's environment, so it never guesses that the
 *  server's provider is a local stand-in. */
function liveSkip() {
  if (process.env.UI_CHECK_LIVE === '1') return null;
  return 'a live chat reaches a model provider and spends; set UI_CHECK_LIVE=1 to run it';
}

/** Whether a URL's host is this machine: localhost, 127.0.0.0/8 or ::1. */
function loopback(url) {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || host === '[::1]' || /^127(\.\d+){3}$/.test(host);
  } catch {
    return false;
  }
}

/** First thing in main(), before the browser launches and before sign-in (which sends APP_PASSWORD): the flows make, change and drop records, queue jobs and change settings, so a
 *  run aimed anywhere but this machine (an APP_URL exported in the shell) is refused. UI_CHECK_REMOTE=1 allows it. */
function preflight() {
  if (loopback(APP_URL) || process.env.UI_CHECK_REMOTE === '1') return;
  throw new Error(`refusing: APP_URL's host ${new URL(APP_URL).host} is not this machine (UI_CHECK_REMOTE=1 runs against it)`);
}

/** Before a flow that opens a WhatsApp screen makes anything: WhatsApp must be not set up, or set up and closed or out
 *  of reach. A phone that is linked, or linking, is never touched; a reply that isn't the overview refuses too. */
async function refuseIfLinked(request) {
  const res = await request.get('/api/whatsapp');
  const wa = await res.json().catch(() => null);
  if (!res.ok() || typeof wa?.configured !== 'boolean') throw new Error(`refusing: GET /api/whatsapp gave no overview (status ${res.status()})`);
  if (wa.configured && wa.state !== 'close' && wa.state !== 'unreachable') throw new Error(`refusing: WhatsApp is ${wa.state} (a phone is linked or linking)`);
  return wa;
}

/** Before a flow queues a Maps or Google job: no worker may be polling the app (seen in the last 2 minutes, as Settings
 *  shows "Running"), or it would run the job through the paid proxy. State that can't be read refuses too. */
async function refuseIfWorker(request) {
  const res = await request.get('/api/intel/search');
  const queue = res.ok() ? (await res.json().catch(() => null))?.queue : null;
  if (!queue) throw new Error(`refusing: the worker's state can't be read (GET /api/intel/search answered ${res.status()})`);
  if (queue.workerSeen !== null && Date.now() - queue.workerSeen < 120_000) throw new Error('refusing: a worker is polling this app');
}

/** Every call to WA_SIDE_EFFECTS the run aborted, by path, in order. runCheck and runFlow fail on one made meanwhile. */
const waHits = [];

/** browser.newContext, for every context of the run: a request to WhatsApp's connect, logout, check or send is aborted
 *  and recorded in waHits. (The run's own context.request calls never go there.) */
async function newContext(browser, options) {
  const context = await browser.newContext(options);
  await context.route(WA_SIDE_EFFECTS, (route) => {
    waHits.push(new URL(route.request().url()).pathname);
    return route.abort();
  });
  return context;
}

/** What the chat sheet stored in localStorage `crm-dock`. */
async function dockIn(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('crm-dock') ?? 'null') ?? {});
}

async function dockIs(page, expected) {
  const want = JSON.stringify(expected);
  await until(async () => JSON.stringify(await dockIn(page)) === want, `crm-dock to be ${want}`);
}

/** Every finite animation on the page (a sheet sliding in) has finished. */
async function settled(page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => {})),
    ),
  );
}

/** The CRM shell has hydrated: its history tracker has written sessionStorage. */
async function shellReady(page) {
  await page.waitForFunction(() => sessionStorage.getItem('crm.history') !== null, null, { timeout: 60000 });
}

/** The app is at `path` (path + query) and its page has mounted: the shell's history tracker, an effect as the page's
 *  key handlers are, has recorded it last. A key pressed earlier could still reach the page being left. */
async function landed(page, path) {
  await page.waitForURL((url) => url.pathname + url.search === path, { timeout: 30000 });
  await page.waitForFunction((p) => JSON.parse(sessionStorage.getItem('crm.history') ?? '[]').at(-1) === p, path, { timeout: 30000 });
}

/** A toast with this text, looked for on every frame: a toast can come and go between two of Playwright's polls. */
function toastSeen(page, text) {
  return page.waitForFunction(
    (t) => [...document.querySelectorAll('[data-sonner-toast] *')].some((el) => el.textContent?.trim() === t),
    text,
    { polling: 'raf', timeout: 10000 },
  );
}

/** A record page has rendered: the header's Back, and the tabs beside the details column from 1024 px, above it below. */
async function recordShown(page) {
  await page.getByTitle('Back (Esc)').waitFor({ timeout: 10000 });
  const records = await page.getByRole('tablist', { name: 'Record' }).boundingBox();
  const details = await page.getByRole('tablist', { name: 'Details' }).boundingBox();
  if (!records || !details) throw new Error('the record page has no tab lists');
  const { width } = page.viewportSize();
  const beside = Math.abs(details.y - records.y) < 2 && details.x > records.x;
  const under = details.y >= records.y + records.height;
  if (width >= 1024 ? !beside : !under) throw new Error(`at ${width} px the details column is not ${width >= 1024 ? 'beside' : 'under'} the tabs`);
  await settled(page);
  // Every record tab lies inside the strip, or the strip's scrollbar is in view to show there are more (one that
  // appears only on hover doesn't count: the pointer isn't over the strip). The bar comes a moment after a resize.
  const strip = () =>
    page.getByRole('tablist', { name: 'Record' }).evaluate((list) => {
      const area = list.closest('[data-slot=scroll-area]') ?? list;
      const box = area.getBoundingClientRect();
      const cut = [...list.querySelectorAll('[role=tab]')]
        .filter((tab) => {
          const r = tab.getBoundingClientRect();
          return r.left < box.left - 0.5 || r.right > box.right + 0.5;
        })
        .map((tab) => tab.textContent.trim());
      const bar = area.querySelector('[data-slot=scroll-area-scrollbar][data-orientation=horizontal][data-state=visible]');
      const b = bar?.getBoundingClientRect();
      const barShown = !!b && b.width > 0 && b.height > 0 && b.top >= box.top - 0.5 && b.bottom <= box.bottom + 0.5;
      return { cut, barShown };
    });
  let tabs = await strip();
  for (const end = Date.now() + 3000; tabs.cut.length && !tabs.barShown && Date.now() < end; tabs = await strip()) await page.waitForTimeout(100);
  if (tabs.cut.length && !tabs.barShown) throw new Error(`at ${width} px the record tabs ${tabs.cut.join(', ')} are cut off and no scrollbar shows it`);
}

/** A message's page has rendered its "Message" card and the "Offering for ..." card after it. */
async function messageShown(page) {
  await recordShown(page);
  await page.getByRole('heading', { name: 'Message', exact: true }).waitFor({ timeout: 10000 });
  await page.getByText(/^Offering for /).first().waitFor({ timeout: 10000 });
}

/** The record page shows its Timeline tab: day groups with entries. */
async function timelineShown(page) {
  await recordShown(page);
  await page.locator('button[aria-controls^="feed-group-"]').first().waitFor({ timeout: 10000 });
}

/** The record page shows its Intel tab: the form for a lead without an analysis, else the head of one. */
async function intelShown(page) {
  await recordShown(page);
  await page.getByRole('button', { name: /^(Run analysis|Save to Offering)$/ }).first().waitFor({ timeout: 10000 });
}

/** An analysis for the flow `intel-tables`: every state the tables and cards show. */
function intelFixture(id, now) {
  const site = (title) => ({
    url: 'https://ui-check.example',
    overall: 72,
    scores: { onPage: 85, technical: 64, content: 41, images: 90, mobile: 58, pagespeed: 47 },
    title,
    titleStatus: title ? 'ok' : 'missing',
    metaDescription: 'A short description of the page',
    metaStatus: 'ok',
    h1: ['Welcome to the clinic'],
    wordCount: 1234,
    imagesMissingAlt: 2,
    images: 12,
    hasSitemap: true,
    hasViewport: true,
    https: true,
    responseTimeMs: 420,
    pageWeightKb: 900,
    requests: 40,
    speedScore: 47,
    internalLinks: 9,
    topKeywords: [],
    schema: false,
  });
  const comp = (key, name, extra) => ({
    key, name, self: false, website: null, domain: null, mapsRank: null, rating: null, reviews: null, category: 'Dentist',
    site: null, siteError: null, visibility: 0, top10: 0, inPack: 0, ...extra,
  });
  const rivalSite = { ...site('Rival title'), overall: 91, speedScore: 88 };
  return {
    recordId: id,
    niche: 'UI check niche',
    location: 'UI check town',
    keywords: ['ui check niche ui check town', 'best ui check niche in ui check town', 'ui check niche near me'],
    startedAt: now - 5 * 3600e3,
    pending: 0,
    errors: [],
    self: comp('self', 'UI check self business', {
      self: true, website: 'https://ui-check.example', domain: 'ui-check.example', mapsRank: 7, rating: 4.2, reviews: 31,
      site: site(null), visibility: 12, top10: 1, inPack: 1,
    }),
    rivals: [
      comp('r1', 'UI check rival one', { website: 'https://one.example', domain: 'one.example', mapsRank: 1, rating: 4.9, reviews: 410, site: rivalSite, visibility: 100, top10: 3, inPack: 2 }),
      comp('r2', 'UI check rival two with a very long business name that has to be cut short somewhere', {
        website: 'https://two.example', domain: 'two.example', mapsRank: 2, rating: 4.6, reviews: 120, siteError: 'Timed out after 10 seconds', visibility: 55, top10: 2, inPack: 1,
      }),
      comp('r3', 'UI check rival three', { website: 'https://three.example', domain: 'three.example', mapsRank: 3, rating: 4.4, reviews: 80, visibility: 30, top10: 1, inPack: 1 }),
      comp('r4', 'UI check rival four', { mapsRank: 4, rating: 4.1, reviews: 15, visibility: 0, top10: 0, inPack: 0 }),
      comp('r5', 'UI check rival five', { website: 'https://five.example', domain: 'five.example', mapsRank: 5, rating: 3.9, reviews: 9, site: { ...rivalSite, overall: 45, speedScore: null }, visibility: 8, top10: 0, inPack: 0 }),
    ],
    rows: [
      { keyword: 'ui check niche ui check town', done: true, pos: { self: { organic: 4, local: 2 }, r1: { organic: 1, local: 1 }, r2: { organic: 2, local: null }, r3: { organic: null, local: 3 } }, leader: 'UI check rival one' },
      { keyword: 'best ui check niche in ui check town', done: true, pos: { self: { organic: null, local: null } }, leader: null },
      { keyword: 'ui check niche near me', done: false, pos: {}, leader: null },
    ],
    fixes: [
      { impact: 'high', title: 'Add a page title', detail: 'The home page has no title, so Google shows the address.' },
      { impact: 'medium', title: 'Cut the page weight', detail: 'The page is 900 KB; the leader serves 300 KB.' },
      { impact: 'low', title: 'Add alt text to 2 images', detail: 'Two of twelve images have none.' },
    ],
    updatedAt: now - 3 * 3600e3,
  };
}

/** Gives each record CHECK its path: the module's first record (newest first) that isn't a flow's. */
async function recordPaths(browser, state, checks) {
  const wanted = checks.filter((c) => c.record);
  if (!wanted.length) return;
  const context = await newContext(browser, { baseURL: APP_URL, storageState: state });
  try {
    for (const check of wanted) {
      const res = await context.request.get(`/api/crm/records?module=${check.record}`);
      if (!res.ok()) throw new Error(`listing ${check.record} failed: ${res.status()}`);
      const first = (await res.json()).records.find((r) => !String(r.name ?? '').startsWith('UI check'));
      if (!first) throw new Error(`no ${check.record} record for the check ${check.name}`);
      check.path = `/crm/${check.record}/${first.id}${check.query ?? ''}`;
    }
  } finally {
    await context.close();
  }
}

// UI_CHECK_TIMES=1 prints each flow's duration. UI_CHECK_TRACE=<dir> keeps a Playwright trace (<dir>/<flow>.zip) of each
// failed flow. Every trace holds the session cookie (a sign-in that works until the password changes) and the response
// bodies: keep traces on this machine, in a directory under data/, which git ignores (UI_CHECK_TRACE=data/ui-traces).
const TIMES = !!process.env.UI_CHECK_TIMES;
const TRACE_DIR = process.env.UI_CHECK_TRACE || '';
// Never traced: sign-in types APP_PASSWORD, and settings reveals and copies the API token.
const NO_TRACE = new Set(['sign-in', 'settings']);
// UI_CHECK_FLOWS=a,b runs only those flows (to reproduce one); a full run leaves it unset.
const ONLY_FLOWS = process.env.UI_CHECK_FLOWS ? process.env.UI_CHECK_FLOWS.split(',').filter(Boolean) : null;

/**
 * Every API route of the app as a URL, from the route files (`[id]` becomes 0, a token or secret segment is skipped).
 * WhatsApp's routes with side effects (WA_SIDE_EFFECTS) are left out as well, though OPTIONS never runs a handler.
 */
export function apiRoutes(root = 'src/app/api') {
  const urls = [];
  for (const file of readdirSync(root, { recursive: true })) {
    const rel = String(file).replaceAll('\\', '/');
    if (!rel.endsWith('route.ts')) continue;
    const parts = rel.split('/').slice(0, -1);
    if (parts.some((p) => p === '[token]' || p === '[secret]')) continue;
    const url = `/api/${parts.map((p) => (p.startsWith('[') ? '0' : p)).join('/')}`.replace(/\/$/, '');
    if (!WA_SIDE_EFFECTS.test(url)) urls.push(url);
  }
  return urls;
}

/**
 * Before the CHECKS (and again after a restart of the dev server): visit every page and API route once. `next dev`
 * compiles a route on its first request (2 to 17 s here, more on a server that has run for hours) and would drop it
 * again after 60 s idle (next.config.ts keeps them in dev), and the waits of a check or flow are 10 s: without this
 * the first one to touch a route pays its compile and can time out. Pages are fetched with GET; API routes with
 * OPTIONS, which compiles the route but never runs a handler. A path that answers outside 2xx and 3xx gets a warning
 * line: it did not compile, so a later wait can pay for it.
 */
async function warmUp(browser, state) {
  const context = await newContext(browser, { baseURL: APP_URL, storageState: state });
  const answered = (path, res) => {
    if (res.status() < 200 || res.status() >= 400) console.log(`warm-up: ${path} answered ${res.status()}`);
    return res;
  };
  try {
    const started = Date.now();
    const list = answered('/api/crm/records?module=leads', await context.request.get('/api/crm/records?module=leads', { timeout: 90000 }));
    const first = list.ok() ? (await list.json()).records[0] : null;
    const pages = ['/crm', '/crm/leads', '/crm/leads/new', '/crm/pipeline', '/crm/find', '/crm/activity', '/crm/assistant', '/crm/settings/connect', '/crm/settings/profile', '/crm/settings/playbook', '/crm/settings/pitch', '/crm/settings/assistant', '/crm/settings/brand', '/favicon.ico'];
    if (first) pages.push(`/crm/leads/${first.id}`);
    const routes = apiRoutes();
    for (const path of pages) answered(path, await context.request.get(path, { timeout: 90000 }));
    for (const path of routes) answered(path, await context.request.fetch(path, { method: 'OPTIONS', timeout: 90000 }));
    if (TIMES) console.log(`warm-up: ${pages.length} pages and ${routes.length} API routes in ${Date.now() - started} ms`);
  } finally {
    await context.close();
  }
}

/** Polls `check` until it is true; throws "timed out waiting for <what>". */
async function until(check, what, timeout = 10000) {
  const end = Date.now() + timeout;
  while (!(await check())) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

/**
 * @typedef {{
 *   create: (module: string, data: object) => Promise<number>,
 *   drop: (...ids: number[]) => Promise<void>,
 *   fail: (line: string) => void,
 * }} Api
 */

function password() {
  const value = process.env.APP_PASSWORD;
  if (!value) throw new Error('APP_PASSWORD is not set (environment or .env)');
  return value;
}

async function serverUp() {
  try {
    return (await fetch(new URL('/login', APP_URL), { signal: AbortSignal.timeout(5000) })).ok;
  } catch {
    return false;
  }
}

async function waitForServer(timeout = 120000) {
  await until(serverUp, `the dev server to answer (${timeout / 1000} s)`, timeout);
}

/** Records made through the page's own signed-in session. `fail` adds a FAIL line of the flow's own beside its error
 *  (a restore in `finally` that didn't land). */
function apiFor(page, made = new Set(), extra = []) {
  return {
    fail(line) {
      extra.push(line);
    },
    async create(module, data) {
      const res = await page.request.post('/api/crm/records', { data: { module, data } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok() || !body.record) throw new Error(`create ${module} failed: ${res.status()} ${JSON.stringify(body.errors ?? body)}`);
      made.add(body.record.id);
      return body.record.id;
    },
    async drop(...ids) {
      if (!ids.length) return;
      const res = await page.request.patch('/api/crm/records', { data: { ids, delete: true } });
      if (!res.ok()) throw new Error(`drop failed: ${res.status()}`);
      for (const id of ids) made.delete(id);
    },
  };
}

async function signIn(browser) {
  const context = await newContext(browser, { baseURL: APP_URL });
  const page = await context.newPage();
  await page.goto('/login', { waitUntil: 'networkidle', timeout: 90000 });
  await page.fill('input[name=password]', password());
  await page.click('button[type=submit]');
  await page.waitForURL((url) => url.pathname !== '/login' && url.pathname !== '/api/login', { timeout: 60000 });
  const state = await context.storageState();
  await context.close();
  if (!state.cookies.length) throw new Error('Sign-in left no cookie');
  return state;
}

/** An error's first line. A dev server that went away mid-way is said to have (see the heap note in main()), so nobody
 *  hunts a defect. */
function failLine(err) {
  const line = String(err?.message ?? err).split('\n')[0];
  const gone = /ECONNREFUSED|ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|socket hang up/.test(line);
  return `${gone ? 'the dev server stopped answering (Next restarts it when its heap passes 80 %; run dev-server.sh restart and run again): ' : ''}${line}`;
}

/** A cleanup call in a flow's `finally`. Its own error is printed, not thrown, so the FAIL line keeps the flow's error
 *  (runFlow's dropAll and the sweeps still catch named records left behind). Resolves to fn's result, else null. */
async function cleanup(flow, fn) {
  try {
    return await fn();
  } catch (err) {
    console.log(`cleanup after flow ${flow} failed: ${failLine(err)}`);
    return null;
  }
}

/** One check at one width and scheme; returns the failure lines. */
async function runCheck(browser, state, check, width, scheme) {
  const label = `${check.name} ${width} ${scheme}`;
  const problems = [];
  const hits = waHits.length;
  const context = await newContext(browser, {
    baseURL: APP_URL,
    viewport: { width, height: 900 },
    colorScheme: scheme,
    storageState: check.signedOut ? undefined : state,
  });
  try {
    const page = await context.newPage();
    const expected = check.status ?? 200;
    const url = new URL(check.path, APP_URL).href;
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      // Chrome logs "Failed to load resource" for a page that answers 404 on purpose; only for that page's own URL.
      if (expected >= 400 && msg.location().url === url && msg.text().startsWith('Failed to load resource') && msg.text().includes(`status of ${expected}`)) return;
      problems.push(`console error: ${msg.text().split('\n')[0].slice(0, 200)}`);
    });
    page.on('pageerror', (err) => problems.push(`page error: ${String(err.message ?? err).split('\n')[0].slice(0, 200)}`));
    const res = await page.goto(check.path, { waitUntil: 'networkidle', timeout: 90000 });
    const status = res?.status() ?? 0;
    if (status !== expected) problems.push(`status ${status}, expected ${expected}`);
    if (check.open) await check.open(page);
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: `${SHOTS}/${check.name}-${width}-${scheme}.png`, fullPage: true });
    const wide = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: innerWidth }));
    if (wide.scroll > wide.inner) problems.push(`sideways scroll: page is ${wide.scroll}px wide in a ${wide.inner}px window`);
  } catch (err) {
    problems.push(`threw: ${failLine(err)}`);
  } finally {
    await context.close();
  }
  if (waHits.length > hits) problems.push(`it called ${waHits[hits]}, which no check may (aborted)`);
  return problems.map((p) => `FAIL ${label}: ${p}`);
}

/** Records whose name starts "UI check", found through the signed-in context's own request. */
async function leftovers(context) {
  const res = await context.request.get('/api/crm/records');
  if (!res.ok()) throw new Error(`cleanup lookup failed: ${res.status()}`);
  const { records } = await res.json();
  // By name, and by description for a nameless record (extreme-record's lead).
  return records
    .filter((r) => String(r.name ?? '').startsWith('UI check') || String(r.data?.description ?? '').startsWith('UI check'))
    .map((r) => r.id);
}

async function dropAll(context, ids) {
  if (ids.length) await context.request.patch('/api/crm/records', { data: { ids, delete: true } });
}

async function runFlow(browser, state, name, flow) {
  const context = await newContext(browser, { baseURL: APP_URL, viewport: { width: 1280, height: 900 }, colorScheme: 'light', storageState: state });
  // A flow's first page load can wait for a compile or a cold start; the checks give theirs 90 s as well.
  context.setDefaultNavigationTimeout(90000);
  const made = new Set();
  const extra = [];
  const lines = [];
  const hits = waHits.length;
  const started = Date.now();
  const trace = !!TRACE_DIR && !NO_TRACE.has(name);
  if (trace) await context.tracing.start({ screenshots: true, snapshots: true });
  let skipped;
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (err) => errors.push(String(err.message ?? err)));
    try {
      skipped = await flow(page, apiFor(page, made, extra));
    } finally {
      // Whatever the flow made and did not drop. A flow may have cleared the cookies, so sign in again from the saved state.
      await context.addCookies(state.cookies);
      await dropAll(context, [...made]).catch(() => {});
    }
    if (errors.length) throw new Error(`page error: ${errors[0].split('\n')[0].slice(0, 200)}`);
    if (typeof skipped === 'string') console.log(`skip flow ${name}: ${skipped}`);
  } catch (err) {
    lines.push(`FAIL flow ${name}: ${failLine(err)}`);
  } finally {
    if (waHits.length > hits) lines.push(`FAIL flow ${name}: it called ${waHits[hits]}, which no flow may (aborted)`);
    lines.push(...extra.map((line) => `FAIL flow ${name}: ${line}`));
    const failed = lines.length > 0;
    const outcome = failed ? 'FAILED' : typeof skipped === 'string' ? 'skipped' : 'ok';
    if (TIMES) console.log(`${new Date().toISOString().slice(11, 23)} flow ${name} ${outcome} ${Date.now() - started} ms`);
    if (trace) {
      mkdirSync(TRACE_DIR, { recursive: true });
      await context.tracing.stop(failed ? { path: `${TRACE_DIR}/${name}.zip` } : undefined).catch(() => {});
    }
    await context.close();
  }
  return { lines, skipped: typeof skipped === 'string' && !lines.length };
}

/** On every run, before the CHECKS: drop what an interrupted run left, so the record CHECKS open demo records. After the
 *  flows: finding any is a failure. */
async function sweep(browser, state, failIfFound) {
  const context = await newContext(browser, { baseURL: APP_URL, storageState: state });
  try {
    const ids = await leftovers(context);
    await dropAll(context, ids);
    return failIfFound && ids.length ? [`FAIL flows: ${ids.length} record(s) named "UI check" were left behind (dropped now)`] : [];
  } finally {
    await context.close();
  }
}

async function main() {
  try {
    process.loadEnvFile('.env');
  } catch {
    // No .env: APP_PASSWORD may come from the environment.
  }
  const args = process.argv.slice(2);
  const only = args.includes('--only') ? (args[args.indexOf('--only') + 1] ?? '').split(',').filter(Boolean) : null;
  const flows = args.includes('--flows');
  const unknown = (only ?? []).filter((n) => !CHECKS.some((c) => c.name === n));
  if (unknown.length) {
    console.error(`Unknown check: ${unknown.join(', ')}`);
    process.exit(1);
  }
  const unknownFlows = (ONLY_FLOWS ?? []).filter((n) => !Object.hasOwn(FLOWS, n));
  if (unknownFlows.length) {
    console.error(`Unknown flow: ${unknownFlows.join(', ')}`);
    process.exit(1);
  }
  const checks = only ? CHECKS.filter((c) => only.includes(c.name)) : CHECKS;
  const failures = [];
  const count = { ran: 0, skipped: 0 };
  let browser = null;
  try {
    preflight();
    browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    const state = await signIn(browser);
    // Once, before the CHECKS: the flows that follow find the server warm (a compiled route stays for 8 h in dev).
    await warmUp(browser, state);
    await sweep(browser, state, false);
    await recordPaths(browser, state, checks);
    for (const check of checks)
      for (const width of WIDTHS)
        for (const scheme of SCHEMES) failures.push(...(await runCheck(browser, state, check, width, scheme)));
    if (flows) {
      for (const [name, flow] of Object.entries(FLOWS)) {
        if (ONLY_FLOWS && !ONLY_FLOWS.includes(name)) continue;
        // Next restarts `next dev` when its heap passes 80 % of the limit (it grows by about 350 MB per full run). Between two
        // flows that is no defect: wait for the server, and warm it up again since every route is cold after the restart.
        if (!(await serverUp())) {
          console.log(`dev server not answering before flow ${name}: waiting for it`);
          await waitForServer();
          await warmUp(browser, state);
        }
        const { lines, skipped } = await runFlow(browser, state, name, flow);
        failures.push(...lines);
        count[skipped ? 'skipped' : 'ran']++;
      }
      failures.push(...(await sweep(browser, state, true)));
    }
  } catch (err) {
    failures.push(`FAIL setup: ${String(err.message ?? err).split('\n')[0]}`);
  } finally {
    await browser?.close();
  }
  for (const line of failures) console.log(line);
  const ran = `${checks.length} checks x ${WIDTHS.length * SCHEMES.length} views${flows ? `, ${count.ran} flows run, ${count.skipped} skipped` : ''}`;
  console.log(failures.length ? `${failures.length} failed (${ran})` : `ok (${ran})`);
  process.exit(failures.length ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
