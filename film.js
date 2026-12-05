// Local silent films share visibility, explicit pause and reduced-motion policy.
export function prepareFilm(figure, env={document,preference:matchMedia('(prefers-reduced-motion: reduce)'),Observer:IntersectionObserver}) {
  const {document:doc,preference,Observer}=env;
  const video=figure.querySelector('video'),button=figure.querySelector('button'),poster=figure.querySelector('.still');
  let inView=false,intent='auto',failed=false;
  const permitted=()=>!failed&&inView&&!doc.hidden&&intent!=='paused'&&(intent==='play'||!preference.matches);
  function label(){const text=video.paused?'Play':'Pause';button.textContent=text;button.setAttribute('aria-label',text+' animation')}
  function sync(){if(permitted())Promise.resolve(video.play()).then(()=>{if(!permitted())video.pause()}).catch(()=>{label()});else video.pause()}
  const onClick=()=>{intent=video.paused?'play':'paused';sync()};
  const onPreference=()=>{intent='auto';sync()};
  // The still is removed only once the video has presented a frame, so the switch from still to film is invisible.
  const reveal=()=>{poster.hidden=true};
  const onPlaying=()=>{if(!permitted()){video.pause();return}if(!poster.hidden&&video.requestVideoFrameCallback)video.requestVideoFrameCallback(reveal);else reveal();label()};
  const onError=()=>{failed=true;video.pause();figure.classList.add('failed');video.hidden=true;poster.hidden=false;button.hidden=true};
  button.hidden=false;button.addEventListener('click',onClick);
  video.addEventListener('playing',onPlaying);video.addEventListener('play',label);video.addEventListener('pause',label);video.addEventListener('error',onError);
  doc.addEventListener('visibilitychange',sync);preference.addEventListener('change',onPreference);
  const observer=new Observer(([entry])=>{inView=entry.isIntersecting;sync()},{threshold:.18});observer.observe(video);label();
  return ()=>{observer.disconnect();video.pause();doc.removeEventListener('visibilitychange',sync);preference.removeEventListener('change',onPreference);button.removeEventListener('click',onClick);video.removeEventListener('playing',onPlaying);video.removeEventListener('play',label);video.removeEventListener('pause',label);video.removeEventListener('error',onError)};
}
