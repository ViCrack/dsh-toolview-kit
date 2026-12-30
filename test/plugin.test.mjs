import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const clientPath = join(root, 'lib/client.js');
const mapPath = join(root, 'config/tools.json');

/** The tool names dsh-ops publishes (TOOL_PREFIX + registry entries) plus JumpServer MCP commands. */
const EXPECTED_OPS_FILE_TOOLS = [
  'ops_inspect_local_file',
  'ops_grep',
  'ops_glob',
  'ops_stat',
  'ops_diff',
  'ops_read_files',
  'ops_read_table',
  'ops_read_docx',
  'ops_read_pdf',
  'ops_replace',
  'ops_write_file',
  'ops_edit_file',
  'ops_copy',
  'ops_move',
  'ops_remove'
];
const EXPECTED_MCP_COMMANDS = [
  'mcp__jumpserver__execute_command',
  'mcp__jumpserver-prod__execute_command',
  'mcp__jumpserver__submit_command',
  'mcp__jumpserver-prod__submit_command'
];
const EXPECTED_MCP_RECEIPTS = [
  'mcp__jumpserver__get_command_result',
  'mcp__jumpserver-prod__get_command_result',
  'mcp__jumpserver__upload_file',
  'mcp__jumpserver-prod__upload_file',
  'mcp__jumpserver__download_file',
  'mcp__jumpserver-prod__download_file'
];
const EXPECTED_MCP_DATA = [
  'mcp__jumpserver__list_jobs',
  'mcp__jumpserver-prod__list_jobs',
  'mcp__jumpserver__list_assets',
  'mcp__jumpserver-prod__list_assets',
  'mcp__jumpserver__get_status',
  'mcp__jumpserver-prod__get_status'
];

function loadMap() {
  return JSON.parse(readFileSync(mapPath, 'utf8')).tools;
}

/** Minimal React stand-in: enough for createElement + useState in this plugin. */
function createReactStub() {
  const noop = () => {};
  return {
    createElement(type, props, ...children) {
      return { type, props: { ...(props || {}), children: children.length <= 1 ? children[0] : children } };
    },
    useState(initial) {
      return [typeof initial === 'function' ? initial() : initial, noop];
    }
  };
}

/** Loads lib/client.js in a fake browser + module environment, returns the plugin and registrations. */
function loadPlugin() {
  const registrations = new Map();
  const injections = [];
  let captured = null;
  const context = {
    console,
    setTimeout,
    navigator: undefined,
    document: undefined,
    window: {
      __ModuleLoader__: {
        load(options) {
          captured = options;
        }
      }
    }
  };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(readFileSync(clientPath, 'utf8'), context, { filename: 'lib/client.js' });
  assert.ok(captured, 'client.js must call window.__ModuleLoader__.load');
  assert.equal(captured.id, 'dsh-toolview-kit', 'loader id must equal the package name');

  const plugin = captured.factory((specifier) => {
    if (specifier === 'react') return createReactStub();
    throw new Error('unexpected require: ' + specifier);
  });

  const ctx = {
    slots: {
      inject(slotName, factory) {
        injections.push(slotName);
        const registration = factory();
        assert.ok(registration && (typeof registration === 'function' || typeof registration === 'object'), 'factory must return a registration disposer');
      },
      register(spec, view) {
        registrations.set(spec.key, { spec, view });
        return () => registrations.delete(spec.key);
      }
    }
  };
  plugin.apply(ctx);
  return { plugin, injections, registrations };
}

/** Flattens a React element tree into its visible text. */
function textOf(node) {
  if (node === null || node === undefined || node === false || node === true) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  if (typeof node === 'object' && typeof node.type === 'function') return textOf(node.type(node.props));
  if (typeof node === 'object' && node.props) return textOf(node.props.children);
  return '';
}

function render(registrations, toolName, props) {
  const entry = registrations.get(toolName);
  assert.ok(entry, 'no card registered for ' + toolName);
  const disclosure = { expanded: true, toggle() {} };
  return entry.view({ toolName, cwd: 'E:/demo', useDisclosure: () => disclosure, ...props });
}

