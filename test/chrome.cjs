const { spawn } = require('node:child_process');
const { existsSync, mkdtempSync, realpathSync, rmSync } = require('node:fs');
const { StringDecoder } = require('node:string_decoder');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

async function waitFor(check, description) {
  const until = Date.now() + 12_000;
  while (Date.now() < until) {
    const value = await check();
    if (value) return value;
    await delay(80);
  }
  throw new Error('Timed out waiting for ' + description);
}

function browserPath() {
  const candidates = [
    process.env.CBI_CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  return candidates.find((candidate) => candidate && existsSync(candidate));
}

async function openChrome(binary, url) {
  const profile = mkdtempSync(path.join(tmpdir(), 'cbi-chrome-test-'));
  const browser = spawn(binary, [
    '--headless=new', '--disable-gpu', '--in-process-gpu', '--no-first-run', '--disable-extensions',
    '--remote-debugging-pipe', '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], windowsHide: true });
  let errors = '';
  browser.stderr.on('data', (chunk) => { errors = (errors + chunk).slice(-1500); });

  async function close() {
    if (browser.pid && browser.exitCode === null) {
      const exited = new Promise((resolve) => browser.once('exit', resolve));
      browser.kill();
      await Promise.race([exited, delay(2000)]);
    }
    const target = realpathSync(profile);
    if (path.dirname(target) !== realpathSync(tmpdir()) || !path.basename(target).startsWith('cbi-chrome-test-')) {
      throw new Error('Unexpected browser profile path.');
    }
    try { rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 }); }
    catch (failure) { if (failure.code !== 'EBUSY' && failure.code !== 'EPERM') throw failure; }
  }

  try {
    let id = 0;
    const requests = new Map();
    const rejectPending = (failure) => {
      for (const handler of requests.values()) handler.reject(failure);
      requests.clear();
    };
    browser.on('error', rejectPending);
    browser.on('exit', (code) => rejectPending(new Error('Chrome exited with code ' + code + ': ' + errors)));
    browser.stdio[3].on('error', rejectPending);
    const decoder = new StringDecoder('utf8');
    let buffer = '';
    browser.stdio[4].on('data', (data) => {
      const packets = (buffer + decoder.write(data)).split('\0');
      buffer = packets.pop();
      for (const value of packets) {
        if (!value) continue;
        const packet = JSON.parse(value);
        const handler = requests.get(packet.id);
        if (!handler) continue;
        requests.delete(packet.id);
        if (packet.error) handler.reject(new Error(packet.error.message));
        else handler.resolve(packet.result);
      }
    });
    const sendCommand = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const requestId = ++id;
      const timeout = setTimeout(() => {
        requests.delete(requestId);
        reject(new Error('Chrome command timed out: ' + method + '. ' + errors));
      }, 12_000);
      requests.set(requestId, {
        resolve: (result) => { clearTimeout(timeout); resolve(result); },
        reject: (failure) => { clearTimeout(timeout); reject(failure); },
      });
      browser.stdio[3].write(JSON.stringify({ id: requestId, method, params, sessionId }) + '\0');
    });
    const { targetInfos } = await sendCommand('Target.getTargets');
    const targetId = targetInfos.find((target) => target.type === 'page').targetId;
    const { sessionId } = await sendCommand('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => sendCommand(method, params, sessionId);
    const evaluate = async (operation, ...args) => {
      const result = await send('Runtime.evaluate', {
        expression: '(' + operation.toString() + ')(...' + JSON.stringify(args) + ')',
        returnByValue: true, awaitPromise: true,
      });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    };
    await send('Page.navigate', { url });
    return { send, evaluate, close };
  } catch (failure) { await close(); throw failure; }
}

module.exports = { browserPath, openChrome, waitFor };
