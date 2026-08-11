// Sureç ici bellek deposu. Tek VM / tek proces demo senaryosu icin yeterli;
// kalici depolama gerekmiyor (yarisma finali kisa sureli canli demo).

const flows = new Map(); // flowId -> { correlationId, phoneNumber, status, accessToken, ... }
const executions = new Map(); // executionId -> { status, startedAt, finishedAt, error, logs }

module.exports = {
  flows,
  executions,
};
