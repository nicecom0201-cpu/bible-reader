'use strict';
const bibleAudio=new Audio();
const IS_IOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);const IS_MOBILE=IS_IOS||/Android|Mobile/i.test(navigator.userAgent);
const $=id=>document.getElementById(id), $$=s=>[...document.querySelectorAll(s)];
const store={get(k,d){try{return JSON.parse(localStorage.getItem('bible.'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('bible.'+k,JSON.stringify(v))}catch{}}};
const prefs=Object.assign({rate:.9,font:1,auto:true,music:true,volume:.45,voice:''},store.get('prefs',{}));if(!store.get('musicVolV2',false)){if(!(prefs.volume>.45))prefs.volume=.45;store.set('prefs',prefs);store.set('musicVolV2',true)}
if(!store.get('prayerTracksV8',false)){prefs.music=true;prefs.volume=.45;store.set('prefs',prefs);store.set('prayerTracksV8',true)}
let books=[],verses=[],index=0,byKey=new Map(),byChapter=new Map(),saved=store.get('saved',[]),playing=false,speechToken=0,speechWatch=0,retryPlain=false,turning=false,ready=false,voices=[],toastTimer,searchTimer;
const scenes=['stars','dawn','eden','sea','shepherd','galilee','ark','bush','sinai','temple','bethlehem','tomb'];
function key(v){return v.book+':'+v.chapter+':'+v.verse}function ref(v){return v.name+' '+v.chapter+':'+v.verse}
function chapterKey(v){return v.book+':'+v.chapter}
function automaticScene(v){let t=v.text;let book=v.book,ch=v.chapter,n=parseInt(v.verse,10);
 if(book==='GEN'&&ch===15&&n===5)return 'stars';
 if(book==='GEN'&&ch===15&&n===6)return 'dawn';
 if(book==='GEN'&&ch>=6&&ch<=9||/노아|방주|홍수/.test(t))return 'ark';
 if(book==='EXO'&&ch===3||/떨기나무/.test(t))return 'bush';
 if(book==='EXO'&&(ch===19||ch===20)||/시내산|시내 산/.test(t))return 'sinai';
 if(book==='MAT'&&ch<=2||book==='LUK'&&ch===2||/베들레헴|구유/.test(t))return 'bethlehem';
 if((book==='MAT'&&ch===28)||(book==='MAR'&&ch===16)||(book==='LUK'&&ch===24)||(book==='JOH'&&ch===20)||/무덤|부활하/.test(t))return 'tomb';
 if(/성전|예루살렘 성/.test(t))return 'temple';
 if(/뭇별|뭇 별|별들|하늘의 별|밤중|밤하늘|별과/.test(t))return 'stars';
 if(/홍해|바다가 갈라|바다 가운데|바다를 건너/.test(t)||book==='EXO'&&ch===14)return 'sea';
 if(/목자|양떼|양 떼|푸른 초장|초장/.test(t)||book==='PSA'&&ch===23)return 'shepherd';
 if(book==='GEN'&&ch<=3||/에덴|동산|생명나무|나무 열매/.test(t))return 'eden';
 if(/갈릴리|고기잡|배에 오르|호숫가|물결/.test(t)||['MAT','MAR','LUK','JOH'].includes(book))return 'galilee';
 if(['PSA','PRO','SNG','SOL','ECC'].includes(book))return n%5===0?'eden':'shepherd';
 if(/어두움|흑암|밤에/.test(t))return 'stars';
 if(/강물|시내|샘물|생수|생명의 물/.test(t))return 'eden';
 return 'dawn';
}
const photoCatalog=[
 ['stars','별이 빛나는 광야'],['dawn','새벽의 약속'],['eden','에덴의 동산'],['sea','홍해'],['shepherd','푸른 초장'],['galilee','갈릴리 호수'],
 ['ark','노아의 방주'],['bush','불붙는 떨기나무'],['sinai','시내산'],['temple','예루살렘 성전'],['bethlehem','베들레헴'],['tomb','부활의 아침']
];
let photoOverrides=store.get('photoOverrides',{}),photoURLs=new Map(),photoDB=null,photoContext=null;
function slotFor(v,scope){return scope==='chapter'?'c:'+chapterKey(v):'v:'+key(v)}
function imageURL(name){return name.startsWith('custom:')?(photoURLs.get(name.slice(7))||'assets/dawn.webp'):'assets/'+name+'.webp'+(['intro-bible','intro-front','book-original'].includes(name)?'?v=8':'')}
function validPhoto(choice){return typeof choice==='string'&&(photoCatalog.some(x=>x[0]===choice)||choice.startsWith('custom:')&&photoURLs.has(choice.slice(7)))}
function scene(v){let individual=photoOverrides[slotFor(v,'verse')],chapter=photoOverrides[slotFor(v,'chapter')];if(individual==='auto')return automaticScene(v);if(validPhoto(individual))return individual;if(validPhoto(chapter))return chapter;return automaticScene(v)}
function setPhotoURL(slot,blob){let previous=photoURLs.get(slot);if(previous)URL.revokeObjectURL(previous);let url=URL.createObjectURL(blob);photoURLs.set(slot,url);if(typeof imageCache!=='undefined')imageCache.delete('custom:'+slot);return url}
function initPhotoDB(){if(!('indexedDB'in window))return Promise.resolve();return new Promise(resolve=>{let req=indexedDB.open('my-audio-bible-photos',1);req.onupgradeneeded=()=>req.result.createObjectStore('photos');req.onsuccess=()=>{photoDB=req.result;let cur=photoDB.transaction('photos','readonly').objectStore('photos').openCursor();cur.onsuccess=()=>{let c=cur.result;if(c){setPhotoURL(c.key,c.value);c.continue()}else{if(ready)render(index,false);resolve()}};cur.onerror=()=>resolve()};req.onerror=()=>resolve()})}
async function persistPhoto(slot,blob){if(!photoDB)return false;return new Promise(resolve=>{try{let tx=photoDB.transaction('photos','readwrite');tx.objectStore('photos').put(blob,slot);tx.oncomplete=()=>resolve(true);tx.onerror=()=>resolve(false);tx.onabort=()=>resolve(false)}catch{resolve(false)}})}
function replaceChapterSelections(v){let prefix='v:'+chapterKey(v)+':';for(let k of Object.keys(photoOverrides)){if(k.startsWith(prefix)){delete photoOverrides[k]}}}
function refreshPhotoDialog(){if(!photoContext)return;let v=photoContext,scope=$('photoScope').value,slot=slotFor(v,scope),active=scene(v),chosen=photoOverrides[slot];$('photoScopeHint').textContent=scope==='chapter'?'현재 장의 모든 구절에 적용되며 기존 개별 사진 설정을 대체합니다.':'현재 구절에만 사진을 적용합니다.';$('photoRef').textContent=scope==='chapter'?v.name+' '+v.chapter+'장 전체 · 사진 지정':ref(v)+' · 사진 지정';$('photoPreview').src=imageURL(active);$('photoMode').textContent=active.startsWith('custom:')?'내 사진':photoCatalog.find(x=>x[0]===active)?.[1]||'자동 선택';
 $('photoAuto').textContent=scope==='chapter'?'장 전체 사진 자동 선택으로 복원':'이 구절 사진 자동 선택으로 복원';
 $$('[data-photo]').forEach(b=>b.setAttribute('aria-pressed',String(chosen===b.dataset.photo)));
}
function applyPhotoOverride(choice){if(!photoContext)return;let scope=$('photoScope').value,slot=slotFor(photoContext,scope);if(scope==='chapter')replaceChapterSelections(photoContext);if(choice==='auto'&&$('photoScope').value==='chapter')delete photoOverrides[slot];else photoOverrides[slot]=choice;store.set('photoOverrides',photoOverrides);render(index,false);refreshPhotoDialog();pop(choice==='auto'?'자동 배경 사진으로 설정했습니다.':'배경 사진을 변경했습니다.')}
async function decodePhoto(file){if(!file.type.startsWith('image/')||file.size>20*1024*1024)throw new Error('20MB 이하의 이미지 파일을 선택해 주세요.');let url=URL.createObjectURL(file);try{let im=new Image();im.src=url;await im.decode();if(!im.naturalWidth||!im.naturalHeight)throw Error('사진을 읽을 수 없습니다.');let canvas=document.createElement('canvas');let w=1600,h=720;canvas.width=w;canvas.height=h;let ctx=canvas.getContext('2d'),scale=Math.max(w/im.naturalWidth,h/im.naturalHeight);let dw=im.naturalWidth*scale,dh=im.naturalHeight*scale;ctx.fillStyle='#20150d';ctx.fillRect(0,0,w,h);ctx.drawImage(im,(w-dw)/2,(h-dh)/2,dw,dh);return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('사진 변환 실패')),'image/jpeg',.92))}finally{URL.revokeObjectURL(url)}}
function setupPhotoUI(){let grid=$('photoGrid');for(let [id,label] of photoCatalog){let b=document.createElement('button');b.className='photo-choice';b.dataset.photo=id;b.setAttribute('aria-pressed','false');let im=document.createElement('img');im.src=imageURL(id);im.loading='lazy';im.alt='';let caption=document.createElement('span');caption.textContent=label;b.append(im,caption);b.onclick=()=>applyPhotoOverride(id);grid.append(b)}
 $('photo').onclick=()=>{if(!ready||turning)return;if(playing)stopReading('사진 선택 중');photoContext=verses[index];$('photoScope').value='verse';refreshPhotoDialog();openDialog('photoDialog')};$('photoScope').onchange=refreshPhotoDialog;$('photoAuto').onclick=()=>applyPhotoOverride('auto');
 $('photoUpload').onchange=async e=>{let f=e.target.files[0];if(!f||!photoContext)return;let v=photoContext,scope=$('photoScope').value,slot=slotFor(v,scope);try{let blob=await decodePhoto(f);setPhotoURL(slot,blob);let persistent=await persistPhoto(slot,blob);if(scope==='chapter')replaceChapterSelections(v);photoOverrides[slot]='custom:'+slot;store.set('photoOverrides',photoOverrides);await getArt('custom:'+slot).decode().catch(()=>{});render(index,false);refreshPhotoDialog();pop(persistent?'내 사진을 저장했습니다.':'사진을 적용했습니다. 브라우저 저장을 사용할 수 없어 이번 접속 동안 유지됩니다.')}catch(err){pop(err.message||'사진을 등록하지 못했습니다.')}finally{e.target.value=''}};
}
function introInert(flag){for(let el of [$('app').querySelector('.topbar'),$('app').querySelector('.reader'),$('app').querySelector('.controls')])el.inert=flag}
let introBusy=false,introRequested=false;
function playOpeningRustle(){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;let audio=new AC();audio.resume();let duration=.63,buffer=audio.createBuffer(1,audio.sampleRate*duration,audio.sampleRate),d=buffer.getChannelData(0);let last=0;for(let i=0;i<d.length;i++){last=last*.74+(Math.random()*2-1)*.26;d[i]=last}let source=audio.createBufferSource(),f=audio.createBiquadFilter(),g=audio.createGain();source.buffer=buffer;f.type='bandpass';f.frequency.value=1450;f.Q.value=.7;let now=audio.currentTime;g.gain.setValueAtTime(0,now);g.gain.linearRampToValueAtTime(.055,now+.11);g.gain.linearRampToValueAtTime(.024,now+.38);g.gain.linearRampToValueAtTime(0,now+duration);source.connect(f).connect(g).connect(audio.destination);source.start();source.onended=()=>audio.close().catch(()=>{})}catch{}}
function showIntro(){if(playing)stopReading();$('app').classList.add('intro-visible');$('intro').classList.remove('opening');introBusy=false;introInert(true);$('openBook').focus({preventScroll:true})}
async function openIntro(){
 if(introBusy)return;if(!ready){introRequested=true;pop('성경을 불러오는 중입니다.');return}
 introBusy=true;introRequested=false;let verse=verses[index];
 await Promise.all([prepareVerse(verse),...['intro-bible','intro-front','paper'].map(n=>getArt(n).decode().catch(()=>{}))]);
 paintBook(verse);playOpeningRustle();
 function done(){$('app').classList.remove('intro-visible');$('intro').classList.remove('opening');introInert(false);introBusy=false;$('play').focus({preventScroll:true})}
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){done();return}
 let photo=getArt('intro-bible'),front=getArt('intro-front'),paper=getArt('paper');
 if(!photo.naturalWidth||!front.naturalWidth){done();return}
 let base=BookArt.makeClosedBase(photo,paper),back=texture(verse,'left'),canvas=$('openingCanvas');
 BookArt.openingFrame(canvas,base,photo,front,back,0);$('intro').classList.add('opening');
 let start=null;function step(ts){if(start===null)start=ts;let p=Math.min(1,(ts-start)/1660),q=p*p*(3-2*p);BookArt.openingFrame(canvas,base,photo,front,back,q);if(p<1)requestAnimationFrame(step);else done()}
 requestAnimationFrame(step)
}
function autoFullscreen(){try{const d=document.documentElement;if(document.fullscreenElement||!d.requestFullscreen||matchMedia('(display-mode: fullscreen)').matches)return;d.requestFullscreen({navigationUI:'hide'}).then(()=>{if(screen.orientation?.lock)screen.orientation.lock('landscape').catch(()=>{})}).catch(()=>{})}catch{}}
introInert(true);$('openBook').onclick=()=>{autoFullscreen();openIntro()};$('showIntro').onclick=()=>{closeDialog('settingsDialog');showIntro()};

