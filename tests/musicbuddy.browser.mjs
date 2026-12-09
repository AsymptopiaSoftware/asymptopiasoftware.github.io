import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { chromium } from 'playwright';

test('Music Buddy reference layout and shared key selection work in a browser', async t => {
  const root = resolve('dist');
  const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css' };
  const server = createServer(async (req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const path = resolve(root, '.' + pathname, pathname.endsWith('/') ? 'index.html' : '');
    if (!path.startsWith(root + '/')) {res.writeHead(403).end();return;}
    try {res.setHeader('Content-Type', types[extname(path)] || 'application/octet-stream');res.end(await readFile(path));}
    catch {res.writeHead(404).end();}
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const browser = await chromium.launch({executablePath:process.env.BROWSER_PATH || undefined,args:['--no-sandbox']});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors=[];
  await page.addInitScript(() => {
    window.__fakeMidiInput = {id:'fake-midi',name:'Test MIDI',onmidimessage:null};
    Object.defineProperty(navigator,'requestMIDIAccess',{
      configurable:true,value:async()=>({
        inputs:new Map([['fake-midi',window.__fakeMidiInput]]),onstatechange:null
      })
    });
  });
  page.on('pageerror', e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/musicbuddy/');
  await page.waitForSelector('.chord');
  assert.equal(await page.locator('.app > p.help').count(),0);
  assert.equal(await page.getByRole('link',{name:/Open Help in a new tab/}).textContent(),'Help ↗');
  await page.locator('details.details summary').click();
  assert.match(await page.locator('details.details').textContent(),/You shows the MIDI notes currently held/);
  const alignment=await page.locator('.hero .play-panel').evaluate(panel=>({
    feedback:getComputedStyle(panel.querySelector('.feedback')).justifyContent,
    controls:getComputedStyle(panel.querySelector('.practice-actions')).justifyContent,
    font:parseFloat(getComputedStyle(panel.querySelector('.feedback')).fontSize)
  }));
  assert.equal(alignment.feedback,'center');
  assert.equal(alignment.controls,'center');
  assert.ok(alignment.font>=16);
  await page.locator('details.details summary').click();
  assert.equal(await page.locator('#loop').count(),1);
  assert.equal(await page.locator('.toolbar #loop').count(),0);
  assert.equal(await page.locator('.play-panel #loop').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#loop').getAttribute('title'),'Loop on');
  assert.equal(await page.locator('#loop').evaluate(el=>el.classList.contains('secondary')),false);
  await page.locator('#loop').click();
  assert.equal(await page.locator('#loop').getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('#loop').getAttribute('title'),'Loop off');
  assert.equal(await page.locator('#loop').evaluate(el=>el.classList.contains('secondary')),true);
  await page.locator('#loop').click();
  assert.equal(await page.locator('#loop').getAttribute('aria-pressed'),'true');
  for (const id of ['start','repeat','restart','loop','scan']) {
    assert.ok(await page.locator('#'+id+'[title][aria-label] svg').count()>0, id+' has an icon and tooltip');
  }
  assert.ok(await page.locator('#feedback-status').evaluate(el=>el.classList.contains('sr-only') && el.textContent.trim()===''));
  const [left,right]=await Promise.all([
    page.locator('.hero .play-panel').boundingBox(),
    page.locator('.hero .connection').boundingBox()
  ]);
  assert.ok(Math.abs(left.y-right.y)<2 && Math.abs(left.height-right.height)<2,
    'top panels should align symmetrically');
  assert.equal(await page.locator('#key-menu .key-option').count(),12);
  assert.equal(await page.locator('#key-menu .priority').count(),7);
  assert.equal(await page.locator('.explanation:visible').count(),0);
  for(const id of ['descriptions','octaves','ch-arrows']){
    assert.equal(await page.locator('#'+id+'[title][aria-label] svg').count(),1);
  }
  assert.equal(await page.locator('#descriptions').getAttribute('aria-pressed'),'false');
  await page.locator('#descriptions').click();
  assert.equal(await page.locator('#descriptions').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#descriptions').evaluate(el=>el.classList.contains('secondary')),false);
  assert.equal(await page.locator('.explanation:visible').count(),5);
  await page.locator('#descriptions').click();
  assert.equal(await page.locator('#descriptions').getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('.explanation:visible').count(),0);
  assert.equal(await page.locator('#octaves').getAttribute('aria-pressed'),'false');
  await page.locator('#octaves').click();
  assert.equal(await page.locator('#octaves').getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('#expected-notes').textContent(),/[0-9]/);
  await page.locator('#octaves').click();
  assert.equal(await page.locator('#octaves').getAttribute('aria-pressed'),'false');
  assert.doesNotMatch(await page.locator('#expected-notes').textContent(),/[0-9]/);
  await page.locator('#key-trigger').click();
  const selected = page.locator('#key-menu .key-option[data-key="C"]');
  assert.equal(await selected.evaluate(el=>getComputedStyle(el).fontWeight),'800');
  await selected.click();
  assert.equal(await page.locator('#key-trigger').textContent(),'C');
  assert.equal(await page.locator('#journey-title').count(),0);
  assert.equal(await page.locator('.journey-panel .journey-controls-head #journey').count(),1);
  assert.equal(await page.locator('.journey-panel .journey-controls-head #key-trigger').textContent(),'C');
  assert.equal(await page.locator('.app > .toolbar').count(),0);
  assert.equal(await page.locator('.journey-panel .progress').count(),0);
  assert.equal(await page.locator('.ch-pane').count(),1);
  assert.equal(await page.locator('#ch-graph svg').count(),1);
  assert.equal(await page.locator('#ch-arrows').getAttribute('aria-pressed'),'true');
  // The borrowed Ebm7 has no exact major-mode node, leaving two honest path gaps.
  assert.equal(await page.locator('.ch-journey-arrow').count(),14);
  await page.locator('#ch-arrows').click();
  assert.equal(await page.locator('#ch-arrows').getAttribute('aria-pressed'),'false');
  assert.equal(await page.locator('#ch-arrows').evaluate(el=>el.classList.contains('secondary')),true);
  assert.equal(await page.locator('.ch-journey-arrow').count(),0);
  assert.ok(await page.locator('.expected-ring').count()>0);
  await page.locator('#ch-arrows').click();
  assert.equal(await page.locator('#ch-arrows').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.ch-journey-arrow').count(),14);
  // Hover a non-target chord: transient preview is independent of the journey.
  await page.locator('.chord[data-step="2"]').hover();
  assert.ok(await page.locator('.ch-node.preview').count()>0);
  assert.equal(await page.locator('.chord.active[data-step="0"]').count(),1);
  assert.ok(await page.locator('.expected-ring').count()>0);
  await page.locator('.panel-head').hover();
  assert.equal(await page.locator('.ch-node.preview').count(),0);
  // Borrowed minor iv is not in the current major map; do not fake a match.
  await page.locator('.chord[data-step="11"]').hover();
  assert.equal(await page.locator('.ch-node.preview').count(),0);
  await page.locator('.panel-head').hover();
  assert.ok(await page.locator('.expected-ring').count()>0, 'C major tonic should have a mapped target');
  assert.equal(await page.locator('.played-ring').count(),0);
  // Five notes occupy stable positions before and after keyboard input.
  assert.equal(await page.locator('#played-notes .played-note-slot').count(),5);
  const emptyPlayedWidth=await page.locator('#played-notes').evaluate(el=>el.getBoundingClientRect().width);
  assert.equal(await page.locator('#played-name').textContent(),'');
  const slotLayout=await page.locator('#played-notes .played-note-slot').first().evaluate(el=>({
    width:el.getBoundingClientRect().width,padding:getComputedStyle(el).padding,
    textAlign:getComputedStyle(el).textAlign
  }));
  assert.equal(slotLayout.padding,'0px');
  assert.equal(slotLayout.textAlign,'left');
  await page.locator('#scan').click();
  await page.waitForFunction(() => document.querySelector('#midi-status').textContent.includes('Test MIDI'));
  await page.locator('#start').click();
  assert.equal(await page.locator('#start').getAttribute('aria-label'),'Pause');
  assert.equal(await page.locator('#start .pause-icon:visible').count(),1);
  assert.equal(await page.locator('#start .play-icon:visible').count(),0);
  // Dm7 is a mapped C-major planet, but the journey currently expects CM7.
  await page.evaluate(() => {
    for(const note of [62,65,69,72])
      window.__fakeMidiInput.onmidimessage({data:[0x90,note,100]});
  });
  await page.waitForFunction(() => document.querySelectorAll('.played-ring').length>0);
  const filledPlayed=await page.locator('#played-notes').evaluate(el=>({
    width:el.getBoundingClientRect().width,
    notes:[...el.querySelectorAll('.played-note-slot')].map(span=>span.textContent)
  }));
  assert.ok(Math.abs(filledPlayed.width-emptyPlayedWidth)<1,
    'five-slot MIDI note display must not change width while playing');
  assert.deepEqual(filledPlayed.notes.slice(0,4),['D','F','A','C']);
  assert.equal(filledPlayed.notes[4],'');

  assert.match(await page.locator('#played-name').textContent(),/D-7/);
  assert.match(await page.locator('#expected-name').textContent(),/CM7/);
  assert.equal(await page.locator('.chord.active[data-step="0"]').count(),1);
  assert.ok(await page.locator('.expected-ring').count()>0, 'target highlight must persist independently');
  // Release the non-target chord; recognize CM7 and advance.
  await page.evaluate(() => {
    for(const note of [62,65,69,72])
      window.__fakeMidiInput.onmidimessage({data:[0x80,note,0]});
    for(const note of [60,64,67,71])
      window.__fakeMidiInput.onmidimessage({data:[0x90,note,100]});
  });
  await page.waitForFunction(() => document.querySelector('.chord.active')?.dataset.step === '1');
  // Other journeys must display their own graph, not an empty CH placeholder.
  await page.selectOption('#journey','minor');
  await page.waitForFunction(()=>document.querySelector('#ch-context').textContent.includes('Minor · F'));
  assert.equal(await page.locator('#ch-graph svg').count(),1);
  assert.equal(await page.locator('.ch-node').count(),22);
  assert.match(await page.locator('#ch-map-status').textContent(),/Target: mapped/);
  await page.selectOption('#journey','blues');
  await page.waitForFunction(()=>document.querySelector('#ch-context').textContent.includes('Blues · C'));
  assert.equal(await page.locator('.ch-node').count(),20);
  assert.ok(await page.locator('.expected-ring').count()>0);
  // Four stacked minor thirds: played D°7 has the same pitch classes as
  // the A♭°7 moon, despite the MIDI recognizer choosing the D spelling.
  await page.evaluate(()=>{
    for(const note of [62,65,68,71])
      window.__fakeMidiInput.onmidimessage({data:[0x90,note,100]});
  });
  await page.waitForFunction(()=>
    document.querySelector('.ch-node[data-node-id="VI:vii"] .played-ring'));
  assert.match(await page.locator('#played-name').textContent(),/D°7/);
  await page.evaluate(()=>{
    for(const note of [62,65,68,71])
      window.__fakeMidiInput.onmidimessage({data:[0x80,note,0]});
  });
  await page.selectOption('#journey','home');
  await page.waitForFunction(()=>document.querySelector('#ch-context').textContent.includes('Major · Db'));
  assert.equal(await page.locator('.ch-node').count(),25);
  await page.selectOption('#journey','chromatic');
  await page.waitForFunction(()=>document.querySelector('#ch-context').textContent.includes('Major · C'));
  assert.equal(await page.locator('.ch-journey-arrow').count(),2);
  // Chromatic headings track temporary tonal centers when the global key moves.
  await page.locator('#key-trigger').click();
  await page.locator('#key-menu .key-option[data-key="G"]').click();
  assert.deepEqual(await page.locator('.phrase-label').allTextContents(),
    ['G major','F major','E♭ major','D♭ major','C minor','B♭ major']);
  assert.match(await page.locator('#ch-context').textContent(),/Major · G/);
  // Cross-phrase hover previews the actual minor tonic, without advancing.
  await page.locator('.chord[data-step="12"]').hover();
  await page.waitForFunction(()=>document.querySelector('#ch-context').textContent.includes('Minor · C'));
  assert.match(await page.locator('#ch-context').textContent(),/Preview · Minor · C/);
  assert.equal(await page.locator('.ch-node[data-node-id="ii"] .node-chord').textContent(),'D-7♭5');
  assert.ok(await page.locator('.ch-node[data-node-id="ii"].preview').count()>0);
  assert.equal(await page.locator('.ch-node[data-node-id="sun"] .node-chord').textContent(),'C-7');
  assert.equal(await page.locator('.chord.active[data-step="0"]').count(),1);
  await page.locator('.panel-head').hover();
  await page.waitForFunction(()=>document.querySelector('#ch-context').textContent.includes('Major · G'));
  assert.equal(await page.locator('.ch-node[data-node-id="ii"] .node-chord').textContent(),'A-7');
  await page.selectOption('#journey','tritone');
  await page.waitForFunction(()=>document.querySelector('#ch-context').textContent.includes('Major · C'));
  assert.equal(await page.locator('.ch-journey-arrow').count(),2);
  // A full reload must retain the exercise configuration and render both sets of nodes.
  await page.locator('#key-trigger').click();
  await page.locator('#key-menu .key-option[data-key="G"]').click();
  await page.selectOption('#notation','numbers');
  await page.locator('#ch-arrows').click();
  await page.reload();
  await page.waitForSelector('.ch-node');
  assert.equal(await page.locator('#journey').inputValue(),'tritone');
  assert.equal(await page.locator('#key-trigger').textContent(),'G');
  assert.equal(await page.locator('#notation').inputValue(),'numbers');
  assert.equal((await page.locator('.ch-node.sun .node-chord').textContent()).trim(),'IM7');
  assert.equal(await page.locator('.ch-node.sun .node-numeral').count(),0);
  await page.selectOption('#notation','names');
  assert.match(await page.locator('.ch-node.sun .node-chord').textContent(),/M7/);
  assert.equal(await page.locator('.ch-node.sun .node-numeral').count(),0);
  await page.selectOption('#notation','both');
  assert.equal((await page.locator('.ch-node.sun .node-numeral').textContent()).trim(),'IM7');
  await page.selectOption('#notation','numbers');
  assert.equal(await page.locator('#ch-arrows').getAttribute('aria-pressed'),'false');
  assert.ok(await page.locator('.ch-node').count()>=20);
  assert.ok(await page.locator('.chord').count()>0);
  const visible=await page.evaluate(()=>{
    const graph=document.querySelector('#ch-graph svg').getBoundingClientRect();
    const chord=document.querySelector('.chord').getBoundingClientRect();
    return graph.width>100&&graph.height>100&&chord.width>20&&chord.height>20;
  });
  assert.ok(visible,'Cosmic Harmony and exercise nodes need visible geometry');
  const graphSizing=await page.evaluate(()=>{
    const ch=document.querySelector('#ch-graph svg');
    const panel=document.querySelector('.ch-pane').getBoundingClientRect();
    const exercise=document.querySelector('#phrases').getBoundingClientRect();
    const svg=ch.getBoundingClientRect();
    const [, , vw, vh]=ch.viewBox.baseVal ? [0,0,ch.viewBox.baseVal.width,ch.viewBox.baseVal.height] : [0,0,860,775];
    return {panelWidth:panel.width,exerciseWidth:exercise.width,
      width:svg.width,height:svg.height,ratio:svg.width/svg.height,expectedRatio:vw/vh};
  });
  assert.ok(graphSizing.panelWidth>graphSizing.exerciseWidth,'CH receives the larger workspace column');
  assert.ok(Math.abs(graphSizing.ratio-graphSizing.expectedRatio)<0.02,'CH preserves original viewBox proportions');
  assert.match(await page.locator('script[src*="music.js"]').getAttribute('src'),/music\.js\?v=0\.1\.11$/);
  assert.match(await page.locator('link[href*="style.css"]').getAttribute('href'),/style\.css\?v=0\.1\.11$/);
  assert.equal(await page.locator('.brand').textContent(),'Asymptopia Software');
  assert.match(await page.locator('.topbar .version').textContent(),/0\.1\.11/);
  assert.deepEqual(errors,[]);
});
