import {test} from "node:test";
import assert from "node:assert/strict";
import {source} from "./helpers.mjs";

const {
    LAST_STEP, PAGE_SIZE, cost, filters, filterError, paginate, pageForStep,
    restoreQuery, routeSummary, search
} = await source("src/js/QuestQuery.js");

const find = input => search(filters(input));
const steps = tasks => tasks.map(task => task.step);

test("36 tasks per page, including the partial last page, with no omissions", () => {
    const tasks = find();
    assert.equal(PAGE_SIZE, 36);
    assert.equal(LAST_STEP, 1001);
    assert.equal(paginate(tasks, 1).count, 28);
    const pages = Array.from({length: 28}, (_, i) => paginate(tasks, i + 1).items);
    assert.equal(pages[0].length, 36);
    assert.equal(pages[27].length, 29);
    assert.deepEqual(steps(pages.flat()), Array.from({length: 1001}, (_, i) => i + 1));
    assert.equal(pageForStep(tasks, 36), 1);
    assert.equal(pageForStep(tasks, 37), 2);
    assert.equal(pageForStep(tasks, 1001), 28);
});

test("search runs before paging and jump uses the filtered index", () => {
    const matches = find({name: " 家电下乡 "});
    assert.equal(matches.length, 32);
    assert.equal(pageForStep(matches, 300), 1);
    assert.equal(pageForStep(matches, 301), null);
    assert.deepEqual(steps(find({name: "家电", stepStart: 261, stepStop: 300})), [261, 300]);
    const tail = find({stepStart: 960, stepStop: ""});
    assert.equal(pageForStep(tail, 1001), 2);
    assert.equal(paginate(tail, 7).current, 2);
    assert.deepEqual(paginate(find({name: "不存在的任务"}), 5).items, []);
});

test("a building and threshold must match the same bonus, including non-first groups", () => {
    const q = {stepStart: 29, stepStop: 29, building: "电厂", buffValue: 200};
    assert.equal(find(q).length, 0); // 零件厂 has 200%, 电厂 only 100%
    assert.equal(find({...q, buffComparison: "<="}).length, 1);
    assert.equal(find({...q, buffValue: 100, buffComparison: "="}).length, 1);
    assert.equal(find({...q, building: "商贸中心", buffValue: 100}).length, 1);
    assert.equal(find({building: "零件厂", buffValue: 200}).length, 32);
    assert.equal(find({buffValue: 200, buffComparison: "="}).some(t => t.step === 29), true);
});

test("introductory tasks keep their special bonuses without affecting repeats", () => {
    const tasks = find();
    assert.deepEqual(tasks.slice(0, 3).map(q => q.buffs[0].map(b => b.buff)), [[10], [20], [10]]);
    assert.deepEqual(tasks[10].buffs[0].map(b => b.buff), [20, 30]);
});

test("cost uses raw amounts across all stages, including non-matching tasks", () => {
    const f = filters({stepStart: 261, name: "家电下乡"});
    const route = routeSummary(f, search(f));
    assert.equal(route.next.step, 300);
    assert.equal(route.end, 299);
    assert.equal(route.coins, "795hh");
    assert.equal(route.contribution, 840);
    assert.deepEqual(cost(6, 7), {coins: "4.18T", contribution: 120}); // 4.17T if rounded first
    assert.deepEqual(cost(1, 3), {coins: "251M", contribution: 0});
    assert.deepEqual(cost(6, 6), {coins: "555B", contribution: 120});
    assert.deepEqual(cost(1001, 1001), {coins: "97.7ii", contribution: 220});
});

test("only explicit ranges or later matches have a cost summary", () => {
    const summary = input => routeSummary(filters(input), find(input));
    assert.equal(summary({}), null);
    assert.equal(summary({stepStart: 970, name: "家电下乡"}), null);
    assert.equal(summary({stepStart: 971, name: "家电下乡"}), null);
    assert.equal(summary({stepStart: 260, stepStop: 259}), null);
    assert.deepEqual(summary({stepStart: 6, stepStop: 7}),
        {start: 6, end: 7, coins: "4.18T", contribution: 120});
});

test("empty bounds, invalid ranges and negative values", () => {
    assert.equal(find({stepStart: "", stepStop: ""}).length, 1001);
    for (const bad of [{stepStart: 5, stepStop: 3}, {stepStart: 0}, {stepStart: 1.1},
        {stepStop: 1002}, {buffValue: -10}]) {
        assert.ok(filterError(filters(bad)));
        assert.deepEqual(find(bad), []);
    }
});

test("restoring query preferences handles bad JSON, stale pages and filtered-out targets", () => {
    const defaults = {filter: filters(), page: 1, step: null};
    for (const raw of [null, "{", "false", '{"filter":{"stepStart":-1}}']) {
        assert.deepEqual(restoreQuery(raw), defaults);
    }
    const saved = {filter: filters({name: "家电下乡"}), step: 300, page: 1};
    assert.deepEqual(restoreQuery(JSON.stringify(saved)), saved);
    assert.equal(restoreQuery('{"page":99}').page, 28);
    assert.equal(restoreQuery('{"page":1,"step":261}').page, 8);
    assert.equal(restoreQuery(JSON.stringify({...saved, step: 301})).step, null);
});
