import quests from "./AllQuests";
import {renderSize} from "./Utils";

// Keep the static list out of Vue's reactive data. Only the query and UI change.
const all = Object.freeze(Object.values(quests));
export const LAST_STEP = all[all.length - 1].step;
export const PAGE_SIZE = 36;
export const taskNames = Object.freeze([...new Set(all.map(q => q.name))]);
export const STORAGE_KEY = "lintx-jgm-quest-query-v1";

export function filters(input = {}) {
    return {
        stepStart: input.stepStart === "" ? 1 : Number(input.stepStart ?? 1),
        stepStop: input.stepStop === "" ? LAST_STEP : Number(input.stepStop ?? LAST_STEP),
        name: typeof input.name === "string" ? input.name.trim() : "",
        building: typeof input.building === "string" ? input.building.trim() : "",
        buffComparison: ["=", "<=", ">="].includes(input.buffComparison) ? input.buffComparison : ">=",
        buffValue: Number(input.buffValue ?? 0)
    };
}

export function filterError(f) {
    if (![f.stepStart, f.stepStop].every(n => Number.isInteger(n) && n >= 1 && n <= LAST_STEP)) {
        return "阶段应为 1 到 " + LAST_STEP + " 的整数";
    }
    if (f.stepStart > f.stepStop) return "起始阶段不能大于结束阶段";
    if (!Number.isFinite(f.buffValue) || f.buffValue < 0) return "加成比例不能为负数";
    return "";
}

export function matchesBonus(bonus, f) {
    if (f.building && !bonus.name.includes(f.building)) return false;
    if (!f.buffValue) return true;
    if (f.buffComparison === "=") return bonus.buff === f.buffValue;
    if (f.buffComparison === "<=") return bonus.buff <= f.buffValue;
    return bonus.buff >= f.buffValue;
}

export function search(f) {
    if (filterError(f)) return [];
    return all.filter(q => q.step >= f.stepStart && q.step <= f.stepStop &&
        q.name.includes(f.name) && (!(f.building || f.buffValue) ||
            q.buffs.some(group => group.some(b => matchesBonus(b, f)))));
}

export function paginate(results, page) {
    const count = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
    const current = Number.isInteger(page) ? Math.min(count, Math.max(1, page)) : 1;
    const start = (current - 1) * PAGE_SIZE;
    return {current, count, items: results.slice(start, start + PAGE_SIZE)};
}

export function pageForStep(results, step) {
    const index = results.findIndex(q => q.step === step);
    return index < 0 ? null : Math.floor(index / PAGE_SIZE) + 1;
}

export function routeSummary({stepStart: start, stepStop, name, building, buffValue}, results) {
    if (!results.length) return null;
    // Reaching a later match requires completing the preceding stage, not the target.
    if (name || building || buffValue) {
        const next = results.find(q => q.step > start);
        if (!next) return null;
        const end = next.step - 1;
        return {next, start, end, ...cost(start, end)};
    }
    if (start === 1 && stepStop === LAST_STEP) return null;
    return {start, end: stepStop, ...cost(start, stepStop)};
}

// Sum every intervening stage, including those hidden by a name or bonus filter.
// Adding the unrounded numbers first avoids accumulating display rounding errors.
export function cost(start, end) {
    let coins = 0, contribution = 0;
    for (let i = start; i <= end; i++) {
        coins += quests[i].coins;
        contribution += quests[i].needContribution;
    }
    return {coins: renderSize(coins), contribution};
}

export function restoreQuery(raw) {
    const initial = {filter: filters(), page: 1, step: null};
    if (!raw) return initial;
    let saved, filter;
    try {
        saved = JSON.parse(raw);
        filter = filters(saved?.filter ?? {});
    } catch {
        return initial;
    }
    if (filterError(filter)) return initial;
    const results = search(filter);
    const targetPage = pageForStep(results, saved?.step);
    return {
        filter, page: targetPage ?? paginate(results, saved?.page).current,
        step: targetPage ? saved.step : null
    };
}
