import path from 'node:path';

export type Embedder = (texts: string[]) => Promise<number[][]>;
export const MODEL = 'Xenova/multilingual-e5-small';
const directory = () => path.resolve(process.env.MODEL_DIR || 'models');

/** Loads the model from disk. It only reaches the network when `download` is true. */
export async function loadEmbedder(download = false): Promise<Embedder> {
  const { pipeline, env } = await import('@huggingface/transformers');
  env.cacheDir = directory();
  env.allowRemoteModels = download;
  const extract = await pipeline('feature-extraction', MODEL, { dtype: 'q8' });
  return async texts => (await extract(texts, { pooling: 'mean', normalize: true })).tolist() as number[][];
}
