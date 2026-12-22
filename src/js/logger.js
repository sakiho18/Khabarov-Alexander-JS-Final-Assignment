let consoleLogging = true;
let logListener = null;

export function emitLog(message, event = {}) {
  if (consoleLogging) {
    console.log(message);
  }

  if (logListener) {
    logListener({ message, ...event });
  }
}

export function setLogListener(listener) {
  logListener = listener;
}

export function setConsoleLogging(enabled) {
  consoleLogging = enabled;
}
