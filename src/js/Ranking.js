import {Buffs, BuffRange, BuffSource} from "./Buff";
import {BuildingRarity} from "./Building";

// Building buffs in Buffs.Calculation add to one another. Policy, photo and
// quest factors are independent of the chosen lineup. Each coin contribution
// therefore depends on at most two groups (provider and recipient).
function prepare(group, available, base) {
    const buffs = new Buffs();
    const row = {group, online: 0, offline: 0, rare: 0, legendary: 0, extra: new Map()};
    for (const b of group) {
        buffs.addBuilding(b);
        if (b.rarity === BuildingRarity.Rare) row.rare++;
        if (b.rarity === BuildingRarity.Legendary) row.legendary++;
    }
    row.supply = buffs.supplyBuff;
    for (const b of available) {
        const factor = buffs.Calculation(BuffSource.Building, b);
        const own = group.includes(b) ? 1 : 0;
        const income = base.get(b);
        const online = income[BuffRange.Online] * (factor[BuffRange.Online] - 1 + own);
        const offline = income[BuffRange.Offline] * (factor[BuffRange.Offline] - 1 + own);
        if (own) {
            row.online += online;
            row.offline += offline;
        } else {
            row.extra.set(b, {online, offline});
        }
    }
    return row;
}

function crossIncome(left, right) {
    return left.map(a => right.map(b => {
        let online = 0;
        let offline = 0;
        for (const member of a.group) {
            const extra = b.extra.get(member);
            online += extra.online;
            offline += extra.offline;
        }
        for (const member of b.group) {
            const extra = a.extra.get(member);
            online += extra.online;
            offline += extra.offline;
        }
        return {online, offline};
    }));
}

// Rank all triples without constructing millions of detail objects. Keep the
// original traversal order, then recompute the winners with the full formula.
export function rankPrograms(programs, globalBuffs, step50, onProgress) {
    const available = Array.from(new Set(programs.flat(2)));
    const base = new Map(available.map(b => [b, b.sumMoney(b.sumMultiple(globalBuffs))]));
    const [homes, shops, factories] = programs.map(group => group.map(selection => prepare(selection, available, base)));
    const hs = crossIncome(homes, shops);
    const hf = crossIncome(homes, factories);
    const sf = crossIncome(shops, factories);
    const initialSupply = globalBuffs.supplyBuff;
    const best = {};
    let maxOnline = -Infinity, maxOffline = -Infinity;
    let maxSupply = -Infinity, maxLegendary = -1, maxRare = -1;
    let supplyMoney = -Infinity, legendaryMoney = -Infinity, rareMoney = -Infinity;
    for (let i = 0; i < homes.length; i++) {
        const h = homes[i];
        for (let j = 0; j < shops.length; j++) {
            const s = shops[j];
            const pairOnline = h.online + s.online + hs[i][j].online;
            const pairOffline = h.offline + s.offline + hs[i][j].offline;
            for (let k = 0; k < factories.length; k++) {
                const f = factories[k];
                const online = pairOnline + f.online + hf[i][k].online + sf[j][k].online;
                const offline = pairOffline + f.offline + hf[i][k].offline + sf[j][k].offline;
                const pct = Math.round((initialSupply + h.supply + s.supply + f.supply) * 100);
                const supply = step50 ? Math.floor(pct / 50) : pct;
                const legendary = h.legendary + s.legendary + f.legendary;
                const rare = h.rare + s.rare + f.rare;
                const moreSupply = supply > maxSupply;
                const moreOrange = moreSupply || supply === maxSupply && legendary > maxLegendary;
                const tiedOrange = supply === maxSupply && legendary === maxLegendary;
                const winOnline = online > maxOnline;
                const winOffline = offline > maxOffline;
                const winSupply = moreSupply || supply === maxSupply && online > supplyMoney;
                const winOrange = moreOrange || tiedOrange && online > legendaryMoney;
                const winRare = moreOrange || tiedOrange && (rare > maxRare || rare === maxRare && online > rareMoney);
                if (!(winOnline || winOffline || winSupply || winOrange || winRare)) continue;

                const members = [...f.group, ...s.group, ...h.group];
                if (winOnline) { best.onlineMoney = members; maxOnline = online; }
                if (winOffline) { best.offlineMoney = members; maxOffline = offline; }
                if (winSupply) { best.supplyMoney = members; maxSupply = supply; supplyMoney = online; }
                if (winOrange) { best.supplyLegendaryMoney = members; maxLegendary = legendary; legendaryMoney = online; }
                if (winRare) { best.supplyRarity = members; maxRare = rare; rareMoney = online; }
            }
        }
        onProgress((i + 1) / homes.length);
    }
    return best;
}
