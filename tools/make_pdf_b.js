// «Б» багц шалгалтын материалыг PDF болгох (сайтад оруулахгүй).
//   node tools/make_pdf_b.js <гаралтын хавтас>
// Хувилбар бүрийг яг MAX нүүрт багтаана (шаардлагатай бол үсэг, зайг нягтруулна).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'pdf'));
const MAX = 4;
fs.mkdirSync(OUT, { recursive: true });
const PDF = { printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('PAGEERR', e.message));
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.evaluate(() => Object.assign(DB.data.settings, { school: 'Мандал 4-р сургууль', approver: 'М.Баянбулаг' }));
  const build = async (id, vars, paper) => {
    const info = await page.evaluate(async ([id, vars, paper, MAX]) => {
      App.state.print = { exam: id, mode: 'variant', withSheet: true, paper, vars, maxPages: MAX };
      App.go('print');
      await buildPrint(App.state.print);
      App.setPageSize(paper === 'a4x2' ? 'A4 landscape' : 'A5 portrait');
      return [...document.querySelectorAll('#printRoot .page')].map(p => p.classList.contains('sheet') ? 'sheet' : p.querySelector('.m-foot').textContent);
    }, [id, vars, paper, MAX]);
    await page.waitForTimeout(500);
    return info;
  };
  for (const [id, name] of [['phys10b2', 'Физик_10_Дулаан_Б'], ['phys11b2', 'Физик_11_Молекул_физик_Б']]) {
    // хувилбар тус бүр (A5)
    for (let v = 0; v < 4; v++) {
      const vars = [0, 1, 2, 3].map(i => i === v);
      const feet = await build(id, vars, 'a5');
      const levels = await page.evaluate(() => [...new Set([...document.querySelectorAll('#printRoot .page.material')].map(p => (p.className.match(/c(\d)/) || [0, 0])[1]))]);
      await page.pdf(Object.assign({ path: path.join(OUT, `${name}_хувилбар${v + 1}_A5.pdf`) }, PDF));
      console.log(name, 'хувилбар', v + 1, feet.length, 'нүүр', 'нягтрал', levels.join(','));
    }
    // 4 хувилбар нэг файлд (A5 ба A4 дээр 2)
    for (const [paper, suffix] of [['a5', 'A5'], ['a4x2', 'A4_2хуудас']]) {
      const feet = await build(id, [true, true, true, true], paper);
      await page.pdf(Object.assign({ path: path.join(OUT, `${name}_4хувилбар_${suffix}.pdf`) }, PDF));
      console.log(name, suffix, feet.length, 'A5 нүүр');
    }
    // бүх хувилбарт ижил хоосон хариултын хуудас (олшруулахад): A5 1 ширхэг, A4 дээр 2
    for (const [paper, suffix, copies] of [['a5', 'A5', 1], ['a4x2', 'A4_2хуудас', 2]]) {
      await page.evaluate(async ([id, paper, copies]) => {
        App.state.print = { exam: id, mode: 'blank', paper, copies, vars: null }; App.go('print');
        await buildPrint(App.state.print);
        App.setPageSize(paper === 'a4x2' ? 'A4 landscape' : 'A5 portrait');
      }, [id, paper, copies]);
      await page.waitForTimeout(300);
      await page.pdf(Object.assign({ path: path.join(OUT, `${name}_хоосон_хариултын_хуудас_${suffix}.pdf`) }, PDF));
    }
    // зөв хариултын түлхүүр
    await page.evaluate(async id => {
      App.state.print = { exam: id, mode: 'key', paper: 'a5', vars: null }; App.go('print');
      await buildPrint(App.state.print);
      document.querySelectorAll('#printRoot .page.sheet').forEach(x => x.remove());
      App.setPageSize('A5 portrait');
    }, id);
    await page.pdf(Object.assign({ path: path.join(OUT, `${name}_түлхүүр_A5.pdf`) }, PDF));
  }
  await browser.close();
})();
