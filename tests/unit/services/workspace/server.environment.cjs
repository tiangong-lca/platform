const { TestEnvironment } = require(
  require.resolve('jest-environment-node', { paths: [require.resolve('jest')] }),
);

module.exports = class WorkspaceServerEnvironment extends TestEnvironment {
  async setup() {
    await super.setup();
    // The shared setup installs browser shims before the server-only tests run.
    this.global.window = { console: this.global.console };
  }

  handleTestEvent(event) {
    if (event.name === 'run_start') delete this.global.window;
  }
};
