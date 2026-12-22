(function () {
  'use strict';
  const C = SkyCore, KEY = 'skyclass-v1', UIKEY = 'skyclass-ui';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const top = $('#top'), app = $('#app'), tabs = $('#tabs'), dlg = $('#dlg'), fx = $('#fx');

  let state, ui = { role: null, tab: 'board', who: null, skill: 'help' };
  try { state = C.normalize(JSON.parse(localStorage.getItem(KEY))); } catch { state = C.emptyState(); }
  try { Object.assign(ui, JSON.parse(localStorage.getItem(UIKEY)) || {}); } catch { /* first visit */ }
  let last = null, wheelUsed = {}, wheelRot = 0, wheelPick = null, player = null, stopGame = null;
  const selectedLearners = new Set();
  let lastSharedAward = null, awardPending = false, retryAward = null;
  const libraryView = { query: '', kind: '', showHidden: false };
  let schoolDecks = null;
  let prepRun = null;
  const wonAt = {}; // class id -> goal already reached, so the party plays once
  const timer = { left: 300, total: 300, end: 0, tick: null };

  // Online mode is optional: without config.js values (or if the library fails to load) everything stays on this device.
  const cfg = window.SKY_CONFIG || {};
  const sb = window.supabase && cfg.supabaseUrl && cfg.supabaseKey ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey) : null;
  const cloud = { user: null, school: null, shared: [], base: null, rev: 0, status: '', codes: [], res: {}, moods: {}, logins: [], pins: [], fails: [], users: [], avatars: {}, coteachers: [], notes: [] };
  const staffReady = () => Boolean(cloud.user && cloud.school && cloud.base);
  const linkedPoints = c => C.isClassGroveClass(c);
  const signInActions = new Set(['home','enter','signup','pinback','pinkey','pinclear','rosterout','rosterpick','classpick','notme']);
  const signInForms = new Set(['signin','famcode','classlogin','userlogin']);
  const familyActions = new Set(['tab','game','libopen','closedlg','play','pprev','pnext','answer','vote','notephoto','readstory','backmission','mission','station','setplay','mood','moodagain','refreshfamily','choosephoto','cameraopen','cameracancel','camerasnap','camerause']);
  let famExtra = null; // photo, username and notes for the child a code or username opened
  const PIN_PICS = ['🐶', '🐱', '🦊', '🐼', '🐸', '🐵', '🦁', '🐰'];
  let roster = null, pinFor = null, pinTyped = ''; // iPad login in progress
  let fam = null, famCode = null, syncT; // fam: the read-only school a family code unlocked; famCode stays in memory only
  let familyRequest = 0, familyDay = '', familyBook = [], familyBookError = false;
  let cameraRun = null;
  const noteCaptures = new WeakMap();

  function saveLocal() {
    try {
      if (staffReady()) localStorage.setItem(KEY, JSON.stringify(state));
      if (staffReady() || ui.role !== 'teacher') localStorage.setItem(UIKEY, JSON.stringify(ui));
    }
    catch { toast('This device is out of storage. Download a backup from Classes now.'); }
  }
  function save() { if (!staffReady() || ui.role !== 'teacher') return; ui.dirty = true; saveLocal(); setStatus('Saving…'); clearTimeout(syncT); syncT = setTimeout(push, 1200); }
  const S = () => ui.role !== 'teacher' ? fam || C.emptyState() : state;
  const cls = () => S().classes.find(c => c.id === S().activeClass) || null;
  const student = () => { const c = cls(); return !c ? null : S() === fam ? c.students[0] || null : c.students.find(s => s.id === ui.who) || null; };
  const hash = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) >>> 0; return h; };
  const ANIMALS = ['🦊', '🐼', '🐯', '🐸', '🦉', '🐙', '🦄', '🐨', '🐧', '🦁', '🐰', '🐢', '🦋', '🐬', '🐝', '🦕'];
  // A child's photo if there is one (only ever a validated data: image), otherwise their animal.
  const photoOf = sid => cloud.avatars[sid] || (famExtra && fam && fam.classes[0] && fam.classes[0].students[0] && fam.classes[0].students[0].id === sid ? famExtra.avatar : null);
  const avatar = st => { const p = photoOf(st.id); return p && /^data:image\/(jpeg|png|webp);base64,/.test(p) ? `<span class="ava photo" style="--h:${hash(st.id) % 360}"><img src="${esc(p)}" alt=""></span>` : `<span class="ava" style="--h:${hash(st.id) % 360}">${ANIMALS[hash(st.name) % ANIMALS.length]}</span>`; };
  const niceDate = d => new Date(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3200); }
  function burst(el, text = '⭐') {
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = el.getBoundingClientRect();
    for (let i = 0; i < 6; i++) {
      const s = document.createElement('span');
      s.textContent = text; s.className = 'spark';
      s.style.left = r.left + r.width / 2 + 'px'; s.style.top = r.top + r.height / 2 + 'px';
      s.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px'); s.style.setProperty('--dy', (-60 - Math.random() * 110) + 'px');
      s.addEventListener('animationend', () => s.remove()); fx.appendChild(s);
    }
  }
  function party() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i = 0; i < 44; i++) {
      const s = document.createElement('span');
      s.textContent = '🎉⭐🎈✨🌈'.match(/\p{Extended_Pictographic}/gu)[i % 5]; s.className = 'confetti';
      s.style.left = Math.random() * 100 + 'vw'; s.style.animationDelay = Math.random() * .9 + 's'; s.style.fontSize = 1.2 + Math.random() * 1.6 + 'rem';
      s.addEventListener('animationend', () => s.remove()); fx.appendChild(s);
    }
  }
  function enterAnim() { app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter'); }
  function endGame() { if (stopGame) { stopGame(); stopGame = null; } }
  function openDlg(html, kind = '') { stopPhoto(); dlg.className = kind; dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
  function closeDlg() { stopPhoto(); endGame(); if (dlg.open) dlg.close(); player = null; }

  /* ---------- shared pieces ---------- */
  const CLOUDS = '<i class="cloud c1"></i><i class="cloud c2"></i><i class="cloud c3"></i>';
  const KITE = '<span class="rocket">🚀</span>';
  const stringPath = lift => { const x = 30 + lift * 45 + 3, y = 70 - lift * 58 + 14; return `M6,100 Q${x * .45},${y + 34} ${x},${y}`; };
  function skyText(c) {
    const total = C.classTotal(c), g = c.goal;
    return total >= g.target ? `<h2>Goal reached: ${esc(g.reward)}!</h2><p>${total} stars together. Set the next goal when you are ready.</p>`
      : `<h2>${g.target - total} stars to ${esc(g.reward)}</h2><p>${esc(c.name)} has ${total} of ${g.target} stars. Every star fuels the rocket.</p>`;
  }
  function skyHTML(c, canEdit) {
    const lift = Math.min(1, C.classTotal(c) / c.goal.target); wonAt[c.id] = lift >= 1;
    return `<section class="sky${lift >= 1 ? ' won' : ''}" id="sky" style="--lift:${lift}">${CLOUDS}<i class="rainbow"></i>
      <svg class="string" viewBox="0 0 100 100" preserveAspectRatio="none"><path id="kstring" d="${stringPath(lift)}"/></svg>
      <div class="kite">${KITE}</div><div class="skytext" id="skytext">${skyText(c)}</div>
      ${canEdit ? '<button class="pill" data-act="goal">Change goal</button>' : ''}</section>`;
  }
  function refreshSky(c) {
    const sky = $('#sky'); if (!sky) return;
    const lift = Math.min(1, C.classTotal(c) / c.goal.target);
    sky.style.setProperty('--lift', lift); sky.classList.toggle('won', lift >= 1); $('#kstring').setAttribute('d', stringPath(lift)); $('#skytext').innerHTML = skyText(c);
  }
  const postsHTML = (c, canDelete) => c.posts.length ? c.posts.slice().reverse().map(p => `<article class="post ${p.kind}">
      <span class="tag">${{ homework: '📝 Homework', classwork: '📚 Classwork', news: '📣 News' }[p.kind]}</span>
      <p>${esc(p.text).replace(/\n/g, '<br>')}</p>
      <small>${niceDate(p.day ? p.day+'T12:00' : p.t)}${p.teacher ? ' · '+esc(p.teacher) : ''}${p.due ? ', due ' + niceDate(p.due + 'T12:00') : ''}</small>
      ${canDelete ? `<button class="x" data-act="delpost" data-id="${esc(p.id)}" aria-label="Delete post">✕</button>` : ''}</article>`).join('')
    : '<p class="empty">Nothing posted yet.</p>';
  const badgesHTML = pts => C.BADGES.map(b => `<span class="badge ${pts >= b.at ? 'got' : ''}" title="${b.at} stars"><b>${b.icon}</b>${esc(b.label)}<small>${b.at}</small></span>`).join('');

  /* ---------- chrome ---------- */
  const TABS = {
    teacher: [['today', '☀️', 'Today'], ['board', '⭐', 'Points'], ['attend', '✅', 'Attendance'], ['lessons', '📖', 'Lessons'], ['library', '📚', 'Library'], ['prep', '✨', 'AI Prep'], ['tools', '🎡', 'Tools'], ['games', '🎮', 'Games'], ['practice', '🎯', 'Practice'], ['sites', '🧭', 'Fun sites'], ['news', '📣', 'News'], ['setup', '⚙️', 'Classes']],
    student: [['today', '☀️', 'Today'], ['me', '🌟', 'My stars'], ['practice', '🎯', 'Practice'], ['games', '🎮', 'Games'], ['lessons', '📖', 'Lessons'], ['library', '📚', 'Library'], ['news', '📝', 'Daily book']],
    parent: [['today', '📘', 'Today'], ['news', '📝', 'Daily book'], ['progress', '🌱', 'Progress']],
  };
  function render() {
    if (cameraRun && app.contains(cameraRun.controls)) stopPhoto();
    document.body.dataset.role = ui.role || 'home';
    if (!ui.role) { top.innerHTML = tabs.innerHTML = ''; app.innerHTML = homeHTML(); return; }
    if (ui.role === 'teacher' && !staffReady()) {
      top.innerHTML = '<button class="brand" data-act="home">🚀 Skyclass</button>';
      tabs.innerHTML = '';
      app.innerHTML = cloud.user ? '<section class="panel"><h2>Opening your school</h2><p id="sync" role="status">'+esc(cloud.status || 'Checking access…')+'</p><button class="pill" data-act="signout">Sign out</button></section>' : accountHTML(null);
      return;
    }
    const list = TABS[ui.role]; if (list.length && !list.some(t => t[0] === ui.tab)) ui.tab = list[0][0];
    const groups = new Map();
    if (ui.role === 'teacher') for (const c of state.classes) {
      const group = c.school || (linkedPoints(c) && c.name.includes(' · ') ? c.name.split(' · ')[0] : 'My Skyclass classes');
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(c);
    }
    const picker = groups.size ? `<label class="pick"><span class="sr">School and class</span><select data-change="class">${Array.from(groups, ([group, classes]) => `<optgroup label="${esc(group)}">${classes.map(c => `<option value="${esc(c.id)}" ${c.id === state.activeClass ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('')}</select></label>` : '';
    top.innerHTML = `<button class="brand" data-act="home">🚀 Skyclass</button>${picker}<button class="pill" data-act="home">Switch view</button>`;
    tabs.innerHTML = (ui.role === 'teacher' || fam ? list : []).map(([id, ic, label]) => `<button data-act="tab" data-tab="${id}" ${ui.tab === id ? 'aria-current="page"' : ''}><span aria-hidden="true">${ic}</span>${label}</button>`).join('');
    app.innerHTML = ui.role === 'teacher' ? teacherHTML() : ui.role === 'student' ? studentHTML() : parentHTML();

    if(ui.role==='teacher' && cls()){
      const c=cls(), ids=Array.from({length:8},(_,i)=>'gb26-'+i),active=ids.every(id=>c.assign.some(a=>a.id===id))
      const panel=document.createElement('details')
      panel.className='panel'
      panel.innerHTML='<summary>🍪 Cookie Escape · '+esc(c.name)+' · '+(active?'Results':'Activate')+'</summary><p><a href="/gingerbread">Open games</a> · <a href="/gingerbread-book">Download story + 16 games (PPTX)</a> · One star for completion and one for 4/5 or higher. Adventure points stay separate.</p>'
      const button=document.createElement('button')
      button.textContent=active?'Refresh results':'Activate for this class'
      const box=document.createElement('div');box.style.overflow='auto'
      panel.append(button,box);app.prepend(panel)
      const groupClasses=state.classes.filter(k=>/60[0-9](?![0-9])/.test(k.name)&&/da[ -]?zhu|大竹/i.test((k.school||'')+' '+k.name)&&k.assign.length<=80&&!k.assign.some(a=>a.id==='gb26-0'))
      if(groupClasses.length&&isOwner()){
        const all=document.createElement('button')
        all.textContent='Activate Dazhu · '+groupClasses.map(k=>k.name).join(', ')
        all.onclick=()=>{for(const k of groupClasses)for(const id of ids)k.assign.push({id,setId:'gb26',game:'flash',due:'',t:Date.now()});save();render()}
        panel.append(all)
      }
      button.onclick=async()=>{
        if(cls()!==c||ui.role!=='teacher')return
        if(!active){
          if(c.assign.length>80)return toast('Assignment limit reached.')
          ids.forEach(id=>{if(!c.assign.some(a=>a.id===id))c.assign.push({id,setId:'gb26',game:'flash',due:'',t:Date.now()})})
          save();render();return
        }
        button.disabled=true
        const {data,error}=await sb.from('sky_results').select('student_id,assign_id,best').eq('class_id',c.id).eq('owner',cloud.school).in('assign_id',ids)
        button.disabled=false
        if(error){box.textContent=error.message;return}
        box.innerHTML='<p>1 Escape · 2 Sound · 3 Pirate · 4 Factory · 5 Detective · 6 Voice · 7 Defense · 8 Tug</p><table><tr><th>Student</th>'+ids.map((_,j)=>'<th>M'+(j+1)+'</th>').join('')+'<th>✓ / ✗</th><th>★ /16</th></tr>'+c.students.map(st=>{
          let pts=0,good=0,wrong=0
          let cells=ids.map(id=>{let v=data.find(r=>r.assign_id===id&&r.student_id===st.id)?.best||0,n=Math.floor(v/32),a=(v%32).toString(2).split('1').length-1,k=n===5?1+(a>=4):0;good+=a;wrong+=n-a;pts+=k;return '<td style="white-space:nowrap;padding:8px">'+(v?Array.from({length:5},(_,j)=>j>=n?'·':v&(1<<j)?'✓':'✗').join('')+' '+k+'★':'—')+'</td>'}).join('')
          return '<tr><td>'+esc(st.name)+'</td>'+cells+'<td>'+good+' / '+wrong+'</td><td>'+pts+'</td></tr>'
        }).join('')+'</table>'
      }
      panel.ontoggle=()=>{if(panel.open&&active)button.click()}
    }else if(ui.role==='student'&&fam&&cls()?.assign.some(a=>a.id==='gb26-0')) app.insertAdjacentHTML('afterbegin','<a href="/gingerbread">🍪 Cookie Escape · 薑餅大冒險</a>')
    if(ui.role==='teacher' && cls()){
      const c=cls(), ids=Array.from({length:8},(_,i)=>'eve26-'+i),active=ids.every(id=>c.assign.some(a=>a.id===id))
      const panel=document.createElement('details')
      panel.className='panel'
      panel.innerHTML='<summary>🎄 Christmas Eve Missions · '+esc(c.name)+' · '+(active?'Results':'Activate')+'</summary><p><a href="/christmas-eve">Open games</a> · <a href="/christmas-eve-book">Download story + 8 games (PPTX)</a> · One star for completion and one for 4/5 or higher. Adventure points stay separate.</p>'
      const button=document.createElement('button')
      button.textContent=active?'Refresh results':'Activate for this class'
      const box=document.createElement('div');box.style.overflow='auto'
      panel.append(button,box);app.prepend(panel)
      const groupClasses=state.classes.filter(k=>/60[0-9](?![0-9])/.test(k.name)&&/da[ -]?zhu|大竹/i.test((k.school||'')+' '+k.name)&&k.assign.length<=80&&!k.assign.some(a=>a.id==='eve26-0'))
      if(groupClasses.length&&isOwner()){
        const all=document.createElement('button')
        all.textContent='Activate Dazhu · '+groupClasses.map(k=>k.name).join(', ')
        all.onclick=()=>{for(const k of groupClasses)for(const id of ids)k.assign.push({id,setId:'eve26',game:'flash',due:'',t:Date.now()});save();render()}
        panel.append(all)
      }
      button.onclick=async()=>{
        if(cls()!==c||ui.role!=='teacher')return
        if(!active){
          if(c.assign.length>80)return toast('Assignment limit reached.')
          ids.forEach(id=>{if(!c.assign.some(a=>a.id===id))c.assign.push({id,setId:'eve26',game:'flash',due:'',t:Date.now()})})
          save();render();return
        }
        button.disabled=true
        const {data,error}=await sb.from('sky_results').select('student_id,assign_id,best').eq('class_id',c.id).eq('owner',cloud.school).in('assign_id',ids)
        button.disabled=false
        if(error){box.textContent=error.message;return}
        box.innerHTML='<p>1 Sleigh · 2 Listening · 3 Gifts · 4 Writing · 5 Detective · 6 Speaking · 7 Rescue · 8 Tug</p><table><tr><th>Student</th>'+ids.map((_,j)=>'<th>M'+(j+1)+'</th>').join('')+'<th>✓ / ✗</th><th>★ /16</th></tr>'+c.students.map(st=>{
          let pts=0,good=0,wrong=0
          let cells=ids.map(id=>{let v=data.find(r=>r.assign_id===id&&r.student_id===st.id)?.best||0,n=Math.floor(v/32),a=(v%32).toString(2).split('1').length-1,k=n===5?1+(a>=4):0;good+=a;wrong+=n-a;pts+=k;return '<td style="white-space:nowrap;padding:8px">'+(v?Array.from({length:5},(_,j)=>j>=n?'·':v&(1<<j)?'✓':'✗').join('')+' '+k+'★':'—')+'</td>'}).join('')
          return '<tr><td>'+esc(st.name)+'</td>'+cells+'<td>'+good+' / '+wrong+'</td><td>'+pts+'</td></tr>'
        }).join('')+'</table>'
      }
      panel.ontoggle=()=>{if(panel.open&&active)button.click()}
    }else if(ui.role==='student'&&fam&&cls()?.assign.some(a=>a.id==='eve26-0')) app.insertAdjacentHTML('afterbegin','<a href="/christmas-eve">🎄 Christmas Eve Missions · 平安夜任務</a>')
    if (ui.role === 'teacher' && ui.tab === 'tools') paintTimer();
  }

  const CLASSGROVE = 'https://shafiphysika.github.io/point-party/';
  const todayAction = (page, icon, title, detail) => `<button type="button" class="today-action" data-act="tab" data-tab="${page}"><span class="today-icon" aria-hidden="true">${icon}</span><span><strong>${title}</strong><small>${detail}</small></span><span class="today-arrow" aria-hidden="true">→</span></button>`;
  const openedClass = c => `<span class="today-class">${esc(c.name)}</span>`;
  const dayLabel = () => new Intl.DateTimeFormat(undefined, {weekday:'long', month:'long', day:'numeric'}).format(new Date());
  function latestPosts(c, kind, limit) {
    return c.posts.filter(p => p.kind === kind && p.t <= Date.now()).sort((a,b) => b.t-a.t).slice(0,limit);
  }
  function todayPosts(rows, empty) {
    return rows.length ? rows.map(p => `<article class="today-post"><p>${esc(p.text)}</p><small>Posted ${esc(niceDate(p.t))}${p.due ? ' · Due '+esc(niceDate(p.due+'T12:00')) : ''}</small></article>`).join('') : `<p class="today-muted">${empty}</p>`;
  }
  function latestFamilyHomework(c, limit) {
    const synced = familyBook.filter(e=>e.homework).map(e=>({text:e.homework,t:Date.parse(e.entry_date+'T12:00'),due:e.homework_due}));
    return [...latestPosts(c,'homework',limit), ...synced].sort((a,b)=>b.t-a.t).slice(0,limit);
  }
  function dailyBook(c, s) {
    const today = C.today();
    const postDay = p => p.day || C.today(new Date(p.t));
    const validDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && d <= today;
    const days = [...new Set([today, ...familyBook.map(e=>e.entry_date), ...c.posts.map(postDay),
      ...Object.keys(c.attendance), ...Object.keys(c.checkin), ...s.log.map(l=>C.today(new Date(l.t))),
      ...Object.values(c.results).map(r=>r[s.id]?.t).filter(Boolean).map(t=>C.today(new Date(t)))])]
      .filter(validDay).sort().reverse();
    const day = days.includes(familyDay) ? familyDay : today;
    const entries = familyBook.filter(e=>e.entry_date === day);
    const posts = c.posts.filter(p=>postDay(p) === day);
    const attendance = c.attendance[day]?.[s.id];
    const awards = s.log.filter(l=>C.today(new Date(l.t)) === day);
    const practice = c.assign.map(a=>({ label: a.pack ? packById(a.pack)?.title : setById(a.setId)?.title, result: c.results[a.id]?.[s.id] }))
      .filter(x=>x.result?.t && C.today(new Date(x.result.t)) === day);
    const field = (title, value) => value ? `<div><h3>${title}</h3><p class="book-text">${esc(value)}</p></div>` : '';
    return `<section class="today-panel daily-book"><div class="bar"><h2>Daily Communication Book</h2><button class="pill" data-act="refreshfamily">Refresh</button></div>
      <p>Check what to write in your paper communication book, and see your progress for each recorded class day.</p>
      <label>Class date<select data-change="family-day">${days.map(d=>`<option value="${d}" ${d === day ? 'selected' : ''}>${d === today ? 'Today · ' : ''}${esc(niceDate(d+'T12:00'))}</option>`).join('')}</select></label>
      ${familyBookError ? '<p role="status">ClassGrove updates could not be loaded. Tap Refresh to try again.</p>' : ''}
      ${entries.map(e=>`<article class="today-post daily-entry"><header>${e.teacher_name ? esc(e.teacher_name) : 'Class update'}${e.textbook ? ' · '+esc(e.textbook) : ''}</header><div class="today-columns">${field('Classwork / 上課進度',e.classwork)}${field('Homework / 家庭作業',e.homework)}${field('Notes and events / 備註',e.reminders)}</div>${e.homework_due ? `<small>Homework due ${esc(niceDate(e.homework_due+'T12:00'))}</small>` : ''}</article>`).join('')}
      ${posts.length ? `<div class="posts">${postsHTML({posts},false)}</div>` : entries.length ? '' : '<p class="empty">No classwork, homework or news posted for this date.</p>'}
      <h3>Progress for this day</h3><p><strong>Attendance</strong> · ${{p:'Present',l:'Late',a:'Away'}[attendance] || 'No mark recorded'}</p>
      ${awards.length ? `<ul class="log">${awards.slice().reverse().map(l=>`<li><b>${l.d > 0 ? '+' : ''}${l.d}</b> ${esc(l.r || 'Stars')}</li>`).join('')}</ul>` : '<p class="today-muted">No star activity recorded for this date.</p>'}
      ${practice.length ? `<ul class="log">${practice.map(x=>`<li>${esc(x.label || 'Practice')} · Best ${x.result.best} of ${x.result.total}</li>`).join('')}</ul>` : ''}
      </section>`;
  }
  function teacherToday(c) {
    if (!c) return `<section class="today-hero today-teacher"><div><small>${esc(dayLabel())}</small><h1>Today</h1><p>Open your classes to set up your teaching day.</p></div><span class="today-planet" aria-hidden="true">🪐</span></section><div class="today-actions">${todayAction('setup','🏫','Open Classes','Create or choose a class')}${todayAction('lessons','📖','Prepare a lesson','Open your lesson library')}</div>`;
    const marked = c.students.filter(s => (c.attendance[C.today()] || {})[s.id]).length;
    const homework = latestPosts(c,'homework',1);
    return `<section class="today-hero today-teacher"><div><small>${esc(dayLabel())}</small><h1>Today</h1>${openedClass(c)}<p>${c.students.length ? 'Your class tools are ready.' : 'This class is ready for students.'}</p></div><span class="today-planet" aria-hidden="true">🪐</span></section>
      <div class="today-actions" aria-label="Teaching shortcuts">
      ${c.students.length ? todayAction('board','⭐','Quick points',`${C.classTotal(c)} class stars`) + todayAction('attend','✅','Take attendance',`${marked} of ${c.students.length} marked today`) : linkedPoints(c) ? `<a class="today-action" href="${CLASSGROVE}" target="_blank" rel="noopener"><span class="today-icon" aria-hidden="true">🏫</span><span><strong>Add students</strong><small>Open your class in ClassGrove</small></span><span class="today-arrow" aria-hidden="true">↗</span></a>` : todayAction('setup','🏫','Add students','Open the class list')}
      ${todayAction('lessons','📖','Lessons','Prepare or present a lesson')}${todayAction('prep','✨','AI Prep','Draft a quiz, lesson or activity')}${todayAction('library','📚','Library','Find a teaching resource')}${todayAction('news','📝','Homework and news','Read or post an update')}</div>
      <div class="today-columns"><section class="today-panel"><h2>Latest homework</h2>${todayPosts(homework,'No homework posted in Skyclass yet.')}</section>${linkedPoints(c) ? `<section class="today-panel today-book"><h2>Daily Communication Book</h2><p>Write classwork, homework and reminders for families in your ClassGrove teacher overview.</p><a class="pill" href="${CLASSGROVE}" target="_blank" rel="noopener">Open ClassGrove ↗</a></section>` : ''}</div>`;
  }
  function studentToday(c,s) {
    const count = c.assign.filter(a => (a.pack ? packById(a.pack) : setById(a.setId)) && !resultFor(c,a.id,s.id)).length;
    const next = C.nextBadge(s.points);
    return `<section class="today-hero today-student"><div><small>${esc(dayLabel())}</small><h1>Hi, ${esc(s.name.split(' ')[0])}!</h1>${openedClass(c)}<p>${count ? 'Ready for your next mission?' : 'Ready to play and learn?'}</p></div><span class="today-planet" aria-hidden="true">🚀</span></section>
      <div class="today-actions" aria-label="Learning shortcuts">${todayAction('practice','🎯','My practice',count ? `${count} ${count===1?'activity':'activities'} to try` : 'Open practice and story missions')}${todayAction('me','⭐','My stars',`${s.points} stars${next ? ' · Next badge: '+next.label : ''}`)}${todayAction('news','📝','Homework','See what to do at home')}${todayAction('games','🎮','Class games','Pick a game to play')}</div>
      <section class="today-panel"><h2>Latest homework</h2>${todayPosts(latestFamilyHomework(c,1),'No homework posted yet.')}</section><button class="pill today-signout" data-act="notme">Sign out</button>`;
  }
  function parentToday(c,s) {
    return `<div class="today-family"><section class="today-hero today-parent"><div><small>${esc(dayLabel())}</small><h1>Today with ${esc(s.name)}</h1>${openedClass(c)}</div><button class="pill" data-act="notme">Sign out</button></section>
      <div class="today-columns"><section class="today-panel"><h2>Latest homework</h2>${todayPosts(latestFamilyHomework(c,3),'No homework posted yet.')}</section>
      <section class="today-panel today-book"><h2>Daily Communication Book</h2><p>See dated classwork, homework, teacher notes and your child’s progress.</p><button class="pill" data-act="tab" data-tab="news">Open daily book →</button> <a class="pill" href="${CLASSGROVE}#family" target="_blank" rel="noopener">ClassGrove and LINE ↗</a></section></div>
      <div class="today-columns"><section class="today-panel"><h2>Class news</h2>${todayPosts(latestPosts(c,'news',2),'No class news posted yet.')}</section><section class="today-panel"><h2>Learning progress</h2><p><strong>${s.points}</strong> stars earned</p><button class="pill" data-act="tab" data-tab="progress">See attendance, badges and practice →</button></section></div></div>`;
  }
  function homeHTML() {
    return `<section class="hero sky" style="--lift:.95">${CLOUDS}
      <svg class="string" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${stringPath(.95)}"/></svg><div class="kite">${KITE}</div>
      <i class="sun"></i><span class="balloon b1">🛸</span><span class="balloon b2">🛰️</span><span class="balloon b3">👾</span><i class="hill h1"></i><i class="hill h2"></i>
      <div class="herotext"><h1 aria-label="Skyclass">${[...'Skyclass'].map((ch, i) => `<span style="--i:${i}">${ch}</span>`).join('')}</h1><p>Mission control for your class: stars, lessons and games. Who is on board?</p></div>
      <div class="doors">
        <button data-act="enter" data-role="teacher"><span>🧑‍🏫</span><b>Teacher</b><small>Command the mission</small></button>
        <button data-act="enter" data-role="student"><span>🎒</span><b>Student</b><small>Check my stars, play and learn</small></button>
        <button data-act="enter" data-role="parent"><span>👪</span><b>Parent</b><small>Follow my child on the journey</small></button>
      </div><p class="devnote">Sign in to open your classroom or your child’s page.</p></section>`;
  }

  /* ---------- teacher ---------- */
  function teacherHTML() {
    const c = cls();
    if (ui.tab === 'today') return teacherToday(c);
    if (ui.tab === 'prep') return teacherPrep();
    if (ui.tab === 'setup' || (!c && !['sites', 'lessons', 'games', 'library', 'practice'].includes(ui.tab))) return setupHTML(c);
    if (ui.tab === 'practice') return practiceHTML(true);
    if (ui.tab === 'sites') return sitesHTML();
    if (ui.tab === 'games') return gamesHTML();
    if (ui.tab === 'library') return libraryHTML(true);
    if (ui.tab === 'lessons') return lessonsHTML(true);
    if (!c.students.length && ui.tab !== 'news') return `<section class="panel"><h2>${esc(c.name)}</h2><p>No students yet.</p>${c.map ? `<a class="pill" href="${esc(c.map)}" target="_blank" rel="noopener noreferrer">Tung Hsing Branch map ↗</a>` : ''}${linkedPoints(c) ? ' <a class="btn" href="https://shafiphysika.github.io/point-party/" target="_blank" rel="noopener">Add students in ClassGrove ↗</a>' : ' <button class="pill" data-act="tab" data-tab="setup">Add students</button>'}</section>`;
    if (ui.tab === 'board') return boardHTML(c);
    if (ui.tab === 'attend') return attendHTML(c);
    if (ui.tab === 'tools') return toolsHTML(c);
    return `<h2 class="h">News and homework for ${esc(c.name)}</h2>
      <form class="panel form" data-form="post"><label>Type<select name="kind"><option value="news">News</option><option value="classwork">Classwork</option><option value="homework">Homework</option></select></label>
      <label>Class date<input type="date" name="day" value="${C.today()}" required></label>
      <label>Due date (homework)<input type="date" name="due"></label>
      <label class="wide">Message<textarea name="text" rows="3" maxlength="2000" required placeholder="Bring your library book on Thursday."></textarea></label>
      <button class="btn">Post to class</button></form><div class="posts">${postsHTML(c, true)}</div>`;
  }
  function studentDisplayId(c, s) {
    const prefix = c.id + '-';
    const seat = s.id.startsWith(prefix) ? s.id.slice(prefix.length) : '';
    return linkedPoints(c) && /^[1-9]\d?$/.test(seat) ? seat.padStart(2, '0') : s.id;
  }
  const studentIdBadge = (c, s) => `<span class="student-id" aria-label="Student ID ${esc(studentDisplayId(c, s))}">ID ${esc(studentDisplayId(c, s))}</span>`;
  function boardHTML(c) {
    const skill = C.SKILLS.find(s => s.id === ui.skill) || C.SKILLS[0];
    if (linkedPoints(c)) return `${skyHTML(c, true)}
      <section class="panel linked-stars"><div><h2>${esc(c.name)} · Quick points</h2><p>Tap a student for ${esc(skill.label)}, or select several. Awards save to ClassGrove.</p></div><button class="pill" data-act="refreshpoints">Refresh stars</button></section>
      <div class="skills" role="group" aria-label="Reason for the star">${C.SKILLS.map(s => `<button data-act="skill" data-id="${s.id}" aria-pressed="${s.id === skill.id}">${s.icon} ${s.label} <b>+${s.points}</b></button>`).join('')}</div>
      <div class="bar quick-awards"><button class="btn" data-act="giveall" ${awardPending ? 'disabled' : ''}>Everyone +1</button><button class="pill" data-act="giveselected" ${!selectedLearners.size || awardPending ? 'disabled' : ''}>Award selected (${selectedLearners.size})</button><button class="pill" data-act="undo" ${lastSharedAward?.classId !== c.id || awardPending ? 'disabled' : ''}>Undo last award</button>${retryAward?.request.p_class === c.id ? `<button class="pill" data-act="retryshared" ${awardPending ? "disabled" : ""}>Retry last save</button>` : ""}<span id="award-status" role="status"></span></div>
      <div class="cards">${c.students.map(s => `<div class="card" data-sid="${esc(s.id)}"><button class="give" data-act="give" data-sid="${esc(s.id)}" ${awardPending ? 'disabled' : ''} aria-label="Award ${esc(s.name)}, student ID ${esc(studentDisplayId(c, s))}">${avatar(s)}<span class="nm">${esc(s.name)}</span>${studentIdBadge(c,s)}<span class="pts">${s.points}</span></button><label class="award-select"><input type="checkbox" data-change="award-selection" value="${esc(s.id)}" ${selectedLearners.has(s.id) ? 'checked' : ''} aria-label="Select ${esc(s.name)}"> Select</label><button class="prof" data-act="profile" data-sid="${esc(s.id)}" aria-label="${esc(s.name)}: photo and notes">📝</button></div>`).join('')}</div>`;
    return `${skyHTML(c, true)}
      <div class="skills" role="group" aria-label="Reason for the star">${C.SKILLS.map(s => `<button data-act="skill" data-id="${s.id}" aria-pressed="${s.id === skill.id}">${s.icon} ${s.label} <b>+${s.points}</b></button>`).join('')}</div>
      <div class="bar"><p>Tap a student to give <b>${skill.icon} ${skill.label}</b>.</p><button class="pill" data-act="giveall">Whole class +1</button><button class="pill" data-act="undo" ${last ? '' : 'disabled'}>Undo</button></div>
      <div class="cards">${c.students.map((s, i) => `<div class="card" style="--h:${hash(s.id) % 360};--i:${i}" data-sid="${esc(s.id)}">
        <button class="give" data-act="give" data-sid="${esc(s.id)}" aria-label="Give ${esc(s.name)} a star, student ID ${esc(studentDisplayId(c, s))}">${avatar(s)}<span class="nm">${esc(s.name)}</span>${studentIdBadge(c,s)}<span class="pts">${s.points}</span></button>
        <button class="minus" data-act="take" data-sid="${esc(s.id)}" aria-label="Take 1 star from ${esc(s.name)}">−</button>
        <button class="prof" data-act="profile" data-sid="${esc(s.id)}" aria-label="${esc(s.name)}: photo and notes">📝</button></div>`).join('')}</div>`;
  }
  function attendHTML(c) {
    const day = C.today(), rec = c.attendance[day] || {};
    const n = v => c.students.filter(s => rec[s.id] === v).length;
    const moods = c.students.map(s => [s, moodOf(c, s.id, day)]).filter(x => x[1]), care = moods.filter(x => x[1] <= 2).map(x => x[0].name);
    return `<h2 class="h">Attendance, ${niceDate(Date.now())}</h2>
      <div class="bar"><p><b>${n('p')}</b> present, <b>${n('l')}</b> late, <b>${n('a')}</b> away, <b>${c.students.length - n('p') - n('l') - n('a')}</b> not marked</p><button class="pill" data-act="allhere">Mark everyone present</button></div>
      <section class="panel moodbar"><div><h3>Morning check-in</h3><p>${moods.length} of ${c.students.length} checked in today${moods.length ? ': ' + [5, 4, 3, 2, 1].map(v => `${C.MOODS[v][0]} ${moods.filter(x => x[1] === v).length}`).join('  ') : '.'}</p>
        ${care.length ? `<p class="care">💛 Check on: ${care.map(esc).join(', ')}</p>` : ''}</div><button class="btn" data-act="kiosk">Open check-in for the class</button></section>
      <div class="rows">${c.students.map(s => `<div class="row">${avatar(s)}<span class="nm">${esc(s.name)}</span>${moodOf(c, s.id, day) ? `<span class="mood" title="${C.MOODS[moodOf(c, s.id, day)][1]}">${C.MOODS[moodOf(c, s.id, day)][0]}</span>` : ''}<span class="seg">
        ${[['p', 'Present'], ['l', 'Late'], ['a', 'Away']].map(([v, l]) => `<button data-act="mark" data-sid="${esc(s.id)}" data-v="${v}" class="m-${v}" aria-pressed="${rec[s.id] === v}">${l}</button>`).join('')}</span></div>`).join('')}</div>`;
  }
  function lessonsHTML(teacher) {
    return `<div class="bar"><h2 class="h">${teacher ? 'Interactive lessons' : 'Play a lesson'}</h2>${teacher ? '<button class="btn" data-act="newlesson">Write a lesson</button>' : ''}</div>
      <div class="lessons">${S().lessons.map(l => { const q = l.slides.filter(s => s.type !== 'info').length; return `<article class="lesson" style="--h:${hash(l.title) % 360}">
        <span class="big">${esc(l.slides.find(s => s.emoji)?.emoji || '📖')}</span><h3>${esc(l.title)}</h3>
        <p>${esc(l.subject || 'Lesson')}: ${l.slides.length} slides, ${q} question${q === 1 ? '' : 's'}</p>
        <button class="btn" data-act="play" data-id="${esc(l.id)}">${teacher ? 'Present' : 'Play'}</button>
        ${teacher ? `<button class="x" data-act="dellesson" data-id="${esc(l.id)}" aria-label="Delete ${esc(l.title)}">✕</button>` : ''}</article>`; }).join('') || '<p class="empty">No lessons yet.</p>'}</div>`;
  }
  function toolsHTML(c) {
    return `<div class="tools">
      <section class="panel"><h2 class="h">Name wheel</h2><p>Everyone here today gets a turn before anyone repeats.</p>${wheelHTML(c)}
        <button class="btn" data-act="spin">Spin</button><div id="wheelout" class="out" aria-live="polite"></div></section>
      <section class="panel"><h2 class="h">Timer</h2><div class="ring" id="ring"><span id="clock">5:00</span></div>
        <div class="chips">${[1, 2, 5, 10, 15].map(m => `<button data-act="tset" data-m="${m}">${m} min</button>`).join('')}</div>
        <div class="chips"><button class="btn" data-act="tgo" id="tgo">Start</button><button class="pill" data-act="treset">Reset</button></div></section>
      <section class="panel"><h2 class="h">Group maker</h2><form data-form="groups" class="inline"><label>Groups <input type="number" name="n" min="2" max="12" value="4"></label><button class="btn">Make groups</button></form><div id="groupsout" class="groups"></div></section>
      <section class="panel"><h2 class="h">Dice</h2><div id="dice" class="dice"><span>⚄</span><span>⚂</span></div><button class="btn" data-act="roll">Roll</button></section>
      ${raceHTML(c)}</div>`;
  }
  const RACE_COLORS = [190, 320, 45, 140, 265, 15];
  const raceOf = c => c.race || { teams: [{ name: 'Rockets', score: 0 }, { name: 'Comets', score: 0 }], target: 20 };
  function raceHTML(c) {
    const r = raceOf(c), lead = Math.max(...r.teams.map(t => t.score));
    return `<section class="panel race" id="race"><h2 class="h">Team race</h2><p>Give teams points for answers, teamwork or tidy desks. First rocket to reach the planet wins.</p>
      <div class="lanes">${r.teams.map((t, i) => `<div class="lane" style="--h:${RACE_COLORS[i]}"><b class="tname">${esc(t.name)}</b>
        <div class="track"><span class="rk" style="left:calc(${Math.min(1, t.score / r.target)} * (100% - 2.6rem))">🚀</span><span class="goalp">🪐</span></div>
        <b class="tscore">${t.score}${t.score === lead && lead > 0 ? ' 👑' : ''}</b><button class="pill" data-act="race" data-i="${i}" data-d="-1" aria-label="Take a point from ${esc(t.name)}">−</button><button class="btn" data-act="race" data-i="${i}" data-d="1" aria-label="Give ${esc(t.name)} a point">+1</button></div>`).join('')}</div>
      <div class="raceq" id="raceq">${S().sets.length ? `<label>Question from <select id="raceset">${S().sets.map(s => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join('')}</select></label><button class="pill" data-act="raceask">Ask a question</button><div id="raceout" aria-live="polite"></div>` : ''}</div>
      <form class="inline" data-form="race"><label>Teams<input name="names" value="${esc(r.teams.map(t => t.name).join(', '))}" maxlength="140" placeholder="Rockets, Comets, Stars"></label><label>Points to win<input type="number" name="target" min="5" max="999" value="${r.target}"></label><button class="pill">Save teams</button><button type="button" class="pill" data-act="racereset">Reset scores</button></form></section>`;
  }

  /* ---------- story missions ---------- */
  const packById = id => S().packs.find(p => p.id === id);
  const stationsOf = (c, pid) => c ? c.assign.filter(a => a.pack === pid) : [];
  const getRes = c => (aid, sid) => resultFor(c, aid, sid);
  const starRow = n => '⭐'.repeat(n) + `<i class="dim">${'⭐'.repeat(3 - n)}</i>`;
  function missionsHTML(teacher) {
    const c = cls(), s = teacher ? null : student();
    const packs = teacher ? S().packs : S().packs.filter(p => stationsOf(c, p.id).length);
    if (!packs.length && !teacher) return '';
    return `<div class="bar"><h2 class="h">🚀 Story missions</h2>${teacher ? '<button class="btn" data-act="editpack">New story mission</button>' : ''}</div>
      ${teacher ? '<p class="lead">One story becomes four stations: listening, reading, writing and speaking. Each scores itself, and stars go straight onto the class points.</p>' : ''}
      <div class="missions">${packs.map((p, i) => {
        const st = stationsOf(c, p.id), live = st.length === 4, crew = c && s ? C.crewFor(c, S().packs, s.id, getRes(c)).find(x => x.pack.id === p.id) : null;
        const cr = C.CREW[S().packs.indexOf(p) % C.CREW.length];
        return `<article class="mission" style="--h:${hash(p.title) % 360};--i:${i}"><span class="crew ${crew && crew.got ? 'got' : ''} ${crew && crew.shiny ? 'shiny' : ''}" title="${esc(cr[1])}">${cr[0]}</span>
          <h3>${esc(p.title)}</h3><p>${p.story.length} story lines, ${p.words.length} words</p>
          ${s ? `<div class="stations">${C.SKILL_IDS.map(k => { const a = st.find(x => x.skill === k), r = a && resultFor(c, a.id, s.id); return `<span>${C.SKILLS4[k][0]}<b>${starRow(C.starsFor(r))}</b></span>`; }).join('')}</div>` : ''}
          <div class="chips">${teacher ? `${c ? (live ? `<button class="btn" data-act="packprog" data-pack="${esc(p.id)}">Progress in ${esc(c.name)}</button><button class="pill" data-act="packstop" data-pack="${esc(p.id)}">Stop for this class</button>` : `<button class="btn" data-act="packstart" data-pack="${esc(p.id)}">Start for ${esc(c.name)}</button>`) : ''}
            <button class="pill" data-act="mission" data-pack="${esc(p.id)}">Preview</button><button class="pill" data-act="editpack" data-pack="${esc(p.id)}">Edit</button>` : `<button class="btn" data-act="mission" data-pack="${esc(p.id)}">${st.some(a => resultFor(c, a.id, s.id)) ? 'Continue mission' : 'Start mission'}</button>`}</div>
          ${teacher ? `<button class="x" data-act="delpack" data-pack="${esc(p.id)}" aria-label="Delete ${esc(p.title)}">✕</button>` : ''}</article>`;
      }).join('') || '<p class="empty">No story missions yet. Make one from this week\'s story.</p>'}</div>`;
  }
  function crewHTML(c, s) {
    const crew = C.crewFor(c, S().packs, s.id, getRes(c)); if (!crew.length) return '';
    return `<h3 class="h">My space crew</h3><p class="lead">Finish all four stations of a mission to meet a new crew member. Three stars everywhere makes them shine.</p>
      <div class="crewgrid">${crew.map(x => `<div class="crewcard ${x.got ? 'got' : ''} ${x.shiny ? 'shiny' : ''}"><span>${x.got ? x.icon : '❔'}</span><b>${x.got ? esc(x.name) : 'Locked'}</b><small>${esc(x.pack.title)}</small></div>`).join('')}</div>`;
  }
  let missionPack = null;
  function paintMission() {
    const p = missionPack, c = cls(), s = ui.role === 'teacher' ? null : student(), st = stationsOf(c, p.id);
    openDlg(`<div class="phead"><span>🚀 ${esc(p.title)}</span><button class="pill" data-act="closedlg">Close</button></div>
      <div class="mhome"><div class="chips">${p.slides ? `<a class="pill" href="${esc(p.slides)}" target="_blank" rel="noopener noreferrer">📽️ Watch the slides</a>` : ''}${p.story.length ? '<button class="pill" data-act="readstory">📖 Read the story</button>' : ''}</div>
        <div class="stationgrid">${C.SKILL_IDS.map((k, i) => { const a = st.find(x => x.skill === k), r = a && s ? resultFor(c, a.id, s.id) : null;
          return `<button class="station s${k}" style="--i:${i}" data-act="station" data-skill="${k}"><span class="big">${C.SKILLS4[k][0]}</span><b>${C.SKILLS4[k][1]}</b><span class="srow">${starRow(C.starsFor(r))}</span><small>${r ? `Best ${r.best} of ${r.total}` : s ? 'Not started' : 'Preview'}</small></button>`; }).join('')}</div>
        ${s && !st.length ? '<p class="hint">Your teacher has not started this mission for your class, so scores are not saved.</p>' : ''}</div><span></span>`, 'player');
  }
  function crewReveal(x) {
    party();
    openDlg(`<div class="phead"><span>New crew member!</span><button class="pill" data-act="mission" data-pack="${esc(x.pack.id)}">Back to mission</button></div>
      <div class="slide reveal ${x.shiny ? 'shiny' : ''}"><span class="big">${x.icon}</span><h2>${esc(x.name)} joined your crew!</h2><p>${x.shiny ? 'Three stars in every station. A shiny crew member!' : 'Get three stars in every station to make them shine.'}</p></div><span></span>`, 'player');
  }
  async function stationDone(p, k, score, total) {
    const c = cls(), s = ui.role === 'teacher' ? null : student(), a = stationsOf(c, p.id).find(x => x.skill === k);
    if (!s || !a) return;
    if (k === 'S' && !SkyMissions.canListen()) return; // no microphone scoring here, so do not record a zero
    const before = C.crewFor(c, S().packs, s.id, getRes(c)).find(x => x.pack.id === p.id), pts = s.points;
    await saveScore(c, a.id, s, score, total, true);
    C.creditStars(c, S().packs, getRes(c)); if (!fam) save();
    const after = C.crewFor(c, S().packs, s.id, getRes(c)).find(x => x.pack.id === p.id);
    if (s.points > pts) toast(`+${s.points - pts} star${s.points - pts === 1 ? '' : 's'} for ${s.name.split(' ')[0]}!`);
    if (after && after.got && (!before || !before.got || (after.shiny && !before.shiny))) setTimeout(() => dlg.open && crewReveal(after), 1600);
  }
  function packProgress(c, p) {
    const st = stationsOf(c, p.id), rows = c.students.map(s => ({ s, stars: C.SKILL_IDS.map(k => { const a = st.find(x => x.skill === k); return a ? C.starsFor(resultFor(c, a.id, s.id)) : 0; }) }));
    const done = rows.filter(r => r.stars.every(x => x > 0)).length;
    openDlg(`<div class="phead"><span>🚀 ${esc(p.title)}: ${esc(c.name)}</span><button class="pill" data-act="closedlg">Close</button></div>
      <p>${done} of ${c.students.length} finished all four stations.${cloud.user ? ' <button class="linkish" data-act="refreshprog" data-pack="' + esc(p.id) + '">Refresh</button>' : ''}</p>
      <div class="pgrid"><b>Student</b>${C.SKILL_IDS.map(k => `<b title="${C.SKILLS4[k][1]}">${C.SKILLS4[k][0]}</b>`).join('')}
        <b>Class</b>${C.SKILL_IDS.map((k, i) => { const v = rows.filter(r => r.stars[i] > 0); return `<b class="avg">${v.length ? (v.reduce((n, r) => n + r.stars[i], 0) / v.length).toFixed(1) + '⭐' : '–'}<small>${v.length} played</small></b>`; }).join('')}
        ${rows.map(r => `<span class="nm">${esc(r.s.name)}</span>${r.stars.map(n => `<span class="st${n}">${n ? '⭐'.repeat(n) : '·'}</span>`).join('')}`).join('')}</div>`, 'player');
  }

  /* ---------- iPad login: class code, tap your name, picture PIN ---------- */
  const KNOWN = 'skyclass-classes';
  const knownClasses = () => { try { return JSON.parse(localStorage.getItem(KNOWN)) || []; } catch { return []; } };
  function loginHTML() {
    if (!sb) return '';
    if (pinFor) return `<section class="panel pinpad"><button class="pill" data-act="pinback">← Not ${esc(pinFor.name)}</button><h2 class="h">Hi ${esc(pinFor.name)}! Tap your secret pictures.</h2>
      <div class="pinshow">${[0, 1, 2, 3].map(i => `<i>${pinTyped[i] ? PIN_PICS[+pinTyped[i] - 1] : ''}</i>`).join('')}</div>
      <div class="pinkeys">${PIN_PICS.map((p, i) => `<button data-act="pinkey" data-k="${i + 1}" aria-label="Picture ${i + 1}">${p}</button>`).join('')}<button class="pill" data-act="pinclear">Clear</button></div></section>`;
    if (roster) return `<section class="panel"><div class="bar"><h2 class="h">${esc(roster.name)}: tap your name</h2><button class="pill" data-act="rosterout">Change class</button></div>
      <div class="cards">${roster.students.map(s => `<div class="card"><button class="give" data-act="rosterpick" data-sid="${esc(s.id)}">${avatar(s)}<span class="nm">${esc(s.name)}</span></button></div>`).join('') || '<p class="empty">Nobody in this class has a picture PIN yet.</p>'}</div></section>`;
    const known = knownClasses();
    return `<form class="panel form" data-form="userlogin"><h2 class="h">Sign in</h2><label>Your username<input name="user" maxlength="20" autocomplete="username" autocapitalize="none" spellcheck="false" required placeholder="60107-k7mpq"></label><label class="check wide"><input type="checkbox" name="keep"> Remember me on this device. Only on your own phone or computer at home.</label><button class="btn">Next</button>
        <p class="hint wide">Your username and secret pictures are on the card from your teacher. They work at school and at home.</p></form>
      <form class="panel form" data-form="classlogin"><h2 class="h">Or join your class</h2>${known.length ? `<div class="chips wide">${known.map(k => `<button type="button" class="btn" data-act="classpick" data-code="${esc(k.code)}">${esc(k.name)}</button>`).join('')}</div>` : ''}
      <label>Class code from your teacher<input name="code" maxlength="8" autocomplete="off" autocapitalize="characters" required placeholder="ABCD2345"></label><button class="btn">Join</button></form>`;
  }
  async function openRoster(code) {
    code = code.trim().toUpperCase();
    const { data, error } = await sb.rpc('sky_class_roster', { p_class: code });
    if (error) return toast('Could not reach the class. Check the internet connection.');
    if (!data) return toast('That class code did not work. Check it with your teacher.');
    roster = { code, name: data.name, students: data.students }; pinFor = null; pinTyped = '';
    const list = knownClasses().filter(k => k.code !== code); list.unshift({ code, name: data.name });
    try { localStorage.setItem(KNOWN, JSON.stringify(list.slice(0, 8))); } catch { /* remembering is a convenience */ }
    render();
  }
  async function tryPin() {
    const who = pinFor, pin = pinTyped; if (!who || pin.length !== 4) return;
    const { data, error } = who.user ? await sb.rpc('sky_user_login', { p_user: who.user, p_pin: pin }) : await sb.rpc('sky_pin_login', { p_class: roster.code, p_student: who.id, p_pin: pin });
    if (pinFor !== who) return; // the child went back while we were checking
    pinTyped = '';
    if (error) { render(); return toast('Could not reach the class. Try again.'); }
    if (data === 'LOCKED') { pinFor = null; render(); return toast('Too many wrong tries. Ask your teacher to unlock you.'); }
    if (!data) { render(); const p = $('.pinshow'); if (p) { p.classList.add('bad'); } return toast('Those pictures are not right. Try again.'); }
    if (data === 'BUSY') { pinFor = null; render(); return toast('Too many sign-in tries right now. Try again in an hour, or use the class code at school.'); }
    pinFor = null; await openFamily(data, false, !!who.keep);
  }
  const isOwner = () => cloud.user && cloud.school === cloud.user.id;
  const passLink = pass => {
    const url = new URL(location.pathname, location.origin);
    url.hash = `${pass.kind}=${pass.code}`;
    return url.href;
  };
  function ipadHTML(c) {
    if (!cloud.user || !c || !c.students.length) return '';
    const login = cloud.logins.find(l => l.class_id === c.id), pins = cloud.pins.filter(p => p.class_id === c.id), missing = c.students.filter(s => !pins.some(p => p.student_id === s.id)).length;
    const noUser = c.students.filter(s => !cloud.users.some(u => u.class_id === c.id && u.student_id === s.id)).length;
    if (!login) return `<section class="panel"><h3>Student sign-in for ${esc(c.name)}</h3><p>Each child gets a username and a 4-picture PIN for school and home, and the class gets a code for shared iPads.</p>
      ${isOwner() ? '<button class="btn" data-act="ipadon">Turn on student sign-in</button>' : '<p class="hint">The class owner turns this on.</p>'}</section>`;
    return `<section class="panel"><h3>Student sign-in for ${esc(c.name)}</h3><p>Class code: <code class="bigcode">${esc(login.code)}</code></p>
      <p>At school or home: open <b>${esc(location.host + location.pathname)}</b>, choose Student (or Parent), and sign in with the username and pictures on the card. On a shared iPad, the class code lets children tap their name instead.</p>
      ${noUser && isOwner() ? `<p><button class="pill" data-act="mkusers">Make usernames for ${noUser} student${noUser === 1 ? '' : 's'}</button></p>` : ''}
      ${(() => { const locked = c.students.filter(s => cloud.fails.some(x => x.class_id === c.id && x.student_id === s.id)); return locked.length ? `<p class="care">🔒 Locked after too many wrong PINs: ${locked.map(s => esc(s.name)).join(', ')} ${isOwner() ? '<button class="pill" data-act="pinunlock">Unlock</button>' : ' (the class owner can unlock)'}</p>` : ''; })()}
      <div class="chips"><button class="btn" data-act="pincards">🖨️ Print sign-in cards</button>${isOwner() ? `${missing ? `<button class="pill" data-act="ipadpins">Make PINs for ${missing} new student${missing === 1 ? '' : 's'}</button>` : ''}<button class="pill danger" data-act="ipadoff">Turn off student sign-in</button>` : ''}</div></section>`;
  }
  const newPin = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => (b % 8) + 1).join('');
  async function loadLogins() {
    const mine = r => (r.data || []).filter(x => !x.owner || x.owner === cloud.school);
    const [l, p, f, u, a] = await Promise.all([sb.from('sky_class_logins').select('owner,code,class_id'), sb.from('sky_pins').select('owner,class_id,student_id,pin'), sb.from('sky_pin_fails').select('owner,class_id,student_id,fails,day_fails'), sb.from('sky_usernames').select('owner,username,class_id,student_id'), sb.from('sky_avatars').select('owner,class_id,student_id,data')]);
    cloud.logins = mine(l); cloud.pins = mine(p); cloud.fails = mine(f).filter(x => x.fails >= 8 || x.day_fails >= 20); cloud.users = mine(u);
    cloud.avatars = {}; mine(a).forEach(x => { cloud.avatars[x.student_id] = x.data; });
    if (isOwner()) { const { data } = await sb.from('sky_coteachers').select('email,classes'); cloud.coteachers = data || []; } else cloud.coteachers = [];
  }

  /* ---------- practice: question sets, assignments and results ---------- */
  const GAME = id => SkyGames.setGames.find(g => g.id === id);
  const setById = id => S().sets.find(s => s.id === id);
  const resultFor = (c, aid, sid) => C.mergeResult((c.results[aid] || {})[sid], cloud.res[`${c.id}|${sid}|${aid}`]);
  const moodOf = (c, sid, day) => (c.checkin[day] || {})[sid] || cloud.moods[`${c.id}|${sid}|${day}`] || 0;
  const pct = r => Math.round(r.best / r.total * 100);
  const gameBtns = (set, aid) => C.setGames(set).map(g => `<button class="pill" data-act="setplay" data-set="${esc(set.id)}" data-game="${g}"${aid ? ` data-assign="${esc(aid)}"` : ''}>${GAME(g).icon} ${GAME(g).title}</button>`).join('');
  function practiceHTML(teacher) {
    const c = cls(), s = teacher ? null : student();
    const todo = c ? c.assign.slice().reverse().map(a => {
      const set = setById(a.setId), g = GAME(a.game); if (!set) return '';
      if (teacher) {
        const played = c.students.filter(st => resultFor(c, a.id, st.id)).length;
        return `<div class="row"><span class="big sm">${g.icon}</span><span class="nm"><b>${esc(set.title)}</b><small>${g.title}${a.due ? ', due ' + niceDate(a.due + 'T12:00') : ''}</small></span><span class="done">${played} of ${c.students.length} played</span>
          <button class="pill" data-act="results" data-id="${esc(a.id)}">Results</button><button class="x" data-act="unassign" data-id="${esc(a.id)}" aria-label="Remove this assignment">✕</button></div>`;
      }
      const r = resultFor(c, a.id, s.id);
      return `<div class="row"><span class="big sm">${g.icon}</span><span class="nm"><b>${esc(set.title)}</b><small>${g.title}${a.due ? ', due ' + niceDate(a.due + 'T12:00') : ''}</small></span><span class="done ${r ? (pct(r) >= 80 ? 'ok' : '') : 'new'}">${r ? `Best ${r.best} of ${r.total}` : 'Not started'}</span>
        <button class="btn" data-act="setplay" data-set="${esc(set.id)}" data-game="${a.game}" data-assign="${esc(a.id)}">${r ? 'Play again' : 'Start'}</button></div>`;
    }).join('') : '';
    const sets = S().sets.map((set, i) => `<article class="lesson setcard" style="--h:${hash(set.title) % 360};--i:${i}"><h3>${esc(set.title)}</h3><p>${set.items.length} item${set.items.length === 1 ? '' : 's'}</p>
      <div class="chips">${gameBtns(set)}</div>
      ${teacher ? `<div class="chips">${c ? `<button class="btn" data-act="assign" data-set="${esc(set.id)}">Assign to ${esc(c.name)}</button>` : ''}<button class="pill" data-act="print" data-set="${esc(set.id)}">🖨️ Worksheet</button><button class="pill" data-act="editset" data-set="${esc(set.id)}">Edit</button></div>
        <button class="x" data-act="delset" data-set="${esc(set.id)}" aria-label="Delete ${esc(set.title)}">✕</button>` : ''}</article>`).join('');
    return `${missionsHTML(teacher)}<div class="bar"><h2 class="h">${teacher ? 'Practice' : 'My practice'}</h2>${teacher ? `${cloud.user ? '<button class="pill" data-act="refresh">Refresh scores</button>' : ''}<button class="btn" data-act="editset">New question set</button>` : ''}</div>
      ${c ? `<section class="panel"><h3>${teacher ? `Assigned to ${esc(c.name)}` : 'To do'}</h3>${todo ? `<div class="rows">${todo}</div>` : `<p class="empty">${teacher ? 'Nothing assigned yet. Pick a set below and press Assign.' : 'No practice set for you yet.'}</p>`}</section>` : ''}
      <h3 class="h">${teacher ? 'Question sets' : 'Practise anything'}</h3>${teacher ? '<p class="lead">Type one list, play it as flashcards, spelling or a quiz, print it, or send it home.</p>' : ''}
      <div class="lessons">${sets || '<p class="empty">No question sets yet.</p>'}</div>`;
  }
  function wheelPool(c) { const rec = c.attendance[C.today()] || {}; return c.students.filter(s => rec[s.id] !== 'a'); }
  function wheelHTML(c) {
    const pool = wheelPool(c), n = pool.length, a = 360 / Math.max(n, 1), pt = d => { const r = d * Math.PI / 180; return (100 + 96 * Math.sin(r)).toFixed(2) + ',' + (100 - 96 * Math.cos(r)).toFixed(2); };
    const fs = Math.max(4.5, Math.min(11, 150 / Math.max(n, 6)));
    const seg = pool.map((s, i) => `${n === 1 ? '<circle cx="100" cy="100" r="96"' : `<path d="M100,100 L${pt(i * a)} A96,96 0 0 1 ${pt((i + 1) * a)}Z"`} fill="hsl(${(i * 47 + 200) % 360} 85% ${i % 2 ? 68 : 60}%)"/>
      <text x="188" y="100" text-anchor="end" dominant-baseline="middle" font-size="${fs}" transform="rotate(${(i + .5) * a - 90} 100 100)">${esc(s.name.slice(0, 14))}</text>`).join('');
    return `<div class="wheelwrap"><i class="pointer"></i><svg id="wheel" class="wheel" viewBox="0 0 200 200" style="transform:rotate(${wheelRot}deg)" data-act="spin" role="img" aria-label="Name wheel">${seg}<circle cx="100" cy="100" r="12" fill="#fff" stroke="#1b2a5c" stroke-width="3"/></svg></div>`;
  }
  const STORY_GAMES = [
  {
    "title": "The River of Friendship",
    "icon": "🦁",
    "games": [
      {
        "title": "River Detectives",
        "url": "https://river-friendship-ipad-adventures.physica-nchu.chatgpt.site/?game=reading",
        "detail": "Read and choose."
      },
      {
        "title": "Forest Voices",
        "url": "https://river-friendship-ipad-adventures.physica-nchu.chatgpt.site/?game=listening",
        "detail": "Use headphones. Listen and choose."
      },
      {
        "title": "Rescue Words",
        "url": "https://river-friendship-ipad-adventures.physica-nchu.chatgpt.site/?game=writing",
        "detail": "Write your answer."
      },
      {
        "title": "Forest Friends",
        "url": "https://river-friendship-ipad-adventures.physica-nchu.chatgpt.site/?game=speaking",
        "detail": "Talk with a partner."
      },
      {
        "title": "Rescue Timeline",
        "url": "https://river-friendship-ipad-adventures.physica-nchu.chatgpt.site/?game=sequence",
        "detail": "Put the story in order."
      },
      {
        "title": "Word Pairs",
        "url": "https://river-friendship-ipad-adventures.physica-nchu.chatgpt.site/?game=vocabulary",
        "detail": "Match the words."
      },
      {
        "title": "Rescue Mission",
        "url": "https://river-friendship-ipad-adventures.physica-nchu.chatgpt.site/?game=mission",
        "detail": "Make kind choices."
      },
      {
        "title": "Forest Challenge",
        "url": "https://river-friendship-ipad-adventures.physica-nchu.chatgpt.site/?game=team",
        "detail": "Play with your team."
      },
      {
        "title": "Kahoot · Story Quiz",
        "url": "https://kahoot.it/challenge/05834218",
        "detail": "Choose a nickname. Play!",
        "until": "2026-12-30T12:00:00+08:00",
        "date": "Dec 30, 2026"
      },
      {
        "title": "Blooket · Solo Adventure",
        "url": "https://play.blooket.com/solo?id=6b0fc82305516393443b6bfa",
        "detail": "Choose a mode. Play solo."
      },
      {
        "title": "Wordwall · Word Match",
        "url": "https://wordwall.net/resource/125254997/the-river-of-friendship-forest-word-match",
        "detail": "Match words and meanings."
      },
      {
        "title": "LearningApps · Missing Words",
        "url": "https://learningapps.org/watch?v=pwg4fbpnv26",
        "detail": "Choose the missing words."
      },
      {
        "title": "Educaplay · Froggy Jumps",
        "url": "https://www.educaplay.com/learning-resources/31754731-the_river_of_friendship_teamwork_jumps.html",
        "detail": "Choose an answer. Help Froggy!"
      },
      {
        "title": "Wayground · Story Challenge",
        "url": "https://wayground.com/join?gc=17344075",
        "detail": "Enter a nickname. Start!",
        "until": "2026-12-15T15:30:00+08:00",
        "date": "Dec 15, 2026"
      },
      {
        "title": "Baamboozle · Team Talk",
        "url": "https://www.baamboozle.com/game/5129471",
        "detail": "Play Study on your iPad, or join your teacher for a team game."
      },
      {
        "title": "Gimkit · Story Quest",
        "url": "https://www.gimkit.com/practice/6b1027ee0526af2e8b957d8c",
        "detail": "Tap Practice. Choose an answer."
      }
    ]
  },
  {
    "title": "The Gift of Words",
    "icon": "🎁",
    "games": [
      {
        "title": "Word Detectives",
        "url": "https://gift-of-words-ipad-adventures.physica-nchu.chatgpt.site/?game=reading",
        "detail": "Read and choose."
      },
      {
        "title": "Listen for Kindness",
        "url": "https://gift-of-words-ipad-adventures.physica-nchu.chatgpt.site/?game=listening",
        "detail": "Use headphones. Listen and choose."
      },
      {
        "title": "Word Gifts",
        "url": "https://gift-of-words-ipad-adventures.physica-nchu.chatgpt.site/?game=writing",
        "detail": "Write your answer."
      },
      {
        "title": "Share Kind Words",
        "url": "https://gift-of-words-ipad-adventures.physica-nchu.chatgpt.site/?game=speaking",
        "detail": "Talk with a partner."
      },
      {
        "title": "Jerome Journey",
        "url": "https://gift-of-words-ipad-adventures.physica-nchu.chatgpt.site/?game=sequence",
        "detail": "Put the story in order."
      },
      {
        "title": "Word Pairs",
        "url": "https://gift-of-words-ipad-adventures.physica-nchu.chatgpt.site/?game=vocabulary",
        "detail": "Match the words."
      },
      {
        "title": "Kindness Mission",
        "url": "https://gift-of-words-ipad-adventures.physica-nchu.chatgpt.site/?game=mission",
        "detail": "Make kind choices."
      },
      {
        "title": "Holiday Team Challenge",
        "url": "https://gift-of-words-ipad-adventures.physica-nchu.chatgpt.site/?game=team",
        "detail": "Play with your team."
      },
      {
        "title": "Kahoot · Story Quiz",
        "url": "https://kahoot.it/challenge/06446365",
        "detail": "Choose a nickname. Play!",
        "until": "2026-12-30T12:00:00+08:00",
        "date": "Dec 30, 2026"
      },
      {
        "title": "Blooket · Solo Adventure",
        "url": "https://play.blooket.com/solo?id=6b0fc4b48a5216aa5f8a0558",
        "detail": "Choose a mode. Play solo."
      },
      {
        "title": "Wordwall · Word Match",
        "url": "https://wordwall.net/resource/125254675/the-gift-of-words-word-meanings",
        "detail": "Match words and meanings."
      },
      {
        "title": "LearningApps · Missing Words",
        "url": "https://learningapps.org/watch?v=pnsnnjsmj26",
        "detail": "Choose the missing words."
      },
      {
        "title": "Educaplay · Froggy Jumps",
        "url": "https://www.educaplay.com/learning-resources/31751707-the_gift_of_words_kindness_jumps.html",
        "detail": "Choose an answer. Help Froggy!"
      },
      {
        "title": "Wayground · Story Challenge",
        "url": "https://wayground.com/join?gc=21374539",
        "detail": "Enter a nickname. Start!",
        "until": "2026-12-15T15:18:00+08:00",
        "date": "Dec 15, 2026"
      },
      {
        "title": "Baamboozle · Team Talk",
        "url": "https://www.baamboozle.com/game/5129453",
        "detail": "Play Study on your iPad, or join your teacher for a team game."
      },
      {
        "title": "Gimkit · Story Quest",
        "url": "https://www.gimkit.com/practice/6b10274d3a31c96ee618a229",
        "detail": "Tap Practice. Choose an answer."
      }
    ]
  },
  {
    "title": "A Santa Surprise!",
    "icon": "🎅",
    "games": [
      {
        "title": "Reading · Christmas Detectives",
        "url": "https://skyclass.pages.dev/santa-surprise.html?game=reading",
        "detail": "Read and choose."
      },
      {
        "title": "Listening · Santa’s Sound Trail",
        "url": "https://skyclass.pages.dev/santa-surprise.html?game=listening",
        "detail": "Use headphones. Tap Listen."
      },
      {
        "title": "Writing · Secret Word Workshop",
        "url": "https://skyclass.pages.dev/santa-surprise.html?game=writing",
        "detail": "Type the missing word."
      },
      {
        "title": "Speaking · Santa’s Story Studio",
        "url": "https://skyclass.pages.dev/santa-surprise.html?game=speaking",
        "detail": "Speak, record and listen."
      },
      {
        "title": "Sequence · Christmas Timeline",
        "url": "https://skyclass.pages.dev/santa-surprise.html?game=sequence",
        "detail": "Put the events in order."
      },
      {
        "title": "Vocabulary · Magic Word Match",
        "url": "https://skyclass.pages.dev/santa-surprise.html?game=vocabulary",
        "detail": "Match words and meanings."
      },
      {
        "title": "Kindness · Christmas Kindness Mission",
        "url": "https://skyclass.pages.dev/santa-surprise.html?game=mission",
        "detail": "Choose a thoughtful action."
      },
      {
        "title": "Team game · Sleigh Team Challenge",
        "url": "https://skyclass.pages.dev/santa-surprise.html?game=team",
        "detail": "Take turns with your team."
      },
      {
        "title": "Class finale · Santa’s Snowdown",
        "url": "https://skyclass.pages.dev/santa-tug",
        "detail": "Everyone practises first. Draw two finalists from 26–27 students, then play the announced tug-of-war showdown!"
      },
      {
        "title": "Bonus game · Santa’s Memory",
        "url": "https://skyclass.pages.dev/santa-surprise.html?game=memory",
        "detail": "Find the word and its meaning."
      },
      {
        "title": "Educaplay · Christmas Froggy Jumps",
        "url": "https://www.educaplay.com/game/31800749-a_santa_surprise_christmas_froggy_jumps.html",
        "detail": "Choose an answer. Help Froggy!"
      },
      {
        "title": "Blooket · Christmas Story Quiz",
        "url": "https://play.blooket.com/solo?id=6b16f60db77ef5a92d4586ea",
        "detail": "Choose a mode. Play solo."
      },
      {
        "title": "Gimkit · Santa Story Practice",
        "url": "https://www.gimkit.com/practice/6b16ff4dd60fa0d4c085a03b",
        "detail": "Tap Practice. Read and choose."
      },
      {
        "title": "Kahoot! · Christmas Story Quest",
        "url": "https://kahoot.it/challenge/06643712?challenge-id=09fd0425-61de-4b8e-be59-2597a23a4f9b_1796669039452",
        "detail": "Choose a nickname. Play!\nOpen until 31 Dec 2026."
      },
      {
        "title": "Wordwall · Christmas Word Match",
        "url": "https://wordwall.net/resource/125628549/a-santa-surprise-christmas-word-match",
        "detail": "Tap Play. Match the words."
      },
      {
        "title": "LearningApps · Secret Christmas Words",
        "url": "https://learningapps.org/watch?v=phd32fvd226",
        "detail": "Choose the missing words."
      },
      {
        "title": "Wayground · Christmas Quest",
        "url": "https://wayground.com/join?gc=28284203&source=liveDashboard",
        "detail": "Choose a nickname. Start!"
      },
      {
        "title": "Baamboozle · Christmas Team Challenge",
        "url": "https://www.baamboozle.com/study/5151463",
        "detail": "Read. Say it. Reveal!\nUse Study on your iPad."
      }
    ]
  }
];
  function storyGamesHTML() {
    return `<h2 class="h">Story adventures</h2><p class="lead">Choose a story, then tap a game. It opens in a new tab. Use headphones for listening.</p>
      ${STORY_GAMES.map(story => `<section class="sitegroup" aria-label="${esc(story.title)}"><h3>${story.icon} ${esc(story.title)}</h3><div class="sites">
        ${story.games.map(game => {
          const expired = game.until && Date.now() >= Date.parse(game.until);
          const description = `${game.detail}${game.date ? ` Open until ${game.date} (Taipei).` : ''}`;
          return expired ? `<div class="site"><b>${esc(game.title)}</b><small>Assignment closed. Ask your teacher for a new link.</small></div>`
            : `<a class="site" href="${esc(game.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(story.title + ': ' + game.title)}"><b>${esc(game.title)}</b><small>${esc(description)}</small></a>`;
        }).join('')}</div></section>`).join('')}`;
  }
  function gamesHTML() {
    const best = SkyGames.best();
    return `${storyGamesHTML()}<h2 class="h">Quick games</h2><p class="lead">Quick brain games. Best scores are kept on this device.</p>
      <div class="lessons">${SkyGames.list.map((g, i) => `<article class="lesson game" style="--h:${g.hue};--i:${i}"><span class="big">${g.icon}</span><h3>${g.title}</h3><p>${g.blurb}</p>
        <p class="best">${best[g.id] != null ? `Best: ${esc(best[g.id])} ${g.unit}` : 'Not played yet'}</p><button class="btn" data-act="game" data-id="${g.id}">Play</button></article>`).join('')}</div>`;
  }
  const LIB = { slides: ['📽️', 'Slides'], doc: ['📄', 'Document'], game: ['🎮', 'Game'], image: ['🖼️', 'Picture'], video: ['🎬', 'Video'] };
  const BEITUN_DECKS = new Map([['question-words.pptx','Question Words'],['halloween.pptx','Halloween']]);
  const BEITUN_COLLECTION = '51a51ccf-22c0-4209-a881-7467d6260a50';
  const isBeitun = () => cls()?.id.startsWith('cg-0dc755df-') || /^Beitun\s*·/i.test(cls()?.name || '');

  async function loadBeitun() {
    const user = cloud.user;
    const request = { user, loading: true, files: [] };
    schoolDecks = request;
    try {
      const { data: schools, error } = await sb.from('pp_schools').select('id').ilike('name','Beitun%').limit(2);
      if (error) throw error;
      if (schools?.length !== 1) return;
      request.folder = `${schools[0].id}/${BEITUN_COLLECTION}`;
      const { data, error: storageError } = await sb.storage.from('pp-materials').list(request.folder,{limit:20});
      if (storageError) throw storageError;
      request.files = (data || []).filter(f => BEITUN_DECKS.has(f.name));
    } catch { request.failed = true; }
    finally {
      request.loading = false;
      if (schoolDecks === request && cloud.user === user && ui.role === 'teacher' && ui.tab === 'library' && isBeitun()) render();
    }
  }

  function beitunLibrary() {
    if (!isBeitun()) return '';
    if (!schoolDecks || schoolDecks.user !== cloud.user) loadBeitun();
    const d = schoolDecks;
    const cards = [...BEITUN_DECKS].map(([name,title]) => {
      const file = d.files.find(f => f.name === name);
      return file ? `<article class="resource-card"><b>${esc(title)}</b><small>PowerPoint · ${((file.metadata?.size || 0)/1e6).toFixed(1)} MB</small><button type="button" class="pill" data-act="beitundownload" data-file="${esc(name)}">Download PowerPoint</button></article>` : '';
    }).join('');
    const message = d.loading ? 'Loading approved school files…' : d.failed ? 'Could not load school files.' : 'No files available to this account. Ask your school admin for materials access.';
    return `<section class="today-panel library-school"><h2>Beitun Elementary School</h2><p>Private teacher library · Fall 2026 · Wednesday and Friday</p>${cards ? `<div class="resource-grid">${cards}</div>` : `<p role="status">${message}</p>`}${!d.loading ? '<button class="pill" data-act="beitunreload">Refresh collection</button>' : ''}</section>`;
  }

  function teacherPrep() {
    return `<section class="today-hero today-teacher"><div><h1>AI Prep</h1><p>Draft English lessons, quizzes, classroom games and homework notes.</p></div><span class="today-planet" aria-hidden="true">✨</span></section>
      <form class="today-panel form prep-form" data-form="aiprep">
        <label class="wide">Topic<input name="topic" placeholder="Question words: who, what, where, when" maxlength="280" required></label>
        <label>Draft type<select name="task"><option value="lesson">Lesson plan</option><option value="quiz">Quiz and answer key</option><option value="activity">Classroom game</option><option value="homework">Homework note</option></select></label>
        <label>Level<select name="level"><option>Beginner</option><option>Elementary</option><option>Intermediate</option></select></label>
        <label>Minutes<input name="minutes" type="number" value="20" min="5" max="90" required></label>
        <div class="wide chips"><button type="submit" class="btn">Generate on this device</button><button type="button" class="pill" data-act="prepprompt">Prepare prompt</button><button type="button" class="pill" data-act="prepcancel" disabled>Cancel</button></div>
        <p class="wide today-muted">Generation uses Chrome’s on-device AI where supported. Keep student details out of prompts and review each draft before using it.</p>
        <p role="status" class="wide" id="prep-status"></p>
        <label class="wide">Editable draft or prompt<textarea id="prep-output" rows="9" placeholder="Your draft will appear here."></textarea></label>
        <div class="wide chips"><button type="button" class="pill" data-act="prepcopy">Copy text</button></div>
      </form>`;
  }

  function preparePrompt(form) {
    if (!form?.reportValidity()) return '';
    const values = Object.fromEntries(new FormData(form));
    if (!values.topic.trim()) {
      form.querySelector('#prep-status').textContent = 'Add a lesson topic first.';
      form.elements.topic.focus();
      return '';
    }
    return SkyTeacherTools.prompt(values);
  }

  async function generatePrep(form) {
    if (prepRun || !staffReady() || ui.role !== 'teacher') return;
    const instructions = preparePrompt(form); if (!instructions) return;
    const run = new AbortController(); prepRun = run;
    const user = cloud.user;
    const status = form.querySelector('#prep-status'), output = form.querySelector('#prep-output');
    const generate = form.querySelector('[type=submit]'), cancel = form.querySelector('[data-act=prepcancel]');
    const current = () => cloud.user === user && form.isConnected && ui.role === 'teacher';
    generate.disabled = true; cancel.disabled = false; status.textContent = 'Checking on-device AI…';
    try {
      const draft = await SkyTeacherTools.draft(instructions,run.signal,message=>{if(current()) status.textContent = message;});
      if (current() && !run.signal.aborted) { output.value = draft; status.textContent = draft ? 'Draft ready to review.' : 'No draft returned. Try a shorter topic.'; }
    } catch (error) {
      if (current()) {
        if (run.signal.aborted) status.textContent = 'Generation cancelled.';
        else { output.value = instructions; status.textContent = error.message || 'The model could not generate a draft. You can copy this prompt.'; }
      }
    } finally {
      if (prepRun === run) prepRun = null;
      generate.disabled = false; cancel.disabled = true;
    }
  }

  function resourceResults(teacher) {
    const lib = S().lib;
    const hidden = new Set(lib.hidden || []);
    const query = libraryView.query.trim().toLowerCase();
    const items = lib.items.filter(it => (libraryView.showHidden && teacher || !hidden.has(it.path)) && (!libraryView.kind || it.kind === libraryView.kind) && `${it.title} ${it.group}`.toLowerCase().includes(query));
    items.sort((a,b) => a.group.localeCompare(b.group) || a.title.localeCompare(b.title,undefined,{numeric:true}));
    const groups = new Map();
    for (const it of items) { if (!groups.has(it.group)) groups.set(it.group,[]); groups.get(it.group).push(it); }
    return `<p class="today-muted" role="status">${items.length} ${items.length === 1 ? 'resource' : 'resources'}</p>${[...groups].map(([group,files]) => `<section class="sitegroup"><h3>${esc(group)}</h3><div class="resource-grid">${files.map(it => `<article class="resource-card"><button class="resource-open" data-act="libopen" data-path="${esc(it.path)}"><b>${LIB[it.kind][0]} ${esc(it.title)}</b><small>${LIB[it.kind][1]}${hidden.has(it.path) ? ' · Hidden' : ''}</small></button>${teacher && isOwner() ? `<button class="pill" data-act="libvisibility" data-path="${esc(it.path)}">${hidden.has(it.path) ? 'Restore' : 'Hide'}</button>` : ''}</article>`).join('')}</div></section>`).join('') || '<p class="empty">No resources match these filters.</p>'}`;
  }
  function libraryHTML(teacher) {
    const lib = S().lib;
    const setup = teacher && isOwner() ? `<details class="today-panel"><summary>Manage shared sources</summary><form class="form" data-form="librepo"><label class="wide">Public GitHub repository<input name="repo" value="${esc(lib.repo)}" placeholder="owner/repository" required></label><button class="btn">Sync from GitHub</button></form>
      <form class="form" data-form="libdrive"><label class="wide">Google Drive folder link<input name="drive" value="${lib.drive ? 'https://drive.google.com/drive/folders/' + esc(lib.drive) : ''}" placeholder="https://drive.google.com/drive/folders/…"></label><button class="btn">Save folder</button></form><p>Use public sources only for items you want to share with students. Hide removes an item from Skyclass's library view and can be reversed here.</p></details>` : '';
    return `<section class="today-hero"><div><h1>Library</h1><p>Teaching materials and classroom resources, grouped by subject folder.</p></div><span class="today-planet" aria-hidden="true">📚</span></section>${teacher ? beitunLibrary() : ''}<section class="today-panel"><h2>Shared resources</h2>${lib.drive ? `<p><a class="pill" href="https://drive.google.com/drive/folders/${esc(lib.drive)}" target="_blank" rel="noopener noreferrer">Open shared Drive folder ↗</a></p>` : ''}
      <div class="resource-filters"><label>Search<input type="search" data-change="lib-search" value="${esc(libraryView.query)}" placeholder="Topic or title"></label><label>File type<select data-change="lib-kind"><option value="">All types</option>${Object.entries(LIB).map(([k,v])=>`<option value="${k}" ${libraryView.kind === k ? 'selected' : ''}>${v[1]}</option>`).join('')}</select></label>${teacher && isOwner() ? `<label class="check"><input type="checkbox" data-change="lib-hidden" ${libraryView.showHidden ? 'checked' : ''}> Show hidden</label>` : ''}</div><div id="lib-results">${resourceResults(teacher)}</div></section>${setup}`;
  }
  async function libSync(text) {
    if (!staffReady() || ui.role !== 'teacher' || !isOwner()) return;
    const user = cloud.user, school = cloud.school;
    const repo = C.cleanRepo(text); if (!repo) return toast('Write the repository as owner/name, for example yourname/skyclass-library.');
    try {
      const info = await fetch(`https://api.github.com/repos/${repo}`);
      if (info.status === 404) return toast('That repository was not found. It has to be public.');
      if (!info.ok) throw new Error('github');
      const branch = (await info.json()).default_branch, tree = await fetch(`https://api.github.com/repos/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
      if (!tree.ok) throw new Error('github');
      const listing = await tree.json();
      if (cloud.user !== user || cloud.school !== school || ui.role !== 'teacher') return;
      state.lib = { repo, branch, items: C.libraryFromTree(listing.tree), drive:state.lib.drive, hidden:repo.toLowerCase() === state.lib.repo.toLowerCase() ? state.lib.hidden : [] }; state = C.normalize(state); save(); render();
      toast(`Library synced: ${state.lib.items.length} file${state.lib.items.length === 1 ? '' : 's'}.`);
    } catch { toast('GitHub could not be reached just now. Try again in a few minutes.'); }
  }
  function sitesHTML() {
    return `<h2 class="h">Fun sites, one tap away</h2><p class="lead">Each one opens in a new tab so your class stays here.</p>
      <section class="sitegroup"><h3>📌 My links</h3><div class="sites">${state.links.map(l => `<span class="site mine"><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer"><b>${esc(l.title)}</b><small>${esc(new URL(l.url).hostname)}</small></a><button class="x" data-act="dellink" data-id="${esc(l.id)}" aria-label="Remove ${esc(l.title)}">✕</button></span>`).join('')}
        <form class="site add" data-form="link"><input name="title" placeholder="Name" maxlength="50" aria-label="Link name"><input name="url" placeholder="website.com" required aria-label="Link address"><button class="pill">Add link</button></form></div></section>
      ${SKY_SITES.map(g => `<section class="sitegroup"><h3>${g.icon} ${g.group}</h3><div class="sites">${g.sites.map(([t, u, d]) => `<a class="site" href="${u}" target="_blank" rel="noopener noreferrer"><b>${t}</b><small>${d}</small></a>`).join('')}</div></section>`).join('')}`;
  }
  function setupHTML(c) {
    return `<h2 class="h">Classes</h2>
      ${c ? `<section class="panel"><h3>${esc(c.name)}: ${c.students.length} students</h3>
        <form data-form="rename" class="inline"><label>Class name <input name="name" value="${esc(c.name)}" maxlength="40" required></label><button class="pill">Rename</button></form>
        <form data-form="addstudents" class="form"><label class="wide">Add students, one name per line<textarea name="names" rows="3" placeholder="Ayesha Khan&#10;Bilal Ahmed"></textarea></label><button class="btn">Add students</button></form>
        <div class="namelist">${c.students.map(s => `<span>${esc(s.name)}<button class="x" data-act="delstudent" data-sid="${esc(s.id)}" aria-label="Remove ${esc(s.name)}">✕</button></span>`).join('')}</div>
        <button class="pill danger" data-act="delclass">Delete this class</button></section>` : '<p class="lead">Start with a class. Paste your list of names, or try the sample class first.</p>'}
      <section class="panel"><h3>New class</h3><form data-form="newclass" class="form"><label>Class name<input name="name" maxlength="40" required placeholder="Grade 4 Blue"></label>
        <label class="wide">Student names, one per line<textarea name="names" rows="4" placeholder="Ayesha Khan&#10;Bilal Ahmed"></textarea></label><button class="btn">Create class</button>
        <button type="button" class="pill" data-act="sample">Try a sample class</button></form></section>
      <section class="panel"><h3>Bring in your ClassGrove classes</h3><p>Copies class lists and points. Your ClassGrove site and its data are not changed.</p>
        <div class="chips"><button class="btn" data-act="cglocal">Copy from this device</button><button class="pill" data-act="cgfile">Import a ClassGrove backup file</button></div></section>
      <section class="panel"><h3>Backup</h3><p>Skyclass keeps everything in this browser. Download a backup before clearing browser data or changing devices.</p>
        <div class="chips"><button class="btn" data-act="backup">Download backup</button><button class="pill" data-act="restore">Restore a backup</button></div></section>${accountHTML(c)}`;
  }
  function coteachHTML() {
    return `<section class="panel"><h3>Co-teachers</h3><p>Invite a teacher by email and choose their classes. They sign in with their own account (a confirmed email) and can give points, take attendance, write notes and run missions in those classes. They cannot delete classes or change PINs.</p>
      ${cloud.coteachers.map(t => `<div class="row"><span class="nm"><b>${esc(t.email)}</b><small>${t.classes.map(id => esc((state.classes.find(k => k.id === id) || {}).name || 'removed class')).join(', ') || 'no classes'}</small></span><button class="x" data-act="uninvite" data-email="${esc(t.email)}" aria-label="Remove ${esc(t.email)}">✕</button></div>`).join('')}
      <form class="form" data-form="invite"><label class="wide">Co-teacher's email<input type="email" name="email" required></label>
        <fieldset class="wide gamepick"><legend>Classes they can see</legend>${state.classes.map(k => `<label class="check"><input type="checkbox" name="cls" value="${esc(k.id)}"> ${esc(k.name)}</label>`).join('')}</fieldset>
        <button class="btn">Invite or update</button></form></section>`;
  }
  function accountHTML(c) {
    if (!sb) return '<section class="panel"><h3>Online accounts</h3><p>Online saving is not connected on this copy of Skyclass, so everything stays on this device.</p></section>';
    if (!cloud.user) return `<section class="panel"><h3>Save online and share with families</h3><p>Sign in to keep your classes online and to give each family a code for their own devices.</p>
      <form data-form="signin" class="form"><label>Email<input type="email" name="email" autocomplete="username" required></label><label>Password<input type="password" name="password" autocomplete="current-password" minlength="8" required></label>
      <button class="btn">Sign in</button><button type="button" class="pill" data-act="signup">Create account</button></form></section>`;
    const row = s => {
      const passes = cloud.codes.filter(x => x.class_id === c.id && x.student_id === s.id);
      return `<details class="pass-row"><summary>${esc(s.name)} <small>${passes.filter(x=>x.kind !== 'legacy').length}/2 passes</small></summary><div class="pass-grid">${['parent','student'].map(kind=>{
        const pass = passes.find(p=>p.kind === kind);
        return `<div class="resource-card"><b>${kind === 'parent' ? '👪 Parent pass' : '🎒 Student pass'}</b>${pass ? `<code>${esc(pass.code)}</code><div class="chips"><button class="pill" data-act="showpass" data-code="${esc(pass.code)}">QR and link</button><button class="pill" data-act="recode" data-kind="${kind}" data-sid="${esc(s.id)}" data-rotate="true">Replace</button></div>` : `<button class="pill" data-act="recode" data-kind="${kind}" data-sid="${esc(s.id)}">Create pass</button>`}</div>`;
      }).join('')}</div>${passes.some(p=>p.kind === 'legacy') ? `<p class="hint">An older shared code is still active. <button class="pill" data-act="retirecode" data-sid="${esc(s.id)}">Retire shared code</button></p>` : ''}</details>`;
    };
    const schools = cloud.shared.length ? `<div class="chips"><button class="${isOwner() ? 'btn' : 'pill'}" data-act="school" data-owner="${esc(cloud.user.id)}">My classes</button>${cloud.shared.map(s => `<button class="${cloud.school === s.owner ? 'btn' : 'pill'}" data-act="school" data-owner="${esc(s.owner)}">Shared by ${esc(s.teacher)}</button>`).join('')}</div>` : '';
    if (!isOwner()) c = null; // family codes are the owner's to see and make
    return `<section class="panel"><h3>Signed in as ${esc(cloud.user.email)}</h3><p id="sync">${esc(cloud.status)}</p>${schools}${isOwner() ? '' : '<p class="hint">You are working in classes shared with you. Question sets, missions and class lists are managed by the class owner.</p>'}<button class="pill" data-act="signout">Sign out</button></section>
      ${isOwner() ? coteachHTML() : ''}
      ${c && c.students.length ? `<section class="panel" id="family-passes"><h3>Parent and student passes · ${esc(c.name)}</h3><p>Share each pass privately. Parents can read their child’s progress and daily book. Students can also play assigned activities and check in.</p>
        <div class="chips"><button class="btn" data-act="makecodes">Create missing passes for this class</button></div><div class="rows">${c.students.map(row).join('')}</div></section>` : ''}${ipadHTML(c)}`;
  }

  /* ---------- student and parent ---------- */
  function whoHTML() {
    const role = ui.role === 'parent' ? 'parent' : 'student';
    const codeForm = sb ? `<form class="panel form" data-form="famcode"><h2 class="h">Enter your ${role} pass</h2><label>Code from your teacher<input name="code" maxlength="20" autocomplete="off" autocapitalize="characters" spellcheck="false" required></label><label class="check wide"><input type="checkbox" name="keep"> Remember this pass on my own device</label><button class="btn">Open</button><p class="hint wide">You can also scan the QR code on the pass your teacher gives you.</p></form>` : '';
    const join = role === 'student' ? loginHTML() : '';
    return (role === 'student' && (roster || pinFor) ? join : codeForm + join) || '<p class="empty">Connect to the internet and sign in to open your class.</p>';
  }
  function studentHTML() {
    const c = cls(), s = student();
    if (!s) return whoHTML();
    if (ui.tab === 'today') return studentToday(c,s);
    if (ui.tab === 'lessons') return lessonsHTML(false);
    if (ui.tab === 'games') return gamesHTML();
    if (ui.tab === 'library') return libraryHTML(false);
    if (ui.tab === 'news') return dailyBook(c,s);
    if (ui.tab === 'practice') return practiceHTML(false);
    const next = C.nextBadge(s.points), prev = C.badgesFor(s.points).pop(), base = prev ? prev.at : 0, mood = moodOf(c, s.id, C.today());
    const checkin = mood ? `<p class="feel">Today you feel ${C.MOODS[mood][0]} ${C.MOODS[mood][1].toLowerCase()}. <button class="linkish" data-act="moodagain">Change</button></p>`
      : `<section class="panel checkin"><h3>Good morning, ${esc(s.name.split(' ')[0])}! How are you feeling?</h3><div class="moods">${[5, 4, 3, 2, 1].map(v => `<button data-act="mood" data-v="${v}"><span>${C.MOODS[v][0]}</span>${C.MOODS[v][1]}</button>`).join('')}</div></section>`;
    const todoMissions = S().packs.filter(p => { const st = stationsOf(c, p.id); return st.length && st.some(a => !resultFor(c, a.id, s.id)); }).length, todoSets = c.assign.filter(a => !a.pack && setById(a.setId) && !resultFor(c, a.id, s.id)).length;
    const banner = todoMissions ? `🚀 ${todoMissions === 1 ? 'A story mission is' : todoMissions + ' story missions are'} waiting. Earn stars and meet a new crew member!` : todoSets ? `🎯 You have ${todoSets} practice ${todoSets === 1 ? 'game' : 'games'} waiting. Let's go!` : '';
    return `${checkin}${banner ? `<button class="panel todo" data-act="tab" data-tab="practice">${banner}</button>` : ''}<section class="mecard">${avatar(s)}<div><h2>${esc(s.name)}</h2><p class="bigpts"><b>${s.points}</b> stars</p>
        ${next ? `<div class="meter"><i style="width:${Math.round((s.points - base) / (next.at - base) * 100)}%"></i></div><p>${next.at - s.points} more to become a ${next.icon} ${next.label}</p>` : '<p>You have every badge. Sky captain!</p>'}</div>
        <div class="mebtns">${fam ? photoControls('mypic','user') : ''}<button class="pill" data-act="notme">${fam ? 'Sign out' : 'Not me'}</button></div></section>
      ${fam && famExtra && famExtra.username ? `<p class="hint">Your username: <b>${esc(famExtra.username)}</b>. It works at home too.</p>` : ''}
      <div class="badges">${badgesHTML(s.points)}</div>${crewHTML(c, s)}${skyHTML(c, false)}
      <h3 class="h">Why I got stars</h3>${logHTML(s, 8)}`;
  }
  const logHTML = (s, n) => s.log.length ? `<ul class="log">${s.log.slice(-n).reverse().map(l => `<li><b class="${l.d < 0 ? 'neg' : ''}">${l.d > 0 ? '+' : ''}${l.d}</b> ${esc(l.r || 'Star')} <small>${niceDate(l.t)}</small></li>`).join('')}</ul>` : '<p class="empty">No stars yet. The first one is coming.</p>';
  function parentHTML() {
    const c = cls(), s = student();
    if (!s) return whoHTML();
    if (ui.tab === 'today') return parentToday(c,s);
    if (ui.tab === 'news') return dailyBook(c,s);
    const rate = C.attendanceRate(c, s.id), today = (c.attendance[C.today()] || {})[s.id];
    return `<section class="mecard">${avatar(s)}<div><h2>${esc(s.name)}</h2><p>${esc(c.name)}</p></div><button class="pill" data-act="notme">${fam ? 'Sign out' : 'Choose another child'}</button></section>
      <div class="stats"><div><b>${s.points}</b>stars earned</div><div><b>${rate === null ? 'n/a' : rate + '%'}</b>${rate === null ? 'no attendance recorded yet' : 'attendance'}</div>
        <div><b>${today ? { p: 'Present', l: 'Late', a: 'Away' }[today] : 'n/a'}</b>today</div></div>
      <div class="badges">${badgesHTML(s.points)}</div>${fam && famExtra ? `<h3 class="h">Notes from the teacher</h3>${famExtra.notes.length ? `<div class="notes">${famExtra.notes.map(n => noteHTML(n, false)).join('')}</div>` : '<p class="empty">No notes yet.</p>'}` : ''}
      <div class="two"><section><h3 class="h">Recent stars</h3>${logHTML(s, 12)}</section><section><h3 class="h">Homework and news</h3><div class="posts">${postsHTML(c, false)}</div></section></div>
      <div class="two"><section><h3 class="h">Practice</h3>${c.assign.filter(a => setById(a.setId)).map(a => { const r = resultFor(c, a.id, s.id); return `<div class="row"><span class="big sm">${GAME(a.game).icon}</span><span class="nm"><b>${esc(setById(a.setId).title)}</b><small>${GAME(a.game).title}${a.due ? ', due ' + niceDate(a.due + 'T12:00') : ''}</small></span><span class="done">${r ? `Best ${r.best} of ${r.total}, ${r.tries} ${r.tries === 1 ? 'try' : 'tries'}` : 'Not started'}</span></div>`; }).join('') || '<p class="empty">No practice assigned.</p>'}</section>
        <section><h3 class="h">Morning check-ins</h3>${(() => { const days = [...Array(7)].map((_, i) => C.today(new Date(Date.now() - i * 864e5))).filter(d => moodOf(c, s.id, d)); return days.length ? `<div class="rows">${days.map(d => `<div class="row"><span class="nm">${niceDate(d + 'T12:00')}</span><span class="mood">${C.MOODS[moodOf(c, s.id, d)][0]}</span>${C.MOODS[moodOf(c, s.id, d)][1]}</div>`).join('')}</div>` : '<p class="empty">No check-ins this week.</p>'; })()}</section></div>`;
  }

  /* ---------- lesson player ---------- */
  function paintPlayer() {
    const { lesson, i, answers, votes, teacher } = player, n = lesson.slides.length;
    let body;
    if (i >= n) {
      const sc = C.scoreQuiz(lesson.slides, answers);
      body = `<div class="slide end"><span class="big">🎉</span><h2>${teacher ? 'Lesson finished' : sc.total ? `You got ${sc.right} of ${sc.total}` : 'Lesson finished'}</h2><p>${esc(lesson.title)}</p><button class="btn" data-act="closedlg">Close</button></div>`;
    } else {
      const s = lesson.slides[i], done = answers[i] !== undefined;
      if (s.type === 'info') body = `<div class="slide">${s.emoji ? `<span class="big">${esc(s.emoji)}</span>` : ''}<h2>${esc(s.title)}</h2><p>${esc(s.body).replace(/\n/g, '<br>')}</p></div>`;
      else if (s.type === 'poll') {
        const v = votes[i] || (votes[i] = s.options.map(() => 0)), max = Math.max(1, ...v);
        body = `<div class="slide"><h2>${esc(s.title)}</h2><p class="hint">${teacher ? 'Tap an option once for each hand up.' : 'Pick one.'}</p><div class="opts">${s.options.map((o, k) => `<button data-act="vote" data-k="${k}" ${!teacher && done ? 'disabled' : ''} class="poll"><i style="width:${v[k] / max * 100}%"></i><span>${esc(o)}</span><b>${v[k]}</b></button>`).join('')}</div></div>`;
      } else body = `<div class="slide"><h2>${esc(s.title)}</h2><div class="opts">${s.options.map((o, k) => `<button data-act="answer" data-k="${k}" ${done ? 'disabled' : ''} class="${done ? (k === s.answer ? 'right' : k === answers[i] ? 'wrong' : '') : ''}">${esc(o)}</button>`).join('')}</div>
        <p class="hint" aria-live="polite">${done ? (answers[i] === s.answer ? 'Correct!' : 'Not quite. The answer is ' + esc(s.options[s.answer]) + '.') : ''}</p></div>`;
    }
    openDlg(`<div class="phead"><span>${esc(lesson.title)}</span><button class="pill" data-act="closedlg">Close</button></div>${body}
      <div class="pfoot"><button class="pill" data-act="pprev" ${i ? '' : 'disabled'}>Back</button><span class="dots">${lesson.slides.map((_, k) => `<i class="${k === i ? 'on' : k < i ? 'past' : ''}"></i>`).join('')}</span><button class="btn" data-act="pnext" ${i >= n ? 'disabled' : ''}>${i === n - 1 ? 'Finish' : 'Next'}</button></div>`, 'player');
  }

  /* ---------- timer ---------- */
  function paintTimer() {
    const clock = $('#clock'); if (!clock) return;
    const left = timer.end ? Math.max(0, Math.ceil((timer.end - Date.now()) / 1000)) : timer.left;
    clock.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    $('#ring').style.setProperty('--p', timer.total ? left / timer.total : 0);
    $('#tgo').textContent = timer.end ? 'Pause' : 'Start';
  }
  function stopTimer() { if (timer.end) timer.left = Math.max(0, Math.ceil((timer.end - Date.now()) / 1000)); timer.end = 0; clearInterval(timer.tick); }
  function beep() {
    try { const a = new (window.AudioContext || window.webkitAudioContext)(); [0, .3, .6].forEach(t => { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; g.gain.value = .2; o.connect(g).connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + .18); }); } catch { /* no audio available */ }
  }

  /* ---------- import and backup ---------- */
  function addClasses(list, label) {
    if (!list.length) return toast(`No ${label} classes found.`);
    state.classes.push(...list); state.activeClass = list[0].id; state = C.normalize(state); ui.tab = 'board'; save(); render();
    toast(`Copied ${list.length} class${list.length === 1 ? '' : 'es'} from ${label}.`);
  }
  function readClassGroveLocal() {
    const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
    const idx = get('pointparty-schools'), schools = idx && Array.isArray(idx.schools) && idx.schools.length ? idx.schools : [{ id: 'default', name: '' }];
    return schools.flatMap(s => { const st = get(s.id === 'default' ? 'pointparty-v1' : 'pointparty-school-' + s.id); return st ? C.fromClassGrove(st, schools.length > 1 ? C.clip(s.name, 24) : '') : []; });
  }
  function pickFile(cb) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = async () => { try { cb(JSON.parse(await inp.files[0].text())); } catch { toast('That file could not be read. Choose a .json backup file.'); } };
    inp.click();
  }

  /* ---------- actions ---------- */
  function give(c, sid, delta, reason, el) {
    const d = C.award(c, sid, delta, reason); if (!d) return 0;
    const card = app.querySelector(`.card[data-sid="${CSS.escape(sid)}"]`);
    if (card) { card.querySelector('.pts').textContent = c.students.find(s => s.id === sid).points; card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop'); if (d > 0) burst(el || card); }
    return d;
  }
  const acts = {
    choosephoto(button) {
      const controls = button.closest('.photo-controls');
      stopPhoto(); controls.querySelector('input[type="file"]').click();
    },
    cameraopen(button) { return openPhoto(button.closest('.photo-controls')); },
    cameracancel() { stopPhoto(); },
    camerasnap() { snapPhoto(); },
    camerause() { usePhoto(); },
    beitunreload() { if (staffReady() && isBeitun() && !schoolDecks?.loading) { loadBeitun(); render(); } },
    async beitundownload(button) {
      const file = button.dataset.file, user = cloud.user, collection = schoolDecks;
      if (!staffReady() || !isBeitun() || collection?.user !== user || !collection.files.some(f=>f.name === file) || !BEITUN_DECKS.has(file)) return;
      button.disabled = true;
      try {
        const { data, error } = await sb.storage.from('pp-materials').download(`${collection.folder}/${file}`);
        if (error || !data) throw error || Error('File not found');
        if (cloud.user !== user || !staffReady()) return;
        const href = URL.createObjectURL(data), link = document.createElement('a');
        link.href = href; link.download = file; link.click(); setTimeout(()=>URL.revokeObjectURL(href),60000);
      } catch { toast('The file could not be downloaded. Check your connection and school access.'); }
      finally { button.disabled = false; }
    },
    libvisibility(button) {
      if (!isOwner() || !state.lib.items.some(it=>it.path===button.dataset.path)) return;
      const hidden = new Set(state.lib.hidden || []), key = button.dataset.path;
      if (hidden.has(key)) hidden.delete(key); else hidden.add(key);
      state.lib.hidden = [...hidden]; save(); render();
    },
    prepprompt(button) {
      const form = button.form, value = preparePrompt(form);
      if (value) { form.querySelector('#prep-output').value = value; form.querySelector('#prep-status').textContent = 'Prompt ready to copy.'; }
    },
    prepcancel() { prepRun?.abort(); },
    async prepcopy(button) {
      const output = button.form.querySelector('#prep-output'); if (!output.value) return;
      try { await navigator.clipboard.writeText(output.value); toast('Copied.'); }
      catch { output.focus(); output.select(); toast('Select Copy to copy the text.'); }
    },
    retryshared() { const pending = retryAward?.request; if (pending?.p_class === cls()?.id) return awardShared(pending.p_skill,pending.p_students,pending.p_undo); },
    refreshpoints() { refreshSchool().then(() => toast(cloud.status || 'ClassGrove stars refreshed.')).catch(() => toast('Could not refresh stars.')); },
    home() { prepRun?.abort(); clearFamily(); ui.role = null; saveLocal(); render(); enterAnim(); },
    enter(b) { Object.assign(libraryView, { query: '', kind: '', showHidden: false }); clearFamily(); ui.role = b.dataset.role; ui.tab = TABS[ui.role][0][0]; if (!cls() && state.classes[0]) state.activeClass = state.classes[0].id; saveLocal(); render(); enterAnim(); },
    tab(b) { if (ui.tab === b.dataset.tab || !TABS[ui.role]?.some(([id]) => id === b.dataset.tab)) return; prepRun?.abort(); ui.tab = b.dataset.tab; if (ui.role === 'teacher') saveLocal(); render(); enterAnim(); scrollTo(0, 0); },
    game(b) {
      const g = SkyGames.list.find(x => x.id === b.dataset.id); if (!g) return;
      openDlg(`<div class="phead"><span>${g.icon} ${g.title}</span><button class="pill" data-act="closedlg">Close</button></div><div id="game" class="gamebox"></div><span></span>`, 'player');
      stopGame = SkyGames.start(g.id, $('#game'));
    },
    libopen(b) {
      const lib = S().lib, it = lib.items.find(x => x.path === b.dataset.path); if (!it) return;
      if (lib.hidden?.includes(it.path) && !(ui.role === 'teacher' && libraryView.showHidden)) return;
      const u = C.libUrl(lib.repo, lib.branch, it), t = esc(it.title);
      const view = it.kind === 'slides' ? (it.size > 10e6 ? '<div class="slide"><span class="big">📽️</span><h2>Too big to preview</h2><p>Slide files over 10 MB cannot be shown here. Download it and open it in PowerPoint.</p></div>' : `<iframe class="viewer" src="${esc(u.office)}" title="${t}" allowfullscreen></iframe>`)
        : it.kind === 'game' ? `<iframe class="viewer" src="${esc(u.site)}" title="${t}" sandbox="allow-scripts allow-same-origin allow-forms allow-pointer-lock" allow="fullscreen"></iframe>`
        : it.kind === 'image' ? `<img class="viewer" src="${esc(u.raw)}" alt="${t}">`
        : it.kind === 'video' ? `<video class="viewer" src="${esc(u.site)}" controls></video>` : '';
      if (!view) return window.open(u.page, '_blank', 'noopener');
      openDlg(`<div class="phead"><span>${t}</span><span><a class="pill" href="${esc(it.kind === 'game' ? u.site : u.raw)}" target="_blank" rel="noopener noreferrer">${it.kind === 'game' ? 'Open in new tab' : 'Download'}</a> <button class="pill" data-act="closedlg">Close</button></span></div>${view}<span></span>`, 'player');
    },
    skill(b) { ui.skill = b.dataset.id; saveLocal(); render(); },
    give(b) { const c = cls(), sk = C.SKILLS.find(s => s.id === ui.skill) || C.SKILLS[0]; if (linkedPoints(c)) return awardShared(sk.id,[b.dataset.sid]); const d = give(c, b.dataset.sid, sk.points, sk.label, b); if (d) { last = [[b.dataset.sid, d]]; afterAward(c); } },
    take(b) { const c = cls(), d = give(c, b.dataset.sid, -1, 'Point removed'); if (d) { last = [[b.dataset.sid, d]]; afterAward(c); } },
    giveall() { const c = cls(); if (linkedPoints(c)) return awardShared('everyone'); last = c.students.map(s => [s.id, give(c, s.id, 1, 'Whole class')]).filter(x => x[1]); afterAward(c); toast('Everyone got a star.'); },
    giveselected() { if (selectedLearners.size && linkedPoints(cls())) return awardShared(ui.skill || C.SKILLS[0].id,[...selectedLearners].sort()); },
    undo() { const c = cls(); if (linkedPoints(c)) return lastSharedAward?.classId === c.id ? awardShared(null,null,lastSharedAward.id) : undefined; if (!last) return; last.forEach(([sid, d]) => give(c, sid, -d, 'Undo')); last = null; afterAward(c); toast('Undone.'); },
    goal() { const c = cls(); openDlg(`<form data-form="goal" class="form"><h2 class="h">Class goal</h2><label>Stars needed<input type="number" name="target" min="10" max="100000" value="${c.goal.target}" required></label><label>Reward<input name="reward" maxlength="60" value="${esc(c.goal.reward)}" required></label><button class="btn">Save goal</button><button type="button" class="pill" data-act="closedlg">Cancel</button></form>`); },
    mark(b) { const c = cls(), day = C.today(), rec = c.attendance[day] || (c.attendance[day] = {}); if (rec[b.dataset.sid] === b.dataset.v) delete rec[b.dataset.sid]; else rec[b.dataset.sid] = b.dataset.v; save(); render(); },
    allhere() { const c = cls(); c.attendance[C.today()] = Object.fromEntries(c.students.map(s => [s.id, 'p'])); save(); render(); toast('Everyone marked present.'); },
    delpost(b) { const c = cls(); c.posts = c.posts.filter(p => p.id !== b.dataset.id); save(); render(); },
    newlesson() {
      openDlg(`<form data-form="lesson" class="form"><h2 class="h">Write a lesson</h2><label>Title<input name="title" maxlength="100" required></label><label>Subject<input name="subject" maxlength="40" placeholder="Science"></label>
        <label class="wide">Slides. Leave a blank line between slides.<textarea name="text" rows="12" required placeholder="🌍 Our planet&#10;Earth is the third planet from the sun.&#10;&#10;? Which planet do we live on?&#10;- Mars&#10;* Earth&#10;&#10;T/F The sun is a star.&#10;= true&#10;&#10;% Which planet would you visit?&#10;- Mars&#10;- Saturn"></textarea></label>
        <p class="hint wide">Start a line with <b>?</b> for a quiz question and mark the right answer with <b>*</b>. Use <b>%</b> for a class poll and <b>T/F</b> for true or false.</p>
        <button class="btn">Save lesson</button><button type="button" class="pill" data-act="closedlg">Cancel</button></form>`);
    },
    dellesson(b) { if (confirm('Delete this lesson?')) { state.lessons = state.lessons.filter(l => l.id !== b.dataset.id); save(); render(); } },
    play(b) { const lesson = S().lessons.find(l => l.id === b.dataset.id); if (lesson) { player = { lesson, i: 0, answers: {}, votes: {}, teacher: ui.role === 'teacher' }; paintPlayer(); } },
    pnext() { if (player) { player.i++; paintPlayer(); if (player.i >= player.lesson.slides.length) burst($('.slide.end .big'), '🎉'); } },
    pprev() { if (player && player.i) { player.i--; paintPlayer(); } },
    answer(b) { const k = +b.dataset.k; player.answers[player.i] = k; const ok = k === player.lesson.slides[player.i].answer; paintPlayer(); if (ok) burst($('.opts .right')); },
    vote(b) { const k = +b.dataset.k; player.votes[player.i][k]++; if (!player.teacher) player.answers[player.i] = k; paintPlayer(); },
    closedlg: closeDlg,
    spin() {
      const c = cls(), pool = wheelPool(c), w = $('#wheel'); if (!pool.length || w.classList.contains('spinning')) return;
      const r = C.pickFair(pool.map(s => s.id), wheelUsed[c.id] || []); wheelUsed[c.id] = r.used;
      const i = pool.findIndex(s => s.id === r.pick), mid = (i + .5) * 360 / pool.length;
      wheelRot += 1440 + ((((-mid - wheelRot) % 360) + 360) % 360);
      w.classList.add('spinning'); w.style.transform = `rotate(${wheelRot}deg)`; $('#wheelout').innerHTML = ''; wheelPick = r.pick;
      const done = () => { w.classList.remove('spinning'); const out = $('#wheelout'); if (out) { out.innerHTML = `<b>${esc(pool[i].name)}</b><button class="pill" data-act="wheelstar">Give a star</button>`; burst(out, '✨'); } };
      setTimeout(done, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 4300); // matches the 4.2s spin in style.css
    },
    wheelstar(b) { const c = cls(); if (linkedPoints(c)) { b.disabled = true; return awardShared('wheel',[wheelPick]).then(saved => { if (!saved) b.disabled = false; }); } if (C.award(c, wheelPick, 1, 'Name wheel')) { save(); burst(b); b.disabled = true; toast('Star given.'); } },
    tset(b) { stopTimer(); timer.left = timer.total = b.dataset.m * 60; paintTimer(); },
    treset() { stopTimer(); timer.left = timer.total; paintTimer(); },
    tgo() {
      if (timer.end) { stopTimer(); return paintTimer(); }
      if (!timer.left) timer.left = timer.total;
      timer.end = Date.now() + timer.left * 1000;
      timer.tick = setInterval(() => { if (Date.now() >= timer.end) { stopTimer(); timer.left = 0; beep(); toast('Time is up!'); } paintTimer(); }, 250); paintTimer();
    },
    roll() { const d = $('#dice'); d.classList.remove('rolling'); void d.offsetWidth; d.classList.add('rolling'); d.innerHTML = [0, 0].map(() => `<span>${'⚀⚁⚂⚃⚄⚅'[Math.floor(Math.random() * 6)]}</span>`).join(''); },
    dellink(b) { state.links = state.links.filter(l => l.id !== b.dataset.id); save(); render(); },
    delstudent(b) { const c = cls(), s = c.students.find(x => x.id === b.dataset.sid); if (s && confirm(`Remove ${s.name} and their ${s.points} stars?`)) { c.students = c.students.filter(x => x !== s); save(); render(); } },
    delclass() { const c = cls(); if (confirm(`Delete ${c.name} with all its stars and attendance? Download a backup first if you may need it.`)) { state.classes = state.classes.filter(x => x !== c); state.activeClass = state.classes[0] ? state.classes[0].id : null; save(); render(); } },
    sample() { const c = C.newClass('Sample class', ['Ayesha', 'Bilal', 'Chen', 'Dania', 'Emre', 'Fatima', 'Gabriel', 'Hana', 'Ibrahim', 'Jasmine', 'Karim', 'Layla']); c.students.forEach((s, i) => C.award(c, s.id, (i * 7) % 12 + 2, 'Great start')); addClasses([c], 'the sample'); },
    cglocal() { addClasses(readClassGroveLocal(), 'ClassGrove'); },
    cgfile() { pickFile(o => addClasses(C.fromClassGrove(o, ''), 'the ClassGrove backup')); },
    backup() { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'skyclass', saved: new Date().toISOString(), state })], { type: 'application/json' })); a.download = `skyclass-backup-${C.today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); },
    restore() { pickFile(o => { if (!o || o.app !== 'skyclass' || !o.state) return toast('That is not a Skyclass backup file.'); if (!confirm('Replace everything on this device with the backup?')) return; state = C.normalize(o.state); save(); render(); toast('Backup restored.'); }); },
    who(b) { ui.who = b.dataset.sid; save(); render(); },
    notme() { clearFamily(); saveLocal(); render(); },
    refreshfamily() { if (famCode) return openFamily(famCode, false, Boolean(ui.code), true); },
    signup(b) { signIn(b.form, true); },
    async signout() { prepRun?.abort(); schoolDecks = null; clearTimeout(syncT); if (dlg.open) closeDlg(); selectedLearners.clear(); lastSharedAward = retryAward = null; Object.assign(cloud, { user: null, school: null, shared: [], base: null, codes: [], res: {}, moods: {}, logins: [], pins: [], fails: [], users: [], avatars: {}, coteachers: [], notes: [] }); render(); await sb.auth.signOut(); toast('Signed out.'); },
    makecodes(button) { return issuePasses(button); },
    recode(button) {
      if (button.dataset.rotate && !confirm('Replace this pass? Its old code and QR link will stop working.')) return;
      return issuePasses(button);
    },
    async retirecode(button) {
      const c = cls(), owner = cloud.school, sid = button.dataset.sid;
      if (!isOwner() || !c?.students.some(s=>s.id === sid) || !confirm('Turn off the old shared code for this child?')) return;
      button.disabled = true;
      const { error } = await sb.from('sky_codes').delete().match({owner,class_id:c.id,student_id:sid,kind:'legacy'});
      if (error) { button.disabled = false; return toast('Could not retire the shared code.'); }
      await loadCodes(); if (cloud.school === owner && ui.role === 'teacher') render();
    },
    showpass(button) {
      if (!isOwner()) return;
      const c = cls(), pass = cloud.codes.find(p=>p.code === button.dataset.code && p.class_id === c?.id && ['parent','student'].includes(p.kind));
      const child = pass && c.students.find(s=>s.id === pass.student_id); if (!child) return;
      const href = passLink(pass), qr = qrcode(0,'M');
      qr.addData(href); qr.make();
      openDlg(`<div class="panel pass-card"><button class="pill" data-act="closedlg">Close</button><h2>${pass.kind === 'parent' ? 'Parent pass' : 'Student pass'}</h2><p>${esc(child.name)} · ${esc(c.name)}</p><img src="${qr.createDataURL(5,20)}" width="245" height="245" alt="Scan to open this private pass"><code>${esc(pass.code)}</code><div class="chips"><button class="pill" data-act="copycode" data-code="${esc(pass.code)}">Copy code</button><button class="btn" data-act="copycode" data-code="${esc(href)}">Copy private link</button></div><p>Anyone with this pass can open this view. Share it privately.</p></div>`);
    },
    profile(b) { profileSid = b.dataset.sid; paintProfile(); },
    async delpic() { const c = cls(); await sb.from('sky_avatars').delete().match({ owner: cloud.school, class_id: c.id, student_id: profileSid }); delete cloud.avatars[profileSid]; paintProfile(); render(); },
    async delnote(b) { if (!confirm('Delete this note? The family will no longer see it.')) return; const { error } = await sb.from('sky_notes').delete().eq('id', b.dataset.id); if (error) return toast('Could not delete. ' + error.message); cloud.notes = cloud.notes.filter(n => n.id !== b.dataset.id); paintProfile(); },
    async notephoto(b) {
      const back = dlg.open && profileSid && ui.role === 'teacher';
      const { data } = fam ? await sb.rpc('sky_family_note_photo', { p_code: famCode, p_note: b.dataset.id }) : await sb.from('sky_notes').select('photo').eq('id', b.dataset.id).maybeSingle();
      const src = fam ? data : data && data.photo; if (!src || !/^data:image\/(jpeg|png|webp);base64,/.test(src)) return toast('That photo could not be opened.');
      openDlg(`<div class="phead"><span>📷 Photo</span><button class="pill" data-act="${back ? 'profileback' : 'closedlg'}">${back ? 'Back' : 'Close'}</button></div><img class="viewer" src="${esc(src)}" alt="Photo from class"><span></span>`, 'player');
    },
    profileback() { paintProfile(); },
    async school(b) { if (b.dataset.owner === cloud.school) return; if (ui.dirty) await push(); setStatus('Loading…'); await openSchool(b.dataset.owner); toast(isOwner() ? 'Your classes.' : 'Shared classes opened.'); },
    async uninvite(b) { if (!confirm(`Stop sharing classes with ${b.dataset.email}?`)) return; await sb.from('sky_coteachers').delete().eq('email', b.dataset.email); await loadLogins(); render(); },
    async mkusers() { const c = cls(); const { data, error } = await sb.rpc('sky_make_usernames', { p_class: c.id }); if (error) return toast('Usernames could not be made. ' + error.message); await loadLogins(); render(); toast(`Made ${data} username${data === 1 ? '' : 's'}.`); },
    mission(b) { missionPack = packById(b.dataset.pack); if (missionPack) paintMission(); },
    readstory() { endGame(); openDlg(`<div class="phead"><span>📖 ${esc(missionPack.title)}</span><button class="pill" data-act="backmission">Back to mission</button></div><div id="game" class="gamebox"></div><span></span>`, 'player'); stopGame = SkyMissions.reader($('#game'), missionPack); },
    backmission() { endGame(); paintMission(); },
    station(b) {
      const p = missionPack, k = b.dataset.skill; endGame();
      openDlg(`<div class="phead"><span>${C.SKILLS4[k][0]} ${esc(p.title)}: ${C.SKILLS4[k][1]}</span><button class="pill" data-act="backmission">Back to mission</button></div><div id="game" class="gamebox"></div><span></span>`, 'player');
      stopGame = SkyMissions.run($('#game'), C.packStation(p, k), { fresh: () => C.packStation(p, k), done: (score, total) => stationDone(p, k, score, total) });
    },
    editpack(b) {
      const p = b.dataset.pack ? packById(b.dataset.pack) : null;
      openDlg(`<form data-form="pack" class="form"><h2 class="h">${p ? 'Edit story mission' : 'New story mission'}</h2><input type="hidden" name="id" value="${p ? esc(p.id) : ''}">
        <label class="wide">Write the mission<textarea name="text" rows="18" required placeholder="Title: My story&#10;Slides: https://drive.google.com/…&#10;Words:&#10;dog | 🐶 | an animal that barks&#10;Story:&#10;Every day, we go for a walk.&#10;Questions:&#10;What do they do every day? | go for a walk | go swimming | go to the zoo&#10;True or false:&#10;They walk every day. | true&#10;Speak:&#10;Thank you, neighbor!">${p ? esc(C.packText(p)) : ''}</textarea></label>
        <p class="hint wide"><b>Words:</b> word | picture emoji | meaning. <b>Story:</b> one sentence per line. <b>Questions:</b> question | right answer | wrong | wrong. <b>True or false:</b> sentence | true or false. <b>Speak:</b> sentences to say aloud. Listening uses the words and story, writing uses the words and short sentences.</p>
        <button class="btn">Save mission</button><button type="button" class="pill" data-act="closedlg">Cancel</button></form>`);
    },
    delpack(b) { const p = packById(b.dataset.pack); if (p && confirm(`Delete "${p.title}" and its scores in every class? Stars already given stay.`)) { state.packs = state.packs.filter(x => x !== p); state = C.normalize(state); save(); render(); } },
    packstart(b) { const c = cls(), p = packById(b.dataset.pack); if (!p || stationsOf(c, p.id).length) return; C.SKILL_IDS.forEach(k => c.assign.push({ id: `${p.id}:${k}`, pack: p.id, skill: k, t: Date.now() })); state = C.normalize(state); save(); render(); toast(`${p.title} started for ${c.name}.`); },
    packstop(b) { const c = cls(); if (!confirm('Stop this mission for the class? Its scores in this class are removed; stars already given stay.')) return; c.assign = c.assign.filter(a => a.pack !== b.dataset.pack); state = C.normalize(state); save(); render(); },
    async packprog(b) { if (cloud.user) { await loadExtras(); creditAll(); } packProgress(cls(), packById(b.dataset.pack)); },
    async refreshprog(b) { await loadExtras(); creditAll(); packProgress(cls(), packById(b.dataset.pack)); },
    classpick(b) { openRoster(b.dataset.code); },
    rosterout() { roster = null; pinFor = null; render(); },
    rosterpick(b) { pinFor = roster.students.find(s => s.id === b.dataset.sid); pinTyped = ''; render(); },
    pinback() { pinFor = null; pinTyped = ''; render(); },
    pinclear() { pinTyped = ''; render(); },
    pinkey(b) { if (pinTyped.length >= 4) return; pinTyped += b.dataset.k; tone(); render(); if (pinTyped.length === 4) tryPin(); },
    async ipadon() {
      const c = cls(), code = Array.from(crypto.getRandomValues(new Uint8Array(8)), x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join('');
      const { error } = await sb.from('sky_class_logins').insert({ code, class_id: c.id }); if (error) return toast('iPad login could not be turned on. ' + error.message);
      await acts.ipadpins(); },
    async ipadpins() {
      const c = cls(), rows = c.students.filter(s => !cloud.pins.some(p => p.class_id === c.id && p.student_id === s.id)).map(s => ({ class_id: c.id, student_id: s.id, pin: newPin() }));
      if (rows.length) { const { error } = await sb.from('sky_pins').insert(rows); if (error) return toast('PINs could not be made. ' + error.message); }
      await sb.rpc('sky_make_usernames', { p_class: c.id }); await loadLogins(); render(); toast('Student sign-in is on. Print the sign-in cards for your class.'); },
    async pinunlock() { const c = cls(); const { error } = await sb.from('sky_pin_fails').delete().match({ class_id: c.id }); if (error) return toast('Could not unlock. ' + error.message); await loadLogins(); render(); toast('Unlocked. They can try their PIN again.'); },
    async ipadoff() { const c = cls(); if (!confirm(`Turn off iPad login for ${c.name}? The class code and picture PINs stop working. Turning it on again makes new ones.`)) return; await sb.from('sky_class_logins').delete().match({ class_id: c.id }); await sb.from('sky_pins').delete().match({ class_id: c.id }); await sb.from('sky_pin_fails').delete().match({ class_id: c.id }); await loadLogins(); render(); },
    pincards() {
      const c = cls(), login = cloud.logins.find(l => l.class_id === c.id), w = window.open('', '_blank'); if (!w || !login) return toast('Allow pop-ups for this site to print PIN cards.');
      const cards = c.students.map(s => { const p = cloud.pins.find(x => x.class_id === c.id && x.student_id === s.id), u = cloud.users.find(x => x.class_id === c.id && x.student_id === s.id); return p ? `<div class="card"><b>${esc(s.name)}</b>${u ? `<span class="user">Username: <b>${esc(u.username)}</b></span>` : ''}<span class="pics">${[...p.pin].map(d => PIN_PICS[+d - 1]).join(' ')}</span><small>Class code ${esc(login.code)}</small></div>` : ''; }).join('');
      w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(c.name)} PIN cards</title><style>body{font:16px system-ui,sans-serif;margin:1cm}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:.4cm}.card{border:2px dashed #888;border-radius:12px;padding:.4cm;display:grid;gap:.2cm;text-align:center;break-inside:avoid}.card b{font-size:20px}.user{font-size:15px}.user b{font-size:18px;font-family:monospace}.pics{font-size:38px;letter-spacing:.1em}small{color:#555}@media print{button{display:none}}</style>
        <button onclick="print()">Print</button><h2>${esc(c.name)}: secret picture PINs</h2><p>Site: ${esc(location.host + location.pathname)}. Cut out the cards. Children sign in at school or home with their username, then tap their four pictures in order. Parents use the same card to see their child's page.</p><div class="grid">${cards}</div>`);
      w.document.close(); },
    setplay(b) {
      const set = setById(b.dataset.set), g = GAME(b.dataset.game); if (!set || !g) return;
      const aid = b.dataset.assign, s = ui.role === 'teacher' ? null : student(), c = cls();
      openDlg(`<div class="phead"><span>${g.icon} ${esc(set.title)}: ${g.title}</span><button class="pill" data-act="closedlg">Close</button></div><div id="game" class="gamebox"></div><span></span>`, 'player');
      stopGame = SkyGames.startSet(g.id, $('#game'), set, aid && s && c ? (score, total) => saveScore(c, aid, s, score, total) : null);
    },
    editset(b) {
      const set = b.dataset.set ? setById(b.dataset.set) : null;
      openDlg(`<form data-form="set" class="form"><h2 class="h">${set ? 'Edit question set' : 'New question set'}</h2><input type="hidden" name="id" value="${set ? esc(set.id) : ''}">
        <label class="wide">Title<input name="title" maxlength="60" required value="${set ? esc(set.title) : ''}" placeholder="Week 3 spelling"></label>
        <label class="wide">One per line<textarea name="text" rows="12" required placeholder="cat&#10;dog&#10;A pet that says moo | cow&#10;What is 3 + 4? | 7">${set ? esc(C.setText(set)) : ''}</textarea></label>
        <p class="hint wide">Write a word on its own for spelling, or <b>question | answer</b> for flashcards and quizzes. A quiz needs at least two different answers. Spelling uses the answer when there is one, so <b>A pet that says moo | cow</b> asks the child to spell cow.</p>
        <button class="btn">Save set</button><button type="button" class="pill" data-act="closedlg">Cancel</button></form>`);
    },
    delset(b) { const set = setById(b.dataset.set); if (set && confirm(`Delete "${set.title}"? Practice already assigned from it will be removed too.`)) { state.sets = state.sets.filter(x => x !== set); state = C.normalize(state); save(); render(); } },
    assign(b) {
      const set = setById(b.dataset.set), c = cls(); if (!set || !c) return;
      openDlg(`<form data-form="assign" class="form"><h2 class="h">Assign "${esc(set.title)}" to ${esc(c.name)}</h2><input type="hidden" name="set" value="${esc(set.id)}">
        <fieldset class="wide gamepick"><legend>Game</legend>${C.setGames(set).map((g, i) => `<label class="check"><input type="radio" name="game" value="${g}" ${i ? '' : 'checked'}> ${GAME(g).icon} ${GAME(g).title}</label>`).join('')}</fieldset>
        <label>Due date (optional)<input type="date" name="due"></label>
        <p class="hint wide">Students see it under Practice. At home they need their family code; scores come back to you after they play.</p>
        <button class="btn">Assign</button><button type="button" class="pill" data-act="closedlg">Cancel</button></form>`);
    },
    unassign(b) { const c = cls(); if (confirm('Remove this assignment and its scores from the class?')) { c.assign = c.assign.filter(a => a.id !== b.dataset.id); delete c.results[b.dataset.id]; save(); render(); } },
    results(b) {
      const c = cls(), a = c.assign.find(x => x.id === b.dataset.id); if (!a) return;
      const rows = c.students.map(s => [s, resultFor(c, a.id, s.id)]).sort((x, y) => (y[1] ? pct(y[1]) + 1 : 0) - (x[1] ? pct(x[1]) + 1 : 0));
      const played = rows.filter(r => r[1]), avg = played.length ? Math.round(played.reduce((n, r) => n + pct(r[1]), 0) / played.length) : null;
      openDlg(`<div class="phead"><span>${GAME(a.game).icon} ${esc(setById(a.setId).title)}: ${GAME(a.game).title}</span><button class="pill" data-act="closedlg">Close</button></div>
        <p>${played.length} of ${c.students.length} played${avg === null ? '' : `, class average ${avg}%`}.</p>
        <div class="rows">${rows.map(([s, r]) => `<div class="row">${avatar(s)}<span class="nm">${esc(s.name)}</span>${r ? `<span class="meter sm"><i style="width:${pct(r)}%"></i></span><span class="done ${pct(r) >= 80 ? 'ok' : ''}">${r.best}/${r.total}</span><small>${r.tries} ${r.tries === 1 ? 'try' : 'tries'}</small>` : '<span class="done new">Not yet</span>'}</div>`).join('')}</div>`);
    },
    async refresh() { await loadExtras(); render(); toast('Scores refreshed.'); },
    print(b) {
      const set = setById(b.dataset.set), w = set && window.open('', '_blank'); if (!w) return toast('Allow pop-ups for this site to print worksheets.');
      const items = set.items.slice(0, 40), spell = items.map(C.spellTarget);
      const line = (it, i) => it.a ? `<li>${esc(it.q)}<span class="blank"></span></li>` : spell[i] ? `<li><span class="mix">${esc(SkyGames.scramble(spell[i]).toUpperCase().split('').join(' '))}</span><span class="blank"></span></li>` : `<li>${esc(it.q)}<span class="blank long"></span></li>`;
      w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(set.title)}</title><style>body{font:17px/1.6 system-ui,sans-serif;margin:2cm;color:#111}h1{font-size:26px;margin:0 0 4px}.meta{display:flex;gap:3em;margin:10px 0 24px}li{margin:14px 0}.blank{display:inline-block;border-bottom:1.5px solid #333;min-width:9em;margin-left:1em}.blank.long{display:block;min-width:100%;margin:22px 0 0}.mix{letter-spacing:.15em;font-weight:700}.key{page-break-before:always}.key li{margin:4px 0}@media print{button{display:none}}</style>
        <button onclick="print()">Print</button><h1>${esc(set.title)}</h1><div class="meta"><span>Name: ________________</span><span>Date: ____________</span></div>
        <p>${items.some(it => it.a) ? 'Write the answer on the line.' : 'Unscramble each word and write it on the line.'}</p><ol>${items.map(line).join('')}</ol>
        <section class="key"><h1>Answer key</h1><ol>${items.map((it, i) => `<li>${esc(it.a || spell[i] || it.q)}</li>`).join('')}</ol></section>`);
      w.document.close();
    },
    kiosk() { paintKiosk(); },
    kioskpick(b) { const c = cls(), s = c.students.find(x => x.id === b.dataset.sid); if (!s) return;
      openDlg(`<div class="phead"><span>Morning check-in</span><button class="pill" data-act="kiosk">Back</button></div><div class="slide"><span class="big">${ANIMALS[hash(s.name) % ANIMALS.length]}</span><h2>Hi ${esc(s.name.split(' ')[0])}! How are you feeling?</h2>
        <div class="moods big">${[5, 4, 3, 2, 1].map(v => `<button data-act="kioskmood" data-sid="${esc(s.id)}" data-v="${v}"><span>${C.MOODS[v][0]}</span>${C.MOODS[v][1]}</button>`).join('')}</div></div><span></span>`, 'player'); },
    kioskmood(b) { const c = cls(), day = C.today(); (c.checkin[day] = c.checkin[day] || {})[b.dataset.sid] = +b.dataset.v; save(); tone(); render(); paintKiosk(); },
    mood(b) { checkIn(+b.dataset.v); },
    moodagain() { const c = cls(), s = student(), day = C.today(); if (c.checkin[day]) delete c.checkin[day][s.id]; delete cloud.moods[`${c.id}|${s.id}|${day}`]; render(); },
    race(b) {
      const c = cls(), r = c.race = raceOf(c), t = r.teams[+b.dataset.i]; if (!t) return;
      const before = t.score; t.score = Math.max(0, Math.min(9999, t.score + +b.dataset.d));
      if (before < r.target && t.score >= r.target) { party(); toast(`${t.name} reached the planet!`); }
      save(); const box = $('#race'); if (box) box.outerHTML = raceHTML(c); if (+b.dataset.d > 0) burst($(`#race .lane:nth-child(${+b.dataset.i + 1}) .rk`), '✨');
    },
    racereset() { const c = cls(); c.race = raceOf(c); c.race.teams.forEach(t => { t.score = 0; }); save(); $('#race').outerHTML = raceHTML(c); },
    raceask() { const set = setById($('#raceset').value); if (!set) return; const it = set.items[Math.floor(Math.random() * set.items.length)];
      $('#raceout').innerHTML = `<p class="g-clue">${esc(it.q)}</p>${it.a ? `<button class="pill" data-act="racereveal" data-a="${esc(it.a)}">Show answer</button>` : ''}`; },
    racereveal(b) { b.outerHTML = `<p class="answer">${esc(b.dataset.a)}</p>`; },
    copycode(b) { navigator.clipboard.writeText(b.dataset.code).then(() => toast('Copied.'), () => toast('Copy did not work. Select the code and copy it by hand.')); },
  };

  /* ---------- online: teacher account, saving, family codes ---------- */
  function setStatus(t) { cloud.status = t; const el = $('#sync'); if (el) el.textContent = t; }
  async function issuePasses(button) {
    const c = cls(), owner = cloud.school, user = cloud.user;
    if (!isOwner() || !c) return;
    button.disabled = true;
    try {
      if (ui.dirty) await push();
      if (ui.dirty || cloud.user !== user || cloud.school !== owner) return toast('Save the class before making passes.');
      const { data, error } = await sb.rpc('sky_issue_passes', {p_class:c.id,p_student:button.dataset.sid || null,p_kind:button.dataset.kind || null,p_rotate:button.dataset.rotate === 'true'});
      if (error) return toast('Could not create passes. Try again.');
      if (cloud.user !== user || cloud.school !== owner) return;
      await loadCodes();
      if (ui.role === 'teacher') render();
      toast(data ? `${data} ${data === 1 ? 'pass' : 'passes'} ready.` : 'No new passes were needed.');
    } finally { button.disabled = false; }
  }
  // Mission stars earned at home become class points on the teacher's device, once each.
  function creditAll() { if (cloud.user && !isOwner()) return 0; /* only the owner's screen credits, so stars are never counted twice */ let n = 0; for (const c of state.classes) n += C.creditStars(c, state.packs, getRes(c)); if (n) save(); return n; }
  async function loadExtras() {
    if (!cloud.user) return;
    const since = C.today(new Date(Date.now() - 14 * 864e5));
    const [r, m] = await Promise.all([sb.from('sky_results').select('class_id,student_id,assign_id,best,total,tries,updated_at'), sb.from('sky_checkins').select('class_id,student_id,day,mood').gte('day', since)]);
    cloud.res = {}; (r.data || []).forEach(x => { cloud.res[`${x.class_id}|${x.student_id}|${x.assign_id}`] = { best: x.best, total: x.total, tries: x.tries, t: Date.parse(x.updated_at) || 0 }; });
    cloud.moods = {}; (m.data || []).forEach(x => { cloud.moods[`${x.class_id}|${x.student_id}|${x.day}`] = x.mood; });
  }
  async function saveScore(c, aid, s, score, total, quiet) {
    if (fam) {
      const { data } = await sb.rpc('sky_family_play', { p_code: famCode, p_assign: aid, p_score: score, p_total: total });
      if (!data) return toast('Your score could not be sent. Check your connection and play again.');
    }
    C.recordResult(c, aid, s.id, score, total); if (!fam) save(); render(); if (!quiet) toast(fam ? 'Score sent to your teacher.' : 'Score saved.');
  }
  async function checkIn(v) {
    const c = cls(), s = student(), day = C.today(); if (!c || !s) return;
    if (fam) { const { data } = await sb.rpc('sky_family_checkin', { p_code: famCode, p_day: day, p_mood: v }); if (!data) return toast('Your check-in could not be sent. Try again.'); }
    (c.checkin[day] = c.checkin[day] || {})[s.id] = v; if (!fam) save(); render(); toast('Thanks for checking in!');
  }
  function paintKiosk() {
    const c = cls(), day = C.today();
    openDlg(`<div class="phead"><span>Morning check-in: tap your name</span><button class="pill" data-act="closedlg">Done</button></div>
      <div class="cards kiosk">${c.students.map(s => { const m = moodOf(c, s.id, day); return `<div class="card"><button class="give${m ? ' did' : ''}" data-act="kioskpick" data-sid="${esc(s.id)}">${avatar(s)}<span class="nm">${esc(s.name)}</span>${m ? `<span class="mood">${C.MOODS[m][0]}</span>` : ''}</button></div>`; }).join('')}</div><span></span>`, 'player');
  }
  function tone() { try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 784; g.gain.value = .12; o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + .15); } catch { /* sound is optional */ } }
  const NOTE_KINDS = { star: ['⭐', 'Great work'], kind: ['💛', 'Kindness'], work: ['📚', 'Hard work'], remind: ['🔔', 'Reminder'], moment: ['📸', 'Class moment'] };
  const noteHTML = (n, teacher) => `<article class="note k-${esc(n.kind)}"><b>${(NOTE_KINDS[n.kind] || NOTE_KINDS.moment)[0]} ${(NOTE_KINDS[n.kind] || NOTE_KINDS.moment)[1]}</b>${n.body ? `<p>${esc(n.body)}</p>` : ''}
    <small>${niceDate(n.t)}</small>${n.photo ? `<button class="pill" data-act="notephoto" data-id="${esc(n.id)}">📷 See photo</button>` : ''}${teacher ? `<button class="x" data-act="delnote" data-id="${esc(n.id)}" aria-label="Delete note">✕</button>` : ''}</article>`;
  function photoControls(kind, facing) {
    return `<div class="photo-controls" data-photo-kind="${kind}" data-facing="${facing}">
      <div class="chips"><button type="button" class="pill" data-act="cameraopen">📷 Take photo</button><button type="button" class="pill" data-act="choosephoto">Choose file</button></div>
      <input type="file" ${kind === 'notephoto' ? 'name="photo"' : ''} accept="image/*" data-change="${kind}" hidden>
      <p class="photo-status" role="status"></p><div class="photo-preview" hidden></div>
    </div>`;
  }
  function stopPhoto() {
    const run = cameraRun;
    cameraRun = null;
    if (!run) return;
    run.stream?.getTracks().forEach(track=>track.stop());
    run.panel.hidden = true;
    run.panel.replaceChildren();
    run.controls.querySelector('.photo-status').textContent = '';
  }
  async function openPhoto(controls) {
    stopPhoto();
    const message = controls.querySelector('.photo-status');
    message.textContent = '';
    if (!navigator.mediaDevices?.getUserMedia) {
      message.textContent = 'The camera is unavailable here. Open Skyclass in your browser or choose a file.';
      return;
    }
    const panel = controls.querySelector('.photo-preview');
    panel.hidden = false;
    panel.innerHTML = '<video autoplay muted playsinline aria-label="Camera preview"></video><div class="chips"><button type="button" class="btn" data-act="camerasnap" disabled>Take picture</button><button type="button" class="pill" data-act="cameracancel">Cancel</button></div>';
    const run = {controls,panel,stream:null,frame:null};
    const video = panel.querySelector('video'), snap = panel.querySelector('[data-act="camerasnap"]');
    cameraRun = run;
    message.textContent = 'Starting the camera…';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:controls.dataset.facing}},audio:false});
      if (cameraRun !== run || !controls.isConnected) { stream.getTracks().forEach(track=>track.stop()); return; }
      run.stream = stream;
      video.srcObject = stream;
      await video.play();
      if (cameraRun !== run) return;
      snap.disabled = false;
      message.textContent = 'Camera ready.';
    } catch (error) {
      if (cameraRun !== run) return;
      stopPhoto();
      const descriptions = {
        NotAllowedError:'Camera access was blocked. Allow Camera in your browser’s site settings, reload, and try again.',
        NotFoundError:'No camera was found. Connect or enable your camera, then try again.',
        NotReadableError:'The camera could not start. Close any other app using it and try again.'
      };
      message.textContent = (descriptions[error.name] || 'The camera could not start.') + ' You can still choose a file.';
    }
  }
  function snapPhoto() {
    const run = cameraRun, video = run?.panel.querySelector('video');
    if (!video?.videoWidth) return;
    const frame = document.createElement('canvas');
    const scale = Math.min(1,1000 / Math.max(video.videoWidth,video.videoHeight));
    frame.width = Math.max(1,Math.round(video.videoWidth*scale));
    frame.height = Math.max(1,Math.round(video.videoHeight*scale));
    frame.getContext('2d').drawImage(video,0,0,frame.width,frame.height);
    frame.setAttribute('role','img'); frame.setAttribute('aria-label','Captured photo preview');
    run.frame = frame;
    run.stream.getTracks().forEach(track=>track.stop());
    run.stream = null;
    video.remove();
    run.panel.querySelector('.chips').innerHTML = '<button type="button" class="btn" data-act="camerause">Use photo</button><button type="button" class="pill" data-act="cameraopen">Retake</button><button type="button" class="pill" data-act="cameracancel">Discard</button>';
    run.panel.prepend(frame);
    run.controls.querySelector('.photo-status').textContent = 'Review the photo before using it.';
    run.panel.querySelector('[data-act="camerause"]').focus();
  }
  function usePhoto() {
    const run = cameraRun;
    if (!run?.frame) return;
    run.panel.querySelector('[data-act="camerause"]').disabled = true;
    run.frame.toBlob(blob=>{
      if (cameraRun !== run || !run.controls.isConnected) return;
      const input = run.controls.querySelector('input[type="file"]');
      stopPhoto();
      if (!blob) { run.controls.querySelector('.photo-status').textContent = 'Could not capture the photo. Try again or choose a file.'; return; }
      acceptPhoto(input,new File([blob],'camera-photo.jpg',{type:'image/jpeg'}));
    },'image/jpeg',.9);
  }
  // Shrinks a photo in the browser before it is sent: small, private, and quick on school wifi.
  function shrinkImage(file, max, limit) {
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        for (const q of [.82, .7, .58, .45]) { const d = cv.toDataURL('image/jpeg', q); if (d.length < limit) return resolve(d); }
        reject(new Error('too big'));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not an image')); };
      img.src = url;
    });
  }
  let profileSid = null;
  async function acceptPhoto(input, file) {
    const kind = input.dataset.change, message = input.closest('.photo-controls').querySelector('.photo-status');
    if (!file) return;
    if (kind === 'notephoto') {
      if (input.form?.matches('[data-form="note"]')) {
        noteCaptures.set(input.form,file);
        message.textContent = 'Photo attached. It will be included when you save the note.';
      }
      return;
    }
    const own = kind === 'mypic', code = famCode, user = cloud.user, owner = cloud.school, c = cls(), sid = profileSid;
    const current = () => input.isConnected && (own ? ui.role === 'student' && code && famCode === code
      : ui.role === 'teacher' && staffReady() && cloud.user === user && cloud.school === owner && cls()?.id === c?.id && profileSid === sid);
    if (!current()) return;
    message.textContent = 'Saving photo…';
    try {
      const data = await shrinkImage(file,192,58000);
      if (!current()) return;
      if (own) {
        const {data:ok} = await sb.rpc('sky_family_avatar',{p_code:code,p_data:data});
        if (!ok) throw Error('Photo could not be saved.');
        if (current()) { famExtra.avatar = data; render(); toast('New picture saved!'); }
      } else {
        const {error} = await sb.from('sky_avatars').upsert({owner,class_id:c.id,student_id:sid,data});
        if (error) throw error;
        if (current()) { cloud.avatars[sid] = data; paintProfile(); render(); toast('Photo saved.'); }
      }
    } catch {
      if (current()) message.textContent = 'Could not save the photo. Try again or choose a JPG or PNG file.';
    }
  }
  async function paintProfile() {
    const c = cls(), s = c && c.students.find(x => x.id === profileSid); if (!s) return;
    const u = cloud.users.find(x => x.class_id === c.id && x.student_id === s.id), p = cloud.pins.find(x => x.class_id === c.id && x.student_id === s.id);
    const notes = cloud.notes.filter(n => n.class_id === c.id && n.student_id === s.id);
    openDlg(`<div class="phead"><span>${esc(s.name)}</span><button class="pill" data-act="closedlg">Close</button></div>
      <div class="profile"><section class="panel pcard">${avatar(s)}<div><h2>${esc(s.name)}</h2><p><strong>Student ID</strong> ${esc(studentDisplayId(c,s))}</p><p class="bigpts"><b>${s.points}</b> stars</p>
        ${u ? `<p>Username <b>${esc(u.username)}</b>${p ? ` · PIN ${[...p.pin].map(d => PIN_PICS[+d - 1]).join('')}` : ''}</p>` : ''}
        ${cloud.user ? `<div class="chips">${photoControls('kidpic','user')}${cloud.avatars[s.id] ? '<button class="pill" data-act="delpic">Remove photo</button>' : ''}</div>` : ''}</div></section>
        ${cloud.user ? `<form class="panel form" data-form="note"><h3 class="wide">Add a note for ${esc(s.name.split(' ')[0])}'s family</h3>
          <div class="chips wide kinds">${Object.entries(NOTE_KINDS).map(([k, [ic, l]], i) => `<label class="check"><input type="radio" name="kind" value="${k}" ${i ? '' : 'checked'}> ${ic} ${l}</label>`).join('')}</div>
          <label class="wide">Note<textarea name="body" rows="3" maxlength="500" placeholder="Helped a classmate tidy up after art."></textarea></label>
          <div class="wide"><b>Photo (optional)</b>${photoControls('notephoto','environment')}</div>
          <button class="btn">Save note</button></form>
          <h3 class="h">Notes</h3>${notes.length ? `<div class="notes">${notes.map(n => noteHTML(n, true)).join('')}</div>` : '<p class="empty">No notes yet. Parents see notes and photos on their child\'s page only.</p>'}`
        : '<p class="empty">Sign in under Classes to add photos and notes. They are saved online so families can see them.</p>'}</div><span></span>`, 'player');
  }
  async function loadNotes() {
    if (!cloud.user) return;
    const { data } = await sb.from('sky_notes').select('id,owner,class_id,student_id,kind,body,has_photo,created_at');
    cloud.notes = (data || []).filter(n => n.owner === cloud.school).map(n => ({ id: n.id, class_id: n.class_id, student_id: n.student_id, kind: n.kind, body: n.body, photo: n.has_photo, t: Date.parse(n.created_at) || 0 })).sort((a, b) => b.t - a.t);
  }
  const clone = x => JSON.parse(JSON.stringify(x));
  const BASEKEY = 'skyclass-base';
  function setBase(s) { cloud.base = clone(s); try { localStorage.setItem(BASEKEY, JSON.stringify({ school: cloud.school, state: cloud.base })); } catch { /* merging falls back to the server copy */ } }
  function getBase() { if (cloud.base) return cloud.base; try { const b = JSON.parse(localStorage.getItem(BASEKEY)); if (b && b.school === cloud.school) return C.normalize(b.state); } catch { /* none saved */ } return null; }
  async function loadSchool() {
    if (cloud.school === cloud.user.id) { const { data, error } = await sb.from('sky_schools').select('state,rev').eq('owner', cloud.user.id).maybeSingle(); return error ? { error } : { data }; }
    const { data, error } = await sb.rpc('sky_load_shared', { p_owner: cloud.school }); return error ? { error } : { data };
  }
  async function loadCodes() {
    const owner = cloud.school, user = cloud.user;
    if (!isOwner()) { cloud.codes = []; return; }
    const codes = [], pageSize = 500;
    while (true) {
      const {data,error} = await sb.from('sky_codes').select('owner,code,class_id,student_id,kind').eq('owner',owner)
        .order('code').range(codes.length,codes.length + pageSize - 1);
      if (cloud.school !== owner || cloud.user !== user) return;
      if (error) return toast('Could not load the private passes. Reopen the school to retry.');
      codes.push(...(data || []));
      if (data?.length !== pageSize) break;
    }
    cloud.codes = codes;
  }
  // Saves this device's copy. If another device or co-teacher saved first, both sets of changes are merged and saved again.
  async function push() {
    if (!cloud.user) return;
    const user = cloud.user, school = cloud.school;
    const current = () => cloud.user === user && cloud.school === school;
    for (let tries = 0; tries < 4; tries++) {
      const own = cloud.school === cloud.user.id;
      const { data, error } = own ? await sb.rpc('sky_save', { p_state: state, p_rev: cloud.rev }) : await sb.rpc('sky_save_shared', { p_owner: cloud.school, p_state: state, p_rev: cloud.rev });
      if (!current()) return;
      if (error) return setStatus('Not saved online yet. Your changes are safe on this device.');
      if (data !== null) { cloud.rev = ui.rev = data; ui.dirty = false; ui.owner = cloud.user.id; ui.school = cloud.school; setBase(state); saveLocal(); setStatus('Saved online'); return; }
      const fresh = await loadSchool(); if (!current()) return;
      if (fresh.error || !fresh.data) return setStatus('Could not reach online storage. Working from this device.');
      const server = C.normalize(fresh.data.state);
      state = C.mergeStates(getBase() || server, state, server); cloud.rev = fresh.data.rev; render();
    }
    setStatus('Busy saving. Your changes are safe on this device and will be sent again.');
  }
  async function pull() {
    const user = cloud.user, school = cloud.school;
    const { data, error } = await loadSchool();
    if (cloud.user !== user || cloud.school !== school) return;
    if (error) return setStatus('Could not reach online storage. Working from this device.');
    if (!data) { if (cloud.school !== cloud.user.id) return setStatus('Those classes are no longer shared with you.'); state = C.emptyState(); cloud.rev = 0; return push(); }
    state = C.normalize(data.state); cloud.rev = ui.rev = data.rev; ui.dirty = false; ui.owner = cloud.user.id; ui.school = cloud.school; last = null; setBase(state); saveLocal(); setStatus('Saved online'); render();
  }
  async function openSchool(owner) {
    cloud.school = owner; cloud.base = null;
    if (ui.owner === cloud.user.id && (ui.school || cloud.user.id) === owner && ui.dirty && getBase()) { cloud.rev = ui.rev || 0; await push(); } else await pull();
    if (cloud.user) { await loadCodes(); await loadExtras(); await loadLogins(); await loadNotes(); if (isOwner()) creditAll(); }
    render();
  }
  async function refreshSchool() {
    if (!staffReady() || ui.role !== 'teacher' || ui.tab === 'prep' || ui.dirty || dlg.open) return;
    const user = cloud.user, school = cloud.school;
    const { data, error } = await loadSchool();
    if (cloud.user !== user || cloud.school !== school || ui.tab === 'prep' || ui.dirty || dlg.open) return;
    if (error || !data) { setStatus('Could not refresh the school. Check your connection or class access.'); return; }
    if (data.rev <= cloud.rev) return;
    const active = state.activeClass;
    state = C.normalize({ ...data.state, activeClass: active });
    cloud.rev = ui.rev = data.rev; last = null; setBase(state); saveLocal(); setStatus('Saved online'); render();
  }
  async function startSync(user) {
    cloud.user = user;
    const { data } = await sb.rpc('sky_shared_schools'); if (cloud.user !== user) return;
    cloud.shared = Array.isArray(data) ? data : [];
    const back = ui.school && (ui.school === user.id || cloud.shared.some(s => s.owner === ui.school)) ? ui.school : user.id;
    await openSchool(back);
  }
  async function signIn(f, create) {
    if (!f.reportValidity()) return;
    const cred = { email: f.email.value.trim(), password: f.password.value };
    const { data, error } = create ? await sb.auth.signUp({ ...cred, options: { emailRedirectTo: location.origin + location.pathname } }) : await sb.auth.signInWithPassword(cred);
    if (error) return toast(error.message);
    if (!data.session) return toast('Account created. Open the confirmation email, then sign in here.');
    await startSync(data.session.user); toast('Signed in.');
  }
  const passPattern = /^[A-HJ-NP-Z2-9]{10}(?:[A-HJ-NP-Z2-9]{6})?$/;
  function clearFamily() {
    familyRequest += 1; familyDay = ''; familyBook = []; familyBookError = false;
    ui.who = null; ui.code = null; fam = null; famCode = null; famExtra = null;
    roster = null; pinFor = null; pinTyped = '';
    if (dlg.open) closeDlg();
  }
  async function openFamily(code, quiet, keep = true, refresh = false) {
    const role = ui.role, request = ++familyRequest;
    if (!['parent','student'].includes(role) || !passPattern.test(code)) {
      if (!quiet) toast('Enter the code from your teacher’s pass.');
      return;
    }
    const current = () => request === familyRequest && ui.role === role;
    const { data, error } = await sb.rpc('sky_family_view', { p_code: code });
    if (!current()) return;
    if (error) { if (!quiet) toast('Could not reach the class. Check your connection and try again.'); return; }
    if (!data?.student?.id || !data.class?.id || (data.access && !['legacy',role].includes(data.access))) {
      clearFamily(); saveLocal(); render();
      return toast(data?.access && data.access !== 'legacy' ? `This is a ${data.access} pass. Open that view or scan its QR code.` : 'That pass did not work. Check it with your teacher.');
    }
    const sid = data.student.id, results = {}, checkin = {};
    for (const a of data.assign || []) { const r = C.mergeResult(data.localResults?.[a.id], data.homeResults?.[a.id]); if (r) results[a.id] = { [sid]: r }; }
    for (const src of [data.localCheckins || {}, data.homeCheckins || {}]) for (const [d, v] of Object.entries(src)) if (v) checkin[d] = { [sid]: v };
    const next = C.normalize({ classes: [{ ...data.class, students: [data.student], assign: data.assign, results, checkin, credit: data.credit }], lessons: data.lessons, lib: data.lib, sets: data.sets, packs: data.packs });
    const childClass = next.classes[0];
    if (!childClass?.students.length) return toast('That pass did not work. Check it with your teacher.');
    C.creditStars(childClass, next.packs, (aid, s) => childClass.results[aid]?.[s]);
    const [extra, book] = await Promise.all([sb.rpc('sky_family_extra', {p_code:code}), sb.rpc('sky_daily_book', {p_code:code})]);
    if (!current()) return;
    childClass.total = data.class.total; fam = next; famCode = code; ui.code = keep ? code : null;
    famExtra = extra.data || { avatar: null, username: null, notes: [] };
    if (!refresh || !book.error) familyBook = Array.isArray(book.data) ? book.data : [];
    familyBookError = Boolean(book.error);
    saveLocal(); render();
    if (refresh) toast('Progress updated.');
  }
  function afterAward(c) { const won = C.classTotal(c) >= c.goal.target; if (won && !wonAt[c.id]) { party(); toast(`Goal reached: ${c.goal.reward}!`); } wonAt[c.id] = won; save(); refreshSky(c); const u = app.querySelector('[data-act="undo"]'); if (u) u.disabled = !last; }

  async function awardShared(skill, students = null, undo = null) {
    if (!staffReady() || awardPending || !linkedPoints(cls())) return false;
    const user = cloud.user, school = cloud.school, classroom = cls();
    const request = { p_owner: school, p_class: classroom.id, p_skill: skill, p_students: students, p_undo: undo };
    const fingerprint = JSON.stringify(request);
    if (retryAward && retryAward.fingerprint !== fingerprint) {
      toast('The last award could not be confirmed. Retry that same action before giving another award.');
      return false;
    }
    const id = retryAward?.id || crypto.randomUUID();
    const stillHere = () => cloud.user === user && cloud.school === school;
    awardPending = true;
    render();
    const status = $('#award-status');
    if (status) status.textContent = 'Saving to ClassGrove…';
    let message = '';
    try {
      const { data, error } = await sb.rpc('sky_award_shared', { ...request, p_request: id });
      if (!stillHere()) return false;
      if (error || !data) {
        const known = { POINTS_PERMISSION_REQUIRED: 'Your account needs points permission for this ClassGrove class.', CLASS_ACCESS_REQUIRED: 'Your account no longer has access to this class.', ROSTER_CHANGED: 'The class roster changed. Refresh before awarding points.', UNDO_UNAVAILABLE: 'That award is no longer available to undo.', BALANCE_CHANGED: 'The balances have changed, so this award could not be applied.', INVALID_AWARD: 'Choose a valid skill and students.' };
        message = known[error?.message];
        if (!message) {
          retryAward = { id, fingerprint, request };
          message = 'Save could not be confirmed. Retry the same action to check it without giving duplicate points.';
        } else retryAward = null;
        return false;
      }
      retryAward = null;
      if (!data.count) { message = 'No eligible students received points.'; return false; }
      lastSharedAward = undo ? null : { id: data.id, classId: classroom.id };
      if (cls()?.id === classroom.id) selectedLearners.clear();
      const current = state.classes.find(c => c.id === classroom.id);
      for (const student of current?.students || []) if (Object.hasOwn(data.balances || {}, student.id)) student.points = data.balances[student.id];
      message = undo ? 'Saved · last award undone.' : `Saved · ${data.count} ${data.count === 1 ? 'student' : 'students'} awarded.`;
      await refreshSchool().catch(() => {});
      return true;
    } catch {
      if (stillHere()) { retryAward = { id, fingerprint, request }; message = 'Save could not be confirmed. Retry the same action.'; }
      return false;
    } finally {
      awardPending = false;
      if (stillHere()) {
        if (!dlg.open) render();
        const currentStatus = $('#award-status');
        if (currentStatus) currentStatus.textContent = message;
        if (message) toast(message);
      }
    }
  }

  const forms = {
    post(f) { const c = cls(), profile = cloud.user.user_metadata || {}; c.posts.push({ id: C.uid(), kind: f.kind.value, text: f.text.value, day:f.day.value, teacher:profile.full_name || profile.name || 'Class teacher', due: f.kind.value === 'homework' ? f.due.value : '', t: Date.now() }); state = C.normalize(state); toast('Posted.'); },
    goal(f) { const c = cls(); c.goal = { target: +f.target.value, reward: f.reward.value }; state = C.normalize(state); closeDlg(); },
    lesson(f) { const l = C.parseLessonText(f.title.value, f.subject.value, f.text.value); if (!l) return toast('Write at least one slide.'), false; state.lessons.push(l); closeDlg(); toast('Lesson saved.'); },
    link(f) { const l = C.cleanLink({ title: f.title.value, url: f.url.value }); if (!l) return toast('That address does not look right. Try something like website.com.'), false; state.links.push(l); },
    rename(f) { cls().name = C.clip(f.name.value, 40) || cls().name; },
    addstudents(f) { const c = cls(), have = new Set(c.students.map(s => s.name.toLowerCase())), names = C.parseNames(f.names.value).filter(n => !have.has(n.toLowerCase())); if (!names.length) return toast('Type at least one new name.'), false; c.students.push(...names.map(n => C.newStudent(n))); toast(`Added ${names.length} student${names.length === 1 ? '' : 's'}.`); },
    newclass(f) { const c = C.newClass(f.name.value, C.parseNames(f.names.value)); state.classes.push(c); state.activeClass = c.id; if (c.students.length) ui.tab = 'board'; toast(`${c.name} created.`); },
    signin(f) { signIn(f, false); return false; },
    pack(f) {
      const id = f.id.value || undefined, p = C.parsePack(f.text.value, id); if (!p) return toast('A mission needs at least a story or some words.'), false;
      const i = state.packs.findIndex(x => x.id === p.id); if (i >= 0) state.packs[i] = p; else state.packs.push(p);
      state = C.normalize(state); closeDlg(); toast(`Saved "${p.title}". Press Start for your class when you are ready.`);
    },
    classlogin(f) { openRoster(f.code.value); return false; },
    userlogin(f) { const u = f.user.value.trim().toLowerCase(); if (!/^[a-z0-9][a-z0-9-]{2,23}$/.test(u)) return toast('Check your username on your card.'), false; pinFor = { user: u, name: u.split('-')[0], keep: f.keep.checked }; pinTyped = ''; render(); return false; },
    note(f) {
      const c = cls(), sid = profileSid, file = noteCaptures.get(f) || f.photo.files[0], btn = f.querySelector('.btn'); btn.disabled = true;
      (async () => {
        let photo = null;
        if (file) try { photo = await shrinkImage(file, 1000, 390000); } catch { btn.disabled = false; return toast('That photo could not be used. Try another one.'); }
        const row = { owner: cloud.school, class_id: c.id, student_id: sid, kind: f.kind.value, body: f.body.value.trim().slice(0, 500), photo };
        const { error } = await sb.from('sky_notes').insert(row); btn.disabled = false;
        if (error) return toast('The note was not saved. ' + error.message);
        await loadNotes(); paintProfile(); toast('Note saved. The family will see it.');
      })();
      return false;
    },
    invite(f) {
      const email = f.email.value.trim().toLowerCase(), classes = [...f.querySelectorAll('[name=cls]:checked')].map(x => x.value);
      if (email === (cloud.user.email || '').toLowerCase()) return toast('That is your own email.'), false;
      sb.from('sky_coteachers').upsert({ owner: cloud.user.id, email, classes }).then(async ({ error }) => { if (error) return toast('Could not invite. ' + error.message); await loadLogins(); render(); toast(`${email} can now sign in and see ${classes.length} class${classes.length === 1 ? '' : 'es'}.`); });
      return false;
    },
    set(f) {
      const id = f.id.value || undefined, set = C.parseSetText(f.title.value, f.text.value, id); if (!set) return toast('Write at least one line.'), false;
      const i = state.sets.findIndex(x => x.id === id); if (i >= 0) state.sets[i] = set; else state.sets.push(set);
      state = C.normalize(state); closeDlg(); toast(`Saved "${set.title}" with ${set.items.length} items.`);
    },
    assign(f) { const c = cls(); c.assign.push({ id: C.uid(), setId: f.set.value, game: f.game.value, due: f.due.value, t: Date.now() }); state = C.normalize(state); closeDlg(); toast('Assigned. Students will see it under Practice.'); },
    race(f) { const c = cls(), old = raceOf(c), names = f.names.value.split(',').map(x => x.trim()).filter(Boolean).slice(0, 6);
      if (names.length < 2) return toast('Write at least two team names, separated by commas.'), false;
      c.race = { teams: names.map(n => ({ name: n, score: (old.teams.find(t => t.name === n) || {}).score || 0 })), target: +f.target.value }; state = C.normalize(state); toast('Teams saved.'); },
    librepo(f) { libSync(f.repo.value); return false; },
    libdrive(f) { if (!isOwner()) return false; const id = C.driveId(f.drive.value); if (f.drive.value.trim() && !id) return toast('That does not look like a Drive folder link. Copy it from the folder\'s Share button.'), false; state.lib.drive = id; toast(id ? 'Drive folder saved.' : 'Drive folder removed.'); },
    aiprep(f) { generatePrep(f).catch(()=>toast('Could not prepare a draft. Check the topic and try again.')); return false; },
    famcode(f) { openFamily(f.code.value.trim().toUpperCase(), false, f.keep.checked); return false; },
    groups(f) { const c = cls(), g = C.makeGroups(wheelPool(c).map(s => s.name), +f.n.value); $('#groupsout').innerHTML = g.map((m, i) => `<div style="--h:${i * 55 % 360}"><b>Group ${i + 1}</b>${m.map(esc).join('<br>')}</div>`).join(''); return false; },
  };

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'), action = b?.dataset.act;
    if (!action || b.disabled || !Object.hasOwn(acts, action)) return;
    if (!signInActions.has(action) && !(action === 'signout' && cloud.user) && !(ui.role === 'teacher' ? staffReady() : fam)) return;
    if (ui.role !== 'teacher' && !signInActions.has(action) && !familyActions.has(action)) return;
    if (ui.role === 'parent' && ['mood','moodagain','mission','station','setplay'].includes(action)) return;
    acts[action](b);
  });
  document.addEventListener('submit', e => { const f = e.target, name = f.dataset.form; if (!Object.hasOwn(forms, name)) return; e.preventDefault(); if (!signInForms.has(name) && !(ui.role === 'teacher' && staffReady())) return; if (forms[name](f) !== false) { save(); render(); } });
  function updateLibraryFilters(field) {
    const results = $('#lib-results'); if (!results) return;
    if (field.dataset.change === 'lib-search') libraryView.query = field.value.slice(0,100);
    else if (field.dataset.change === 'lib-kind') libraryView.kind = field.value;
    else if (field.dataset.change === 'lib-hidden') libraryView.showHidden = field.checked;
    else return;
    results.innerHTML = resourceResults(ui.role === 'teacher');
  }
  document.addEventListener('input', e => { if (e.target.dataset.change === 'lib-search') updateLibraryFilters(e.target); });
  document.addEventListener('change', e => { if (e.target.dataset.change === 'family-day' && fam) { familyDay = e.target.value; render(); $('[data-change="family-day"]')?.focus(); } });
  document.addEventListener('change', e => { if (['lib-kind','lib-hidden'].includes(e.target.dataset.change)) updateLibraryFilters(e.target); });
  document.addEventListener('change', e => {
    const input = e.target;
    if (input.matches('.photo-controls input[type="file"]')) acceptPhoto(input,input.files[0]);
  });
  document.addEventListener('change', e => { if (e.target.dataset.change === 'class' && ui.role === 'teacher' && staffReady() && state.classes.some(c => c.id === e.target.value)) { state.activeClass = e.target.value; last = null; selectedLearners.clear(); saveLocal(); render(); } });
  document.addEventListener('change', e => {
    const field = e.target;
    if (field.dataset.change !== 'award-selection' || ui.role !== 'teacher' || !staffReady() || !linkedPoints(cls())) return;
    if (!cls().students.some(s => s.id === field.value)) return;
    if (field.checked) selectedLearners.add(field.value); else selectedLearners.delete(field.value);
    const button = $('[data-act="giveselected"]');
    if (button) { button.disabled = !selectedLearners.size || awardPending; button.textContent = `Award selected (${selectedLearners.size})`; }
  });
  document.addEventListener('keydown', e => { if (!player || e.target.closest('input,textarea')) return; if (e.key === 'ArrowRight' && player.i < player.lesson.slides.length) acts.pnext(); if (e.key === 'ArrowLeft') acts.pprev(); });
  dlg.addEventListener('close', () => { if (cameraRun && dlg.contains(cameraRun.controls)) stopPhoto(); endGame(); player = null; });
  window.addEventListener('pagehide',stopPhoto);
  dlg.addEventListener('click', e => { if (e.target === dlg && !dlg.classList.contains('player')) closeDlg(); });
  const scanned = /^#(parent|student)=([A-HJ-NP-Z2-9]{10}(?:[A-HJ-NP-Z2-9]{6})?)$/.exec(location.hash);
  if (scanned) {
    clearFamily(); ui.role = scanned[1]; ui.tab = 'today'; saveLocal();
    history.replaceState(history.state, '', location.pathname + location.search);
  }
  render();
  // While a teacher is signed in, stars earned on iPads and at home reach the board within a minute.
  setInterval(async () => { if (!staffReady() || ui.role !== 'teacher' || ui.tab === 'prep' || document.hidden) return; await refreshSchool(); if (!staffReady()) return; await loadExtras(); if (staffReady() && creditAll() && !dlg.open && ui.tab !== 'prep') render(); }, 30000);
  window.addEventListener('focus', () => { refreshSchool().catch(() => {}); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { /* works without offline support */ });
  if (sb) {
    sb.auth.getUser().then(({ data, error }) => { if (!error && data.user && !cloud.user) startSync(data.user); });
    if (scanned) openFamily(scanned[2], false, false);
    else if (ui.code && ui.role && ui.role !== 'teacher') openFamily(ui.code, true);
  }
})();
