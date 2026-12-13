export const STORAGE_KEY = "lintx-jgm-calculator-config";
const emptyBook = () => ({current: 0, config: []});
const object = x => x !== null && typeof x === "object" && !Array.isArray(x);

function validProfile(p) {
    return object(p) && (Object.keys(p).length === 0 ||
        ["building", "buff", "config", "policy", "buildingProgram"].some(key => key in p)) &&
        ["building", "buff"].every(key => !(key in p) || Array.isArray(p[key]) && p[key].every(object)) &&
        ["config", "policy", "buildingProgram"].every(key => !(key in p) || object(p[key]));
}

export function parseBook(json, importing = false) {
    const data = JSON.parse(json);
    if (object(data) && Number.isInteger(data.current) && Array.isArray(data.config)
        && data.config.every(validProfile)) {
        if (!importing && !data.config.length) return emptyBook();
        if (data.current >= 0 && data.current < data.config.length) {
            return {current: data.current, config: data.config};
        }
    }
    // Very old exports consist of just one profile, with no slot list.
    if (validProfile(data) && !("current" in data) && Object.keys(data).length) {
        return {current: 0, config: [data]};
    }
    throw new Error("无法识别配置，请粘贴完整的存档 JSON。");
}

// Keep slots outside Vue. Only the current form is reactive. A failed write
// should still leave the latest inputs available for copying and exporting.
export class ProfileStore {
    constructor(storage = () => window.localStorage) {
        this.storage = storage;
        this.book = emptyBook();
        this.lastSaved = null;
        this.error = "";
        try {
            this.lastSaved = storage().getItem(STORAGE_KEY);
        } catch {
            this.error = "浏览器未开放本地存储。请在离开前导出配置。";
            return;
        }
        if (this.lastSaved !== null) {
            try {
                this.book = parseBook(this.lastSaved);
            } catch {
                this.damaged = true;
                this.error = "原存档格式异常，已暂停覆盖。可导出原文备份，再清除存档。";
            }
        }
    }

    get active() { return this.book.config[this.book.current]; }
    get names() {
        return this.book.config.map((p, i) => p.config?.configName || "配置 " + (i + 1));
    }
    update(profile) {
        this.book.config[this.book.current] = profile;
    }
    add(profile) {
        this.book.current = this.book.config.push(profile) - 1;
    }
    remove() {
        this.book.config.splice(this.book.current, 1);
        this.book.current = Math.max(0, this.book.current - 1);
    }
    merge(incoming) {
        this.book.current = this.book.config.length + incoming.current;
        this.book.config.push(...incoming.config);
    }
    clear() {
        this.book = emptyBook();
        this.damaged = false;
    }
    persist() {
        if (this.damaged) return false;
        try {
            const storage = this.storage();
            if (storage.getItem(STORAGE_KEY) !== this.lastSaved) {
                this.error = "其他页面已更新存档。为避免覆盖，请先导出本页改动再刷新。";
                return false;
            }
            const json = this.book.config.length ? JSON.stringify(this.book) : null;
            if (json === null) storage.removeItem(STORAGE_KEY);
            else storage.setItem(STORAGE_KEY, json);
            this.lastSaved = json;
            this.error = "";
            return true;
        } catch {
            this.error = "本地保存失败，请检查浏览器权限或存储空间，离开前先导出配置。";
            return false;
        }
    }
}
