/**
 * Fetches the local text-understanding model once, into models/.
 * Tries the fine-tuned VibeCheck model on the Hugging Face Hub first, then the base model.
 * A model built locally with training/ (models/ygtknglc/vibecheck-e5-small) is used as is.
 */
import { loadEmbedder } from '../server/engine/embedder';
let name = '';
const embed = await loadEmbedder(true, loaded => { name = loaded; });
const [vector] = await embed(['query: merhaba']);
console.log(`Model hazır: ${name} (${vector.length} boyut).`);
