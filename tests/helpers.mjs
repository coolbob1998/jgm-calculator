import {buildSync} from "esbuild";
import vm from "node:vm";

export async function source(path) {
    const {outputFiles} = buildSync({entryPoints: [path], bundle: true, write: false, format: "esm"});
    return import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
}

export function worker(path = "src/js/worker.js") {
    const {outputFiles} = buildSync({entryPoints: [path], bundle: true, write: false, format: "iife"});
    const script = new vm.Script(outputFiles[0].text);
    return state => {
        let result;
        const ctx = {postMessage(message) { if (message.mode === "result") result = message.result; }};
        ctx.self = ctx;
        script.runInNewContext(ctx);
        const list = state.buildings.map(g => ({
            type: g.type,
            list: g.list.filter(item => item.star).map(item => ({
                star: item.star, level: item.level, disabled: item.disabled, use: item.use, name: item.BuildingName
            }))
        }));
        const data = structuredClone({list, policy: state.policy, buff: state.buffs, config: state.config});
        ctx.onmessage({data});
        return structuredClone(result);
    };
}
