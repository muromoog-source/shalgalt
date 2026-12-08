/* Excel импорт/экспорт (SheetJS) */
const XLS = {
  read(file) {
    return file.arrayBuffer().then(buf => XLSX.read(buf, { type: 'array' }));
  },
  rows(ws) { return XLSX.utils.sheet_to_json(ws, { defval: '', raw: false }); },
  norm(s) { return String(s || '').trim().toLowerCase().replace(/\s+/g, ' '); },
  col(row, ...names) {
    const keys = Object.keys(row);
    for (const n of names) {
      const k = keys.find(k => this.norm(k) === this.norm(n));
      if (k !== undefined && String(row[k]).trim() !== '') return String(row[k]).trim();
    }
    return '';
  },

  /* Сурагчид: хуудас бүр нэг анги (хуудасны нэр = анги), эсвэл "Анги" багана */
  async importStudents(file) {
    const wb = await this.read(file);
    const out = [];
    for (const name of wb.SheetNames) {
      for (const r of this.rows(wb.Sheets[name])) {
        let last = this.col(r, 'Овог', 'Эцэг/эхийн нэр', 'Last name');
        let first = this.col(r, 'Нэр', 'First name', 'Name');
        const full = this.col(r, 'Овог нэр', 'Бүтэн нэр', 'Овог, нэр');
        if (!first && full) { const p = full.split(/\s+/); last = p.slice(0, -1).join(' '); first = p[p.length - 1]; }
        if (!first && !last) continue;
        const cls = this.col(r, 'Анги', 'Бүлэг', 'Class') || name;
        out.push({ cls: normCls(cls), last, first, code: this.col(r, 'Код', 'Шифр', 'Code') });
      }
    }
    return out;
  },

  /* Асуултууд */
  async importQuestions(file) {
    const wb = await this.read(file);
    const out = [], errs = [];
    for (const name of wb.SheetNames) {
      if (/заавар/i.test(name)) continue;
      this.rows(wb.Sheets[name]).forEach((r, i) => {
        const text = this.col(r, 'Асуулт', 'Даалгавар', 'Question');
        if (!text) return;
        const typeRaw = this.norm(this.col(r, 'Төрөл', 'Type'));
        const type = /нөх|fill|тоо/.test(typeRaw) ? 'fill' : 'mc';
        const options = ['A', 'B', 'C', 'D', 'E'].map(k => this.col(r, k, k.toLowerCase())).filter(Boolean);
        let answer = this.col(r, 'Хариулт', 'Зөв хариулт', 'Answer').replace(/\s/g, '');
        const q = {
          id: 'u-' + uid(6), grade: +this.col(r, 'Анги', 'Grade') || '', topic: this.col(r, 'Сэдэв', 'Topic') || 'Бусад',
          type, text, options: type === 'mc' ? options : [], answer: '', points: +String(this.col(r, 'Оноо', 'Points')).replace(',', '.') || (type === 'mc' ? 1 : 2),
          image: this.col(r, 'Зураг', 'Image'), variant: +this.col(r, 'Хувилбар', 'Variant') || 0, order: +this.col(r, 'Дугаар', '№', 'Order') || 0
        };
        const where = `${name}: ${i + 2}-р мөр`;
        if (type === 'mc') {
          answer = answer.toUpperCase().replace('А', 'A').replace('В', 'B').replace('С', 'C').replace('Е', 'E');
          if (/^[1-5]$/.test(answer)) answer = LETTERS[+answer - 1];
          if (!LETTERS.slice(0, options.length).includes(answer) || options.length < 2) { errs.push(`${where}: сонгох даалгаврын хариулт/хувилбар буруу`); return; }
        } else {
          const blanks = (text.match(/\[([a-zA-Z]+)\]/g) || []).map(s => s.length - 2);
          const groups = answer.split(/[,;]/).filter(Boolean);
          if (!groups.length || groups.some(g => !/^\d+$/.test(g))) { errs.push(`${where}: нөхөх даалгаврын хариулт зөвхөн цифр байна`); return; }
          if (blanks.length && (blanks.length !== groups.length || blanks.some((n, k) => n !== groups[k].length))) {
            errs.push(`${where}: [ab] нүдний тоо хариулттай таарахгүй байна`); return;
          }
          answer = groups.join(',');
          if (!blanks.length) { // нүдийг автоматаар нэмэх
            let li = 0;
            q.text += '<br>' + groups.map(g => '[' + FILL_LETTERS.substr((li += g.length) - g.length, g.length) + ']').join(' ; ');
          }
        }
        q.answer = answer;
        out.push(q);
      });
    }
    return { questions: out, errors: errs };
  },

  exportQuestions(qs, name = 'asuultuud.xlsx') {
    const rows = qs.map(q => {
      const o = [...(q.options || []), '', '', '', '', ''];
      return { 'Анги': q.grade, 'Сэдэв': q.topic, 'Төрөл': q.type === 'mc' ? 'сонгох' : 'нөхөх', 'Асуулт': q.text,
        A: o[0], B: o[1], C: o[2], D: o[3], E: o[4], 'Хариулт': q.answer, 'Оноо': q.points, 'Зураг': (q.image || '').startsWith('data:') ? '(хавсаргасан зураг)' : q.image,
        'Хувилбар': q.variant || '', 'Дугаар': q.order || q.slot || '' };
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [6, 18, 9, 70, 14, 14, 14, 14, 14, 10, 6, 22, 9, 8].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, 'Асуултууд');
    XLSX.writeFile(wb, name);
  },

  exportStudents(students, name = 'suragchid.xlsx') {
    const wb = XLSX.utils.book_new();
    const classes = [...new Set(students.map(s => s.cls))].sort(byClass);
    for (const c of classes) {
      const rows = students.filter(s => s.cls === c).sort(byName).map((s, i) => ({ '№': i + 1, 'Овог': s.last, 'Нэр': s.first, 'Код': s.code }));
      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [{ wch: 5 }, { wch: 18 }, { wch: 18 }, { wch: 10 }];
      XLSX.utils.book_append_sheet(wb, ws, c.slice(0, 31).replace(/[\\/?*[\]:]/g, '-'));
    }
    XLSX.writeFile(wb, name);
  },

  writeSheets(sheets, name) {
    const wb = XLSX.utils.book_new();
    for (const [title, rows] of sheets) {
      const ws = Array.isArray(rows[0]) ? XLSX.utils.aoa_to_sheet(rows) : XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, title.slice(0, 31));
    }
    XLSX.writeFile(wb, name);
  }
};
