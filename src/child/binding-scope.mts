import { PUBLICATION_BINDING } from '../artifacts/publication.mts';
import { canonical } from '../session/codec.mts';
import type { Bindings } from '../session/definition.mts';

// All authority stays in the admitted parent. Main-only adapters are not Child capabilities.
export function childBindings(bindings: Bindings) {
  return {
    ...bindings,
    adapters: bindings.adapters.filter((b) => canonical(b) !== canonical(PUBLICATION_BINDING))
  };
}