test('config/tools.json covers every dsh-ops file tool and JumpServer command', () => {
  const tools = loadMap();
  for (const name of EXPECTED_OPS_FILE_TOOLS) {
    assert.ok(tools[name], 'missing mapping for ' + name);
    assert.ok(['file-read', 'file-write'].includes(tools[name].kind), name + ' must be a file card');
  }
  assert.equal(tools.ops_bash.kind, 'shell');
  for (const name of EXPECTED_MCP_COMMANDS) {
    assert.ok(tools[name], 'missing mapping for ' + name);
    assert.equal(tools[name].kind, 'mcp-shell');
  }
  for (const name of EXPECTED_MCP_RECEIPTS) {
    assert.ok(tools[name], 'missing mapping for ' + name);
    assert.equal(tools[name].kind, 'mcp-receipt');
    assert.ok(Array.isArray(tools[name].jobKeys) && tools[name].jobKeys.length > 0, name + ' must read a job id');
  }
  for (const name of EXPECTED_MCP_DATA) {
    assert.ok(tools[name], 'missing mapping for ' + name);
    assert.equal(tools[name].kind, 'mcp-data');
  }
  const writes = ['ops_replace', 'ops_write_file', 'ops_edit_file', 'ops_copy', 'ops_move', 'ops_remove'];
  for (const name of writes) assert.equal(tools[name].kind, 'file-write', name + ' must render as a write');
  assert.equal(Object.keys(tools).length, EXPECTED_OPS_FILE_TOOLS.length + EXPECTED_MCP_COMMANDS.length + EXPECTED_MCP_RECEIPTS.length + EXPECTED_MCP_DATA.length + 1);
});

test('client bundle registers one keyed toolview per mapped tool', () => {
  const tools = loadMap();
  const { plugin, injections, registrations } = loadPlugin();
  assert.equal(plugin.name, 'dsh-toolview-kit');
  assert.deepEqual(Array.from(plugin.inject), ['slots']);
  assert.equal(injections.length, Object.keys(tools).length);
  for (const slotName of injections) assert.equal(slotName, 'tool.call.toolview');
  assert.deepEqual([...registrations.keys()].sort(), Object.keys(tools).sort());
  for (const [key, entry] of registrations) {
    assert.equal(entry.spec.name, 'tool.call.toolview');
    assert.equal(entry.spec.key, key);
    assert.equal(typeof entry.view, 'function');
  }
});

test('ops_bash result renders command, output and exit code', () => {
  const { registrations } = loadPlugin();
  const element = render(registrations, 'ops_bash', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: { name: 'ops_bash', argsRaw: JSON.stringify({ command: 'echo hi', description: 'Say hi' }) },
      content: [{ type: 'text', text: 'hi\nBASH_VERSION=5.3.20\n[exit code: 0]' }],
      isError: false
    }
  });
  const text = textOf(element);
  assert.match(text, /Bash/);
  assert.match(text, /\$ echo hi/);
  assert.match(text, /BASH_VERSION=5\.3\.20/);
  assert.match(text, /exit 0/);
  assert.ok(!text.includes('[exit code: 0]'), 'exit marker must be stripped from the output body');
});

test('ops_bash script_path shows the script instead of an empty command', () => {
  const { registrations } = loadPlugin();
  const text = textOf(render(registrations, 'ops_bash', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: { name: 'ops_bash', argsRaw: JSON.stringify({ script_path: 'E:/demo/check-system-curl.sh', description: 'Probe curl' }) },
      content: [{ type: 'text', text: 'probe done\n[exit code: 7]' }],
      isError: false
    }
  }));
  assert.match(text, /Script/);
  assert.match(text, /check-system-curl\.sh/);
  assert.match(text, /exit 7/);
  assert.ok(!text.includes('Tool call'), 'a script run must not fall back to the generic summary');
  assert.ok(!text.includes('$ '), 'the script path is not a shell command line');
});

test('non-zero exit code and failure state are surfaced', () => {
  const { registrations } = loadPlugin();
  const text = textOf(render(registrations, 'ops_bash', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: { name: 'ops_bash', argsRaw: JSON.stringify({ command: 'false' }) },
      content: [{ type: 'text', text: 'boom\n[exit code: 3]' }],
      isError: false
    }
  }));
  assert.match(text, /exit 3/);
  assert.match(text, /Failed/);
  assert.match(text, /boom/);
});

test('structured ops failures settled with isError false still show as Failed', () => {
  const { registrations } = loadPlugin();
  const text = textOf(render(registrations, 'ops_edit_file', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: { name: 'ops_edit_file', argsRaw: JSON.stringify({ path: 'src/index.js', edits: [{ oldText: 'old', newText: 'new' }] }) },
      content: [{ type: 'text', text: '[cwd: E:/demo]\nerror: EDIT_CONFLICT\n[Notice: effectState=none; retry=after-input-change; phase=preflight.]' }],
      isError: false,
      meta: { opsOutcome: { status: 'error', error: { code: 'EDIT_CONFLICT', effectState: 'none' } } }
    }
  }));
  assert.match(text, /Failed/);
  assert.match(text, /EDIT_CONFLICT/);
  assert.ok(!text.includes('Done'), 'a failed outcome must not be reported as Done');
});

