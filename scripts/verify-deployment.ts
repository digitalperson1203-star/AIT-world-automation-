/**
 * Automated Deployment Verification Script
 * Validates /api/health and /api/ready endpoints post-deployment.
 */
export {};

async function verifyDeployment() {
  const baseUrl = process.env.DEPLOY_TARGET_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  console.log(`[DEPLOY VERIFY] Validating deployment against target: ${baseUrl}`);

  const maxAttempts = 10;
  const delayMs = 3000;

for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    console.log(`[DEPLOY VERIFY] Checking probes (attempt ${attempt}/${maxAttempts})...`);

    let healthOk = false;
    let readyOk = false;
    try {
      // 1. Check Liveness Probe
      const healthRes = await fetch(`${baseUrl}/api/health`, { cache: 'no-store', signal: AbortSignal.timeout(5000), redirect: 'error' });
      if (healthRes.status === 200) {
        const healthData = await healthRes.json();
        if (healthData.status === 'ok') {
          healthOk = true;
        }
      }

      // 2. Check Readiness Probe
      const readyRes = await fetch(`${baseUrl}/api/ready`, { cache: 'no-store', signal: AbortSignal.timeout(5000), redirect: 'error' });
      if (readyRes.status === 200) {
        const readyData = await readyRes.json();
        if (readyData.status === 'ready') {
          readyOk = true;
        }
      }

      if (healthOk && readyOk) {
        console.log('✓ [DEPLOY VERIFY] Liveness (/api/health) and Readiness (/api/ready) passed successfully!');
        process.exit(0);
      }
    } catch (err: any) {
      console.warn(`[DEPLOY VERIFY] Target not responding yet (${err.message}). Retrying in ${delayMs / 1000}s...`);
    }

    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  console.error('❌ [DEPLOY VERIFY] Verification timed out. Deployment failed health/readiness probes!');
  process.exit(1);
}

verifyDeployment();
