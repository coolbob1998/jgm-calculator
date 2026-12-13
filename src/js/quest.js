import Vue from "vue";
import {
    LAST_STEP, STORAGE_KEY, filterError, filters, matchesBonus,
    pageForStep, paginate, restoreQuery, routeSummary, search, taskNames
} from "./QuestQuery";

const QuestCard = {
    template: "#quest-card",
    props: ["quest", "filter"],
    data: () => ({expanded: false}),
    computed: {
        groups() {
            const groups = this.quest.buffs;
            if (this.expanded) return groups;
            return [groups.find(group => group.some(this.highlight)) || groups[0]];
        }
    },
    methods: {
        highlight(bonus) {
            return Boolean(this.filter.building || this.filter.buffValue) && matchesBonus(bonus, this.filter);
        }
    }
};

const QuestPager = {
    template: "#quest-pager",
    props: ["page", "count"]
};

new Vue({
    el: "#app",
    components: {QuestCard, QuestPager},
    data() {
        let raw, storageError = false;
        try { raw = window.localStorage.getItem(STORAGE_KEY); }
        catch { storageError = true; }
        const {filter, page, step} = restoreQuery(raw);
        return {
            LAST_STEP, taskNames, filter, draft: {...filter}, page, step,
            destination: step ?? "", jumpError: "", storageError
        };
    },
    computed: {
        error() { return filterError(this.filter); },
        results() { return search(this.filter); },
        pagination() { return paginate(this.results, this.page); },
        route() { return routeSummary(this.filter, this.results); }
    },
    mounted() {
        window.addEventListener("pagehide", this.flush);
        if (this.step) this.reveal();
    },
    beforeDestroy() {
        clearTimeout(this.timer);
        window.removeEventListener("pagehide", this.flush);
    },
    methods: {
        save() {
            const {filter, page, step} = this;
            try {
                window.localStorage.setItem(STORAGE_KEY, JSON.stringify({filter, page, step}));
                this.storageError = false;
            } catch {
                this.storageError = true;
            }
        },
        schedule(event) {
            if (event.isComposing) return;
            clearTimeout(this.timer);
            this.timer = setTimeout(this.apply, 150);
        },
        flush() {
            if (this.timer) this.apply();
        },
        apply() {
            clearTimeout(this.timer);
            this.timer = null;
            this.filter = filters(this.draft);
            this.page = 1;
            this.step = null;
            this.jumpError = "";
            if (!this.error) this.save();
        },
        reset() {
            this.draft = filters();
            this.destination = "";
            this.apply();
        },
        turn(page) {
            this.flush();
            if (this.error) return;
            this.page = Math.min(page, this.pagination.count);
            this.step = null;
            this.destination = "";
            this.jumpError = "";
            this.save();
            this.$nextTick(() => {
                const toolbar = this.$refs.toolbar;
                if (toolbar.getBoundingClientRect().top < 0) {
                    toolbar.focus({preventScroll: true});
                    toolbar.scrollIntoView({block: "start"});
                }
            });
        },
        locate(step) {
            this.flush();
            const page = pageForStep(this.results, step);
            if (!page) {
                this.jumpError = "第 " + step + " 阶段不在筛选结果中，请调整筛选条件。";
                return;
            }
            this.jumpError = "";
            this.destination = this.step = step;
            this.page = page;
            this.save();
            this.reveal();
        },
        reveal() {
            this.$nextTick(() => {
                const card = document.getElementById("quest-" + this.step);
                if (!card) return;
                card.focus({preventScroll: true});
                card.scrollIntoView({block: "center"});
            });
        }
    }
});
