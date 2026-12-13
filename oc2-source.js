(() => {
 const frames=window.OPENCHAT_SOURCES,$=id=>document.getElementById(id);let current=1;
 function show(value){current=Math.max(1,Math.min(frames.length,Math.trunc(Number(value))||1));const f=frames[current-1];
  $('sourceView').replaceChildren(window.renderCapture(f.capture,`元動画 ${f.second}秒の画面`));
  $('sourcePosition').textContent=`画面 ${current} / ${frames.length} · 動画 ${Math.floor(f.second/60)}分${String(Math.floor(f.second%60)).padStart(2,'0')}秒`;
  $('frameNumber').value=current;$('frameRange').value=current;$('prevFrame').disabled=current===1;$('nextFrame').disabled=current===frames.length;
  history.replaceState(null,'','#f'+current);
 }
 $('frameNumber').max=frames.length;$('frameRange').max=frames.length;
 $('prevFrame').onclick=()=>show(current-1);$('nextFrame').onclick=()=>show(current+1);
 $('frameNumber').onchange=e=>show(e.target.value);$('frameRange').oninput=e=>show(e.target.value);
 addEventListener('hashchange',()=>show(location.hash.replace('#f','')));
 document.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;if(e.key==='ArrowLeft')show(current-1);if(e.key==='ArrowRight')show(current+1);});
 show(location.hash.replace('#f',''));
})();
