// Preview by default. Uses Application Default Credentials only when run directly.
const projectId = 'guriapp123';

function parse(args) {
  const [uid, ...flags] = args;
  const sadmin = flags.includes('--sadmin');
  const apply = flags.includes('--apply');
  const confirm = '--confirm-uid=' + uid;
  if (!uid || uid.length > 128 || uid.startsWith('-') || /[\s\p{C}]/u.test(uid) ||
      new Set(flags).size !== flags.length ||
      flags.some(f => f !== '--sadmin' && f !== '--apply' && !(sadmin && apply && f === confirm))) {
    throw Error('Usage: node scripts/grant-admin.cjs UID [--sadmin] [--apply [--confirm-uid=UID]]');
  }
  if (apply && sadmin && !flags.includes(confirm)) {
    throw Error('Superadmin requires an exact --confirm-uid=UID match. Preview first without --apply.');
  }
  return {uid, sadmin, apply};
}

async function grant(args, getService, log = console.log) {
  const {uid, sadmin, apply} = parse(args);
  const auth = getService(projectId);
  const user = await auth.getUser(uid);
  if (user.disabled || user.uid !== uid) throw Error('Account unavailable.');
  const before = user.customClaims || {};
  const changes = sadmin ? {role:'sadmin'} : {admin:true};
  const matches = claims => sadmin ? claims?.role === 'sadmin' : claims?.admin === true;
  if (matches(before)) {
    log('Already granted', {projectId, uid, changes});
    return;
  }
  const summary = {projectId, uid, previous:sadmin ? before.role : before.admin, changes};
  if (!apply) {
    log('Preview only. Other claims will be preserved.', summary);
    return;
  }
  await auth.setCustomUserClaims(uid, {...before, ...changes});
  if (!matches((await auth.getUser(uid)).customClaims)) throw Error('Claim verification failed.');
  log('Verified', summary);
}

module.exports = {grant};
if (require.main === module) {
  grant(process.argv.slice(2), projectId => {
    const {initializeApp, applicationDefault} = require('firebase-admin/app');
    const {getAuth} = require('firebase-admin/auth');
    return getAuth(initializeApp({projectId, credential:applicationDefault()}));
  }).catch(error => {
    console.error(error.code || error.message);
    process.exitCode = 1;
  });
}
