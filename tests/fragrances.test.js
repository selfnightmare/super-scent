import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { findMatches, fragranceProfiles } from "../fragrances.js";

test("the matcher includes every perfume listed in the brand catalog", async () => {
    const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
    const listedPerfumes = [...html.matchAll(/<article class="brand-card" id="brand-[^"]+">([\s\S]*?)<\/article>/g)]
        .flatMap(([, card]) => {
            const names = card.match(/<strong>(.*?)<\/strong>/)?.[1];
            assert.ok(names, "each brand card should list its perfumes");
            return names.split("·").map((name) => name.trim());
        })
        .sort();
    const matchedPerfumes = fragranceProfiles
        .filter((profile) => profile.brandId)
        .map((profile) => profile.name)
        .sort();

    assert.equal(listedPerfumes.length, 36);
    assert.deepEqual(matchedPerfumes, listedPerfumes);
    assert.equal(new Set(fragranceProfiles.map((profile) => profile.id)).size, fragranceProfiles.length);
});

test("all perfume profiles can match at least one selectable direction", () => {
    const notes = ["vanilla", "spicy", "fresh", "citrus", "woody", "green"];
    const matchedIds = new Set(notes.flatMap((note) => findMatches([note], "balanced").map((match) => match.id)));

    assert.equal(fragranceProfiles.length, 37);
    assert.equal(matchedIds.size, fragranceProfiles.length);
});

test("matching prioritizes shared directions and the requested intensity", () => {
    const matches = findMatches(["vanilla", "spicy"], "strong");

    assert.equal(matches[0].id, "tom-ford-tobacco-vanille");
    assert.equal(matches[0].score, 2);
    assert.ok(matches.some((match) => match.id === "nishane-ani"));
    assert.ok(findMatches([], "light").every((match) => match.score === 0));
});
