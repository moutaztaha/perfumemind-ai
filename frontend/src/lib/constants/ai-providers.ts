export interface ProviderConstant {
  id: string;
  name: string;
  defaultBaseUrl: string;
  chatModels: string[];
  embeddingModels: string[];
  placeholderKey: string;
  description: string;
}

// ─── NVIDIA NIM — models fetched live from /v1/models ────────────────────────
// Chat/instruct models (support chat completions)
const NVIDIA_CHAT_MODELS = [
  // Meta Llama
  'meta/llama-4-maverick-17b-128e-instruct',
  'meta/llama-3.3-70b-instruct',
  'meta/llama-3.1-70b-instruct',
  'meta/llama-3.1-8b-instruct',
  'meta/llama-3.2-90b-vision-instruct',
  'meta/llama-3.2-11b-vision-instruct',
  'meta/llama-3.2-3b-instruct',
  'meta/llama-3.2-1b-instruct',
  'meta/llama2-70b',
  // NVIDIA Nemotron
  'nvidia/llama-3.1-nemotron-ultra-253b-v1',
  'nvidia/llama-3.3-nemotron-super-49b-v1.5',
  'nvidia/llama-3.3-nemotron-super-49b-v1',
  'nvidia/llama-3.1-nemotron-70b-instruct',
  'nvidia/llama-3.1-nemotron-51b-instruct',
  'nvidia/llama-3.1-nemotron-nano-8b-v1',
  'nvidia/nemotron-4-340b-instruct',
  'nvidia/nemotron-3-super-120b-a12b',
  'nvidia/nemotron-3-nano-30b-a3b',
  'nvidia/nemotron-nano-12b-v2-vl',
  'nvidia/nemotron-mini-4b-instruct',
  'nvidia/mistral-nemo-minitron-8b-8k-instruct',
  // Mistral
  'mistralai/mistral-large-3-675b-instruct-2512',
  'mistralai/mistral-large-2-instruct',
  'mistralai/mistral-large',
  'mistralai/mistral-medium-3.5-128b',
  'mistralai/mistral-small-4-119b-2603',
  'mistralai/mistral-nemotron',
  'mistralai/mixtral-8x22b-instruct-v0.1',
  'mistralai/mixtral-8x7b-instruct-v0.1',
  'mistralai/mistral-7b-instruct-v0.3',
  'mistralai/ministral-14b-instruct-2512',
  'nv-mistralai/mistral-nemo-12b-instruct',
  // DeepSeek
  'deepseek-ai/deepseek-v4-pro',
  'deepseek-ai/deepseek-v4-flash',
  // Qwen
  'qwen/qwen3.5-397b-a17b',
  'qwen/qwen3.5-122b-a10b',
  'qwen/qwen3-coder-480b-a35b-instruct',
  'qwen/qwen3-next-80b-a3b-instruct',
  // Google Gemma
  'google/gemma-4-31b-it',
  'google/gemma-3-12b-it',
  'google/gemma-3-4b-it',
  'google/gemma-2-2b-it',
  // Microsoft Phi
  'microsoft/phi-4-multimodal-instruct',
  'microsoft/phi-4-mini-instruct',
  'microsoft/phi-3.5-moe-instruct',
  // MoonshotAI
  'moonshotai/kimi-k2.6',
  // AI21
  'ai21labs/jamba-1.5-large-instruct',
  // Databricks
  'databricks/dbrx-instruct',
  // ByteDance
  'bytedance/seed-oss-36b-instruct',
  // OpenAI OSS (via NVIDIA)
  'openai/gpt-oss-120b',
  'openai/gpt-oss-20b',
  // IBM Granite
  'ibm/granite-3.0-8b-instruct',
  'ibm/granite-3.0-3b-a800m-instruct',
  // Writer Palmyra
  'writer/palmyra-med-70b-32k',
  'writer/palmyra-fin-70b-32k',
  'writer/palmyra-creative-122b',
  // Other
  'stepfun-ai/step-3.5-flash',
  'minimaxai/minimax-m2.7',
  'z-ai/glm-5.1',
  '01-ai/yi-large',
  'upstage/solar-10.7b-instruct',
  'abacusai/dracarys-llama-3.1-70b-instruct',
];

// Embedding models (support /embeddings endpoint)
const NVIDIA_EMBEDDING_MODELS = [
  'nvidia/llama-nemotron-embed-1b-v2',
  'nvidia/nv-embedqa-e5-v5',
  'nvidia/nv-embedqa-mistral-7b-v2',
  'nvidia/nv-embed-v1',
  'nvidia/embed-qa-4',
  'nvidia/nv-embedcode-7b-v1',
  'nvidia/llama-3.2-nv-embedqa-1b-v1',
  'baai/bge-m3',
  'snowflake/arctic-embed-l',
];

export const AI_PROVIDERS: ProviderConstant[] = [
  {
    id: 'NVIDIA',
    name: 'NVIDIA NIM',
    defaultBaseUrl: 'https://integrate.api.nvidia.com/v1',
    chatModels: NVIDIA_CHAT_MODELS,
    embeddingModels: NVIDIA_EMBEDDING_MODELS,
    placeholderKey: 'nvapi-...',
    description: 'High-performance inference for 100+ open models powered by NVIDIA GPUs.',
  },
  {
    id: 'OpenAI',
    name: 'OpenAI',
    defaultBaseUrl: 'https://api.openai.com/v1',
    chatModels: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'o1-mini', 'o1-preview'],
    embeddingModels: ['text-embedding-3-small', 'text-embedding-3-large', 'text-embedding-ada-002'],
    placeholderKey: 'sk-...',
    description: 'Industry standard models with advanced logical reasoning and multilingual support.',
  },
  {
    id: 'Anthropic',
    name: 'Anthropic Claude',
    defaultBaseUrl: 'https://api.anthropic.com',
    chatModels: [
      'claude-3-5-sonnet-latest',
      'claude-3-5-sonnet-20241022',
      'claude-3-5-haiku-latest',
      'claude-3-opus-20240229',
    ],
    embeddingModels: [],
    placeholderKey: 'sk-ant-api03-...',
    description: 'State of the art models with exceptional coding, writing, and comprehension features.',
  },
  {
    id: 'Google',
    name: 'Google Gemini',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com',
    chatModels: [
      'gemini-1.5-pro',
      'gemini-1.5-flash',
      'gemini-1.0-pro',
      'gemini-2.0-flash-exp',
    ],
    embeddingModels: ['text-embedding-004'],
    placeholderKey: 'AIzaSy...',
    description: 'Fast, cost-effective Gemini models with enormous context windows.',
  },
  {
    id: 'Custom',
    name: 'Custom Provider (OpenAI Compatible)',
    defaultBaseUrl: 'http://localhost:11434/v1',
    chatModels: ['llama3', 'mistral', 'qwen'],
    embeddingModels: [],
    placeholderKey: 'custom-key',
    description: 'Connect to local inference (e.g. Ollama, vLLM, LM Studio) or alternative cloud API gateways.',
  },
];
