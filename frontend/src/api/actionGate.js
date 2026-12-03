// Lets a success toast fired right after store.act() wait for the server result:
// the toast is shown only if the action actually succeeded (errors are toasted by the store).
export const gate = { promise: null, at: 0 };
export const armGate = (promise) => { gate.promise = promise; gate.at = performance.now(); };
