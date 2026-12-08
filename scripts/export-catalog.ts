/** Writes the activity catalog to training/data/catalog.json, the input of the fine-tuning pipeline. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { catalog } from '../server/engine/catalog';

mkdirSync('training/data', { recursive: true });
writeFileSync('training/data/catalog.json', `${JSON.stringify(catalog, null, 1)}\n`);
console.log(`${catalog.length} etkinlik training/data/catalog.json dosyasına yazıldı.`);
