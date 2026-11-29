// «Б» багц шалгалтын материалыг PDF болгох (сайтад оруулахгүй).
//   node tools/make_pdf_b.js <гаралтын хавтас>
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..');
const OUT = path.resolve(process.argv[2] || path.join(ROOT, 'pdf'));
fs.mkdirSync(OUT, { recursive: true });
const B = JSON.parse(fs.readFileSync(path.join(__dirname, 'bank_b.json'), 'utf-8'));

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('PAGEERR', e.message));
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.evaluate(B => {
    DB.data.questions.push(...B.questions);
    DB.data.exams.push(...B.exams);
    Object.assign(DB.data.settings, { school: 'Мандал 4-р сургууль', approver: 'М.Баянбулаг' });
  }, B);
  const jobs = [
    ['phys10b', 'Физик_10_Дулаан_Б'], ['phys11b', 'Физик_11_Молекул_физик_Б']
  ];
  for (const [id, name] of jobs) {
    for (const [paper, suffix, fmt] of [['a5', 'A5', { width: '148mm', height: '210mm' }], ['a4x2', 'A4_2хуудас', { width: '297mm', height: '210mm' }]]) {
      await page.evaluate(([id, paper]) => { App.state.print = { exam: id, mode: 'variant', withSheet: false, paper, vars: null }; App.go('print'); }, [id, paper]);
      await page.evaluate(() => buildPrint(App.state.print));
      await page.evaluate(p => App.setPageSize(p === 'a4x2' ? 'A4 landscape' : 'A5 portrait'), paper);
      await page.waitForTimeout(800);
      const n = await page.$$eval('#printRoot .page', a => a.length);
      await page.pdf(Object.assign({ path: path.join(OUT, `${name}_материал_${suffix}.pdf`), printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } }, fmt));
      console.log(name, suffix, n, 'A5 хуудас');
    }
    // зөв хариултын түлхүүр (зөвхөн хүснэгт)
    await page.evaluate(id => { App.state.print = { exam: id, mode: 'key', paper: 'a5', vars: null }; App.go('print'); }, id);
    await page.evaluate(() => buildPrint(App.state.print));
    await page.evaluate(() => { document.querySelectorAll('#printRoot .page.sheet').forEach(x => x.remove()); App.setPageSize('A5 portrait'); });
    await page.pdf({ path: path.join(OUT, `${name}_түлхүүр_A5.pdf`), width: '148mm', height: '210mm', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
    console.log(name, 'түлхүүр');
  }
  await browser.close();
})();
