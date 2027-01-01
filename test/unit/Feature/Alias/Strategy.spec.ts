import { mock } from "jest-mock-extended";
import Alias from "@src/Feature/Alias/Alias";
import { StrategyInterface } from "@src/Feature/Alias/Interfaces";
import AdjustStrategy from "@src/Feature/Alias/Strategy/AdjustStrategy";
import EnsureStrategy from "@src/Feature/Alias/Strategy/EnsureStrategy";
import ReplaceStrategy from "@src/Feature/Alias/Strategy/ReplaceStrategy";
import FeatureService from "@src/Feature/FeatureService";
import { ResolverInterface } from "@src/Resolver/Interfaces";

const resolver = mock<ResolverInterface>();
const service = mock<FeatureService>();
service.createResolver.mockReturnValue(resolver);

type StrategyClass = new (service: FeatureService) => StrategyInterface;

const process = (Strategy: StrategyClass, title: string, path: string, data: { aliases?: unknown }) => {
    resolver.resolve.mockReturnValue(title);
    const alias = new Alias(data);
    new Strategy(service).process(alias, path);
    return alias.isChanged();
};

describe.each<[string, StrategyClass, string | string[]]>([
    ["Adjust", AdjustStrategy, ["Title"]],
    ["Ensure", EnsureStrategy, "Title"],
    ["Replace", ReplaceStrategy, "Title"],
])("Test %s strategy", (_, Strategy, expected) => {
    test("Should set an alias, because the title differs from the filename", () => {
        const data = {};
        expect(process(Strategy, "Title", "path/to/note.md", data)).toBe(true);
        expect(data).toEqual({ aliases: expected });
    });

    test.each(["My note.md", "path/to/My note.md"])("Should skip a title equal to the filename of %s", path => {
        const data = {};
        expect(process(Strategy, "My note", path, data)).toBe(false);
        expect(data).toEqual({});
    });

    test("Should keep dots in the filename when comparing", () => {
        expect(process(Strategy, "v1.2", "path/v1.2.md", {})).toBe(false);
        expect(process(Strategy, "v1", "path/v1.2.md", {})).toBe(true);
    });

    test("Should leave existing aliases alone, because the title is the filename", () => {
        const data = { aliases: ["mine"] };
        expect(process(Strategy, "My note", "My note.md", data)).toBe(false);
        expect(data).toEqual({ aliases: ["mine"] });
    });
});
