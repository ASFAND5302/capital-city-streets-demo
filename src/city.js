/* ============================================================
   CAPITAL CITY STREETS — src/city.js
   Open-world free-roam mode. Grid-based city navigation:
   arrow keys move block-by-block, the Smart Glasses announce
   every intersection, and landmarks (POIs) are interactable.

   ALL city content lives in data/city.json — streets, avenues,
   districts, landmarks, prices, dialogue. Nothing here is story.

   Keys:
     ↑↓←→ / WASD  move      Enter/Space  interact at a landmark
     L  look around          M  set marker        N  navigate to marker
     X  clear marker         B  ride Bonnie (3 blocks per step)
     Esc  back to main menu
   ============================================================ */

const CityMode = (() => {
  const $ = sel => document.querySelector(sel);
  const CELL = 44;
  const BUILD = 'v5.18';   // open-world step 6: persistent optional quests
  const VOICE = { pitch: 1.1, rate: 1.15, slot: 1 }; // Smart Glasses voice
  const BONNIE = { pitch: 1.45, rate: 1.08, slot: 10, gender: 'female', _charId: 'bonnie' }; // Bonnie voice
  // Location-specific music: now each district and POI has its own music field in city.json
  // Fallback map for old saves or missing fields
  const DIST_MOOD_FALLBACK = { old_chapel: 'chapel', midtown: 'midtown', southside: 'southside',
                      harborfront: 'pier', garden: 'garden', industrial: 'industrial', upperhills: 'mansion' };
  const DIST_ARRIVE = { old_chapel: 'church', midtown: 'club', southside: 'south',
                        harborfront: 'harbor', garden: 'garden', industrial: 'industrial', upperhills: 'mansion' };
  // POI-specific arrival sounds
  const POI_ARRIVE = {
    safehouse: 'room', salena_apartment: 'radio', st_verity_church: 'church',
    pawnshop_ledger: 'radio', velvet_room: 'club', diner_blue_note: 'radio',
    movie_theater: 'mansion', basketball_court: 'court', corner_store: 'radio',
    bonnie_garage: 'boat', marlow_pier: 'harbor', fish_market: 'night',
    mansion: 'mansion', tess_workshop: 'industrial', carwash: 'rain', greenhouse: 'garden',
    payphone_rusty: 'radio', chapel_crypt: 'church', pier_locker: 'harbor',
    theater_seat9: 'mansion', greenhouse_bench: 'garden', precinct_9: 'precinct'
  };
  // v4.0 EACH AREA'S OWN SOUND: ambience bed per district + per landmark
  const DIST_AMB = { old_chapel: 'church', midtown: 'club', southside: 'radio',
                     harborfront: 'boat', garden: 'night', industrial: 'precinct', upperhills: 'mansion' };
  const DIST_OGA = { old_chapel: 'rain', midtown: 'city', southside: 'city',
                     harborfront: 'water', garden: 'night', industrial: 'construction', upperhills: 'night' };
  const POI_AMB = {
    safehouse: 'room', salena_apartment: 'radio', st_verity_church: 'church',
    pawnshop_ledger: 'radio', velvet_room: 'club', diner_blue_note: 'radio',
    movie_theater: 'radio', basketball_court: 'court', corner_store: 'radio',
    bonnie_garage: 'boat', marlow_pier: 'boat', fish_market: 'boat',
    mansion: 'mansion', tess_workshop: 'precinct', carwash: 'rain', greenhouse: 'night',
    payphone_rusty: 'radio', chapel_crypt: 'church', pier_locker: 'boat',
    theater_seat9: 'radio', greenhouse_bench: 'night', precinct_9: 'precinct'
  };
  // Hero's Call style radar: signature sound description per landmark
  const POI_SIG_DESC = {
    safehouse: 'a floorboard creak', salena_apartment: 'a music-box chime', st_verity_church: 'a distant bell',
    pawnshop_ledger: 'a cash drawer', velvet_room: 'bass through the walls', diner_blue_note: 'clinking plates',
    movie_theater: 'an old projector', basketball_court: 'a bouncing ball', corner_store: 'a shop bell',
    bonnie_garage: 'an idling engine', marlow_pier: 'a foghorn', fish_market: 'gulls and ropes',
    mansion: 'patrol boots', tess_workshop: 'a grinder', carwash: 'spraying water', greenhouse: 'rustling leaves',
    payphone_rusty: 'a dead-line hum', chapel_crypt: 'cold crypt air', pier_locker: 'a locker latch',
    theater_seat9: 'velvet seat springs', greenhouse_bench: 'a creaking bench',
    precinct_9: 'a radio squawk'
  };

  function getDistrictMusic(d) {
    if (!d) return 'noir';
    return d.music || DIST_MOOD_FALLBACK[d.id] || 'midtown';
  }
  function getPoiMusic(p) {
    if (!p) return null;
    return p.music || null;
  }

  let city = null;
  let active = false;
  let citySession = 0;
  let gotoPage = 0;
  let locationMenu = null;
  let questMenu = null;
  let visited = new Set(), starterGranted = false;
  let conversations = Object.create(null);
  let restoreNotice = '', saveHealthy = true;
  let pos = { x: 0, y: 0 };
  let riding = false;
  let marker = null;
  let lastDistrict = null;
  let history = [];        // breadcrumb trail of visited intersections
  let moveCount = 0;
  let gotoActive = false;  // Go-to landmark menu listening for a number key
  let gotoOptions = [];
  let facing = { x: 0, y: 1 };   // last movement direction (grid units)
  let view3d = false;
  let spatialOn = true;
  let lastCaptionAt = 0;
  let stepSide = -1;             // alternating footstep pan

  /* ---------- loading ---------- */
  async function loadCity() {
    // Bad editor overrides must not strand the player in a broken world.
    try {
      const override = localStorage.getItem('ccs-data:city.json');
      if (override) return validateCity(JSON.parse(override));
    } catch (e) { console.warn('[City] Ignoring invalid city override:', e.message); }
    const res = await fetch('data/city.json');
    if (!res.ok) throw new Error('City data could not be loaded.');
    return validateCity(await res.json());
  }

  /* ---------- helpers ---------- */
  function validateCity(data) {
    const fail = message => { throw new Error('Invalid city map: ' + message); };
    if (!data || !Number.isInteger(data.gridSize) || data.gridSize < 1) fail('grid size');
    const n = data.gridSize;
    const point = p => p && Number.isInteger(p.x) && Number.isInteger(p.y) &&
      p.x >= 0 && p.y >= 0 && p.x < n && p.y < n;
    for (const key of ['streets', 'avenues']) {
      if (!Array.isArray(data[key]) || data[key].length !== n ||
          data[key].some(name => typeof name !== 'string' || !name.trim())) fail(key);
    }
    if (!point(data.start)) fail('starting position');
    if (!Array.isArray(data.districts) || !data.districts.length) fail('districts');
    const ids = new Set();
    for (const d of data.districts) {
      if (!d || !d.id || !d.name || ids.has(d.id) ||
          !point({ x: d.x0, y: d.y0 }) || !point({ x: d.x1, y: d.y1 }) ||
          d.x0 > d.x1 || d.y0 > d.y1) fail('district bounds or identity');
      ids.add(d.id);
    }
    // Each road intersection must belong to exactly one district.
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const count = data.districts.filter(d => x >= d.x0 && x <= d.x1 && y >= d.y0 && y <= d.y1).length;
      if (count !== 1) fail('district gap or overlap at ' + x + ',' + y);
    }
    if (!Array.isArray(data.pois)) fail('landmarks');
    ids.clear();
    const npcIds = new Set();
    const validId = id => typeof id === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(id) && !['constructor','prototype'].includes(id);
    const occupied = new Set();
    for (const p of data.pois) {
      if (!point(p) || !p.id || !p.name || ids.has(p.id) || occupied.has(p.x + ',' + p.y)) fail('landmark placement or identity');
      ids.add(p.id); occupied.add(p.x + ',' + p.y);
      if (p.npc) {
        const npc = p.npc;
        if (!validId(npc.id) || npcIds.has(npc.id) || !npc.name || typeof npc.greeting !== 'string' ||
            typeof npc.repeatGreeting !== 'string' || !Array.isArray(npc.topics) || !npc.topics.length || npc.topics.length > 8) fail('NPC identity or topics');
        npcIds.add(npc.id);
        const topicIds = new Set();
        for (const t of npc.topics) {
          if (!validId(t.id) || topicIds.has(t.id) || typeof t.label !== 'string' || typeof t.text !== 'string' || typeof t.repeatText !== 'string') fail('NPC topic');
          if (t.condition != null && (typeof t.condition !== 'object' || Array.isArray(t.condition))) fail('NPC topic condition');
          topicIds.add(t.id);
          const branches = new Set();
          if (t.variants != null && !Array.isArray(t.variants)) fail('NPC variants');
          for (const v of t.variants || []) {
            if (!validId(v.id) || v.id === 'default' || branches.has(v.id) || !v.condition || typeof v.condition !== 'object' || Array.isArray(v.condition) || typeof v.text !== 'string' || typeof v.repeatText !== 'string') fail('NPC response branch');
            branches.add(v.id);
          }
        }
      }
    }
    if (data.quests != null && !Array.isArray(data.quests)) fail('quest list');
    const questIds = new Set();
    for (const q of data.quests || []) {
      if (!validId(q.id) || questIds.has(q.id) || !q.title || !q.summary || !q.giverName || !ids.has(q.giver) ||
          !Number.isFinite(q.rewardCC) || q.rewardCC < 0 || typeof q.acceptText!=='string' || typeof q.completeText!=='string' ||
          !Array.isArray(q.objectives) || !q.objectives.length) fail('quest definition');
      questIds.add(q.id); const objectiveIds = new Set();
      for (const o of q.objectives) {
        if (!validId(o.id) || objectiveIds.has(o.id) || !ids.has(o.poi) || !o.label || typeof o.text!=='string') fail('quest objective');
        objectiveIds.add(o.id);
      }
    }
    return data;
  }
  const N = () => city.gridSize;
  function inBounds(p) {
    return !!p && Number.isInteger(p.x) && Number.isInteger(p.y) &&
      p.x >= 0 && p.y >= 0 && p.x < N() && p.y < N();
  }
  function intersectionName(x, y) {
    return `${city.avenues[x]} Ave & ${city.streets[y]} St`;
  }
  function districtAt(x, y) {
    return city.districts.find(d => x >= d.x0 && x <= d.x1 && y >= d.y0 && y <= d.y1) || null;
  }
  function poiAt(x, y) {
    return city.pois.find(p => p.x === x && p.y === y) || null;
  }
  /* Compass direction from the player to a target tile. */
  function dirTo(tx, ty) {
    const dx = tx - pos.x, dy = ty - pos.y;
    const parts = [];
    if (dy !== 0) parts.push(dy < 0 ? 'north' : 'south');
    if (dx !== 0) parts.push(dx > 0 ? 'east' : 'west');
    return parts.join('-') || 'right here';
  }
  const distTo = (tx, ty) => Math.abs(tx - pos.x) + Math.abs(ty - pos.y);
  function say(text, voice) {
    caption(text);
    TTS.interrupt(text, voice || VOICE);
  }
  // v5.3 INSTANT KEYS: throttled speech for rapid movement — holding an
  // arrow key moves fast but only announces ~6x/sec + the final block.
  function sayNav(text, voice) {
    caption(text);
    try {
      if (typeof TTS !== 'undefined' && TTS.sayNav) TTS.sayNav(text, voice || VOICE);
      else TTS.interrupt(text, voice || VOICE);
    } catch (e) {}
  }
  function caption(text) {
    const cap = $('#city-caption');
    lastCaptionAt = Date.now();
    cap.textContent = text;
    cap.classList.remove('flash'); void cap.offsetWidth; cap.classList.add('flash');
  }

  /* ---------- HUD ---------- */
  function paintHUD() {
    const s = Economy.state;
    $('#city-loc').textContent = '📍 ' + intersectionName(pos.x, pos.y);
    $('#city-cc').textContent = `🪙 ${s.cc.toLocaleString()} CC`;
    $('#city-health-fill').style.width = Math.max(0, (s.health / s.maxHealth) * 100) + '%';
    const ride = $('#city-ride');
    ride.hidden = !riding;
    const mk = $('#city-marker-chip');
    mk.hidden = !marker;
    if (marker) mk.textContent = `🎯 Marker: ${intersectionName(marker.x, marker.y)}`;
  }

  /* ---------- SVG world ---------- */
  function buildWorld() {
    const world = $('#city-world');
    const size = N() * CELL;
    let svg = '';

    // base
    svg += `<rect x="0" y="0" width="${size}" height="${size}" fill="#191926"/>`;

    // district tints + names (bright, readable)
    for (const d of city.districts) {
      const x = d.x0 * CELL, y = d.y0 * CELL;
      const w = (d.x1 - d.x0 + 1) * CELL, h = (d.y1 - d.y0 + 1) * CELL;
      svg += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${d.color}" opacity="0.9" stroke="#565d86" stroke-width="1.5"/>`;
      svg += `<text x="${x + w / 2}" y="${y + 20}" text-anchor="middle" font-size="15" font-weight="bold" fill="#c9c2e8" letter-spacing="3" opacity="0.95">${d.name.toUpperCase()}</text>`;
    }

    // street grid (lines through cell centers) — bright lanes
    for (let i = 0; i < N(); i++) {
      const c = i * CELL + CELL / 2;
      const major = i % 5 === 0;
      const wcol = major ? '#9aa2cc' : '#5d648c';
      const w = major ? 5 : 2.5;
      svg += `<line x1="${c}" y1="0" x2="${c}" y2="${size}" stroke="${wcol}" stroke-width="${w}"/>`;
      svg += `<line x1="0" y1="${c}" x2="${size}" y2="${c}" stroke="${wcol}" stroke-width="${w}"/>`;
    }

    // POIs — glow halo + big icon + white label
    for (const p of city.pois) {
      const cx = p.x * CELL + CELL / 2, cy = p.y * CELL + CELL / 2;
      svg += `<circle cx="${cx}" cy="${cy}" r="17" fill="#f5b942" opacity="0.22"/>`;
      svg += `<text x="${cx}" y="${cy + 8}" text-anchor="middle" font-size="26">${p.icon}</text>`;
      svg += `<text x="${cx}" y="${cy + 24}" text-anchor="middle" font-size="9" font-weight="bold" fill="#ffffff">${p.name}</text>`;
    }

    // marker (hidden until set)
    svg += `<g id="city-marker" style="display:none">
      <path d="M0,-10 L8,0 L0,10 L-8,0 Z" fill="#7fd4ff" stroke="#fff" stroke-width="1.5"/>
    </g>`;

    // player: gold dot with Smart Glasses glint
    svg += `<g id="city-player">
      <circle r="13" fill="none" stroke="#f5b942" stroke-width="2" opacity="0.45">
        <animate attributeName="r" values="13;20;13" dur="2.2s" repeatCount="indefinite"/>
        <animate attributeName="opacity" values="0.45;0;0.45" dur="2.2s" repeatCount="indefinite"/>
      </circle>
      <circle r="9" fill="#f5b942" stroke="#0c0c12" stroke-width="2"/>
      <rect x="-5" y="-4" width="10" height="3" rx="1.5" fill="#0c0c12"/>
    </g>`;

    world.innerHTML = svg;
  }

  function paintWorld(animated = true) {
    const world = $('#city-world');
    world.style.transition = animated ? 'transform .18s ease' : 'none';
    world.style.transform = `translate(${360 - (pos.x * CELL + CELL / 2)}px, ${270 - (pos.y * CELL + CELL / 2)}px)`;

    const player = $('#city-player');
    player.style.transition = animated ? 'transform .18s ease' : 'none';
    player.style.transform = `translate(${pos.x * CELL + CELL / 2}px, ${pos.y * CELL + CELL / 2}px)`;

    const mk = $('#city-marker');
    if (marker) {
      mk.style.display = '';
      mk.setAttribute('transform', `translate(${marker.x * CELL + CELL / 2}, ${marker.y * CELL + CELL / 2})`);
    } else mk.style.display = 'none';
  }

  /* ---------- narration - location-specific music vibe ---------- */
  let lastPoiId = null;
  let lastSigPoi = null;
  /* v4.0: every district and landmark gets its own ambience bed */
  function applyAreaSound(d, poi) {
    const amb = (poi && POI_AMB[poi.id]) || (d && DIST_AMB[d.id]) || 'night';
    try { if (typeof Music !== 'undefined') Music.setAmb(amb); } catch (e) {}
    try {
      if (typeof OGAudio !== 'undefined' && OGAudio.isEnabled()) {
        OGAudio.playAmbient((d && DIST_OGA[d.id]) || 'night');
      }
    } catch (e) {}
  }
  function describeMove(dirWord, wrongWay, edgeNote) {
    const d = districtAt(pos.x, pos.y);
    const poi = poiAt(pos.x, pos.y);
    let line = `${dirWord} — ${intersectionName(pos.x, pos.y)}.`;
    if (!saveHealthy) line += ' Saving unavailable; current progress is session-only.';

    // District change -> play district's own music vibe
    if (lastDistrict && d && d.id !== lastDistrict.id) {
      line += ` Entering ${d.name}. ${d.ambience}`;
      SFX.play('chapter');
      const dm = getDistrictMusic(d);
      Music.play(dm);
      try { Music._lastMood = dm; } catch (e) {}
      Music.arrive(DIST_ARRIVE[d.id] || 'night');
      applyAreaSound(d, poi);
      console.log(`[City] District vibe: ${d.name} -> music ${dm}`);
    }
    lastDistrict = d;

    // POI-specific music: when you arrive on a landmark, its own vibe takes over
    if (poi) {
      const poiMusic = getPoiMusic(poi);
      if (poiMusic && lastPoiId !== poi.id) {
        // New POI - switch to its unique vibe
        Music.play(poiMusic);
        try { Music._lastMood = poiMusic; } catch (e) {}
        const arriveSound = POI_ARRIVE[poi.id] || DIST_ARRIVE[d?.id] || 'room';
        Music.arrive(arriveSound);
        applyAreaSound(d, poi);
        console.log(`[City] POI vibe: ${poi.name} -> music ${poiMusic} + arrive ${arriveSound}`);
      }
      lastPoiId = poi.id;
      line += ` ${poi.name} is here — press Enter. Its own ${poi.music || getDistrictMusic(d)} vibe is playing.`;
      SFX.play('arrive');
    } else {
      // Left POI - go back to district music if we were on POI before
      if (lastPoiId !== null) {
        const dm = getDistrictMusic(d);
        Music.play(dm);
        try { Music._lastMood = dm; } catch (e) {}
        applyAreaSound(d, null);
        console.log(`[City] Left POI, back to district: ${d?.name} -> ${dm}`);
      }
      lastPoiId = null;
    }

    if (wrongWay) line += ' Note: that step takes you farther from your marker.';
    if (edgeNote) line += edgeNote;

    // v4.0 Hero's Call radar: nearest landmark signature within 2 blocks
    if (!poi) {
      let best = null, bestD = 99;
      for (const p of city.pois) {
        const dd = distTo(p.x, p.y);
        if (dd > 0 && dd <= 2 && dd < bestD) { best = p; bestD = dd; }
      }
      if (best && best.id !== lastSigPoi) {
        lastSigPoi = best.id;
        try { Music.arrive(POI_ARRIVE[best.id] || 'night'); } catch (e) {}
        line += ` You hear ${POI_SIG_DESC[best.id] || 'something'} — ${best.name}, ${bestD} block${bestD > 1 ? 's' : ''} ${dirTo(best.x, best.y)}.`;
      } else if (!best) lastSigPoi = null;
    } else lastSigPoi = poi.id;

    // Occasional street flavor — the city talking to itself.
    moveCount++;
    if (!poi && d && d.flavor && d.flavor.length && moveCount % 4 === 0) {
      line += ' ' + d.flavor[Math.floor(Math.random() * d.flavor.length)];
    }

    if (marker) line += ' ' + markerStatus();
    sayNav(line, riding ? BONNIE : VOICE);
    if (marker && marker.x === pos.x && marker.y === pos.y) {
      marker = null; saveState(); stopBeacon(); paintHUD(); City3D.setMarker(null);
      const session = citySession, reachedX = pos.x, reachedY = pos.y;
      setTimeout(() => {
        if (active && session === citySession && !marker && pos.x === reachedX && pos.y === reachedY)
          say('You have reached your marker. Marker cleared.', riding ? BONNIE : VOICE);
      }, 1600);
    }
  }

  // The shipped map is an open intersection grid, with no blocked roads.
  // Give cardinal legs, not a diagonal instruction that cannot be followed.
  function routeTo(tx, ty) {
    const legs = [];
    const dy = ty - pos.y, dx = tx - pos.x;
    if (dy) legs.push({ dx: 0, dy: Math.sign(dy), steps: Math.abs(dy), direction: dy < 0 ? 'north' : 'south', x: pos.x, y: ty });
    if (dx) legs.push({ dx: Math.sign(dx), dy: 0, steps: Math.abs(dx), direction: dx < 0 ? 'west' : 'east', x: tx, y: ty });
    return legs;
  }
  const blocks = n => `${n} block${n === 1 ? '' : 's'}`;
  function destinationName() {
    const p = marker && poiAt(marker.x, marker.y);
    return p ? p.name : 'your marker';
  }
  function markerStatus(full = false) {
    if (!marker) return 'No destination selected. Press G to choose a landmark.';
    const legs = routeTo(marker.x, marker.y), name = destinationName();
    if (!legs.length) return `You are at ${name}. ` + (poiAt(pos.x, pos.y) ? 'Press Enter to interact.' : 'Press X to clear the marker.');
    const first = legs[0];
    let line = `Destination: ${name}. ${blocks(distTo(marker.x, marker.y))} away. Next: ${first.direction} for ${blocks(first.steps)}`;
    if (full) {
      line += ` to ${intersectionName(first.x, first.y)}`;
      if (legs[1]) line += `, then ${legs[1].direction} for ${blocks(legs[1].steps)}`;
    }
    return line + '.';
  }
  function availableDirections() {
    return [[0,-1,'north'],[1,0,'east'],[0,1,'south'],[-1,0,'west']]
      .filter(([dx,dy]) => inBounds({x:pos.x+dx,y:pos.y+dy})).map(v => v[2]);
  }
  function nearbyDescription(p, dist) {
    return dist === 0 ? `${p.name}, here; press Enter to interact` : `${p.name}, ${blocks(dist)} ${dirTo(p.x,p.y)}`;
  }
  function navigationHelp() {
    say('City navigation help. North is Up or W; east is Right or D; south is Down or S; west is Left or A. ' +
      'These compass directions stay the same in both map and 3D views. L describes your location and nearest landmarks. ' +
      'P or E scans nearby landmarks; K lists this district. G opens destinations: use the printed letters or numbers, brackets or Page Up and Page Down to change page, 0 or Escape to cancel. ' +
      'N gives the selected route, one cardinal direction at a time. Y toggles beacon reminders after you move. X clears the destination; M marks your current intersection. ' +
      'Enter or Space opens a location menu without spending money. There, 1 inspects, 2 performs the labeled action, 3 talks where an NPC is present, 4 opens quests where offered, and 0 or Escape leaves. Q opens the quest journal; J includes quest progress. Inside a conversation, 0 or Escape returns to the location menu. B toggles Bonnie: up to three blocks, stopping at landmarks, navigation turns, markers and district boundaries. Route distances count blocks, not key presses. ' +
      'Backspace retraces your trail; U reads it. C switches 3D and map; O toggles spatial sound. J is the journal; I is inventory. R replays; T toggles voice; H toggles contrast. Escape returns to the menu. Question mark repeats this help.');
  }

  function lookAround() {
    const d = districtAt(pos.x, pos.y);
    let line = `${intersectionName(pos.x, pos.y)}, ${d ? d.name : 'the city'}. ${d ? d.ambience : ''}`;
    const nearest = city.pois
      .map(p => ({ p, dist: distTo(p.x, p.y) }))
      .sort((a, b) => a.dist - b.dist).slice(0, 3);
    const here = poiAt(pos.x,pos.y);
    if (here) line += ` ${here.name} is here. Press Enter to interact.`;
    line += ` Roads continue ${availableDirections().join(', ')}.`;
    if (marker) line += ' ' + markerStatus(true);
    line += ' Nearest landmarks: ' + nearest.map(({ p, dist }) =>
      nearbyDescription(p, dist)).join('. ') + '.';
    say(line);
  }

  /* Echo-ping sonar: pings audibly toward the nearest landmark
     (stereo pan = direction) and lists what's in range. */
  function echoPing() {
    const range = city.sonarRange || 7;
    const near = city.pois
      .map(p => ({ p, dist: distTo(p.x, p.y) }))
      .filter(o => o.dist > 0 && o.dist <= range)
      .sort((a, b) => a.dist - b.dist).slice(0, 3);
    if (!near.length) {
      SFX.panPing(0);
      say('Sonar ping. Open streets — no landmarks in range.');
      return;
    }
    const dx = near[0].p.x - pos.x;
    // Spatial ping FROM the landmark itself; stereo fallback if 3D audio off.
    if (spatialOn && Audio3D.pingAt(near[0].p.x, near[0].p.y)) {
      // pinged in 3D
    } else {
      SFX.panPing(Math.max(-1, Math.min(1, dx / 6)));
    }
    say('Sonar: ' + near.map(({ p, dist }) =>
      nearbyDescription(p, dist)).join('. ') + '.');
  }

  /* Full guide to the district you're standing in. */
  function districtGuide() {
    const d = districtAt(pos.x, pos.y);
    if (!d) return say('You are between districts.');
    const list = city.pois.filter(p =>
      p.x >= d.x0 && p.x <= d.x1 && p.y >= d.y0 && p.y <= d.y1);
    if (!list.length) return say(`${d.name} has no landmarks yet.`);
    SFX.play('ping');
    say(`${d.name} guide. ` + list.map(p =>
      nearbyDescription(p, distTo(p.x,p.y))).join('. ') + '.');
  }

  /* Go-to menu: hear a numbered landmark list, press its number. */
  function announceGoto() {
    const pages = Math.max(1, Math.ceil(city.pois.length / 9));
    gotoPage = (gotoPage + pages) % pages;
    gotoOptions = city.pois.slice(gotoPage * 9, gotoPage * 9 + 9);
    const letters = 'ABCDEFGHI';
    say(`Go to. Page ${gotoPage + 1} of ${pages}. ` +
      gotoOptions.map((p, i) => `${letters[i]} or ${i + 1} for ${p.name}${visited.has(p.id) ? ', visited' : ''}, ${distTo(p.x,p.y) === 0 ? "here" : blocks(distTo(p.x,p.y)) + " " + dirTo(p.x,p.y)}`).join('. ') +
      '. Use right bracket or Page Down for next page, left bracket or Page Up for previous. Press 0 or Escape to cancel.');
  }
  function openGoto() {
    if (gotoActive) { gotoActive = false; return say('Go-to cancelled.'); }
    gotoActive = true; gotoPage = 0;
    SFX.play('ping'); announceGoto();
  }
  function pickGoto(n) {
    const p = gotoOptions[n - 1];
    if (!p) return say('No landmark on that number.');
    gotoActive = false;
    marker = { x: p.x, y: p.y };
    saveState(); paintHUD(); City3D.setMarker(marker);
    SFX.play('success');
    say(`Marker set on ${p.name}. ${markerStatus(true)} Press N to repeat the route; Y for beacon reminders.`);
  }

  /* Where have you been — the last five intersections. */
  function breadcrumbs() {
    if (history.length < 2) return say('You have barely moved. No trail yet.');
    const trail = history.slice(-6, -1).reverse()
      .map(h => intersectionName(h.x, h.y));
    say('Your trail, newest first: ' + trail.join('. ') + '.');
  }

  /* v4.0: living open world — small street encounters while roaming */
  const ENCOUNTERS = [
    { text: 'A dropped wallet by the curb. Finder\u2019s keepers: 45 CC.', fx: { cc: 45 }, sfx: 'coin' },
    { text: 'A street kid bumps past you, laughing. Your pocket feels lighter. Minus 30 CC.', fx: { cc: -30 }, sfx: 'fail' },
    { text: 'A stray dog walks one block with you, then stands guard over your shadow. You feel better.', fx: { health: 10 }, sfx: 'success' },
    { text: 'Two old men argue about the Mayor on a stoop. You catch a rumor: the precinct washes money through its own evidence room.', fx: null, sfx: 'tick' },
    { text: 'You find a quiet doorway, breathe, and roll your shoulders. Health up.', fx: { health: 15 }, sfx: 'success' },
    { text: 'Rain starts tapping the awnings. The whole block smells like iron and rain.', fx: null, sfx: null },
    { text: 'A flower seller whispers as you pass: Salena hid five dead drops around this city. Sonar and the district guide will find them.', fx: null, sfx: 'tick' },
    { text: 'A blind street musician plays something like Mama\u2019s song. You tip 20 CC and stand straighter. Health up.', fx: { cc: -20, health: 10 }, sfx: 'coin' },
    { text: 'You catch a lucky coin bouncing off a parking meter. Sixty CC, no owner in earshot.', fx: { cc: 60 }, sfx: 'coin' },
    { text: 'A drunk thug swings at the dark and finds only your shoulder. You slip away, sore but wiser.', fx: { health: -10 }, sfx: 'fail' },
    { text: 'Blackout! One whole block goes dark. In the confusion you slip your tail. Heat down.', fx: { heat: -1 }, sfx: 'tick' },
    { text: 'Kids playing stickball use you as home base. Safe! You laugh for the first time all night.', fx: { health: 5 }, sfx: 'success' },
    { text: 'A hooded informant sells you a precinct rumor for 40 CC: the night ledger moves at midnight.', fx: { cc: -40 }, sfx: 'tick' },
    { text: 'You spot the Mirror Mugger working the crowd — you memorize his limp for the bounty board at Precinct 9.', fx: { setFlag: 'bounty_mug' }, sfx: 'tick' },
    { text: 'You smell lamp oil and hear running feet — the Dock Arsonist, just ahead of the flames. Precinct 9 pays for him.', fx: { setFlag: 'bounty_arson' }, sfx: 'tick' },
    { text: 'A velvet glove brushes your pocket and misses — the Velvet Pickpocket. You log the face for Precinct 9.', fx: { setFlag: 'bounty_pick' }, sfx: 'tick' },
  ];
  let lastEncMove = 0;
  function maybeEncounter() {
    if (moveCount - lastEncMove < 6) return;
    if (Math.random() > 0.35) return;
    lastEncMove = moveCount;
    const enc = ENCOUNTERS[Math.floor(Math.random() * ENCOUNTERS.length)];
    const session = citySession;
    setTimeout(() => {
      if (!active || session !== citySession || locationMenu || gotoActive || questMenu) return;
      try { if (enc.fx) { Economy.apply(enc.fx); saveState(); } } catch (e) {}
      try { if (enc.sfx) SFX.play(enc.sfx); } catch (e) {}
      try { paintHUD(); } catch (e) {}
      say(enc.text);
    }, 2200);
  }

  function move(dx, dy) {
    const step = riding ? 3 : 1;
    let nx = pos.x, ny = pos.y;
    // Ride up to three connected intersections, but stop at the first landmark,
    // marker or new district so an important stop is never silently skipped.
    const originDistrict = districtAt(pos.x, pos.y);
    for (let i = 0; i < step; i++) {
      const next = { x: nx + dx, y: ny + dy };
      if (!inBounds(next)) break;
      nx = next.x; ny = next.y;
      const nextDistrict = districtAt(nx, ny);
      const routeTurn = marker && ((dx !== 0 && nx === marker.x) || (dy !== 0 && ny === marker.y));
      if (poiAt(nx, ny) || routeTurn || (marker && marker.x === nx && marker.y === ny) ||
          nextDistrict?.id !== originDistrict?.id) break;
    }
    if (nx === pos.x && ny === pos.y) {
      // GHLT MOVE - edge of city, halki awaz for wrong
      try {
        if (typeof OGAudio !== 'undefined' && OGAudio.isEnabled()) {
          OGAudio.playRealSFX('wrong');
        } else {
          SFX.play('fail');
        }
      } catch (e) { SFX.play('fail'); }
      const attempted = dx < 0 ? 'west' : dx > 0 ? 'east' : dy < 0 ? 'north' : 'south';
      say(`Cannot go ${attempted}: edge of the mapped city. You remain at ${intersectionName(pos.x,pos.y)}. Roads continue ${availableDirections().join(', ')}.`);
      return;
    }
    const dirWord = { '0,-1': 'Heading north', '0,1': 'Heading south', '-1,0': 'Heading west', '1,0': 'Heading east' }[`${dx},${dy}`] || 'Moving';
    const before = marker ? distTo(marker.x, marker.y) : null;
    pos.x = nx; pos.y = ny;
    facing = { x: dx, y: dy };
    const after = marker ? distTo(marker.x, marker.y) : null;
    const wrongWay = before !== null && after > before;
    history.push({ x: pos.x, y: pos.y });
    if (history.length > 30) history.shift();
    paintWorld(); paintHUD(); saveState();
    City3D.setPlayer(pos.x, pos.y, facing.x, facing.y);
    if (!view3d) Audio3D.updateListener(pos.x, pos.y, facing.x, facing.y);
    if (riding) {
      SFX.play('tick');
      try { if (typeof OGAudio !== 'undefined') OGAudio.stopFootsteps(); } catch (e) {}
    } else {
      stepSide = -stepSide;
      const d = districtAt(pos.x, pos.y);
      // BLIND-FRIENDLY: Realistic footstep sounds from Mixkit/OGA CC0 (real recorded)
      try {
        if (typeof Realistic !== 'undefined' && Realistic.isEnabled()) {
          // Choose footstep surface based on district for realism
          let surface = 'concrete';
          if (d) {
            if (d.id === 'harborfront' || d.id === 'industrial') surface = 'stone';
            else if (d.id === 'old_chapel' || d.id === 'upperhills' || d.id === 'garden') surface = 'grass';
            else if (d.id === 'midtown') surface = 'concrete';
          }
          Realistic.playFootstep(surface);
          console.log(`[City] Realistic footstep: ${surface} from Mixkit/OGA`);
          // Ambient city life based on district
          if (moveCount % 8 === 0 && d) {
            if (d.id === 'midtown') Realistic.playCityAmbience('city');
            else if (d.id === 'industrial') Realistic.play('city_traffic');
            else if (d.id === 'harborfront') Realistic.playCityAmbience('rain');
          }
        } else if (typeof OGAudio !== 'undefined' && OGAudio.isEnabled()) {
          // Fallback to OGA
          if (d && (d.id === 'harborfront' || d.id === 'industrial')) {
            OGAudio.playRealSFX('step_wet');
          } else if (d && (d.id === 'old_chapel' || d.id === 'upperhills')) {
            OGAudio.playRealSFX('step_wood');
          } else {
            OGAudio.playRealSFX('step');
          }
          if (moveCount % 8 === 0 && d) {
            if (d.id === 'midtown') OGAudio.playAmbient('city');
            else if (d.id === 'industrial') OGAudio.playAmbient('construction');
            else if (d.id === 'harborfront') OGAudio.playAmbient('water');
            else if (d.id === 'southside') OGAudio.playAmbient('machine');
          }
        } else if (typeof Spatial !== 'undefined' && Spatial.isEnabled()) {
          Spatial.footstep();
        } else {
          SFX.play('step', stepSide * 0.45);
        }
      } catch (e) {
        if (typeof Spatial !== 'undefined' && Spatial.isEnabled()) Spatial.footstep();
        else SFX.play('step', stepSide * 0.45);
      }
    }
    const edges = [];
    if (pos.x === 0) edges.push('west');
    if (pos.x === N() - 1) edges.push('east');
    if (pos.y === 0) edges.push('north');
    if (pos.y === N() - 1) edges.push('south');
    const edgeNote = edges.length ? ` You are at the ${edges.join(' and ')} edge of the mapped city.` : '';
    describeMove(dirWord, wrongWay, edgeNote);
    maybeEncounter();
  }

  /* ---------- location menus: inspect first, act explicitly, leave safely ---------- */
  const BOUNTIES = [
    { flag: 'bounty_mug', pay: 200, name: 'the Mirror Mugger' },
    { flag: 'bounty_arson', pay: 300, name: 'the Dock Arsonist' },
    { flag: 'bounty_pick', pay: 250, name: 'the Velvet Pickpocket' },
  ];
  function locationAction(poi) {
    const a = poi.action || {}, state = Economy.state;
    const result = { label: a.label || 'Listen here', available: true, reason: '' };
    if (a.type === 'heal') {
      result.label = a.label || 'Rest and restore health — free';
      if (state.health >= state.maxHealth) { result.available = false; result.reason = 'Your health is already full. Rest is free when you need it.'; }
    } else if (a.type === 'buff') {
      result.label = `${a.label || 'Buy a meal'} — ${a.cost} CC, up to ${a.health || 0} health`;
      if (!Number.isFinite(a.cost) || a.cost < 0) { result.available = false; result.reason = 'This service has no valid price and cannot be purchased.'; }
      else if (state.cc < a.cost) { result.available = false; result.reason = `You have ${state.cc} CC; you need ${a.cost} CC. No money has been taken.`; }
      else if (state.health >= state.maxHealth && state.flags[a.flag]) { result.available = false; result.reason = 'Your health is full and this meal benefit is already recorded. No purchase is needed.'; }
    } else if (a.type === 'cache') {
      result.label = state.flags['cache_' + poi.id] ? 'Revisit the searched cache — no new reward' : 'Search the dead drop — one-time reward';
    } else if (a.type === 'bounty') {
      const due = BOUNTIES.filter(b => state.flags[b.flag] && !state.flags[b.flag + '_paid']);
      result.label = `Collect reported bounties — ${due.reduce((sum,b) => sum+b.pay,0)} CC available`;
      if (!due.length) { result.available = false; result.reason = BOUNTIES.every(b => state.flags[b.flag + '_paid']) ? 'All three bounties have already been paid. No further reward is available.' : 'No unpaid sightings are on file. Spot wanted faces while roaming, then return.'; }
    } else if (a.type !== 'talk') {
      result.available = false; result.reason = 'No service is available here. You can still inspect the location or leave.';
    }
    return result;
  }
  /* ---------- optional quests: data-driven, explicit actions, atomic reward receipt ---------- */
  const questList = () => city.quests || [];
  function questRecord(q) {
    const raw = Economy.state.quests?.[q.id];
    if (!raw || typeof raw!=='object' || Array.isArray(raw)) return {status:'available',done:[],rewardPaid:false};
    if (raw.rewardPaid===true || raw.status==='completed') return {status:'completed',done:q.objectives.map(o=>o.id),rewardPaid:true};
    if (raw.status!=='active') return {status:'available',done:[],rewardPaid:false};
    const present = new Set(Array.isArray(raw.done) ? raw.done : []), done=[];
    for (const o of q.objectives) { if (!present.has(o.id)) break; done.push(o.id); }
    return {status:'active',done,rewardPaid:false};
  }
  function questTarget(q) {
    const record = questRecord(q);
    return record.status==='active' && record.done.length<q.objectives.length ? q.objectives[record.done.length].poi : q.giver;
  }
  function questSummary(q) {
    const record = questRecord(q);
    if (record.status==='completed') return `${q.title}: completed. ${q.rewardCC} CC reward already recorded; no repeat payout.`;
    if (record.status==='available') return `${q.title}: not accepted. Offered by ${q.giverName} at ${city.pois.find(p=>p.id===q.giver).name}. Completion reward ${q.rewardCC} CC.`;
    const next = q.objectives[record.done.length];
    return `${q.title}: ${record.done.length} of ${q.objectives.length} checks recorded. ` +
      (next ? `Next: ${next.label}.` : `Ready to turn in. Return to ${q.giverName} at ${city.pois.find(p=>p.id===q.giver).name} for ${q.rewardCC} CC.`);
  }
  function questActionStatus(q) {
    const record = questRecord(q), here = poiAt(pos.x,pos.y)?.id;
    if (record.status==='completed') return {available:false,label:'Completed — reward already paid',reason:'This quest is complete. No repeat reward is available.'};
    if (record.status==='available') return {available:here===q.giver,label:`Accept ${q.title} — ${q.rewardCC} CC on completion`,reason:`Accept this optional job from ${q.giverName} at ${city.pois.find(p=>p.id===q.giver).name}. Nothing is accepted by inspecting or tracking it.`};
    const next = q.objectives[record.done.length];
    if (next) return {available:here===next.poi,label:'Record check: '+next.label,reason:`Next: ${next.label}. Earlier visits, conversations and cache searches do not count as this explicit quest check.`};
    return {available:here===q.giver,label:`Turn in report — receive ${q.rewardCC} CC once`,reason:`Both checks are recorded. Return to ${q.giverName} to turn in the report.`};
  }
  function locationQuests() {
    const here = poiAt(pos.x,pos.y)?.id;
    return questList().filter(q=>q.giver===here || (questRecord(q).status==='active' && q.objectives.some(o=>o.poi===here)));
  }
  function questFeedback(text) {
    $('#city-quest-result').textContent = text;
    say(text + (!saveHealthy ? ' Saving unavailable: this quest change is session-only until storage works again.' : '') + ' Q or 0 or Escape closes this quest panel.');
  }
  function runQuestAction(id) {
    if (!active || !questMenu) return;
    const q = questList().find(q=>q.id===id); if (!q) return;
    const status = questActionStatus(q), record = questRecord(q);
    if (!status.available) { questFeedback(status.reason); return; }
    if (!Economy.state.quests || typeof Economy.state.quests!=='object' || Array.isArray(Economy.state.quests)) Economy.state.quests={};
    let text;
    if (record.status==='available') {
      Economy.state.quests[q.id] = {status:'active',done:[],rewardPaid:false};
      Economy.state.trackedQuest=q.id;
      text=q.acceptText + ' Quest accepted. Open Q for objectives and Track next destination.';
    } else if (record.done.length<q.objectives.length) {
      const next=q.objectives[record.done.length];
      Economy.state.quests[q.id]={...record,done:[...record.done,next.id]};
      text=next.text + ' ' + questSummary(q);
    } else {
      // Install the receipt before applying CC, then save both in one record.
      Economy.state.quests[q.id]={status:'completed',done:q.objectives.map(o=>o.id),rewardPaid:true};
      if (Economy.state.trackedQuest===q.id) Economy.state.trackedQuest=null;
      Economy.apply({cc:q.rewardCC});
      text=q.completeText + ` Paid ${q.rewardCC} CC once. Balance ${Economy.state.cc} CC.`;
    }
    saveState(); paintHUD(); renderQuestPanel(); focusQuest(questMenu.index,false); questFeedback(text);
  }
  function trackQuest(id) {
    if (!active || !questMenu) return;
    const q=questList().find(q=>q.id===id); if (!q) return;
    if (questRecord(q).status==='completed') { questFeedback('This quest is already complete. No further destination or reward is required.'); return; }
    const target=city.pois.find(p=>p.id===questTarget(q));
    marker={x:target.x,y:target.y}; Economy.state.trackedQuest=q.id;
    saveState(); paintHUD(); City3D.setMarker(marker);
    questFeedback(`Tracking ${q.title}. ${markerStatus(true)} Close this panel and press N for the route. Tracking does not accept or complete a quest.`);
  }
  function questControls() {
    const list=questMenu?.mode==='location' ? locationQuests() : questList();
    return list.flatMap(q=>[{id:q.id,kind:'act'},{id:q.id,kind:'track'}]);
  }
  function useQuestControl(index) {
    const controls=questControls();
    if (index===controls.length) { closeQuestPanel(); return; }
    const control=controls[index]; if (!control) { questFeedback('No quest action on that number. Use the displayed buttons.'); return; }
    if (control.kind==='act') runQuestAction(control.id); else trackQuest(control.id);
  }
  function renderQuestPanel() {
    if (!questMenu) return;
    const box=$('#city-quest-list'); box.innerHTML='';
    const panel=questMenu, revision={};panel.revision=revision;
    const list=questMenu.mode==='location' ? locationQuests() : questList(); let index=0;
    $('#city-quest-title').textContent=questMenu.mode==='location' ? 'Location quests' : 'Quest journal';
    $('#city-quest-description').textContent=list.length ? 'Optional jobs. Accept, record each check and turn in explicitly. Tracking only changes your destination marker. Rewards pay once on turn-in.' : 'No quests are offered at this location or in this map. You can close the panel safely.';
    for (const q of list) {
      const section=document.createElement('section'),heading=document.createElement('h3'),desc=document.createElement('p'),progress=document.createElement('p');
      heading.textContent=q.title;desc.textContent=q.summary;progress.textContent=questSummary(q);
      section.appendChild(heading);section.appendChild(desc);section.appendChild(progress);
      const record=questRecord(q);
      q.objectives.forEach(o=>{const line=document.createElement('p');line.textContent=(record.done.includes(o.id) ? 'Recorded: ' : 'Not recorded: ')+o.label;section.appendChild(line);});
      const actions=document.createElement('div'); actions.className='city-interaction-buttons';
      const status=questActionStatus(q);
      for (const kind of ['act','track']) {
        const button=document.createElement('button'),i=index++;
        const available=kind==='act' ? status.available : record.status!=='completed';
        button.type='button';button.textContent=`${i+1}. `+(kind==='act' ? status.label : record.status==='completed' ? 'Tracking finished — quest complete' : record.status==='available' ? 'Track the quest giver — does not accept' : 'Track next quest destination');
        button.setAttribute('aria-disabled',available ? 'false' : 'true');
        button.onclick=()=>{if(questMenu===panel&&panel.revision===revision)useQuestControl(i);};button.onfocus=()=>{if(questMenu)questMenu.index=i;};actions.appendChild(button);
      }
      section.appendChild(actions);box.appendChild(section);
    }
    $('#city-quest-close').onclick=()=>closeQuestPanel();
    $('#city-quest-close').onfocus=()=>{if(questMenu)questMenu.index=questControls().length;};
  }
  function focusQuest(index,announce=true) {
    if (!questMenu) return;
    const controls=questControls();index=(index+controls.length+1)%(controls.length+1);questMenu.index=index;
    const button=index===controls.length ? $('#city-quest-close') : $('#city-quest-list').querySelectorAll('button')[index];button.focus();
    if (announce) {
      const c=controls[index],q=c&&questList().find(q=>q.id===c.id),status=q&&questActionStatus(q);
      say(button.textContent+(c?.kind==='act'&&!status.available ? '. Unavailable: '+status.reason : ''));
    }
  }
  function openQuestPanel(mode='journal') {
    if (locationMenu?.conversation) return;
    questMenu={mode,index:0,fromLocation:!!locationMenu};
    if(locationMenu)$('#city-interaction').hidden=true;
    $('#city-quests').hidden=false;$('#city-quest-result').textContent='';renderQuestPanel();focusQuest(0,false);
    const list=mode==='location' ? locationQuests() : questList();
    say('Quest journal. '+list.map(questSummary).join(' ')+' Use the labeled action buttons to accept, record or turn in when at the right place. Tracking only sets a marker. Up and Down or Tab choose; Enter confirms. Q, 0 or Escape closes this panel.');
  }
  function closeQuestPanel(announce=true) {
    const previous=questMenu;questMenu=null;$('#city-quests').hidden=true;
    if (!previous || !active) return;
    if (previous.fromLocation && locationMenu) {
      $('#city-interaction').hidden=false;renderLocation();
      const index=locationOptions().findIndex(o=>o.action===4);focusLocation(index<0 ? 0 : index,false);
    } else $('#city-stage').focus();
    if(announce)say(previous.fromLocation ? 'Back to the location menu. 0 or Escape leaves to the street.' : 'Back to the streets. N gives your selected route.');
  }
  function locationOptions() {
    const options = [{id:'#city-action-inspect',action:0},{id:'#city-action-use',action:1}];
    if (poiAt(pos.x,pos.y)?.npc) options.push({id:'#city-action-talk',action:3});
    if (locationQuests().length) options.push({id:'#city-action-quest',action:4});
    options.push({id:'#city-action-leave',action:2});
    return options;
  }
  function conversationRecord(npc) {
    if (!Object.hasOwn(conversations,npc.id)) conversations[npc.id] = {met:false,heard:[]};
    return conversations[npc.id];
  }
  function topicResponse(topic) {
    const branch = (topic.variants || []).find(v => Economy.test(v.condition));
    return {key:topic.id + ':' + (branch ? branch.id : 'default'),text:branch ? branch.text : topic.text,
      repeatText:branch ? branch.repeatText : topic.repeatText};
  }
  function conversationSpeech(text) {
    const npc = poiAt(pos.x,pos.y)?.npc;
    say(text + (!saveHealthy ? ' Saving unavailable: conversation memory is session-only.' : '') +
      ' Choose a numbered topic, or 0 or Escape to return to the location menu.', npc?.voice || VOICE);
  }
  function renderConversation() {
    const npc = poiAt(pos.x,pos.y)?.npc;
    if (!npc || !locationMenu?.conversation) return;
    $('#city-quest-notice').hidden=true;
    $('#city-interaction-title').textContent = npc.name;
    $('#city-interaction-description').textContent = locationMenu.greeting;
    $('#city-interaction-help').textContent = `Up/Down or Tab: choose a topic · Enter: confirm · 1–${npc.topics.length}: topic · 0/Escape: back to location menu`;
    $('#city-interaction-availability').textContent = 'Conversation only: no reward, purchase, healing or story-clue unlock. 0 or Escape returns to the location menu.';
    const box = $('#city-conversation-topics'); box.innerHTML = '';
    const record = conversationRecord(npc);
    npc.topics.forEach((topic,index) => {
      const button = document.createElement('button'); button.type = 'button';
      const available = !topic.condition || Economy.test(topic.condition);
      const heard = record.heard.includes(topicResponse(topic).key);
      button.textContent = `${index+1}. ${topic.label}${heard ? ' — heard before' : ''}`;
      button.setAttribute('aria-disabled',available ? 'false' : 'true');
      button.onclick = () => chooseTopic(index);
      button.onfocus = () => { if (locationMenu) locationMenu.topicIndex = index; };
      box.appendChild(button);
    });
    $('#city-conversation-back').onclick = backFromConversation;
    $('#city-conversation-back').onfocus = () => { if (locationMenu) locationMenu.topicIndex = npc.topics.length; };
  }
  function focusConversation(index,announce = true) {
    const npc = poiAt(pos.x,pos.y)?.npc;
    if (!npc || !locationMenu?.conversation) return;
    index = (index + npc.topics.length + 1) % (npc.topics.length + 1);
    locationMenu.topicIndex = index;
    const button = index === npc.topics.length ? $('#city-conversation-back') : $('#city-conversation-topics').children[index];
    button.focus();
    if (announce) {
      const t = npc.topics[index];
      say(button.textContent + (t?.condition && !Economy.test(t.condition) ? '. Unavailable: ' + (t.unavailable || 'This topic is not available with your current case progress.') : ''));
    }
  }
  function openConversation() {
    const npc = poiAt(pos.x,pos.y)?.npc;
    if (!npc || !locationMenu) return;
    const record = conversationRecord(npc);
    locationMenu.greeting = record.met ? npc.repeatGreeting : npc.greeting;
    record.met = true; saveState();
    locationMenu.conversation = true; locationMenu.topicIndex = 0;
    $('#city-location-actions').hidden = true; $('#city-conversation').hidden = false;
    $('#city-interaction-result').textContent = locationMenu.greeting;
    renderConversation(); focusConversation(0,false);
    conversationSpeech(locationMenu.greeting + ' Topics: ' + npc.topics.map((t,i)=>`${i+1}, ${t.label}`).join('. ') + '.');
  }
  function chooseTopic(index) {
    const npc = poiAt(pos.x,pos.y)?.npc;
    if (!npc || !locationMenu?.conversation) return;
    if (index === npc.topics.length) { backFromConversation(); return; }
    const topic = npc.topics[index];
    if (!topic) return;
    if (topic.condition && !Economy.test(topic.condition)) {
      const text = topic.unavailable || 'This topic is not available with your current case progress.';
      focusConversation(index,false);
      $('#city-interaction-result').textContent = text; conversationSpeech(text); return;
    }
    const record = conversationRecord(npc), response = topicResponse(topic);
    const text = record.heard.includes(response.key) ? response.repeatText : response.text;
    if (!record.heard.includes(response.key)) record.heard.push(response.key);
    saveState(); renderConversation(); focusConversation(index,false);
    $('#city-interaction-result').textContent = text; conversationSpeech(text);
  }
  function backFromConversation() {
    if (!locationMenu) return;
    locationMenu.conversation = false;
    $('#city-conversation').hidden = true; $('#city-location-actions').hidden = false;
    $('#city-interaction-result').textContent = '';
    renderLocation(); focusLocation(2,false);
    say('Back to the location menu. 1 inspects, 2 performs the service action, 3 talks, 4 opens quests where available, and 0 or Escape leaves to the street.');
  }
  function renderLocation() {
    if (!locationMenu) return;
    const poi = poiAt(pos.x,pos.y);
    if (!poi || poi.id !== locationMenu.id) { closeLocation(); return; }
    if (locationMenu.conversation) { renderConversation(); return; }
    $('#city-interaction-help').textContent = 'Up/Down or Tab: choose · Enter: confirm · 1: inspect · 2: action · ' + (poi.npc ? '3: talk · ' : '') + (locationQuests().length ? '4: quests · ' : '') + '0/Escape: leave to streets';
    const quests=locationQuests();
    $('#city-action-quest').hidden=!quests.length;
    $('#city-quest-notice').hidden=!quests.length;
    $('#city-quest-notice').textContent=quests.map(q=>questSummary(q)+' '+q.summary).join(' ');
    $('#city-action-talk').hidden = !poi.npc;
    $('#city-action-talk').textContent = poi.npc ? '3. Talk with ' + poi.npc.name : '';
    const action = locationAction(poi);
    $('#city-interaction-title').textContent = poi.name;
    $('#city-interaction-description').textContent = (visited.has(poi.id) ? 'Visited landmark. ' : '') + poi.describe + (poi.serviceNote ? ' ' + poi.serviceNote : '');
    $('#city-action-use').textContent = '2. ' + action.label;
    // Keep unavailable controls focusable so their explanation can be heard.
    $('#city-action-use').setAttribute('aria-disabled', action.available ? 'false' : 'true');
    $('#city-interaction-availability').textContent = action.available ? 'Available. ' + (poi.action?.type === 'buff' ? 'Buying also records the existing meal benefit flag. ' : '') : 'Unavailable: ' + action.reason;
  }
  function focusLocation(index, announce = true) {
    if (!locationMenu) return;
    const options = locationOptions();
    locationMenu.index = (index + options.length) % options.length;
    const button = $(options[locationMenu.index].id);
    button.focus();
    if (announce) {
      const poi = poiAt(pos.x,pos.y), action = locationAction(poi);
      say(button.textContent + (locationMenu.index === 1 && !action.available ? '. Unavailable: ' + action.reason : ''));
    }
  }
  function closeLocation(announce = true) {
    const wasOpen = !!locationMenu;
    locationMenu = null;
    $('#city-interaction').hidden = true;
    if (wasOpen && active) {
      $('#city-stage').focus();
      if (announce) say('Back to the streets. You have not moved. Arrow keys move; G selects a destination.');
    }
  }
  function locationFeedback(text) {
    renderLocation();
    $('#city-interaction-result').textContent = text;
    say(text + (!saveHealthy ? ' Saving unavailable: this change is session-only until storage works again.' : '') + ' Press 1 to inspect, 2 for the location action, 3 to talk or 4 for quests where available, or 0 or Escape to leave.');
  }
  function selectLocation(index) {
    if (questMenu || !locationMenu || locationMenu.conversation) return;
    const poi = poiAt(pos.x,pos.y);
    if (!poi || poi.id !== locationMenu.id) { closeLocation(); return; }
    if (index === 3) { openConversation(); return; }
    if (index === 4 && locationQuests().length) { openQuestPanel('location'); return; }
    if (index === 2) { closeLocation(); return; }
    if (index === 0) { locationFeedback(poi.name + '. ' + poi.describe + ' ' + (poi.serviceNote || '')); return; }
    const status = locationAction(poi), a = poi.action || {};
    if (!status.available) { SFX.play('fail'); locationFeedback(status.reason); return; }
    const lines = list => (list || [{text:poi.describe}]).map(l => l.text).join(' ');
    let text = '';
    if (a.type === 'heal') {
      const gained = Economy.state.maxHealth - Economy.state.health;
      Economy.apply({health:gained}); saveState();
      SFX.play('success'); text = lines(a.speakerLines) + ` Restored ${gained} health. No charge.`;
    } else if (a.type === 'buff') {
      const before = Economy.state.health;
      Economy.apply({cc:-a.cost,health:a.health || 0,setFlag:a.flag}); saveState();
      SFX.play('coin'); text = lines(a.speakerLines) + ` Paid ${a.cost} CC. Restored ${Economy.state.health-before} health. Balance ${Economy.state.cc} CC.`;
    } else if (a.type === 'cache') {
      const flag = 'cache_' + poi.id, collected = !!Economy.state.flags[flag];
      if (!collected) { Economy.apply({...a.fx,setFlag:flag}); saveState(); }
      SFX.play(collected ? 'tick' : 'success'); text = lines(collected ? a.repeat : a.first);
      if (collected && poi.id === 'greenhouse_bench' && !['payphone_rusty','chapel_crypt','pier_locker','theater_seat9','greenhouse_bench'].every(id => Economy.state.flags['cache_'+id])) text = 'The bench cache is empty. Other dead drops can still be found around the city.';
      if (collected) text += ' No new reward.';
    } else if (a.type === 'bounty') {
      const due = BOUNTIES.filter(b => Economy.state.flags[b.flag] && !Economy.state.flags[b.flag+'_paid']);
      for (const b of due) Economy.apply({cc:b.pay,setFlag:b.flag+'_paid'});
      saveState(); SFX.play('coin');
      text = 'Bounty board. Paid: ' + due.map(b => `${b.name}, ${b.pay} CC`).join('. ') + `. Balance ${Economy.state.cc} CC.`;
    } else {
      SFX.play('ping'); text = lines(a.speakerLines);
    }
    paintHUD(); locationFeedback(text);
  }
  function interact() {
    const poi = poiAt(pos.x,pos.y);
    if (!poi) { say('No landmark at this intersection. Press L for nearby places or G to select a destination.'); return; }
    locationMenu = {id:poi.id,index:0};
    const panel = $('#city-interaction'); panel.hidden = false;
    $('#city-conversation').hidden = true; $('#city-location-actions').hidden = false;
    $('#city-interaction-result').textContent = '';
    $('#city-action-inspect').onclick = () => selectLocation(0);
    $('#city-action-use').onclick = () => selectLocation(1);
    $('#city-action-leave').onclick = () => selectLocation(2);
    $('#city-action-talk').onclick = () => selectLocation(3);
    $('#city-action-quest').onclick = () => selectLocation(4);
    locationOptions().forEach((option,index) => {
      $(option.id).onfocus = () => { if (locationMenu) locationMenu.index = index; };
    });
    renderLocation(); focusLocation(0,false);
    const action = locationAction(poi);
    say(`${poi.name}. ${poi.describe} ${poi.serviceNote || ''} Location menu. 1: inspect. 2: ${action.label}. ` +
      (action.available ? '' : 'Unavailable: ' + action.reason + ' ') +
      (poi.npc ? '3: talk with ' + poi.npc.name + '. ' : '') +
      (locationQuests().length ? '4: optional quests. ' + locationQuests().map(questSummary).join(' ') + ' ' : '') +
      '0 or Escape: leave. Up and Down choose an option; Enter confirms. Opening this menu does not spend money or collect rewards.');
  }

  /* ---------- markers & Bonnie ---------- */
  function setMarker() {
    marker = { x: pos.x, y: pos.y };
    saveState(); paintHUD(); City3D.setMarker(marker);
    SFX.play('success');
    say(`Marker set at ${intersectionName(pos.x, pos.y)}. Press N anytime to hear the way.`);
  }
  function navigate() {
    if (!marker) { say('No destination selected. Press G to choose a landmark, or M to mark where you stand.'); return; }
    say(markerStatus(true) + (riding ? ' Bonnie may stop early at landmarks, navigation turns and district boundaries; distances are blocks, not key presses.' : ' Arrow keys move one block on foot.'));
  }
  function clearMarker() {
    if (!marker) { say('No marker to clear.'); return; }
    marker = null; saveState(); stopBeacon(); paintHUD(); City3D.setMarker(null);
    say('Marker cleared.');
  }
  function toggleBonnie() {
    riding = !riding;
    saveState(); paintHUD();
    if (riding) {
      SFX.startEngine();
      SFX.play('success');
      say('Bonnie rolls up. Riding up to three blocks, stopping at landmarks, navigation turns, markers and district boundaries. Press B to stop.', BONNIE);
    } else {
      SFX.stopEngine();
      say('You step out of Bonnie. On foot again.', BONNIE);
    }
  }

  function sayInventory() {
    const s = Economy.state;
    const names = {
      'data-drive': 'the FIRST ECHO data drive', 'case-files': "Salena's case files",
      'music-box': "Mama's music box", 'the-hurricane': 'The Hurricane hand cannon',
      'iron-chef': 'Iron Chef armor', 'precinct-ledger': 'the precinct ledger',
    };
    const items = s.items.map(i => names[i] || i);
    SFX.play('pickup');
    say(`Case file. ${s.cc.toLocaleString()} CC, level ${s.level}. Carrying: ${items.length ? items.join(', ') : 'nothing yet'}. Health ${s.health} of ${s.maxHealth}.`);
  }

  /* v4.0: case journal for roamers (J key) */
  function cityJournal() {
    const s = Economy.state;
    const d = districtAt(pos.x, pos.y);
    const names = {
      'data-drive': 'the FIRST ECHO data drive', 'case-files': "Salena's case files",
      'music-box': "Mama's music box", 'the-hurricane': 'The Hurricane hand cannon',
      'iron-chef': 'Iron Chef armor', 'precinct-ledger': 'the precinct ledger',
    };
    const items = s.items.map(i => names[i] || i);
    const clueCount = Object.keys(s.flags || {}).length;
    say((questList().length ? questList().map(questSummary).join(' ')+' Press Q for the quest journal and tracking. ' : '')+`Case journal. Roaming ${d ? d.name : 'Capitol City'}, at ${intersectionName(pos.x, pos.y)}. ` +
      `Clues on file: ${clueCount}. Carrying: ${items.length ? items.join(', ') : 'nothing yet'}. ` +
      `${s.cc.toLocaleString()} CC, health ${s.health} of ${s.maxHealth}. Visited ${visited.size} of ${city.pois.length} landmarks. City contacts met: ${Object.values(conversations).filter(r=>r.met).length}. ` +
      (!saveHealthy ? 'Saving unavailable; current progress is session-only. ' : '') +
      (marker ? markerStatus() + ' Press Y for a walking beacon.' : 'No marker. Press G for go-to.'));
  }

  /* v4.0: Hero's Call style walking beacon (Y key) */
  let beaconTimer = null;
  function toggleBeacon() {
    if (beaconTimer) { stopBeacon(); say('Beacon off.'); return; }
    if (!marker) { say('No marker set. Press G for go-to, then pick a landmark, then Y for the beacon.'); return; }
    if (!distTo(marker.x,marker.y)) { say(markerStatus(true)); return; }
    const key = () => `${pos.x},${pos.y}:${marker?.x},${marker?.y}`;
    let lastReminder = key();
    say(`Beacon on. ${markerStatus(true)} I will remind you after movement and a quiet pause. Press Y to turn it off.`);
    beaconTimer = setInterval(() => {
      if (!active || !marker) { stopBeacon(); return; }
      // Never replace a picker, repeat while stationary, or interrupt recent cues.
      if (gotoActive || locationMenu || questMenu || key() === lastReminder || Date.now() - lastCaptionAt < 10000 ||
          (typeof TTS.isBusy === 'function' && TTS.isBusy())) return;
      lastReminder = key();
      say(`Beacon. ${markerStatus(true)}`);
    }, 7000);
  }
  function stopBeacon() { if (beaconTimer) { clearInterval(beaconTimer); beaconTimer = null; } }

  /* v4.0: go back along your own trail (Backspace) */
  function stepBack() {
    if (history.length < 2) { say('No trail to step back to yet. Move first.'); return; }
    history.pop();
    const prev = history[history.length - 1];
    pos = { x: prev.x, y: prev.y };
    paintWorld(); paintHUD(); saveState();
    try { City3D.setPlayer(pos.x, pos.y, facing.x, facing.y); } catch (e) {}
    try { if (!view3d) Audio3D.updateListener(pos.x, pos.y, facing.x, facing.y); } catch (e) {}
    describeMove('Stepping back', false, '');
  }

  /* ---------- persistence: one authoritative save for world and rewards ---------- */
  function saveState() {
    const here = poiAt(pos.x,pos.y);
    if (here) visited.add(here.id);
    const snapshot = {version:1,x:pos.x,y:pos.y,riding,marker:marker ? {...marker} : null,
      visited:[...visited],starterGranted,conversations:Object.fromEntries(Object.entries(conversations).map(([id,r])=>[id,{met:r.met===true,heard:[...r.heard]}]))};
    // The old cursor is only a compatibility mirror. Never prefer it over a
    // canonical snapshot: its separate write may have failed after the save.
    if (typeof Economy.save === 'function') {
      Economy.state.world = snapshot;
      saveHealthy = Economy.save();
    } else saveHealthy = true;
    if (saveHealthy) {
      try { localStorage.setItem('ccs-city',JSON.stringify(snapshot)); } catch (e) {}
      try { if (starterGranted) localStorage.setItem('ccs-city-starter','1'); } catch (e) {}
    }
    const status = $('#city-save-status');
    const statusText = saveHealthy ? 'City autosaved' : 'Saving unavailable — session only';
    if (status && status.textContent !== statusText) status.textContent = statusText;
    return saveHealthy;
  }
  function loadState() {
    pos = {x:city.start.x,y:city.start.y}; riding = false; marker = null;
    visited = new Set(); starterGranted = false; restoreNotice = ''; conversations = Object.create(null);
    let saved = Economy.state.world;
    if (!saved || saved.version !== 1) {
      saved = null;
      // A damaged old cursor must not discard the independent grant receipt.
      try { starterGranted = localStorage.getItem('ccs-city-starter') === '1'; } catch (e) {}
      try {
        const raw = localStorage.getItem('ccs-city');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) restoreNotice = 'City save format was invalid. Using the safe starting position.';
          else {
            saved = parsed;
            restoreNotice = saved.version === 1 ? 'City data restored from the compatibility record; available discovery data were kept.' : 'Older city data has been upgraded. Valid position and destination data were kept; past visits cannot be reconstructed.';
          }
        }
      } catch (e) { restoreNotice = 'City save could not be read. Using the safe starting position.'; }
    }
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      if (inBounds(saved)) pos = {x:saved.x,y:saved.y};
      else restoreNotice = 'Saved city position was invalid. Using the safe starting position; valid shared progress is retained.';
      riding = saved.riding === true;
      if (inBounds(saved.marker)) marker = {x:saved.marker.x,y:saved.marker.y};
      else if (saved.marker != null) restoreNotice += ' An invalid destination marker was cleared.';
      const known = new Set(city.pois.map(p=>p.id));
      if (Array.isArray(saved.visited)) visited = new Set(saved.visited.filter(id=>known.has(id)));
      starterGranted = starterGranted || saved.starterGranted === true;
      for (const p of city.pois.filter(p=>p.npc)) {
        const npc = p.npc, record = saved.conversations?.[npc.id];
        if (!record || typeof record !== 'object' || Array.isArray(record)) continue;
        const allowed = new Set(npc.topics.flatMap(t=>[t.id+':default',...(t.variants||[]).map(v=>t.id+':'+v.id)]));
        conversations[npc.id] = {met:record.met===true,heard:Array.isArray(record.heard) ? [...new Set(record.heard.filter(key=>allowed.has(key)))] : []};
      }
    } else if (saved != null) restoreNotice = 'City save format was invalid. Using the safe starting position.';
  }

  /* ---------- enter / exit ---------- */
  async function enter() {
    try {
      if (!city) city = await loadCity();
    } catch (e) {
      console.error('[City]', e);
      TTS.interrupt('The city map could not be loaded. Please try free roam again from the menu.', VOICE);
      return;
    }
    if (typeof Economy.ensureLoaded === 'function') Economy.ensureLoaded();
    citySession++;
    stopBeacon();
    closeQuestPanel(false);
    closeLocation(false);
    loadState();
    if (!Economy.state.quests || typeof Economy.state.quests!=='object' || Array.isArray(Economy.state.quests)) Economy.state.quests={};
    for(const q of questList()) if(Object.hasOwn(Economy.state.quests,q.id)) { const record=questRecord(q);if(record.status==='available')delete Economy.state.quests[q.id];else Economy.state.quests[q.id]=record; }
    if (!questList().some(q=>q.id===Economy.state.trackedQuest)) Economy.state.trackedQuest=null;
    lastPoiId = null;
    lastSigPoi = null;
    history = [{ x: pos.x, y: pos.y }];
    // v4.0: clear stale story choices — their keys must never leak into the city
    try { document.getElementById('choices').innerHTML = ''; } catch (e) {}
    // v4.1: cancel any pending "N options..." announcement from the story
    try { if (typeof Game !== 'undefined' && Game.cancelOptions) Game.cancelOptions(); } catch (e) {}

    // FIX: Stop lobby loud music when entering city free roam
    try { if (typeof Music !== 'undefined') Music.stop(); if (typeof OGAudio !== 'undefined') OGAudio.stopMusic(true); } catch (e) {}

    // Mark the first city entry in the same snapshot as its grant. A player
    // who already has credits does not reserve a future re-entry payout.
    if (!starterGranted) {
      if (Economy.state.cc === 0) Economy.apply({cc:city.starterCC || 500});
      starterGranted = true;
    }
    saveState();

    document.getElementById('main-menu').hidden = true;
    $('#game').hidden = true;
    document.getElementById('city').hidden = false;
    active = true;
    gotoActive = false;
    lastDistrict = districtAt(pos.x, pos.y);
    const startPoi = poiAt(pos.x, pos.y);
    const startDistrictMusic = getDistrictMusic(lastDistrict);
    const startMusic = startPoi ? (getPoiMusic(startPoi) || startDistrictMusic) : startDistrictMusic;
    Music.play(startMusic);
    const startArrive = startPoi ? (POI_ARRIVE[startPoi.id] || DIST_ARRIVE[lastDistrict ? lastDistrict.id : 'midtown']) : (DIST_ARRIVE[lastDistrict ? lastDistrict.id : 'midtown'] || 'night');
    Music.arrive(startArrive);
    try { Music._lastMood = startMusic; } catch (e) {}
    applyAreaSound(lastDistrict, startPoi);
    console.log(`[City] Enter - District: ${lastDistrict?.name} (${startDistrictMusic}) POI: ${startPoi?.name} (${startMusic})`);
    if (!history.length) history.push({ x: pos.x, y: pos.y });

    /* Face the nearest landmark on entry so the first view has a beacon in it */
    const near0 = city.pois.map(p => ({ p, d: distTo(p.x, p.y) }))
      .sort((a, b) => a.d - b.d)[0]?.p;
    if (near0 && (near0.x !== pos.x || near0.y !== pos.y)) {
      const dx = near0.x - pos.x, dy = near0.y - pos.y;
      facing = Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
    }

    /* Reclaim the shared 3D canvas from story mode */
    const cv3 = $('#city-3d');
    const cityStage = document.getElementById('city-stage');
    if (cv3 && cv3.parentNode !== cityStage) cityStage.appendChild(cv3);

    /* 3D world + spatial audio (built from the same city.json) + NEW Spatial system */
    City3D.setFree();
    Audio3D.init();
    Audio3D.buildFrom(city);
    Audio3D.setEnabled(spatialOn);
    // New spatial system for footsteps and fight feel
    if (typeof Spatial !== 'undefined') {
      Spatial.init();
      Spatial.setListener(pos.x, pos.y, 0);
      Spatial.setEnabled(spatialOn);
    }
    if (!City3D.isReady()) City3D.init($('#city-3d'), city);
    view3d = City3D.isReady();
    applyView();
    City3D.setPlayer(pos.x, pos.y, facing.x, facing.y, true);
    City3D.setMarker(marker);
    if (!view3d) Audio3D.updateListener(pos.x, pos.y, facing.x, facing.y);
    setTimeout(checkBlackFrame, 2000);
    const ver = $('#city-ver');
    if (ver) ver.textContent = BUILD;

    buildWorld();
    paintWorld(false);
    paintHUD();
    $('#city-stage').focus();

    const docEl = document.documentElement;
    if (!document.fullscreenElement && docEl.requestFullscreen) {
      docEl.requestFullscreen().catch(() => {});
    }

    say((Economy.loadNotice ? Economy.loadNotice + ' ' : '') + (restoreNotice ? restoreNotice + ' ' : '') + (!saveHealthy ? 'Saving is unavailable. Progress is kept for this session only until browser storage works again. ' : '') + `Free roam. You are at ${intersectionName(pos.x, pos.y)}, ${lastDistrict ? lastDistrict.name : 'Capitol City'}. ` +
      (view3d ? 'You are in the 3D street view — press C for the overhead map. ' : '') +
      'Listen: every landmark makes its own sound around you — church bells, club bass, a bouncing ball. Wear headphones for true direction. ' +
      'Press question mark for full navigation help. N gives cardinal route steps. Arrow keys move. P is sonar, G is go-to with letters, K district guide, L look around, B Bonnie. ' +
      'Bonnie rides up to three blocks, stopping at landmarks, navigation turns, your marker and district boundaries. ' +
      'J is your case journal, Y a walking beacon to your marker, Backspace steps back along your trail, Escape for the menu.');
  }

  /* Switch between 3D street view and 2D overhead map. */
  function applyView() {
    const cityRoot = document.getElementById('city');
    const canvas = $('#city-3d');
    const chip = $('#city-mode');
    if (view3d && City3D.isReady()) {
      cityRoot.classList.add('view3d');
      canvas.hidden = false;
      City3D.resize();
      City3D.start();
      if (chip) chip.textContent = '🎥 3D street view';
    } else {
      cityRoot.classList.remove('view3d');
      canvas.hidden = true;
      City3D.pause();
      if (chip) chip.textContent = '🗺 2D map';
    }
  }

  /* Self-healing: after ~2s of 3D, sample the rendered frame. If the
     device's GL output is black, fall back to the map and say so. */
  function checkBlackFrame() {
    if (!active || !view3d) return;
    const lum = City3D.sampleLuminance();
    if (lum >= 0 && lum < 6) {
      view3d = false;
      applyView();
      Audio3D.updateListener(pos.x, pos.y, facing.x, facing.y);
      if (locationMenu || gotoActive || questMenu) return;
      say('The 3D view rendered black on this device, so I switched to the bright city map. All navigation still works the same.');
    }
  }
  function toggleView() {
    if (!City3D.isReady()) return say('3D view is not available in this browser. Staying on the map.');
    view3d = !view3d;
    applyView();
    City3D.setPlayer(pos.x, pos.y, facing.x, facing.y, true);
    if (!view3d) Audio3D.updateListener(pos.x, pos.y, facing.x, facing.y);
    say(view3d ? '3D street view.' : '2D overhead map.');
  }
  function toggleSpatial() {
    spatialOn = !spatialOn;
    Audio3D.setEnabled(spatialOn);
    say(spatialOn ? '3D city sound on.' : '3D city sound muted. Narration stays.');
  }

  function exit() {
    if (!active) return;
    active = false;
    closeQuestPanel(false);
    closeLocation(false);
    citySession++;
    stopBeacon();
    saveState();
    TTS.stop();
    SFX.stopEngine();
    City3D.pause();
    Audio3D.stop();
    document.getElementById('city').hidden = true;
    Menu.open();
  }

  /* ---------- input ---------- */
  document.addEventListener('keydown', e => {
    if (!active) return;
    const K = e.key;

    if (questMenu) {
      e.preventDefault();if(e.repeat)return;
      if(['0','Escape','q','Q'].includes(K)){closeQuestPanel();return;}
      if(['ArrowDown','s','S'].includes(K)){focusQuest(questMenu.index+1);return;}
      if(['ArrowUp','w','W'].includes(K)){focusQuest(questMenu.index-1);return;}
      if(K==='Tab'){focusQuest(questMenu.index+(e.shiftKey ? -1 : 1));return;}
      if(/^[1-9]$/.test(K)){useQuestControl(Number(K)-1);return;}
      if(K==='Enter'||K===' '){useQuestControl(questMenu.index);return;}
      if(K==='r'||K==='R')TTS.replay();
      if(K==='t'||K==='T')TTS.setEnabled(!TTS.isEnabled());
      return;
    }
    if (locationMenu) {
      e.preventDefault();
      if (e.repeat) return;
      if (locationMenu.conversation) {
        const npc = poiAt(pos.x,pos.y)?.npc;
        if (!npc) { closeLocation(); return; }
        if (K === 'Escape' || K === '0') { backFromConversation(); return; }
        if (K === 'ArrowDown' || K === 's' || K === 'S') { focusConversation(locationMenu.topicIndex+1); return; }
        if (K === 'ArrowUp' || K === 'w' || K === 'W') { focusConversation(locationMenu.topicIndex-1); return; }
        if (K === 'Tab') { focusConversation(locationMenu.topicIndex+(e.shiftKey ? -1 : 1)); return; }
        if (/^[1-8]$/.test(K)) { chooseTopic(Number(K)-1); return; }
        if (K === 'Enter' || K === ' ') { chooseTopic(locationMenu.topicIndex); return; }
        if (K === 'r' || K === 'R') TTS.replay();
        if (K === 't' || K === 'T') TTS.setEnabled(!TTS.isEnabled());
        return;
      }
      if (K === 'Escape' || K === '0') { closeLocation(); return; }
      if (K === 'ArrowDown' || K === 's' || K === 'S') { focusLocation(locationMenu.index + 1); return; }
      if (K === 'ArrowUp' || K === 'w' || K === 'W') { focusLocation(locationMenu.index - 1); return; }
      if (K === 'Tab') { focusLocation(locationMenu.index + (e.shiftKey ? -1 : 1)); return; }
      if (K === '1') { selectLocation(0); return; }
      if (K === '2') { selectLocation(1); return; }
      if (K === '3') { selectLocation(3); return; }
      if (K === '4') { selectLocation(4); return; }
      if (K === 'q' || K === 'Q') { openQuestPanel(); return; }
      if (K === 'Enter' || K === ' ') { selectLocation(locationOptions()[locationMenu.index].action); return; }
      if (K === 'r' || K === 'R') { TTS.replay(); return; }
      if (K === 't' || K === 'T') { TTS.setEnabled(!TTS.isEnabled()); return; }
      return;
    }

    // The destination picker is modal: no movement, paid interactions or repeats leak through.
    if (gotoActive) {
      e.preventDefault();
      if (e.repeat) return;
      if (K === '0' || K === 'Escape') { gotoActive = false; say('Go-to cancelled. Back to the streets.'); return; }
      if (K === ']' || K === 'PageDown') { gotoPage++; announceGoto(); return; }
      if (K === '[' || K === 'PageUp') { gotoPage--; announceGoto(); return; }
      if (/^[1-9]$/.test(K)) { pickGoto(Number(K)); return; }
      if (/^[a-iA-I]$/.test(K)) { pickGoto(K.toUpperCase().charCodeAt(0) - 64); return; }
      return;
    }

    // v5.3: only movement auto-repeats — holding Enter/B/T must not machine-gun
    const isMoveKey = ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d','W','A','S','D'].includes(K);
    if (e.repeat && !isMoveKey) return;
    const handled = ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w','a','s','d','W','A','S','D',
                     'Enter',' ','l','L','m','M','n','N','x','X','b','B','p','P','g','G','k','K','u','U',
                     'c','C','o','O','i','I','r','R','t','T','h','H','j','J','q','Q','y','Y','e','E','?','Backspace','Escape'];
    if (!handled.includes(K)) return;
    e.preventDefault();

    switch (K) {
      case 'ArrowUp': case 'w': case 'W': move(0, -1); break;
      case 'ArrowDown': case 's': case 'S': move(0, 1); break;
      case 'ArrowLeft': case 'a': case 'A': move(-1, 0); break;
      case 'ArrowRight': case 'd': case 'D': move(1, 0); break;
      case 'Enter': case ' ': interact(); break;
      case '?': navigationHelp(); break;
      case 'l': case 'L': lookAround(); break;
      case 'p': case 'P': echoPing(); break;
      case 'g': case 'G': openGoto(); break;
      case 'k': case 'K': districtGuide(); break;
      case 'u': case 'U': breadcrumbs(); break;
      case 'm': case 'M': setMarker(); break;
      case 'n': case 'N': navigate(); break;
      case 'x': case 'X': clearMarker(); break;
      case 'b': case 'B': toggleBonnie(); break;
      case 'c': case 'C': toggleView(); break;
      case 'o': case 'O': toggleSpatial(); break;
      case 'i': case 'I': sayInventory(); break;
      case 'r': case 'R': try { TTS.replay(); } catch (e) {} break;
      case 't': case 'T': try { TTS.setEnabled(!TTS.isEnabled()); say(TTS.isEnabled() ? 'Narration on.' : 'Narration off.'); } catch (e) {} break;
      case 'h': case 'H': { const on = !document.body.classList.contains('high-contrast'); document.body.classList.toggle('high-contrast', on); try { localStorage.setItem('ccs-hc', on ? '1' : '0'); } catch (e) {} say(`High contrast ${on ? 'on' : 'off'}.`); break; }
      case 'j': case 'J': cityJournal(); break;
      case 'q': case 'Q': openQuestPanel(); break;
      case 'y': case 'Y': toggleBeacon(); break;
      case 'e': case 'E': echoPing(); break;
      case 'Backspace': stepBack(); break;
      case 'Escape': gotoActive ? (gotoActive = false, say('Go-to cancelled.')) : exit(); break;
    }
  });

  return { enter, exit, isActive: () => active };
})();
