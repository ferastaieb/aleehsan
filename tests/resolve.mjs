// Lets Node's test runner load the app's TypeScript files directly.
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "server-only") {
      return { url: "data:text/javascript,", shortCircuit: true };
    }
    const isRelative = specifier.startsWith(".") && !/\.[a-z]+$/.test(specifier);
    return next(isRelative ? `${specifier}.ts` : specifier, context);
  },
});
