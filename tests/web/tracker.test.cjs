// Drives web/index.html in Chromium against the in-memory Supabase stand-in (mock-supabase.js).
// Every name below is made up. Never put real projects, people or transcripts in this repository.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const XLSX = require("xlsx"), JSZip = require("jszip");
const OUT = path.join(__dirname, "../out"); fs.mkdirSync(OUT, { recursive: true });
const WEB = path.join(__dirname, "../../web");
const MOCK = fs.readFileSync(__dirname + "/mock-supabase.js", "utf8");
const LIBS = { xlsx: fs.readFileSync(require.resolve("xlsx/dist/xlsx.full.min.js"), "utf8"), jszip: fs.readFileSync(require.resolve("jszip/dist/jszip.min.js"), "utf8"), jspdf: fs.readFileSync(path.join(__dirname, "../../node_modules/jspdf/dist/jspdf.umd.min.js"), "utf8"), autotable: fs.readFileSync(path.join(__dirname, "../../node_modules/jspdf-autotable/dist/jspdf.plugin.autotable.min.js"), "utf8") };
const BASE = "http://tracker.test/";
let pass = 0, fail = 0; const ok = (n, c, x) => { if (c) pass++; else { fail++; console.log("FAIL " + n + " " + JSON.stringify(x ?? "")); } };
const iso = d => d.toISOString().slice(0, 10), DAY = 86400000, now = Date.now();
const dd = n => iso(new Date(now + n * DAY));
const LAST = dd(-4), PREV = dd(-11);

const seed = [
  ["projects", "p1", { name: "Harbor Review", category: "Strategy", description: "Review of the internal operating model", status: "Active", deadline: dd(20), corpDev: "ZT / WL", stakeholders: "A. Example", update: "- Draft out\n- Next: review with A. Example", updateDate: LAST, createdAt: now - 60 * DAY }],
  ["projects", "p2", { name: "Cell Partnership", category: "Corporate Development", description: "Reinsurance cell partnership with a sample partner", status: "Pending", corpDev: "WL", update: "- TBU", updateDate: PREV, createdAt: now - 90 * DAY }],
  ["projects", "p3", { name: "Project Lantern", category: "Corporate Development", description: "Small sample MGA", status: "Active", stage: "NDA signed", corpDev: "WL / ZT", update: "- NDA signed", updateDate: dd(-40), createdAt: now - 90 * DAY, categorySource: "claude" }],
  ["projects", "p4", { name: "Town Hall Deck", category: "Stakeholder Relations", description: "Quarterly town hall slides", status: "Active", corpDev: "ZT", update: "- Finalising slides", updateDate: LAST, createdAt: now - 20 * DAY }],
  ["projects", "p5", { name: "Old Sample Deal", category: "Corporate Development", description: "Passed", status: "Dropped", closedAt: dd(-100), update: "- Killed" }],
  ["todos", "t1", { text: "Send draft to A. Example", owner: "ZT", projectId: "p1", due: dd(2), done: false, meetingId: "m" + LAST, meetingDate: LAST, createdAt: now - 4 * DAY }],
  ["todos", "t2", { text: "Chase partner for proposal", owner: "WL", projectId: "p2", due: dd(-1), done: false, meetingId: "m" + PREV, meetingDate: PREV, createdAt: now - 11 * DAY }],
  ["todos", "t3", { text: "Book room", owner: "ZT", projectId: "p4", due: dd(20), done: false, meetingDate: LAST, createdAt: now - 4 * DAY }],
  ["todos", "r1", { kind: "reminder", person: "B. Sample", text: "Schedule a meeting", owner: "WL", projectId: "p3", due: "", done: false, meetingId: "m" + PREV, meetingDate: PREV, createdAt: now - 11 * DAY }],
  ["todos", "k1", { kind: "development", text: "Casualty rates starting to soften", notes: "Two brokers said renewals came in lower.", topic: "Industry trends", meetingId: "m" + LAST, meetingDate: LAST, createdAt: now - 4 * DAY }],
  ["todos", "k2", { kind: "development", text: "Sample Re results", notes: "", topic: "Company news", meetingId: "m" + PREV, meetingDate: PREV, createdAt: now - 11 * DAY }],
  ["settings", "contacts", { list: [{ id: "c1", name: "Jane Example", email: "jane@ascot.test" }, { id: "c2", name: "Sam Sample", email: "sam@ascot.test" }] }],
  ["todos", "e1", { kind: "event", text: "Global town hall", type: "Town hall", date: dd(5), endDate: "", location: "London", notes: "", createdAt: now }],
  ["todos", "e2", { kind: "event", text: "Leadership offsite", type: "Offsite", date: dd(10), endDate: dd(12), createdAt: now }],
  ["todos", "e3", { kind: "event", text: "Thanksgiving", type: "Holiday", date: dd(60), createdAt: now }],
  ["todos", "rs1", { kind: "research", text: "Q3 Reinsurance Outlook", publisher: "Conning", date: dd(-3), url: "https://example.com/report", summary: "Rates softening into 2027.", keyPoints: "Casualty flat\nProperty up 5%", data: "Property +5%", notes: "", fileName: "", filePath: "", createdAt: now }],
  ["todos", "x1", { kind: "proposal", action: "project-update", projectId: "p1", update: "- Board signed off; moving to rollout", status: "", deadline: "", sourceRef: "From J. Smith - email", createdAt: now }],
  ["meetings", "m" + LAST, { date: LAST, title: "Weekly meeting", summary: "Covered the sample projects.", source: "transcript", snapshot: [{ id: "p1", name: "Harbor Review", category: "Strategy", status: "Active", update: "- Draft out", description: "Review of the internal operating model" }] }],
  ["meetings", "m" + PREV, { date: PREV, title: "Weekly meeting", source: "import", snapshot: [] }],
];


