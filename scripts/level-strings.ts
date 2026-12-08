// Lists every English text in the level data, once each, as JSON (for translation work).
import { ALL_LEVELS } from '../src/levels';
import { levelTexts } from '../src/i18n/levelTexts';

const seen = new Set<string>();
for (const l of ALL_LEVELS) for (const s of levelTexts(l)) seen.add(s);
console.log(JSON.stringify([...seen], null, 1));
