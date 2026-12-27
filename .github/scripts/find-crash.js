// Finds an open fatal Crashlytics crash that has no fix yet and writes a short,
// redacted report about it. No dependencies.
//
// Usage: node find-crash.js <google-services.json>
// Env:   FIREBASE_SERVICE_ACCOUNT  service account key (JSON text)
//        HANDLED_BRANCHES          branch names already used for fixes
//        REPORT_PATH               where to write the report (default crash.md)
const crypto = require('crypto');
const fs = require('fs');

const PACKAGE = 'com.example.chatapp';
const MAX_FRAMES = 25;

const key = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
const config = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const appId = config.client.find(
  (c) => c.client_info.android_client_info.package_name === PACKAGE
).client_info.mobilesdk_app_id;
const project = appId.split(':')[1];
const base = `https://firebasecrashlytics.googleapis.com/v1alpha/projects/${project}/apps/${appId}`;
const handled = new Set((process.env.HANDLED_BRANCHES || '').split(/\s+/).filter(Boolean));

// The repository is public, so keep personal data out of everything we pass on.
const redact = (text = '') =>
  String(text)
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '<email>')
    .replace(/https?:\/\/\S+/g, '<url>')
    .replace(/\d{6,}/g, '<number>')
    .replace(/\s+/g, ' ')
    .slice(0, 300);

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

async function accessToken() {
  const now = Math.floor(Date.now() / 1000);
  const claims = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: key.client_email,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 600,
  })}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(claims), key.private_key).toString('base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${claims}.${signature}`,
    }),
  });
  if (!res.ok) throw new Error(`Sign-in failed with status ${res.status}`);
  return (await res.json()).access_token;
}

function report(issue, event) {
  const lines = [
    `# Crash ${issue.id}`,
    '',
    `App version: ${event.version?.displayName ?? 'unknown'}`,
    `Where: ${event.blameFrame?.file}:${event.blameFrame?.line} (${event.blameFrame?.symbol})`,
    '',
    '## Stack trace',
  ];
  for (const exception of event.exceptions ?? []) {
    lines.push('', `${exception.type}: ${redact(exception.exceptionMessage)}`);
    for (const frame of (exception.frames ?? []).slice(0, MAX_FRAMES)) {
      lines.push(`    at ${frame.symbol} (${frame.file}:${frame.line})`);
    }
  }
  const screens = (event.breadcrumbs ?? [])
    .map((b) => b.params?.firebase_screen_class)
    .filter(Boolean);
  if (screens.length) lines.push('', '## Screens before the crash', '', screens.join(' > '));
  return lines.join('\n') + '\n';
}

function output(values) {
  const text = Object.entries(values).map(([k, v]) => `${k}=${v}\n`).join('');
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, text);
  process.stdout.write(text);
}

(async () => {
  const headers = { Authorization: `Bearer ${await accessToken()}` };
  const get = async (path) => {
    const res = await fetch(base + path, { headers });
    if (!res.ok) throw new Error(`Crashlytics returned ${res.status}: ${(await res.text()).slice(0, 500)}`);
    return res.json();
  };

  // Covers crashes from the last 7 days. Only OPEN issues are returned.
  const top = await get('/reports/topIssues?page_size=20');
  const issue = (top.groups ?? [])
    .map((group) => group.issue)
    .find((i) => i.errorType === 'FATAL' && /^[0-9a-f]+$/.test(i.id) && !handled.has(`crash-fix/${i.id}`));
  if (!issue) {
    console.log('No new crash to fix.');
    return;
  }

  const events = await get(`/events?page_size=1&filter.issue.id=${issue.id}`);
  const event = events.events?.[0];
  if (!event) throw new Error(`No event found for issue ${issue.id}`);

  fs.writeFileSync(process.env.REPORT_PATH || 'crash.md', report(issue, event));
  const location = `${event.blameFrame?.file}:${event.blameFrame?.line}`.replace(/[^\w.$:-]/g, '');
  output({ issue_id: issue.id, location });
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
