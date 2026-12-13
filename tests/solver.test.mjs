import {test} from "node:test";
import assert from "node:assert/strict";
import {source, worker} from "./helpers.mjs";

const {loadProfile} = await source("src/js/Config.js");
const run = worker();

test("full roster agrees with the original exhaustive solver for 5,989,500 lineups", () => {
    const results = run(loadProfile());
    const strategies = results.flatMap(p => p.title.map(title => [title, p.addition]));
    assert.equal(strategies.length, 5);
    const [online, supply, rarity, orange, offline] = strategies.map(s => s[1]);
    assert.deepEqual([online.online, online.offline, online.supply], ["42.1gg","12.2gg",90]);
    assert.deepEqual(online.buildings.map(b => b.building.BuildingName),
        ["电厂","企鹅机械","强国煤业","民食斋","媒体之声","游泳馆","中式小楼","空中别墅","梦想公寓"]);
    assert.equal(offline.offline,"13.8gg");
    assert.equal(supply.supply,360);
    assert.equal(supply.online,"19.5gg");
    assert.equal(rarity.online,"14.5gg");
    assert.equal(orange.online,"14.5gg");
    assert.equal(online.route.length,0);
});

test("a single non-max building supports task bonuses and upgrades in all modes", () => {
    const state = loadProfile({building:[{building:"零件厂",level:1320,star:4,use:true}]});
    state.config.questTargetBuff[0] = {building:"零件厂",buff:200};
    for (const mode of [1,2,3,4]) {
        state.config.upgradeRecommend = {mode,value:mode === 1 ? "1" : "30kk"};
        const results = run(state);
        assert.equal(results.length,2);
        const selected = results[1].addition;
        assert.equal(selected.buildings.length,1);
        assert.equal(selected.buildings[0].building.BuildingName,"零件厂");
        assert.equal(selected.online,results[0].addition.online);
        assert.ok(selected.route.length > 0);
        if (mode === 1) assert.equal(selected.buildings[0].toLevel,1321);
    }
});
