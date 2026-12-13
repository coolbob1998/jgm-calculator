import {loadProfile, snapshot} from "./Config";
import {ProfileStore, parseBook} from "./Profiles";

const store = new ProfileStore();

export default {
    data() {
        return {
            ...loadProfile(store.active),
            selected: store.book.current,
            names: store.names,
            storageError: store.error,
            damaged: store.damaged,
            message: "",
            backup: "",
            importing: false,
            importError: ""
        };
    },
    computed: {
        // JSON is also the change detector. UI, worker progress and results
        // never trigger a write. Each slot owns a separate, plain snapshot.
        serialized() { return JSON.stringify(snapshot(this)); },
        currentName() { return this.config.configName || "配置 " + (this.selected + 1); }
    },
    watch: {
        serialized() { this.saveChanges(); }
    },
    created() {
        this._baseline = this.serialized;
        window.addEventListener("pagehide", this.saveChanges);
    },
    beforeDestroy() {
        window.removeEventListener("pagehide", this.saveChanges);
        clearTimeout(this._noticeTimer);
    },
    methods: {
        notify(message) {
            clearTimeout(this._noticeTimer);
            this.message = message;
            this._noticeTimer = setTimeout(() => { this.message = ""; }, 2400);
        },
        confirm(message, title, destructive = false) {
            return this.$bvModal.msgBoxConfirm(message, {
                title, centered: true, okTitle: "确认", cancelTitle: "取消",
                okVariant: destructive ? "danger" : "primary", cancelVariant: "light"
            });
        },
        syncSlot() {
            this._baseline = this.serialized;
            store.update(JSON.parse(this._baseline));
        },
        saveChanges() {
            if (this._baseline === this.serialized) return;
            this.syncSlot();
            this.persist();
        },
        persist() {
            const ok = store.persist();
            this.names = store.names;
            this.damaged = store.damaged;
            this.storageError = store.error;
            return ok;
        },
        saveConfig() {
            this.syncSlot();
            if (this.persist()) this.notify("配置已保存在本机");
        },
        loadSlot() {
            this.selected = store.book.current;
            Object.assign(this, loadProfile(store.active));
            // Suppress the reactive write after load, delete or clear. In
            // particular, never recreate the last slot just after removing it.
            this._baseline = this.serialized;
            this.persist();
            this.resetView();
            // Even identical copies need worker results linked to their own
            // new Building instances for applying and synchronizing lineups.
            this.schedule();
        },
        switchConfig(index) {
            if (index === this.selected || !store.book.config[index]) return;
            this.syncSlot();
            store.book.current = index;
            this.loadSlot();
        },
        addConfig(copy) {
            this.syncSlot();
            const next = copy ? JSON.parse(this.serialized) : snapshot(loadProfile());
            if (copy) next.config.configName = this.currentName + " 副本";
            store.add(next);
            this.loadSlot();
        },
        async removeConfig(all) {
            const message = all ? "所有本机存档都会删除，页面将恢复满级默认值。"
                : "删除「" + this.currentName + "」后无法恢复。";
            if (!await this.confirm(message, all ? "清除全部配置" : "删除当前配置", true)) return;
            if (all) store.clear();
            else store.remove();
            this.loadSlot();
        },
        openBackup(importing, original = false) {
            this.importError = "";
            this.importing = importing;
            if (importing) this.backup = "";
            else if (original) this.backup = store.lastSaved;
            else {
                const {current, config} = store.book;
                const profiles = config.slice();
                profiles[current] = JSON.parse(this.serialized);
                this.backup = JSON.stringify({current, config: profiles});
            }
            this.$bvModal.show("backup");
        },
        async readBackup(event) {
            const file = event.target.files[0];
            if (!file) return;
            try {
                this.backup = await file.text();
                this.importError = "";
            } catch {
                this.importError = "文件读取失败，请粘贴配置内容。";
            }
        },
        importConfig() {
            try {
                const incoming = parseBook(this.backup, true);
                this.saveChanges();
                store.merge(incoming);
                this.loadSlot();
                this.$bvModal.hide("backup");
                this.notify("已导入 " + incoming.config.length + " 份配置");
            } catch {
                this.importError = "存档格式不正确，请粘贴完整的 JSON。原配置已保留。";
            }
        },
        async copyBackup() {
            try {
                await navigator.clipboard.writeText(this.backup);
                this.notify("已复制配置");
            } catch {
                this.$refs.backupText.select();
                this.notify("已选中配置，请手动复制");
            }
        },
        downloadBackup() {
            const link = document.createElement("a");
            link.download = "jgm-config.json";
            link.href = URL.createObjectURL(new Blob([this.backup], {type:"application/json"}));
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        }
    }
};
