const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ channel: "msedge", headless: true });
  const URL = "https://hrithiksilawat.vercel.app/";
  const REMOVED = ["device", "devices", "compose", "compose__back", "compose__main"];
  let fails = 0;
  const check = (ok, label, detail) => {
    console.log((ok ? "  PASS  " : "  FAIL  ") + label + "  [" + detail + "]");
    if (!ok) fails++;
  };
  for (const [w, h, label] of [[390, 844, "phone 390x844"], [1440, 900, "desktop 1440x900"]]) {
    for (const theme of ["dark", "light"]) {
      console.log("--- " + label + " / " + theme + " ---");
      const p = await b.newPage({ viewport: { width: w, height: h } });
      const errors = [], failed = [];
      p.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
      p.on("requestfailed", r => failed.push(r.url()));
      p.on("response", r => { if (r.status() >= 400) failed.push(r.url() + " " + r.status()); });
      await p.addInitScript(t => { try { localStorage.setItem("hrithik-theme", t); } catch(e){} }, theme);
      await p.goto(URL, { waitUntil: "networkidle0", timeout: 90000 });
      await p.evaluate(async () => {
        const shots = Array.from(document.querySelectorAll(".browser__shot"));
        for (const s of shots) { s.scrollIntoView({block:"center",behavior:"instant"}); await new Promise(r=>requestAnimationFrame(r)); }
        await Promise.all(shots.map(s => s.complete ? Promise.resolve() : new Promise(r=>{s.addEventListener("load",r,{once:true});s.addEventListener("error",r,{once:true});setTimeout(r,8000);})));
        await new Promise(r=>setTimeout(r,500));
      });
      const out = await p.evaluate(async (removed) => {
        const entries = Array.from(document.querySelectorAll(".showcase__item"));
        let leftovers = 0, portrait = 0;
        entries.forEach(e => {
          removed.forEach(c => { leftovers += e.querySelectorAll("." + c).length; });
        });
        /* decode the bytes for the portrait check */
        const shots = Array.from(document.querySelectorAll(".browser__shot"));
        for (const s of shots) {
          try {
            const res = await fetch(s.getAttribute("src"));
            const bmp = await createImageBitmap(await res.blob());
            if (bmp.width < bmp.height) portrait++;
          } catch (e) { portrait++; }
        }
        const ratios = [];
        shots.forEach(s => { const r = s.getBoundingClientRect(); if (r.height > 0) ratios.push(r.width / r.height); });
        return {
          entries: entries.length,
          frames: document.querySelectorAll(".browser").length,
          shots: shots.length,
          leftovers,
          portrait,
          ratios,
          frameWidths: Array.from(document.querySelectorAll(".browser")).map(e=>Math.round(e.getBoundingClientRect().width)),
          hscroll: document.documentElement.scrollWidth - window.innerWidth,
        };
      }, REMOVED);
      check(out.entries === 6, "six project entries", out.entries);
      check(out.frames === 6, "exactly one browser frame per entry", out.frames + " frames");
      check(out.shots === 6, "exactly one screenshot per entry", out.shots + " shots");
      check(out.leftovers === 0, "no phone-frame or compose class", out.leftovers + " found");
      check(out.portrait === 0, "no portrait screenshot", out.portrait + " portrait");
      check(out.ratios.every(r => Math.abs(r - 1.6) < 0.02), "every screenshot renders at 16:10", out.ratios.map(r=>r.toFixed(3)).join(", "));
      check(out.hscroll <= 0, "no horizontal page scroll", out.hscroll + "px");
      check(errors.length === 0, "no console errors", errors.length ? errors.join(" | ") : "none");
      check(failed.length === 0, "no failed requests", failed.length ? failed.join(" | ") : "none");
      if (w === 1440) check(out.frameWidths.every(f => f >= 680 && f <= 720), "the frame is 680-720px at 1440", out.frameWidths.join(", "));
      else check(out.frameWidths.every(f => f > 320 && f < 390), "the frame fills the phone container", out.frameWidths.join(", "));
      await p.close();
    }
  }
  console.log("");
  console.log(fails === 0 ? "ALL LIVE LANDSCAPE CHECKS PASSED" : fails + " LIVE LANDSCAPE CHECK(S) FAILED");
  await b.close();
})();
