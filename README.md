# PC肌训练助手 · DBX

离线节奏训练、阶段音效、悬浮计时与本地记录。训练时请保留主工作台标签页。
训练节拍与休息音乐均在本地生成，提供音效和静音两种模式。

使用 Node.js 22 或更高版本，在仓库根目录运行 npm ci 和 npm run package。
未签名包输出到 dbx/dist。utools/runtime 目录仅包含共用引擎和音频模块。
插件使用 host.storage 存储设置和最近 100 条记录，使用 host.workbench 打开悬浮窗和主工作台。
