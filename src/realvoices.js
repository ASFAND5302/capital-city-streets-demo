/* ============================================================
   CAPITAL CITY STREETS — src/realvoices.js
   PREMIUM FIX: Single voice guarantee - no double voice ever
   Mobile + Desktop - All 5 chapters (43 files)
   ============================================================ */

const RealVoices = (() => {
  let enabled = localStorage.getItem('ccs-realvoices') !== '0';
  let audioEl = null;
  let currentPlaying = null;
  let pendingResolve = null;
  let isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  let isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  let mobileUnlocked = false;
  let playGen = 0; // PREMIUM FIX: generation token for single voice
  
  const CHARACTER_VOICE = {
    stoneface: 'voice-00', harbor: 'voice-00',
    glasses: 'voice-01', bonnie: 'voice-01', tess: 'voice-01', narrator: 'voice-01', nia: 'voice-01',
    salena: 'voice-02', nyx: 'voice-02', sera: 'voice-02',
    sam: 'voice-03', ledger: 'voice-03', voss: 'voice-03',
    priest: 'voice-04', wexler: 'voice-04',
  };
  
  const REAL_FILES = {
    'narrator_stoneface': { file: 'audio/real/narrator_stoneface.mp3', character: 'narrator', text: 'They call you Stoneface. Blind since birth.', chapter: 1 },
    'stoneface_intro': { file: 'audio/real/stoneface_intro.mp3', character: 'stoneface', text: 'You are Stoneface.', chapter: 1 },
    'stoneface_sister': { file: 'audio/real/stoneface_sister.mp3', character: 'stoneface', text: 'They took the only person who ever read the world to me.', chapter: 1 },
    'stoneface_apartment': { file: 'audio/real/stoneface_apartment.mp3', character: 'stoneface', text: "Salena's apartment.", chapter: 1 },
    'stoneface_walk': { file: 'audio/real/stoneface_walk.mp3', character: 'stoneface', text: 'Then we walk.', chapter: 1 },
    'stoneface_drive_found': { file: 'audio/real/stoneface_drive_found.mp3', character: 'stoneface', text: "Mama's photo — the drive is here.", chapter: 1 },
    'stoneface_jingle': { file: 'audio/real/stoneface_jingle.mp3', character: 'stoneface', text: 'The jingle lock.', chapter: 1 },
    'stoneface_truth': { file: 'audio/real/stoneface_truth.mp3', character: 'stoneface', text: "I'll read the confession.", chapter: 1 },
    'glasses_tutorial': { file: 'audio/real/glasses_tutorial.mp3', character: 'glasses', text: 'Smart Glasses online.', chapter: 1 },
    'glasses_online': { file: 'audio/real/glasses_online.mp3', character: 'glasses', text: 'Tactical narration active.', chapter: 1 },
    'glasses_chapel': { file: 'audio/real/glasses_chapel.mp3', character: 'glasses', text: "Chapel Row, outside Salena's building.", chapter: 1 },
    'glasses_jingle': { file: 'audio/real/glasses_jingle.mp3', character: 'glasses', text: 'Jingle lock detected.', chapter: 1 },
    'glasses_objective': { file: 'audio/real/glasses_objective.mp3', character: 'glasses', text: "Tonight's objective.", chapter: 1 },
    'glasses_scanning': { file: 'audio/real/glasses_scanning.mp3', character: 'glasses', text: 'Scanning. The idling car.', chapter: 1 },
    'glasses_livingroom': { file: 'audio/real/glasses_livingroom.mp3', character: 'glasses', text: "Living room. Salena's books.", chapter: 1 },
    'salena_message': { file: 'audio/real/salena_message.mp3', character: 'salena', text: "Stoneface, it's Salena.", chapter: 1 },
    'salena_hidden': { file: 'audio/real/salena_hidden.mp3', character: 'salena', text: "I hid the drive behind Mama's photo.", chapter: 1 },
    'salena_budget': { file: 'audio/real/salena_budget.mp3', character: 'salena', text: "The budget numbers... they bleed.", chapter: 1 },
    'sam_tip': { file: 'audio/real/sam_tip.mp3', character: 'sam', text: 'Stoneface, it\'s Sam.', chapter: 2 },
    'sam_drive': { file: 'audio/real/sam_drive.mp3', character: 'sam', text: 'It points to City Hall.', chapter: 2 },
    'priest_church': { file: 'audio/real/priest_church.mp3', character: 'priest', text: 'The city has forgotten how to mourn.', chapter: 1 },
    'priest_mourn': { file: 'audio/real/priest_mourn.mp3', character: 'priest', text: 'But I remember your sister.', chapter: 1 },
    'priest_afraid': { file: 'audio/real/priest_afraid.mp3', character: 'priest', text: 'She was afraid.', chapter: 1 },
    'harbor_court': { file: 'audio/real/harbor_court.mp3', character: 'harbor', text: 'Blind man walks onto my court.', chapter: 2 },
    'bonnie_online': { file: 'audio/real/bonnie_online.mp3', character: 'bonnie', text: 'Bonnie online. Armor at 100%.', chapter: 2 },
    'glasses_southside': { file: 'audio/real/glasses_southside.mp3', character: 'glasses', text: 'Keystone Avenue and Ironrail Street.', chapter: 2 },
    'ledger_call': { file: 'audio/real/ledger_call.mp3', character: 'ledger', text: 'Ledger here.', chapter: 2 },
    'nyx_point': { file: 'audio/real/nyx_point.mp3', character: 'nyx', text: "Point us.", chapter: 2 },
    'priest_waterfront': { file: 'audio/real/priest_waterfront.mp3', character: 'priest', text: 'You want the waterfront.', chapter: 2 },
    'tess_boat': { file: 'audio/real/tess_boat.mp3', character: 'glasses', text: "Salena's drive names a boat.", chapter: 3 },
    'bonnie_ambush': { file: 'audio/real/bonnie_ambush.mp3', character: 'bonnie', text: 'Contact. Two vehicles.', chapter: 3 },
    'sam_radio': { file: 'audio/real/sam_radio.mp3', character: 'sam', text: "I can hold the radio at tier six.", chapter: 3 },
    'sera_bar': { file: 'audio/real/sera_bar.mp3', character: 'nyx', text: 'You hear me before you see me.', chapter: 3 },
    'narrator_ch4': { file: 'audio/real/narrator_ch4.mp3', character: 'narrator', text: 'Chapter Four — The Takedown.', chapter: 4 },
    'glasses_precinct': { file: 'audio/real/glasses_precinct.mp3', character: 'glasses', text: 'The evidence room ledger.', chapter: 4 },
    'wexler_gala': { file: 'audio/real/wexler_gala.mp3', character: 'priest', text: 'Do enjoy the finale, Stoneface. The gala is Saturday.', chapter: 4 },
    'harbor_whistle': { file: 'audio/real/harbor_whistle.mp3', character: 'harbor', text: 'They followed you home, Stoneface. My court.', chapter: 4 },
    'narrator_ch5': { file: 'audio/real/narrator_ch5.mp3', character: 'narrator', text: 'Chapter Five — The Grand Finale.', chapter: 5 },
    'nyx_gates': { file: 'audio/real/nyx_gates.mp3', character: 'nyx', text: 'Gates, guards, gala.', chapter: 5 },
    'glasses_mansion': { file: 'audio/real/glasses_mansion.mp3', character: 'glasses', text: 'Two patrols, mirrored routes.', chapter: 5 },
    'glasses_ballroom': { file: 'audio/real/glasses_ballroom.mp3', character: 'glasses', text: 'Ballroom. Strings quartet.', chapter: 5 },
    'bonnie_gate': { file: 'audio/real/bonnie_gate.mp3', character: 'bonnie', text: 'Bonnie gate crash.', chapter: 5 },
    'priest_finale': { file: 'audio/real/priest_finale.mp3', character: 'priest', text: 'The city has watched you, Stoneface.', chapter: 5 },
    'bonnie_southside': { file: 'audio/real/bonnie_southside.mp3', character: 'bonnie', text: "Destination: Southside Blocks.", chapter: 2 },
    'bonnie_harbor': { file: 'audio/real/bonnie_harbor.mp3', character: 'bonnie', text: "The Southside is where the city keeps.", chapter: 2 },
    'bonnie_drive_ref': { file: 'audio/real/bonnie_drive_ref.mp3', character: 'bonnie', text: "Salena's drive references him twice.", chapter: 2 },
    'bonnie_armor': { file: 'audio/real/bonnie_armor.mp3', character: 'bonnie', text: "My armor holds. My patience doesn't.", chapter: 3 },
    'bonnie_cracked': { file: 'audio/real/bonnie_cracked.mp3', character: 'bonnie', text: 'Left quarter cracked. I can still run.', chapter: 3 },
    'bonnie_roof': { file: 'audio/real/bonnie_roof.mp3', character: 'bonnie', text: 'I can put you on the roof, Stoneface.', chapter: 5 },
    'bonnie_tellthem': { file: 'audio/real/bonnie_tellthem.mp3', character: 'bonnie', text: 'Tell them it was me.', chapter: 5 },
    'bonnie_chopper': { file: 'audio/real/bonnie_chopper.mp3', character: 'bonnie', text: 'Extraction platform up.', chapter: 5 },
    'bonnie_rollup': { file: 'audio/real/bonnie_rollup.mp3', character: 'bonnie', text: 'Bonnie rolls up.', chapter: 0 },
    'bonnie_stepout': { file: 'audio/real/bonnie_stepout.mp3', character: 'bonnie', text: 'You step out of Bonnie.', chapter: 0 },
  };
  
  // Only explicitly audited full-caption recordings may play. Legacy catalog
  // summaries are NOT transcripts. Populate after listening to the actual clip.
  const VERIFIED_LINES = Object.freeze({});
  function findRealFile(text, character, voiceFile = null) {
    if (!enabled || !text || !character || typeof voiceFile !== 'string') return null;
    const verified = VERIFIED_LINES[voiceFile];
    if (!verified || verified.text !== text || verified.speaker !== character) return null;
    return Object.values(REAL_FILES).some(info => info.file === voiceFile) ? voiceFile : null;
  }

  function ensureAudio() {
    if (audioEl) return audioEl;
    audioEl = document.createElement('audio');
    audioEl.preload = 'auto';
    audioEl.crossOrigin = 'anonymous';
    audioEl.playsInline = true;
    audioEl.setAttribute('playsinline', '');
    audioEl.setAttribute('webkit-playsinline', '');
    audioEl.volume = 1.0;
    if (!document.body.contains(audioEl)) {
      audioEl.style.display = 'none';
      document.body.appendChild(audioEl);
    }
    return audioEl;
  }
  
  function unlockMobile() {
    if (mobileUnlocked) return;
    mobileUnlocked = true;
    try {
      const el = ensureAudio();
      el.muted = true;
      el.volume = 0;
      const p = el.play();
      if (p && p.then) {
        p.then(() => {
          el.pause();
          el.muted = false;
          el.volume = 1.0;
        }).catch(() => {
          el.muted = false;
          el.volume = 1.0;
        });
      } else {
        el.muted = false;
        el.volume = 1.0;
      }
    } catch (e) {}
  }
  
  // PREMIUM FIX: Hard stop with generation increment - single voice guarantee
  function stop() {
    playGen++; // invalidate any pending play
    if (audioEl) {
      try { audioEl.pause(); } catch (e) {}
      try { audioEl.currentTime = 0; } catch (e) {}
      try { audioEl.onended = null; audioEl.onerror = null; } catch (e) {}
      try { audioEl.src = ''; } catch (e) {} // clear src to force stop
    }
    if (currentPlaying) {
      try { currentPlaying.pause(); } catch (e) {}
      try { currentPlaying.currentTime = 0; } catch (e) {}
    }
    currentPlaying = null;
    if (pendingResolve) {
      try { pendingResolve(false); } catch (e) {}
      pendingResolve = null;
    }
    if (typeof Music !== 'undefined') {
      try { Music.duck(false); } catch (e) {}
    }
    if (typeof BlindMusic !== 'undefined') {
      try { BlindMusic.duck(false); } catch (e) {}
    }
  }
  
  async function playReal(text, character, voiceFile = null) {
    if (!enabled) return false;
    const file = findRealFile(text, character, voiceFile);
    if (!file) return false;
    
    const myGen = ++playGen; // capture generation
    
    try {
      // PREMIUM: Stop TTS immediately before real voice
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
      
      const el = ensureAudio();
      
      if (isMobile && !mobileUnlocked) unlockMobile();
      
      // Stop any previous real voice
      if (currentPlaying) {
        try { currentPlaying.pause(); } catch (e) {}
        try { currentPlaying.currentTime = 0; } catch (e) {}
      }
      if (pendingResolve) {
        try { pendingResolve(false); } catch (e) {}
        pendingResolve = null;
      }
      
      // Check if invalidated during async
      if (myGen !== playGen) return false;
      
      el.onended = null;
      el.onerror = null;
      el.muted = false;
      el.volume = 1.0;
      
      el.src = file;
      el.load();
      
      if (typeof Music !== 'undefined') Music.duck(true);
      if (typeof BlindMusic !== 'undefined') BlindMusic.duck(true);
      if (typeof OGAudio !== 'undefined' && OGAudio.duck) OGAudio.duck(true);
      if (typeof OGAudio !== 'undefined' && OGAudio.duck) OGAudio.duck(true);
      
      // Check again after load
      if (myGen !== playGen) {
        if (typeof Music !== 'undefined') Music.duck(false);
        if (typeof BlindMusic !== 'undefined') BlindMusic.duck(false);
        if (typeof OGAudio !== 'undefined' && OGAudio.duck) OGAudio.duck(false);
        return false;
      }
      
      try {
        const playPromise = el.play();
        if (playPromise && playPromise.then) {
          await playPromise;
        }
      } catch (playErr) {
        if (typeof Music !== 'undefined') Music.duck(false);
        if (typeof BlindMusic !== 'undefined') BlindMusic.duck(false);
        if (typeof OGAudio !== 'undefined' && OGAudio.duck) OGAudio.duck(false);
        if (isMobile && playErr.name === 'NotAllowedError') {
          return false;
        }
        return false;
      }
      
      if (myGen !== playGen) {
        try { el.pause(); } catch (e) {}
        if (typeof Music !== 'undefined') Music.duck(false);
        if (typeof BlindMusic !== 'undefined') BlindMusic.duck(false);
        if (typeof OGAudio !== 'undefined' && OGAudio.duck) OGAudio.duck(false);
        return false;
      }
      
      currentPlaying = el;
      
      return new Promise(resolve => {
        pendingResolve = resolve;
        // v4.0 SAFETY: a stalled audio file must never freeze the story
        const safety = setTimeout(() => {
          console.warn('[RealVoices] Safety timeout — releasing story');
          try { el.pause(); } catch (e) {}
          currentPlaying = null;
          pendingResolve = null;
          if (typeof Music !== 'undefined') Music.duck(false);
          if (typeof BlindMusic !== 'undefined') BlindMusic.duck(false);
          resolve(false);
        }, 25000);
        el.onended = () => {
          clearTimeout(safety);
          if (myGen !== playGen) {
            resolve(false);
            return;
          }
          currentPlaying = null;
          pendingResolve = null;
          if (typeof Music !== 'undefined') Music.duck(false);
          if (typeof BlindMusic !== 'undefined') BlindMusic.duck(false);
          resolve(true);
        };
        el.onerror = (e) => {
          clearTimeout(safety);
          currentPlaying = null;
          pendingResolve = null;
          if (typeof Music !== 'undefined') Music.duck(false);
          if (typeof BlindMusic !== 'undefined') BlindMusic.duck(false);
          resolve(false);
        };
      });
    } catch (e) {
      return false;
    }
  }
  
  function setEnabled(on) {
    enabled = !!on;
    localStorage.setItem('ccs-realvoices', String(enabled ? '1' : '0'));
    if (!enabled) stop();
  }
  function isEnabled() { return enabled; }
  function getVoiceForCharacter(c) { return CHARACTER_VOICE[c] || null; }
  function init() {
    const saved = localStorage.getItem('ccs-realvoices');
    if (saved !== null) enabled = saved === '1';
    console.log(`[RealVoices] ${Object.keys(REAL_FILES).length} files - Premium single voice - Mobile: ${isMobile}`);
    ensureAudio();
    if (isMobile) {
      const unlockEvents = ['touchstart', 'touchend', 'click'];
      const unlockOnce = () => {
        unlockMobile();
        unlockEvents.forEach(ev => document.removeEventListener(ev, unlockOnce));
      };
      unlockEvents.forEach(ev => document.addEventListener(ev, unlockOnce, { once: true, passive: true }));
    }
  }
  return { init, playReal, stop, setEnabled, isEnabled, getVoiceForCharacter, findRealFile, unlockMobile, REAL_FILES, CHARACTER_VOICE };
})();
