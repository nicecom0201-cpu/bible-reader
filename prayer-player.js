'use strict';
// Audio is played from the real user-supplied MP3s. A shuffle bag plays
// every item once per cycle, and never repeats the last track at a boundary.
class PrayerPlayer {
  constructor(audio, tracks, onTrack, onError) {
    this.audio=audio;this.tracks=tracks.slice();this.onTrack=onTrack;this.onError=onError;
    this.bag=[];this.last=null;this.current=null;this.custom=null;this.active=false;
    this.volume=.18;this.level=0;this.generation=0;this.failed=new Set();
    this.context=null;this.gain=null;this.outputTried=false;
    this.tick=null;this.stopTimer=null;this.switchTimer=null;this.resumeAt=0;
    audio.preload='none';audio.loop=false;
    audio.addEventListener('ended',()=>this._ended());
    audio.addEventListener('error',()=>{if(this.active&&audio.error)this._failed(this.generation,audio.error)});
    audio.addEventListener('playing',()=>{this.failed.clear();this.resumeAt=performance.now();this._update()});
    audio.addEventListener('timeupdate',()=>{if(this.active)this._update()});
  }
  _takeNext(){
    if(!this.bag.length){
      this.bag=this.tracks.slice();
      for(let i=this.bag.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[this.bag[i],this.bag[j]]=[this.bag[j],this.bag[i]]}
      if(this.bag.length>1&&this.bag[0].id===this.last)[this.bag[0],this.bag[1]]=[this.bag[1],this.bag[0]];
    }
    const item=this.bag.shift();this.last=item.id;return item;
  }
  _select(item){
    this.generation++;this.current=item;this.audio.loop=Boolean(this.custom);
    this.audio.preload='auto';this.audio.src=item.url;this.audio.load();
    this.onTrack(item,Boolean(this.custom));
  }
  _output(){
    if(!this.outputTried){
      this.outputTried=true;
      const AC=window.AudioContext||window.webkitAudioContext;
      if(AC)try{
        const context=new AC();const source=context.createMediaElementSource(this.audio),gain=context.createGain();
        gain.gain.value=0;source.connect(gain).connect(context.destination);
        this.context=context;this.gain=gain;this.audio.volume=1;
      }catch{/* HTML media volume remains a fallback for older browsers. */}
    }
    if(this.context&&this.context.state!=='running')this.context.resume().catch(()=>{});
  }
  _setLevel(value){
    this.level=Math.max(0,Math.min(1,value));
    if(this.gain&&this.context){
      const now=this.context.currentTime;this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.setTargetAtTime(this.level,now,.12);
    }else try{this.audio.volume=this.level}catch{}
  }
  _update(){
    if(!this.active||this.switchTimer!==null)return;
    const duration=this.audio.duration,time=this.audio.currentTime||0;
    const intro=Math.min(1,Math.max(0,(performance.now()-this.resumeAt)/1800));
    const ending=(!this.custom&&Number.isFinite(duration)&&duration>0)?Math.min(1,Math.max(0,(duration-time)/2.6)):1;
    this._setLevel(this.volume*Math.min(intro,ending));
  }
  _play(){
    if(!this.current)this._select(this.custom||this._takeNext());
    const token=this.generation;
    this.resumeAt=performance.now();this._setLevel(0);this._output();
    let promise;
    try{promise=this.audio.play()}catch(error){this._failed(token,error);return}
    if(promise)promise.catch(error=>this._failed(token,error));
    if(this.tick===null)this.tick=setInterval(()=>this._update(),80);
  }
  start(){
    clearTimeout(this.stopTimer);this.stopTimer=null;
    clearTimeout(this.switchTimer);this.switchTimer=null;
    if(this.active&&!this.audio.paused){this._update();return}
    this.active=true;this.failed.clear();this._play();
  }
  stop(immediate=false){
    this.active=false;this.generation++;
    clearInterval(this.tick);this.tick=null;clearTimeout(this.stopTimer);
    clearTimeout(this.switchTimer);this.switchTimer=null;
    if(immediate||this.audio.paused){this._setLevel(0);this.audio.pause();return}
    const start=this.level,now=performance.now();
    const fade=()=>{if(this.active)return;const p=Math.min(1,(performance.now()-now)/560);this._setLevel(start*(1-p));if(p<1)this.stopTimer=setTimeout(fade,60);else{this.audio.pause();this.stopTimer=null}};
    fade();
  }
  setVolume(volume){this.volume=Math.max(0,Math.min(1,Number(volume)||0));if(this.active)this._update()}
  _ended(){
    if(!this.active)return;
    clearTimeout(this.switchTimer);this.switchTimer=null;
    if(this.custom){this.audio.currentTime=0;this._play();return}
    this._select(this._takeNext());this._play();
  }
  _failed(token,error){
    if(!this.active||token!==this.generation)return;
    if(error&&error.name==='AbortError')return;
    if(error&&error.name==='NotAllowedError'){
      this.stop(true);this.onError('반주 재생을 허용하려면 재생 버튼을 다시 눌러주세요.');return;
    }
    if(this.current)this.failed.add(this.current.id);
    if(this.custom||this.failed.size>=this.tracks.length){this.stop(true);this.onError('기도반주를 불러오지 못했습니다. 연결을 확인해 주세요.');return}
    let item;for(let i=0;i<this.tracks.length*2;i++){item=this._takeNext();if(!this.failed.has(item.id))break}
    if(!item||this.failed.has(item.id)){this.stop(true);this.onError('기도반주를 불러오지 못했습니다.');return}
    this._select(item);this._play();
  }
  next(){
    if(this.custom)return;
    if(!this.active){this._select(this._takeNext());return}
    if(this.switchTimer!==null)return;
    const start=this.level,now=performance.now();
    // Feather the outgoing track before advancing; the incoming track fades
    // in from silence. This also works on mobile browsers with one audio deck.
    const fade=()=>{if(!this.active){this.switchTimer=null;return}const p=Math.min(1,(performance.now()-now)/420);this._setLevel(start*(1-p));if(p<1){this.switchTimer=setTimeout(fade,50)}else{this.switchTimer=null;this._select(this._takeNext());this._play()}};
    // Prevent regular envelope updates from defeating the manual fade.
    fade();
  }
  useCustom(item){
    this.stop(true);this.custom=item||null;this.current=null;
    this.audio.removeAttribute('src');this.audio.load();this.onTrack(null,Boolean(this.custom));
    if(item)this._select(item);
  }
}
// Export only for local unit checks; the browser uses the class directly.
if(typeof module!=='undefined'&&module.exports)module.exports=PrayerPlayer;
