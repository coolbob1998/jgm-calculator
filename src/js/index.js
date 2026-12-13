import Vue from "vue";
import {ModalPlugin} from "bootstrap-vue/esm/components/modal";
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap-vue/dist/bootstrap-vue.css";
import "../css/index.css";
import {Buffs, BuffSource} from "./Buff";
import {getPolicy, LAST_STEP, MAX_POLICY_LEVEL, policyLevels} from "./Policy";
import {getValidLevel, MAX_LEVEL, MAX_STAR} from "./Utils";
import {emptyTargets, identifyQuest, ranges, setMaxLevels} from "./Config";
import quests from "./Quests";
import StorageMixin from "./StorageMixin";
import CalculationMixin from "./CalculationMixin";

Vue.use(ModalPlugin);

new Vue({
    el: "#app",
    mixins: [StorageMixin, CalculationMixin],
    data() {
        return {
            ranges, quests, MAX_LEVEL, MAX_STAR, LAST_STEP, MAX_POLICY_LEVEL,
            groupIndex: 0, bulkLevel: MAX_LEVEL, bulkStar: MAX_STAR,
            modes: ["按总升级次数", "按剩余金币", "按目标秒收入", "按目标秒收入费用最少"],
            questName: "", option: -1
        };
    },
    created() { this.resetView(); },
    computed: {
        items() { return this.buildings.flatMap(group => group.list); },
        available() { return this.items.filter(b => b.star > 0 && !b.disabled); },
        maxBuildings() { return this.items.every(b => b.star === MAX_STAR && b.level === MAX_LEVEL); },
        maxPolicy() { return this.policy.levels.every(p => p.level === MAX_POLICY_LEVEL); },
        allMax() { return this.maxBuildings && this.policy.step === LAST_STEP && this.maxPolicy && this.config.allBuildingLevel === MAX_LEVEL; },
        buildingSummary() {
            if (!this.available.length) return "未启用";
            const stars = new Set(this.available.map(b => b.star));
            const levels = new Set(this.available.map(b => getValidLevel(b.level)));
            return [this.available.length + " 栋", stars.size === 1 ? this.available[0].star + " 星" : "",
                levels.size === 1 ? getValidLevel(this.available[0].level) + " 级" : "自定等级"].filter(Boolean).join(" · ");
        },
        extraCount() {
            return this.buffs.flatMap(s => s.list).filter(item => item.buff).length + (this.config.shineChinaBuff ? 1 : 0);
        },
        policyTotals() {
            const totals = new Buffs();
            for (let i = 1; i <= this.policy.step; i++) {
                for (const p of getPolicy(i).policys) {
                    const level = i === this.policy.step ? this.policy.levels.find(l => p.title === l.title).level : MAX_POLICY_LEVEL;
                    if (level) totals.add(BuffSource.Policy, p.buff(level));
                }
            }
            return this.ranges.map(range => ({
                range, value: Math.round(totals.Policy.reduce((sum, b) => sum + (b.range === range ? b.buff : 0), 0) * 100)
            }));
        },
        mission() { return this.quests.find(q => q.name === this.questName); },
        combinations() {
            return this.buildings.reduce((total, group) => {
                const n = group.list.filter(b => b.star && !b.disabled).length;
                return total * (n < 3 ? 1 : n * (n - 1) * (n - 2) / 6);
            }, 1);
        }
    },
    methods: {
        getValidLevel,
        resetView() {
            const current = identifyQuest(this.config.questTargetBuff);
            this.questName = current.name;
            this.option = current.option;
            this.groupIndex = 0;
        },
        selectQuest(name, option = 0) {
            this.questName = name;
            const chosen = this.mission?.buffs[option];
            this.option = chosen ? option : -1;
            if (name === "自定义") {
                this.$bvModal.show("custom-quest");
                return;
            }
            this.config.questTargetBuff = emptyTargets().map((empty, i) =>
                chosen?.[i] ? {building: chosen[i].name, buff: chosen[i].buff} : empty);
        },
        switchPolicyStep() { this.policy.levels = policyLevels(this.policy.step); },
        async maxLevels() {
            if (this.allMax) { this.notify("建筑与政策均已满级"); return; }
            if (!await this.confirm("全部建筑将设为 5 星、2000 级，政策将设为第 10 阶段满级。保留禁用状态、已摆建筑、任务和额外加成。", "一键满级")) return;
            setMaxLevels(this);
        },
        bulkApply() {
            this.bulkLevel = getValidLevel(this.bulkLevel);
            for (const b of this.items) {
                b.star = this.bulkStar;
                b.level = this.bulkLevel;
            }
            this.notify("已更新全部建筑的星级与等级");
        },
        levelKeyDown(e, item) {
            const delta = e.shiftKey ? 100 : e.ctrlKey ? 10 : 1;
            const change = {ArrowUp: delta, ArrowDown: -delta, PageUp: 1000, PageDown: -1000}[e.code];
            if (change) {
                e.preventDefault();
                item.level = getValidLevel(Number(item.level) + change);
            }
        },
        useBuilding(event, group, item) {
            if (event.target.checked && group.list.filter(b => b.use).length >= 3) {
                event.preventDefault();
                this.notify("每种建筑最多摆放 3 栋");
                return;
            }
            item.use = event.target.checked;
        },
        enableAll() { this.items.forEach(b => { b.disabled = false; }); },
        saveLineup(copy) {
            const plan = this.buildingProgram;
            const inUse = this.items.filter(b => !b.disabled).map(b => b.BuildingName);
            if (copy || plan.current < 0) plan.current = plan.programs.push({title: "", inUse}) - 1;
            else plan.programs[plan.current].inUse = inUse;
            this.notify("已记录当前建筑的启用状态");
        },
        loadLineup() {
            const chosen = this.buildingProgram.programs[this.buildingProgram.current];
            if (chosen) this.items.forEach(b => { b.disabled = !chosen.inUse.includes(b.BuildingName); });
        },
        async removeLineup(all) {
            if (!await this.confirm(all ? "清除全部建筑禁用方案？" : "删除当前建筑禁用方案？", "确认删除", true)) return;
            const plan = this.buildingProgram;
            if (all) plan.programs = [];
            else plan.programs.splice(plan.current, 1);
            plan.current = Math.min(plan.current, plan.programs.length - 1);
            this.loadLineup();
        },
        tip(row) {
            return row.building.tooltip.replace(/<br \/>/g, "\n") + "\n" + row.onlineTooltip + "\n" + row.offlineTooltip;
        }
    }
});
