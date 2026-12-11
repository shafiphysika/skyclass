(() => {
  'use strict';
  const storageKey = 'skyclass-communication-demo-v1';
  const accounts = {
    parent: { username:'mia.parent', password:'ParentDemo26!', name:'Jamie Demo' },
    student: { username:'mia.student', password:'StudentDemo26!', name:'Mia Demo' }
  };
  const workspace = document.querySelector('#workspace');
  const qrDialog = document.querySelector('#qr-dialog');
  const status = document.querySelector('#status');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const localDay = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const time = stamp => stamp ? `<time datetime="${new Date(stamp).toISOString()}">${esc(new Date(stamp).toLocaleString())}</time>` : '';
  const roleLabel = kind => ({ parent:'Parent', student:'Student', teacher:'Teacher' })[kind];
  const signedIn = new Set();
  const selected = {};
  const emptyReceipt = () => ({ seen: null, signature: null, messages: [] });
  const journalEntry = fields => ({ id: crypto.randomUUID(), ...fields, receipts:{parent:emptyReceipt(),student:emptyReceipt()} });
  const seed = () => ({
    draft:null,
    entries:[journalEntry({day:localDay(), title:'Question words', teacher:'Teacher Alex', work:'Practised who, what, and where with picture cards. We asked and answered questions in pairs.', homework:'Write one question with who, one with what, and one with where in your communication book.', due:'', reminder:'Bring your communication book to the next class.', prompt:'Look around your room. Write one question beginning with “Where”.', signature:true})]
  });
  function load() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(saved?.entries)) return saved;
    } catch { /* start with the sample if browser storage is unavailable */ }
    return seed();
  }
  let state = load();
  let role = Object.hasOwn(accounts, location.hash.slice(1)) ? location.hash.slice(1) : 'teacher';
  function save() {
    try { localStorage.setItem(storageKey,JSON.stringify(state)); }
    catch { status.textContent = 'Browser storage is unavailable. This sample will reset when you leave.'; }
  }
  save();

  function entryFor(list, id) { return list.find(e => e.id === id) || list[0]; }
  function datePicker(list, selectedId) {
    return `<label>Class entry<select id="entry-picker">${list.map(e=>`<option value="${esc(e.id)}" ${e.id === selectedId ? 'selected' : ''}>${esc(e.day)} · ${esc(e.title)}</option>`).join('')}</select></label>`;
  }
  function entryBody(entry, familyRole) {
    const block = (label,text) => text ? `<section class="entry-section"><h3>${label}</h3><p>${esc(text)}</p></section>` : '';
    return `<h2>${esc(entry.title)}</h2><p class="muted">${esc(entry.day)} · ${esc(entry.teacher)} · Mia Demo’s class</p>
      <div class="entry-sections">${block('📚 Classwork', entry.work)}${block('✏️ Homework', entry.homework)}${block('📌 Reminder', entry.reminder)}</div>
      ${entry.due ? `<p>Homework due <strong>${esc(entry.due)}</strong></p>` : ''}
      ${entry.prompt && familyRole !== 'parent' ? `<div class="entry-section thread"><h3>🎒 Student question</h3><p>${esc(entry.prompt)}</p></div>` : ''}`;
  }
  function messageList(receipt, kind) {
    return receipt.messages.length ? receipt.messages.map(m=>`<article class="message"><div class="row"><strong>${m.author === 'teacher' ? 'Teacher' : esc(accounts[kind].name)}</strong>${time(m.at)}</div><p>${esc(m.text)}</p></article>`).join('')
      : '<p class="muted">No replies yet.</p>';
  }
  function messageForm(kind, teacher = false) {
    const label = teacher ? `Reply to ${kind}` : kind === 'parent' ? 'Write a private note to the teacher' : 'Write your response';
    return `<form class="form thread" data-form="message" data-kind="${kind}">
      <label>${label}<textarea name="text" rows="2" maxlength="600" required></textarea></label>
      <div><button>${teacher ? 'Send reply' : kind === 'parent' ? 'Send note' : 'Send response'}</button></div>
    </form>`;
  }
  function tracker() {
    const entry = entryFor(state.entries,selected.teacher);
    if (!entry) return '<p class="muted">Publish an entry first.</p>';
    return `${datePicker(state.entries,entry.id)}
      <div class="published">${entryBody(entry)}</div>
      ${['parent','student'].map(kind=>{
        const receipt = entry.receipts[kind], signature = receipt.signature;
        const responded = receipt.messages.some(m=>m.author === kind);
        return `<section class="published">
          <div class="row"><h3>${roleLabel(kind)} · ${esc(accounts[kind].name)}</h3><span class="badge ${receipt.seen ? 'good' : 'wait'}">${receipt.seen ? 'Opened' : 'Not opened'}</span></div>
          ${receipt.seen ? `<p>First opened ${time(receipt.seen)}</p>` : ''}
          ${kind === 'parent' ? signature ? `<p><strong>Signed by ${esc(signature.name)}</strong> · ${time(signature.at)}</p>` : entry.signature ? '<p>Signature pending</p>' : '<p>No signature requested</p>' : ''}
          <p class="muted">${responded ? 'Response received' : 'No response yet'}</p>
          ${messageList(receipt, kind)}${messageForm(kind,true)}
        </section>`;
      }).join('')}`;
  }
  function teacherView() {
    const d = state.draft || {};
    return `<div class="columns">
      <section class="panel"><h2>Write a class entry</h2>
        <form class="form" data-form="entry">
          <label>Class date<input name="day" type="date" value="${esc(d.day || localDay())}" required></label>
          <label>Entry title<input name="title" maxlength="80" value="${esc(d.title)}" required></label>
          <label>Teacher name<input name="teacher" maxlength="60" value="${esc(d.teacher || 'Teacher Alex')}" required></label>
          <label>Classwork<textarea name="work" rows="3" maxlength="1000">${esc(d.work)}</textarea></label>
          <label>Homework<textarea name="homework" rows="3" maxlength="1000">${esc(d.homework)}</textarea></label>
          <label>Homework due date<input name="due" type="date" value="${esc(d.due)}"></label>
          <label>Reminder or event<textarea name="reminder" rows="2" maxlength="600">${esc(d.reminder)}</textarea></label>
          <label>Question for the student<textarea name="prompt" rows="2" maxlength="600">${esc(d.prompt)}</textarea></label>
          <label class="check"><input name="signature" type="checkbox" ${d.signature !== false ? 'checked' : ''}> Ask the parent to sign</label>
          <div class="actions"><button name="intent" value="publish">Publish to families</button><button class="quiet" name="intent" value="draft" formnovalidate>Save draft</button></div>
        </form>
      </section>
      <section class="panel"><h2>Family activity</h2><p class="muted">Opening an entry records a view. Signing records an explicit acknowledgment.</p><div id="tracker">${tracker()}</div></section>
    </div>`;
  }
  function loginView(kind) {
    const account = accounts[kind];
    return `<section class="panel sign-in"><h2>${roleLabel(kind)} sign-in</h2>
      <p class="credentials">Demo username <strong>${account.username}</strong><br>Demo password <strong>${account.password}</strong></p>
      <form class="form thread" data-form="login">
        <label>Username<input name="username" autocomplete="off" autocapitalize="none" spellcheck="false" required></label>
        <label>Password<input name="password" type="password" autocomplete="off" required></label>
        <div class="actions"><button>Sign in</button><button class="quiet" id="fill-account" type="button">Use demo details</button></div>
      </form>
    </section>`;
  }
  function familyView(kind) {
    if (!signedIn.has(kind)) return loginView(kind);
    const entry = entryFor(state.entries,selected[kind]);
    if (!entry) return '<section class="panel"><h2>No published entries</h2><p>Your teacher’s next update will appear here.</p></section>';
    const receipt = entry.receipts[kind];
    return `<div class="columns">
      <section class="panel stack">
        <div class="row"><span class="badge">Signed in as ${esc(accounts[kind].name)}</span><button class="quiet" id="sign-out">Sign out</button></div>
        ${datePicker(state.entries,entry.id)}<article>${entryBody(entry,kind)}</article>
      </section>
      <div class="stack">
        ${kind === 'parent' && entry.signature ? `<section class="panel"><h2>Sign the communication book</h2>${receipt.signature
          ? `<p class="receipt">✓ Signed by <strong>${esc(receipt.signature.name)}</strong> · ${time(receipt.signature.at)}</p>`
          : '<p>Sign to tell the teacher you’ve read this entry.</p><form class="form thread" data-form="sign"><label>Type your name<input name="name" maxlength="60" required></label><div><button>Sign this entry</button></div></form>'}</section>` : ''}
        <section class="panel"><h2>${kind === 'parent' ? 'Conversation with the teacher' : 'My response'}</h2>
          ${messageList(receipt,kind)}${messageForm(kind)}</section>
      </div>
    </div>`;
  }
  function markOpened() {
    if (document.visibilityState !== 'visible' || !signedIn.has(role)) return;
    const receipt = entryFor(state.entries,selected[role])?.receipts[role];
    if (receipt && !receipt.seen) { receipt.seen = Date.now(); save(); }
  }
  function render() {
    for (const button of document.querySelectorAll('[data-role]')) {
      if (button.dataset.role === role) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
    workspace.innerHTML = role === 'teacher' ? teacherView() : familyView(role);
    markOpened();
  }
  function feedback(message) { render(); status.textContent = message; }
  function setRole(next) {
    role = next;
    status.textContent = '';
    history.replaceState(null,'',next === 'teacher' ? location.pathname : `#${next}`);
    render();
  }
  document.querySelector('.roles').addEventListener('click',event=>{
    const button = event.target.closest('[data-role]');
    if (button && button.dataset.role !== role) setRole(button.dataset.role);
  });
  workspace.addEventListener('click',event=>{
    if (event.target.closest('#fill-account')) {
      const form = workspace.querySelector('[data-form="login"]');
      form.elements.username.value = accounts[role].username;
      form.elements.password.value = accounts[role].password;
      form.querySelector('[type="submit"],button').focus();
    }
    if (event.target.closest('#sign-out')) { signedIn.delete(role); feedback('Signed out.'); }
  });
  workspace.addEventListener('change',event=>{
    if (event.target.id !== 'entry-picker') return;
    selected[role] = event.target.value;
    if (role === 'teacher') workspace.querySelector('#tracker').innerHTML = tracker();
    else render();
    workspace.querySelector('#entry-picker')?.focus();
  });
  workspace.addEventListener('submit',event=>{
    const form = event.target, action = form.dataset.form;
    if (!action) return;
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    if (action === 'login') {
      const account = accounts[role];
      if (!account || fields.username.trim() !== account.username || fields.password !== account.password) {
        status.textContent = 'Those details did not match this demo account.';
        return;
      }
      signedIn.add(role); feedback(`Signed in as ${account.name}.`); return;
    }
    if (action === 'entry' && role === 'teacher') {
      const data = Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,value.trim()]));
      data.signature = Boolean(fields.signature);
      if (event.submitter?.value === 'draft') { state.draft = data; save(); feedback('Draft saved. Only the teacher view can see it.'); return; }
      if (!data.title || !data.teacher || ![data.work,data.homework,data.reminder,data.prompt].some(Boolean)) {
        status.textContent = 'Add a title, teacher name and at least one part of the entry.';
        return;
      }
      const entry = journalEntry(data);
      state.entries.unshift(entry);
      state.draft = null;
      for (const kind of ['teacher','parent','student']) selected[kind] = entry.id;
      save(); feedback('Published. The entry is ready in both family views.'); return;
    }
    if (role !== 'teacher' && !signedIn.has(role)) return;
    const entry = entryFor(state.entries,selected[role]); if (!entry) return;
    if (action === 'sign' && role === 'parent' && entry.signature && !entry.receipts.parent.signature) {
      const name = fields.name.trim();
      if (!name) { status.textContent = 'Type your name to sign.'; return; }
      entry.receipts.parent.signature = {name,at:Date.now()};
      save(); feedback('Signed. The teacher can see your acknowledgment.'); return;
    }
    if (action === 'message') {
      const kind = role === 'teacher' ? form.dataset.kind : role;
      const text = fields.text.trim(); if (!text || !Object.hasOwn(accounts,kind)) return;
      entry.receipts[kind].messages.push({text,author:role,at:Date.now()});
      save(); feedback(role === 'teacher' ? 'Reply sent.' : 'Sent to the teacher.');
    }
  });
  document.querySelector('#qr-open').addEventListener('click',()=>{
    document.querySelector('#qr-grid').innerHTML = Object.keys(accounts).map(kind=>{
      const link = new URL(location.pathname,location.origin); link.hash = kind;
      const qr = qrcode(0,'M'); qr.addData(link.href); qr.make();
      return `<a href="${esc(link.href)}" data-qr-role="${kind}"><img src="${qr.createDataURL(4,16)}" alt="">${roleLabel(kind)} sign-in</a>`;
    }).join('');
    qrDialog.showModal();
  });
  qrDialog.addEventListener('click',event=>{
    const link = event.target.closest('[data-qr-role]');
    if (!link) return;
    event.preventDefault(); qrDialog.close(); signedIn.delete(link.dataset.qrRole); setRole(link.dataset.qrRole);
  });
  document.addEventListener('visibilitychange',markOpened);
  window.addEventListener('storage',event=>{
    if (event.key !== storageKey) return;
    state = load();
    // A new receipt can update the teacher tracker without clearing the post composer.
    if (role === 'teacher') workspace.querySelector('#tracker').innerHTML = tracker();
    else if (!workspace.contains(document.activeElement) || document.activeElement.id === 'entry-picker') render();
  });
  render();
})();
