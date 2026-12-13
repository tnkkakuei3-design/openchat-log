(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const messages = window.OPENCHAT_ARCHIVE.messages;
  const byId = new Map(messages.map(m => [m.id, m]));
  const authors = new Set(messages.filter(m => m.kind !== 'system').map(m => m.author));
  const key = window.OPENCHAT_ARCHIVE.reviewStorageKey || 'openchat-20260916-private-reviews-v1';
  const labels = { unreviewed: '未判定', check: '要確認', related: '関連確認' };
  const fresh = () => ({status:'unreviewed',reason:'',caveat:'',memo:'',evidence:[]});
  let records = Object.create(null), mode = false, current = '', limit = 20, loadError = false;
  try {
    const raw = JSON.parse(localStorage.getItem(key) || '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid records');
    for (const [name, record] of Object.entries(raw)) {
      if (!authors.has(name) || !record || typeof record !== 'object') continue;
      records[name] = {
        status: Object.hasOwn(labels, record.status) ? record.status : 'unreviewed',
        reason: typeof record.reason === 'string' ? record.reason.slice(0,10000) : '',
        caveat: typeof record.caveat === 'string' ? record.caveat.slice(0,10000) : '',
        memo: typeof record.memo === 'string' ? record.memo.slice(0,10000) : '',
        evidence: Array.isArray(record.evidence) ? [...new Set(record.evidence.filter(id => byId.has(id)))] : []
      };
    }
  } catch { loadError = true; }
  const element = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls || ''; if(text!==undefined)e.textContent=text;return e; };
  const recordFor = name => records[name] || fresh();
  function badges() {
    document.querySelectorAll('.speaker, .member-button').forEach(button => {
      const name=button.dataset.author, status=recordFor(name).status;
      let badge=button.querySelector('.review-badge');
      if(!badge){badge=element('span','review-badge');button.append(badge);}
      badge.className='review-badge review-'+status;badge.textContent=labels[status];
      if(button.classList.contains('speaker'))button.tabIndex=mode?0:-1;
      if(mode)button.setAttribute('aria-label',name+'、'+labels[status]+'。確認記録を開く');
      else button.removeAttribute('aria-label');
    });
  }
  function save() {
    const record=recordFor(current);
    records[current]={...record,status:$('reviewStatus').value,reason:$('reviewReason').value,caveat:$('reviewCaveat').value,memo:$('reviewMemo').value};
    if(loadError){$('reviewSaveStatus').textContent='保存データを読み込めないため、上書きを停止しています。';$('reviewSaveStatus').classList.add('save-error');return;}
    try {localStorage.setItem(key,JSON.stringify(records));$('reviewSaveStatus').textContent='このブラウザに保存しました';$('reviewSaveStatus').classList.remove('save-error');}
    catch {$('reviewSaveStatus').textContent='保存できません。この変更はページを閉じると失われます。';$('reviewSaveStatus').classList.add('save-error');}
    badges();
  }
  function jump(id) {
    $('reviewDialog').close();
    document.dispatchEvent(new CustomEvent('openchat:jump',{detail:id}));
    const row=$(id); row.tabIndex=-1;row.focus({preventScroll:true});
  }
  function card(m, saved) {
    const box=element('article','evidence-card');
    box.append(element('div','evidence-meta',`${window.OPENCHAT_ARCHIVE.dateLabels?.[m.date] || m.date} ${m.time} · ${m.author} · ${m.id}`),element('p','evidence-text',m.text));
    if(m.capture){box.append(window.renderCapture(m.capture, m.author+'の原画面'));box.append(element('small','','上の文字は自動抽出です。原画面を確認してください。'));}
    const actions=element('div','evidence-actions');
    const context=element('button','review-secondary','会話へ');context.type='button';context.addEventListener('click',()=>jump(m.id));actions.append(context);
    const already=recordFor(current).evidence.includes(m.id);
    const change=element('button',saved?'review-remove':'review-add',saved?'根拠から外す':already?'追加済み':'根拠に追加');change.type='button';change.disabled=!saved&&already;
    change.addEventListener('click',()=>{
      const r=recordFor(current);
      records[current]={...r,evidence:saved?r.evidence.filter(id=>id!==m.id):[...new Set([...r.evidence,m.id])]};
      save();renderEvidence();renderCandidates();
      $('reviewSaveStatus').focus({preventScroll:true});
    });
    actions.append(change);box.append(actions);return box;
  }
  function renderEvidence() {
    const ids=recordFor(current).evidence;
    $('evidenceCount').textContent=`${ids.length}件`;
    $('reviewEvidence').replaceChildren(...ids.map(id=>card(byId.get(id),true)));
    if(!ids.length)$('reviewEvidence').append(element('p','evidence-empty','まだ追加されていません。下の一覧から原文を選べます。'));
  }
  function renderCandidates() {
    const q=$('evidenceQuery').value.trim().toLocaleLowerCase('ja');
    const matches=messages.filter(m=>($('evidenceScope').value==='all'||m.author===current)&&(!q||(m.text+' '+m.author+' '+m.id).toLocaleLowerCase('ja').includes(q)));
    $('evidenceMatches').textContent=`${matches.length}件中 ${Math.min(limit,matches.length)}件を表示`;
    $('evidenceCandidates').replaceChildren(...matches.slice(0,limit).map(m=>card(m,false)));
    if(!matches.length)$('evidenceCandidates').append(element('p','evidence-empty','該当する発言がありません。'));
    $('moreEvidence').hidden=matches.length<=limit;
  }
  function open(name) {
    if(!mode||!authors.has(name))return;
    current=name;limit=20;
    const r=recordFor(name);
    $('reviewTitle').textContent=name;$('reviewStatus').value=r.status;
    $('reviewReason').value=r.reason;$('reviewCaveat').value=r.caveat;$('reviewMemo').value=r.memo;
    $('evidenceQuery').value='';$('evidenceScope').value='author';
    $('reviewSaveStatus').textContent=loadError?'保存データを読み込めないため、上書きを停止しています。':'変更はこのブラウザに自動保存します';
    $('reviewSaveStatus').classList.toggle('save-error',loadError);
    renderEvidence();renderCandidates();$('reviewDialog').showModal();
  }
  $('reviewToggle').addEventListener('click',()=>{
    const anchor=[...document.querySelectorAll('.message,.system-message')].find(row=>row.getBoundingClientRect().bottom>$('thread').getBoundingClientRect().top);
    const offset=anchor?.getBoundingClientRect().top;
    mode=!mode;document.body.classList.toggle('review-mode',mode);$('reviewToggle').setAttribute('aria-checked',String(mode));$('reviewNotice').hidden=!mode;
    badges();if(anchor)$('thread').scrollTop+=anchor.getBoundingClientRect().top-offset;
  });
  document.addEventListener('click',event=>{
    const target=event.target.closest('.speaker,.member-button');
    if(mode&&target){event.preventDefault();event.stopImmediatePropagation();open(target.dataset.author);}
  },true);
  for(const id of ['reviewReason','reviewCaveat','reviewMemo'])$(id).addEventListener('input',save);
  $('reviewStatus').addEventListener('change',save);
  $('evidenceQuery').addEventListener('input',()=>{limit=20;renderCandidates();});
  $('evidenceScope').addEventListener('change',()=>{limit=20;renderCandidates();});
  $('moreEvidence').addEventListener('click',()=>{limit+=20;renderCandidates();});
  $('closeReview').addEventListener('click',()=>$('reviewDialog').close());
  $('reviewDialog').addEventListener('click',event=>{if(event.target===$('reviewDialog')){const r=event.target.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)event.target.close();}});
  // Keep a modal's keyboard focus isolated from the mobile navigation drawer.
  document.addEventListener('keydown',event=>{if($('reviewDialog').open&&event.key==='Tab')event.stopImmediatePropagation();},true);
  badges();
})();
