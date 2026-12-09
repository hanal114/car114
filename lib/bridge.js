/* CAR114 서버 연결: 화면이 쓰던 저장 기능(claude.use)을 이 사이트의 /api 로 연결 */
(function(){
 var meP=null;function me(){if(!meP)meP=fetch('/api/me',{credentials:'same-origin'}).then(function(r){return r.json()}).catch(function(){return{admin:false}});return meP}
 window.C114_ME=me;
 var subs=[];/* {kind,path,cb,last} */
 function enc(s){return encodeURIComponent(s)}
 function snapDoc(path,v){return{id:path.split('/').pop(),exists:v!=null,data:function(){return v==null?undefined:JSON.parse(JSON.stringify(v))},metadata:{fromCache:false}}}
 function snapCol(list){var docs=list.map(function(d){return{id:d.id,exists:true,data:function(){return JSON.parse(JSON.stringify(d.data))}}});return{docs:docs,size:docs.length,empty:!docs.length,forEach:function(f){docs.forEach(f)},metadata:{fromCache:false}}}
 function load(s){var url=s.kind==='doc'?'/api/doc?path='+enc(s.path):'/api/col?path='+enc(s.path);
  return fetch(url,{credentials:'same-origin',cache:'no-store'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.text()}).then(function(t){
   if(t===s.last)return;s.last=t;var j=JSON.parse(t);
   try{s.cb(s.kind==='doc'?snapDoc(s.path,j.data):snapCol(j.docs||[]))}catch(e){console.error(e)}
  }).catch(function(e){if(s.err)try{s.err(e)}catch(x){}})}
 function poll(path){subs.forEach(function(s){if(!path||s.path===path)load(s)})}
 setInterval(function(){if(!document.hidden)poll()},15000);
 document.addEventListener('visibilitychange',function(){if(!document.hidden)poll()});
 function sub(kind,path,cb,err){var s={kind:kind,path:path,cb:cb,err:err,last:null};subs.push(s);load(s);return function(){subs=subs.filter(function(x){return x!==s})}}
 function send(method,url,data){return fetch(url,{method:method,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)}).then(function(r){if(!r.ok)return r.json().catch(function(){return{}}).then(function(j){var e=new Error(j.error||('HTTP '+r.status));e.code=r.status===403?'permission-denied':'error';throw e});return r.json()})}
 function docRef(path){return{id:path.split('/').pop(),path:path,
  get:function(){return fetch('/api/doc?path='+enc(path),{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return snapDoc(path,j.data)})},
  set:function(v){return send('PUT','/api/doc?path='+enc(path),v).then(function(){setTimeout(function(){poll(path)},50)})},
  update:function(v){return this.get().then(function(s){return docRef(path).set(Object.assign({},s.data()||{},v))})},
  delete:function(){return send('DELETE','/api/doc?path='+enc(path)).then(function(){poll(path)})},
  onSnapshot:function(cb,err){return sub('doc',path,cb,err)}}}
 function colDoc(cp,id){var u='/api/col?path='+enc(cp)+'&id='+enc(id);return{id:id,
  set:function(v){return send('PUT',u,v).then(function(){setTimeout(function(){poll(cp)},50)})},
  update:function(v){return send('PUT',u,v).then(function(){poll(cp)})},
  delete:function(){return send('DELETE',u).then(function(){poll(cp)})},
  get:function(){return fetch('/api/col?path='+enc(cp),{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.json()}).then(function(j){var d=(j.docs||[]).find(function(x){return x.id===id});return snapDoc(id,d?d.data:null)})}}}
 function colRef(cp){return{path:cp,
  doc:function(id){return colDoc(cp,id||Math.random().toString(36).slice(2)+Date.now().toString(36))},
  add:function(v){var id=Math.random().toString(36).slice(2)+Date.now().toString(36);return colDoc(cp,id).set(v).then(function(){return{id:id}})},
  onSnapshot:function(cb,err){return sub('col',cp,cb,err)},
  get:function(){return fetch('/api/col?path='+enc(cp),{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.json()}).then(function(j){return snapCol(j.docs||[])})}}}
 var DB={doc:docRef,collection:colRef};
 var ASSETS={upload:function(blob){return fetch('/api/upload',{method:'POST',credentials:'same-origin',headers:{'Content-Type':blob.type||'application/octet-stream'},body:blob}).then(function(r){if(!r.ok)throw new Error('upload '+r.status);return r.json()})}};
 var USER={can:function(p){return me().then(function(m){return p==='data.write'?!!m.admin:true})}};
 window.claude={use:function(name){
  if(name==='db')return Promise.resolve(DB);
  if(name==='assets')return Promise.resolve(ASSETS);
  if(name==='user')return Promise.resolve(USER);
  return Promise.resolve(null);/* downloads 등: 화면이 스스로 대체 방법을 씁니다 */
 }};
})();