function pop(msg){clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').classList.add('show');toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3000)}
function setStatus(s){$('status').title=s;$('status').textContent=({'재생 버튼으로 말씀을 들어보세요.':'재생 준비','재생할 준비가 되었습니다':'재생 준비','말씀 낭독 중':'낭독 중','낭독을 시작합니다…':'재생 시작…','책장을 넘기는 중…':'책장 넘김…','한국어 음성을 이용할 수 없습니다. 기기의 음성 설정을 확인해주세요.':'음성 설정 확인','이 브라우저는 음성 낭독을 지원하지 않습니다.':'음성 미지원'})[s]||s}
function makeLeaf(node,v,side){
 node.dataset.scene=scene(v);node.className='leaf '+side;node.replaceChildren();
 if(side==='right'){let group=document.createElement('div');group.className='scripture';let chapter=document.createElement('div');chapter.className='ref';chapter.textContent=ref(v);let p=document.createElement('p');p.className='verse';p.textContent=v.text;group.append(chapter,p);node.append(group)}
}
function render(i,save=true){index=i;let v=verses[i];if(!v)return;
 $('app').dataset.scene=scene(v);makeLeaf($('leftPage'),v,'left');makeLeaf($('rightPage'),v,'right');if(save)store.set('position',key(v));updateControls();document.title='읽어주는 성경책 · '+ref(v);
 let ticket=++paintTicket;paintBook(v);prepareVerse(v).then(()=>{if(ticket===paintTicket&&index===i&&!turning)paintBook(v)});
}
function updateControls(){if(!ready)return;let v=verses[index],chapter=byChapter.get(chapterKey(v)),offset=chapter.indexOf(index);$('progress').max=chapter.length;$('progress').value=offset+1;$('progress').style.setProperty('--amount',((offset/Math.max(1,chapter.length-1))*100).toFixed(2)+'%');$('progressLabel').textContent=v.name+' '+v.chapter+'장';$('countLabel').textContent=v.verse+' / '+chapter.length;
 let fav=saved.includes(key(v));$('favorite').setAttribute('aria-pressed',String(fav));$('favorite').title=fav?'책갈피 삭제':'책갈피 저장';$('prev').disabled=index===0||turning;$('next').disabled=index===verses.length-1||turning;$('play').disabled=turning;$('playSymbol').textContent=playing?'Ⅱ':'▶';$('play').setAttribute('aria-label',playing?'낭독 정지':'말씀 재생');$('mode').textContent=(prefs.auto?'자동 넘김':'수동 넘김')+' · '+(prefs.music?'기도 반주 켜짐':'기도 반주 꺼짐')
}
const imageCache=new Map();let paintTicket=0;
function getArt(name){if(!imageCache.has(name)){const im=new Image();im.src=imageURL(name);imageCache.set(name,im)}return imageCache.get(name)}
const fontReady=document.fonts?document.fonts.load('24px "Bible Serif"').catch(()=>{}):Promise.resolve();
[...scenes,'photo-original-stars','photo-original-dawn','frame-stars','frame-dawn','intro-bible','intro-front','paper'].forEach(getArt);
setupPhotoUI();
function prepareVerse(v){let sc=scene(v),names=[sc];if(sc==='stars'||sc==='dawn')names.push('photo-original-'+sc,'frame-'+sc);return Promise.all([fontReady,...names.map(n=>getArt(n).decode().catch(()=>{}))])}
function texture(v,side){return BookArt.texture(v,side,{scene:scene(v),art:getArt,ref:ref(v),fontScale:Number(prefs.font)})}
function paintBook(v){if(v)BookArt.staticSpread($('bookCanvas'),texture(v,'left'),texture(v,'right'))}
async function tweenPage(from,to){
 const forward=to>from,first=verses[forward?from:to],second=verses[forward?to:from];
 await Promise.all([prepareVerse(first),prepareVerse(second)]);
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){render(to);return}
 const a=texture(first,'left'),b=texture(first,'right'),c=texture(second,'left'),d=texture(second,'right'),canvas=$('bookCanvas');
 return new Promise(resolve=>{
 let start=null,duration=1250;
 function step(ts){if(start===null)start=ts;let p=Math.min(1,(ts-start)/duration),q=p*p*(3-2*p);
 BookArt.turningSpread(canvas,a,b,c,d,forward?q:1-q);
 if(p<1)requestAnimationFrame(step);else{render(to);resolve()}}
 requestAnimationFrame(step);
 });
}
async function turnTo(i,{narrate=playing,animate=true}={}){if(!ready||turning||i<0||i>=verses.length)return;if(i===index){if(narrate&&!playing)startReading();return}
 turning=true;let prev=index;cancelSpeech();updateControls();setStatus('책장을 넘기는 중…');
 try{if(animate)await tweenPage(prev,i);else render(i)}finally{turning=false;playing=Boolean(narrate);updateControls();if(playing)speak();else setStatus('재생할 준비가 되었습니다')}
}
let narrDB=null,narrations=new Map(),narrURL=null,recorder=null,recordStream=null,recordKey=null;
const narrator=new Audio();
function refreshNarrationInfo(){if(!ready)return;const exists=narrations.has(key(verses[index]));$('narrationInfo').textContent=ref(verses[index])+(exists?' · 내 낭독 음원 연결됨':' · 내 낭독 음원을 연결할 수 있습니다.');$('removeVoice').disabled=!exists}
function initNarrationDB(){if(!('indexedDB'in window))return Promise.resolve();return new Promise(resolve=>{let req=indexedDB.open('my-audio-bible',1);req.onupgradeneeded=()=>req.result.createObjectStore('narrations');req.onsuccess=()=>{narrDB=req.result;let r=narrDB.transaction('narrations','readonly').objectStore('narrations').openCursor();r.onsuccess=()=>{let c=r.result;if(c){narrations.set(c.key,c.value);c.continue()}else{refreshNarrationInfo();resolve()}};r.onerror=()=>resolve()};req.onerror=()=>resolve()})}
async function storeNarration(k,blob){narrations.set(k,blob);if(narrDB)try{await new Promise((resolve,reject)=>{let tx=narrDB.transaction('narrations','readwrite');tx.objectStore('narrations').put(blob,k);tx.oncomplete=resolve;tx.onerror=reject})}catch{pop('저장 공간 부족으로 이번 세션에서만 사용합니다.')}refreshNarrationInfo();pop('내 낭독 음원을 연결했습니다.')}
function cancelSpeech(){speechToken++;if(typeof stopAI==='function')stopAI();if('speechSynthesis'in window)window.speechSynthesis.cancel();narrator.pause();narrator.onended=null;narrator.onerror=null;if(narrURL){URL.revokeObjectURL(narrURL);narrURL=null;narrator.removeAttribute('src')}}
function afterReading(token){if(token!==speechToken||!playing)return;if(prefs.auto&&index<verses.length-1){setStatus('낭독 완료');setTimeout(()=>{if(token===speechToken&&playing)turnTo(index+1,{narrate:true})},450)}else stopReading(index===verses.length-1?'성경 낭독을 마쳤습니다':'말씀 낭독 완료')}

