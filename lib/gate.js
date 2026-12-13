/* CAR114 관리자 잠금: 비밀번호로 로그인해야 관리자 페이지가 열립니다 */
(function(){
 var ADM=false,ready=false,want=false;
 function g(id){return document.getElementById(id)}
 function box(){var m=g('c114Login');if(m)return m;
  var st=document.createElement('style');st.textContent='#c114Login{position:fixed;inset:0;z-index:100000;background:rgba(12,18,32,.72);display:flex;align-items:center;justify-content:center;padding:20px}#c114Login form{background:#fff;border-radius:18px;padding:24px 20px;width:100%;max-width:360px;box-shadow:0 20px 50px #0006;font-family:inherit;word-break:keep-all}#c114Login h2{margin:0 0 6px;font-size:22px}#c114Login p{margin:0 0 14px;color:#5b6270;font-size:14.5px;line-height:1.55}#c114Login input{width:100%;box-sizing:border-box;font-size:17px;padding:13px 14px;border:1.5px solid #cfd5df;border-radius:12px;margin-bottom:10px}#c114Login .row{display:flex;gap:8px}#c114Login button{flex:1;min-height:50px;border:0;border-radius:12px;font-size:16px;font-weight:800;cursor:pointer}#c114Login .ok{background:#13213a;color:#fff}#c114Login .no{background:#eef0f4;color:#333}#c114Login .msg{color:#b3261e;font-weight:700;min-height:20px;font-size:14px;margin:0 0 8px}#c114AdmBar{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 14px}#c114AdmBar button,#c114AdmBar a{display:inline-flex!important;align-items:center;min-height:44px;border:1px solid #d5dae3!important;background:#fff!important;border-radius:12px!important;padding:8px 14px!important;font-weight:800!important;font-size:15px!important;cursor:pointer;color:#13213a!important;text-decoration:none!important;box-shadow:none!important}';
  document.head.appendChild(st);
  m=document.createElement('div');m.id='c114Login';m.setAttribute('role','dialog');m.setAttribute('aria-modal','true');
  m.innerHTML='<form><h2>관리자 로그인</h2><p id="c114LP">관리자 비밀번호를 입력해 주세요.</p><input id="c114Pw" type="password" autocomplete="current-password" placeholder="비밀번호"/><p class="msg" id="c114Msg" role="alert"></p><div class="row"><button type="button" class="no">닫기</button><button type="submit" class="ok">로그인</button></div></form>';
  document.body.appendChild(m);
  m.querySelector('.no').onclick=function(){m.remove();if(typeof show==='function')show('home')};
  m.querySelector('form').onsubmit=function(e){e.preventDefault();var pw=g('c114Pw').value;g('c114Msg').textContent='';
   fetch('/api/login',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({pw:pw})}).then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})}).then(function(x){
    if(!x.ok){g('c114Msg').textContent=x.j.error||'로그인하지 못했습니다.';return}
    location.hash='#admin';location.reload()}).catch(function(){g('c114Msg').textContent='연결이 원활하지 않습니다. 다시 시도해 주세요.'})};
  window.C114_ME().then(function(me){if(me.needSetup){g('c114LP').textContent='처음 접속입니다. 앞으로 쓸 관리자 비밀번호(8자 이상)를 정해 입력해 주세요.';g('c114Pw').autocomplete='new-password'}});
  setTimeout(function(){g('c114Pw').focus()},50);return m}
 function bar(){var a=g('admin');if(!a||g('c114AdmBar'))return;var h=a.querySelector('h1');if(!h)return;
  var b=document.createElement('div');b.id='c114AdmBar';
  b.innerHTML='<button type="button" data-c="pw">비밀번호 바꾸기</button><a href="/api/backup">데이터 백업 받기</a><button type="button" data-c="out">로그아웃</button>';
  h.insertAdjacentElement('afterend',b);
  b.onclick=function(e){var c=e.target.getAttribute('data-c');
   if(c==='out')fetch('/api/logout',{method:'POST',credentials:'same-origin'}).then(function(){location.hash='';location.reload()});
   if(c==='pw'){var o=prompt('지금 비밀번호');if(!o)return;var n=prompt('새 비밀번호 (8자 이상)');if(!n)return;
    fetch('/api/password',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({old:o,pw:n})}).then(function(r){return r.json()}).then(function(j){alert(j.ok?'비밀번호를 바꿨습니다.':(j.error||'바꾸지 못했습니다.'))})}}}
 var prev=window.show;
 if(typeof prev==='function'){
  window.show=function(id){if(id==='admin'&&!ADM){if(!ready){want=true;return}box();return}var r=prev.apply(this,arguments);if(id==='admin')bar();return r};
  try{show=window.show}catch(e){}
 }
 window.C114_ME().then(function(me){ADM=!!me.admin;ready=true;
  if(!ADM)document.querySelectorAll('[data-page="admin"]').forEach(function(b){b.style.display='none'});
  if(ADM){document.documentElement.classList.add('c114-admin');bar()}
  if((want||location.hash==='#admin')&&!ADM){var a=g('admin');if(a&&!a.classList.contains('hidden')){a.classList.add('hidden');var h=g('home');if(h)h.classList.remove('hidden')}box()}
  else if(want&&ADM)window.show('admin');
 });
 /* 주소에 #admin 을 넣어 바로 들어오는 경우도 막습니다 */
 window.addEventListener('hashchange',function(){if(location.hash==='#admin'&&!ADM&&ready)box()});
})();
