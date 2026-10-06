/**
 * Lets Node run the app's TypeScript modules directly: the app imports
 * without extensions (Metro resolves them), so try `.ts` / `.tsx` here too.
 *
 * Use: node --import ./scripts/ts-resolve.mjs <script>
 */
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (err) {
      if (!specifier.startsWith('.')) throw err;
      for (const ext of ['.ts', '.tsx']) {
        try {
          return next(specifier + ext, context);
        } catch {}
      }
      throw err;
    }
  },
});
