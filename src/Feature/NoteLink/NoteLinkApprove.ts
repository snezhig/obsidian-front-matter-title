import { inject, injectable } from "inversify";
import SI from "../../../config/inversify.types";
import { NoteLinkChange } from "./NoteLinkTypes";
import { App, ConfirmationModal } from "obsidian";
import { t } from "../../i18n/Locale";

@injectable()
export default class NoteLinkApprove {
    constructor(
        @inject(SI["obsidian:app"])
        private app: App
    ) {}

    public request(path: string, changes: NoteLinkChange[]): Promise<boolean> {
        return new Promise(resolve => {
            const modal = new ConfirmationModal(this.app);
            let approved = false;
            modal.setCloseCallback(() => resolve(approved));
            modal.setTitle(`Approve changes for ${path}`);
            const list = modal.contentEl.createEl("ul");
            for (const { original, replace } of changes) {
                list.createEl("li", { text: `${original} → ${replace}` });
            }
            modal.addButton(button =>
                button
                    .setButtonText(t("apply"))
                    .setCta()
                    .onClick(() => {
                        approved = true;
                    })
            );
            modal.addCancelButton(t("cancel"));
            modal.open();
        });
    }
}
