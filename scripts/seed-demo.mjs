// Sobek, Agentic CRM. Copyright (c) 2026 Mohamed Talaat. All rights reserved.
// Sobek License (see LICENSE): free for one individual; business use needs a paid license (hello@moetalaat.com).
// Do not copy, port, rebrand or re-create this software or its parts, by hand or with AI tools.
// Fills an empty CRM with made-up demo records (reserved .test / example.com domains, no real businesses or people),
// for a first look or a sales demo. Needs the app running.
//   pnpm seed:demo
import { tool } from "../intel/env.mjs";

const existing = await tool("crm_find", { module: "leads", limit: 1 });
if ((existing.total ?? existing.records?.length ?? 0) > 0 && !process.argv.includes("--force")) {
	console.log("The CRM already has leads. Run with --force to add the demo records anyway.");
	process.exit(0);
}

const save = async (args) => (await tool("crm_save", args)).created?.id;

const leads = [
	{ firstName: "Dana", lastName: "Whitfield", title: "Owner", company: "Northside Plumbing", industry: "Plumbers", city: "Manchester", country: "UK", status: "Pending offering", rating: "Warm", tags: "Slow site, Reviews", googleRating: 4.3, googleReviews: 38, website: "https://northside-plumbing.example.com", email: "dana@northside-plumbing.example.com", linkedinActivity: "Occasional", bestChannel: "Email", source: "Google Maps" },
	{ firstName: "Marco", lastName: "Ellery", title: "Managing Director", company: "Ellery Heating", industry: "Plumbers", city: "Leeds", country: "UK", status: "Ready to pitch", rating: "Hot", tags: "Local SEO, Google profile", googleRating: 4.8, googleReviews: 112, website: "https://ellery-heating.example.com", linkedinActivity: "Active", bestChannel: "LinkedIn", source: "Google Maps" },
	{ firstName: "Priya", lastName: "Natarajan", title: "Founder", company: "Brightline Electrical", industry: "Electricians", city: "Austin", country: "USA", status: "New", rating: "Cold", googleRating: 4.1, googleReviews: 17, website: "https://brightline.test", source: "Google Search" },
	{ firstName: "Owen", lastName: "Hale", title: "Owner", company: "Hale & Sons Roofing", industry: "Roofers", city: "Toronto", country: "Canada", status: "Contacted", rating: "Warm", tags: "Site redesign, Enquiry form", googleRating: 3.9, googleReviews: 54, website: "https://halesons.test", instagramActivity: "Barely", bestChannel: "Phone", source: "Google Maps" },
	{ firstName: "Lena", lastName: "Brooks", title: "Director", company: "Brooks Landscaping", industry: "Landscapers", city: "Bristol", country: "UK", status: "Replied", rating: "Hot", tags: "Content", googleRating: 4.9, googleReviews: 203, website: "https://brooks-landscaping.example.com", linkedinActivity: "Active", bestChannel: "LinkedIn", source: "LinkedIn" },
	{ firstName: "Tomás", lastName: "Reyes", title: "Owner", company: "Reyes Auto Detailing", industry: "Car detailing", city: "Phoenix", country: "USA", status: "New", rating: "Warm", tags: "No booking", googleRating: 4.6, googleReviews: 91, website: "https://reyes-detailing.test", instagramActivity: "Active", bestChannel: "Instagram DM", source: "Google Maps" },
	{ firstName: "Hannah", lastName: "Cole", title: "Owner", company: "Cole & Co Bakery", industry: "Bakeries", city: "Edinburgh", country: "UK", status: "Pending offering", rating: "Warm", tags: "Slow site, Menu PDF", googleRating: 4.7, googleReviews: 164, website: "https://colebakery.example.com", instagramActivity: "Active", bestChannel: "Instagram DM", source: "Google Maps" },
	{ firstName: "Daniel", lastName: "Okafor", title: "Managing Partner", company: "Okafor Legal", industry: "Law firms", city: "Houston", country: "USA", status: "Contacted", rating: "Warm", tags: "Google profile", googleRating: 4.2, googleReviews: 29, website: "https://okaforlegal.test", linkedinActivity: "Active", bestChannel: "LinkedIn", source: "LinkedIn" },
	{ firstName: "Sofia", lastName: "Marchetti", title: "Founder", company: "Marchetti Interiors", industry: "Interior design", city: "Vancouver", country: "Canada", status: "Ready to pitch", rating: "Hot", tags: "Portfolio, Content", googleRating: 5.0, googleReviews: 48, website: "https://marchetti-interiors.example.com", linkedinActivity: "Occasional", instagramActivity: "Active", bestChannel: "Instagram DM", source: "Google Search" },
	{ firstName: "James", lastName: "Whitlock", title: "Owner", company: "Whitlock Joinery", industry: "Carpenters", city: "York", country: "UK", status: "New", rating: "Cold", tags: "No website", googleRating: 4.4, googleReviews: 22, source: "Google Maps" },
	{ firstName: "Aisha", lastName: "Rahman", title: "Director", company: "Brightway Cleaning", industry: "Cleaning", city: "Birmingham", country: "UK", status: "Replied", rating: "Hot", tags: "Enquiry form, Reviews", googleRating: 4.5, googleReviews: 137, website: "https://brightway-cleaning.example.com", linkedinActivity: "Active", bestChannel: "Email", source: "Google Maps" },
	{ firstName: "Ben", lastName: "Carter", title: "Owner", company: "Carter Fitness Studio", industry: "Gyms", city: "Denver", country: "USA", status: "Qualified", rating: "Hot", tags: "Booking, Local SEO", googleRating: 4.8, googleReviews: 256, website: "https://carterfitness.test", instagramActivity: "Active", bestChannel: "Instagram DM", source: "Google Maps" },
	{ firstName: "Grace", lastName: "Lindqvist", title: "Co-founder", company: "Fjord Coffee Roasters", industry: "Cafes", city: "Seattle", country: "USA", status: "Contacted", rating: "Warm", tags: "Online shop", googleRating: 4.9, googleReviews: 311, website: "https://fjordcoffee.example.com", instagramActivity: "Active", bestChannel: "Email", source: "Google Search" },
	{ firstName: "Raj", lastName: "Mehta", title: "Owner", company: "Mehta Electrical", industry: "Electricians", city: "Leicester", country: "UK", status: "Pending offering", rating: "Warm", tags: "Slow site", googleRating: 4.3, googleReviews: 64, website: "https://mehta-electrical.example.com", linkedinActivity: "Barely", bestChannel: "Phone", source: "Google Maps" },
];
const ids = [];
// Ready to pitch needs an offering first, so those leads start as Pending offering.
for (const f of leads) ids.push(await save({ module: "leads", fields: { ...f, status: f.status === "Ready to pitch" ? "Pending offering" : f.status } }));

