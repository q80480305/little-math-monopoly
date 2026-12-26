# 开发约定

使用 Node 22 和 npm。npm install 安装依赖，npm run dev 打开开发服务器。提交前运行 npm run typecheck、npm test、npm run build 和 npm run test:e2e。浏览器首次安装使用 npx playwright install chromium webkit。

游戏状态及棋盘配置位于 src/game/engine，题目、校验和可视模型位于 src/game/math。两者仅使用纯 TypeScript，可脱离浏览器测试。状态更新显式带上画面版本号，避免重复结算。界面根据数据渲染和发出动作，计时器在暂停和卸载时清理。语音、背景音乐和音效由 src/game/audio 接管。插画通过 src/game/assets/assetManifest.ts 统一寻址。

界面使用 React，功能按组件分目录，样式带组件前缀。交互使用有中文可访问名称的原生控件，关键选择尽量达到 64 像素。新增题型应同步校验题意、数字范围、选项、语音、实物演示、历史存档和小屏显示。冒险场景复用数学题组件，并在场景容器中维护独立的进入、漂浮和闪烁动画。