test('stopped, rejected and partial-failure outcomes show as Failed', () => {
  const { registrations } = loadPlugin();
  const base = {
    kind: 'tool-result',
    call: { name: 'ops_read_files', argsRaw: JSON.stringify({ files: [{ path: 'a.txt' }, { path: 'b.txt' }] }) },
    content: [{ type: 'text', text: 'read a.txt' }],
    isError: false
  };
  const stopped = textOf(render(registrations, 'ops_read_files', { phase: 'result', block: { ...base, meta: { stopped: true } } }));
  assert.match(stopped, /Failed/);
  const rejected = textOf(render(registrations, 'ops_read_files', {
    phase: 'result',
    block: { ...base, meta: { opsOutcome: { status: 'rejected', error: { code: 'POLICY_DENIED', effectState: 'none' } } } }
  }));
  assert.match(rejected, /Failed/);
  const partial = textOf(render(registrations, 'ops_read_files', {
    phase: 'result',
    block: { ...base, meta: { opsOutcome: { status: 'partial', failed: 1, complete: false } } }
  }));
  assert.match(partial, /Failed/);
});

test('ops_bash spilled output reads its exit code from meta.opsShell', () => {
  const { registrations } = loadPlugin();
  const base = {
    kind: 'tool-result',
    call: { name: 'ops_bash', argsRaw: JSON.stringify({ command: 'npm run check' }) },
    content: [{ type: 'text', text: 'build output ...\nOutput exceeded the inline budget; full text was spilled. Use read with offset/limit, or grep this path to search within it.' }],
    isError: false
  };
  const failed = textOf(render(registrations, 'ops_bash', {
    phase: 'result',
    block: { ...base, meta: { opsShell: { exitCode: 2 } } }
  }));
  assert.match(failed, /Failed/);
  assert.match(failed, /exit 2/);
  assert.ok(!failed.includes('Done'), 'a spilled non-zero shell result must not be reported as Done');
  const ok = textOf(render(registrations, 'ops_bash', {
    phase: 'result',
    block: { ...base, meta: { opsShell: { exitCode: 0 } } }
  }));
  assert.match(ok, /Done/);
  assert.match(ok, /exit 0/);
});

test('truncated reads without failed items stay Done', () => {
  const { registrations } = loadPlugin();
  const text = textOf(render(registrations, 'ops_read_files', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: { name: 'ops_read_files', argsRaw: JSON.stringify({ files: [{ path: 'a.txt' }] }) },
      content: [{ type: 'text', text: 'lines 1-50 of 500' }],
      isError: false,
      meta: { opsOutcome: { status: 'partial', failed: 0, complete: false, omitted: 10 } }
    }
  }));
  assert.match(text, /Done/);
  assert.ok(!text.includes('Failed'));
});

test('interrupted calls render as cancelled', () => {
  const { registrations } = loadPlugin();
  const text = textOf(render(registrations, 'ops_bash', {
    phase: 'result',
    block: { kind: 'tool-result', call: { name: 'ops_bash', argsRaw: '{"command":"sleep 99"}' }, content: [], error: { name: 'InterruptError', code: 'interrupted' } }
  }));
  assert.match(text, /Cancelled/);
  assert.match(text, /sleep 99/);
});

test('file write cards show the path and pending state before a result', () => {
  const { registrations } = loadPlugin();
  const text = textOf(render(registrations, 'ops_write_file', {
    phase: 'start',
    block: { phase: 'start', argsRaw: JSON.stringify({ path: 'docs/README.md', content: '# hello' }) }
  }));
  assert.match(text, /Write file/);
  assert.match(text, /docs\/README\.md/);
  assert.match(text, /Running/);
});

test('file edit cards render a themed readable diff and revision guard', () => {
  const { registrations } = loadPlugin();
  const text = textOf(render(registrations, 'ops_edit_file', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: {
        name: 'ops_edit_file',
        argsRaw: JSON.stringify({
          path: 'src/index.js',
          edits: [{ oldText: 'old line', newText: 'new line' }],
          expectedRevision: 'abc123'
        })
      },
      content: [{ type: 'text', text: 'updated' }],
      isError: false
    }
  }));
  assert.match(text, /Diff/);
  assert.match(text, /@@ edit 1 @@/);
  assert.match(text, /- old line/);
  assert.ok(text.includes('+ new line'), 'added line must keep its + prefix');
  assert.match(text, /Expected revision: abc123/);
});

