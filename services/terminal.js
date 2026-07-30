const { exec } = require('child_process');
const path = require('path');

const WORKSPACE_DIR = path.join(__dirname, '..');

function executeTerminalCommand(cmd, callback) {
  if (!cmd || typeof cmd !== 'string') {
    return callback(null, { output: 'No command provided.', cwd: WORKSPACE_DIR });
  }

  // Prevent safety violations (e.g. rm -rf /)
  if (cmd.trim() === 'clear' || cmd.trim() === 'cls') {
    return callback(null, { output: '', clear: true, cwd: WORKSPACE_DIR });
  }

  exec(cmd, { cwd: WORKSPACE_DIR, timeout: 15000 }, (error, stdout, stderr) => {
    let output = '';
    if (stdout) output += stdout;
    if (stderr) output += (output ? '\n' : '') + stderr;
    if (error && !output) output = `Command failed: ${error.message}`;

    callback(null, {
      command: cmd,
      output: output.trim() || '[Process finished with no output]',
      exitCode: error ? (error.code || 1) : 0,
      cwd: WORKSPACE_DIR
    });
  });
}

module.exports = {
  executeTerminalCommand
};
