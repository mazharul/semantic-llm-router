import { HybridRouter } from '../src/index';
import './mocks'; // Register mocks

async function main() {
    console.log('Initializing Router...');

    // Vectors for "hello" and "hi" (similar) vs "bye" (different)
    // Simplified 3D vectors for visual clarity in this mock
    const v1 = [1, 0, 0]; // hello
    const v2 = [0.9, 0.1, 0]; // hi
    const v3 = [0, 1, 0]; // bye

    const router = new HybridRouter({
        embedding: {
            provider: 'mock',
            predefined: {
                'hello': v1,
                'hi': v2, // should match 'hello' well
                'bye': v3,
            }
        },
        llm: {
            provider: 'mock',
        },
        flywheel: {
            enabled: true,
            storage: 'memory'
        },
        defaultThreshold: 0.8
    });

    await router.initialize();

    // Add intent
    console.log('Adding intent: greeting');
    await router.addIntent('greeting', {
        anchors: ['hello']
    });

    // Test Semantic Match
    console.log('\n--- Test 1: Semantic Match ---');
    const result1 = await router.route('hi'); // should be close to 'hello'
    console.log('Query: "hi"');
    console.log('Result:', JSON.stringify(result1, null, 2));

    // Test LLM Fallback
    console.log('\n--- Test 2: LLM Fallback ---');
    const result2 = await router.route('complex query'); // 'complex' trigger in mock LLM
    console.log('Query: "complex query"');
    console.log('Result:', JSON.stringify(result2, null, 2));

    // Check Flywheel
    if (router.flywheel) {
        console.log('\n--- Test 3: Flywheel Metrics ---');
        const metrics = await router.flywheel.getMetrics();
        console.log('Flywheel Metrics:', metrics);
    }
}

main().catch(console.error);
