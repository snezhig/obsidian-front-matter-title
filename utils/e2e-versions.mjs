import { appendFileSync } from "node:fs";
import ObsidianLauncher from "obsidian-launcher";

export async function resolveE2eVersions(requested, installer = "latest") {
    let app = requested;
    if (requested === "latest") {
        const response = await fetch(
            "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/master/desktop-releases.json"
        );
        if (!response.ok) throw new Error(`Cannot resolve public Obsidian release: HTTP ${response.status}`);
        app = (await response.json()).latestVersion;
    }
    if (!/^\d+\.\d+\.\d+$/.test(app)) throw new Error(`Expected an exact Obsidian version, got ${app}`);

    const launcher = new ObsidianLauncher({ cacheDir: ".obsidian-cache" });
    return launcher.resolveVersion(app, installer);
}

if (import.meta.main) {
    const target = process.argv[2];
    const [app, installer] = await resolveE2eVersions(target);
    console.log(`Obsidian ${target}: app ${app}, installer ${installer}`);
    if (process.env.GITHUB_OUTPUT) {
        const step = `Run e2e (${process.env.GITHUB_SHA}, ${target}, app ${app}, installer ${installer})`;
        appendFileSync(process.env.GITHUB_OUTPUT, `app=${app}\ninstaller=${installer}\nsuite_step=${step}\n`);
    }
}
