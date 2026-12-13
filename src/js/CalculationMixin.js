import {getValidLevel} from "./Utils";

const supplyModes = [
    "供货优先、金币次之策略",
    "供货优先、橙卡次之、金币再次之策略",
    "供货优先、橙卡次之、紫卡再次之策略"
];
const titles = {
    online: "在线金币优先策略",
    offline: "离线金币优先策略",
    current: "当前摆放",
    cost: "需要金币最少"
};
const types = {online: "在线优先", offline: "离线优先", supply: "供货优先", current: "当前摆放", cost: "最低花费"};

export default {
    data() {
        return {
            programs: [], calculationIng: false, error: "", progress: null,
            elapsed: "",
            syncLevels: [], clearMoney: false
        };
    },
    computed: {
        // Do not restart the solver when a profile or saved lineup is renamed.
        calculationInput() {
            const {building, policy, buff, config} = JSON.parse(this.serialized);
            delete config.configName;
            return JSON.stringify({building, policy, buff, config});
        },
        strategies() {
            const keys = this.config.upgradeRecommend.mode === 4 ? ["cost"] : ["online", "offline", "supply"];
            if (this.items.some(b => b.star && b.use)) keys.push("current");
            return keys.map(key => ({key, title: types[key]}));
        },
        activeTitle() { return types[this.strategy]; },
        result() {
            const title = this.strategy === "supply" ? supplyModes[this.supplyMode] : titles[this.strategy];
            return this.programs.find(p => p.title.includes(title))?.addition;
        },
        groups() {
            if (!this.result) return [];
            return this.buildings.map(group => ({
                type: group.type,
                rows: this.result.buildings.filter(r => r.building.BuildingType === group.type)
            })).filter(g => g.rows.length);
        }
    },
    watch: {
        calculationInput() { this.schedule(); }
    },
    mounted() { this.schedule(); },
    beforeDestroy() { this.stop(); },
    methods: {
        stop() {
            clearTimeout(this._runTimer);
            this._worker?.terminate();
            this._worker = null;
            this.calculationIng = false;
            this.progress = null;
        },
        schedule() {
            this.stop();
            this.programs = [];
            this.error = "";
            this.elapsed = "";
            if (!this.strategies.some(s => s.key === this.strategy)) this.strategy = this.strategies[0].key;
            if (!this.items.some(b => b.star && !b.disabled)) {
                this.error = "没有可计算的建筑，请启用至少一栋有星级的建筑。";
                return;
            }
            // The target-cost mode simulates every upgrade of every lineup.
            // Run it only on request, never on each keystroke.
            if (this.config.upgradeRecommend.mode === 4) return;
            this.calculationIng = true;
            this._runTimer = setTimeout(this.calculation, 180);
        },
        calculation() {
            this.stop();
            this.calculationIng = true;
            this.error = "";
            const start = performance.now();
            const fail = () => {
                this.stop();
                this.error = "计算未完成。请重试，或检查浏览器是否支持 Web Worker。";
            };
            try {
                const worker = this._worker = new Worker("./static/worker.js");
                worker.onerror = fail;
                worker.onmessage = ({data}) => {
                    if (this._worker !== worker) return;
                    if (data === "done") {
                        this.stop();
                        this.elapsed = ((performance.now() - start) / 1000).toFixed(2);
                    } else if (data.mode === "progress") {
                        this.progress = data.progress;
                    } else if (data.mode === "result") {
                        const live = new Map(this.items.map(item => [item.BuildingName, item]));
                        for (const program of data.result) {
                            for (const row of program.addition.buildings) {
                                row.building = live.get(row.building.BuildingName);
                            }
                        }
                        this.programs = data.result;
                    }
                };
                const list = this.buildings.map(group => ({
                    type: group.type,
                    list: group.list.filter(b => b.star > 0).map(b => ({
                        name: b.BuildingName, use: b.use, disabled: b.disabled,
                        star: b.star, level: getValidLevel(b.level)
                    }))
                }));
                worker.postMessage({list, buff: this.buffs, config: this.config, policy: this.policy});
            } catch { fail(); }
        },
        async applyResult() {
            const used = this.result.buildings.map(row => row.building);
            if (!await this.confirm("仅保留此方案中的建筑参与计算，其他建筑会被禁用。可在建筑设置中全部启用。", "应用方案")) return;
            this.items.forEach(b => { b.disabled = !used.includes(b); });
        },
        markCurrent() {
            const used = this.result.buildings.map(row => row.building);
            this.items.forEach(b => { b.use = used.includes(b); });
            this.notify("已更新当前摆放");
        },
        showSync() {
            this.syncLevels = this.result.buildings.filter(b => b.toLevel !== "-").map(row =>
                ({building: row.building, level: row.toLevel, checked: true}));
            this.clearMoney = this.config.upgradeRecommend.mode === 2;
            this.$bvModal.show("sync");
        },
        syncProgramLevel() {
            this.syncLevels.filter(s => s.checked).forEach(s => { s.building.level = getValidLevel(s.level); });
            if (this.clearMoney) this.config.upgradeRecommend.value = "";
        }
    }
};
