(() => {
  'use strict';
  const data = window.OPENCHAT_ARCHIVE;
  const $ = id => document.getElementById(id);
  const messages = data.messages;
  const byId = new Map(messages.map((message, i) => [message.id, { ...message, index: i }]));
  const authors = [...new Set(messages.filter(m => m.kind !== 'system').map(m => m.author))];
  const dates = [...new Set(messages.map(m => m.date))];
  const thread = $('thread');
  const storageKey = data.storageKey || 'openchat-20260916-v1';
  const readStored = key => { try { return JSON.parse(localStorage.getItem(storageKey + key)); } catch { return null; } };
  const writeStored = (key, value) => { try { localStorage.setItem(storageKey + key, JSON.stringify(value)); } catch {} };
  let settings = readStored('-settings') || {};
  let self = authors.includes(settings.self) ? settings.self : '';
  let font = Math.max(16, Math.min(22, Number(settings.font) || 16));
  let query = '', author = '', resultIds = [], selectedResult = -1, shownResults = 60;
  let messageElements = [], focusId = '', lastDate = '', saveTimer, searchTimer, toastTimer;
  const initialPosition = readStored('-position');
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  const shortDate = date => { if(data.dateLabels?.[date])return data.dateLabels[date]; const [y,m,d] = date.split('-').map(Number); return `${m}月${d}日（${weekdays[new Date(y,m-1,d).getDay()]}）`; };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const icon = name => { const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); const use = document.createElementNS(svg.namespaceURI, 'use'); use.setAttribute('href', '#i-' + name); svg.append(use); svg.setAttribute('aria-hidden', 'true'); return svg; };
  const colors = ['#9a777a','#658c92','#929262','#887aa7','#ab866c','#6788aa','#718e72','#ac7e94','#a0986c','#7682ad'];
  const avatar = name => {
    const e = el('span', 'avatar');
    let hash = 0; for (const c of name) hash = ((hash << 5) - hash + c.codePointAt(0)) | 0;
    e.style.backgroundColor = colors[Math.abs(hash) % colors.length];
    const clean = name.replace(/^[A-Z]{2}\d+\s*/, '').trim();
    e.textContent = name === 'Auto-reply' ? 'A' : [...clean].slice(0, 1).join('');
    e.setAttribute('aria-hidden', 'true'); return e;
  };
  function highlighted(target, text, needle = query) {
    target.replaceChildren();
    if (!needle) { target.textContent = text; return; }
    const lower = text.toLocaleLowerCase('ja'), q = needle.toLocaleLowerCase('ja');
    let from = 0, at;
    while ((at = lower.indexOf(q, from)) !== -1) {
      target.append(document.createTextNode(text.slice(from, at)), el('mark', '', text.slice(at, at + q.length)));
      from = at + q.length;
    }
    target.append(document.createTextNode(text.slice(from)));
  }
  function renderMessages() {
    const fragment = document.createDocumentFragment();
    let previous;
    messages.forEach((m, index) => {
      if (!previous || previous.date !== m.date) {
        const divider = el('div', 'date-divider'); divider.id = 'date-' + m.date;
        divider.append(el('span', '', shortDate(m.date))); fragment.append(divider);
      }
      const row = el('div', m.kind === 'system' ? 'system-message' : 'message');
      row.id = m.id; row.dataset.index = index; row.dataset.author = m.author;
      if(m.capture) {
        row.classList.add('capture-message');
        const speaker=el('button','speaker',m.author);speaker.type='button';speaker.dataset.author=m.author;speaker.tabIndex=-1;row.append(speaker);
        row.append(window.renderCapture(m.capture, `${m.author} ${m.time}の原画面。検索用文字は下の詳細で確認できます。`));
        const tools=el('div','capture-tools');
        const source=el('a','','原画面を見る');source.href='oc2-source.html#f'+m.frame;tools.append(source);
        const details=el('details','capture-text');const summary=el('summary','','検索用の文字（自動抽出）');
        const text=el('p','bubble-text');highlighted(text,m.text);details.append(summary,text);tools.append(details);row.append(tools);
      } else if (m.kind === 'system') {
        const body = el('span'); const time = el('time', '', m.time); time.dateTime = m.date + 'T' + m.time;
        body.append(time, el('span', 'system-body', m.text)); row.append(body);
      } else {
        const grouped = previous && previous.author === m.author && previous.date === m.date && previous.kind !== 'system';
        row.classList.toggle('grouped', !!grouped); row.classList.toggle('self', m.author === self);
        row.append(grouped ? el('span', 'avatar-spacer') : avatar(m.author));
        const content = el('div', 'message-content');
        const speaker = el('button', 'speaker' + (grouped ? ' grouped-speaker' : ''), m.author);
        speaker.type = 'button'; speaker.dataset.author = m.author; speaker.tabIndex = -1;
        content.append(speaker);
        const line = el('div', 'bubble-line'), bubble = el('div', 'bubble');
        if (m.kind === 'photo' || m.kind === 'sticker') {
          bubble.classList.add('media-bubble'); bubble.append(icon(m.kind === 'photo' ? 'image' : 'sticker'));
          const caption = el('div'); caption.append(el('strong', '', m.kind === 'photo' ? '写真' : 'スタンプ'), el('small', '', '元データに画像なし')); bubble.append(caption);
          bubble.setAttribute('aria-label', m.text + '。元データに画像なし');
        } else { const text = el('p', 'bubble-text'); highlighted(text, m.text); bubble.append(text); }
        const time = el('time', 'message-time', m.time); time.dateTime = m.date + 'T' + m.time;
        line.append(bubble, time); content.append(line); row.append(content);
      }
      fragment.append(row); previous = m;
    });
    $('messages').replaceChildren(fragment);
    messageElements = messages.map(m => $(m.id));
    if (focusId && $(focusId)) $(focusId).classList.add('focused');
  }
  function renderNavigation() {
    let month = '';
    dates.forEach(date => {
      if (month !== date.slice(0,7)) { month = date.slice(0,7); if(!data.dateLabels)$('dateList').append(el('h3', 'month-heading', `${month.slice(0,4)}年 ${Number(month.slice(5))}月`)); }
      const button = el('button', 'date-button'); button.dataset.date = date;
      const [y,m,d] = date.split('-').map(Number);
      const count = messages.filter(message => message.date === date).length;
      button.append(el('span', 'date-day', data.dateLabels ? shortDate(date) : `${m}月${d}日`), el('span','date-weekday',data.dateLabels ? '' : weekdays[new Date(y,m-1,d).getDay()]), el('span','date-count',String(count)));
      button.setAttribute('aria-label', shortDate(date) + '、' + count + '件');
      button.addEventListener('click', () => { closeNavigation(); $('date-' + date).scrollIntoView({block:'start',behavior:'instant'}); updateReading(); });
      $('dateList').append(button);
    });
    const sortedAuthors = [...authors].sort((a,b) => a.localeCompare(b,'ja'));
    sortedAuthors.forEach(name => {
      for (const id of ['selfSelect', 'authorFilter']) { const option = el('option', '', name); option.value = name; $(id).append(option); }
      const button = el('button','member-button'); button.dataset.author = name;
      const count = messages.filter(m => m.author === name).length;
      button.append(avatar(name), el('span','member-name',name), el('span','member-count',String(count)));
      button.addEventListener('click', () => { closeNavigation(); openSearch(); $('authorFilter').value = name; renderSearch(); });
      $('memberList').append(button);
    });
  }
  function currentMessage() {
    const target = thread.getBoundingClientRect().top + 45;
    let lo=0, hi=messageElements.length-1;
    while(lo<hi){const mid=Math.floor((lo+hi)/2); if(messageElements[mid].getBoundingClientRect().bottom<target)lo=mid+1;else hi=mid;}
    return messages[lo];
  }
  function updateReading() {
    const current = currentMessage();
    if (!current) return;
    $('currentDate').textContent = (data.dateLabels ? '' : current.date.slice(0,4) + '年') + shortDate(current.date);
    $('readingCount').textContent = (byId.get(current.id).index+1) + ' / ' + messages.length;
    if(lastDate !== current.date){
      lastDate = current.date;
      document.querySelectorAll('.date-button').forEach(button => { const active = button.dataset.date===lastDate; button.classList.toggle('active',active); if(active)button.setAttribute('aria-current','date');else button.removeAttribute('aria-current'); });
    }
    clearTimeout(saveTimer); saveTimer=setTimeout(()=>writeStored('-position',current.id),300);
  }
  function goToMessage(id, highlight = true) {
    if (!byId.has(id)) return;
    if (focusId) $(focusId)?.classList.remove('focused');
    focusId = highlight ? id : '';
    if (highlight) $(id).classList.add('focused');
    $(id).scrollIntoView({behavior:'instant',block:'center'});
    updateReading();
  }
  function openSearch() { $('searchPanel').hidden=false; $('openSearch').setAttribute('aria-expanded','true'); setTimeout(()=>$('searchInput').focus(),0); }
  function closeSearch() { $('searchPanel').hidden=true; $('openSearch').setAttribute('aria-expanded','false'); $('openSearch').focus({preventScroll:true}); }
  function updateResultPosition() {
    $('resultPosition').textContent = `${Math.max(0,selectedResult+1)} / ${resultIds.length}`;
    $('prevResult').disabled=selectedResult<=0;
    $('nextResult').disabled=selectedResult>=resultIds.length-1;
    document.querySelectorAll('.search-result').forEach(button=>button.classList.toggle('active',button.dataset.message===resultIds[selectedResult]));
  }
  function selectResult(index) {
    if(index<0 || index>=resultIds.length)return;
    selectedResult=index; updateResultPosition();
    if (matchMedia('(max-width:650px)').matches) closeSearch();
    goToMessage(resultIds[index]);
  }
  function renderResultList() {
    const container = $('results'); container.replaceChildren();
    if(!query&&!author){
      const empty=el('div','search-empty');empty.append(icon('search'),el('strong','','探したい会話をすぐに'));
      const p=el('p','','言葉や発言者で検索できます。\n結果を押すと前後の会話も読めます。');p.style.whiteSpace='pre-line';empty.append(p);container.append(empty);return;
    }
    if(!resultIds.length){const empty=el('div','search-empty');empty.append(icon('search'),el('strong','','該当するトークがありません'),el('p','','キーワードや発言者を変えてみてください。'));container.append(empty);return;}
    resultIds.slice(0,shownResults).forEach(id=>{
      const m=byId.get(id),button=el('button','search-result');button.dataset.message=id;
      const meta=el('div','result-meta');meta.append(el('span','result-author',m.author),el('time','result-date',`${shortDate(m.date)} ${m.time}`));
      let snippet=m.text; const at=query ? m.text.toLocaleLowerCase('ja').indexOf(query.toLocaleLowerCase('ja')) : -1;
      if(at>38)snippet='…'+snippet.slice(at-28);
      if(snippet.length>210)snippet=snippet.slice(0,210)+'…';
      const text=el('p','result-text');highlighted(text,snippet);button.append(meta,text);button.addEventListener('click',()=>selectResult(resultIds.indexOf(id)));container.append(button);
    });
    if(resultIds.length>shownResults){const more=el('button','more-results',`さらに表示（残り${resultIds.length-shownResults}件）`);more.addEventListener('click',()=>{const top=container.scrollTop;shownResults+=60;renderResultList();container.scrollTop=top;});container.append(more);}
    updateResultPosition();
  }
  function renderSearch() {
    query=$('searchInput').value.trim();author=$('authorFilter').value;shownResults=60;selectedResult=-1;
    const lower=query.toLocaleLowerCase('ja');
    resultIds=messages.filter(m=>(query||author)&&(!author||m.author===author)&&(!query||(m.text+'\n'+m.author).toLocaleLowerCase('ja').includes(lower))).map(m=>m.id);
    const hits=new Set(resultIds);
    messages.forEach(m=>{
      const row=$(m.id);row.classList.toggle('search-hit',hits.has(m.id));
      const text=row.querySelector('.bubble-text')||row.querySelector('.system-body');if(text)highlighted(text,m.text,hits.has(m.id)?query:'');
    });
    $('resultCount').textContent=query||author?`${resultIds.length}件のトーク`:'本文・表示名から検索';
    $('clearSearch').hidden=!(query||author);$('resultNavigation').hidden=!resultIds.length;
    renderResultList();
  }
  function closeNavigation() { document.body.classList.remove('nav-open'); $('navScrim').hidden=true; $('openNav').setAttribute('aria-expanded','false'); }
  function showToast(text) { clearTimeout(toastTimer); $('toast').textContent=text; $('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,2400); }
  function saveSettings() { writeStored('-settings',{self,font}); }
  function switchTab(isDates) {
    $('dateTab').setAttribute('aria-selected',String(isDates));$('memberTab').setAttribute('aria-selected',String(!isDates));
    $('dateTab').tabIndex=isDates?0:-1;$('memberTab').tabIndex=isDates?-1:0;
    $('dateList').hidden=!isDates;$('memberList').hidden=isDates;
  }
  $('dateTab').addEventListener('click',()=>switchTab(true));$('memberTab').addEventListener('click',()=>switchTab(false));
  document.querySelector('.nav-tabs').addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const isDates=event.key==='Home'||(event.key!=='End'&&document.activeElement===$('memberTab'));switchTab(isDates);(isDates?$('dateTab'):$('memberTab')).focus();}});
  $('openNav').addEventListener('click',()=>{document.body.classList.add('nav-open');$('navScrim').hidden=false;$('openNav').setAttribute('aria-expanded','true');$('closeNav').focus();});
  $('closeNav').addEventListener('click',()=>{closeNavigation();$('openNav').focus();});$('navScrim').addEventListener('click',closeNavigation);
  $('openSearch').addEventListener('click',openSearch);$('closeSearch').addEventListener('click',closeSearch);
  $('searchInput').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(renderSearch,120);});
  $('searchInput').addEventListener('keydown',e=>{if(e.key==='Enter'){clearTimeout(searchTimer);renderSearch();selectResult(0);}});
  $('authorFilter').addEventListener('change',renderSearch);
  $('clearSearch').addEventListener('click',()=>{$('searchInput').value='';$('authorFilter').value='';renderSearch();$('searchInput').focus();});
  $('prevResult').addEventListener('click',()=>selectResult(selectedResult-1));$('nextResult').addEventListener('click',()=>selectResult(selectedResult+1));
  $('goStart').addEventListener('click',()=>{thread.scrollTo({top:0,behavior:'instant'});updateReading();});
  $('goEnd').addEventListener('click',()=>{thread.scrollTo({top:thread.scrollHeight,behavior:'instant'});updateReading();});
  $('openSettings').addEventListener('click',()=>$('settingsDialog').showModal());$('closeSettings').addEventListener('click',()=>$('settingsDialog').close());
  $('settingsDialog').addEventListener('click',event=>{if(event.target===$('settingsDialog')){const r=$('settingsDialog').getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)$('settingsDialog').close();}});
  $('selfSelect').addEventListener('change',()=>{const current=currentMessage();self=$('selfSelect').value;messages.forEach(m=>$(m.id).classList.toggle('self',m.kind!=='system'&&m.author===self));saveSettings();if(current)goToMessage(current.id,false);});
  $('fontSize').addEventListener('input',()=>{font=Number($('fontSize').value);document.documentElement.style.setProperty('--message-size',font+'px');$('fontValue').textContent=font+'px';saveSettings();updateReading();});
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'){if(!$('searchPanel').hidden)closeSearch();closeNavigation();}
    if((event.metaKey||event.ctrlKey)&&event.key==='k'){event.preventDefault();openSearch();}
    if(event.key==='Tab'&&document.body.classList.contains('nav-open')){const controls=[...$('sidebar').querySelectorAll('button,a[href],[tabindex="0"]')].filter(e=>e.getClientRects().length);const first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
  });
  let ticking=false;thread.addEventListener('scroll',()=>{if(!ticking){ticking=true;requestAnimationFrame(()=>{updateReading();ticking=false;});}},{passive:true});
  window.addEventListener('resize',()=>{if(!matchMedia('(max-width:650px)').matches)closeNavigation();updateReading();});
  document.addEventListener('openchat:jump', event => { if (byId.has(event.detail)) { closeNavigation(); if (!$('searchPanel').hidden) closeSearch(); goToMessage(event.detail); } });
  renderNavigation();renderMessages();
  document.documentElement.style.setProperty('--message-size',font+'px');$('selfSelect').value=self;$('fontSize').value=font;$('fontValue').textContent=font+'px';
  requestAnimationFrame(()=>{const requested=location.hash.replace('#','');if(byId.has(requested))goToMessage(requested);else if(byId.has(initialPosition)&&initialPosition!=='m0001'){goToMessage(initialPosition,false);showToast('前回の続きから表示しています');}updateReading();});
})();
