(function(){
'use strict';
var $=function(s,r){return (r||document).querySelector(s)};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
document.documentElement.classList.add('js');
var reduce=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- helpers ---------- */
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function say(box,text,kind){box.textContent=text||'';box.className='stat'+(kind?' '+kind:'')}
function call(method,url,body){
  return fetch(url,{method:method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}).then(function(r){
    return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw new Error(j.error||'Something went wrong. Please try again.');return j});
  });
}

/* ---------- moving picture show ---------- */
var slides=$$('.slide'),dots=$$('.dots button'),cap=$('#cap'),cur=0,timer=null;
function showSlide(n){
  cur=(n+slides.length)%slides.length;
  slides.forEach(function(s,k){s.classList.toggle('on',k===cur)});
  dots.forEach(function(d,k){d.classList.toggle('on',k===cur);d.setAttribute('aria-current',k===cur?'true':'false')});
  cap.textContent=slides[cur].getAttribute('data-cap')||'';
}
function play(){clearInterval(timer);if(!reduce)timer=setInterval(function(){showSlide(cur+1)},5200)}
dots.forEach(function(d,k){d.addEventListener('click',function(){showSlide(k);play()})});
var box=$('.show');
if(box){
  box.addEventListener('pointerenter',function(){clearInterval(timer)});
  box.addEventListener('pointerleave',play);
  var x0=null;
  box.addEventListener('touchstart',function(e){x0=e.touches[0].clientX},{passive:true});
  box.addEventListener('touchend',function(e){if(x0==null)return;var dx=e.changedTouches[0].clientX-x0;if(Math.abs(dx)>45){showSlide(cur+(dx<0?1:-1));play()}x0=null});
}
document.addEventListener('visibilitychange',function(){if(document.hidden)clearInterval(timer);else play()});
if(slides.length){showSlide(0);play()}

/* ---------- reveal on scroll ---------- */
var rv=$$('.rv');
if('IntersectionObserver' in window){
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.08});
  rv.forEach(function(n){io.observe(n)});
}else rv.forEach(function(n){n.classList.add('in')});
$('#yr').textContent=new Date().getFullYear();

/* ---------- search ---------- */
var sform=$('#sform'),sq=$('#sq'),sstat=$('#sstat'),res=$('#res'),pharm=[];
function renderResults(list,q){
  res.textContent='';
  if(!list.length){res.append(el('p','empty','No pharmacy on TRIX has "'+q+'" in stock right now. Try another spelling or a shorter name.'));return}
  list.forEach(function(p){
    var c=el('article','pcard'),head=el('div','phead');
    head.append(el('h3','',p.name));if(p.area)head.append(el('p','mute',p.area));c.append(head);
    var ul=el('ul','items');
    p.items.forEach(function(it){ul.append(el('li','',it.name+(it.form?' ('+it.form+')':'')+' · FRW '+Number(it.price).toLocaleString()+' · In stock'))});
    c.append(ul);
    var a=el('div','pact');
    var b1=el('button','btn p sm','Request this medicine');b1.type='button';b1.onclick=function(){openReq(p,p.items[0].name)};
    var b2=el('button','btn sm','Send a prescription here');b2.type='button';b2.onclick=function(){goRx(p)};
    a.append(b1,b2);
    if(p.phone){var t=el('a','btn sm','Call');t.href='tel:'+p.phone.replace(/[^\d+]/g,'');a.append(t)}
    c.append(a);res.append(c);
  });
}
sform.addEventListener('submit',function(e){
  e.preventDefault();var q=sq.value.trim();
  if(q.length<3){say(sstat,'Type at least 3 letters of the medicine name.','err');return}
  say(sstat,'Searching…');res.textContent='';
  call('GET','/api/public/search?q='+encodeURIComponent(q)).then(function(j){
    say(sstat,j.results.length?j.results.length+' pharmacy'+(j.results.length===1?'':'ies')+' found. Choose one:':'');renderResults(j.results,q);
  }).catch(function(err){say(sstat,err.message,'err')});
});

/* ---------- request dialog ---------- */
var dlg=$('#reqd'),rf=$('#rf'),rfs=$('#rfs'),current=null;
function openReq(p,medicine){
  current=p;$('#rfi').value=p.id;$('#rft').textContent='Request from '+p.name;
  $('#rfp').textContent=p.area||'';$('#rfm').value=medicine;
  say(rfs,'');rf.querySelectorAll('input,textarea,button').forEach(function(n){n.disabled=false});
  if(dlg.showModal)dlg.showModal();else dlg.setAttribute('open','');
}
$('#rfx').onclick=function(){if(dlg.close)dlg.close();else dlg.removeAttribute('open')};
$('#rrl').addEventListener('click',function(){$('#rfx').click()});
rf.addEventListener('submit',function(e){
  e.preventDefault();
  if(!$('#rfc').checked){say(rfs,'Please tick the box to agree.','err');return}
  var btn=rf.querySelector('button[type=submit]');btn.disabled=true;say(rfs,'Sending…');
  call('POST','/api/public/request',{kind:'medicine',pharmacy:$('#rfi').value,name:$('#rfn').value,phone:$('#rfph').value,email:$('#rfe').value,medicine:$('#rfm').value,qty:$('#rfq').value,note:$('#rfo').value,website:$('#rfw').value}).then(function(){
    say(rfs,'Sent! '+(current?current.name:'The pharmacy')+' will contact you by phone or email.','ok');
    rf.querySelectorAll('input:not([type=hidden]),textarea').forEach(function(n){n.disabled=true});
  }).catch(function(err){say(rfs,err.message,'err');btn.disabled=false});
});

