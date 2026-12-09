import { renderCosmic, previewCosmicChord } from './ch-graph.js?v=0.1.11';
// Music Buddy Web 0.1 — browser-only MIDI, voice prompts, and chord journeys.
// This deliberately does not depend on d3SRT, a Python server, or an AI service.
const PC = {C:0,"C#":1,Db:1,D:2,"D#":3,Eb:3,E:4,F:5,"F#":6,Gb:6,G:7,"G#":8,Ab:8,A:9,"A#":10,Bb:10,B:11,Cb:11};
const FLATS = ["C","Db","D","Eb","E","F","Gb","G","Ab","A","Bb","B"];
const SHARPS = ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"];
const KEYS = ["C","Db","D","Eb","E","F","Gb","G","Ab","A","Bb","B"];
const PRIORITY = new Set(["C","F","Bb","Eb","G","A","E"]);
const SHARP_KEYS = new Set(["D","E","G","A","B"]);
const QUALITY = {"": [0,4,7],m:[0,3,7],"7":[0,4,7,10],maj7:[0,4,7,11],m7:[0,3,7,10],m7b5:[0,3,6,10],dim7:[0,3,6,9]};
const SHOWN = {m:"-",maj7:"M7",m7:"-7",m7b5:"-7♭5",dim7:"°7"};
const JOURNEYS = {
  home:{base:"Db",title:"Home · Extended turnaround",
    chords:"Dbmaj7 Bbm7 Eb7 Ab7 Dbmaj7 F7 Bbm7 Eb7 Ab7 Dbmaj7 Gbmaj7 Gbm7 Dbmaj7 Bb7 Eb7 Ab7 Dbmaj7",
    phrases:[[4,"Opening turnaround","I–vi–II7–V7. The secondary dominant leads to V."],[4,"Secondary dominants","F7 points toward B♭ minor; another dominant chain follows."],[2,"Return home","V7 resolves to the home tonic."],[3,"Borrowed minor iv","IV major changes to minor iv before returning home."],[4,"Dominant chain","B♭7–E♭7–A♭7–D♭M7: descending-fifths motion."]]},
  standards:{base:"Bb",title:"Standards · Circle changes",
    chords:"Bbmaj7 Gm7 Cm7 F7 Bbmaj7 D7 Gm7 C7 Fm7 Bb7 Ebmaj7 Ebm7 Dm7 G7 Cm7 F7 Bbmaj7",
    phrases:[[4,"Standard turnaround","I–vi–ii–V in the selected key."],[4,"Secondary dominants","D7 points toward G minor; C7 continues the dominant motion."],[3,"Temporary IV tonic","ii–V–I in E♭, the IV key of B♭."],[3,"Borrowed minor iv","E♭ major becomes minor; then Dm7–G7."],[3,"Back home","ii–V–I resolves to the tonic."]]},
  minor:{base:"F",title:"Minor · Jazz minor cadence",
    chords:"Fm7 Bbm7 Eb7 Abmaj7 Dbmaj7 Gm7b5 C7 Fm7 F7 Bbm7 Eb7 Abmaj7 Dbmaj7 Gm7b5 C7 Fm7",
    phrases:[[4,"Relative major","Move from F minor toward its relative major, A♭."],[4,"Minor cadence","Half-diminished iiø7–V7–i in F minor."],[4,"Secondary dominant","F7 points to B♭ minor, then returns toward A♭."],[4,"Minor cadence repeated","Listen for the leading tone resolving into F minor."]]},
  blues:{base:"C",title:"Blues · Dominant seventh",
    chords:"C7 F7 C7 C7 F7 F7 C7 A7 Dm7 G7 C7 G7 C7 F7 C7 A7 Dm7 G7 C7",
    phrases:[[4,"Opening blues","I7–IV7–I7–I7."],[4,"IV and VI7","VI7 is the secondary dominant of ii."],[4,"Turnaround","ii–V–I7–V7 in a blues setting."],[4,"Condensed return","Revisit I7 and IV7; lead to ii."],[3,"Finish","ii–V–I7 closes the blues."]]},
  chromatic:{base:"C",title:"Chromatic · Changing tonal centers",
    chords:"Dm7 G7 Cmaj7 Cm7 F7 Bbmaj7 Bbm7 Eb7 Abmaj7 Abm7 Db7 Gbmaj7 Gm7b5 C7 Fm7 Bb7 Ebmaj7",
    phrases:[[3,"C major","ii–V–I in C."],[3,"B♭ major","The previous major tonic becomes a minor ii."],[3,"A♭ major","Repeat the major-to-minor pivot."],[3,"G♭ major","Another descending ii–V–I."],[3,"F minor","Minor iiø–V–i."],[2,"E♭ major","Final V–I resolution."]]},
  tritone:{base:"C",title:"Tritone · Original and substitute",
    chords:"Dm7 G7 Cmaj7 Dm7 Db7 Cmaj7 Gm7 C7 Fmaj7 Gm7 Gb7 Fmaj7 Cm7 F7 Bbmaj7 Cm7 B7 Bbmaj7",
    phrases:[[3,"C · ordinary ii–V–I","Hear G7 resolve to C major."],[3,"C · tritone substitute","D♭7 replaces G7, sharing the same tritone."],[3,"F · ordinary ii–V–I","Hear C7 resolve to F major."],[3,"F · tritone substitute","G♭7 replaces C7; root falls a semitone."],[3,"B♭ · ordinary ii–V–I","Hear F7 resolve to B♭ major."],[3,"B♭ · tritone substitute","B7 replaces F7; root falls a semitone."]]}
};
const STORAGE_KEY="asymptopia.musicbuddy.web.v1";
const $ = id => document.getElementById(id);
const state = {journey:"standards",key:"Bb",index:0,pass:1,running:false,loop:true,notation:"both",octaves:false,descriptions:false,arrows:true,hoverIndex:null,
 midi:null,input:null,held:new Set(),lastVoicing:null,lastAttack:0,pending:null,audio:null,voices:[]};
