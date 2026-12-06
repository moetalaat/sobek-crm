# Prospecting playbook

How leads are found, checked, researched and pitched in this CRM. The assistant follows it through the tools; a person can follow it in the screens.

## 0. What you need

- The CRM tools (this app's MCP connector, or the built-in assistant).
- A browser you can drive, for steps 2 to 4: reading the lead's site like a customer, LinkedIn and social activity, reviews and rivals. In a desktop or web chat app that is a browser extension or browser connector; in a coding agent, a browser MCP. The built-in assistant has web search and page fetching but can't sign in to LinkedIn or click through a site.
- Without a browser, do steps 1 and 5 to 7 only, and tell the owner which checks are still open. Never describe a page, profile or review you haven't opened.
- The browser worker (`pnpm intel`), which runs Maps searches, Google positions and LinkedIn people searches in Chrome through the scraping proxy.

## 1. Find

- Search Google Maps for a niche in a place: Find businesses in the app, or `intel_search` over MCP. The browser worker runs the search in a real Chrome through the scraping proxy.
- For many niches at once, list them in `intel/niches.json` and run `node intel/niches.mjs` (Outscraper, no browser). It adds leads and quick site findings, and writes niche stats to `data/niche-stats.json` so you can compare niches before picking one.
- Mid-level businesses make the best leads: real reviews, a working site, not a chain and not already dominating their area.
- Skip the niches the profile lists under "never".
- Always `crm_find` before adding a lead, to avoid duplicates.

## 2. Find the decision maker

- The contact on every lead is the company's top person: owner, founder, CEO, president or managing director. Never a manager or staff member.
- `node intel/contacts.mjs <lead ids>` pulls names, titles, emails and LinkedIn profiles from Outscraper. `intel_people` searches LinkedIn through Google. Treat both as hints: records can be wrong or years out of date.
- Confirm the person before saving them: their LinkedIn must show this company, or the company's own site or a company register must name them in that role. Record the evidence in a note. If you can't confirm, leave the person blank rather than guess.
- Never store a LinkedIn search link as a profile.

## 3. Check where they really are

- For LinkedIn, Instagram, Facebook and TikTok, look at recent activity, not just whether a profile exists. Fill the lead's Social Activity fields (activity per platform, best channel, checked date) and put the last post date in Social Notes.
- If a platform hides dates, leave that level blank and say why in the notes.
- Prefer leads whose decision maker is active on the channel you use.
- Only read. Never like, follow, message or connect from a research session.

## 4. Research like a customer

Audit numbers never make a pitch on their own. Before writing anything:

1. Use the lead's site the way their customer would. Click every menu item and main button and follow the path to a sale or an enquiry. Note where it leaves their own address, and anything broken.
2. Name every outside tool they rely on (listings, booking, chat, quotes). Look up who makes it, what it costs and its limits.
3. Open the top rivals' sites and see how they handle the same step. `intel_analyze` gives Maps rank, reviews, a site audit and Google positions against the local rivals.
4. Read their reviews for real complaints the offer could answer.
5. Turn it into one edge: what it costs them, who does it better, what your offer changes. Then test it: can they fix it cheaply themselves, and does your preview really deliver it? Say only what is true.
6. Save each point as a finding on the lead, with its source link. Tag the lead's weak points in Tags, reusing existing tag names.

## 5. Make the offering

- Log everything made for a lead (a site, a report, an audit, a chatbot) as an Offerings record linked to the lead, with its type, status and link.
- A lead can only move to Ready to pitch once it has an offering. Before that it stays New or Pending offering.
- Client reports: `/api/intel/report/<id>` in the app, or `node intel/report-pdf.mjs <ids>` to save an A4 PDF onto the lead's offering. Plain business-report look: black and white, a contents page, tables. No PDF in a first message; it goes after they reply.

## 6. Draft the message

- Follow the pitch rules and the profile (`crm_guide`).
- Every message is saved as a Messages record with status Draft, linked to the lead. The owner reviews and sends it. Nobody marks a message Sent except the owner.

## 7. Follow up

- When the owner sends a message, they set it to Sent with the date. Replies move the lead to Replied and the offering to Replied, Approved or Rejected.
- Offerings shows answer and approval rates by type and niche: use it to decide what to make next.
- `crm_activity` shows who changed what; start each session there to pick up where the last one stopped.