function selectedVoice(){return voices.find(v=>v.voiceURI===prefs.voice)||koVoices()[0]}
function voiceScore(v){const n=v.name.toLowerCase();let s=0;if(/natural|neural/.test(n))s+=100;if(/online/.test(n))s+=60;if(/google/.test(n))s+=50;if(/premium|enhanced|향상|고품질/.test(n))s+=40;if(/yuna|sunhi|injoon|hyunsu|sora|jian/.test(n))s+=10;if(/compact|eloquence|espeak/.test(n))s-=50;if(!v.localService)s+=5;return s}
function koVoices(){return voices.filter(v=>v.lang.toLowerCase().replace('_','-').startsWith('ko')).sort((a,b)=>voiceScore(b)-voiceScore(a))}
function voiceLabel(v){const n=v.name.toLowerCase();let g=/injoon|hyunsu|남성|male/.test(n)?' · 남성':/sunhi|heami|yuna|sora|jian|google|여성|female/.test(n)?' · 여성':'';return v.name.replace(/^Microsoft /,'').replace(/ - Korean \(Korea\)/,'')+g}
function loadVoices(){if(!('speechSynthesis'in window))return;voices=window.speechSynthesis.getVoices();const s=$('voiceSelect');s.replaceChildren(new Option('기기 기본 한국어 음성',''));const kv=koVoices();if(kv[0])s.options[0].text='자동 선택 (가장 자연스러운 음성: '+voiceLabel(kv[0])+')';kv.forEach((v,i)=>s.add(new Option((i===0?'★ ':'')+voiceLabel(v),v.voiceURI)));s.value=prefs.voice;if(!s.value)prefs.voice=''}
const AUDIO_BASE='https://github.com/nicecom0201-cpu/bible-reader/releases/download/';
const NT_BOOKS=new Set('MAT MAR LUK JOH ACT ROM 1CO 2CO GAL EPH PHI COL 1TH 2TH 1TI 2TI TIT PHM HEB JAM 1PE 2PE 1JO 2JO 3JO JUD REV'.split(' '));
let audioIndex=null,aiFailed=false,aiWatch=0;bibleAudio.preload='auto';
fetch('audio-index-krv.json').then(r=>r.ok?r.json():null).then(d=>{audioIndex=d}).catch(()=>{});
function aiAvailable(v){return !aiFailed&&audioIndex&&audioIndex[v.book+':'+v.chapter]}
function stopAI(){clearInterval(aiWatch);aiWatch=0;bibleAudio.pause();bibleAudio.onerror=null;bibleAudio.onloadedmetadata=null}
function playAI(v,token){
 const k=v.book+':'+v.chapter,t=audioIndex[k],list=byChapter.get(k)||[],pos=Math.max(0,list.indexOf(index));
 const start=t[pos]||0,end=(t[pos+1]??t[t.length-1])-0.45;
 const url=AUDIO_BASE+(NT_BOOKS.has(v.book)?'krv-nt/':'krv-ot/')+v.book+'_'+String(v.chapter).padStart(3,'0')+'.mp3';
 stopAI();bibleAudio.playbackRate=Math.max(.5,Number(prefs.rate)/0.9);
 const seek=()=>{try{if(Math.abs(bibleAudio.currentTime-start)>0.3)bibleAudio.currentTime=start}catch{}};
 bibleAudio.onerror=()=>{if(token!==speechToken)return;aiFailed=true;stopAI();pop('AI 음성을 불러오지 못해 기기 음성으로 읽습니다.');speechToken--;speak()};
 if(bibleAudio.dataset.k!==k){bibleAudio.dataset.k=k;bibleAudio.src=url;bibleAudio.onloadedmetadata=seek}else seek();
 bibleAudio.play().then(()=>{if(token===speechToken)setStatus('말씀 낭독 중')}).catch(e=>{if(token!==speechToken)return;if(e&&e.name==='NotAllowedError')stopReading('재생 버튼을 다시 눌러주세요.');});
 aiWatch=setInterval(()=>{if(token!==speechToken){clearInterval(aiWatch);return}if(bibleAudio.readyState>=1&&bibleAudio.currentTime>=end){stopAI();afterReading(token)}},60);
}
function speak(){if(!playing||!ready||turning)return;
 let v0=verses[index],audioBlob=narrations.get(key(v0));
 if(audioBlob){let token=++speechToken;if(narrURL)URL.revokeObjectURL(narrURL);narrURL=URL.createObjectURL(audioBlob);narrator.src=narrURL;narrator.playbackRate=Number(prefs.rate);narrator.onended=()=>afterReading(token);narrator.onerror=()=>{if(token===speechToken)stopReading('저장한 낭독 음원을 재생할 수 없습니다.')};narrator.play().then(()=>{if(token===speechToken)setStatus('내 목소리 낭독 중')}).catch(()=>{if(token===speechToken)stopReading('재생 버튼을 다시 눌러주세요.')});return}
 if(/^\(\d+절에 포함되어 있음\)$/.test((v0.text||'').trim())){let token=++speechToken;setStatus('다음 절로 넘어갑니다');setTimeout(()=>afterReading(token),700);return}
 if(aiAvailable(v0)){let token=++speechToken;setStatus('낭독을 시작합니다…');playAI(v0,token);return}
 if(!('speechSynthesis'in window)){stopReading('이 브라우저는 음성 낭독을 지원하지 않습니다.');return}let v=verses[index];let token=++speechToken;let utterance=new SpeechSynthesisUtterance(v.text);utterance.lang='ko-KR';utterance.rate=Number(prefs.rate);utterance.pitch=1;utterance.volume=1;let voice=(IS_MOBILE&&!prefs.voice)||retryPlain?null:selectedVoice();if(voice)utterance.voice=voice;window.__utt=utterance;let started=false;clearTimeout(speechWatch);speechWatch=setTimeout(()=>{if(token!==speechToken||started||!playing)return;if(!retryPlain){retryPlain=true;try{speechSynthesis.cancel()}catch{}setTimeout(()=>{if(token===speechToken&&playing){speechToken--;speak()}},120);return}pop(IS_IOS?'소리가 안 나면 아이폰 옆 무음 스위치를 꺼주세요':'소리가 안 나면 휴대폰 설정 → 텍스트 음성 변환(TTS)에서 한국어를 확인해주세요')},3500);
 utterance.onstart=()=>{started=true;retryPlain=false;if(token!==speechToken)return;setStatus('말씀 낭독 중')};utterance.onend=()=>{started=true;clearTimeout(speechWatch);afterReading(token)};utterance.onerror=e=>{if(token!==speechToken)return;stopReading(e.error==='not-allowed'?'재생 버튼을 다시 눌러주세요':'한국어 음성을 이용할 수 없습니다. 기기의 음성 설정을 확인해주세요.');pop('음성 낭독을 시작하지 못했습니다.')};
 try{if(speechSynthesis.paused)speechSynthesis.resume();window.speechSynthesis.speak(utterance);setStatus('낭독을 시작합니다…')}catch{stopReading('음성 낭독을 시작하지 못했습니다.')}
}
function startReading(){if(!ready||turning)return;playing=true;updateControls();if(prefs.music)musicStart();speak()}
function stopReading(message='낭독 정지'){playing=false;cancelSpeech();musicStop();setStatus(message);updateControls()}
function togglePlay(){if(playing)stopReading();else startReading()}
const prayerTracks=[1,2,3,4].map(n=>({id:n,name:'기도반주 '+n,url:'assets/music/prayer-'+n+'.mp3'}));
let fileURL=null;
const prayerPlayer=new PrayerPlayer($('prayerAudio'),prayerTracks,(track,custom)=>{
 $('musicInfo').textContent=track?(custom?track.name+' · 개인 반주':track.name+' · 4곡 무작위 연속 재생'):'기도반주 4곡 · 무작위 연속 재생';
 $('nextMusic').disabled=custom;
},pop);
prayerPlayer.setVolume(prefs.volume);
function musicStart(){if(prefs.music){prayerPlayer.setVolume(prefs.volume);prayerPlayer.start()}}
function musicStop(immediate=false){prayerPlayer.stop(immediate)}
function updatePrefs(){store.set('prefs',prefs);document.documentElement.style.setProperty('--fontscale',prefs.font);$('rateVal').textContent=Number(prefs.rate).toFixed(1)+'×';$('fontVal').textContent=Math.round(prefs.font*100)+'%';$('musicVolVal').textContent=Math.round(prefs.volume*100)+'%';updateControls()}
function applyMusic(){if(prefs.music&&playing)musicStart();else musicStop()}
function openDialog(id){let d=$(id);if(id==='libraryDialog'){$$('[data-testament]').forEach(x=>x.classList.toggle('selected',x.dataset.testament==='all'));fillBooks();renderSaved()}if(id==='settingsDialog'){refreshNarrationInfo()}if(typeof d.showModal==='function')d.showModal();else d.setAttribute('open','')}
function closeDialog(id){if(id==='settingsDialog'&&recorder&&recorder.state==='recording'){recorder.stop()}let d=$(id);if(typeof d.close==='function')d.close();else d.removeAttribute('open')}
function fillBooks(testament='all'){if(!ready)return;let list=books.filter((b,i)=>testament==='all'||testament==='old'&&i<39||testament==='new'&&i>=39);$('bookSelect').replaceChildren(...list.map(b=>new Option(b.name,b.id)));fillChapters()}
function fillChapters(cur=null){let b=books.find(x=>x.id===$('bookSelect').value);if(!b)return;$('chapterSelect').replaceChildren(...Object.keys(b.chapters).map(c=>new Option(c+'장',c)));if(cur&&cur.book===b.id)$('chapterSelect').value=cur.chapter;fillVerses(cur)}
function fillVerses(cur=null){let b=books.find(x=>x.id===$('bookSelect').value);let ch=$('chapterSelect').value;if(!b||!b.chapters[ch])return;$('verseSelect').replaceChildren(...b.chapters[ch].map(([v])=>new Option(v+'절',v)));if(cur&&cur.book===b.id&&cur.chapter===Number(ch))$('verseSelect').value=cur.verse}
function jump(k){let i=byKey.get(k);if(i===undefined){pop('해당 구절을 찾을 수 없습니다.');return}closeDialog('libraryDialog');turnTo(i,{narrate:playing,animate:true})}
function toggleBookmark(){if(!ready)return;let k=key(verses[index]);if(saved.includes(k)){saved=saved.filter(x=>x!==k);pop('책갈피를 삭제했습니다.')}else{saved.unshift(k);pop('책갈피에 저장했습니다.')}store.set('saved',saved);updateControls();renderSaved()}
function makeResult(v,cls){let btn=document.createElement('button');btn.className=cls;let strong=document.createElement('strong');strong.textContent=ref(v);let p=document.createElement('p');p.textContent=v.text.length>95?v.text.slice(0,95)+'…':v.text;btn.append(strong,p);btn.addEventListener('click',()=>jump(key(v)));return btn}
function renderSaved(){let d=$('savedList');d.replaceChildren();if(!saved.length){let p=document.createElement('p');p.className='muted';p.textContent='별 모양 책갈피 버튼으로 말씀을 저장하세요.';d.append(p);return}saved.forEach(k=>{let i=byKey.get(k);if(i===undefined)return;let row=document.createElement('div');row.className='saved-row';let btn=makeResult(verses[i],'saved-link');let del=document.createElement('button');del.className='delete';del.textContent='삭제';del.onclick=()=>{saved=saved.filter(x=>x!==k);store.set('saved',saved);renderSaved();updateControls()};row.append(btn,del);d.append(row)})}
function search(){let q=$('searchInput').value.trim().toLowerCase();let d=$('searchResults');d.replaceChildren();if(!q){$('searchCount').textContent='검색어를 입력해주세요.';return}let hits=verses.filter(v=>v.text.toLowerCase().includes(q)||ref(v).toLowerCase().includes(q));$('searchCount').textContent=hits.length.toLocaleString()+'개 구절'+(hits.length>100?' · 처음 100개 표시':'');hits.slice(0,100).forEach(v=>d.append(makeResult(v,'result')))}
$('menu').onclick=()=>openDialog('libraryDialog');$('settings').onclick=()=>openDialog('settingsDialog');$('favorite').onclick=toggleBookmark;$('play').onclick=togglePlay;$('prev').onclick=()=>turnTo(index-1);$('next').onclick=()=>turnTo(index+1);
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement){await document.exitFullscreen()}else if(document.documentElement.requestFullscreen){await document.documentElement.requestFullscreen();if(screen.orientation?.lock)try{await screen.orientation.lock('landscape')}catch{}}else pop('휴대폰을 가로로 돌려 감상해주세요.')}catch{pop('이 브라우저에서는 전체화면을 지원하지 않습니다.')}};
$('progress').onchange=e=>{if(!ready)return;let v=verses[index],i=byChapter.get(chapterKey(v))[Number(e.target.value)-1];turnTo(i)};
$('bookSelect').onchange=()=>fillChapters();$('chapterSelect').onchange=()=>fillVerses();$('go').onclick=()=>jump($('bookSelect').value+':'+$('chapterSelect').value+':'+$('verseSelect').value);
$$('[data-close]').forEach(b=>b.onclick=()=>closeDialog(b.dataset.close));$$('[data-jump]').forEach(b=>b.onclick=()=>jump(b.dataset.jump));
$$('[data-tab]').forEach(b=>b.onclick=()=>{$$('[data-tab]').forEach(x=>x.classList.toggle('selected',x===b));$$('.tab-panel').forEach(p=>p.hidden=p.id!==b.dataset.tab)});
$$('[data-testament]').forEach(b=>b.onclick=()=>{$$('[data-testament]').forEach(x=>x.classList.toggle('selected',x===b));fillBooks(b.dataset.testament)});
$('searchButton').onclick=search;$('searchInput').addEventListener('keydown',e=>{if(e.key==='Enter')search()});
$('rate').value=prefs.rate;$('font').value=prefs.font;$('autoTurn').checked=prefs.auto;$('music').checked=prefs.music;$('musicVol').value=prefs.volume;
$('rate').oninput=e=>{prefs.rate=Number(e.target.value);updatePrefs()};$('font').oninput=e=>{prefs.font=Number(e.target.value);updatePrefs();if(ready&&!turning)render(index,false)};$('autoTurn').onchange=e=>{prefs.auto=e.target.checked;updatePrefs()};$('music').onchange=e=>{prefs.music=e.target.checked;updatePrefs();applyMusic()};$('musicVol').oninput=e=>{prefs.volume=Number(e.target.value);updatePrefs();prayerPlayer.setVolume(prefs.volume)};$('voiceSelect').onchange=e=>{prefs.voice=e.target.value;updatePrefs()};
$('musicFile').onchange=e=>{let f=e.target.files[0];if(!f)return;musicStop(true);if(fileURL)URL.revokeObjectURL(fileURL);fileURL=URL.createObjectURL(f);prayerPlayer.useCustom({id:'custom',name:f.name,url:fileURL});$('music').checked=prefs.music=true;updatePrefs();applyMusic()};
$('resetMusic').onclick=()=>{musicStop(true);prayerPlayer.useCustom(null);if(fileURL)URL.revokeObjectURL(fileURL);fileURL=null;$('musicFile').value='';applyMusic()};
$('nextMusic').onclick=()=>prayerPlayer.next();