test('file read cards accept the files array form', () => {
  const { registrations } = loadPlugin();
  const text = textOf(render(registrations, 'ops_read_files', {
    phase: 'start',
    block: { phase: 'start', argsRaw: JSON.stringify({ files: [{ path: 'a.txt' }, { path: 'b.txt' }] }) }
  }));
  assert.match(text, /Read files/);
  assert.match(text, /a\.txt/);
});

test('jumpserver command cards show targets and the command', () => {
  const { registrations } = loadPlugin();
  const text = textOf(render(registrations, 'mcp__jumpserver-prod__execute_command', {
    phase: 'start',
    block: { phase: 'start', argsRaw: JSON.stringify({ ips: ['10.0.0.1', '10.0.0.2'], command: 'uptime' }) }
  }));
  assert.match(text, /MCP · JumpServer Prod/);
  assert.match(text, /\$ uptime/);
  assert.match(text, /10\.0\.0\.1, 10\.0\.0\.2/);
});

test('jumpserver receipts are unwrapped into readable output', () => {
  const { registrations } = loadPlugin();
  const receipt = {
    ok: true,
    state: 'succeeded',
    job_id: 'job-9f21',
    out: 'node-a.example | CHANGED | rc=0 >>\n3.10.0-957.el7.x86_64\nup 1538 days',
    results: [
      {
        ip: '10.0.0.11',
        ok: true,
        out: 'node-a.example | CHANGED | rc=0 >>\n3.10.0-957.el7.x86_64\nup 1538 days'
      }
    ]
  };
  const text = textOf(render(registrations, 'mcp__jumpserver-prod__execute_command', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: {
        name: 'mcp__jumpserver-prod__execute_command',
        argsRaw: JSON.stringify({ ips: ['10.0.0.11'], command: 'hostname; uname -r; uptime' })
      },
      content: [{ type: 'text', text: JSON.stringify(receipt) }],
      isError: false
    }
  }));
  assert.match(text, /3\.10\.0-957\.el7\.x86_64/);
  assert.match(text, /up 1538 days/);
  assert.match(text, /job-9f21/);
  assert.match(text, /succeeded/);
  assert.ok(!text.includes('"job_id"'), 'the receipt object must not be printed as JSON');
  assert.ok(!text.includes('CHANGED | rc=0 >>'), 'the Ansible banner line must be stripped');
});

test('multi-host jumpserver receipts get one section per asset', () => {
  const { registrations } = loadPlugin();
  const receipt = {
    ok: false,
    results: [
      { ip: '10.0.0.1', ok: true, out: 'node-a | CHANGED | rc=0 >>\nSSD 12%' },
      { ip: '10.0.0.2', ok: false, out: 'node-b | FAILED | rc=2 >>\nno such file' }
    ]
  };
  const text = textOf(render(registrations, 'mcp__jumpserver-prod__execute_command', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: { name: 'mcp__jumpserver-prod__execute_command', argsRaw: JSON.stringify({ ips: ['10.0.0.1', '10.0.0.2'], command: 'df -h' }) },
      content: [{ type: 'text', text: JSON.stringify(receipt) }],
      isError: false
    }
  }));
  assert.match(text, /10\.0\.0\.1/);
  assert.match(text, /10\.0\.0\.2/);
  assert.match(text, /SSD 12%/);
  assert.match(text, /no such file/);
  assert.match(text, /exit 2/);
  assert.match(text, /Failed/);
  assert.ok(!text.includes('node-a | CHANGED'), 'per-host banners must be stripped');
});

test('receipt lookups summarize the job id before the result arrives', () => {
  const { registrations } = loadPlugin();
  const text = textOf(render(registrations, 'mcp__jumpserver__get_command_result', {
    phase: 'start',
    block: { phase: 'start', argsRaw: JSON.stringify({ job_id: 'job-42', wait_seconds: 5 }) }
  }));
  assert.match(text, /MCP · JumpServer \(receipt\)/);
  assert.match(text, /job job-42/);
  assert.match(text, /Running/);
});

test('receipt lookups unwrap the polled receipt instead of printing JSON', () => {
  const { registrations } = loadPlugin();
  const receipt = {
    job_id: 'job-7c1d9e2a',
    task_id: 'task-5b8e1f30',
    state: 'succeeded',
    ok: true,
    out: 'gw-01.example | CHANGED | rc=0 >>\n=== gateway side ===',
    results: [
      { ip: '10.0.0.12', ok: true, out: 'gw-01.example | CHANGED | rc=0 >>\n=== gateway side ===' }
    ]
  };
  const text = textOf(render(registrations, 'mcp__jumpserver-prod__get_command_result', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: {
        name: 'mcp__jumpserver-prod__get_command_result',
        argsRaw: JSON.stringify({ job_id: 'job-7c1d9e2a', wait_seconds: 5 })
      },
      content: [{ type: 'text', text: JSON.stringify(receipt) }],
      isError: false
    }
  }));
  assert.match(text, /MCP · JumpServer Prod \(receipt\)/);
  assert.match(text, /job-7c1d9e2a/);
  assert.match(text, /succeeded/);
  assert.match(text, /=== gateway side ===/);
  assert.ok(!text.includes('"job_id"'), 'the receipt object must not be printed as JSON');
  assert.ok(!text.includes('CHANGED | rc=0 >>'), 'the Ansible banner line must be stripped');
});

