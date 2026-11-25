import type { construction } from "../construction";
import { parseFormula } from "../import/dgp_formula";
import type { DgoContext } from "./construction_object";
import type { expression_object } from "./expression_object";
import {
    MAX_LIST_COUNT,
    type list_object,
    type ListNature,
} from "./list_object";
import {
    MAX_REPEATED,
    repeating_list_object,
    type Repetition,
} from "./repeating_list_object";

const NO_COUNT = parseFormula("0");

// The image of a list by a transformation, that of each of its elements.
export class list_image_object extends repeating_list_object {
    look = "Seq";

    constructor(
        c: construction,
        name: string | null | undefined,
        nature: ListNature,
        vec3: boolean,
        readonly source: list_object,
        repetition: Repetition,
        // The rank of the element mapped.
        private rank: expression_object,
        // Its entry.
        private entry: (context: DgoContext) => [string, unknown],
    ) {
        super(c, name, nature, NO_COUNT, [], new Map(), vec3, repetition);
        this.addParents(source);
    }

    dgo(context: DgoContext): [string, unknown] {
        return this.entry(context);
    }

    computeGeometry(): void {
        const items: typeof this.items = [];
        const natures: ListNature[] = [];
        const { source } = this;
        const count = source.defined
            ? Math.min(source.elements.length, MAX_REPEATED)
            : 0;
        this.curved = false;
        for (let k = 1; k <= count && items.length < MAX_LIST_COUNT; k++) {
            this.rank.value = k;
            this.repeat(items, natures);
        }
        this.repeated(items, natures);
    }
}
