import * as esbuild from "esbuild";
import {mkdir, readFile, writeFile} from "node:fs/promises";

const html = name => readFile("src/" + name + ".html", "utf8");
await mkdir("dist/static", {recursive:true});
const nav = await html("nav");
for (const page of ["index", "quest"]) {
    const markup = (await html(page))
        .replace("<!-- dialogs -->", await html("dialogs"))
        .replace("<!-- icons -->", await html("icons"))
        .replace("<!-- nav -->", nav.replace('data-nav="' + page + '"', 'aria-current="page"'));
    await writeFile("dist/" + page + ".html", markup);
}
const options = {
    entryPoints:["src/js/index.js", "src/js/quest.js", "src/js/worker.js"],
    outdir:"dist/static",
    bundle:true, minify:true, target:"es2020",
    alias: {vue: "vue/dist/vue.esm.js"},
    loader: {".svg":"dataurl"},
    define: {"process.env.NODE_ENV": '"production"'}
};
if (process.argv.includes("--serve")) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
    const {port} = await ctx.serve({host:"127.0.0.1", servedir:"dist"});
    console.log("http://127.0.0.1:" + port);
} else {
    await esbuild.build(options);
}
