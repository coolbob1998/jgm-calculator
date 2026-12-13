import {test} from "node:test";
import assert from "node:assert/strict";
import {source} from "./helpers.mjs";

const {loadProfile, snapshot, setMaxLevels, identifyQuest} = await source("src/js/Config.js");
const {ProfileStore, parseBook, STORAGE_KEY} = await source("src/js/Profiles.js");
const {policyLevels} = await source("src/js/Policy.js");
const items = state => state.buildings.flatMap(group => group.list);
const clone = data => JSON.parse(JSON.stringify(data));

function storage(initial = null) {
    let raw = initial;
    const backend = {
        getItem(key) { assert.equal(key, STORAGE_KEY); return raw; },
        setItem(key, value) { assert.equal(key, STORAGE_KEY); raw = value; },
        removeItem(key) { assert.equal(key, STORAGE_KEY); raw = null; }
    };
    return () => backend;
}

test("fresh profiles have all 34 buildings and ten policy stages at maximum", () => {
    const form = loadProfile();
    assert.equal(items(form).length, 34);
    assert.ok(items(form).every(b => b.star === 5 && b.level === 2000 && !b.disabled && !b.use));
    assert.equal(form.policy.step, 10);
    for (let i=1; i<=10; i++) assert.ok(policyLevels(i).every(p => p.level === 5));
    assert.equal(form.config.allBuildingLevel, 2000);
    assert.equal(form.config.shineChinaBuff, 0);
    assert.ok(form.buffs.every(b => b.list.every(row => row.buff === 0)));
});

test("sparse legacy saves preserve missing and zero values, in both storage formats", () => {
    const old = {building:[{building:"零件厂", level:1316, star:4, use:true}],
        policy:{step:8, levels:[{title:"精准扶贫",level:0}]}};
    for (const data of [old, {current:1, config:[{},old]}]) {
        const store = new ProfileStore(storage(JSON.stringify(data)));
        const form = loadProfile(store.active);
        assert.equal(items(form).filter(b => b.star > 0).length, 1);
        assert.equal(items(form).find(b => b.use).level, 1316);
        assert.equal(form.policy.levels[0].level, 0);
    }
    assert.ok(items(loadProfile({building:[]})).every(b => !b.star));
});

test("zero stars, policy, disabled flags, task, display strategy and named plans round-trip", () => {
    const backend = storage();
    const store = new ProfileStore(backend);
    const form = loadProfile();
    Object.assign(items(form)[0], {star:0, level:475, disabled:true});
    form.policy.levels[0].level = 0;
    form.buffs[0].list[2].buff = 12.5;
    form.config.configName = "测试";
    form.config.shineChinaBuff = 18;
    form.config.questTargetBuff = [{building:"商贸中心",buff:100},{building:"零件厂",buff:200},{building:"五金店",buff:100}];
    form.config.upgradeRecommend = {mode:2,value:"30ff"};
    form.buildingProgram = {current:0,programs:[{title:"方案 A",inUse:["电厂"]}]};
    form.strategy = "supply";
    form.supplyMode = 2;
    store.update(clone(snapshot(form)));
    assert.ok(store.persist());
    const reload = new ProfileStore(backend);
    const restored = loadProfile(reload.active);
    assert.deepEqual(snapshot(restored),snapshot(form));
    assert.deepEqual(identifyQuest(restored.config.questTargetBuff), {name:"家电下乡",option:1});
    assert.deepEqual(reload.names,["测试"]);
    setMaxLevels(restored);
    assert.ok(items(restored).every(b => b.star === 5 && b.level === 2000));
    assert.equal(items(restored)[0].disabled,true);
    assert.equal(restored.config.shineChinaBuff,18);
    assert.equal(restored.config.questTargetBuff[1].buff,200);
    assert.equal(restored.policy.levels[0].level,5);
});

test("switch, merge, delete and clear leave other profiles intact", () => {
    const backend = storage();
    const store = new ProfileStore(backend);
    store.add({config:{configName:"A"}});
    store.add({config:{configName:"B"}});
    store.merge(parseBook('{"current":1,"config":[{},{"config":{"configName":"C"}}]}',true));
    assert.equal(store.book.current,3);
    assert.equal(store.active.config.configName,"C");
    store.remove();
    store.book.current = 1;
    store.persist();
    assert.equal(new ProfileStore(backend).active.config.configName,"B");
    store.clear();
    assert.ok(store.persist());
    assert.equal(backend().getItem(STORAGE_KEY),null);
    assert.equal(new ProfileStore(backend).active,undefined);
});

test("bad data, blocked storage, quota errors and concurrent tabs cannot silently overwrite", () => {
    for (const json of ['null','{}','{"current":0,"config":[null]}','{"current":3,"config":[{}]}','{"building":"bad"}']) {
        assert.throws(() => parseBook(json,true));
    }
    const broken = storage("bad JSON");
    const damaged = new ProfileStore(broken);
    damaged.update({});
    assert.equal(damaged.persist(),false);
    assert.equal(broken().getItem(STORAGE_KEY),"bad JSON");
    damaged.clear();
    assert.equal(damaged.persist(),true);
    const blocked = new ProfileStore(() => { throw Error("disabled"); });
    blocked.update({});
    assert.equal(blocked.persist(),false);
    assert.ok(blocked.error);
    const shared = storage();
    const first = new ProfileStore(shared);
    const second = new ProfileStore(shared);
    first.update({config:{configName:"newer"}});
    first.persist();
    second.update({});
    assert.equal(second.persist(),false);
    assert.equal(new ProfileStore(shared).names[0],"newer");
    shared().setItem = () => { throw Error("quota"); };
    first.update({config:{configName:"unsaved"}});
    assert.equal(first.persist(),false);
    assert.equal(first.names[0],"unsaved");
});
