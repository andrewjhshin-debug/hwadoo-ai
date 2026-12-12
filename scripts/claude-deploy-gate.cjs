// Claude Code PreToolUse 훅: 배포로 이어지는 명령(git push, firebase deploy, vercel·규칙 배포)을
// 지금 HEAD 에 대한 Codex 리뷰 기록이 없으면 막는다. main push 는 Vercel 이 곧바로 운영에 배포한다.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
// HEAD + 커밋 안 한 변경(.claude·.firebase 제외) 지문. 리뷰 뒤 무엇이든 바뀌면 다시 리뷰받아야 한다.
function treeFingerprint() {
  const git = (...a) => spawnSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).stdout;
  // 만들어지는 기록만 뺀다. .claude/settings.json(훅 설정)은 지문에 넣는다
  const skip = [':(exclude).claude/codex-review.txt', ':(exclude).claude/.last-checked', ':(exclude).claude/worktrees', ':(exclude).claude/settings.local.json', ':(exclude).firebase'];
  return require('crypto').createHash('sha1')
    .update(git('rev-parse', 'HEAD') + git('status', '--porcelain', '--', ...skip) + git('diff', 'HEAD', '--', ...skip) +
      spawnSync('git', ['hash-object', '--stdin-paths'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, input: git('ls-files', '-o', '--exclude-standard', '--', ...skip) }).stdout)
    .digest('hex');
}
module.exports = { treeFingerprint };
if (require.main !== module) return;
// ponytail: 클라이언트 쪽 목줄이다. AI가 일부러 우회하는 것까지 막는 보안 장치는 아니다(그건 GitHub 브랜치 보호의 몫).
let input = '';
process.stdin.on('data', d => (input += d)).on('end', () => {
  const cmd = ((JSON.parse(input || '{}').tool_input) || {}).command || '';
  if (!/git\s+push|firebase(\.cmd)?\s+deploy|rules:deploy|\bvercel\b/.test(cmd)) return;
  const head = treeFingerprint();
  let rec = '';
  try { rec = fs.readFileSync(path.join(root, '.claude', 'codex-review.txt'), 'utf8').split('\n')[0]; } catch {}
  if (rec === `HEAD ${head}`) return;
  process.stderr.write('배포 전 Codex 리뷰가 없다(또는 리뷰 뒤 커밋이 바뀌었다). 먼저 `node scripts/codex-review.cjs` 를 돌리고, 지적 사항을 사용자에게 보고한 뒤 배포 승인을 받아라.');
  process.exit(2);
});
