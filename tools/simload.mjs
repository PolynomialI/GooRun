// Loads the simulation sources (the same files the browser build uses) into a Node vm context.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SIM_FILES = ['src/core/math.js', 'src/sim/tunnel.js', 'src/sim/gen.js', 'src/sim/level.js', 'src/sim/sim.js', 'src/sim/loop.js', 'src/game/progress.js', 'src/game/perf.js', 'src/game/endless.js', 'src/game/portal.js'];

export function loadSim(extraFiles = []) {
  const ctx = vm.createContext({ console, Math, Float32Array, Float64Array, Int8Array, Int16Array, Uint8Array, Object, Array, Error, JSON, Promise, setTimeout, clearTimeout });
  let src = '';
  for (const f of [...SIM_FILES, ...extraFiles]) src += fs.readFileSync(path.join(ROOT, f), 'utf8') + '\n';
  // expose top-level declarations
  src += '\n;({TILE,TILE_SOLID,SHAPES,SHAPE_LIST,ROW_LEN,makePoly,polyFromShapes,genStretch,wearRows,polyAt,drumAngle,rowFrame,moverPos,tileSolidNow,validateLevel,ITEM_NAMES,moverUnder,newSave,sanitizeSave,totalDrops,goldCount,levelStars,starCount,levelCleared,worldFinished,blobUnlocked,coloursUnlocked,levelUnlocked,canSkip,canDouble,recordDouble,recordRun,recordSkip,recordFall,makeStore,makeScaler,makePortal,AD_TIMEOUT,parseChunks,endlessText,endlessSpeed,endlessWorld,ENDLESS,endlessUnlocked,recordEndless,RENDER_SCALES,LEVEL_ORDER,BLOB_UNLOCK,SKIP_AFTER_FALLS,polyLocate,polyPoint,parseLevel,tileAt,ITEM,HINTS,LevelError,STEP,TUNE,CHARS,CHAR_ORDER,EV,createSim,simStep,simSave,simLoad,spawnAt,oppositeCol,runFixed,clamp,lerp,easeInOut,wrapAngle,makeRng,hash01})';
  return vm.runInContext(src, ctx, { filename: 'sim-bundle.js' });
}

export function readLevel(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}