/* ---------- prescription ---------- */
var pf=$('#pf'),pfp=$('#pfp'),pfs=$('#pfs'),dz=$('#dz'),pff=$('#pff'),pfv=$('#pfv'),dzt=$('#dzt'),picked=null;
function loadPharmacies(){
  call('GET','/api/public/pharmacies').then(function(j){
    pharm=j.pharmacies;pfp.textContent='';
    if(!pharm.length){pfp.append(new Option('No pharmacy is available yet',''));return}
    pfp.append(new Option('Choose a pharmacy',''));
    pharm.forEach(function(p){pfp.append(new Option(p.name+(p.area?' · '+p.area:''),p.id))});
  }).catch(function(){pfp.textContent='';pfp.append(new Option('Could not load pharmacies. Reload the page.',''))});
}
function goRx(p){
  if(!$$('option',pfp).some(function(o){return o.value===p.id}))pfp.append(new Option(p.name,p.id));
  pfp.value=p.id;$('#prescription').scrollIntoView({behavior:reduce?'auto':'smooth'});setTimeout(function(){$('#pfn').focus({preventScroll:true})},500);
}
function toBlob(file){
  return new Promise(function(ok,no){
    if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){
      if(file.size>1.2e6)return no(new Error('The PDF is too big. Please send a PDF under 1.2 MB, or a photo.'));
      return ok(file);
    }
    if(!/^image\//.test(file.type))return no(new Error('Please choose a photo (JPG, PNG, WebP) or a PDF.'));
    var img=new Image(),url=URL.createObjectURL(file);
    img.onload=function(){
      var m=1600,s=Math.min(1,m/Math.max(img.width,img.height)),c=document.createElement('canvas');
      c.width=Math.round(img.width*s);c.height=Math.round(img.height*s);
      var g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
      URL.revokeObjectURL(url);
      c.toBlob(function(b){b?ok(b):no(new Error('Could not read this photo. Please try another one.'))},'image/jpeg',.82);
    };
    img.onerror=function(){URL.revokeObjectURL(url);no(new Error('Could not read this photo. Please try another one.'))};
    img.src=url;
  });
}
function setFile(f){
  if(!f)return;say(pfs,'');picked=null;pfv.hidden=true;
  toBlob(f).then(function(b){
    picked={blob:b,name:f.name};
    if(b.type==='application/pdf'||b===f&&/pdf/i.test(f.type)){dzt.textContent='PDF ready: '+f.name}
    else{pfv.src=URL.createObjectURL(b);pfv.hidden=false;dzt.textContent='Photo ready. Tap to change it.'}
  }).catch(function(e){dzt.innerHTML='<b>Drag the prescription here</b><br>or tap to choose a file or take a photo';say(pfs,e.message,'err')});
}
dz.addEventListener('click',function(){pff.click()});
dz.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();pff.click()}});
pff.addEventListener('change',function(){setFile(pff.files[0])});
['dragenter','dragover'].forEach(function(n){dz.addEventListener(n,function(e){e.preventDefault();dz.classList.add('over')})});
['dragleave','drop'].forEach(function(n){dz.addEventListener(n,function(e){e.preventDefault();dz.classList.remove('over')})});
dz.addEventListener('drop',function(e){setFile(e.dataTransfer&&e.dataTransfer.files[0])});
function b64(blob){return new Promise(function(ok,no){var r=new FileReader();r.onload=function(){ok(String(r.result).split(',')[1])};r.onerror=no;r.readAsDataURL(blob)})}
pf.addEventListener('submit',function(e){
  e.preventDefault();
  if(!pfp.value){say(pfs,'Please choose a pharmacy.','err');return}
  if(!picked){say(pfs,'Please add the prescription (a photo or a PDF).','err');return}
  if(!$('#pfc').checked){say(pfs,'Please tick the box to agree.','err');return}
  var btn=pf.querySelector('button[type=submit]');btn.disabled=true;say(pfs,'Sending…');
  b64(picked.blob).then(function(data){
    return call('POST','/api/public/request',{kind:'prescription',pharmacy:pfp.value,name:$('#pfn').value,phone:$('#pfph').value,email:$('#pfe').value,note:$('#pfo').value,website:$('#pfw').value,file:{name:picked.name,data:data}});
  }).then(function(){
    var p=pharm.filter(function(x){return x.id===pfp.value})[0];
    say(pfs,'Sent! '+(p?p.name:'The pharmacy')+' will check your prescription and contact you.','ok');
    picked=null;pfv.hidden=true;dzt.innerHTML='<b>Drag the prescription here</b><br>or tap to choose a file or take a photo';pff.value='';
    $('#pfc').checked=false;btn.disabled=false;
  }).catch(function(err){say(pfs,err.message,'err');btn.disabled=false});
});
loadPharmacies();

/* ---------- contact ---------- */
var cf=$('#cf'),cfs=$('#cfs');
cf.addEventListener('submit',function(e){
  e.preventDefault();var btn=cf.querySelector('button[type=submit]');btn.disabled=true;say(cfs,'Sending…');
  call('POST','/api/contact',{name:$('#cfn').value,phone:$('#cfp').value,email:$('#cfe').value,message:$('#cfm').value,website:$('#cfw').value}).then(function(){
    say(cfs,'Thank you. We received your message and will answer you.','ok');cf.reset();btn.disabled=false;
  }).catch(function(err){say(cfs,err.message,'err');btn.disabled=false});
});
})();
  
