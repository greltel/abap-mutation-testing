import { boolean } from "./boolean.ts";
import { comparisonBoundary } from "./comparison_boundary.ts";
import { comparisonNegation } from "./comparison_negation.ts";
import { logical } from "./logical.ts";
import type { Mutator } from "./mutator.ts";

export const allMutators: readonly Mutator[] = [comparisonBoundary, comparisonNegation, logical, boolean];
