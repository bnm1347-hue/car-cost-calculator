/* 뭐타 — 첫 화면 전 글자 크기·글꼴·테마·스플래시 스킵 적용 (index.html <head> 인라인 스크립트에서 분리 · 클래식 스크립트, 즉시 실행) */
(function(){
  try{
    var u=JSON.parse(localStorage.getItem('yeoga.ui.v1')||'{}')||{};
    var h=document.documentElement;
    if(u.fs==='lg'||u.fs==='xl'){h.setAttribute('data-fs',u.fs);}
    if(u.font==='round'||u.font==='serif'||u.font==='gowun'||u.font==='modern'){
      h.setAttribute('data-font',u.font);
      var l=document.createElement('link');
      l.rel='stylesheet';l.setAttribute('data-yg-font',u.font);
      l.href=(u.font==='round'?'https://fonts.googleapis.com/css2?family=Jua&display=swap':(u.font==='gowun'?'https://fonts.googleapis.com/css2?family=Gowun+Dodum&display=swap':(u.font==='modern'?'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;700&display=swap':'https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;700&display=swap')));
      document.head.appendChild(l);
    }
    /* 화면 색(signature·노랑…)과 밝게/어둡게는 따로 저장한다. 예전 '다크' 색은 뭐타 색 + 어둡게로 옮긴다 */
    var th=(u.theme==='dark')?'signature':String(u.theme||'');
    if(!/^(signature|yellow|blue|green|pink|orange|purple|red|white|black)$/.test(th)){th='signature';}
    var md=(u.theme==='dark')?'dark':(u.mode==='dark'?'dark':'light');
    h.setAttribute('data-theme',th);
    h.setAttribute('data-mode',md);
    /* 진입 스플래시: body가 그려지기 전에 배경색을 먼저 잡아 흰 화면 깜빡임을 막는다 */
    h.style.backgroundColor=(md==='dark')?'#000000':'#F2F2F7';
    /* 자동 새로고침(SW 업데이트·계정 동기화) 직후에는 스플래시를 그리지도 않는다 */
    try{
      if(sessionStorage.getItem('yeoga.splash.skip')==='1'){
        sessionStorage.removeItem('yeoga.splash.skip');
        h.classList.add('msp-skip');
        window.__mspSkip=true;
      }
    }catch(e){}
  }catch(e){}
})();
