// Claude Code Stop 훅: 턴이 끝날 때 코드가 마지막 검사 뒤로 바뀌었으면 타입 검사(tsc --noEmit)를 돌린다.
// 편집 도구든 셸 명령이든 실제 작업 트리 상태(HEAD + .md 외 변경 내용)로 판단한다.
// 실패하면 exit 2로 Claude가 끝내지 못하고 고치게 한다.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const stamp = path.join(root, '.claude', '.last-checked');
const SKIP = [':(exclude)*.md', ':(exclude).claude', ':(exclude).firebase', ':(exclude).cmp', ':(exclude)_shots', ':(exclude)public/obj'];
const git = (...a) => spawnSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).stdout;
// 새로 만든(추적 안 되는) 파일은 diff 에 안 잡히므로 내용 해시를 따로 더한다.
const untracked = skip => spawnSync('git', ['hash-object', '--stdin-paths'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28,
  input: git('ls-files', '-o', '--exclude-standard', '--', ...skip) }).stdout;

let input = '';
process.stdin.on('data', d => (input += d)).on('end', () => {
  const ev = JSON.parse(input || '{}');
  const state = git('rev-parse', 'HEAD') + git('status', '--porcelain', '--', ...SKIP) + git('diff', 'HEAD', '--', ...SKIP) + untracked(SKIP);
  const fp = crypto.createHash('sha1').update(state).digest('hex');
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === fp) return;

  const r = spawnSync('node', ['node_modules/typescript/bin/tsc', '--noEmit'], { cwd: root, encoding: 'utf8' });
  if (r.status === 0) { fs.writeFileSync(stamp, fp); return; }
  const out = (r.stdout + r.stderr).split('\n').filter(l => /error TS|not ok|실패|Error/.test(l)).slice(0, 30).join('\n');
  // 한 번 고치게 했는데도 실패하면 무한 반복을 막고 끝내게 두되, 사용자에게 경고를 띄운다.
  // 두 번째여도 막는다(Codex 리뷰). 소유자가 일부러 끝내게 하려면 HWADU_ALLOW_TSC_FAIL=1
  if (ev.stop_hook_active && process.env.HWADU_ALLOW_TSC_FAIL === '1') {
    process.stdout.write(JSON.stringify({ systemMessage: '⚠ 타입 검사가 실패한 상태로 끝났습니다. 배포하지 마세요.\n' + out }));
    return;
  }
  process.stderr.write('타입 검사(npx tsc --noEmit) 실패. 고친 뒤 다시 끝내라:\n' + out);
  process.exit(2);
});
