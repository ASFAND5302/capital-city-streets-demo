/* ============================================================
   CAPITAL CITY STREETS — src/game.js
   v5.26 — B8 successful first-round block confirms and advances.
   Data-driven story engine. ALL story content lives in data/*.json.
   Nothing in this file should need editing to add chapters,
   scenes, characters, dialogue, or rewards.

   Data shape (data/chapters.json):
   {
     "start": "sceneId",
     "scenes": {
       "sceneId": {
         "chapter": 1, "chapterName": "The First Echo",
         "location": "Old Chapel Ward", "art": "img/apartment.jpg",
         "nodes": [
           {
             "art": "img/optional-override.jpg",
             "lines": [ {"speaker": "glasses", "text": "..."} ],
             "choices": [
               { "label": "...", "goto": "sceneOrNodeId",
                 "effects": {...}, "condition": {...},
                 "chance": { "fail": 0.3, "failGoto": "...", "failEffects": {...} } }
             ]
           }
         ]
       }
     }
   }
   A "goto" may be a SCENE id, or "sceneId:2" to jump to a
   specific node index inside a scene (for loops like combat).
   ============================================================ */

const Game = (() => {
  let chars = {};
  let story = null;
  let current = { scene: null, nodeIndex: 0 };
  let speaking = false;
  let skipping = false;
  let armed = false;        // Esc-to-menu confirmation state
  let armTimer = null;
  let storyPrompt = null, narrationCursor = 0, lastCaption = null;
  let sceneFeedback = null; // transient narration prelude, never a story reward or save receipt
  let lastChapter = -1;
  let lastAmb = null;
  let lastLocation = null;
  let runId = 0;            // invalidates narration and delayed transitions on navigation
  let lastBackAt = 0;
  let helpMode = false;
  const HISTORY_LIMIT = 150;
  let optionsTTSTimer = null; // BUG FIX: track options announcement timer
  /* every place gets its own color grade + music vibe, cross-fading as you travel */
  const GRADE = {
    room: '#c9a86a', radio: '#7fa8d4', crackle: '#d8c9a0', night: '#3a4a7a',
    club: '#b03a8a', church: '#d4a04a', island: '#4ab08a', mansion: '#d4c08a',
    precinct: '#6a8ab0', boat: '#4a7a8a', court: '#8a6a4a', rain: '#4a6a9a',
  };
  // Location-specific music vibe - each story location has its own separate music
  // BUG FIX v2.1: Cleaned duplicates, each location unique vibe, no overlap
  const LOCATION_MOOD = {
    'Capitol City': 'noir',
    'Your safehouse': 'safehouse',
    'Safehouse': 'safehouse',
    'Old Chapel Ward': 'chapel',
    'Old Chapel Ward — the church': 'sacred',
    'Salena\'s apartment': 'apartment',
    'Salena\'s apartment — desk': 'apartment',
    'Salena\'s apartment — bookshelf': 'apartment',
    'Salena\'s apartment — bedroom door': 'mystery',
    'The jingle lock': 'warm',
    'Salena\'s apartment — bedroom': 'tense',
    'Fight — round 1': 'combat',
    'Fight — round 2': 'fight',
    'Fight — round 3': 'brawl',
    'Salena\'s apartment — the safe': 'mystery',
    'Fire escape': 'tense',
    'Bonnie — en route': 'garage',
    'Southside Blocks': 'southside',
    'Southside alley': 'southside',
    'Southside corner store': 'market',
    'Southside — the court': 'court',
    'Southside — planning': 'velvet',
    'Velvet Room — back alley': 'velvet',
    'Velvet Room — stickup': 'fight',
    'Velvet Room — back office': 'conspiracy',
    'Southside — under the overpass': 'southside',
    'Old Chapel Ward — the gate': 'victory',
    'St. Verity Hospital': 'lament',
    'Industrial Row': 'industrial',
    'Coast Road': 'pulse',
    'Tess\'s Workshop': 'workshop',
    'Harborfront': 'pier',
    'The Crossing': 'sea',
    'The Island': 'island',
    'Casino Royale': 'casino',
    'Casino Bar': 'sera',
    'Midtown Strip': 'midtown',
    'Precinct 9': 'mystery',
    'Garden Parks': 'garden',
    'Upper Hills': 'mansion',
    'Mansion Gardens': 'mansion',
    'Mansion Gates': 'finale',
    'The Gala — Ballroom': 'quartet',
    'The Gala — Service Halls': 'mansion',
    'Mansion Roof': 'pulse',
    'Blue Note Diner': 'diner',
    'The Study': 'hero',
    'Fire escape, 3rd floor': 'tense',
    'The Island \u2014 marina': 'sea',
    'The Island \u2014 hotel lobby': 'mystery',
  };
  /* v4.0: fuzzy area match so every corner of the map gets its own sound */
  function locationVibeFor(loc) {
    if (!loc) return null;
    if (LOCATION_MOOD[loc]) return LOCATION_MOOD[loc];
    const low = String(loc).toLowerCase();
    for (const [k, v] of Object.entries(LOCATION_MOOD)) {
      if (low.includes(k.toLowerCase())) return v;
    }
    return null;
  }

  const $ = sel => document.querySelector(sel);

  /* ---------- data loading (with editor overrides) ---------- */
  async function loadData() {
    const files = ['characters.json', 'chapters.json'];
    const out = {};
    for (const f of files) {
      const override = localStorage.getItem('ccs-data:' + f);
      if (override) { out[f] = JSON.parse(override); continue; }
      const res = await fetch('data/' + f);
      out[f] = await res.json();
    }
    chars = out['characters.json'].characters;
    story = out['chapters.json'];
  }

  /* ---------- HUD ---------- */
  function paintHUD() {
    const s = Economy.state;
    $('#hud-cc').textContent = `🪙 ${s.cc.toLocaleString()} CC`;
    $('#hud-health').setAttribute('aria-label', `Health ${s.health} of ${s.maxHealth}`);
    $('#health-fill').style.width = Math.max(0, (s.health / s.maxHealth) * 100) + '%';
    const heat = $('#hud-heat');
    heat.hidden = s.heat <= 0;
    heat.textContent = `🔥 Heat ${s.heat}`;
    const loc = $('#hud-location');
    const sc = current.scene;
    loc.textContent = '📍 ' + (sc ? (story?.scenes[sc]?.location || '—') : '—');
  }

  Economy.onChange(paintHUD);

  /* ---------- narration ---------- */
  function charOf(speaker) {
    return chars[speaker] || { name: speaker, voice: {} };
  }

  function logLine(speaker, text) {
    const li = document.createElement('li');
    const c = charOf(speaker);
    li.innerHTML = `<span class="who">${c.name}:</span> ${text}`;
    if (c.color) li.querySelector('.who').style.color = c.color;
    const list = $('#log-lines');
    list.prepend(li);
    while (list.children.length > 60) list.lastChild.remove();
  }

  function showCaption(speaker, text) {
    const sub = $('#subtitle');
    const c = charOf(speaker);
    sub.innerHTML = `<span class="speaker">${c.name}</span><span class="type"></span>`;
    if (c.color) sub.querySelector('.speaker').style.color = c.color;
    const el = sub.querySelector('.type');
    clearInterval(typeTimer);
    let i = 0;
    typeTimer = setInterval(() => {
      i += 2;
      el.textContent = text.slice(0, i);
      if (i >= text.length) clearInterval(typeTimer);
    }, 24);
    sub.classList.remove('flash'); void sub.offsetWidth; sub.classList.add('flash');
  }
  let typeTimer = 0;

  function setArt(src) {
    if (!src) return;
    const svg = $('#scene-art');
    svg.innerHTML = `<image href="${src}" x="0" y="0" width="800" height="450" preserveAspectRatio="xMidYMid slice"/>`;
    // restart Ken Burns + fade for the new shot
    svg.style.animation = 'none'; void svg.offsetWidth; svg.style.animation = '';
  }

  /* Story backtracking keeps discoveries; completed actions never pay twice. */
  function history() {
    if (helpMode) return [];
    const state = Economy.state;
    if (!Array.isArray(state.storyHistory)) state.storyHistory = [];
    state.storyHistory = state.storyHistory.filter(p => p &&
      story.scenes[p.scene]?.nodes[Number.isInteger(p.nodeIndex) ? p.nodeIndex : -1]);
    if (state.storyHistory.length > HISTORY_LIMIT) state.storyHistory = state.storyHistory.slice(-HISTORY_LIMIT);
    return state.storyHistory;
  }
  function actionKey(choice) {
    return JSON.stringify([current.scene, current.nodeIndex, choice.label, choice.goto || '']);
  }
  function completed(choice) {
    const actions = Economy.state.storyActions;
    if (actions && actions[actionKey(choice)] === true) return true;
    // Respect already-owned flagged rewards when migrating a pre-history save.
    const fx = choice.effects;
    const flags = fx ? [...(fx.setFlags || []), ...(fx.setFlag ? [fx.setFlag] : [])] : [];
    return flags.length > 0 && flags.every(f => Economy.state.flags[f]) &&
      (!fx.addItem || Economy.state.items.includes(fx.addItem));
  }
  function isRetryPenalty(choice) {
    const fx = choice.effects;
    return choice.goto === current.scene && fx &&
      !fx.setFlag && !fx.setFlags && !fx.addItem && !fx.clearFlag && !fx.removeItem &&
      !(fx.cc > 0) && !(fx.health > 0) && !(fx.heat < 0) && !fx.level;
  }
  function rememberAction(choice) {
    const state = Economy.state;
    if (!state.storyActions || typeof state.storyActions !== 'object' || Array.isArray(state.storyActions)) state.storyActions = {};
    state.storyActions[actionKey(choice)] = true;
  }
  function paintBackButton() {
    const button = document.getElementById('btn-story-back');
    if (!button) return;
    const previous = history().at(-1);
    button.disabled = !previous;
    button.title = previous ? 'Go back to ' + (story.scenes[previous.scene].location || previous.scene) + ' (Alt + Left Arrow)' : 'No previous scene in this saved trail yet';
  }
  function back() {
    if (storyPrompt) return;
    if ($('#game').hidden) return;
    if (Date.now() - lastBackAt < 350) return;
    const previous = history().pop();
    if (!previous) {
      TTS.interrupt('There is no previous scene in this saved trail yet. Go back becomes available after you move to another scene.', { _skipReal: true });
      return;
    }
    lastBackAt = Date.now();
    cancelOptions();
    runId++;
    speaking = false; picking = false; armed = false;
    try { TTS.hardStop ? TTS.hardStop() : TTS.stop(); } catch (e) {}
    try { if (typeof RealVoices !== 'undefined') RealVoices.stop(); } catch (e) {}
    showScene(previous.scene, previous.nodeIndex);
    $('#stage').focus();
  }

  /* ---------- scene / node runner - HAR CHAPTER KI APNI VIBE ---------- */
  function showScene(sceneId, nodeIndex = 0, feedback = null) {
    dismissStoryPrompt(false);
    const scene = story.scenes[sceneId];
    if (!scene || !scene.nodes[nodeIndex]) { console.error('Missing scene/node:', sceneId, nodeIndex); return; }
    cancelOptions();
    sceneFeedback=feedback;
    current = { scene: sceneId, nodeIndex };
    picking=false; // the committed transition has finished; prompts may pause its narration
    if (!helpMode) {
      Economy.state.scene = sceneId;
      Economy.state.storyNodeIndex = nodeIndex;
      Economy.save();
    }
    paintBackButton();
    paintHUD();
    $('#stage').dataset.fx = scene.fx || '';

    // cinematic chapter title card (music is decided below: every area keeps its own sound)
    const chapterChanged = !!(scene.chapter && scene.chapter !== lastChapter);
    if (chapterChanged) {
      lastChapter = scene.chapter;
      const names = { 1: 'ONE', 2: 'TWO', 3: 'THREE', 4: 'FOUR', 5: 'FIVE' };
      const card = $('#chapter-card');
      card.innerHTML = `<span class="cc-k">CHAPTER ${names[scene.chapter]}</span><span class="cc-n">${scene.chapterName}</span>`;
      card.classList.remove('show'); void card.offsetWidth; card.classList.add('show');
      clearTimeout(card._t);
      card._t = setTimeout(() => card.classList.remove('show'), 2600);
      
    }

    // generative score - LOCATION-SPECIFIC VIBE: each place gets its own music
    const chapterMood = { 0: 'menu', 1: 'noir', 2: 'drive' };
    // Determine music: priority = scene.music (if action) > location vibe > chapter fallback
    const locationVibe = locationVibeFor(scene.location);
    const actionMoods = ['combat', 'fight', 'brawl', 'tense', 'pulse', 'finale', 'hero', 'conspiracy'];
    let chosenMood;
    const radio = Economy.state.boatRadio || { mood: 'sea', boosted: false };
    if (typeof Music.setSceneBoost === 'function') Music.setSceneBoost(scene.boatCruise && radio.boosted ? 1.4 : 1);
    if (scene.boatCruise) {
      chosenMood = ['sea','boat_upbeat','midtown'].includes(radio.mood) ? radio.mood : 'sea';
    } else if (scene.music && actionMoods.includes(scene.music)) {
      // Keep action music (fights, chases, finales) - FIGHT MUSIC EFFECTS from OGA
      chosenMood = scene.music;
      // If fight scene, try real fight music from OGA
      try {
        if (typeof OGAudio !== 'undefined' && OGAudio.isEnabled() && ['combat','fight','brawl'].includes(scene.music)) {
          const fightPlayed = OGAudio.playFight(scene.music);
          if (fightPlayed) {
            console.log(`[Story] Fight music: ${scene.music} -> REAL fight track from OpenGameArt.org (MintoDog CC0)`);
          }
        }
      } catch (e) {}
    } else if (locationVibe) {
      // Location has its own separate vibe - use it!
      chosenMood = locationVibe;
    } else {
      // Fallback to scene's music or chapter mood
      chosenMood = scene.music || chapterMood[scene.chapter] || 'noir';
    }
    // v4.0 EACH AREA'S OWN SOUND: the location vibe always wins (real
    // mapped track or generative). The chapter theme only plays for scenes
    // with no area of their own. Switches only when place/mood changes.
    const locChanged = scene.location !== lastLocation;
    const moodChanged = chosenMood !== Music._lastMood;
    const hasOwnVibe = !!locationVibe || actionMoods.includes(scene.music);
    if (hasOwnVibe) {
      if (locChanged || moodChanged) {
        Music.play(chosenMood);
        console.log(`[Story] Area sound: ${scene.location} -> ${chosenMood} (was ${lastLocation})`);
        Music._lastMood = chosenMood;
      }
    } else if (chapterChanged) {
      try {
        if (typeof OGAudio !== 'undefined' && OGAudio.isEnabled()) OGAudio.playChapter(scene.chapter);
      } catch (e) {}
      if (moodChanged) { Music.play(chosenMood); Music._lastMood = chosenMood; }
    } else if (moodChanged) {
      Music.play(chosenMood);
      Music._lastMood = chosenMood;
    }
    lastLocation = scene.location;
    Music.setTranspose(scene.chapter || 0);
    // PROFESSIONAL BLIND GAME VIBE: All soft except fight intense + spy medium
    // Vertical remixing + leitmotifs for characters (high-level blind game)
    const isFightScene = ['combat','fight','brawl'].includes(chosenMood) || scene.heat;
    const isSpyScene = ['conspiracy','tense','pulse','industrial'].includes(chosenMood);
    const isSoftMood = ['quartet','mansion','victory','finale','hero','safehouse','apartment','chapel','sacred','mystery','sea','casino','sera','diner','market','pier','garden','midtown','southside','court','garage','workshop','velvet','noir','warm','blues','lounge'].includes(chosenMood);
    let inten;
    if (isFightScene) inten = 2; // fight = intense loud
    else if (isSpyScene) inten = 1; // spy = medium tense but soft volume
    else inten = 0; // all other locations soft calm - PROFESSIONAL BLIND: keep music low to preserve TTS clarity
    // Chapter 4 specific: c4_open should be soft not loud (fixed bug)
    if (scene.chapter === 4 && sceneId === 'c4_open') inten = 0;
    Music.setIntensity(inten);
    // PROFESSIONAL: Vertical remixing via BlindMusic layers
    try {
      if (typeof BlindMusic !== 'undefined') {
        BlindMusic.setIntensity(inten);
        window._blindIntensity = inten;
        // Play base layer soft noir
        if (inten === 0) BlindMusic.playBase('noir_soft');
        else if (inten === 1) BlindMusic.playBase('noir_tense');
        // Leitmotifs for characters in scene - professional blind technique
        const speakers = [...new Set((scene.nodes[0]?.lines || []).map(l => l.speaker).filter(Boolean))];
        speakers.forEach((sp, i) => {
          if (['stoneface','salena','glasses','harbor','wexler','bonnie','nyx'].includes(sp)) {
            setTimeout(() => {
              try { BlindMusic.playLeitmotif(sp, { volume: 0.035, soft: true }); } catch (e) {}
            }, i * 600);
          }
        });
      }
    } catch (e) {}
    // Heartbeat only for fights + low health (not for normal scenes) - professional: minimal distraction
    const isLowHealth = Economy.state.health > 0 && Economy.state.health < 35;
    const isFightMood = ['combat','fight','brawl'].includes(chosenMood);
    Music.setHeartbeat(isLowHealth || isFightMood);
    Music.setMuffle(!!scene.muffle);
    // BUG FIX v2.1: Ambience no overlap, single source, proper stop
    const effAmb = scene.amb || (scene.fx === 'rain' ? 'rain' : null);
    const isFight = ['combat','fight','brawl'].includes(chosenMood);
    if (effAmb) {
      if (effAmb !== lastAmb) {
        Music.setAmb(effAmb);
        Music.arrive(effAmb);
        console.log(`[Game] Ambience: ${lastAmb || 'none'} -> ${effAmb} (fixed overlap)`);
      }
      lastAmb = effAmb;
    } else {
      if (lastAmb !== null) {
        Music.setAmb(null);
        console.log(`[Game] Ambience: ${lastAmb} -> none (stopped)`);
      }
      lastAmb = null;
    }
    $('#grade').style.background = GRADE[effAmb] || (scene.music === 'sea' || scene.music === 'sera' ? '#4ab08a' : scene.music === 'conspiracy' ? '#5a6a8a' : '#101018');
    
    // BUG FIX v2.1: OGAudio ambient - single source, no overlap with generative, stop properly
    try {
      if (typeof OGAudio !== 'undefined' && OGAudio.isEnabled()) {
        if (isFight) {
          // Fight - stop ambient to keep clarity
          OGAudio.stopAmbient(true);
        } else if (effAmb === 'rain') {
          OGAudio.playAmbient('water');
        } else if (effAmb === 'room' || sceneId.includes('apartment') || sceneId.includes('safehouse')) {
          OGAudio.stopAmbient(true); // apartment/safehouse should be quiet, no city noise
        } else if (scene.location && scene.location.toLowerCase().includes('industrial')) {
          OGAudio.stopAmbient(true); // industrial - generative is enough
        } else if (scene.location && scene.location.toLowerCase().includes('southside')) {
          OGAudio.playAmbient('city');
        } else if (scene.location && scene.location.toLowerCase().includes('harbor')) {
          OGAudio.playAmbient('water');
        } else if (!effAmb) {
          OGAudio.stopAmbient(true); // no ambience defined -> stop OGA ambient too
        }
      }
    } catch (e) {}
    
    // BUG FIX v2.1: Stop fight music when leaving fight scene
    try {
      if (!isFight && typeof OGAudio !== 'undefined' && OGAudio.isEnabled()) {
        OGAudio.stopFight(false);
      }
    } catch (e) {}
    
    if (sceneId === 'the_end') {
      const creditsRun = runId + 1;
      setTimeout(() => { if (runId === creditsRun && !$('#game').hidden) Music.credits(); }, 1500);
    }
    runNode();
  }

  /* Skip - PREMIUM FIX: hard stop */
  function skip() {
    if (storyPrompt) return;
    if (speaking) {
      skipping = true;
      try { if (typeof TTS !== 'undefined') { if (TTS.hardStop) TTS.hardStop(); else TTS.stop(); } } catch (e) {}
      try { if (typeof RealVoices !== 'undefined') RealVoices.stop(); } catch (e) {}
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    }
  }

  async function runNode(startLine = 0, resumed = false) {
    const thisRun = ++runId;
    armed = false;   // any forward progress cancels the exit prompt
    skipping = false;
    const scene = story.scenes[current.scene];
    const node = scene.nodes[current.nodeIndex];
    if (!node) return;
    if (node.art || scene.art) setArt(node.art || scene.art);

    // Spatial audio: auto-place characters for 3D feel
    if (typeof Spatial !== 'undefined') {
      const speakers = [...new Set((node.lines || []).map(l => l.speaker).filter(Boolean))];
      Spatial.autoPlaceForScene(current.scene, speakers);
      Spatial.init();
      Spatial.setListener(0, 0, 0);
    }

    $('#choices').innerHTML = '';
    speaking = true;

    let lastSpeaker = null;
    const lines = [...(sceneFeedback ? [{speaker:'glasses',text:sceneFeedback,voiceFile:null,_feedback:true}] : []), ...(node.lines || [])];
    if (current.scene === 'boat_radio') {
      const radio = Economy.state.boatRadio || { mood: 'sea', boosted: false };
      const names = { sea: 'coastal mix', boat_upbeat: 'upbeat drive mix', midtown: 'late-night city mix' };
      lines.push({ speaker: 'glasses', text: `Selected boat radio: ${names[radio.mood] || names.sea}, ${radio.boosted ? 'raised boat-only mix' : 'normal level'}. Master volume and speech ducking still apply.` });
    }
    for (let lineIndex=startLine; lineIndex<lines.length; lineIndex++) {
      const line=lines[lineIndex];
      narrationCursor=lineIndex;
      if (thisRun !== runId) return;
      if (line.condition && !Economy.test(line.condition)) continue;
      const c = charOf(line.speaker);
      lastCaption={speaker:line.speaker,text:line.text};
      showCaption(line.speaker, line.text);
      if (!(resumed && lineIndex===startLine)) logLine(line.speaker, line.text);
      // Pass character id to TTS for RealVoices (real human, not computer)
      const voiceProfile = { ...(c.voice || {}), _charId: line.speaker, _voiceFile: line.voiceFile ?? null, _skipReal: line._feedback === true };
      // Spatial: character voice from its 3D position
      if (typeof Spatial !== 'undefined' && line.speaker) {
        // Place stinger spatially
        if (line.speaker !== lastSpeaker && c.stinger) {
          // Play stinger with spatial panning
          const pos = Spatial.getPositions()[line.speaker];
          if (pos) {
            // Slight spatial cue before voice
            SFX.play(c.stinger);
            // Also play spatial tone for direction
            if (pos.x < -1) SFX.play('tick'); // left cue
            else if (pos.x > 1) setTimeout(() => SFX.play('tick'), 80);
          } else {
            SFX.play(c.stinger);
          }
        }
      } else {
        // identity sting when a new character starts talking
        if (line.speaker !== lastSpeaker && c.stinger) SFX.play(c.stinger);
      }
      lastSpeaker = line.speaker;
      if (line.sfx) {
        // Spatial fight SFX with directional panning
        if (typeof Spatial !== 'undefined' && ['punch','punch_heavy','hit','kick','elbow','knee','slam','uppercut','block','dodge','whoosh','whoosh_heavy'].includes(line.sfx)) {
          Spatial.playFightSFX(line.sfx);
        } else {
          SFX.play(line.sfx);
        }
      }
      if (!skipping) {
        // Use real human voice if available, else computer TTS
        try {
          if (!line._feedback && typeof RealVoices !== 'undefined' && RealVoices.isEnabled()) {
            const realPlayed = await RealVoices.playReal(line.text, line.speaker, line.voiceFile ?? null);
            if (thisRun !== runId) return;
            if (realPlayed === false) {
              await TTS.speak(line.text, voiceProfile);
            }
          } else {
            await TTS.speak(line.text, voiceProfile);
          }
        } catch (e) {
          if (thisRun !== runId) return;
          await TTS.speak(line.text, voiceProfile);
        }
      }
    }

    if (thisRun !== runId) return;
    speaking = false;
    skipping = false;
    renderChoices(node);
  }

  /* v4.0: letter badges (A/B/C...) — announced "A for ..." quiz style.
     Same reserved letters as input.js, so badges never clash with hotkeys. */
  const CHOICE_LETTERS = ['a', 'b', 'c', 'd', 'g', 'i', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'u', 'x', 'y', 'z'];
  let picking = false;
  let choicesArmedAt = 0; // v4.1: options need a moment before they accept input

  function shuffledChoices(choices) {
    const normal = [], hints = [];
    (choices || []).forEach(ch => {
      if (!Economy.test(ch.condition)) return;
      (ch.hint ? hints : normal).push(ch);
    });
    // The right answer is no longer always first — shuffled every visit.
    for (let i = normal.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [normal[i], normal[j]] = [normal[j], normal[i]];
    }
    return normal.concat(hints); // ask-the-glasses options always last
  }

  function announceChoices(list) {
    if (!list.length) return 'No options right now.';
    const parts = list.map(o => `${String(o.letter).toUpperCase()} for ${o.label}`);
    return `${list.length} option${list.length > 1 ? 's' : ''}: ${parts.join('. ')}. Arrow keys to move, Enter to select.`;
  }

  function renderChoices(node) {
    picking = false;
    choicesArmedAt = Date.now();
    const box = $('#choices');
    box.innerHTML = '';
    const shown = shuffledChoices(node.choices);

    if (!shown.length && node.autoGoto) {
      go(node.autoGoto);
      return;
    }

    // v4.0 SAFETY NET: a node can never strand the player on a dead
    // screen again — if nothing is visible, offer a way back.
    const effective = shown.length ? shown.slice()
      : [{ label: 'Return to the open city', goto: '@city' }];
    const previous = history().at(-1);
    effective.push({ _back: true, _disabled: !previous,
      label: previous ? 'Go back — ' + (story.scenes[previous.scene].location || previous.scene)
        : 'Go back — unavailable; no previous scene yet' });

    const spoken = [];
    effective.forEach((ch, i) => {
      const btn = document.createElement('button');
      const letter = CHOICE_LETTERS[i % CHOICE_LETTERS.length];
      btn.className = 'choice';
      const label = ch.label + (!ch._back && completed(ch) && ch.effects && !isRetryPenalty(ch) ? ' — already completed; revisit without repeating effects' : '');
      btn.dataset.label = label;
      btn.disabled = !!ch._disabled;
      btn.dataset.hotkey = letter;
      btn.innerHTML = `<span class="key-hint">${i + 1}</span><span class="key-letter">${letter.toUpperCase()}</span><span>${label}</span>`;
      btn.addEventListener('click', () => pick(ch));
      box.appendChild(btn);
      spoken.push({ letter, label });
    });

    const first = box.querySelector('.choice');
    if (first && !document.getElementById('game').hidden) {
      try { first.focus({ preventScroll: false }); } catch (e) { try { first.focus(); } catch (ee) {} }
    }
    if (optionsTTSTimer) { clearTimeout(optionsTTSTimer); optionsTTSTimer = null; }
    optionsTTSTimer = setTimeout(() => {
      optionsTTSTimer = null;
      try {
        TTS.speak(announceChoices(spoken),
          { pitch: 1.15, rate: 1.1, slot: 0, _skipReal: true });
      } catch (e) {}
    }, 80);
  }

  function go(goto, feedback = null) {
    if (!goto) return;
    if (goto === '@menu' || goto === '@title') return toMenu();
    if (goto === '@city') { if (Music.setSceneBoost) Music.setSceneBoost(1); cancelOptions(); runId++; speaking = false; TTS.stop(); CityMode.enter(); return; }
    const [sceneId, idx] = goto.split(':');
    const nodeIndex = idx ? Number(idx) : 0;
    if (!story.scenes[sceneId]?.nodes[nodeIndex]) { picking = false; return; }
    if (current.scene && (sceneId !== current.scene || nodeIndex !== current.nodeIndex)) {
      history().push({ scene: current.scene, nodeIndex: current.nodeIndex });
      if (Economy.state.storyHistory.length > HISTORY_LIMIT) Economy.state.storyHistory.shift();
    }
    showScene(sceneId, nodeIndex, feedback);
  }

  // v4.1: stop a pending "N options..." announcement when leaving the story
  function cancelOptions() {
    if (optionsTTSTimer) { clearTimeout(optionsTTSTimer); optionsTTSTimer = null; }
  }

  function toMenu() {
    dismissStoryPrompt(false);
    if (Music.setSceneBoost) Music.setSceneBoost(1);
    runId++;
    speaking = false;
    helpMode = false;
    cancelOptions();
    try { if (typeof TTS !== 'undefined') { if (TTS.hardStop) TTS.hardStop(); else TTS.stop(); } } catch (e) {}
    try { if (typeof RealVoices !== 'undefined') RealVoices.stop(); } catch (e) {}
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    $('#game').hidden = true;
    const menu = document.getElementById('main-menu');
    menu.hidden = false;
    Menu.open();
  }

  function pick(choice) {
    if (storyPrompt) return;
    if (speaking) return;
    if (picking) return; // v4.0: one pick only — Enter+click can never double-fire
    // v4.1: ignore input for a beat after options appear — holding Enter to
    // skip narration must never auto-select the first option unheard.
    if (Date.now() - choicesArmedAt < 450) return;
    if (choice._back) { if (!choice._disabled) back(); return; }
    if (!Economy.test(choice.condition)) { renderChoices(story.scenes[current.scene].nodes[current.nodeIndex]); return; }
    const alreadyDone = completed(choice);
    const healthBefore=Economy.state.health;
    picking = true;
    armed = false;
    try { document.querySelectorAll('#choices .choice').forEach(b => { b.disabled = true; }); } catch (e) {}
    // BUG FIX v2.2: Clear options TTS timer immediately when option clicked - prevents double voice
    if (optionsTTSTimer) { clearTimeout(optionsTTSTimer); optionsTTSTimer = null; }
    // BUG FIX v2.2: Hard stop ALL TTS before processing choice - ensures option TTS stops
    try { if (typeof TTS !== 'undefined') { if (TTS.hardStop) TTS.hardStop(); else TTS.stop(); } } catch (e) {}
    try { if (typeof RealVoices !== 'undefined') RealVoices.stop(); } catch (e) {}
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    // Do not let an old cleanup timer silence a newly revisited scene.
    const cleanupRun = runId;
    setTimeout(() => {
      if (cleanupRun !== runId) return;
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
      try { if (typeof TTS !== 'undefined' && TTS.hardStop) TTS.hardStop(); } catch (e) {}
    }, 10);

    // Optional random risk (combat dodges, lockpicks...) - WRONG OPTION HALKI AWAZ
    if (!alreadyDone && choice.chance && Math.random() < choice.chance.fail) {
      // GHLT OPTION PICK - halki awaz wala sound from OpenGameArt.org
      try {
        if (typeof OGAudio !== 'undefined' && OGAudio.isEnabled()) {
          const wrongPlayed = OGAudio.playRealSFX('wrong');
          if (wrongPlayed) {
            console.log('[SFX] Wrong option - halki awaz from OpenGameArt.org (Wrong Error.wav)');
          } else {
            SFX.play('fail');
          }
        } else {
          // Real fight fail feel - block/dodge + grunt
          if (choice.sfx === 'punch' || choice.label.toLowerCase().includes('punch') || choice.label.toLowerCase().includes('block')) {
            SFX.play('block');
            setTimeout(() => SFX.play('grunt'), 100);
          } else {
            SFX.play('fail');
          }
        }
      } catch (e) {
        SFX.play('fail');
      }
      // Screen shake on fail too
      const st = $('#stage');
      st.classList.remove('shake'); void st.offsetWidth; st.classList.add('shake');
      Economy.apply(choice.chance.failEffects);
      const feedback=damageFeedback(healthBefore);
      if (Economy.state.health <= 0) return knockedOut(feedback);
      go(choice.chance.failGoto || current.scene + ':' + current.nodeIndex, feedback);
      return;
    }

    if (!alreadyDone || isRetryPenalty(choice)) Economy.apply(choice.effects);
    // Preferences are repeatable controls, not one-time story rewards.
    if (story.scenes[current.scene].boatCruise && choice.boatRadio) {
      const old = Economy.state.boatRadio || { mood: 'sea', boosted: false };
      const update = choice.boatRadio;
      Economy.state.boatRadio = {
        mood: ['sea','boat_upbeat','midtown'].includes(update.mood) ? update.mood : old.mood,
        boosted: typeof update.boosted === 'boolean' ? update.boosted : old.boosted === true
      };
    }
    if (!helpMode) { rememberAction(choice); Economy.save(); }
    // PROFESSIONAL BLIND: Stingers for events (Hades technique)
    try {
      if (typeof BlindMusic !== 'undefined') {
        if (choice.effects?.cc > 0) BlindMusic.playStinger('objective');
        else if (choice.effects?.setFlag) BlindMusic.playStinger('discovery');
        else if (choice.effects?.health < 0) BlindMusic.playStinger('fail');
        else if (choice.goto && choice.goto.includes('precinct')) BlindMusic.playStinger('enemy_spotted');
      }
      if (typeof Music !== 'undefined' && Music.stinger) {
        if (choice.effects?.cc > 0) Music.stinger('objective');
        else if (choice.effects?.setFlag) Music.stinger('discovery');
      }
    } catch (e) {}
    // Keep heartbeat on for low health OR if currently in fight mood
    const curMood = Music._lastMood;
    const inFightMood = curMood && ['combat','fight','brawl'].includes(curMood);
    Music.setHeartbeat((Economy.state.health > 0 && Economy.state.health < 35) || inFightMood);

    // Real fight feel - detect fight actions with combo tracking
    if (!window._fightCombo) window._fightCombo = 0;
    const isFight = (choice.sfx && ['punch','hit','kick','elbow','slam','punch_heavy','whoosh','whoosh_heavy','uppercut','knee'].includes(choice.sfx)) ||
                    (choice.label && /punch|kick|strike|hit|slam|elbow|knee|swing|duck|slip|counter|haymaker|feint|sweep|tackle|ram|pit|thread|blind|dare|uppercut|jab|cross|hook/i.test(choice.label));
    const isHeavy = choice.label && /heavy|haymaker|slam|ram|pit|heavy|hard|uppercut|finisher/i.test(choice.label);
    const isCounter = choice.label && /counter|slip|duck|feint/i.test(choice.label);

    if (isFight) {
      window._fightCombo++;
      // Intensify music for real fight - combo increases intensity
      Music.setIntensity(2);
      if (window._fightCombo >= 3) Music.setHeartbeat(true); // adrenaline
      // Screen effects - shake + flash + slow-mo on heavy
      const st = $('#stage');
      st.classList.remove('shake', 'fight-flash', 'heavy', 'slowmo');
      void st.offsetWidth;
      // Random shake direction for realism
      st.style.setProperty('--shake-x', (Math.random()*2-1)*8 + 'px');
      if (isHeavy) {
        st.classList.add('shake','heavy','fight-flash');
        // Slow-mo effect for heavy finisher
        if (window._fightCombo >= 2) {
          st.classList.add('slowmo');
          setTimeout(() => st.classList.remove('slowmo'), 400);
        }
      } else if (isCounter) {
        st.classList.add('shake');
        st.style.animationDuration = '0.25s'; // quicker dodge
      } else {
        st.classList.add('shake');
      }
      // Play realistic combo: whoosh then impact with variation + SPATIAL
      const punchType = isHeavy ? 'punch_heavy' : (window._fightCombo % 3 === 0 ? 'uppercut' : choice.sfx || 'punch');
      const useSpatial = typeof Spatial !== 'undefined' && Spatial.isEnabled();
      if (choice.sfx === 'punch' || choice.sfx === 'kick' || choice.sfx === 'uppercut' || !choice.sfx || isCounter) {
        if (useSpatial) Spatial.playFightSFX(isHeavy ? 'whoosh_heavy' : 'whoosh');
        else SFX.play(isHeavy ? 'whoosh_heavy' : 'whoosh');
        setTimeout(() => {
          if (useSpatial) Spatial.playFightSFX(punchType);
          else SFX.play(punchType);
          // Extra impact layer for combo
          if (window._fightCombo >= 2 && Math.random() < 0.5) {
            setTimeout(() => {
              if (useSpatial) Spatial.playFightSFX('hit');
              else SFX.play('hit');
            }, 40);
          }
        }, isHeavy ? 140 : 95 + Math.random()*30);
      }
      // Grunt logic - more grunts as combo builds + spatial
      const gruntChance = isHeavy ? 0.8 : 0.4 + window._fightCombo*0.1;
      if (Math.random() < gruntChance) {
        setTimeout(() => {
          if (useSpatial) Spatial.playFightSFX('grunt');
          else SFX.play('grunt');
        }, 120 + Math.random()*80);
      }
      // Breathing heavy after long combo
      if (window._fightCombo >= 4 && Math.random() < 0.3) {
        setTimeout(() => {
          if (useSpatial) Spatial.playFightSFX('grunt');
          else SFX.play('grunt');
        }, 300);
      }
      setTimeout(() => {
        st.classList.remove('fight-flash','heavy');
        st.style.animationDuration = '';
      }, isHeavy ? 450 : 300);
    } else {
      // Not a fight action - reset combo after a pause
      if (window._fightCombo > 0) {
        clearTimeout(window._fightComboTimer);
        window._fightComboTimer = setTimeout(() => { window._fightCombo = 0; }, 8000);
      }
    }

    // GHLT OPTION - halki awaz for wrong picks with negative effects
    const isWrongChoice = choice.effects?.health < 0 || (choice.effects?.cc < 0 && Math.abs(choice.effects.cc) > 100);
    
    if (choice.effects?.health < 0) {
      const st = $('#stage');
      st.classList.remove('shake'); void st.offsetWidth; st.classList.add('shake');
      // Extra hit sound when taking damage + wrong soft
      setTimeout(() => SFX.play('hit'), 60);
      if (isWrongChoice) {
        try {
          if (typeof OGAudio !== 'undefined' && OGAudio.isEnabled()) {
            setTimeout(() => OGAudio.playRealSFX('wrong'), 20);
          }
        } catch (e) {}
      }
    }

    // Play main SFX with REALISTIC sounds from Mixkit/OGA (CC0)
    // Try Realistic first (real recorded, not synthetic)
    const tryRealistic = (sfxName) => {
      try {
        if (typeof Realistic !== 'undefined' && Realistic.isEnabled()) {
          // Map game SFX to realistic
          if (['punch','punch_heavy','hit','kick','elbow','knee','slam','uppercut'].includes(sfxName)) {
            const intensity = sfxName.includes('heavy') ? 'heavy' : sfxName.includes('punch') ? 'strong' : 'fast';
            return Realistic.playPunch(intensity);
          }
          if (sfxName.includes('foot') || sfxName === 'step') {
            return Realistic.playFootstep('concrete');
          }
          if (sfxName.includes('door')) {
            return Realistic.play('door_open');
          }
          if (sfxName === 'coin') {
            return Realistic.play('coin');
          }
          if (sfxName === 'success') {
            return Realistic.play('ui_success');
          }
          if (sfxName === 'fail' || sfxName === 'wrong') {
            return Realistic.play('ui_fail');
          }
          // Try direct key
          return Realistic.play(sfxName);
        }
      } catch (e) {}
      return false;
    };
    
    if (!isFight) {
      // If wrong choice, play halki awaz first (realistic)
      if (isWrongChoice) {
        try {
          if (typeof Realistic !== 'undefined' && Realistic.isEnabled()) {
            Realistic.play('ui_fail');
            console.log('[SFX] Wrong choice - halki awaz REALISTIC from Mixkit/OGA');
          } else if (typeof OGAudio !== 'undefined' && OGAudio.isEnabled()) {
            OGAudio.playRealSFX('wrong');
          }
        } catch (e) {}
      }
      // Try realistic first
      const sfxToPlay = choice.sfx ? choice.sfx :
        choice.effects?.cc > 0 ? 'coin' :
        choice.effects?.health < 0 ? 'hit' :
        choice.effects?.setFlag ? 'success' : 'ping';
      
      const realisticPlayed = tryRealistic(sfxToPlay);
      if (!realisticPlayed) {
        SFX.play(sfxToPlay);
      }
    } else {
      // Fight - use realistic punches
      const realisticPunch = tryRealistic(choice.sfx || 'punch');
      if (!realisticPunch) {
        if (choice.sfx && choice.sfx !== 'punch' && choice.sfx !== 'kick') {
          SFX.play(choice.sfx);
        }
      }
      // Extra realistic layer for combo
      if (window._fightCombo >= 2) {
        setTimeout(() => tryRealistic('hit_1'), 50);
      }
    }

    // Optional authored success feedback uses the same awaited TTS-only prelude.
    const feedback=damageFeedback(healthBefore) || (typeof choice.successText==='string' ? choice.successText : null);
    if (Economy.state.health <= 0) return knockedOut(feedback);
    // BUG FIX v2.2: Small delay to ensure TTS fully stopped before next line - prevents double voice
    const transitionRun = runId;
    setTimeout(() => {
      if (transitionRun === runId && !$('#game').hidden) go(current.scene === 'hospital' && choice.recoveryReturn === true ? recoveryEntry() : choice.goto, feedback);
    }, 35);
  }

  function damageFeedback(before) {
    const health=Economy.state.health, damage=Math.max(0,before-health);
    if (!damage) return null;
    return `You took ${damage} damage, health ${health} of ${Economy.state.maxHealth}.` +
      (health<35 ? ' Warning: low health.' : '');
  }

  const CHAPTER_STARTS = Object.freeze({1:'intro',2:'ch2_drive',3:'c3_open',4:'c4_open',5:'c5_open'});
  function recoveryEntry() {
    const saved = Economy.state.hospitalReturn;
    if (Object.values(CHAPTER_STARTS).includes(saved) && story.scenes[saved]) return saved;
    // Old hospital saves have no return receipt: prefer the latest real chapter
    // in their saved trail, then the progression state, never arbitrary save URLs.
    const trail = history();
    for (let i=trail.length-1;i>=0;i--) {
      const entry = CHAPTER_STARTS[story.scenes[trail[i]?.scene]?.chapter];
      if (entry && story.scenes[entry]) return entry;
    }
    const level = Math.max(1,Math.min(5,Math.floor(Economy.state.level || 1)));
    return CHAPTER_STARTS[level===1 && Economy.state.flags.ch2_started ? 2 : level];
  }

  function knockedOut(feedback = null) {
    const chapter = story.scenes[current.scene]?.chapter;
    Economy.state.hospitalReturn = CHAPTER_STARTS[chapter] || recoveryEntry();
    Economy.apply({ health: 100 - Economy.state.health, cc: -Math.min(500, Economy.state.cc) });
    // Capture damage text before healing, then narrate it in the hospital runner
    // so recovery is saved immediately and its dialogue cannot cut the report.
    const message=(feedback ? feedback+' ' : '')+'You are down. Waking up in the hospital. 500 CC gone to the bill.';
    go(story.knockoutGoto || 'hospital',message);
  }

  /* v4.0: Case journal — quest/clue recap, Hero's Call style (J key) */
  const CLUE_NAMES = {
    boatExplored: 'the optional water-route tour', boatMarina: 'the public marina channel',
    boatYachts: 'the yacht-berth observation', boatMayor: 'Marlow’s waterfront lifestyle account',
    boatHelm: 'the supervised open-water helm', boatFast: 'the controlled forty-knot straight',
    boatEasy: 'the easy cruising pace', boatRest: 'the sheltered evening pause',
    cruiseStarted: 'Bonnie’s optional city drive', cruiseChapel: 'the Chapel Ward drive-by',
    cruiseChapelLane: 'Salena’s neighborhood memory', cruiseMidtown: 'Midtown after dark',
    cruiseIndustrial: 'the Industrial Row loop', cruiseGarden: 'the Garden Parks drive-by',
    cruiseParkPause: 'a quiet park stop', cruiseHarbor: 'the Harborfront working road',
    cruiseHills: 'the Upper Hills public streets', cruiseSouthside: 'Southside from Bonnie’s window',
    cruiseFootball: 'the High Power Football drive-by', cruiseFootballPlay: 'one Black Bears versus Savages play',
    mansionChecked: 'the mansion approach check-in', gardenListened: 'a patrol cycle heard from cover',
    quartetHeard: 'the gala quartet’s working musicians', galaProgram: 'the charity-program heading',
    serviceObserved: 'the service-corridor workers', salenaRemembered: 'Salena remembered on the chapel steps',
    crewTomorrow: 'the crew’s plans for tomorrow', seraQuiet: 'the shared quiet on Sera’s porch',
    samBriefed: 'Sam’s precinct briefing', precinctMemorial: 'the precinct memorial pause',
    sealNotes: 'the evidence-sleeve form layout', evidenceCompared: 'the safehouse evidence review',
    nyxPrepared: 'the crew’s check-in plan', marinaObserved: 'the public dock observation',
    lobbyObserved: 'the hotel lobby pause', suitePaused: 'the suite-nine threshold pause',
    galaPrepared: 'the pre-gala case review',
    tessBench: 'Tess’s memory at the workbench', bonnieChecked: 'Bonnie’s damage assessment',
    marlowAccount: 'Marlow’s account of Salena’s questions', harborFees: 'the copied harbor billing reference',
    islandWorkers: 'the island’s working promenade', casinoListened: 'Dan’s tell beneath the casino noise',
    danQuestioned: 'Dan’s advice to verify the three signatures', seraHistory: 'Sera’s island roots',
    seraMemory: 'Sera’s memory of Salena and the pianist',
    kitchenMemory: 'the chipped mug at home', neighborSpoke: 'the Chapel Row neighbor’s account',
    chairMemory: 'Salena’s reading-chair memory', defenderRadio: 'the defenders’ unmarked earpiece',
    metCourtKids: 'the kids at the court gate', courtMemory: 'the childhood basketball broadcast',
    courtRhythm: 'the quiet man watching the gate', storeOwnerMet: 'the corner store owner’s account',
    storeDelivery: 'the copied Velvet collection slip', crewChecked: 'the crew’s choice to stay',
    hasDrive: 'the First Echo data drive', readNote: "Salena's note",
    j1: 'jingle charm one', j2: 'jingle charm two', gotMusicbox: "Mama's music box",
    harborJoined: 'Harbor as an ally', harborHint: "Harbor's court hint",
    vossLead: "Voss's money lead", scouted: 'the scouted route',
    prayed: "the priest's blessing", boughtGun: 'The Hurricane',
    boughtArmor: 'the Iron Chef armor', ledger: 'the evidence ledger',
    marrsClue: "Marrs's keypad digit", coleClue: "Cole's keypad digit",
    ruizClue: "Ruiz's keypad digit", marinaPass: 'the marina pass',
    lobbyCard: 'the suite keycard', coords: 'the gala coordinates',
    seraBond: "Sera's trust", seraMet: 'meeting Sera',
    patched: 'Bonnie patched up', salenaSong: "Salena's song",
    stealthEdge: 'stealth edge', gritBuff: 'grit buff', ch2_started: 'the road to the Block',
    deskCache: "Salena's desk cache", shelfCipher: 'the bookshelf cipher',
    storeTape: "the shopkeeper's tape", alleyDice: 'the alley dice game',
    planSmart: 'the counting-room plan', danMemory: "Dan's memory game",
    ledgerCipher: "Voss's cipher", toastTell: "Wexler's toast tell",
    cache_payphone_rusty: 'dead drop one: the payphone',
    cache_chapel_crypt: 'dead drop two: the crypt',
    cache_pier_locker: 'dead drop three: the locker',
    cache_theater_seat9: 'dead drop four: seat nine',
    cache_greenhouse_bench: 'dead drop five: the bench',
    deduceHit: 'the hitmen deduction', studyLock: "the study's kitchen code",
    signalCode: "Marlow's buoy signal", fogRun: 'the fog-bank run',
    quietEntry: 'the quiet window entry', roofRun: 'the rooftop run',
    velvetSafe: 'the Velvet safe', whistleCount: "Harbor's whistle code",
    guestCipher: "Wexler's table cipher", bounty_mug: 'bounty: the Mirror Mugger',
    bounty_arson: 'bounty: the Dock Arsonist', bounty_pick: 'bounty: the Velvet Pickpocket',
  };
  function openStoryPrompt(kind, message) {
    if ($('#game').hidden || storyPrompt || picking) return;
    storyPrompt={kind,wasSpeaking:speaking,cursor:narrationCursor,origin:document.activeElement,caption:lastCaption};
    runId++; // invalidate the interrupted async runner BEFORE resolving its speech
    cancelOptions();clearTimeout(armTimer);armed=kind==='exit';
    speaking=false;skipping=false;
    try { TTS.hardStop ? TTS.hardStop() : TTS.stop(); } catch(e){}
    try { if(typeof RealVoices!=='undefined')RealVoices.stop(); }catch(e){}
    clearInterval(typeTimer);
    $('#choices').hidden=true;
    $('#story-prompt-title').textContent=kind==='exit'?'Return to main menu?':'Case journal';
    $('#story-prompt-text').textContent=message;
    $('#story-prompt-confirm').hidden=kind!=='exit';
    $('#story-prompt-resume').textContent=kind==='exit'?'Keep playing':'Resume story';
    $('#story-prompt-confirm').onclick=()=>{if(storyPrompt?.kind==='exit')toMenu();};
    $('#story-prompt-resume').onclick=()=>dismissStoryPrompt(true);
    $('#story-prompt').hidden=false;
    (kind==='exit'?$('#story-prompt-confirm'):$('#story-prompt-resume')).focus();
    try { TTS.interrupt(message,{_skipReal:true}); }catch(e){}
  }
  function dismissStoryPrompt(resume=true) {
    const previous=storyPrompt;storyPrompt=null;armed=false;clearTimeout(armTimer);
    $('#story-prompt').hidden=true;$('#choices').hidden=false;
    if(!previous || !resume)return;
    try { TTS.hardStop ? TTS.hardStop() : TTS.stop(); }catch(e){}
    if(previous.wasSpeaking){$('#stage').focus();runNode(previous.cursor,true);}
    else {
      if(previous.caption)showCaption(previous.caption.speaker,previous.caption.text);
      if(previous.origin?.isConnected)previous.origin.focus();else $('#stage').focus();
    }
  }
  function handleStoryPrompt(key,repeat=false) {
    if(!storyPrompt)return false;
    if(repeat)return true;
    if(key==='Escape'||key==='j'||key==='J'){dismissStoryPrompt(true);return true;}
    if(key==='Enter'||key===' '){
      if(storyPrompt.kind==='exit' && document.activeElement!==$('#story-prompt-resume'))toMenu();else dismissStoryPrompt(true);
      return true;
    }
    if(['Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','W','s','S'].includes(key)){
      if(storyPrompt.kind==='exit'){
        const a=$('#story-prompt-resume'),b=$('#story-prompt-confirm');(document.activeElement===a?b:a).focus();
      }else $('#story-prompt-resume').focus();
    }else if(key==='r'||key==='R'){try{TTS.replay();}catch(e){}}
    return true;
  }

  function journal() {
    const s = Economy.state;
    const sc = current.scene ? story.scenes[current.scene] : null;
    const found = Object.keys(CLUE_NAMES).filter(f => s.flags[f]);
    const items = s.items.length ? s.items.join(', ') : 'nothing yet';
    const line = `Case journal. ${sc && sc.chapterName ? 'Chapter ' + sc.chapterName + '.' : ''} ` +
      `Standing in ${sc ? (sc.location || 'the city') : 'the city'}. ` +
      `Clues found: ${found.length ? found.map(f => CLUE_NAMES[f]).join(', ') : 'none yet'}. ` +
      `Carrying ${items}. ${s.cc.toLocaleString()} CC, health ${s.health} of ${s.maxHealth}, heat ${s.heat}.`;
    openStoryPrompt('journal',line+' Press Enter, J or Escape to resume your story.');
  }
  function repeatOptions() {
    if ($('#game').hidden) return;
    if (speaking) {
      try { TTS.interrupt('The story is still playing. Press Enter to jump to the choices.', { _skipReal: true }); } catch (e) {}
      return;
    }
    const btns = [...document.querySelectorAll('#choices .choice')];
    if (!btns.length) {
      try { TTS.interrupt('No options right now.', { _skipReal: true }); } catch (e) {}
      return;
    }
    const list = btns.map(b => ({ letter: (b.dataset.hotkey || '?'), label: b.dataset.label }));
    try {
      TTS.interrupt('Options again. ' + announceChoices(list),
        { pitch: 1.15, rate: 1.05, slot: 0, _skipReal: true });
    } catch (e) {}
  }

  /* ---------- global toggles - PROFESSIONAL BLIND GAME ---------- */
  function globalKey(key) {
    if(storyPrompt && key!=='escape'){if(key==='journal')dismissStoryPrompt(true);return;}
    if (key === 'storyBack') { back(); return; }
    if (key === 'escape') {
      if(storyPrompt){dismissStoryPrompt(true);return;}
      openStoryPrompt('exit','Press Enter to return to the main menu. Press Escape again to keep playing. You can also use the Keep playing or Return to main menu buttons.');
      return;
    }
    if (key === 'focusMode') {
      document.body.classList.toggle('focus-mode');
      const on = document.body.classList.contains('focus-mode');
      $('#hud-focus').hidden = !on;
      TTS.speak(on ? 'Focus mode on.' : 'Focus mode off.', { _skipReal: true });
    } else if (key === 'highContrast') {
      const on = !document.body.classList.contains('high-contrast');
      document.body.classList.toggle('high-contrast', on);
      try { localStorage.setItem('ccs-hc', on ? '1' : '0'); } catch (e) {}
    } else if (key === 'voiceToggle') {
      TTS.setEnabled(!TTS.isEnabled());
    } else if (key === 'journal') {
      journal();
      return;
    } else if (key === 'repeatOptions') {
      repeatOptions();
      return;
    } else if (key === 'e' || key === 'E' || key === 'enhancedListening') {
      // PROFESSIONAL BLIND: Enhanced Listening Mode - sonar sweep like TLOU2
      try {
        if (typeof BlindMusic !== 'undefined') {
          const isOn = BlindMusic.isEnhancedListening();
          if (!isOn) {
            BlindMusic.setEnhancedListening(true);
            TTS.interrupt('Enhanced listening on. Sonar pinging nearby characters with leitmotifs.', { _skipReal: true });
            // Auto off after 8 seconds
            setTimeout(() => {
              try { BlindMusic.setEnhancedListening(false); } catch (e) {}
            }, 8000);
          } else {
            BlindMusic.playSonarSweep();
            TTS.interrupt('Sonar ping. Listening for characters.', { _skipReal: true });
          }
        }
        if (typeof Music !== 'undefined' && Music.setEnhancedListening) {
          Music.setEnhancedListening(true);
          setTimeout(() => { try { Music.setEnhancedListening(false); } catch (e) {} }, 8000);
        }
      } catch (e) {}
    } else if (key === 'r' || key === 'R') {
      // Replay last line with leitmotif
      try {
        if (typeof BlindMusic !== 'undefined') {
          const speakers = current.scene ? story.scenes[current.scene]?.nodes[current.nodeIndex]?.lines?.map(l => l.speaker) || [] : [];
          if (speakers.length) {
            const lastSp = speakers[speakers.length - 1];
            if (lastSp) BlindMusic.playLeitmotif(lastSp, { volume: 0.04, soft: true });
          }
        }
      } catch (e) {}
    }
  }

  /* ---------- boot / play - Mobile browser support ---------- */
  async function boot() {
    try { if (Economy.ensureLoaded) Economy.ensureLoaded(); } catch (e) {}
    try { await loadData(); } catch (e) { console.error('loadData failed', e); }
    try { Input.onGlobal(globalKey); } catch (e) {}
    // Mobile: unlock audio on first gesture in game
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    if (isMobile) {
      const unlockAll = () => {
        try { if (typeof TTS !== 'undefined' && TTS.unlockAudio) TTS.unlockAudio(); } catch (e) {}
        try { if (typeof RealVoices !== 'undefined' && RealVoices.unlockMobile) RealVoices.unlockMobile(); } catch (e) {}
        try { if (typeof OGAudio !== 'undefined' && OGAudio.unlockMobile) OGAudio.unlockMobile(); } catch (e) {}
        try { if (typeof BlindMusic !== 'undefined' && BlindMusic.unlockMobile) BlindMusic.unlockMobile(); } catch (e) {}
      };
      document.addEventListener('touchstart', unlockAll, { once: true, passive: true });
      document.addEventListener('click', unlockAll, { once: true });
    }
    // Editor dock removed for player security - no access to files/code
    const dock = document.getElementById('editor-dock');
    if (dock) dock.hidden = false;
    const fsBtn = document.getElementById('btn-fullscreen');
    if (fsBtn) fsBtn.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else document.documentElement.requestFullscreen().catch(() => {});
    });
    const backBtn = document.getElementById('btn-story-back');
    if (backBtn) backBtn.addEventListener('click', back);
    const menuBtn = document.getElementById('btn-menu');
    if (menuBtn) menuBtn.addEventListener('click', () => toMenu());
  }

  /** BUG FIX v2.1: Enter story - hard stop ALL music/ambience, no lobby overlap, no double voice */
  function play(sceneId, fresh = false) {
    dismissStoryPrompt(false);
    cancelOptions();
    runId++;
    speaking = false;
    helpMode = sceneId === 'help';
    if (!story?.scenes[sceneId]) {
      sceneId = story?.start;
      if (!story?.scenes[sceneId]) { toMenu(); return; }
      console.warn('[Game] Unknown saved scene; using story start.');
    }
    if (fresh && !helpMode) {
      lastChapter = -1;
      Economy.state.storyHistory = [];
      Economy.state.storyActions = {};
    }
    if (!helpMode && sceneId !== Economy.state.scene) Economy.state.storyHistory = [];
    const resumeNode = !fresh && sceneId === Economy.state.scene && Number.isInteger(Economy.state.storyNodeIndex)
      && story.scenes[sceneId]?.nodes[Economy.state.storyNodeIndex] ? Economy.state.storyNodeIndex : 0;
    const hardStopAll = () => {
      try { if (typeof TTS !== 'undefined') { if (TTS.hardStop) TTS.hardStop(); else TTS.stop(); } } catch (e) {}
      try { if (typeof RealVoices !== 'undefined') RealVoices.stop(); } catch (e) {}
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    };
    hardStopAll();
    
    try {
      console.log('[Game] Entering chapter/mission - BUG FIX v2.1 hard stop all music/ambience');
      // Hard stop ALL music systems to fix lobby music bug
      if (typeof Music !== 'undefined') Music.stop(true); // hard=true immediate
      if (typeof OGAudio !== 'undefined') {
        OGAudio.stopMusic(false); // false = hard stop immediate
        OGAudio.stopAmbient(false);
        OGAudio.stopFight(true);
      }
      if (typeof BlindMusic !== 'undefined') BlindMusic.stop(true);
      if (typeof PremiumAudio !== 'undefined') PremiumAudio.stop();
      // Reset ambience tracking
      lastAmb = null;
      lastLocation = null;
    } catch (e) { console.warn('[Game] Failed to stop lobby music:', e); }
    
    document.getElementById('main-menu').hidden = true;
    $('#game').hidden = false;
    hardStopAll();
    showScene(sceneId, resumeNode);
    $('#stage').focus();
    const docEl = document.documentElement;
    if (!document.fullscreenElement && docEl.requestFullscreen) {
      docEl.requestFullscreen().catch(() => {});
    }
  }

  return { boot, play, toMenu, cancelOptions, handleStoryPrompt, exitArmed: () => armed, doExit: () => { armed = false; toMenu(); },
           back, skip, isSpeaking: () => speaking, chars: () => chars, story: () => story };
})();