/* "Open in Salesforce" (extension v0.9.6). The one-click button on another site (Bonzo) points this Salesforce tab at a search for the
   lead's phone number. When that search comes back with exactly ONE record, this opens it — the same click the banker would make.
   More than one match (or none) is left on the results page for the banker to choose. Navigation only: nothing is changed in Salesforce,
   and it only acts on a search this extension started in the last 25 seconds. */
(function(){
  if (window !== window.top || window.__nmcSfOpen) return; window.__nmcSfOpen = true;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const visible = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const onSearch = () => /forceSearch|\/one\/one\.app#/.test(location.href) || !!document.querySelector(".forceSearchResultsRegion, .forceSearchResultsGridView, [class*='searchResults' i]");
  /* record links inside the search results (never the nav bar, recent items or utility bar) → Map(recordId → link) */
  function results(){ const out = new Map();
    const regions = document.querySelectorAll(".forceSearchResultsRegion, .forceSearchResultsGridView, .forceSearchResultsMultiScope, [class*='searchResults' i], [class*='search-results' i]");
    regions.forEach(rg => rg.querySelectorAll("a[data-recordid], a[data-refid='recordId'], a[href*='/lightning/r/']").forEach(a => { if (!visible(a)) return;
      const id = a.getAttribute("data-recordid") || ((/\/lightning\/r\/(?:[^/]+\/)?([a-zA-Z0-9]{15,18})\/view/.exec(a.getAttribute("href") || "") || [])[1]); if (!id) return;
      if (!out.has(id.slice(0, 15))) out.set(id.slice(0, 15), a); }));
    return out; }
  let running = false;
  async function run(job){ if (running || !job || !job.term || Date.now() - job.at > 25000) return; running = true;
    try { let last = "", stable = 0;
      for (let i = 0; i < 30 && Date.now() - job.at < 25000; i++){ await sleep(500); if (!onSearch()) continue;
        if (document.querySelector(".forceSearchResultsRegion .slds-spinner, [class*='searchResults' i] .slds-spinner")) { stable = 0; continue; }
        const r = results(), key = [...r.keys()].sort().join(","); if (!key){ stable = 0; last = ""; continue; }
        if (key === last) stable++; else { stable = 0; last = key; }
        if (stable >= 2){ if (r.size === 1){ try { await chrome.storage.local.remove("sfOpen"); } catch (e) {} [...r.values()][0].click(); } return; } } }
    finally { running = false; } }
  try { chrome.storage.onChanged.addListener((ch, area) => { if (area === "local" && ch.sfOpen && ch.sfOpen.newValue) run(ch.sfOpen.newValue); });
    chrome.storage.local.get("sfOpen").then(s => { if (s && s.sfOpen) run(s.sfOpen); }); } catch (e) {}
})();
