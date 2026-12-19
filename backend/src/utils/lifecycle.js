// Process-wide shutdown flag. Readiness probes return 503 once set so load
// balancers stop routing traffic while the server drains.
let shuttingDown = false;
module.exports = {
  isShuttingDown: () => shuttingDown,
  setShuttingDown: () => {
    shuttingDown = true;
  },
};