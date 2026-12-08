import path from 'node:path';

export type Embedder = (texts: string[]) => Promise<number[][]>;
/** Fine-tuned on this app's activities (see training/). Used whenever it is present. */
export const FINE_TUNED = 'ygtknglc/vibecheck-e5-small';
/** The public model it was trained from, used when the fine-tuned one is missing. */
export const BASE = 'Xenova/multilingual-e5-small';
const directory = () => path.resolve(process.env.MODEL_DIR || 'models');

/**
 * Loads the fine-tuned model from models/ygtknglc/vibecheck-e5-small, or the base model if it is missing.
 * It only reaches the network when `download` is true. `onLoad` reports which model answered.
 */
export async function loadEmbedder(download = false, onLoad?: (name: string) => void): Promise<Embedder> {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.cacheDir = directory();
  env.localModelPath = directory();
  env.allowLocalModels = true;
  env.allowRemoteModels = download;
  const names = process.env.MODEL_NAME ? [process.env.MODEL_NAME] : [FINE_TUNED, BASE];
  let failure: unknown;
  for (const name of names) {
    try {
      const extract = await pipeline('feature-extraction', name, { dtype: 'q8' });
      onLoad?.(name);
      return async texts => (await extract(texts, { pooling: 'mean', normalize: true })).tolist() as number[][];
    } catch (error) { failure = error; }
  }
  throw failure;
}
