# PC肌训练助手 · DBX

离线节奏训练、语音引导、阶段音效、悬浮计时与本地记录。训练时请保留主工作台标签页。
内置三种普通话合成女声，提供语音、语音加音效、仅音效和静音模式。口令由 Kokoro-82M（Apache-2.0）通过 sherpa-onnx 离线生成，随包提供音频，不包含模型。

使用 Node.js 22 或更高版本，在仓库根目录运行 npm ci 和 npm run package。
未签名包输出到 dbx/dist。utools/runtime 目录仅包含共用引擎和音频模块。
插件使用 host.storage 存储设置和最近 100 条记录，使用 host.workbench 打开悬浮窗和主工作台。
