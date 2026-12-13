(() => {
  const ns='http://www.w3.org/2000/svg';
  const observer='IntersectionObserver' in window ? new IntersectionObserver(entries=>{
    entries.forEach(entry=>{if(entry.isIntersecting){const im=entry.target.querySelector('image');im.setAttribute('href',im.dataset.src);observer.unobserve(entry.target);}});
  },{rootMargin:'1200px'}) : null;
  window.renderCapture=(capture,alt)=>{
    const svg=document.createElementNS(ns,'svg');svg.classList.add('source-capture');
    svg.setAttribute('viewBox',`${capture.x} ${capture.y} ${capture.width} ${capture.height}`);
    svg.setAttribute('role','img');svg.setAttribute('aria-label',alt);
    svg.style.aspectRatio=`${capture.width}/${capture.height}`;
    const im=document.createElementNS(ns,'image');im.setAttribute('width',capture.sheetWidth);im.setAttribute('height',capture.sheetHeight);
    im.dataset.src=capture.src;svg.append(im);
    if(observer)observer.observe(svg);else im.setAttribute('href',capture.src);
    return svg;
  };
})();
