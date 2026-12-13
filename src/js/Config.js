import {Buff, BuffRange, BuffSource} from "./Buff";
import {createBuildings} from "./Buildings";
import {getValidLevel, MAX_LEVEL, MAX_STAR} from "./Utils";
import {LAST_STEP, MAX_POLICY_LEVEL, policyLevels} from "./Policy";
import quests from "./Quests";

export const ranges = Object.values(BuffRange).filter(key => key !== BuffRange.Targets);

const array = value => Array.isArray(value) ? value.filter(item => item && typeof item === "object") : [];
const text = v => typeof v === "string" ? v : "";
const number = v => Number.isFinite(Number(v)) ? Number(v) : 0;
const int = (v, min, max) => Math.max(min, Math.min(max, Math.floor(number(v))));
export const emptyTargets = () => Array.from({length: 3}, () => ({building: "", buff: 0}));

// Only an explicitly stored building list uses the old sparse format.
// In v0.25, omitting a building from that list meant it had zero stars.
export function loadProfile(profile = {}) {
    const buildings = createBuildings();
    const items = buildings.flatMap(group => group.list);
    if (Array.isArray(profile.building)) {
        const saved = new Map(array(profile.building).map(item => [item.building, item]));
        for (const item of items) {
            const record = saved.get(item.BuildingName);
            item.star = int(record?.star, 0, MAX_STAR);
            item.level = getValidLevel(record?.level);
            item.disabled = record?.disabled === true;
            item.use = item.star > 0 && record?.use === true;
        }
    }

    const step = int(profile.policy?.step ?? LAST_STEP, 1, LAST_STEP);
    const policy = {step, levels: policyLevels(step)};
    for (const p of policy.levels) {
        const match = array(profile.policy?.levels).find(saved => saved.title === p.title);
        if (match) p.level = int(match.level, 0, MAX_POLICY_LEVEL);
    }

    const buffs = [BuffSource.Photo, BuffSource.Activity].map(type => {
        const source = array(profile.buff).find(b => b.type === type);
        return {type, list: ranges.map(range => {
            const item = array(source?.list).find(b => b.range === range);
            return new Buff(range, range, number(item?.buff));
        })};
    });

    const c = profile.config || {};
    const targets = ranges.concat(items.map(item => item.BuildingName));
    const config = {
        configName: text(c.configName),
        supplyStep50: c.supplyStep50 === true,
        allBuildingLevel1: c.allBuildingLevel1 === true,
        allBuildingLevel: getValidLevel(c.allBuildingLevel ?? MAX_LEVEL),
        shineChinaBuff: number(c.shineChinaBuff),
        questTargetBuff: emptyTargets().map((empty, i) => {
            const t = c.questTargetBuff?.[i];
            return t && targets.includes(t.building) ? {building: t.building, buff: number(t.buff)} : empty;
        }),
        upgradeRecommend: {
            mode: int(c.upgradeRecommend?.mode ?? 1, 1, 4),
            value: String(c.upgradeRecommend?.value ?? "100")
        }
    };
    const programs = array(profile.buildingProgram?.programs)
        .filter(p => Array.isArray(p.inUse))
        .map(p => ({title: text(p.title), inUse: p.inUse.filter(name => typeof name === "string")}));
    const current = programs.length ? int(profile.buildingProgram.current, 0, programs.length - 1) : -1;
    const strategy = ["online", "offline", "supply", "cost", "current"].includes(profile.view?.strategy)
        ? profile.view.strategy : "online";
    return {
        buildings, buffs, config, policy, buildingProgram: {current, programs},
        strategy, supplyMode: int(profile.view?.supplyMode, 0, 2)
    };
}

// Keep the export compatible with the original calculator. Store zero-star rows
// too, so temporarily switching a building off never loses its level or flags.
export function snapshot({buildings, buffs, config, policy, buildingProgram, strategy, supplyMode}) {
    return {
        building: buildings.flatMap(group => group.list.map(item => ({
            building: item.BuildingName, star: item.star, disabled: item.disabled,
            use: item.use, level: getValidLevel(item.level)
        }))),
        buff: buffs.map(({type, list}) => ({
            type, list: list.map(({range, buff}) => ({range, buff: number(buff)}))
        })),
        config: {
            ...config, allBuildingLevel: getValidLevel(config.allBuildingLevel),
            shineChinaBuff: number(config.shineChinaBuff),
            questTargetBuff: config.questTargetBuff.map(t => ({building: t.building, buff: number(t.buff)}))
        },
        policy, buildingProgram, view: {strategy, supplyMode}
    };
}

export function setMaxLevels({buildings, policy, config}) {
    for (const group of buildings) {
        for (const b of group.list) {
            b.star = MAX_STAR;
            b.level = MAX_LEVEL;
        }
    }
    policy.step = LAST_STEP;
    policy.levels = policyLevels(LAST_STEP);
    config.allBuildingLevel = MAX_LEVEL;
}

// The applied targets are the source of truth, including for legacy exports
// that did not save a separate mission selector.
export function identifyQuest(targets) {
    if (targets.every(t => !t.building && !t.buff)) return {name: "", option: -1};
    for (const q of quests) {
        const option = q.buffs.findIndex(choice => targets.every((t, i) =>
            t.building === (choice[i]?.name || "") && t.buff === (choice[i]?.buff || 0)));
        if (option >= 0) return {name: q.name, option};
    }
    return {name: "自定义", option: -1};
}
