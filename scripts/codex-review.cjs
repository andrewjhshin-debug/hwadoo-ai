// 배포 전 Codex 리뷰. 아직 push 안 한 커밋(origin/main 이후)을 Codex에게 리뷰받고,
// 결과를 .claude/codex-review.txt 에 현재 HEAD 와 함께 남긴다.
// 배포 훅(claude-deploy-gate.cjs)은 이 기록의 HEAD 가 지금 HEAD 와 같을 때만 push·deploy 를 통과시킨다.
//   node tools/codex-review.cjs
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const git = (...a) => spawnSync('git', a, { cwd: root, encoding: 'utf8' }).stdout.trim();
// firebase deploy 는 작업 트리를 그대로 올리므로, 기록은 HEAD 가 아니라 작업 트리 지문에 묶는다.
const head = require('./claude-deploy-gate.cjs').treeFingerprint();
const r = spawnSync('codex review --base origin/main && codex review --uncommitted', { cwd: root, encoding: 'utf8', shell: true });
const out = (r.stdout || '') + (r.stderr || '');
if (r.status !== 0) {
  console.error('Codex 리뷰 실행 실패:\n' + out.slice(-2000));
  process.exit(1);
}
fs.writeFileSync(path.join(root, '.claude', 'codex-review.txt'), `HEAD ${head}\n\n${out}`);
console.log(out);
console.log('\n리뷰 기록: .claude/codex-review.txt — 지적 사항을 사용자에게 보고하고, 고칠지 정한 뒤 배포한다.');