$('narrationFile').onchange=async e=>{let f=e.target.files[0];if(!f||!ready)return;await storeNarration(key(verses[index]),f);e.target.value=''}
$('removeVoice').onclick=async()=>{if(!ready)return;let k=key(verses[index]);narrations.delete(k);if(narrDB)try{narrDB.transaction('narrations','readwrite').objectStore('narrations').delete(k)}catch{}refreshNarrationInfo();pop('내 낭독 음원을 삭제했습니다.')}
$('recordVoice').onclick=async()=>{if(!ready)return;if(recorder&&recorder.state==='recording'){recorder.stop();return}if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){pop('이 브라우저에서는 직접 녹음을 지원하지 않습니다.');return}
 try{stopReading();recordKey=key(verses[index]);recordStream=await navigator.mediaDevices.getUserMedia({audio:true});recorder=new MediaRecorder(recordStream);let chunks=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onstop=async()=>{let type=recorder.mimeType||'audio/webm';recordStream.getTracks().forEach(t=>t.stop());$('recordVoice').textContent='녹음 시작';if(chunks.length)await storeNarration(recordKey,new Blob(chunks,{type}));recorder=null;recordStream=null};recorder.start();$('recordVoice').textContent='녹음 끝내기';$('narrationInfo').textContent='녹음 중 · '+ref(verses[index])}catch{pop('마이크 사용을 허용한 뒤 다시 시도해주세요.')}};