async function page(b, { vp = { width: 1280, height: 900 }, seedRows = seed, hash = "#week", onFn, userMeta } = {}) {
  const p = await b.newPage({ viewport: vp, acceptDownloads: true });
  p.errs = []; p.on("pageerror", e => p.errs.push(String(e)));
  await p.route("**/*", r => {
    const u = r.request().url();
    if (/supabase-js.*supabase\.js/.test(u)) return r.fulfill({ contentType: "application/javascript", body: MOCK });
    if (/xlsx.*\.js$/.test(u)) return r.fulfill({ contentType: "application/javascript", body: LIBS.xlsx });
    if (/jszip.*\.js$/.test(u)) return r.fulfill({ contentType: "application/javascript", body: LIBS.jszip });
    if (/autotable.*\.js$/.test(u)) return r.fulfill({ contentType: "application/javascript", body: LIBS.autotable });
    if (/jspdf.*\.js$/.test(u)) return r.fulfill({ contentType: "application/javascript", body: LIBS.jspdf });
    if (/config\.js/.test(u)) return r.fulfill({ contentType: "application/javascript", body: 'window.TRACKER_CONFIG={supabaseUrl:"https://a.supabase.co",supabaseAnonKey:"k"};' });
    if (/functions\/v1\/transcript/.test(u)) return onFn ? onFn(r) : r.fulfill({ status: 404, body: "{}" });
    if (u.startsWith(BASE)) return r.fulfill({ contentType: "text/html", body: fs.readFileSync(WEB + "/index.html", "utf8") });
    return r.fulfill({ status: 404, body: "" });
  });
  await p.addInitScript(s => { window.__seed = s; }, seedRows);
  if (userMeta) await p.addInitScript(m => { window.__userMeta = m; }, userMeta);
  await p.goto(BASE + hash); await p.waitForTimeout(400);
  return p;
}
const doc = (p, t, id) => p.evaluate(([t, id]) => window.__mock.doc(t, id), [t, id]);
const docs = (p, t) => p.evaluate(t => Object.values(window.__mock.store[t]).map(r => ({ id: r.id, ...r.doc })), t);