// Only musical/UI preferences and the current exercise position persist.
// Live MIDI notes, audio handles and running state must never be restored.
function restoreSession(){
  try{
    const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||"null");
    if(!saved||typeof saved!=="object")return;
    if(Object.hasOwn(JOURNEYS,saved.journey))state.journey=saved.journey;
    if(KEYS.includes(saved.key))state.key=saved.key;
    for(const name of ["loop","octaves","descriptions","arrows"])
      if(typeof saved[name]==="boolean")state[name]=saved[name];
    if(["both","names","numbers"].includes(saved.notation))state.notation=saved.notation;
    const length=JOURNEYS[state.journey].chords.split(" ").length;
    if(Number.isInteger(saved.index)&&saved.index>=0&&saved.index<length)state.index=saved.index;
    if(Number.isInteger(saved.pass)&&saved.pass>=1)state.pass=saved.pass;
    if(typeof saved.voice==="string")state.savedVoice=saved.voice;
    if(typeof saved.midiId==="string")state.savedMidiId=saved.midiId;
  }catch(err){console.warn("Music Buddy: saved state unavailable",err);}
}
function saveSession(){
  try{
    localStorage.setItem(STORAGE_KEY,JSON.stringify({
      journey:state.journey,key:state.key,index:state.index,pass:state.pass,
      loop:state.loop,notation:state.notation,octaves:state.octaves,
      descriptions:state.descriptions,arrows:state.arrows,
      voice:$("voice")?.value||state.savedVoice||"",
      midiId:state.input?.id||state.savedMidiId||""
    }));
  }catch(err){console.warn("Music Buddy: unable to save state",err);}
}
const split = chord => {
  const match=/^([A-G](?:#|b)?)(maj7|m7b5|dim7|m7|m|7)?$/.exec(chord);
  if(!match) throw new Error("Unsupported chord: "+chord);
  return {root:match[1],quality:match[2]||""};
};
const transpose = chord => {
  const {root,quality}=split(chord), j=JOURNEYS[state.journey];
  const scale=SHARP_KEYS.has(state.key)?SHARPS:FLATS;
  return scale[(PC[root]+PC[state.key]-PC[j.base]+24)%12]+quality;
};
const sequence = () => JOURNEYS[state.journey].chords.split(" ").map(transpose);

const ROOTS=["C","Db","D","Eb","E","F","Gb","G","Ab","A","Bb","B"];
// Graph context is per phrase, independent of the exercise's global
// transposition key. These offsets follow the original journey definitions.
const CH_PHRASES={
  home:[["major",0]],standards:[["major",0]],minor:[["minor",0]],blues:[["blues",0]],
  chromatic:[["major",0],["major",10],["major",8],["major",6],["minor",5],["major",3]],
  tritone:[["major",0],["major",0],["major",5],["major",5],["major",10],["major",10]]
};
function graphContext(step=state.index){
  const journey=JOURNEYS[state.journey], phrases=CH_PHRASES[state.journey];
  let start=0;
  for(let p=0;p<journey.phrases.length;p++){
    const end=start+journey.phrases[p][0];
    if(step<end){
      const [mode,offset]=(phrases.length===1?phrases[0]:phrases[p]);
      const key=ROOTS[(PC[state.key]+offset)%12];
      return {mode,key,start:phrases.length===1?0:start,
        end:phrases.length===1?sequence().length:end,phrase:p};
    }
    start=end;
  }
  throw Error("Journey step outside phrase boundaries");
}

const displayChord = chord => {const {root,quality}=split(chord);return root.replace("b","♭").replace("#","♯")+(SHOWN[quality]??quality);};
const pitches = chord => {const {root,quality}=split(chord);return QUALITY[quality].map(x=>(PC[root]+x)%12).sort((a,b)=>a-b);};
const sameSet = (a,b) => a.length===b.length && a.every((n,i)=>n===b[i]);
const heldPitches = () => [...new Set([...state.held].map(n=>n%12))].sort((a,b)=>a-b);
const noteName = n => (SHARP_KEYS.has(state.key)?SHARPS:FLATS)[n%12].replace("b","♭").replace("#","♯");
const names = values => "["+values.map(n=>noteName(n)+(state.octaves?String(Math.floor(n/12)-1):"")).join(" ")+"]";
const playedNoteSlots=5;
function showPlayedNotes(notes) {
  const host=$("played-notes");
  const fragment=document.createDocumentFragment();
  fragment.append(document.createTextNode("["));
  for(let i=0;i<playedNoteSlots;i++){
    const slot=document.createElement("span");
    slot.className="played-note-slot";
    slot.textContent=i<notes.length
      ?noteName(notes[i])+(state.octaves?String(Math.floor(notes[i]/12)-1):"")
      :"";
    fragment.append(slot);
  }
  fragment.append(document.createTextNode("]"));
  host.replaceChildren(fragment);
  const excess=notes.length-playedNoteSlots;
  host.title=excess>0?names(notes):"";
  host.setAttribute("aria-label",names(notes));
}

function bestVoicing(chord, prev) {
  const pcs=pitches(chord), count=pcs.length;
  // Fit a close-position voicing in different inversions near the previous hand.
  const center=prev?.length ? prev.reduce((a,b)=>a+b,0)/prev.length : 60;
  let winner=[],score=Infinity;
  for (let bass=43;bass<=76;bass++) {
    if (!pcs.includes(bass%12)) continue;
    const candidate=[bass];let n=bass;
    for(let i=1;i<count;i++){
      do {n++} while(!pcs.includes(n%12)||candidate.some(x=>x%12===n%12));
      candidate.push(n);
    }
    const movement=prev?.length===count ? candidate.reduce((sum,n,i)=>sum+Math.abs(n-prev[i]),0) : Math.abs(candidate.reduce((a,b)=>a+b,0)/count-center)*count;
    const cost=movement+(candidate.at(-1)-candidate[0])*.15;
    if(cost<score){score=cost;winner=candidate;}
  }
  return winner;
}
function recognizeChord(notes) {
  const pcs=[...new Set(notes.map(n=>n%12))].sort((a,b)=>a-b);
  if(pcs.length<3)return null;
  const choices=[];
  for(let root=0;root<12;root++) for(const [quality,intervals] of Object.entries(QUALITY)){
    const candidate=intervals.map(n=>(root+n)%12).sort((a,b)=>a-b);
    if(sameSet(pcs,candidate)) choices.push({root,quality});
  }
  if(!choices.length)return null;
  const expected=sequence()[state.index],{root:targetRoot,quality:targetQuality}=split(expected);
  choices.sort((a,b)=>Number(b.root===PC[targetRoot]&&b.quality===targetQuality)-Number(a.root===PC[targetRoot]&&a.quality===targetQuality));
  const choice=choices[0],root=(SHARP_KEYS.has(state.key)?SHARPS:FLATS)[choice.root];
  return root+choice.quality;
}
function identify(notes) {
  const chord=recognizeChord(notes);
  return chord?displayChord(chord):"?";
}
function displayNumeral(roman) {
  return roman.replace(/maj7/g,"M7").replace(/(?<![A-Za-z])([iv]+)7/g,"$1-7");
}
function numeralRows() {
  const j=state.journey;
  const originals={
    home:"IM7 vi-7 II7 V7 IM7 V7/vi vi-7 II7 V7 IM7 IVM7 iv-7 IM7 V7/ii II7 V7 IM7",
    standards:"IM7 vi-7 ii-7 V7 IM7 V7/vi vi-7 V7/ii ii-7/IV V7/IV IVM7 iv-7 iii-7 V7/ii ii-7 V7 IM7",
    minor:"i-7 iv-7 V7/III IIIM7 VIM7 iiø7 V7 i-7 V7/iv iv-7 V7/III IIIM7 VIM7 iiø7 V7 i-7",
    blues:"I7 IV7 I7 I7 IV7 IV7 I7 V7/ii ii-7 V7 I7 V7 I7 IV7 I7 V7/ii ii-7 V7 I7",
    chromatic:"ii-7 V7 IM7 ii-7/♭VII V7/♭VII ♭VIIM7 ii-7/♭VI V7/♭VI ♭VIM7 ii-7/♭V V7/♭V ♭VM7 iiø7/iv V7/iv iv-7 V7/♭III ♭IIIM7",
    tritone:"ii-7 V7 IM7 ii-7 ♭II7 IM7 ii-7/IV V7/IV IVM7 ii-7/IV subV7/IV IVM7 ii-7/♭VII V7/♭VII ♭VIIM7 ii-7/♭VII subV7/♭VII ♭VIIM7"
  };
  return originals[j].split(" ");
}
function render() {
  const j=JOURNEYS[state.journey], chords=sequence(),nums=numeralRows();
  const host=$("phrases");host.replaceChildren();
  let start=0;
  for(const [count,label,description] of j.phrases){
    const box=document.createElement("div");box.className="phrase"+(state.index>=start&&state.index<start+count?" current":"");
    const left=document.createElement("div"),heading=document.createElement("div");
    heading.className="phrase-label";
    // Chromatic phrase names denote temporary tonal centers, not fixed keys.
    // Use the same transposed context as the CH graph for this phrase.
    if(state.journey==="chromatic"){
      const context=graphContext(start);
      heading.textContent=context.key.replace("b","♭")+" "+context.mode;
    }else heading.textContent=label;
    left.append(heading);
    const cells=document.createElement("div");cells.className="chords";
    for(let i=start;i<start+count;i++){
      const cell=document.createElement("div");cell.className="chord"+(i===state.index?" active":"");
      if(state.notation!=="numbers"){const c=document.createElement("span");c.textContent=displayChord(chords[i]);cell.append(c);}
      if(state.notation!=="names"){const n=document.createElement("span");n.className="roman";n.textContent=nums[i];cell.append(n);}
      // Hover is only a temporary CH preview; it never changes the exercise step.
      cell.dataset.step=String(i);
      cell.tabIndex=0;
      cell.setAttribute("aria-label",displayChord(chords[i])+" — preview on Cosmic Harmony");
      cell.addEventListener("mouseenter",()=>setPreview(i,chords[i]));
      cell.addEventListener("mouseleave",()=>clearPreview(i));
      cell.addEventListener("focus",()=>setPreview(i,chords[i]));
      cell.addEventListener("blur",()=>clearPreview(i));
      cells.append(cell);
    }
    const info=document.createElement("div");info.className="explanation";info.textContent=description;info.hidden=!state.descriptions;left.append(info,cells);box.append(left);host.append(box);
    start+=count;
  }
  const expected=chords[state.index],guess=[...state.held].sort((a,b)=>a-b);
  $("expected-name").textContent=displayChord(expected);
  $("expected-notes").textContent=names(bestVoicing(expected,state.lastVoicing));
  $("played-name").textContent=guess.length?identify(guess):"";
  showPlayedNotes(guess);
  renderGraph(chords,guess);
  const startButton=$("start");
  const action=state.running?"Pause":"Start / Hear chord";
  startButton.title=action;
  startButton.setAttribute("aria-label",action);
  startButton.querySelector(".play-icon").toggleAttribute("hidden",state.running);
  startButton.querySelector(".pause-icon").toggleAttribute("hidden",!state.running);
  const loopButton=$("loop");
  loopButton.classList.toggle("secondary",!state.loop);
  loopButton.setAttribute("aria-pressed",String(state.loop));
  loopButton.setAttribute("aria-label",state.loop?"Loop on":"Loop off");
  loopButton.title=state.loop?"Loop on":"Loop off";
  for(const [id,enabled,label] of [
    ["ch-arrows",state.arrows,"Arrows"],
    ["octaves",state.octaves,"Octaves"],
    ["descriptions",state.descriptions,"Descriptions"]
  ]){
    const button=$(id);
    button.classList.toggle("secondary",!enabled);
    button.setAttribute("aria-pressed",String(enabled));
    button.setAttribute("aria-label",label+(enabled?" on":" off"));
    button.title=label+(enabled?" on":" off");
  }
  updateKeyTrigger();
  saveSession();
}
// A journey can change tonal centers. Preview the hovered phrase using
// its own CH grammar, without changing the active exercise or MIDI state.
function renderGraph(chords=sequence(),guess=[...state.held].sort((a,b)=>a-b)){
  const step=state.hoverIndex===null?state.index:state.hoverIndex;
  const context=graphContext(step);
  const previewingOtherPhrase=state.hoverIndex!==null &&
    graphContext(state.index).start!==context.start;
  $("ch-context").textContent=(previewingOtherPhrase?"Preview · ":"")+
    context.mode[0].toUpperCase()+context.mode.slice(1)+" · "+context.key;
  renderCosmic({container:$("ch-graph"),status:$("ch-map-status"),key:context.key,
    mode:context.mode,target:chords[state.index],played:recognizeChord(guess),
    sequence:chords.slice(context.start,context.end),
    index:step-context.start,showArrows:state.arrows,notation:state.notation,
    preview:state.hoverIndex===null?null:chords[state.hoverIndex]});
}
function setPreview(index,chord){
  state.hoverIndex=index;
  const current=graphContext(state.index),hovered=graphContext(index);
  if(current.start!==hovered.start)renderGraph();
  else previewCosmicChord($("ch-graph"),current.key,chord,current.mode);
}
function clearPreview(index){
  if(state.hoverIndex!==index)return;
  const wasOtherPhrase=graphContext(state.index).start!==graphContext(index).start;
  state.hoverIndex=null;
  if(wasOtherPhrase)renderGraph();
  else{
    const context=graphContext();
    previewCosmicChord($("ch-graph"),context.key,null,context.mode);
  }
}
function speak(chord) {
  if(!("speechSynthesis" in window)){setStatus("Speech synthesis unavailable; visual prompts still work.");return;}
  const {root,quality}=split(chord);
  // Pause after the standalone pitch letter A to discourage reading it as an article.
  // Do not speak an explanatory prefix such as "the letter".
  const letter=root[0]==="A"?"A,":root[0];
  const accidental=root.slice(1)==="b"?" flat":root.slice(1)==="#"?" sharp":"";
  const qualitySpeech={"":" major",m:" minor","7":" seven",maj7:" major seven",m7:" minor seven",m7b5:" half diminished seven",dim7:" diminished seven"}[quality];
  const utterance=new SpeechSynthesisUtterance(letter+accidental+qualitySpeech);
  const selected=state.voices.find(v=>v.voiceURI===$("voice").value);
  if(selected)utterance.voice=selected;
  utterance.rate=.92;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}
function beep() {
  try {
    state.audio??=new (window.AudioContext||window.webkitAudioContext)();
    if(state.audio.state==="suspended")state.audio.resume();
    const t=state.audio.currentTime;
    for(const [freq,offset] of [[660,0],[880,.105]]) {
      const osc=state.audio.createOscillator(),gain=state.audio.createGain();
      osc.type="sine";osc.frequency.value=freq;gain.gain.setValueAtTime(.0001,t+offset);
      gain.gain.exponentialRampToValueAtTime(.055,t+offset+.012);
      gain.gain.exponentialRampToValueAtTime(.0001,t+offset+.095);
      osc.connect(gain).connect(state.audio.destination);osc.start(t+offset);osc.stop(t+offset+.1);
    }
  }catch { /* audible success feedback is optional */ }
}
function setStatus(message){$("feedback-status").textContent=message;}
function announce(){if(state.running)speak(sequence()[state.index]);}
function accepted() {
  state.lastVoicing=[...state.held].sort((a,b)=>a-b);
  clearTimeout(state.pending);state.pending=null;
  beep();
  state.index++;
  if(state.index>=sequence().length){
    if(!state.loop){state.index=sequence().length-1;state.running=false;setStatus("Journey complete.");render();return;}
    state.index=0;state.pass++;
  }
  setStatus("Correct. Next chord.");
  render();announce();
}
function evaluate() {
  if(!state.running)return;
  const expected=pitches(sequence()[state.index]),actual=heldPitches();
  if(sameSet(actual,expected))accepted();
  else {setStatus(actual.length?"Keep trying · your notes are shown below.":"Play the announced chord.");render();}
}
function midiMessage(e) {
  const [status,note,velocity=0]=e.data,cmd=status&0xf0;
  if(cmd===0x90&&velocity>0){state.held.add(note);clearTimeout(state.pending);state.pending=setTimeout(evaluate,115);}
  else if(cmd===0x80||(cmd===0x90&&velocity===0)){state.held.delete(note);clearTimeout(state.pending);state.pending=setTimeout(evaluate,115);}
  if(cmd===0x90||cmd===0x80)render();
}
async function scanMidi(){
  if(!navigator.requestMIDIAccess){$("midi-status").textContent="Web MIDI unavailable. Use current Chrome or Edge with HTTPS.";return;}
  try{
    state.midi??=await navigator.requestMIDIAccess();
    state.midi.onstatechange=()=>populateMidi();
    populateMidi();
  }catch(err){$("midi-status").textContent="MIDI access not granted: "+err.message;}
}
function populateMidi(){
  const old=state.input?.id,select=$("midi");
  select.replaceChildren(new Option("Choose keyboard…",""));
  for(const input of state.midi.inputs.values())select.add(new Option(input.name||input.id,input.id));
  const available=[...state.midi.inputs.values()];
  if(!old&&available.some(i=>i.id===state.savedMidiId)){select.value=state.savedMidiId;connectMidi(state.savedMidiId);}
  else if(available.some(i=>i.id===old)){select.value=old;connectMidi(old);}
  else if(available.length===1){select.value=available[0].id;connectMidi(available[0].id);}
  else {$("midi-status").textContent=available.length?available.length+" MIDI devices available. Choose one.":"No MIDI inputs found. Connect a keyboard and rescan.";state.input=null;}
}
function connectMidi(id){
  if(state.input)state.input.onmidimessage=null;
  state.input=id?state.midi?.inputs.get(id):null;state.held.clear();render();
  if(state.input){state.savedMidiId=state.input.id;saveSession();state.input.onmidimessage=midiMessage;$("midi-status").textContent="Connected: "+state.input.name;}
  else $("midi-status").textContent="Select a MIDI input.";
}
function reset(){state.hoverIndex=null;state.index=0;state.pass=1;state.lastVoicing=null;state.held.clear();clearTimeout(state.pending);render();announce();}
function changeJourney(){state.journey=$("journey").value;state.key=JOURNEYS[state.journey].base;$("key").value=state.key;reset();}
function updateKeyTrigger(){
  const trigger=$("key-trigger");
  if(!trigger)return;
  trigger.textContent=state.key.replace("b","♭").replace("#","♯");
  for(const option of $("key-menu").querySelectorAll(".key-option"))
    option.setAttribute("aria-selected",String(option.dataset.key===state.key));
}
function closeKeyMenu(refocus=false){
  $("key-menu").hidden=true;
  $("key-trigger").setAttribute("aria-expanded","false");
  if(refocus)$("key-trigger").focus();
}
function selectKey(key){
  state.key=key;
  $("key").value=key;
  closeKeyMenu(true);
  reset();
}
function initKeyMenu(){
  const menu=$("key-menu"),trigger=$("key-trigger");
  KEYS.forEach(k=>{
    const b=document.createElement("button");
    b.type="button";b.role="option";b.className="key-option"+(PRIORITY.has(k)?" priority":"");
    b.dataset.key=k;b.textContent=k.replace("b","♭").replace("#","♯");
    b.onclick=()=>selectKey(k);
    menu.append(b);
  });
  trigger.onclick=()=>{
    const opening=menu.hidden;
    menu.hidden=!opening;
    trigger.setAttribute("aria-expanded",String(opening));
    if(opening){
      const selected=menu.querySelector('[aria-selected="true"]');
      (selected||menu.querySelector(".key-option"))?.focus();
    }
  };
  menu.addEventListener("keydown",e=>{
    const options=[...menu.querySelectorAll(".key-option")];
    const i=options.indexOf(document.activeElement);
    if(e.key==="Escape"){e.preventDefault();closeKeyMenu(true);}
    else if(["ArrowDown","ArrowUp","Home","End"].includes(e.key)){
      e.preventDefault();
      const next=e.key==="Home"?0:e.key==="End"?options.length-1:
        (i+(e.key==="ArrowDown"?1:-1)+options.length)%options.length;
      options[next]?.focus();
    }
  });
  document.addEventListener("pointerdown",e=>{
    if(!menu.hidden&&!e.target.closest(".key-picker"))closeKeyMenu();
  });
  updateKeyTrigger();
}
function voices(){
  if(!("speechSynthesis" in window))return;
  state.voices=window.speechSynthesis.getVoices();
  const chosen=$("voice").value;$("voice").replaceChildren(new Option("System default",""));
  state.voices.forEach(v=>$("voice").add(new Option(v.name+" ("+v.lang+")",v.voiceURI)));
  const preferred=chosen||state.savedVoice;
  if(state.voices.some(v=>v.voiceURI===preferred))$("voice").value=preferred;
}
function init(){
  restoreSession();
  Object.entries(JOURNEYS).forEach(([id,j])=>$("journey").add(new Option(j.title,id)));
  KEYS.forEach(k=>$("key").add(new Option(k.replace("b","♭"),k)));
  $("journey").value=state.journey;$("key").value=state.key;
  $("notation").value=state.notation;
  initKeyMenu();
  $("journey").onchange=changeJourney;
  $("key").onchange=()=>{state.key=$("key").value;reset();};
  $("notation").onchange=()=>{state.notation=$("notation").value;render();};
  $("voice").onchange=()=>{state.savedVoice=$("voice").value;saveSession();};
  $("octaves").onclick=()=>{state.octaves=!state.octaves;render();};
  $("descriptions").onclick=()=>{state.descriptions=!state.descriptions;render();};
  $("ch-arrows").onclick=()=>{state.arrows=!state.arrows;render();};
  $("loop").onclick=()=>{state.loop=!state.loop;render();};
  $("scan").onclick=scanMidi;
  $("midi").onchange=()=>connectMidi($("midi").value);
  $("start").onclick=()=>{state.running=!state.running;if(state.running){state.audio??=window.AudioContext?new AudioContext():null;setStatus("Listening. Play the announced chord.");announce();}else{window.speechSynthesis?.cancel();setStatus("Paused.");}render();};
  $("repeat").onclick=()=>speak(sequence()[state.index]);
  $("restart").onclick=reset;
  document.addEventListener("keydown",e=>{if(e.code==="Space"&&!["SELECT","BUTTON","INPUT"].includes(document.activeElement?.tagName)){e.preventDefault();speak(sequence()[state.index]);}});
  voices();if("speechSynthesis" in window)window.speechSynthesis.onvoiceschanged=voices;
  render();
  // User gesture on Connect is required by Web MIDI permission policies.
}
init();
