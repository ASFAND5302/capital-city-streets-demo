/* ============================================================
   CAPITAL CITY STREETS — src/economy.js
   Player state ledger: CC credits, health, heat, flags, items.
   All effects from data/chapters.json flow through apply().
   ============================================================ */

const Economy = (() => {
  const DEFAULTS = () => ({
    saveVersion: 2,
    quests: {},
    trackedQuest: null,
    world: null, // canonical city snapshot; shares this atomic save with flags/items/rewards
    cc: 0,
    health: 100,
    maxHealth: 100,
    heat: 0,
    level: 1,
    flags: {},       // story switches, e.g. flags.jingleSolved
    items: [],       // inventory, e.g. "data-drive", "the-hurricane"
    scene: null,     // autosave pointer
    boatRadio: { mood: 'sea', boosted: false },
    hospitalReturn: null, // chapter opening captured before a knockout
    storyNodeIndex: 0,
    storyHistory: [], // visited scene/node positions, never recursive snapshots
    storyActions: {}, // completed story actions: replay without duplicate effects
  });

  let s = DEFAULTS();
  let initialized = false, loadNotice = "";
  const listeners = [];

  function notify() {
    listeners.forEach(fn => fn(s));
  }

  /** Apply an effects object from the story data. */
  function apply(fx = {}) {
    if (!fx) return;
    initialized = true;
    if (typeof fx.cc === 'number') s.cc = Math.max(0, s.cc + fx.cc);
    if (typeof fx.health === 'number') s.health = Math.max(0, Math.min(s.maxHealth, s.health + fx.health));
    if (typeof fx.heat === 'number') s.heat = Math.max(0, s.heat + fx.heat);
    if (typeof fx.level === 'number') s.level = Math.max(s.level, fx.level);
    if (fx.setFlag) s.flags[fx.setFlag] = true;
    if (fx.setFlags) fx.setFlags.forEach(f => { s.flags[f] = true; });
    if (fx.clearFlag) delete s.flags[fx.clearFlag];
    if (fx.addItem && !s.items.includes(fx.addItem)) s.items.push(fx.addItem);
    if (fx.removeItem) s.items = s.items.filter(i => i !== fx.removeItem);
    notify();
  }

  /** Test a condition object from the story data against state. */
  function test(cond = {}) {
    if (!cond) return true;
    if (cond.flag) {
      const need = Array.isArray(cond.flag) ? cond.flag : [cond.flag];
      if (!need.every(f => s.flags[f])) return false;
    }
    if (cond.notFlag) {
      const nope = Array.isArray(cond.notFlag) ? cond.notFlag : [cond.notFlag];
      if (nope.some(f => s.flags[f])) return false;
    }
    if (cond.item && !s.items.includes(cond.item)) return false;
    if (typeof cond.ccMin === 'number' && s.cc < cond.ccMin) return false;
    if (typeof cond.ccMax === 'number' && s.cc > cond.ccMax) return false;
    if (typeof cond.levelMin === 'number' && s.level < cond.levelMin) return false;
    return true;
  }

  return {
    get state() { return s; },
    apply, test, notify,
    onChange(fn) { listeners.push(fn); },
    ensureLoaded() { if (initialized) return true; const loaded = this.load(); initialized = true; return loaded; },
    get loadNotice() { return loadNotice; },
    save() { initialized = true; try { localStorage.setItem('ccs-save', JSON.stringify(s)); return true; } catch (e) { return false; } },
    load() {
      try {
        loadNotice = '';
        const raw = localStorage.getItem('ccs-save');
        if (!raw) return false;
        const data = JSON.parse(raw);
        if (!data || typeof data !== 'object' || Array.isArray(data)) { loadNotice = 'The saved case format is invalid. A safe session fallback is being used.'; return false; }
        const clean = { ...DEFAULTS(), ...data, saveVersion: 2 };
        const w = data.world;
        clean.world = w && typeof w === 'object' && !Array.isArray(w) && w.version === 1 ? {
          version: 1, x: w.x, y: w.y, riding: w.riding === true,
          marker: w.marker && typeof w.marker === 'object' ? {x:w.marker.x,y:w.marker.y} : null,
          visited: Array.isArray(w.visited) ? [...new Set(w.visited.filter(id=>typeof id === 'string'))] : [],
          starterGranted: w.starterGranted === true,
          conversations: w.conversations && typeof w.conversations === 'object' && !Array.isArray(w.conversations) ?
            Object.fromEntries(Object.entries(w.conversations).filter(([id,r])=>/^[a-z][a-z0-9_]{0,63}$/.test(id) && r && typeof r === 'object' && !Array.isArray(r)).map(([id,r])=>[id,{met:r.met===true,heard:Array.isArray(r.heard) ? [...new Set(r.heard.filter(key=>typeof key==='string' && key.length<=140))] : []}])) : {},
        } : null;
        if (w != null && !clean.world) loadNotice = 'The city snapshot format was not recognized. Legacy city data or the safe starting position will be used.';
        clean.quests = data.quests && typeof data.quests === 'object' && !Array.isArray(data.quests) ?
          Object.fromEntries(Object.entries(data.quests).filter(([id,r])=>/^[a-z][a-z0-9_]{0,63}$/.test(id) && r && typeof r==='object' && !Array.isArray(r) && (r.rewardPaid===true || ['active','completed'].includes(r.status))).map(([id,r])=>[id,{
            status:r.rewardPaid===true || r.status==='completed' ? 'completed' : 'active',
            rewardPaid:r.rewardPaid===true || r.status==='completed',
            done:Array.isArray(r.done) ? [...new Set(r.done.filter(id=>typeof id==='string'))] : [],
          }])) : {};
        clean.trackedQuest = typeof data.trackedQuest==='string' ? data.trackedQuest : null;
        const finite = (v, fallback) => typeof v === 'number' && Number.isFinite(v) ? v : fallback;
        clean.maxHealth = Math.max(1, finite(data.maxHealth, 100));
        clean.health = Math.max(0, Math.min(clean.maxHealth, finite(data.health, 100)));
        clean.cc = Math.max(0, finite(data.cc, 0));
        clean.heat = Math.max(0, finite(data.heat, 0));
        clean.level = Math.max(1, finite(data.level, 1));
        clean.flags = data.flags && typeof data.flags === 'object' && !Array.isArray(data.flags) ? { ...data.flags } : {};
        clean.items = Array.isArray(data.items) ? [...new Set(data.items.filter(i => typeof i === 'string'))] : [];
        clean.scene = typeof data.scene === 'string' ? data.scene : null;
        clean.hospitalReturn = ['intro','ch2_drive','c3_open','c4_open','c5_open'].includes(data.hospitalReturn) ? data.hospitalReturn : null;
        clean.boatRadio = { mood: ['sea','boat_upbeat','midtown'].includes(data.boatRadio?.mood) ? data.boatRadio.mood : 'sea', boosted: data.boatRadio?.boosted === true };
        clean.storyNodeIndex = Number.isInteger(data.storyNodeIndex) && data.storyNodeIndex >= 0 ? data.storyNodeIndex : 0;
        clean.storyHistory = Array.isArray(data.storyHistory) ? data.storyHistory : [];
        clean.storyActions = data.storyActions && typeof data.storyActions === 'object' && !Array.isArray(data.storyActions) ? data.storyActions : {};
        s = clean; initialized = true; notify(); return true;
      } catch (e) { loadNotice = 'Saved progress could not be read. This session will use a safe fallback; check browser storage before continuing.'; return false; }
    },
    hasSave() { try { return !!localStorage.getItem('ccs-save'); } catch (e) { return false; } },
    reset() { s = DEFAULTS(); initialized = true; loadNotice = ''; for (const key of ['ccs-save','ccs-city','ccs-city-starter']) { try { localStorage.removeItem(key); } catch (e) {} } notify(); },
  };
})();