(async () => {
  const b = await chromium.launch();
  let p = await page(b);

  // ---- This week dashboard
  ok("title shows week of last meeting", /^Week of /.test(await p.textContent(".action-title")));
  const tiles = await p.$$eval(".tile b", x => x.map(e => e.textContent));
  ok("tiles: 3 active, 1 pending, 3 open to-dos, 2 updated", tiles.join(",") === "3,1,3,2", tiles);
  const heads = await p.$$eval("tr.cathead td", x => x.map(e => e.textContent.replace(/\s*\(\d+\)/, "").trim()));
  ok("all four categories, in order, even when empty", heads.join("|") === "Strategy|Corporate Development|Stakeholder Relations|Performance Benchmarking and Valuation", heads);
  ok("description shown on the dashboard", (await p.textContent('tr[data-id="p1"] td.desc')).includes("Review of the internal operating model"));
  ok("project deadline tag shown in the table", (await p.textContent('tr[data-id="p1"]')).includes("Due"));
  ok("dropped project not on the dashboard", !(await p.$('tr[data-id="p5"]')));
  ok("updated tag on p1", !!(await p.$('tr[data-id="p1"] .tag.upd')));
  ok("quiet tag on p3", !!(await p.$('tr[data-id="p3"] .tag.quiet')));
  ok("last updated shows the meeting date", (await p.textContent('tr[data-id="p1"] td.lastupd')).includes("4 days ago") && (await p.textContent('tr[data-id="p2"] td.lastupd')).includes("days ago"));
  ok("last updated flagged after three weeks", !!(await p.$('tr[data-id="p3"] td.lastupd .ago.late')) && (await p.textContent('tr[data-id="p3"] td.lastupd')).includes("5 weeks ago"));
  ok("pending pill", (await p.textContent('tr[data-id="p2"] .pill')).trim() === "Pending");
  ok("deal stage on external project", (await p.textContent('tr[data-id="p3"]')).includes("Deal stage: NDA signed"));
  const wk = await p.$$eval(".wkside .todo", x => x.map(e => e.dataset.id));
  ok("week to-dos: overdue first, later one left out", wk.join(",") === "t2,t1", wk);
  ok("carried-forward label", (await p.textContent('.todo[data-id="t2"]')).includes("Carried from"));
  ok("overdue marked", !!(await p.$('.todo[data-id="t2"] .due.over')));
  ok("no owner badge on the To-dos tab", (await p.textContent("#tagTodos")) === "");

  // reminders now open from a header button
  ok("reminders is a header button", (await p.$$('.headacts [data-act="reminders"]')).length === 1);
  ok("reminders not counted as to-dos", tiles[2] === "3" && !(await p.$('.wkside .todo[data-id="r1"]')));
  ok("corp dev and stakeholders columns removed", (await p.$$eval("thead th", x => x.map(e => e.textContent).join("|"))) === "Project|Status|Description|This week's update|Last updated");
  await p.click('.headacts [data-act="reminders"]'); await p.waitForSelector(".drawer .reminders");
  ok("reminder shows person and topic", (await p.textContent('.drawer .reminders .todo[data-id="r1"]')).includes("B. Sample: Schedule a meeting"));
  await p.fill("#nr_person", "D. Example"); await p.fill("#nr_text", "Ask about the renewal"); await p.press("#nr_text", "Enter"); await p.waitForTimeout(300);
  const rNew = (await docs(p, "todos")).find(t => t.person === "D. Example");
  ok("reminder added from the drawer", rNew && rNew.kind === "reminder" && rNew.text === "Ask about the renewal" && rNew.owner === "", rNew);
  await p.click(`.drawer .reminders .todo[data-id="${rNew.id}"] .tx`); await p.waitForSelector("#todoForm");
  ok("reminder opens with the person field", (await p.inputValue("#f_person")) === "D. Example");
  await p.fill("#f_person", "D. Example (Sample Co)"); await p.click('.drawer-f [data-act="save-todo"]'); await p.waitForTimeout(200);
  ok("reminder edited", (await doc(p, "todos", rNew.id)).person === "D. Example (Sample Co)");
  await p.click('.headacts [data-act="reminders"]'); await p.waitForSelector(".drawer .reminders");
  await p.click(`.drawer .reminders .todo[data-id="${rNew.id}"] input`); await p.waitForTimeout(800);
  ok("reminder ticked off leaves the list", (await doc(p, "todos", rNew.id)).done === true && !(await p.$(`.drawer .reminders > ul .todo[data-id="${rNew.id}"]`)));
  ok("undo offered after ticking", (await p.textContent("#toastRoot")).includes("Followed up with D. Example (Sample Co)") && !!(await p.$('#toastRoot [data-act="toast-undo"]')));
  await p.click('#toastRoot [data-act="toast-undo"]'); await p.waitForTimeout(300);
  ok("undo puts it back", (await doc(p, "todos", rNew.id)).done === false && !!(await p.$(`.drawer .reminders > ul .todo[data-id="${rNew.id}"]`)));
  await p.click(`.drawer .reminders .todo[data-id="${rNew.id}"] input`); await p.waitForTimeout(800);
  ok("done reminders kept under Show done", (await p.textContent(".remdone summary")).includes("Show done (1 this week"));
  await p.click(".remdone summary"); await p.click(`.remdone .todo[data-id="${rNew.id}"] input`); await p.waitForTimeout(400);
  ok("unticking from Show done reopens it", (await doc(p, "todos", rNew.id)).done === false);
  await p.click('.drawer-f [data-act="close"]'); await p.waitForTimeout(150);

  // calendar reminder for a contact
  await p.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
  await p.click('.headacts [data-act="reminders"]'); await p.waitForSelector(".drawer .reminders");
  await p.click('.drawer .reminders .todo[data-id="r1"] .tx'); await p.waitForSelector("#calBox");
  ok("calendar box lists contact names only", (await p.$$eval("#cal_to option", o => o.map(x => x.textContent).join("|"))) === "Jane Example|Sam Sample" && !(await p.textContent("#calBox")).includes("@"));
  await p.selectOption("#cal_to", "c2"); const t0 = Date.now(); await p.click('[data-act="cal-open"][data-h="48"]'); await p.waitForTimeout(300);
  const opened = await p.evaluate(() => window.__opened);
  const u = new URL(opened[0]); const sd = Date.parse(u.searchParams.get("startdt"));
  ok("opens an Outlook event with the contact invited", opened.length === 1 && u.host === "outlook.office.com" && u.searchParams.get("to") === "sam@ascot.test" && u.searchParams.get("rru") === "addevent", opened);
  ok("event 48 hours out, quarter-hour, 15 minutes long", sd - t0 >= 48 * 3600000 - 60000 && sd - t0 <= 48 * 3600000 + 16 * 60000 && new Date(sd).getMinutes() % 15 === 0 && Date.parse(u.searchParams.get("enddt")) - sd === 15 * 60000);
  ok("event has the reminder details", u.searchParams.get("subject") === "Reminder: follow up with B. Sample" && u.searchParams.get("body").includes("Project Name: Project Lantern\nFollow-up task: Follow up with B. Sample: Schedule a meeting"), u.searchParams.get("body"));
  let r1 = await doc(p, "todos", "r1");
  ok("reminder records who and when", r1.calTo === "c2" && r1.calName === "Sam Sample" && r1.calAt === sd, r1);
  ok("drawer shows it", (await p.textContent("#calBox")).includes("Calendar reminder for Sam Sample"));
  ok("drawer previews the invite wording", (await p.textContent("#calBox .invprev pre")) === "Project Name: Project Lantern\nFollow-up task: Follow up with B. Sample: Schedule a meeting", await p.textContent("#calBox .invprev pre"));
  const [ics] = await Promise.all([p.waitForEvent("download"), p.click('[data-act="cal-ics"][data-h="24"]')]);
  const icsText = fs.readFileSync(await ics.path(), "utf8").replace(/\r\n /g, "");   // unfold long lines
  ok("desktop Outlook file has the invitee and alarm", /ATTENDEE;CN=Sam Sample;.*mailto:sam@ascot.test/.test(icsText) && icsText.includes("SUMMARY:Reminder: follow up with B. Sample") && icsText.includes("TRIGGER:-PT15M"), icsText.slice(0, 400));
  await p.click('.drawer-h [data-act="close"]'); await p.waitForTimeout(150);
  await p.click('.headacts [data-act="reminders"]'); await p.waitForSelector(".drawer .reminders");
  ok("reminder shows the calendar reminder", (await p.textContent('.drawer .reminders .todo[data-id="r1"] .mailtag')).includes("Sam Sample"));
  await p.click('.drawer-f [data-act="close"]'); await p.waitForTimeout(150);
  // contacts in settings
  await p.click("#whoDot"); await p.click('#whoMenu [data-act="settings"]'); await p.waitForSelector("#f_contacts");
  ok("settings shows names with emails", (await p.inputValue("#f_contacts")) === "Jane Example (jane@ascot.test)\nSam Sample (sam@ascot.test)");
  await p.fill("#f_contacts", "Jane Example (jane@ascot.test)\nnot a contact line");
  await p.click('[data-act="save-settings"]'); await p.waitForTimeout(200);
  ok("bad contact line refused", (await p.textContent("#contactsErr")).includes("not a contact line") && (await doc(p, "settings", "contacts")).list.length === 2);
  await p.fill("#f_contacts", "Jane Example (jane@ascot.test)\nNew Person <new.person@ascot.test>");
  await p.click('[data-act="save-settings"]'); await p.waitForTimeout(300);
  const cl = (await doc(p, "settings", "contacts")).list;
  ok("contacts saved, keeping ids", cl.length === 2 && cl[0].id === "c1" && cl[1].name === "New Person" && cl[1].email === "new.person@ascot.test", cl);

  // tick a to-do
  await p.click('.todo[data-id="t1"] input[type=checkbox]'); await p.waitForTimeout(800);
  const t1 = await doc(p, "todos", "t1");
  ok("to-do ticked done", t1.done === true && !!t1.doneAt, t1);

  // ---- Projects tab: sort each section by last updated, toggle direction
  { const ps = await page(b, { hash: "#projects" });
    const order = () => ps.$$eval("tbody tr", rows => { let cat = ""; const out = []; for (const r of rows) { if (r.classList.contains("cathead")) cat = r.textContent.trim().split(" (")[0]; else if (r.dataset.id) out.push(cat + ":" + r.dataset.id); } return out; });
    ok("last-updated sort toggle present, newest first by default", !!(await ps.$('th [data-act="psort"]')) && (await ps.evaluate(() => S.psort)) === "desc");
    const desc = await order();
    ok("newest-first within a section", desc.indexOf("Corporate Development:p2") < desc.indexOf("Corporate Development:p3"), desc);
    await ps.click('[data-act="psort"]'); await ps.waitForTimeout(100);
    ok("clicking the arrow flips to oldest first", (await ps.evaluate(() => S.psort)) === "asc");
    const asc = await order();
    ok("oldest-first within a section after toggle", asc.indexOf("Corporate Development:p3") < asc.indexOf("Corporate Development:p2"), asc);
    ok("no page errors on projects sort", !ps.errs.length, ps.errs);
    await ps.close(); }

  // ---- Project editor
  await p.click('tr[data-id="p3"] .morebtn'); await p.waitForSelector("#projectForm");
  ok("stage field visible for corp dev", await p.isVisible("#stageWrap"));
  ok("quarter hidden for corp dev", !(await p.isVisible("#quarterWrap")));
  await p.selectOption("#f_category", "Strategy");
  ok("stage hides when category changes", !(await p.isVisible("#stageWrap")));
  ok("project editor has a deadline field", !!(await p.$("#f_deadline")));
  await p.fill("#f_deadline", dd(30));
  await p.click('.drawer-f [data-act="save-project"]'); await p.waitForTimeout(200);
  let p3 = await doc(p, "projects", "p3");
  ok("category correction recorded for a Claude category", p3.category === "Strategy" && p3.categoryCorrected === true && p3.categorySuggested === "Corporate Development" && p3.stage === "", p3);
  ok("project deadline saved", p3.deadline === dd(30), p3);

  await p.click('tr[data-id="p4"] .morebtn'); await p.waitForSelector("#projectForm");
  ok("project to-dos listed in drawer", (await p.$$("#projectForm .todo")).length === 1);
  await p.fill("#pt_text", "Print handouts"); await p.click('[data-act="add-ptodo"]'); await p.waitForTimeout(200);
  ok("to-do added from project drawer", (await docs(p, "todos")).some(t => t.text === "Print handouts" && t.projectId === "p4" && t.owner === ""));
  await p.selectOption("#f_status", "Completed"); await p.click('.drawer-f [data-act="save-project"]'); await p.waitForTimeout(200);
  const p4 = await doc(p, "projects", "p4");
  ok("completed project gets a closed date", p4.status === "Completed" && !!p4.closedAt, p4);
  await p.goto(BASE + "#archive"); await p.waitForTimeout(300);
  ok("archive shows each project's category", (await p.textContent('tr[data-id="p5"]')).includes("Corp Dev"));
  await p.click('.fchip[data-act="acat"][data-v="Stakeholder Relations"]');
  ok("archive category filter", (await p.$$eval("tbody tr[data-id]", x => x.map(e => e.dataset.id).join(","))) === "p4");
  await p.click('.fchip[data-act="acat"][data-v="all"]');
  ok("archive lists completed and dropped", (await p.$$eval("tbody tr[data-id]", x => x.map(e => e.dataset.id).sort().join(","))) === "p4,p5");

  // conflict: someone else edits the same field while the drawer is open
  await p.goto(BASE + "#projects"); await p.waitForTimeout(300);
  await p.click('tr[data-id="p1"] .morebtn'); await p.waitForSelector("#projectForm");
  await p.evaluate(() => window.__mock.otherSave("projects", "p1", { update: "- Their text" }, { notify: false }));
  await p.fill("#f_update", "- My text"); await p.click('.drawer-f [data-act="save-project"]'); await p.waitForTimeout(200);
  ok("conflict panel shown", await p.isVisible(".conflict"));
  await p.click('[data-act="cf-pick"][data-c="mine"]'); await p.click('.conflict [data-act="save-project"]'); await p.waitForTimeout(200);
  ok("my value kept after choosing", (await doc(p, "projects", "p1")).update === "- My text");
  ok("manual edit stamps the editor's name", (await doc(p, "projects", "p1")).updatedByName === "Zoe Tester");
  ok("table shows last updated by", (await p.textContent('tr[data-id="p1"] td.lastupd')).includes("by Zoe Tester"));

  // filters
  await p.click('.fchip[data-act="pf"][data-v="Pending"]');
  ok("pending filter", (await p.$$eval("tbody tr[data-id]", x => x.map(e => e.dataset.id).join(","))) === "p2");
  await p.click('.fchip[data-act="pf"][data-v="open"]'); await p.click('.fchip[data-act="ppl"][data-v="ZT"]');
  ok("person filter", (await p.$$eval("tbody tr[data-id]", x => x.map(e => e.dataset.id).sort().join(","))) === "p1,p3");
  await p.fill("#q", "lantern"); await p.waitForTimeout(50);
  ok("search keeps focus", await p.evaluate(() => document.activeElement.id === "q"));
  await p.close();

  // ---- Meeting summary via Copilot (no data leaves the browser)
  { const pc = await page(b, {});
    await pc.evaluate(() => { window.__copied = null; window.__opened = []; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } }); window.open = (u) => { window.__opened.push(u); return null; }; });
    await pc.click('[data-act="import-tr"]'); await pc.waitForSelector("#trForm");
    await pc.click('[data-act="tr-copilot"]'); await pc.waitForTimeout(150);
    { const c = await pc.evaluate(() => window.__copied); ok("no transcript copies the recording prompt", !!c && c.includes("attach an audio or video recording") && c.includes("No transcript is pasted"), c && c.slice(0, 60)); }
    await pc.setInputFiles("#f_tfile", { name: "weekly.mp4", mimeType: "video/mp4", buffer: Buffer.from([0, 0, 0, 24]) }); await pc.waitForTimeout(200);
    ok("mp4 recording leaves the box blank and names the file", (await pc.inputValue("#f_ttext")) === "" && (await pc.textContent("#recInfo")).includes("weekly.mp4"), await pc.textContent("#recInfo"));
    const vtt = "WEBVTT\n\n1\n00:00:01.000 --> 00:00:04.000\n<v Will Lane>Kestrel teaser came in.</v>\n";
    await pc.setInputFiles("#f_tfile", { name: "meeting.vtt", mimeType: "text/vtt", buffer: Buffer.from(vtt) }); await pc.waitForTimeout(200);
    ok("vtt read into the box", (await pc.inputValue("#f_ttext")) === "Will Lane: Kestrel teaser came in.", await pc.inputValue("#f_ttext"));
    await pc.fill("#f_mdate", dd(0));
    await pc.evaluate(() => { window.__copied = null; window.__opened = []; });
    await pc.click('[data-act="tr-copilot"]'); await pc.waitForTimeout(200);
    const copied = await pc.evaluate(() => window.__copied), opened = await pc.evaluate(() => window.__opened);
    ok("opens Microsoft 365 Copilot", opened.length === 1 && /m365\.cloud\.microsoft/.test(opened[0]), opened);
    ok("prompt carries the sections, the project list and the transcript", !!copied && copied.includes("PROJECT UPDATES") && copied.includes("KEY DEVELOPMENTS") && copied.includes("Harbor Review") && copied.includes("Kestrel teaser came in"), copied && copied.slice(0, 60));
    await pc.click('[data-act="record-meeting"]'); await pc.waitForTimeout(300);
    const M = await docs(pc, "meetings");
    ok("record meeting saves a snapshot", M.some(m => m.id === "m" + dd(0) && (m.snapshot || []).length >= 1), M.map(m => m.id));
    await pc.close(); }

  // ---- Workbook import into an empty tracker, then export
  const wb = XLSX.utils.book_new();
  const cur = [["", "", "Project", "Description", "Stakeholders", "Corp Dev", "11/2/2026 Status"],
    ["", "Portfolio Growth Initiatives", "Alpha Plan", "- Internal plan", "A. Person", "WL / ZT", "- Drafting"],
    ["", "", "Beta Tracking", "- Tracker", "", "WL", "- TBU"],
    ["", "Strategy Refinement / Organic Growth Initiatives", "Gamma Cell", "- Cell deal", "", "", "- Awaiting proposal"],
    ["", "External Growth Initiatives/ M&A", "Delta MGA", "- Small MGA", "", "", "- NDA ongoing"],
    ["", "Quarterly Board Update", "", "", "", "", ""],
    ["", "Other Projects", "Town Hall", "- Global town hall", "", "", "- "]];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cur), "Current");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["", "Project", "Description", "Stakeholders", "Corp Dev", ""], ["", "Old One", "- Done deck", "", "JD", "- Completed"], ["", "Old Two", "- Target", "", "WL", "- Killed"]]), "Old Projects");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["", "", "Project", "Description", "Stakeholders", "Corp Dev", "10/27/2026 Status"], ["", "Portfolio Growth Initiatives", "Alpha Plan", "- Internal plan", "", "WL", "- Started"]]), "10.27.26");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  p = await page(b, { seedRows: [] });
  ok("empty tracker offers the workbook import", !!(await p.$('.empty [data-act="import-wb"]')));
  await p.click('.empty [data-act="import-wb"]'); await p.setInputFiles("#f_wbfile", { name: "list.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: buf }); await p.waitForTimeout(400);
  ok("preview counts", (await p.$$eval("#wbForm .tile b", x => x.map(e => e.textContent).join(","))) === "5,2,2", await p.$$eval("#wbForm .tile b", x => x.map(e => e.textContent)));
  await p.click('[data-act="wb-save"]'); await p.waitForTimeout(800);
  const IP = await docs(p, "projects"), IM = await docs(p, "meetings");
  const by = n => IP.find(x => x.name === n) || {};
  ok("categories carried down", by("Beta Tracking").category === "Strategy" && by("Delta MGA").category === "Corporate Development" && by("Town Hall").category === "");
  ok("statuses from the update text", by("Alpha Plan").status === "Active" && by("Beta Tracking").status === "Pending" && by("Gamma Cell").status === "Pending" && by("Town Hall").status === "Pending");
  ok("old projects archived", by("Old One").status === "Completed" && by("Old Two").status === "Dropped");
  ok("corp dev spacing normalised", by("Alpha Plan").corpDev === "WL / ZT");
  ok("imported projects stamped as the team", by("Alpha Plan").updatedByName === "Corp Dev Team");
  ok("weekly snapshots imported", IM.map(m => m.date).sort().join(",") === "2026-10-27,2026-11-02", IM.map(m => m.date));
  ok("snapshot linked to project ids", IM.find(m => m.date === "2026-10-27").snapshot[0].id === by("Alpha Plan").id);
  await p.waitForTimeout(200);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click('.headacts [data-act="export-xlsx"]')]);
  const fp = path.join(OUT, dl.suggestedFilename()); await dl.saveAs(fp);
  const back = XLSX.readFile(fp);
  ok("export file name", /^Corp_Dev_Project_List_As_of_11\.02\.26\.xlsx$/.test(dl.suggestedFilename()), dl.suggestedFilename());
  ok("export sheets", back.SheetNames.join(",") === "Current,To-dos,Old Projects,Reminders,Key developments,Calendar,Market research,11.02.26,10.27.26", back.SheetNames);
  const curBack = XLSX.utils.sheet_to_json(back.Sheets.Current, { header: 1, defval: "" });
  ok("export keeps an empty category heading", curBack.some(r => r[0] === "Performance Benchmarking and Valuation"));
  const [pdf] = await Promise.all([p.waitForEvent("download"), p.click('.headacts [data-act="export-pdf"]')]);
  const pdfPath = path.join(OUT, pdf.suggestedFilename()); await pdf.saveAs(pdfPath);
  ok("pdf export file name", /^Corp_Dev_Projects_\d{4}-\d{2}-\d{2}\.pdf$/.test(pdf.suggestedFilename()), pdf.suggestedFilename());
  { const head = fs.readFileSync(pdfPath).slice(0, 5).toString("latin1"); ok("pdf is a real pdf file", head === "%PDF-", head); }
  // re-import the export: same projects are skipped
  await p.click("#whoDot"); await p.click('#whoMenu [data-act="import-wb"]'); await p.setInputFiles("#f_wbfile", fp); await p.waitForTimeout(400);
  ok("re-import skips projects already there", (await p.textContent("#wbForm")).includes("already in the tracker"));
  await p.click('.drawer-h [data-act="close"]');
  await p.screenshot({ path: path.join(OUT, "week-imported.png"), fullPage: true });
  ok("no page errors", !p.errs.length, p.errs);
  await p.close();

  // ---- To-dos page and phone layout
  p = await page(b, { hash: "#todos" });
  ok("todos default open, reminders not listed", (await p.$$eval(".todo", x => x.length)) === 3);
  ok("no Mine filter, owner filters or owner box", !(await p.$('.fchip[data-act="tf"][data-v="mine"]')) && !(await p.$('.fchip[data-act="tpl"]')) && !(await p.$("#nt_owner")));
  await p.fill("#nt_text", "New sample task"); await p.press("#nt_text", "Enter"); await p.waitForTimeout(200);
  ok("add to-do from the to-dos page", (await docs(p, "todos")).some(t => t.text === "New sample task" && t.owner === ""));
  await p.click('.fchip[data-act="tf"][data-v="open"]'); await p.click('.todo[data-id="t2"] .tx'); await p.waitForSelector("#todoForm");
  await p.selectOption("#f_type", "Meeting"); await p.fill("#f_time", "14:30"); await p.fill("#f_with", "Will Lane"); await p.click('.drawer-f [data-act="save-todo"]'); await p.waitForTimeout(200);
  { const d = await doc(p, "todos", "t2"); ok("to-do type, time and with saved", d.type === "Meeting" && d.time === "14:30" && d.with === "Will Lane"); }
  await p.click('.fchip[data-act="ttype"][data-v="Meeting"]'); await p.waitForTimeout(150);
  ok("type filter shows only meetings", (await p.$$eval(".todo .ttag", x => x.map(e => e.textContent.trim().toLowerCase()))).every(v => v === "meeting"));
  await p.click('.fchip[data-act="ttype"][data-v="all"]'); await p.waitForTimeout(150);
  await p.goto(BASE + "#meetings"); await p.waitForTimeout(200);
  await p.click(".mlist li.click"); await p.waitForSelector(".drawer.wide");
  ok("meeting drawer shows snapshot", (await p.textContent(".drawer")).includes("Harbor Review"));
  ok("meeting drawer lists its key developments", (await p.textContent(".drawer")).includes("Casualty rates starting to soften"));
  await p.click('.drawer-h [data-act="close"]');
  // key developments tab
  await p.goto(BASE + "#developments"); await p.waitForTimeout(300);
  ok("developments tab grouped by meeting, newest first", (await p.$$eval(".dev", x => x.map(e => e.dataset.id).join(","))) === "k1,k2");
  ok("this week's group labelled", (await p.textContent("section h3.sec")).startsWith("This week: meeting on"));
  ok("developments not counted as to-dos", !(await p.$('.todo[data-id="k1"]')));
  await p.click('.fchip[data-act="dtopic"][data-v="Company news"]');
  ok("topic filter", (await p.$$eval(".dev", x => x.map(e => e.dataset.id).join(","))) === "k2");
  await p.click('.fchip[data-act="dtopic"][data-v="all"]');
  await p.fill("#nd_text", "New regulation on sample captives"); await p.selectOption("#nd_topic", "Regulation"); await p.fill("#nd_notes", "Comment period closes soon.");
  await p.click('#addDevForm button'); await p.waitForTimeout(200);
  const kNew = (await docs(p, "todos")).find(t => t.text === "New regulation on sample captives");
  ok("key development added by hand", kNew && kNew.kind === "development" && kNew.topic === "Regulation" && kNew.notes === "Comment period closes soon.", kNew);
  await p.click('.dev[data-id="k2"]'); await p.waitForSelector("#f_topic");
  await p.fill("#f_text", "Sample Re results beat"); await p.click('.drawer-f [data-act="save-todo"]'); await p.waitForTimeout(200);
  ok("key development edited", (await doc(p, "todos", "k2")).text === "Sample Re results beat");
  await p.fill("#dq", "regulation"); await p.waitForTimeout(50);
  ok("search", (await p.$$(".dev")).length === 1 && await p.evaluate(() => document.activeElement.id === "dq"));
  // market research
  { const pr = await page(b, {});
    await pr.goto(BASE + "#research"); await pr.waitForTimeout(300);
    ok("research card shows publisher and title", (await pr.textContent(".dev")).includes("Conning") && (await pr.textContent(".dev")).includes("Q3 Reinsurance Outlook"));
    ok("research not counted as a to-do", !(await pr.$('.todo[data-id="rs1"]')));
    await pr.evaluate(() => { window.__copied = null; window.__opened = []; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } }); window.open = (u) => { window.__opened.push(u); return null; }; });
    await pr.click('[data-act="new-research"]'); await pr.waitForSelector("#todoForm");
    await pr.fill("#f_text", "AM Best Market Segment"); await pr.fill("#f_publisher", "AM Best");
    await pr.setInputFiles("#f_rfile", { name: "ambest.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 sample") }); await pr.waitForTimeout(250);
    ok("file attached shows download/remove", !!(await pr.$('[data-act="research-download"]')) && (await pr.inputValue("#f_filePath")).length > 0);
    await pr.click('[data-act="research-copilot"]'); await pr.waitForTimeout(150);
    { const c = await pr.evaluate(() => window.__copied), o = await pr.evaluate(() => window.__opened);
      ok("research copies a summarise prompt and opens Copilot", !!c && c.includes("SUMMARY") && c.includes("AM Best") && o.length === 1 && /m365\.cloud\.microsoft/.test(o[0]), c && c.slice(0, 40)); }
    await pr.click('.drawer-f [data-act="save-todo"]'); await pr.waitForTimeout(300);
    const added = (await docs(pr, "todos")).find(r => r.text === "AM Best Market Segment");
    ok("research saved with kind, file ref and upload date", !!added && added.kind === "research" && added.publisher === "AM Best" && !!added.filePath && added.fileName === "ambest.pdf" && /^\d{4}-\d{2}-\d{2}$/.test(added.fileAt || ""), added);
    { const MM = ["January","February","March","April","May","June","July","August","September","October","November","December"]; const now2 = new Date(); const thisMonth = MM[now2.getMonth()] + " " + now2.getFullYear();
      ok("uploaded file is auto-filed under its upload month", added.folder === thisMonth, { folder: added.folder, thisMonth }); }
    ok("file landed in storage", await pr.evaluate(p2 => !!(window.__mock.storage.research && window.__mock.storage.research[p2]), added.filePath));
    await pr.goto(BASE + "#research"); await pr.waitForTimeout(200);
    ok("both research items listed", (await pr.$$(".dev")).length === 2);
    { const card = await pr.$(`.dev[data-id="${added.id}"]`);
      ok("file card shows name, upload date and open/download", (await card.textContent()).includes("ambest.pdf") && (await card.textContent()).includes("uploaded") && !!(await card.$('[data-act="research-open"]')) && !!(await card.$('[data-act="research-download"]'))); }
    { await pr.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
      await pr.click(`.dev[data-id="${added.id}"] [data-act="research-open"]`); await pr.waitForTimeout(150);
      ok("open from the card opens a signed url without opening the drawer", (await pr.evaluate(() => window.__opened)).length === 1 && !(await pr.$("#todoForm"))); }
    await pr.click('.fchip[data-act="rpub"][data-v="Conning"]'); await pr.waitForTimeout(150);
    ok("publisher filter narrows", (await pr.$$(".dev")).length === 1 && (await pr.textContent(".dev")).includes("Conning"));
    await pr.click('.fchip[data-act="rpub"][data-v="all"]'); await pr.waitForTimeout(100);
    // folders
    await pr.click('[data-act="new-folder"]'); await pr.waitForSelector("#folderForm");
    await pr.fill("#f_foldername", "Reinsurance market"); await pr.click('[data-act="save-folder"]'); await pr.waitForTimeout(300);
    ok("new folder appears as a filter chip", !!(await pr.$('.fchip[data-act="rfolder"][data-v="Reinsurance market"]')));
    await pr.click('[data-act="new-research"]'); await pr.waitForSelector("#todoForm");
    await pr.fill("#f_text", "Casualty outlook"); await pr.fill("#f_publisher", "AM Best"); await pr.fill("#f_folder", "Competitor intel");
    await pr.click('.drawer-f [data-act="save-todo"]'); await pr.waitForTimeout(300);
    { const added = (await docs(pr, "todos")).find(r => r.text === "Casualty outlook"); ok("research saved into a typed new folder", !!added && added.folder === "Competitor intel"); }
    await pr.goto(BASE + "#research"); await pr.waitForTimeout(200);
    ok("typed folder also becomes a chip", !!(await pr.$('.fchip[data-act="rfolder"][data-v="Competitor intel"]')));
    await pr.click('.fchip[data-act="rfolder"][data-v="Competitor intel"]'); await pr.waitForTimeout(150);
    ok("folder filter narrows to that folder", (await pr.$$(".dev")).length === 1 && (await pr.textContent(".dev")).includes("Casualty outlook"));
    ok("no page errors on research", !pr.errs.length, pr.errs);
    await pr.close(); }

  // ---- Inbox: review queue of proposed changes
  { const pi = await page(b, { hash: "#inbox" });
    ok("inbox badge shows the pending count", (await pi.textContent("#tagInbox")) === "1");
    ok("inbox lists the proposal with its details", (await pi.textContent(".inbox-card")).includes("Harbor Review") && (await pi.textContent(".inbox-card")).includes("Board signed off"));
    await pi.click('.inbox-card [data-act="approve-proposal"]'); await pi.waitForTimeout(300);
    { const p1b = await doc(pi, "projects", "p1"); ok("approve applied the update to the project", p1b.update.includes("Board signed off") && p1b.updateDate === dd(0)); }
    ok("approved proposal cleared from the inbox", !(await doc(pi, "todos", "x1")));
    await pi.click('[data-act="new-proposal"]'); await pi.waitForSelector("#proposalForm");
    await pi.selectOption("#f_paction", "todo-new"); await pi.waitForTimeout(150);
    await pi.fill("#f_ptext", "Call the banker"); await pi.selectOption("#f_ptype", "Follow-up");
    await pi.click('[data-act="approve-proposal-form"]'); await pi.waitForTimeout(300);
    ok("approve & apply from the form creates the to-do", (await docs(pi, "todos")).some(t => t.text === "Call the banker" && t.type === "Follow-up" && !t.kind));
    await pi.click('[data-act="new-proposal"]'); await pi.waitForSelector("#proposalForm");
    await pi.selectOption("#f_pproj", "p2"); await pi.fill("#f_pupdate", "temp note"); await pi.click('[data-act="save-proposal"]'); await pi.waitForTimeout(300);
    const added = (await docs(pi, "todos")).find(t => t.kind === "proposal");
    ok("saved proposal appears in the inbox", !!added && added.projectId === "p2");
    await pi.click(`.inbox-card[data-id="${added.id}"] [data-act="reject-proposal"]`); await pi.waitForTimeout(300);
    ok("rejected proposal is gone", !(await doc(pi, "todos", added.id)));
    ok("no page errors in inbox", !pi.errs.length, pi.errs);
    await pi.close(); }
  // calendar
  await p.goto(BASE + "#week"); await p.waitForTimeout(300);
  ok("dashboard coming up: next 30 days only", (await p.textContent(".wkside")).includes("Global town hall") && (await p.textContent(".wkside")).includes("Leadership offsite") && !(await p.textContent(".wkside")).includes("Thanksgiving"));
  await p.goto(BASE + "#calendar"); await p.waitForTimeout(300);
  const monthOf = d => d.slice(0, 7), calCur = monthOf(dd(0));
  await p.evaluate(m => { S.calMonth = m; render(); }, monthOf(dd(5)));
  ok("town hall on its day", (await p.$$eval(".calgrid .ev", x => x.filter(e => e.dataset.id === "e1").length)) === 1);
  await p.evaluate(m => { S.calMonth = m; render(); }, monthOf(dd(11)));
  const offDays = await p.$$eval('.calgrid .ev[data-id="e2"]', x => x.length);
  ok("multi-day offsite spans its days", offDays >= 1 && offDays <= 3, offDays);
  await p.evaluate(m => { S.calMonth = m; render(); }, calCur);
  await p.click('[data-act="cal-month"][data-v="1"]');
  const next = await p.evaluate(() => S.calMonth);
  ok("next month", next > calCur, next);
  await p.click('[data-act="cal-month"][data-v="0"]');
  ok("weeks run Sunday to Saturday", (await p.$$eval(".calgrid .dow", x => x.map(e => e.textContent).join(","))) === "Sun,Mon,Tue,Wed,Thu,Fri,Sat" && (await p.evaluate(() => { const c = document.querySelectorAll(".calgrid .day"); return [c[0].getAttribute("aria-label").split(" ")[0], c[6].getAttribute("aria-label").split(" ")[0]].join(","); })) === "Sunday,Saturday");
  ok("today button", (await p.evaluate(() => S.calMonth)) === "" && !!(await p.$(".calgrid .day.today")));
  await p.fill("#ne_text", "Strategy day"); await p.selectOption("#ne_type", "Strategy day"); await p.fill("#ne_date", dd(40)); await p.fill("#ne_end", dd(39));
  await p.click("#addEvForm button"); await p.waitForTimeout(250);
  const ne = (await docs(p, "todos")).find(t => t.text === "Strategy day");
  ok("event added, bad end date dropped, calendar jumps to its month", ne && ne.kind === "event" && ne.type === "Strategy day" && ne.date === dd(40) && ne.endDate === "" && (await p.evaluate(() => S.calMonth)) === dd(40).slice(0, 7), ne);
  ok("agenda lists the month's events", (await p.textContent(".agenda")).includes("Strategy day"));
  await p.click(`.agenda li[data-id="${ne.id}"]`); await p.waitForSelector("#f_etype");
  await p.selectOption("#f_etype", "Holiday"); await p.fill("#f_location", "All offices"); await p.click('.drawer-f [data-act="save-todo"]'); await p.waitForTimeout(250);
  ok("event edited", (await doc(p, "todos", ne.id)).type === "Holiday" && (await doc(p, "todos", ne.id)).location === "All offices");
  await p.click(`.agenda li[data-id="${ne.id}"]`); await p.waitForSelector("#f_etype");
  const [evDl] = await Promise.all([p.waitForEvent("download"), p.click('[data-act="ev-ics"]')]);
  const evIcs = fs.readFileSync(await evDl.path(), "utf8");
  ok("event calendar file is an all-day event", evIcs.includes("DTSTART;VALUE=DATE:" + dd(40).replace(/-/g, "")) && evIcs.includes("SUMMARY:Strategy day") && evIcs.includes("LOCATION:All offices"));
  await p.click('.drawer-h [data-act="close"]');
  // project deadlines auto-surface on the calendar (click opens the project)
  await p.evaluate(m => { S.calMonth = m; render(); }, dd(20).slice(0, 7));
  ok("project deadline shows on the calendar grid", !!(await p.$('.calgrid .ev.dl[data-id="p1"]')));
  ok("deadline shows the project name", (await p.textContent('.calgrid .ev[data-id="p1"]')).includes("Harbor Review"));
  ok("deadlines filter chip present", !!(await p.$('.fchip[data-act="etype"][data-v="deadlines"]')));
  await p.click('.fchip[data-act="etype"][data-v="deadlines"]'); await p.waitForTimeout(100);
  ok("deadlines-only hides events, keeps the project deadline", !(await p.$(".calgrid .ev:not(.dl)")) && !!(await p.$('.calgrid .ev.dl[data-id="p1"]')));
  await p.click('.calgrid .ev.dl[data-id="p1"]'); await p.waitForSelector("#projectForm");
  ok("clicking a deadline opens the project", (await p.inputValue("#f_name")) === "Harbor Review");
  await p.click('.drawer-h [data-act="close"]');
  await p.click('.fchip[data-act="etype"][data-v="all"]'); await p.waitForTimeout(100);
  await p.evaluate(m => { S.calMonth = m; render(); }, dd(40).slice(0, 7));
  await p.click('.fchip[data-act="etype"][data-v="Holiday"]');
  { const ids = await p.$$eval(".agenda li", x => x.map(e => e.dataset.id));
    ok("type filter shows holidays only", ids.includes(ne.id) && ids.every(id => ["Holiday"].includes((seed.find(r => r[1] === id) || [,, { type: "Holiday" }])[2].type) || id === ne.id)); }
  ok("no page errors (2)", !p.errs.length, p.errs);
  await p.screenshot({ path: path.join(OUT, "meeting.png") });
  await p.close();

  for (const w of [320, 390]) {
    const m = await page(b, { vp: { width: w, height: 800 } });
    for (const v of ["week", "projects", "todos", "archive", "developments", "calendar", "meetings"]) {
      await m.goto(BASE + "#" + v); await m.waitForTimeout(250);
      const sw = await m.evaluate(() => document.documentElement.scrollWidth); ok(`no sideways scroll ${w} ${v}`, sw <= w, sw);
    }
    await m.goto(BASE + "#week"); await m.waitForTimeout(250);
    ok(`description visible on phone ${w}`, await m.isVisible('tr[data-id="p1"] .mob'));
    if (w === 390) await m.screenshot({ path: path.join(OUT, "week-phone.png"), fullPage: true });
    await m.close();
  }
  // inline editing on the project table
  { const pi = await page(b, { hash: "#projects" });
    await pi.click('tr[data-id="p1"] .cell-edit[data-field="name"]'); await pi.waitForSelector("#inlineInput");
    await pi.fill("#inlineInput", "Harbor Review 2"); await pi.press("#inlineInput", "Enter"); await pi.waitForTimeout(250);
    ok("inline rename saves", (await doc(pi, "projects", "p1")).name === "Harbor Review 2");
    await pi.click('tr[data-id="p3"] .cell-edit[data-field="status"]'); await pi.waitForSelector("select#inlineInput");
    await pi.selectOption("#inlineInput", "Dropped"); await pi.waitForTimeout(250);
    const p3d = await doc(pi, "projects", "p3");
    ok("inline status change sets a closed date", p3d.status === "Dropped" && !!p3d.closedAt, p3d);
    await pi.click('tr[data-id="p2"] .cell-edit[data-field="update"]'); await pi.waitForSelector("textarea#inlineInput");
    await pi.fill("#inlineInput", "- Chased the partner"); await pi.click("h2.action-title"); await pi.waitForTimeout(300);
    const p2u = await doc(pi, "projects", "p2");
    ok("inline update saves with date and editor name", p2u.update === "- Chased the partner" && p2u.updateDate === dd(0) && p2u.updatedByName === "Zoe Tester", p2u);
    await pi.click('tr[data-id="p1"] .morebtn'); await pi.waitForSelector("#projectForm");
    ok("More opens the full editor", await pi.isVisible("#projectForm"));
    await pi.close(); }

  // first login: a one-time password forces the person to set their own
  p = await page(b, { userMeta: { must_reset: true } });
  ok("one-time password gate shown", await p.isVisible("#firstPwForm"));
  ok("tabs hidden during the gate", (await p.$eval("#tabs", e => e.hidden)) === true);
  ok("app not reachable during the gate", !(await p.$("section.tiles")));
  await p.fill("#fp_new", "short"); await p.fill("#fp_again", "short"); await p.click("#firstPwForm button.primary"); await p.waitForTimeout(100);
  ok("short password refused", (await p.textContent(".login")).includes("at least 12"));
  await p.fill("#fp_new", "aLongEnoughPass1"); await p.fill("#fp_again", "differentPass123"); await p.click("#firstPwForm button.primary"); await p.waitForTimeout(100);
  ok("mismatched passwords refused", (await p.textContent(".login")).includes("don't match"));
  await p.fill("#fp_new", "aLongEnoughPass1"); await p.fill("#fp_again", "aLongEnoughPass1"); await p.click("#firstPwForm button.primary"); await p.waitForTimeout(300);
  ok("after setting a password the app opens", (await p.$eval("#tabs", e => e.hidden)) === false && !!(await p.$("section.tiles")));
  ok("one-time flag cleared", (await p.evaluate(() => window.__mock.userMeta.must_reset)) === false);
  await p.close();

  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
