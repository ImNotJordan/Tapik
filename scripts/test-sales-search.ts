/**
 * Tests for Sales → Search the web, without calling Claude. Run: npm run test:sales
 * 1. parseReport reads Claude's list in the shapes it tends to write it.
 * 2. pageKey and Seen: a business counts as found on a page only if that page
 *    really came back from the search, and its email only if it's in text we can read.
 * 3. finalText takes the answer, not the narration between searches.
 */
import assert from "node:assert/strict";
import type Anthropic from "@anthropic-ai/sdk";
import { nameKey } from "../lib/sales/shared";
import { Seen, finalText, looksLikeListing, matchCategory, pageKey, parseReport } from "../lib/sales/web-search";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`  ok  ${name}`);
}

type Block = Anthropic.Beta.BetaContentBlock;
const blocks = (b: unknown[]) => b as Block[];

console.log("parseReport");
test("plain blocks", () => {
  const out = parseReport(`I found these.

Name: Kusina Zambo
Category: Food & café
Email: hello@kusinazambo.ph
Phone: 0917 000 0000
Address: Pilar St., Zamboanga City
Source: https://www.facebook.com/kusinazambo

Name: Smile Dental
Category: Dental & clinic
Email: none
Phone: (062) 991 0000
Address: Tetuan
Source: https://smiledental.ph/contact`);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0], { name: "Kusina Zambo", category: "Food & café", email: "hello@kusinazambo.ph", phone: "0917 000 0000", address: "Pilar St., Zamboanga City", source: "https://www.facebook.com/kusinazambo" });
  assert.equal(out[1].email, "");
  assert.equal(out[1].category, "Dental & clinic");
});
test("markdown bullets, numbering, bold labels, links", () => {
  const out = parseReport(`1. **Name:** Bay Inn
   - **Category:** Hotel
   - **Email:** [Reservations@BayInn.com](mailto:Reservations@BayInn.com)
   - **Phone:** Not listed
   - **Address:** N/A
   - **Source:** [Bay Inn](https://bayinn.com/about).`);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, "Bay Inn");
  assert.equal(out[0].category, "Hotel & inn");
  assert.equal(out[0].email, "reservations@bayinn.com");
  assert.equal(out[0].phone, "");
  assert.equal(out[0].address, "");
  assert.equal(out[0].source, "https://bayinn.com/about");
});
test("fields before the first Name are ignored; unknown labels skipped", () => {
  const out = parseReport("Email: stray@x.com\nNote: searched 3 sites\nName: A\nWebsite: https://a.ph\nSource: https://a.ph/contact");
  assert.equal(out.length, 1);
  assert.equal(out[0].email, "");
  assert.equal(out[0].source, "https://a.ph/contact");
});
test("an email field without an address stays empty", () => {
  assert.equal(parseReport("Name: A\nEmail: not found on the page")[0].email, "");
  assert.equal(parseReport("Name: A\nEmail: info at a dot ph")[0].email, "");
});
test("no list → nothing", () => assert.deepEqual(parseReport("I couldn't find any businesses matching that."), []));
test("categories match without accents or exact wording", () => {
  assert.equal(matchCategory("Food & Cafe"), "Food & café");
  assert.equal(matchCategory("dental"), "Dental & clinic");
  assert.equal(matchCategory("Logistics"), "Logistics & trucking");
  assert.equal(matchCategory("Bakery"), "Other");
  assert.equal(matchCategory(""), "Other");
});

test("a listing in another shape is worth reading; 'found nothing' isn't", () => {
  assert.equal(looksLikeListing("| Kusina Zambo | hello@kusina.ph |"), true);
  assert.equal(looksLikeListing("Kusina Zambo, 0917 000 0000"), true);
  assert.equal(looksLikeListing("Kusina Zambo https://facebook.com/kusina"), true);
  assert.equal(looksLikeListing("I couldn't find any businesses like that."), false);
  assert.equal(looksLikeListing(""), false);
});

