<p align="center"><img src="docs/screenshots/cover.png" alt="Sobek, Agentic CRM: find, research and pitch local businesses" width="880"></p>

# Sobek

**Agentic CRM.** A self-hosted CRM for finding local businesses, researching them against their rivals and drafting outreach that you review and send.

**Free for individuals. Businesses need a Commercial License** (USD 997, one-time, per organization: hello@moetalaat.com). Sobek is source-available, see [License](#license).

## A look around

**Pipeline.** Every lead from found to replied, with its weak spots as tags, its rating and whether a pitch is ready.

<img src="docs/screenshots/pipeline-light.png" alt="Pipeline board with leads grouped by status" width="880">

**Research.** Findings per lead, each with the page it came from, then an offering and a drafted message.

<img src="docs/screenshots/lead-light.png" alt="A lead record with two research findings and their sources" width="880">

**Offerings.** Every site, audit or report made for a lead, with answer and approval rates by type and niche.

<img src="docs/screenshots/offerings-light.png" alt="Offerings list with status and type" width="880">

**Connect your assistant.** Setup steps for each app that speaks MCP, or use the built-in chat on every page.

<img src="docs/screenshots/connect-light.png" alt="Settings, Connect: setup per app" width="880">

**Phone and dark mode.** The same app on a phone, and in light or dark.

<p>
<img src="docs/screenshots/phone-home.png" alt="Home on a phone" width="250">
<img src="docs/screenshots/phone-lead.png" alt="A lead on a phone" width="250">
<img src="docs/screenshots/phone-pipeline.png" alt="Pipeline on a phone" width="250">
</p>

<img src="docs/screenshots/home-dark.png" alt="Home in dark mode" width="880">

## Features

- Leads, Contacts, Accounts, Deals, Tasks, Meetings, Calls, Offerings and Messages, with list, board and record views.
- Pipeline board for leads, with a drawer per lead: channels, findings, offering and drafted messages.
- Find businesses on Google Maps for any niche in any city and add them as leads.
- Per-lead analysis against the local rivals: Maps rank, reviews, a site audit and Google positions, plus a client report.
- Decision makers with LinkedIn profiles, from Outscraper or a LinkedIn search.
- Offerings: every site, report or audit made for a lead, with answer and approval rates by type and niche.
- WhatsApp: link a number, then send a drafted message from its page with photos, videos and documents from the lead or a shared library. Delivery and read receipts show on the message, and replies come back as notes on the lead.
- An MCP endpoint, so an MCP client can do the research and draft messages for you to review: sign-in (OAuth) for hosted apps, a token URL for apps on your computer.
- A built-in assistant with exactly the same tools and instructions, for trying it without another app: a chat sheet on every page, opened from the header's Chat button (it knows which record you have open) and a full Assistant page. Eight providers are supported; their keys are listed in `.env.example`.
- Settings: your sender profile, the prospecting playbook and the pitch rules (all editable), setup steps per app, connected apps, assistant provider and model.

## Requirements

- Node.js 22.5 or newer (uses the built-in `node:sqlite`) and pnpm.
- Google Chrome and a scraping proxy, for the browser worker.
- Metronic 9.5 from Keenthemes (its React download), for the screens. Its files aren't in this repository; see Setup.
- Optional: an Outscraper API key, a Google PageSpeed Insights API key.

## Setup

```sh
pnpm install
pnpm metronic /path/to/metronic   # Metronic's files from your own download (below)
cp .env.example .env      # then fill in APP_PASSWORD, API_TOKEN and the brand settings
pnpm dev                  # http://127.0.0.1:3000
```

The screens are built on [Metronic](https://keenthemes.com/metronic) 9.5, which Keenthemes sells under its own license, so its files aren't in this repository. `pnpm metronic` copies the ones the CRM uses from your Metronic download (the folder that holds `metronic-tailwind-react-starter-kit`, `-demos` and `-concepts`) and applies Sobek's edits to the ones it changes. It stops if a file isn't Metronic 9.5's, and `pnpm dev` and `pnpm build` don't start until they are in place. Run it again when `scripts/metronic.json` changes.

Production:

```sh
pnpm build
pnpm start                # 127.0.0.1:3000; to reach it from other devices: pnpm exec next start -H 0.0.0.0 -p 3000
```

The app keeps everything in `data/` (SQLite database, uploaded files, the worker's browser profile). Back that folder up.

To look around with sample records first, start the app and run `pnpm seed:demo` (made-up businesses on reserved domains).

## Settings in `.env`

Set these, then rebuild. Changing the product name (white label) is for Commercial License holders only.

| Setting | What it changes |
|---|---|
| `NEXT_PUBLIC_BRAND_NAME` | Product name on the sign-in page, top bar and browser tab |
| `NEXT_PUBLIC_OWNER_NAME` | How the activity feed names changes made in the screens |
| `NEXT_PUBLIC_AGENT_NAME` | How it names changes made through MCP |
| `NEXT_PUBLIC_CURRENCY` | Currency for deal amounts (ISO code) |
| `REPORT_BRAND` | Name printed on client reports |

Colours are the tokens at the top of `src/styles/globals.css`.

## Browser worker

Google Maps searches, Google positions and LinkedIn people searches run in a real Chrome, always through a scraping proxy (`SCRAPER_PROXY`); the worker doesn't start without one.

On a server it can run unattended (`WORKER_MODE=server`): a Google block or a dead proxy IP waits for the proxy's next IP instead of a person.

On a computer, with a proxy that accepts that computer:

```sh
SCRAPER_PROXY=http://host:port pnpm intel
```

It picks up queued jobs from the app, pauses if Google shows a captcha so you can solve it in the window, and stops after 10 idle minutes. Set `APP_URL` if the app runs on another machine, and `CHROME_PATH` if Chrome isn't in the usual place.

## Outscraper scripts

```sh
node intel/niches.mjs                 # bulk leads per niche, from intel/niches.json (copy niches.example.json)
DRY=1 node intel/niches.mjs "Plumbers"  # preview without saving
node intel/contacts.mjs 12 13 14      # decision makers, emails and LinkedIn for these lead ids
```

## Connecting an MCP client

Settings, Connect in the app shows the exact addresses and steps for each kind of app.

- Apps on your computer: `http://127.0.0.1:3000/api/mcp/<API_TOKEN>` as a Streamable HTTP server.
- Hosted apps: they need a public HTTPS address. Run a tunnel (`cloudflared tunnel --url http://127.0.0.1:3000`, or a named tunnel on your own domain), set `PUBLIC_URL` in `.env` to that address, restart, and add `<PUBLIC_URL>/mcp` as a custom connector. The app asks for your password once to approve it; Settings lists connected apps and can disconnect them.
- Research steps need the client to have a browser it can drive (a browser extension or a browser MCP server). Without one the client still does CRM work and drafting.

Every client starts with the `crm_guide` tool, which hands it your profile, the playbook and the pitch rules as edited in Settings (defaults in `docs/`). Fill in Settings, Profile before drafting outreach.

## Built-in assistant

Set an API key for any provider in `.env` (see `.env.example`) and restart, then use the Chat button in the header or open Assistant. It uses the same tools and instructions as the MCP endpoint. Pick the provider and model in Settings, Assistant (or from the chat's model menu). Depending on the provider it can search the web or only read a page by its address. A chat stays on the provider it started with. Chats are stored in the database.

## WhatsApp

Link a WhatsApp number in Settings, Connect, with a QR code or a code typed on the phone. A WhatsApp message then has Send on WhatsApp on its page. The dialog:

- checks the number on WhatsApp;
- shows when the CRM last messaged it and whether it replied;
- picks up to five files: the lead's own, its offerings', or the library of files you send to many leads.

What happens after a send:

- The message becomes Sent, and its page shows Delivered, then Read.
- A reply from that number becomes a note on the lead, and the message and the lead move to Replied.
- Messages from anyone else are not stored.
- Only you send. The assistant drafts, and the CRM refuses to let it mark a message Sent.

It runs on [Evolution API](https://github.com/evolution-foundation/evolution-api) (Apache 2.0), which links the number the way WhatsApp Web does. Run Evolution API v2.3.x yourself and fill in the `EVOLUTION_*` and `WHATSAPP_*` settings in `.env`.

- Use a separate WhatsApp Business number. WhatsApp bans numbers that message many people who haven't saved them, and the link can read every chat on the number.
- Messages go one at a time, at least 20 seconds apart, up to `WHATSAPP_DAILY_LIMIT` a day (50 by default). A second message to a number the CRM already messaged asks first.
- Numbers are read with the lead's country: `(512) 436-0832` with "TX, USA" becomes +1 512 436 0832. Otherwise write them with + and the country code.

## Exposing the app

Through a tunnel the whole app is reachable, protected by `APP_PASSWORD`. Use a long password: sign-in and connector approval lock an address out for longer after every 5 wrong tries. The worker and scripts use `API_TOKEN`; keep both out of anything you share.

## Checks

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

`pnpm ui:check` (add `--flows` for the interactions) screenshots every page against the running dev server into `data/ui-check`; it drives the browser named by `UI_CHROME`, else `/opt/pw-browsers/chromium` when that exists, else the one Playwright installed.

## License

Sobek is source-available under the [Sobek License](LICENSE).

- **Individuals: free.** One person can use it for anything, including their own paid freelance work.
- **Businesses: paid.** Any use by or for a company, agency or team of two or more people needs a Commercial License: USD 997, one-time, per organization. Email hello@moetalaat.com.

Not sure which one you are? Ask at the same address.
