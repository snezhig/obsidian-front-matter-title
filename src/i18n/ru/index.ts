import { Translation } from "../Locale";
import { Feature } from "@src/Enum";

const ru: Translation = {
    feature: {
        [Feature.Explorer]: {
            folderTitles: {
                name: "Заголовки папок из индексных заметок",
                desc: "Использовать шаблоны проводника для подписи папки по её индексной заметке.",
            },
            indexNoteName: {
                name: "Имя индексной заметки",
                desc: "Введите имя Markdown-файла с расширением .md, который нужно искать в каждой папке.",
            },
        },
        [Feature.Suggest]: {
            insertAlias: {
                name: "Добавлять заголовок во вставляемые ссылки",
                desc: "Использовать отображаемый заголовок как alias при выборе подсказки. Выключите, чтобы сохранить обычный текст ссылок Obsidian. Функция Note Link может отдельно переписывать ссылки.",
            },
        },
    },
};

export default ru;
