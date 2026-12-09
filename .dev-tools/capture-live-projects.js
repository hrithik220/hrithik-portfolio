const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ channel: "msedge", headless: true });
  const URL = "https://hrithiksilawat.vercel.app/";
  for (const [w, h, tag] of [[390, 844, "390"], [1440, 900, "1440"]]) {
    for (const theme of ["dark", "light"]) {
      const p = await b.newPage({ viewport: { width: w, height: h } });
      await p.addInitScript(t => { try { localStorage.setItem("hrithik-theme", t); } catch(e){} }, theme);
      await p.goto(URL, { waitUntil: "networkidle0", timeout: 90000 });
      await p.evaluate(async () => {
        document.querySelectorAll("header.nav, .nav, .back-to-top, .totop").forEach(e => e.style.visibility="hidden");
        document.querySelectorAll(".rv, .rv--right, .rv--shot").forEach(e => { e.style.opacity="1"; e.style.transform="none"; e.style.transition="none"; });
        const shots = Array.from(document.querySelectorAll(".browser__shot"));
        for (const s of shots) { s.loading = "eager"; s.scrollIntoView({block:"center",behavior:"instant"}); await new Promise(r=>requestAnimationFrame(r)); }
        await Promise.all(shots.map(s => new Promise(r=>{
          if (s.complete && s.naturalWidth>0) return r();
          s.addEventListener("load",r,{once:true}); s.addEventListener("error",r,{once:true}); setTimeout(r,8000);
        })));
        await Promise.all(shots.map(s => s.decode ? s.decode().catch(()=>{}) : Promise.resolve()));
        await new Promise(r=>setTimeout(r,1500));
      });
      const sec = await p.$("#projects");
      if (sec) await sec.screenshot({ path: ".dev-tools/shots/live-projects-" + tag + "-" + theme + ".png" });
      console.log("captured live " + tag + " " + theme);
      await p.close();
    }
  }
  await b.close();
})();