$('settingsDialog').addEventListener('close',()=>{if(recorder&&recorder.state==='recording')recorder.stop()});
let swipe=null;
function stageRotated(){return matchMedia('(orientation:portrait) and (pointer:coarse)').matches}
$('spread').addEventListener('pointerdown',e=>{swipe={x:e.clientX,y:e.clientY,id:e.pointerId}});
$('spread').addEventListener('pointerup',e=>{if(!swipe||swipe.id!==e.pointerId)return;
 let dx=e.clientX-swipe.x,dy=e.clientY-swipe.y;swipe=null;
 if(stageRotated())[dx,dy]=[dy,-dx];
 if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy)*1.3){turnTo(index+(dx<0?1:-1));return}
 if(Math.abs(dx)<8&&Math.abs(dy)<8){let r=$('spread').getBoundingClientRect(),along=stageRotated()?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width;
 if(along>.955)turnTo(index+1);else if(along<.045)turnTo(index-1)}
});$('spread').addEventListener('pointercancel',()=>swipe=null);
document.addEventListener('keydown',e=>{if($('app').classList.contains('intro-visible')||e.target.matches('input,select,button')||document.querySelector('dialog[open]'))return;if(e.key==='ArrowRight')turnTo(index+1);if(e.key==='ArrowLeft')turnTo(index-1);if(e.code==='Space'){e.preventDefault();togglePlay()}});
window.addEventListener('pagehide',()=>{cancelSpeech();musicStop(true)});if('speechSynthesis'in window){loadVoices();window.speechSynthesis.addEventListener('voiceschanged',loadVoices)}
(async()=>{try{let res=await fetch('bible.json');if(!res.ok)throw Error('파일을 불러오지 못했습니다.');books=await res.json();for(let b of books){for(let [ch,list] of Object.entries(b.chapters)){let ids=[];for(let [vr,text] of list){let v={book:b.id,name:b.name,chapter:Number(ch),verse:String(vr),text};let i=verses.length;verses.push(v);byKey.set(key(v),i);ids.push(i)}byChapter.set(b.id+':'+ch,ids)}}if(books.length!==66||verses.length<30000)throw Error('성경 데이터 오류');ready=true;initNarrationDB();if(!store.get('genesisStartV7',false)){store.set('position','GEN:1:1');store.set('genesisStartV7',true)}index=byKey.get('GEN:1:1')??0;store.set('position','GEN:1:1');updatePrefs();render(index);initPhotoDB();setStatus('재생 버튼으로 말씀을 들어보세요.');fillBooks();if(introRequested)openIntro()}catch(e){setStatus('성경을 불러오지 못했습니다. 새로고침해 주세요.');console.error(e);pop('성경 데이터 로딩 실패')}})();

;(function(){if(!('speechSynthesis'in window))return;let done=false;function unlock(){if(done)return;done=true;try{let u=new SpeechSynthesisUtterance(' ');u.volume=0;u.lang='ko-KR';speechSynthesis.speak(u)}catch{}}document.addEventListener('touchend',unlock,{once:true,capture:true});document.addEventListener('click',unlock,{once:true,capture:true})})();
