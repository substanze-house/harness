// The full design flow also verifies explicit provider/model routing.
if(process.env.MODEL_TEST_OUTPUT&&!process.env.DESIGN_TEST_OUTPUT)process.env.DESIGN_TEST_OUTPUT=process.env.MODEL_TEST_OUTPUT;
await import('./test-workspace-design.mjs');