console.log("pageKey");
test("www, m., trailing slash and tracking parameters don't count", () => {
  assert.equal(pageKey("https://www.facebook.com/kusinazambo/"), pageKey("https://m.facebook.com/kusinazambo?utm_source=x&fbclid=1"));
});
test("a different page or profile id is a different key", () => {
  assert.notEqual(pageKey("https://facebook.com/profile.php?id=1"), pageKey("https://facebook.com/profile.php?id=2"));
  assert.notEqual(pageKey("https://a.ph/contact"), pageKey("https://a.ph/about"));
});
test("not a web address → null", () => {
  assert.equal(pageKey("javascript:alert(1)"), null);
  assert.equal(pageKey("facebook.com/x"), null);
  assert.equal(pageKey(""), null);
});

console.log("Seen");
const seen = new Seen();
seen.add(
  blocks([
    { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "dentists zamboanga" } },
    {
      type: "web_search_tool_result",
      tool_use_id: "s1",
      content: [
        { type: "web_search_result", url: "https://www.facebook.com/kusinazambo/", title: "Kusina Zambo", encrypted_content: "x", page_age: null },
        { type: "web_search_result", url: "https://smiledental.ph/", title: "Smile", encrypted_content: "x", page_age: null },
      ],
    },
    { type: "web_search_tool_result", tool_use_id: "s2", content: { type: "web_search_tool_result_error", error_code: "too_many_requests" } },
    {
      type: "web_fetch_tool_result",
      tool_use_id: "f1",
      content: { type: "web_fetch_result", url: "https://smiledental.ph/contact", retrieved_at: null, content: { type: "document", title: null, citations: null, source: { type: "text", media_type: "text/plain", data: "Contact us: Appointments@SmileDental.ph" } } },
    },
    { type: "code_execution_tool_result", tool_use_id: "c1", content: { type: "encrypted_code_execution_result", encrypted_stdout: "zzz", stderr: "", return_code: 0, content: [] } },
    { type: "code_execution_tool_result", tool_use_id: "c2", content: { type: "code_execution_result", stdout: "Bay Inn https://bayinn.com/about frontdesk@bayinn.com", stderr: "", return_code: 0, content: [] } },
    { type: "text", text: "Kusina Zambo", citations: [{ type: "web_search_result_location", url: "https://facebook.com/kusinazambo", title: "K", cited_text: "Email: hello@kusinazambo.ph", encrypted_index: "e" }] },
  ]),
);
test("pages from search results, fetches and filter output count", () => {
  assert.equal(seen.sawPage("https://facebook.com/kusinazambo"), true);
  assert.equal(seen.sawPage("https://smiledental.ph/contact"), true);
  assert.equal(seen.sawPage("https://bayinn.com/about"), true);
});
test("a page that never came back doesn't count", () => {
  assert.equal(seen.sawPage("https://kusinazambo.ph"), false);
  assert.equal(seen.sawPage(""), false);
});
test("emails in fetched pages, cited passages and filter output count (any case)", () => {
  assert.equal(seen.sawEmail("appointments@smiledental.ph"), true);
  assert.equal(seen.sawEmail("hello@kusinazambo.ph"), true);
  assert.equal(seen.sawEmail("frontdesk@bayinn.com"), true);
});
test("an email in no readable text doesn't count", () => {
  assert.equal(seen.sawEmail("info@smiledental.ph"), false);
  assert.equal(seen.sawEmail(""), false);
});
test("failed searches are recorded", () => assert.deepEqual(seen.errors, ["too_many_requests"]));

console.log("finalText");
test("takes the text after the last tool step", () => {
  const t = finalText(
    blocks([
      { type: "text", text: "Let me search. Name: Not This One", citations: null },
      { type: "server_tool_use", id: "s1", name: "web_search", input: {} },
      { type: "web_search_tool_result", tool_use_id: "s1", content: [] },
      { type: "thinking", thinking: "", signature: "" },
      { type: "text", text: "Name: Kusina ", citations: null },
      { type: "text", text: "Zambo\nEmail: none", citations: [] },
    ]),
  );
  assert.equal(t, "Name: Kusina Zambo\nEmail: none");
});

console.log("nameKey");
test("case, accents and punctuation don't count", () => assert.equal(nameKey("Café  Ñoño, Inc."), nameKey("cafe nono inc")));

console.log(`\n${passed} passed`);
