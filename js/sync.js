/* Supabase синк: бүх төхөөрөмжийн өгөгдлийг нэг багшийн бүртгэлээр нэгтгэнэ.
   Хүснэгт: public.docs (owner, kind, id, data, deleted, updated_at) — supabase/schema.sql
   Зарчим: локал өгөгдлийн doc бүрийн hash-ийг сүүлд синк хийснийхтэй харьцуулж өөрчлөгдсөнийг илгээнэ,
   серверээс updated_at > lastPull мөрүүдийг татна (сүүлд бичсэн нь хүчинтэй). */
const SB_CFG_KEY = 'shalgalt_sb_cfg', SB_META_KEY = 'shalgalt_sb_meta';

const Sync = {
  client: null, user: null, channel: null, timer: null, busy: false, again: false, status: 'off', lastErr: '',

  cfg() {
    let c = {};
    try { c = JSON.parse(localStorage.getItem(SB_CFG_KEY) || '{}'); } catch (e) {}
    const def = window.SHALGALT_SUPABASE || {};
    return { url: c.url || def.url || '', key: c.key || def.anonKey || '' };
  },
  saveCfg(url, key) { localStorage.setItem(SB_CFG_KEY, JSON.stringify({ url: url.trim(), key: key.trim() })); this.client = null; },
  meta() {
    if (!this._meta) { try { this._meta = JSON.parse(localStorage.getItem(SB_META_KEY) || 'null'); } catch (e) {} }
    if (!this._meta) this._meta = { docs: {}, lastPull: null, uid: null };
    return this._meta;
  },
  saveMeta() { localStorage.setItem(SB_META_KEY, JSON.stringify(this._meta)); },

  setStatus(s, err) {
    this.status = s; this.lastErr = err || '';
    const el = document.getElementById('syncDot');
    if (!el) return;
    const map = { off: ['', 'Синк унтраалттай'], idle: ['☁✓', 'Синк хийгдсэн'], busy: ['☁…', 'Синк хийж байна'], err: ['☁!', 'Синкийн алдаа: ' + (err || '')], login: ['☁?', 'Supabase-д нэвтрээгүй'] };
    const [t, title] = map[s] || map.off;
    el.textContent = t; el.title = title; el.className = 'sync-dot ' + s;
  },

  async init() {
    const c = this.cfg();
    if (!c.url || !c.key || !window.supabase) { this.setStatus('off'); return; }
    try {
      this.client = supabase.createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true } });
    } catch (e) { this.setStatus('err', e.message); return; }
    const { data } = await this.client.auth.getSession();
    this.user = data.session ? data.session.user : null;
    this.client.auth.onAuthStateChange((ev, session) => {
      const u = session ? session.user : null;
      if ((u && u.id) !== (this.user && this.user.id)) { this.user = u; this.onUser(); }
    });
    this.onUser();
  },

  onUser() {
    if (this.channel) { this.client.removeChannel(this.channel); this.channel = null; }
    this.gate(!this.user);
    if (!this.user) { this.setStatus('login'); return; }
    const m = this.meta();
    if (m.uid !== this.user.id) { this._meta = { docs: {}, lastPull: null, uid: this.user.id }; this.saveMeta(); }
    this.channel = this.client.channel('docs-' + this.user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: `owner=eq.${this.user.id}` },
        p => { if (p.new && p.new.kind) this.applyRows([p.new], true); })
      .subscribe();
    this.syncNow();
    clearInterval(this.poll);
    this.poll = setInterval(() => this.syncNow(), 60000);
  },

  async signIn(email, pass) { const r = await this.client.auth.signInWithPassword({ email, password: pass }); if (r.error) throw r.error; },
  async signUp(email, pass) { const r = await this.client.auth.signUp({ email, password: pass }); if (r.error) throw r.error; return r.data; },
  async signOut() { await this.client.auth.signOut(); this.user = null; this.setStatus('login'); this.gate(true); },

  /* Нэвтрэх хаалт: сайтад орохдоо заавал нэвтэрнэ. Нэвтэрсэн session нь энэ төхөөрөмжийн
     localStorage-д хадгалагдаж, токен автоматаар сунгагддаг тул дахин асуухгүй («Гарах» дарвал л асууна). */
  gate(show) {
    let g = document.getElementById('loginGate');
    if (!show) { if (g) g.remove(); document.body.classList.remove('gated'); return; }
    if (g) return;
    document.body.classList.add('gated');
    g = document.createElement('div'); g.id = 'loginGate';
    const sch = (window.DB && DB.data && DB.data.settings && DB.data.settings.school) || 'Мандал 4-р сургууль';
    g.innerHTML = `<form class="lg-box" autocomplete="on">
      <div class="lg-anim" aria-hidden="true"><svg viewBox="0 0 220 170"><g class="sheet"><rect x="8" y="10" width="112" height="150" rx="4"/><rect class="mk" x="12" y="14" width="8" height="8"/><rect class="mk" x="108" y="14" width="8" height="8"/><rect class="mk" x="12" y="148" width="8" height="8"/><rect class="mk" x="108" y="148" width="8" height="8"/><rect class="qr" x="86" y="26" width="18" height="18"/><line class="ln" x1="28" y1="32" x2="74" y2="32"/><line class="ln" x1="28" y1="38" x2="62" y2="38"/><circle class="b " style="--d:0.90s" cx="38" cy="52" r="5"/><circle class="b f" style="--d:0.90s" cx="54" cy="52" r="5"/><circle class="b " style="--d:0.90s" cx="70" cy="52" r="5"/><circle class="b " style="--d:0.90s" cx="86" cy="52" r="5"/><text x="18" y="55">1</text><circle class="b " style="--d:1.08s" cx="38" cy="67" r="5"/><circle class="b " style="--d:1.08s" cx="54" cy="67" r="5"/><circle class="b " style="--d:1.08s" cx="70" cy="67" r="5"/><circle class="b f" style="--d:1.08s" cx="86" cy="67" r="5"/><text x="18" y="70">2</text><circle class="b f" style="--d:1.26s" cx="38" cy="82" r="5"/><circle class="b " style="--d:1.26s" cx="54" cy="82" r="5"/><circle class="b " style="--d:1.26s" cx="70" cy="82" r="5"/><circle class="b " style="--d:1.26s" cx="86" cy="82" r="5"/><text x="18" y="85">3</text><circle class="b " style="--d:1.44s" cx="38" cy="97" r="5"/><circle class="b " style="--d:1.44s" cx="54" cy="97" r="5"/><circle class="b f" style="--d:1.44s" cx="70" cy="97" r="5"/><circle class="b " style="--d:1.44s" cx="86" cy="97" r="5"/><text x="18" y="100">4</text><circle class="b " style="--d:1.62s" cx="38" cy="112" r="5"/><circle class="b f" style="--d:1.62s" cx="54" cy="112" r="5"/><circle class="b " style="--d:1.62s" cx="70" cy="112" r="5"/><circle class="b " style="--d:1.62s" cx="86" cy="112" r="5"/><text x="18" y="115">5</text><circle class="b " style="--d:1.80s" cx="38" cy="127" r="5"/><circle class="b " style="--d:1.80s" cx="54" cy="127" r="5"/><circle class="b " style="--d:1.80s" cx="70" cy="127" r="5"/><circle class="b f" style="--d:1.80s" cx="86" cy="127" r="5"/><text x="18" y="130">6</text></g><g class="phone"><rect class="ph" x="0" y="0" width="62" height="112" rx="10"/><rect class="scr" x="5" y="10" width="52" height="88" rx="3"/><rect class="fr" x="10" y="20" width="42" height="64" rx="2"/><line class="scan" x1="10" y1="22" x2="52" y2="22"/><circle class="cam" cx="31" cy="5" r="1.6"/></g><g class="ok"><rect x="140" y="8" width="64" height="30" rx="15"/><text x="172" y="28">✓ 6/6</text></g></svg></div><h2>📝 Шалгалтын систем</h2><p class="mut">${esc(sch)} · нэвтэрнэ үү</p>
      <label class="f">Имэйл<input type="email" id="lgE" autocomplete="username" required></label>
      <label class="f">Нууц үг<input type="password" id="lgP" autocomplete="current-password" required></label>
      <label class="pill" style="margin:4px 0 10px"><input type="checkbox" id="lgS"> Нууц үг харах</label>
      <button class="btn pri" id="lgIn" type="submit" style="width:100%">Нэвтрэх</button>
      <p class="lg-err" id="lgErr"></p>
      <p class="mut small">Энэ төхөөрөмжөөс нэг нэвтэрсний дараа дахин асуухгүй.</p></form>`;
    document.body.appendChild(g);
    const E = g.querySelector('#lgE'), P = g.querySelector('#lgP'), err = g.querySelector('#lgErr'), btn = g.querySelector('#lgIn');
    g.querySelector('#lgS').onchange = ev => { P.type = ev.target.checked ? 'text' : 'password'; };
    g.querySelector('form').onsubmit = async ev => {
      ev.preventDefault(); err.textContent = ''; btn.disabled = true; btn.textContent = 'Нэвтэрч байна…';
      try {
        await this.signIn(E.value.trim(), P.value);
        const { data } = await this.client.auth.getSession();
        if (data.session && (!this.user || this.user.id !== data.session.user.id)) { this.user = data.session.user; this.onUser(); }
      } catch (e2) {
        const m = String(e2.message || e2);
        err.textContent = /invalid login/i.test(m) ? 'Имэйл эсвэл нууц үг буруу байна.' : /confirm/i.test(m) ? 'Имэйл хаяг баталгаажаагүй байна.' : /fetch|network/i.test(m) ? 'Интернэт холболтоо шалгана уу.' : 'Алдаа: ' + m;
      }
      btn.disabled = false; btn.textContent = 'Нэвтрэх';
    };
    setTimeout(() => E.focus(), 50);
  },

  /* локал өгөгдлийг doc болгох */
  docs() {
    const d = DB.data, out = new Map();
    const put = (kind, id, data) => out.set(kind + '|' + id, { kind, id: String(id), data });
    d.students.forEach(s => put('student', s.code, s));
    d.questions.forEach(q => put('question', q.id, q));
    d.exams.forEach(e => put('exam', e.id, e));
    d.results.forEach(r => put('result', r.examId + '|' + r.code, r));
    put('settings', 'settings', d.settings);
    return out;
  },
  hash(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + str.length.toString(36); },

  schedule() {
    if (!this.user) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.syncNow(), 1500);
  },

  async syncNow() {
    if (!this.client || !this.user) return;
    if (this.busy) { this.again = true; return; }
    this.busy = true; this.setStatus('busy');
    try {
      const m = this.meta();
      if (!m.lastPull) await this.pull();   // шинэ төхөөрөмж: эхлээд серверийнхийг авна
      await this.push();
      await this.pull();
      this.setStatus('idle');
    } catch (e) {
      console.error(e); this.setStatus('err', e.message || String(e));
    }
    this.busy = false;
    if (this.again) { this.again = false; this.schedule(); }
  },

  async push() {
    const m = this.meta(), cur = this.docs(), rows = [];
    for (const [k, doc] of cur) {
      const h = this.hash(JSON.stringify(doc.data));
      if (!m.docs[k] || m.docs[k].h !== h) rows.push({ owner: this.user.id, kind: doc.kind, id: doc.id, data: doc.data, deleted: false, _k: k, _h: h });
    }
    for (const k of Object.keys(m.docs)) {
      if (!cur.has(k) && !m.docs[k].del) {
        const [kind, ...rest] = k.split('|');
        rows.push({ owner: this.user.id, kind, id: rest.join('|'), data: null, deleted: true, _k: k, _h: 'del' });
      }
    }
    for (let i = 0; i < rows.length; i += 300) {
      const chunk = rows.slice(i, i + 300);
      const { data, error } = await this.client.from('docs')
        .upsert(chunk.map(({ _k, _h, ...r }) => r), { onConflict: 'owner,kind,id' })
        .select('kind,id,updated_at');
      if (error) throw error;
      const ts = new Map((data || []).map(r => [r.kind + '|' + r.id, r.updated_at]));
      chunk.forEach(r => { m.docs[r._k] = { h: r._h, t: ts.get(r._k) || new Date().toISOString(), del: r.deleted || undefined }; });
      this.saveMeta();
    }
    return rows.length;
  },

  async pull() {
    const m = this.meta();
    const since = m.lastPull ? new Date(Date.parse(m.lastPull) - 10000).toISOString() : '1970-01-01T00:00:00Z';
    let from = 0, maxT = m.lastPull, all = [];
    for (;;) {
      const { data, error } = await this.client.from('docs').select('kind,id,data,deleted,updated_at')
        .gt('updated_at', since).order('updated_at').range(from, from + 999);
      if (error) throw error;
      all = all.concat(data);
      data.forEach(r => { if (!maxT || Date.parse(r.updated_at) > Date.parse(maxT)) maxT = r.updated_at; });
      if (data.length < 1000) break;
      from += 1000;
    }
    if (all.length) this.applyRows(all, false);
    m.lastPull = maxT || new Date().toISOString();
    this.saveMeta();
  },

  /* серверийн мөрүүдийг локалд хэрэгжүүлэх */
  applyRows(rows, live) {
    const m = this.meta(), d = DB.data;
    let changed = false;
    const lists = {
      student: [d.students, x => x.code], question: [d.questions, x => x.id],
      exam: [d.exams, x => x.id], result: [d.results, x => x.examId + '|' + x.code]
    };
    for (const r of rows) {
      const k = r.kind + '|' + r.id, cur = m.docs[k];
      if (cur && cur.t && Date.parse(cur.t) >= Date.parse(r.updated_at)) continue;
      if (r.kind === 'settings') {
        if (!r.deleted && r.data) { const nv = Object.assign({}, d.settings, r.data); if (JSON.stringify(nv) !== JSON.stringify(d.settings)) { d.settings = nv; changed = true; } }
      } else if (lists[r.kind]) {
        const [arr, key] = lists[r.kind];
        const i = arr.findIndex(x => String(key(x)) === r.id);
        if (r.deleted) { if (i >= 0) { arr.splice(i, 1); changed = true; } }
        else if (i >= 0) { if (JSON.stringify(arr[i]) !== JSON.stringify(r.data)) { arr[i] = r.data; changed = true; } }  // ижил бол юу ч хийхгүй
        else { arr.push(r.data); changed = true; }
      }
      m.docs[k] = { h: r.deleted ? 'del' : this.hash(JSON.stringify(r.data)), t: r.updated_at, del: r.deleted || undefined };
    }
    this.saveMeta();
    if (changed) {
      DB.save({ fromSync: true });
      this.refreshUi(live);
    }
  },

  /* Шинэ өгөгдөл ирэхэд хуудсыг шууд дахин зурахгүй: ажиллаж байгаа хүнийг саатуулахгүйн тулд
     доод талд «Шинэчлэх» товч гаргана. Нүүр, уншуулах хуудсанд чимээгүй шинэчилнэ. */
  pending: 0,
  refreshUi() {
    clearTimeout(this.rt);
    this.rt = setTimeout(() => {
      const p = App.page;
      if (p === 'scan') { if (typeof drawRecent === 'function') drawRecent(); return; }
      if (p === 'home' && !document.querySelector('.modal-wrap')) { App.refresh(); return; }
      if (!['students', 'bank', 'exams', 'analysis'].includes(p)) return;
      this.pending++;
      let b = document.getElementById('syncNew');
      if (!b) {
        b = document.createElement('button');
        b.id = 'syncNew'; b.className = 'sync-new';
        b.onclick = () => { this.pending = 0; b.remove(); App.refresh(); };
        document.body.appendChild(b);
      }
      b.innerHTML = `🔄 Шинэ өгөгдөл ирлээ${this.pending > 1 ? ' (' + this.pending + ')' : ''} — <b>Шинэчлэх</b>`;
    }, 400);
  },

  /* Бүх өгөгдлийг дахин илгээх (сэргээх) */
  async resetMeta() { this._meta = { docs: {}, lastPull: null, uid: this.user && this.user.id }; this.saveMeta(); await this.syncNow(); }
};
