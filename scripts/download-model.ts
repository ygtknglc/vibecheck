/** Fetches the local text-understanding model once, into models/. */
import { loadEmbedder } from '../server/engine/embedder';
const embed = await loadEmbedder(true);
const [vector] = await embed(['query: merhaba']);
console.log(`Model hazır (${vector.length} boyut).`);
