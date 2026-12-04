import './src/services/agent-loop/tools';
import { getTool } from './src/services/agent-loop/registry';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

const root = path.join(os.homedir(), '.Sally');
const sig = new AbortController().signal;
const edit = getTool('file_edit')!;
const read = getTool('file_read')!;

async function main() {
  await fs.mkdir(path.join(root, 'smoke'), { recursive: true });
  const p = '/smoke/edit.md';
  console.log('1 create:', await edit.execute({ path: p, new_text: '# Title\n\nline two\nline three\n' }, sig));
  console.log('2 replace unique:', await edit.execute({ path: p, old_text: 'line two', new_text: 'LINE TWO (edited)' }, sig));
  console.log('3 replace ambiguous:', await edit.execute({ path: p, old_text: 'line', new_text: 'x' }, sig));
  console.log('4 replace notfound:', await edit.execute({ path: p, old_text: 'no such text here', new_text: 'x' }, sig));
  console.log('5 insert line 2:', await edit.execute({ path: p, insert_line: 2, new_text: 'inserted between title and line two' }, sig));
  console.log('6 append EOF (5):', await edit.execute({ path: p, insert_line: 5, new_text: 'appended at end' }, sig));
  console.log('7 insert beyond EOF:', await edit.execute({ path: p, insert_line: 99, new_text: 'x' }, sig));
  console.log('8 traversal:', await edit.execute({ path: '../../etc/passwd', new_text: 'x' }, sig));
  console.log('--- final content ---');
  console.log(await read.execute({ path: p }, sig));
  await fs.rm(path.join(root, 'smoke'), { recursive: true, force: true });
}
main().catch(e => { console.error('SMOKE FAIL', e); process.exit(1); });