test('ordinary shell objects remain readable JSON instead of being treated as receipts', () => {
  const { registrations } = loadPlugin();
  const text = textOf(render(registrations, 'ops_bash', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: { name: 'ops_bash', argsRaw: '{"command":"printf object"}' },
      content: [{ type: 'text', text: JSON.stringify({ ok: true, state: 'ready', value: 'kept' }) }],
      isError: false
    }
  }));
  assert.match(text, /"value"/);
  assert.match(text, /kept/);
  assert.doesNotMatch(text, /Job:/);
});

test('asset listings render one row per host instead of raw JSON', () => {
  const { registrations } = loadPlugin();
  const payload = [
    { ip: '10.0.0.11', hostname: 'node-a.example', asset_id: 'a1' },
    { ip: '10.0.0.12', hostname: 'gw-01.example', asset_id: 'a2' }
  ];
  const text = textOf(render(registrations, 'mcp__jumpserver-prod__list_assets', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: { name: 'mcp__jumpserver-prod__list_assets', argsRaw: '{}' },
      content: [{ type: 'text', text: JSON.stringify(payload) }],
      isError: false
    }
  }));
  assert.match(text, /MCP · JumpServer Prod \(assets\)/);
  assert.match(text, /2 items/);
  assert.match(text, /10\.0\.0\.11/);
  assert.match(text, /gw-01\.example/);
  assert.ok(!text.includes('"asset_id"'), 'list rows must not dump the raw JSON object');
});

test('status payload renders as labelled fields', () => {
  const { registrations } = loadPlugin();
  const payload = { url: 'https://jms.example.com', env: 'prod', user: 'demo-user', logged_in: true, assets: 3 };
  const text = textOf(render(registrations, 'mcp__jumpserver__get_status', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: { name: 'mcp__jumpserver__get_status', argsRaw: '{}' },
      content: [{ type: 'text', text: JSON.stringify(payload) }],
      isError: false
    }
  }));
  assert.match(text, /MCP · JumpServer \(status\)/);
  assert.match(text, /url: https:\/\/jms\.example\.com/);
  assert.match(text, /env: prod/);
  assert.match(text, /assets: 3/);
  assert.ok(!text.includes('"logged_in"'), 'status fields must not be printed as JSON');
});

test('file transfer receipts show the local path and the per-asset result', () => {
  const { registrations } = loadPlugin();
  const payload = { results: [{ ip: '10.0.0.5', ok: true, out: '/data/backup/config.yml' }] };
  const text = textOf(render(registrations, 'mcp__jumpserver__upload_file', {
    phase: 'result',
    block: {
      kind: 'tool-result',
      call: {
        name: 'mcp__jumpserver__upload_file',
        argsRaw: JSON.stringify({ ips: ['10.0.0.5'], local_path: 'E:/tmp/config.yml', remote_path: '/data/backup/config.yml' })
      },
      content: [{ type: 'text', text: JSON.stringify(payload) }],
      isError: false
    }
  }));
  assert.match(text, /MCP · JumpServer \(upload\)/);
  assert.match(text, /E:\/tmp\/config\.yml/);
  assert.match(text, /10\.0\.0\.5/);
  assert.match(text, /\/data\/backup\/config\.yml/);
  assert.ok(!text.includes('"results"'), 'transfer receipts must not be printed as JSON');
});

test('card colors come from host theme tokens, not hardcoded light values', () => {
  const bundle = readFileSync(clientPath, 'utf8');
  for (const token of [
    '--dsw-alias-label-secondary',
    '--dsw-alias-label-caption',
    '--dsw-alias-markdown-code-block',
    '--dsw-alias-border-l1',
    '--dsw-alias-state-error-primary',
    '--dsw-alias-state-success-primary'
  ]) {
    assert.ok(bundle.includes(token), 'card must read host token ' + token);
  }
  assert.ok(!/#f8fafc|#172033|#637083/i.test(bundle), 'no hardcoded light surfaces or text colors');
});