await tool("crm_save", { id: ids[0], findings: [{ text: "Home page takes about 6 s to load on a phone; the hero image is 3 MB.", source: "https://northside-plumbing.example.com" }, { text: "Only 2 of the last 20 reviews have an owner reply.", source: "https://maps.example.com" }] });
await tool("crm_save", { id: ids[1], fields: { offer: "A local SEO clean-up: fix the Google profile categories and add service-area pages.", offerDetails: "Two weeks, fixed price. Before and after map-pack positions in a short report." }, offerLinks: [{ url: "https://demo.example.com/ellery", name: "Preview site" }] });
await tool("crm_save", { id: ids[1], fields: { status: "Ready to pitch" } });

const account = await save({ module: "accounts", fields: { name: "Brooks Landscaping", industry: "Landscapers", type: "Prospect", city: "Bristol", country: "UK", website: "https://brooks-landscaping.example.com" } });
await save({ module: "deals", fields: { name: "Brooks site refresh", account, stage: "Proposal sent", amount: 2400, closingDate: new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10) } });
await save({ module: "offerings", fields: { title: "Ellery Heating preview site", type: "Website", status: "Ready", related: ids[1], industry: "Plumbers", link: "https://demo.example.com/ellery" } });
await save({ module: "messages", fields: { subject: "Your Google profile in Leeds", related: ids[1], channel: "LinkedIn", status: "Draft", body: "Hi Marco, I searched for a boiler repair in Leeds and Ellery Heating came up fourth, behind two firms with fewer reviews. I put together a short preview of what fixing that could look like. Worth a look?" } });
await save({ module: "tasks", fields: { subject: "Follow up with Owen", due: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10), status: "Not started", priority: "Normal", related: ids[3] } });
// The rest of the demo: more research, offerings, deals, drafts and tasks across the leads above.
await tool("crm_save", { id: ids[6], findings: [{ text: "The menu is a 9 MB PDF; on a phone it takes 11 s to open.", source: "https://colebakery.example.com" }, { text: "No way to order a celebration cake online; three reviews ask for one.", source: "https://maps.example.com" }] });
await tool("crm_save", { id: ids[13], findings: [{ text: "Mobile speed score 31; the contact page has no tap-to-call number.", source: "https://mehta-electrical.example.com" }] });
await tool("crm_save", { id: ids[8], fields: { offer: "A portfolio site with project pages and an enquiry form that asks for budget and room.", offerDetails: "Ten days. Built from her Instagram projects." }, offerLinks: [{ url: "https://demo.example.com/marchetti", name: "Preview site" }] });
await tool("crm_save", { id: ids[8], fields: { status: "Ready to pitch" } });
await save({ module: "offerings", fields: { title: "Marchetti Interiors portfolio preview", type: "Website", status: "Sent", related: ids[8], industry: "Interior design", link: "https://demo.example.com/marchetti" } });
await save({ module: "offerings", fields: { title: "Brightway Cleaning booking audit", type: "SEO audit", status: "Replied", related: ids[10], industry: "Cleaning", link: "https://demo.example.com/brightway-audit" } });
const carter = await save({ module: "accounts", fields: { name: "Carter Fitness Studio", industry: "Gyms", type: "Prospect", city: "Denver", country: "USA", website: "https://carterfitness.test" } });
await save({ module: "deals", fields: { name: "Carter class booking site", account: carter, stage: "Negotiation", amount: 3800, closingDate: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10) } });
const brightway = await save({ module: "accounts", fields: { name: "Brightway Cleaning", industry: "Cleaning", type: "Prospect", city: "Birmingham", country: "UK", website: "https://brightway-cleaning.example.com" } });
await save({ module: "deals", fields: { name: "Brightway quote form", account: brightway, stage: "Needs analysis", amount: 1200, closingDate: new Date(Date.now() + 21 * 864e5).toISOString().slice(0, 10) } });
await save({ module: "messages", fields: { subject: "Your portfolio, as a site", related: ids[8], channel: "Instagram DM", status: "Draft", body: "Hi Sofia, your Instagram projects are lovely, but marchetti-interiors.example.com still shows one photo and a phone number. I turned six of your projects into a quick preview site with an enquiry form. Want the link?" } });
await save({ module: "messages", fields: { subject: "Cake orders from your site", related: ids[6], channel: "Email", status: "Draft", body: "Hi Hannah, three of your recent reviews ask how to order a celebration cake, and the menu PDF takes a while to open on a phone. A simple order page could catch those. Happy to show you a quick example." } });
await save({ module: "tasks", fields: { subject: "Send Brightway the quote form preview", due: new Date(Date.now() + 864e5).toISOString().slice(0, 10), status: "In progress", priority: "High", related: ids[10] } });
await save({ module: "tasks", fields: { subject: "Check Grace opened the email", due: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10), status: "Not started", priority: "Normal", related: ids[12] } });
const day = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 11);
await save({ module: "meetings", fields: { title: "Walkthrough with Ben", from: `${day}15:00`, to: `${day}15:30`, related: ids[11], location: "Video call" } });
await save({ module: "calls", fields: { subject: "Intro call with Lena", callType: "Outbound", status: "Completed", start: new Date(Date.now() - 864e5).toISOString().slice(0, 16), duration: 15, related: ids[4], result: "Interested, wants a quote for the site." } });
console.log(`Added ${ids.length} leads, with accounts, deals, offerings, drafted messages, tasks, a meeting and a call.`);
