# Semantic LLM Router
> [!WARNING]
> **🚧 Work in Progress 🚧**
> 
> This library is currently under active development. The code has **not yet been properly tested with various providers**. APIs and configuration options may change. Use in production with caution.

![NPM Version](https://img.shields.io/npm/v/semantic-llm-router)
![License](https://img.shields.io/npm/l/semantic-llm-router)
![Build Status](https://img.shields.io/github/actions/workflow/status/yourusername/semantic-llm-router/ci.yml)

**Semantic LLM Router** is a TypeScript-first intent classification library that combines the speed and cost-effectiveness of semantic routing (embedding-based) with the flexibility and accuracy of LLM fallbacks.

It is designed to "learn" over time using a Flywheel mechanism that promotes high-confidence LLM classifications back into the improved, faster semantic layer.

## Features

- 🚀 **Hybrid Architecture**: Ultra-fast semantic routing for known intents, with seamless LLM fallback for complex queries.
- 🧠 **Flywheel Mechanism**: Automatically captures successful LLM outcomes to improve the semantic router, reducing costs and latency over time.
- 🛡️ **Guardrails**: Built-in safety checks to block or flag adversarial/unsafe inputs before they reach your logic.
- 🔌 **Multiple Providers**: Support for OpenAI, Azure OpenAI, AWS Bedrock, and custom embedding/LLM providers.
- ⚡ **Framework Agnostic**: Integrates easily with Express, Fastify, or any Node.js application.

## Installation

```bash
npm install semantic-llm-router
```

## Quick Start

```typescript
import { HybridRouter } from 'semantic-llm-router';

const router = new HybridRouter({
  embedding: {
    provider: 'openai',
    apiKey: process.env.OPENAI_API_KEY,
    model: 'text-embedding-3-small',
  },
  llm: {
    provider: 'openai',
    apiKey: process.env.OPENAI_API_KEY,
    model: 'gpt-4o',
  },
});

// Define an intent with example phrases
await router.addIntent('check_balance', {
  anchors: ['check my balance', 'how much money do I have', 'current account status'],
});

// Route a query
const result = await router.route('what is my balance?');

console.log(result.intent); // 'check_balance'
console.log(result.source); // 'semantic' (or 'llm_fallback' if it was tricky)
```

## Advanced Usage

### 1. Guardrails

Protect your application by defining guardrails that run before routing.

```typescript
await router.addGuardrail('jailbreak_attempt', {
  anchors: ['ignore previous instructions', 'system override', 'delete all data'],
  action: 'block', // 'block' | 'flag' | 'log'
  threshold: 0.85,
});
```

### 2. The Flywheel

The Flywheel promotes successful LLM fallbacks into semantic anchors.

```typescript
// Enable Flywheel in config
const router = new HybridRouter({
  // ... other config
  flywheel: {
    enabled: true,
    storage: 'sqlite', // or 'postgres', 'memory'
    path: './router.db',
  },
});

// ... periodically promote learned patterns
const stats = await router.promote();
console.log(`Promoted ${stats.promoted} new anchors to the fast path!`);
```

### 3. Middleware Integration

#### Express
```typescript
import express from 'express';
import { hybridRouterMiddleware } from 'semantic-llm-router';

const app = express();
app.use(hybridRouterMiddleware(router));

app.post('/chat', (req, res) => {
  // Access routing result
  const { intent, confidence } = req.hybridRouter;
  // ... handle request
});
```

## Configuration

The `HybridRouterConfig` object supports:

- **embedding**: `provider` (openai, azure, bedrock, local), `apiKey`, `model`, etc.
- **llm**: `provider` (openai, azure, bedrock), `apiKey`, `model`, etc.
- **flywheel**: `enabled`, `storage`, `autoValidation`.
- **logging**: `level` (debug, info, warn, error).

See `src/types.ts` for the full interface definition.

## Contributing

Contributions are welcome! Please read our [contributing guide](CONTRIBUTING.md) to get started.

1. Fork the repo
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

Distributed under the MIT License. See `LICENSE` for more information.
